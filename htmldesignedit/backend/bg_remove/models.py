from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, Optional, Tuple

import cv2
import numpy as np
import re
import torch
import torch.nn.functional as F
from PIL import Image

from config import BgRemoveSettings
from models.u2net import U2NetModel
from .utils import clamp_mode, resolve_device
from .weights import build_from_pretrained_kwargs, ensure_cache_dir, get_hf_token

REMBG_MODEL_IDS = {
    "bria-rmbg",
    "birefnet-general",
    "birefnet-general-lite",
    "birefnet-portrait",
    "birefnet-dis",
    "birefnet-cod",
    "birefnet-hrsod",
    "birefnet-massive",
    "isnet-general-use",
    "isnet-anime",
    "u2netp",
    "u2net_human_seg",
    "silueta",
    "sam",
}

INSPYRENET_MODEL_IDS = {"inspyrenet", "inspyrenet-base"}


@dataclass(frozen=True)
class ModeParams:
    threshold: float
    open_iter: int
    close_iter: int
    blur_sigma: float


class HFSegmentationModel:
    """HF image segmentation wrapper supporting RMBG/BiRefNet style outputs."""

    def __init__(
        self,
        model_id: str,
        device: str,
        cache_dir: Optional[str],
        token: Optional[str],
        trust_remote_code: bool,
    ):
        self.model_id = model_id
        self.device = device
        self.cache_dir = cache_dir
        self.token = token
        self.trust_remote_code = trust_remote_code
        self.processor = None
        self.model = None

    def load(self) -> None:
        if self.model is not None:
            return

        from transformers import AutoImageProcessor, AutoModelForImageSegmentation

        kwargs = build_from_pretrained_kwargs(self.cache_dir, self.token)
        if self.trust_remote_code:
            kwargs["trust_remote_code"] = True

        try:
            self.processor = AutoImageProcessor.from_pretrained(self.model_id, **kwargs)
        except Exception:
            # Some segmentation repos (e.g. BiRefNet) do not provide image processor configs.
            self.processor = None
        # transformers>=5 initializes models on "meta" by default, which breaks
        # some remote-code RMBG/BiRefNet repos that execute tensor ops in __init__.
        # Patch init contexts to avoid meta for these models only.
        self.model = self._from_pretrained_no_meta(
            AutoModelForImageSegmentation,
            self.model_id,
            **kwargs,
        )
        self.model.to(self.device)
        self.model.eval()

    @staticmethod
    def _from_pretrained_no_meta(model_cls, model_id: str, **kwargs):
        model_name = str(model_id or "").lower()
        needs_patch = ("birefnet" in model_name) or ("rmbg" in model_name)
        if not needs_patch:
            return model_cls.from_pretrained(model_id, **kwargs)

        from transformers.modeling_utils import PreTrainedModel

        original_get_init_context = PreTrainedModel.get_init_context
        original_mark_tied_initialized = PreTrainedModel.mark_tied_weights_as_initialized

        @classmethod
        def _patched_get_init_context(cls, dtype: torch.dtype, is_quantized: bool, _is_ds_init_called: bool):
            base = (
                original_get_init_context.__func__(  # type: ignore[attr-defined]
                    cls, dtype, is_quantized, _is_ds_init_called
                )
                if hasattr(original_get_init_context, "__func__")
                else original_get_init_context(cls, dtype, is_quantized, _is_ds_init_called)
            )
            patched = []
            for ctx in base:
                if isinstance(ctx, torch.device) and ctx.type == "meta":
                    continue
                patched.append(ctx)
            if not any(isinstance(ctx, torch.device) for ctx in patched):
                patched.append(torch.device("cpu"))
            return patched

        def _patched_mark_tied_weights_as_initialized(self):
            # Remote-code RMBG/BiRefNet classes may not define the new
            # `all_tied_weights_keys` attribute expected by transformers>=5.
            if not hasattr(self, "all_tied_weights_keys"):
                tied = getattr(self, "_tied_weights_keys", None)
                if isinstance(tied, dict):
                    self.all_tied_weights_keys = tied
                else:
                    self.all_tied_weights_keys = {}
                return
            # Call original if it exists
            if hasattr(original_mark_tied_initialized, '__func__'):
                return original_mark_tied_initialized.__func__(self)
            return original_mark_tied_initialized(self)

        try:
            PreTrainedModel.get_init_context = _patched_get_init_context
            PreTrainedModel.mark_tied_weights_as_initialized = _patched_mark_tied_weights_as_initialized
            return model_cls.from_pretrained(model_id, **kwargs)
        finally:
            PreTrainedModel.get_init_context = original_get_init_context
            PreTrainedModel.mark_tied_weights_as_initialized = original_mark_tied_initialized

    @staticmethod
    def _manual_preprocess(image: Image.Image, model_id: str) -> Tuple[torch.Tensor, Tuple[int, int]]:
        image_np = np.array(image.convert("RGB"), dtype=np.float32) / 255.0
        tensor = torch.from_numpy(image_np).permute(2, 0, 1).unsqueeze(0)

        # Some models (RMBG-2.0/BiRefNet) are very sensitive to normalization.
        # Standard ImageNet normalization.
        model_name = str(model_id or "").lower()
        is_pro = ("birefnet" in model_name) or ("rmbg-2.0" in model_name)
        
        if not is_pro:
            mean = torch.tensor([0.485, 0.456, 0.406], dtype=tensor.dtype).view(1, 3, 1, 1)
            std = torch.tensor([0.229, 0.224, 0.225], dtype=tensor.dtype).view(1, 3, 1, 1)
            tensor = (tensor - mean) / std
        # Pro models work best with raw 0-1 or internal normalization

        model_name = str(model_id or "").lower()
        is_birefnet = ("birefnet" in model_name) or ("rmbg" in model_name)
        h, w = tensor.shape[2], tensor.shape[3]
        longest = max(h, w)
        target = longest
        if is_birefnet:
            target = min(1024, longest)
        elif longest > 1536:
            target = 1536

        scale = float(target) / float(longest) if longest > 0 else 1.0
        new_h = max(1, int(round(h * scale)))
        new_w = max(1, int(round(w * scale)))

        # Alignment is critical for transformer-based models
        mult = 32
        if is_birefnet:
            mult = 64
        
        new_h = max(mult, int(round(new_h / float(mult)) * mult))
        new_w = max(mult, int(round(new_w / float(mult)) * mult))

        if new_h != h or new_w != w:
            tensor = F.interpolate(
                tensor,
                size=(new_h, new_w),
                mode="bilinear",
                align_corners=False,
            )

        return tensor, (w, h)

    @staticmethod
    def _extract_first_tensor(output_obj: Any) -> torch.Tensor:
        if torch.is_tensor(output_obj):
            return output_obj

        if isinstance(output_obj, (list, tuple)):
            for item in output_obj:
                if torch.is_tensor(item):
                    return item
                try:
                    return HFSegmentationModel._extract_first_tensor(item)
                except RuntimeError:
                    continue

        if isinstance(output_obj, dict):
            for value in output_obj.values():
                if torch.is_tensor(value):
                    return value
                try:
                    return HFSegmentationModel._extract_first_tensor(value)
                except RuntimeError:
                    continue

        for attr in ("pred_masks", "logits", "masks", "alpha", "matte"):
            value = getattr(output_obj, attr, None)
            if value is not None:
                if torch.is_tensor(value):
                    return value
                return HFSegmentationModel._extract_first_tensor(value)

        raise RuntimeError("No tensor output found in segmentation model response")

    @staticmethod
    def _parse_rearrange_alignment(error_text: str) -> Tuple[Optional[int], Optional[int]]:
        # Example snippet:
        # "Additional info: {'hg': 31, 'wg': 30}"
        hg_match = re.search(r"'hg'\s*:\s*(\d+)", error_text or "")
        wg_match = re.search(r"'wg'\s*:\s*(\d+)", error_text or "")
        hg = int(hg_match.group(1)) if hg_match else None
        wg = int(wg_match.group(1)) if wg_match else None
        return hg, wg

    @staticmethod
    def _align_dim(dim: int, stride: int) -> int:
        if stride <= 0:
            return dim
        lower = max(stride, (dim // stride) * stride)
        upper = max(stride, ((dim + stride - 1) // stride) * stride)
        # Prefer the nearest shape to preserve detail.
        if abs(dim - lower) <= abs(upper - dim):
            return lower
        return upper

    @staticmethod
    def _aligned_candidates(in_h: int, in_w: int, hg: int, wg: int) -> Tuple[Tuple[int, int], ...]:
        floor_h = max(hg, (in_h // hg) * hg)
        ceil_h = max(hg, ((in_h + hg - 1) // hg) * hg)
        floor_w = max(wg, (in_w // wg) * wg)
        ceil_w = max(wg, ((in_w + wg - 1) // wg) * wg)

        candidates = []
        for h in (ceil_h, floor_h):
            for w in (ceil_w, floor_w):
                if h == in_h and w == in_w:
                    continue
                pair = (int(h), int(w))
                if pair not in candidates:
                    candidates.append(pair)
        return tuple(candidates)

    @staticmethod
    def _parse_channel_mismatch(error_text: str) -> Optional[int]:
        # Example:
        # "expected input[1, 2883, 452] to have 3072 channels"
        m = re.search(r"to have\s+(\d+)\s+channels,\s+but got\s+(\d+)", error_text or "")
        if not m:
            return None
        expected_channels = int(m.group(1))
        if expected_channels <= 0 or expected_channels % 3 != 0:
            return None
        patch_sq = expected_channels // 3
        patch = int(round(float(patch_sq) ** 0.5))
        if patch * patch != patch_sq:
            return None
        return patch

    @staticmethod
    def _aligned_by_stride_candidates(in_h: int, in_w: int, stride: int) -> Tuple[Tuple[int, int], ...]:
        floor_h = max(stride, (in_h // stride) * stride)
        ceil_h = max(stride, ((in_h + stride - 1) // stride) * stride)
        floor_w = max(stride, (in_w // stride) * stride)
        ceil_w = max(stride, ((in_w + stride - 1) // stride) * stride)
        out = []
        for h in (ceil_h, floor_h):
            for w in (ceil_w, floor_w):
                pair = (int(h), int(w))
                if pair not in out:
                    out.append(pair)
        return tuple(out)

    def _run_model(self, inputs: Dict[str, torch.Tensor]):
        try:
            return self.model(**inputs)
        except TypeError:
            pixel_values = inputs.get("pixel_values")
            if pixel_values is None:
                raise
            return self.model(pixel_values)

    def predict_probability(self, image: Image.Image) -> np.ndarray:
        self.load()

        if image.mode != "RGB":
            image = image.convert("RGB")
        width, height = image.size

        # Use official processor when available; fallback to manual only when missing.
        use_manual_preprocess = self.processor is None

        if not use_manual_preprocess:
            inputs = self.processor(images=image, return_tensors="pt")
            for key, value in inputs.items():
                if hasattr(value, "to"):
                    inputs[key] = value.to(self.device)
        else:
            pixel_values, _ = self._manual_preprocess(image, self.model_id)
            inputs = {"pixel_values": pixel_values.to(self.device)}

        model_dtype = next(self.model.parameters()).dtype
        for key, value in list(inputs.items()):
            if torch.is_tensor(value) and torch.is_floating_point(value) and value.dtype != model_dtype:
                inputs[key] = value.to(dtype=model_dtype)

        with torch.no_grad():
            try:
                outputs = self._run_model(inputs)
            except Exception as exc:
                # BiRefNet/RMBG can throw shape errors for non-aligned H/W.
                err_text = str(exc)
                is_rearrange_error = "rearrange-reduction pattern" in err_text
                patch_stride = self._parse_channel_mismatch(err_text)
                if not is_rearrange_error and patch_stride is None:
                    raise

                pixel_values = inputs.get("pixel_values")
                if pixel_values is None:
                    raise

                _, _, in_h, in_w = pixel_values.shape
                candidates: Tuple[Tuple[int, int], ...]
                if is_rearrange_error:
                    hg, wg = self._parse_rearrange_alignment(err_text)
                    if not hg or not wg:
                        raise
                    candidates = self._aligned_candidates(int(in_h), int(in_w), int(hg), int(wg))
                else:
                    candidates = self._aligned_by_stride_candidates(int(in_h), int(in_w), int(patch_stride))
                if not candidates:
                    raise

                last_retry_error: Optional[Exception] = None
                outputs = None
                for new_h, new_w in candidates:
                    retry_inputs = dict(inputs)
                    retry_inputs["pixel_values"] = F.interpolate(
                        pixel_values,
                        size=(new_h, new_w),
                        mode="bilinear",
                        align_corners=False,
                    )
                    try:
                        outputs = self._run_model(retry_inputs)
                        last_retry_error = None
                        break
                    except Exception as retry_exc:
                        last_retry_error = retry_exc
                        continue

                if outputs is None:
                    if last_retry_error is not None:
                        raise last_retry_error
                    raise

        tensor = self._extract_first_tensor(outputs).detach().float().cpu()

        while tensor.ndim > 2:
            if tensor.shape[0] == 1:
                tensor = tensor[0]
            elif tensor.shape[1] == 1:
                tensor = tensor[:, 0]
            else:
                tensor = tensor[0]

        if tensor.ndim != 2:
            raise RuntimeError(f"Unexpected segmentation tensor shape: {tuple(tensor.shape)}")

        prob = tensor.numpy()
        if prob.min() < 0.0 or prob.max() > 1.0:
            prob = 1.0 / (1.0 + np.exp(-prob))

        if prob.shape[1] != width or prob.shape[0] != height:
            prob = cv2.resize(prob, (width, height), interpolation=cv2.INTER_LINEAR)

        return np.clip(prob, 0.0, 1.0).astype(np.float32)


class BgRemoveModel:
    """Mixed segmentation pipeline: base model + optional BiRefNet refinement."""

    def __init__(self, settings: BgRemoveSettings):
        self.settings = settings
        self.cache_dir = ensure_cache_dir(settings.cache_dir)
        self.hf_token = get_hf_token()

        self.base_runner: Optional[object] = None
        self.base_runner_kind: Optional[str] = None
        self.runtime_fallback_runner: Optional[U2NetModel] = None
        self.rembg_session: Optional[object] = None
        self.inspyrenet_remover: Optional[object] = None
        self.refiner: Optional[HFSegmentationModel] = None

        self.model_id = "unloaded"
        self.runtime_model_id: Optional[str] = None
        self.device = resolve_device("auto")
        self.last_error: Optional[str] = None
        self.last_refiner_error: Optional[str] = None

    def _mode_params(self, mode: str) -> ModeParams:
        normalized = clamp_mode(mode)
        if normalized == "fast":
            return ModeParams(
                threshold=0.35,  # Lower threshold for better subject recall in fast mode
                open_iter=0,
                close_iter=1,
                blur_sigma=0.55,
            )
        if normalized == "fashion":
            return ModeParams(
                threshold=self.settings.threshold_fashion,
                open_iter=1,
                close_iter=2,
                blur_sigma=0.8,
            )
        return ModeParams(
            threshold=0.45,  # Balanced for portraits
            open_iter=1,
            close_iter=1,
            blur_sigma=0.9,
        )

    def _init_u2net(self) -> U2NetModel:
        model = U2NetModel()
        dummy = Image.new("RGB", (256, 256), (127, 127, 127))
        _ = model.predict(dummy)
        return model

    def _init_hf_model(self, model_id: str) -> HFSegmentationModel:
        runner = HFSegmentationModel(
            model_id=model_id,
            device=self.device,
            cache_dir=self.cache_dir,
            token=self.hf_token,
            trust_remote_code=True,
        )
        runner.load()
        return runner

    @staticmethod
    def _patch_transformers_legacy_tied_weights() -> None:
        try:
            from transformers import PreTrainedModel
        except ImportError:
            return

        if getattr(PreTrainedModel, "_rmbg14_tied_weights_patch", False):
            return

        original = PreTrainedModel.mark_tied_weights_as_initialized

        def patched_mark_tied_weights_as_initialized(self):
            if not hasattr(self, "all_tied_weights_keys"):
                self.all_tied_weights_keys = {}
            return original(self)

        PreTrainedModel.mark_tied_weights_as_initialized = (
            patched_mark_tied_weights_as_initialized
        )
        PreTrainedModel._rmbg14_tied_weights_patch = True

    def _init_transformers_pipeline(self, model_id: str) -> object:
        try:
            from transformers import pipeline
        except ImportError as exc:
            raise RuntimeError(
                "transformers is not installed. Run `backend/venv/bin/python -m pip install transformers`."
            ) from exc
        self._patch_transformers_legacy_tied_weights()
        kwargs = build_from_pretrained_kwargs(self.cache_dir, self.hf_token)
        return pipeline(
            "image-segmentation",
            model=model_id,
            trust_remote_code=True,
            **kwargs,
        )

    def _init_rembg_session(self, model_id: str) -> object:
        try:
            from rembg import new_session
        except ImportError as exc:
            raise RuntimeError(
                "rembg is not installed. Run `backend/venv/bin/python -m pip install rembg onnxruntime`."
            ) from exc
        return new_session(model_name=model_id)

    def _init_inspyrenet(self) -> object:
        try:
            from transparent_background import Remover
        except ImportError as exc:
            raise RuntimeError(
                "transparent-background is not installed. Run `backend/venv/bin/python -m pip install transparent-background`."
            ) from exc
        return Remover(mode="base", resize="dynamic")

    def load(self) -> None:
        if self.base_runner is not None:
            return

        errors = []
        for candidate in self.settings.base_model_ids:
            model_id = candidate.strip()
            if not model_id:
                continue

            try:
                model_key = model_id.lower()
                if model_key in {"u2net", "u2-net"}:
                    runner = self._init_u2net()
                    self.base_runner = runner
                    self.base_runner_kind = "u2net"
                    self.model_id = "u2net"
                    self.device = str(getattr(runner, "device", self.device))
                elif model_key in {"briaai/rmbg-1.4", "rmbg-1.4"}:
                    runner = self._init_transformers_pipeline("briaai/RMBG-1.4")
                    self.base_runner = runner
                    self.base_runner_kind = "transformers_pipeline"
                    self.model_id = "briaai/RMBG-1.4"
                elif model_key in REMBG_MODEL_IDS:
                    self.rembg_session = self._init_rembg_session(model_key)
                    self.base_runner = self.rembg_session
                    self.base_runner_kind = "rembg"
                    self.model_id = model_key
                    self.device = "onnxruntime"
                elif model_key in INSPYRENET_MODEL_IDS:
                    self.inspyrenet_remover = self._init_inspyrenet()
                    self.base_runner = self.inspyrenet_remover
                    self.base_runner_kind = "inspyrenet"
                    self.model_id = "inspyrenet-base"
                    self.device = "torch"
                else:
                    print(f"[BG Remove] Attempting to load HuggingFace model: {model_id}")
                    runner = self._init_hf_model(model_id)
                    self.base_runner = runner
                    self.base_runner_kind = "hf"
                    self.model_id = model_id
                self.last_error = None
                print(
                    f"[LOADED] BG Remove Pro Base Model: {self.model_id} on {self.device.upper()}"
                )
                return
            except Exception as exc:
                error_msg = str(exc)
                print(f"[ERROR] Failed to load model {model_id}: {error_msg}")
                errors.append(f"{model_id}: {error_msg}")
                # If it's a transformers compatibility issue, try next model
                continue

        self.last_error = " | ".join(errors) if errors else "No base model configured"
        raise RuntimeError(f"Failed to initialize BG Remove base model: {self.last_error}")

    def _load_refiner(self) -> bool:
        if not self.settings.refine_enabled:
            return False
        if self.refiner is not None:
            return True

        model_id = self.settings.refine_model_id.strip()
        if not model_id:
            self.last_refiner_error = "Refiner model id is empty"
            return False

        try:
            self.refiner = self._init_hf_model(model_id)
            self.last_refiner_error = None
            print(f"[BG Remove Pro] Refiner ready: {model_id}")
            return True
        except Exception as exc:
            self.last_refiner_error = str(exc)
            return False

    def warmup(self) -> None:
        dummy = Image.new("RGB", (256, 256), (128, 128, 128))
        _mask, _meta = self.predict_mask(dummy, mode="fast", quality="fast", force_refine=False)

    @staticmethod
    def _estimate_quality_metrics(prob: np.ndarray, threshold: float) -> Tuple[float, float]:
        uncertain_band = np.abs(prob - threshold) < 0.12
        edge_metric = float(np.mean(uncertain_band))

        binary = (prob >= threshold).astype(np.uint8)
        if binary.sum() == 0:
            return edge_metric, 0.0

        inv = 1 - binary
        h, w = inv.shape
        flood = np.zeros((h + 2, w + 2), dtype=np.uint8)
        inv_flood = inv.copy().astype(np.uint8)
        cv2.floodFill(inv_flood, flood, (0, 0), 2)
        holes = inv_flood == 1
        hole_ratio = float(np.mean(holes))
        return edge_metric, hole_ratio

    def _should_refine(
        self,
        mode: str,
        quality: str,
        force_refine: bool,
        edge_metric: float,
        hole_ratio: float,
    ) -> Tuple[bool, str]:
        if not self.settings.refine_enabled:
            return False, "refine_disabled"
        if str(self.settings.refine_model_id or "").strip().lower() == str(self.model_id or "").strip().lower():
            return False, "refiner_same_as_base"

        if force_refine:
            return True, "force_refine"
        return False, "exact_model_no_refiner"

    @staticmethod
    def _blend_refined_prob(base_prob: np.ndarray, ref_prob: np.ndarray, mode: str) -> np.ndarray:
        if mode == "fast":
            w_base, w_ref = 0.78, 0.22
        elif mode == "fashion":
            w_base, w_ref = 0.52, 0.48
        else:
            w_base, w_ref = 0.58, 0.42

        combined = (w_base * base_prob) + (w_ref * ref_prob)

        if mode in {"portrait", "fashion"}:
            base_bin = (base_prob >= 0.5).astype(np.uint8) * 255
            dilated = cv2.dilate(base_bin, np.ones((5, 5), np.uint8), iterations=1) > 0
            detail_keep = (ref_prob >= 0.72) & dilated
            combined = np.maximum(combined, detail_keep.astype(np.float32) * ref_prob)

        return np.clip(combined, 0.0, 1.0)

    @staticmethod
    def _prepare_soft_alpha(prob: np.ndarray, threshold: float, mode: str) -> np.ndarray:
        out = np.clip(prob, 0.0, 1.0).astype(np.float32)

        # Don't blur BEFORE thresholding as it smears background into foreground
        bg_cut = max(0.0, threshold - 0.10)
        fg_cut = min(1.0, threshold + 0.10)
        out = np.where(out <= bg_cut, 0.0, out)
        out = np.where(out >= fg_cut, 1.0, out)

        return np.clip(out, 0.0, 1.0)

    @staticmethod
    def _remove_border_leaks(mask: np.ndarray, prob: np.ndarray, threshold: float, mode: str) -> np.ndarray:
        if mask.size == 0:
            return mask

        # Background remnants usually enter as low/medium-confidence regions
        # connected to an image edge. Keep confident hair/body pixels intact.
        margin = 0.24 if mode in {"portrait", "fashion"} else 0.18
        leak_limit = min(0.86, threshold + margin)
        candidates = ((mask > 0) & (prob < leak_limit)).astype(np.uint8)
        if int(candidates.sum()) == 0:
            return mask

        h, w = candidates.shape
        flood = np.zeros((h + 2, w + 2), dtype=np.uint8)
        connected = candidates.copy()
        seeds = []
        for x in range(w):
            if connected[0, x]:
                seeds.append((x, 0))
            if connected[h - 1, x]:
                seeds.append((x, h - 1))
        for y in range(h):
            if connected[y, 0]:
                seeds.append((0, y))
            if connected[y, w - 1]:
                seeds.append((w - 1, y))

        for seed in seeds:
            x, y = seed
            if connected[y, x] == 1:
                cv2.floodFill(connected, flood, seed, 2)
                flood.fill(0)

        leaks = connected == 2
        if not np.any(leaks):
            return mask

        cleaned = mask.copy()
        cleaned[leaks] = 0
        return cleaned

    @staticmethod
    def _post_process(
        prob: np.ndarray, 
        params: ModeParams, 
        mode: str,
        sensitivity: float = 0.5,
        refine_radius: int = 5,
        mask_blur: int = 0,
        mask_contrast: float = 0.0,
        mask_feather: int = 0,
        mask_offset: int = 0,
        invert_output: bool = False
    ) -> np.ndarray:
        # Sensitivity 0.5 keeps the model/mode threshold. Higher sensitivity
        # lowers the threshold and keeps more subject detail.
        sensitivity = float(np.clip(sensitivity, 0.0, 1.0))
        base_threshold = float(np.clip(params.threshold + ((0.5 - sensitivity) * 0.42), 0.05, 0.95))

        # Apply mask contrast before thresholding (centered around 0.5)
        if abs(mask_contrast) > 0.001:
            factor = (1.0 + mask_contrast) / (1.0 - mask_contrast) if mask_contrast < 1.0 else 100.0
            prob = np.clip((prob - 0.5) * factor + 0.5, 0.0, 1.0)

        soft_prob = BgRemoveModel._prepare_soft_alpha(prob, base_threshold, mode)
        mask_bin = (soft_prob >= base_threshold).astype(np.uint8) * 255
        
        # Refine Radius affects morphological operations.
        morph_size = max(1, int(refine_radius))
        if morph_size > 1 and morph_size % 2 == 0:
            morph_size += 1
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (morph_size, morph_size))
        out = mask_bin.copy()

        if params.open_iter > 0:
            out = cv2.morphologyEx(out, cv2.MORPH_OPEN, kernel, iterations=params.open_iter)
        if params.close_iter > 0:
            out = cv2.morphologyEx(out, cv2.MORPH_CLOSE, kernel, iterations=params.close_iter)

        # Mask Offset (Erode/Dilate)
        # mask_offset: -20 to 20. Positive = Expand (Dilate), Negative = Shrink (Erode)
        if mask_offset != 0:
            offset_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (abs(mask_offset), abs(mask_offset)))
            if mask_offset > 0:
                out = cv2.dilate(out, offset_kernel, iterations=1)
            else:
                out = cv2.erode(out, offset_kernel, iterations=1)

        # Remove detached debris islands when one dominant foreground exists.
        fg = (out > 127).astype(np.uint8)
        num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
        if num_labels > 2:
            areas = stats[1:, cv2.CC_STAT_AREA]
            total_area = int(np.sum(areas))
            largest_local_idx = int(np.argmax(areas))
            largest_label = largest_local_idx + 1
            largest_area = int(areas[largest_local_idx])
            if total_area > 0 and (largest_area / float(total_area)) >= 0.55:
                out = np.where(labels == largest_label, 255, 0).astype(np.uint8)

        # Portrait-focused cleanup: remove border-touching leak components and
        # keep main non-border subject(s).
        if mode == "portrait":
            fg = (out > 127).astype(np.uint8)
            num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
            if num_labels > 1:
                h, w = fg.shape
                non_border_labels = []
                label_areas = {}
                for label in range(1, num_labels):
                    x = int(stats[label, cv2.CC_STAT_LEFT])
                    y = int(stats[label, cv2.CC_STAT_TOP])
                    bw = int(stats[label, cv2.CC_STAT_WIDTH])
                    bh = int(stats[label, cv2.CC_STAT_HEIGHT])
                    area = int(stats[label, cv2.CC_STAT_AREA])
                    label_areas[label] = area
                    touches_border = x <= 0 or y <= 0 or (x + bw) >= w or (y + bh) >= h
                    if not touches_border:
                        non_border_labels.append(label)

                if non_border_labels:
                    primary_label = max(non_border_labels, key=lambda l: label_areas.get(l, 0))
                    primary_area = max(1, label_areas.get(primary_label, 0))
                    keep_labels = {primary_label}
                    for label in non_border_labels:
                        if label == primary_label:
                            continue
                        if label_areas.get(label, 0) >= int(primary_area * 0.45):
                            keep_labels.add(label)
                    out = np.where(np.isin(labels, list(keep_labels)), 255, 0).astype(np.uint8)

        # Convert hard clean region into soft alpha while preserving cleaned
        # connectivity, then feather lightly for smoother edges.
        soft_u8 = np.clip(soft_prob * 255.0, 0, 255).astype(np.uint8)
        gate_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        gate = cv2.dilate((out > 127).astype(np.uint8) * 255, gate_kernel, iterations=1)
        out = np.where(gate > 0, soft_u8, 0).astype(np.uint8)
        out = BgRemoveModel._remove_border_leaks(out, prob, base_threshold, mode)

        # Global Mask Blur
        final_blur = max(0, mask_blur)
        if final_blur > 0:
            # Ensure blur kernel is odd
            ksize = final_blur * 2 + 1
            out = cv2.GaussianBlur(out, (ksize, ksize), 0)

        # Mask Feather (Secondary soft blur for edges)
        if mask_feather > 0:
            ksize_f = mask_feather * 2 + 1
            out = cv2.GaussianBlur(out, (ksize_f, ksize_f), 0)

        if params.blur_sigma > 0 and mask_blur == 0:
            sigma = max(0.6, params.blur_sigma * 0.75)
            out = cv2.GaussianBlur(out, (0, 0), sigmaX=sigma, sigmaY=sigma)
            
        if mode in {"portrait", "fashion"}:
            out = cv2.medianBlur(out, 3)

        if invert_output:
            out = 255 - out

        return np.clip(out, 0, 255).astype(np.uint8)

    @staticmethod
    def _post_process_website_alpha(
        prob: np.ndarray,
        sensitivity: float = 0.5,
        mask_blur: int = 0,
        mask_offset: int = 0,
        refine_foreground: bool = True,
        invert_output: bool = False,
    ) -> np.ndarray:
        alpha = np.clip(prob, 0.0, 1.0).astype(np.float32)
        threshold = float(np.clip(sensitivity, 0.0, 1.0))
        ramp = np.clip((alpha - threshold) / max(1e-6, 1.0 - threshold), 0.0, 1.0)

        if refine_foreground:
            refined = np.maximum(ramp, alpha * 0.55)
        else:
            refined = (alpha >= threshold).astype(np.float32)

        out = np.clip(refined * 255.0, 0, 255).astype(np.uint8)

        if mask_offset != 0:
            size = max(3, abs(int(mask_offset)) * 2 + 1)
            kernel = np.ones((size, size), dtype=np.uint8)
            if mask_offset > 0:
                out = cv2.dilate(out, kernel, iterations=1)
            else:
                out = cv2.erode(out, kernel, iterations=1)

        if mask_blur > 0:
            ksize = int(mask_blur) * 2 + 1
            out = cv2.GaussianBlur(out, (ksize, ksize), 0)

        if invert_output:
            out = 255 - out

        return np.clip(out, 0, 255).astype(np.uint8)

    def _predict_base_probability(self, image: Image.Image) -> np.ndarray:
        if self.base_runner_kind == "u2net":
            assert isinstance(self.base_runner, U2NetModel)
            self.runtime_model_id = "u2net"
            mask = self.base_runner.predict(image).convert("L")
            return np.clip(np.array(mask, dtype=np.float32) / 255.0, 0.0, 1.0)

        if self.base_runner_kind == "rembg":
            assert self.rembg_session is not None
            from rembg import remove

            self.runtime_model_id = self.model_id
            remove_kwargs: dict[str, object] = {"session": self.rembg_session}
            if self.model_id == "sam":
                remove_kwargs["sam_prompt"] = [
                    {
                        "type": "point",
                        "label": 1,
                        "data": [image.width // 2, image.height // 2],
                    }
                ]
            result = remove(image.convert("RGBA"), **remove_kwargs)
            if not isinstance(result, Image.Image):
                raise RuntimeError("rembg returned an unexpected response")
            mask = result.getchannel("A") if "A" in result.getbands() else result.convert("L")
            return np.clip(np.array(mask, dtype=np.float32) / 255.0, 0.0, 1.0)

        if self.base_runner_kind == "inspyrenet":
            assert self.inspyrenet_remover is not None

            self.runtime_model_id = self.model_id
            result = self.inspyrenet_remover.process(image.convert("RGB"), type="map")
            if not isinstance(result, Image.Image):
                raise RuntimeError("InSPyReNet returned an unexpected response")
            mask = result.convert("L")
            return np.clip(np.array(mask, dtype=np.float32) / 255.0, 0.0, 1.0)

        if self.base_runner_kind == "transformers_pipeline":
            self.runtime_model_id = self.model_id
            result = self.base_runner(image.convert("RGB"))
            if isinstance(result, Image.Image):
                mask = result.getchannel("A") if "A" in result.getbands() else result.convert("L")
                return np.clip(np.array(mask, dtype=np.float32) / 255.0, 0.0, 1.0)
            if isinstance(result, list) and result:
                first = result[0]
                candidate = first.get("mask") if isinstance(first, dict) else first
                if isinstance(candidate, Image.Image):
                    mask = candidate.getchannel("A") if "A" in candidate.getbands() else candidate.convert("L")
                    return np.clip(np.array(mask, dtype=np.float32) / 255.0, 0.0, 1.0)
            raise RuntimeError("transformers pipeline returned an unexpected response")

        assert isinstance(self.base_runner, HFSegmentationModel)
        self.runtime_model_id = self.model_id
        # Force print the inference model to verify in logs
        print(f"[INFERENCE] Using Model: {self.runtime_model_id} (Format: HF)")
        return self.base_runner.predict_probability(image)

    def predict_mask(
        self,
        image: Image.Image,
        mode: str,
        quality: str = "auto",
        force_refine: bool = False,
        sensitivity: float = 0.5,
        resolution: int = 1024,
        refine_radius: int = 5,
        mask_blur: int = 0,
        mask_contrast: float = 0.0,
        mask_feather: int = 0,
        mask_offset: int = 0,
        refine_foreground: bool = False,
        invert_output: bool = False,
    ) -> Tuple[Image.Image, Dict[str, Any]]:
        if image.mode != "RGB":
            image = image.convert("RGB")

        # Apply Resolution scaling if requested (Resize before heavy processing)
        original_size = image.size
        target_res = resolution
        w, h = original_size
        if max(w, h) > target_res:
            scale = target_res / float(max(w, h))
            image = image.resize((int(w * scale), int(h * scale)), Image.LANCZOS)

        self.load()

        normalized_mode = clamp_mode(mode)
        params = self._mode_params(normalized_mode)
        width, height = image.size

        base_prob = self._predict_base_probability(image)
        active_model_id = self.runtime_model_id or self.model_id
        edge_metric, hole_ratio = self._estimate_quality_metrics(base_prob, params.threshold)

        should_refine, refine_reason = self._should_refine(
            normalized_mode,
            quality,
            force_refine,
            edge_metric,
            hole_ratio,
        )
        if active_model_id != self.model_id:
            should_refine = False
            refine_reason = "runtime_fallback"

        refined = False
        refiner_model_id = None
        if should_refine and self._load_refiner():
            try:
                ref_prob = self.refiner.predict_probability(image)
                base_prob = self._blend_refined_prob(base_prob, ref_prob, normalized_mode)
                refined = True
                refiner_model_id = self.refiner.model_id
            except Exception as exc:
                self.last_refiner_error = str(exc)

        processed = self._post_process_website_alpha(
            base_prob,
            sensitivity=sensitivity,
            mask_blur=mask_blur,
            mask_offset=mask_offset,
            refine_foreground=refine_foreground,
            invert_output=invert_output,
        )

        # Scale back to original size if it was resized for resolution
        if processed.shape[1] != original_size[0] or processed.shape[0] != original_size[1]:
            processed = cv2.resize(processed, original_size, interpolation=cv2.INTER_LINEAR)

        sensitivity_value = float(np.clip(sensitivity, 0.0, 1.0))
        effective_threshold = sensitivity_value

        meta = {
            "model": active_model_id,
            "base_model": active_model_id,
            "device": self.device,
            "mode": normalized_mode,
            "quality": str(quality or "auto").strip().lower(),
            "threshold": effective_threshold,
            "source_size": [width, height],
            "original_size": original_size,
            "refined": refined,
            "refiner_model": refiner_model_id,
            "refine_reason": refine_reason,
            "edge_metric": round(edge_metric, 4),
            "hole_ratio": round(hole_ratio, 4),
            "refiner_error": self.last_refiner_error,
            "base_error": self.last_error,
            "params": {
                "sensitivity": sensitivity,
                "resolution": resolution,
                "refine_radius": refine_radius,
                "mask_blur": mask_blur,
                "mask_contrast": mask_contrast,
                "mask_feather": mask_feather,
                "mask_offset": mask_offset,
                "invert": invert_output
            }
        }
        return Image.fromarray(processed, mode="L"), meta
