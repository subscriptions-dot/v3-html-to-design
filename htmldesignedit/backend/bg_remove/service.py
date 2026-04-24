from __future__ import annotations

from dataclasses import replace
from threading import Lock, Semaphore
import time
from typing import Any, Dict

from PIL import Image

from config import BgRemoveSettings
from .models import BgRemoveModel
from .utils import apply_alpha_cutout, build_edge_preview, build_overlay_preview, clamp_mode


class BgRemoveService:
    def __init__(self, settings: BgRemoveSettings):
        self.settings = settings
        self.default_model = BgRemoveModel(settings)
        self.model = self.default_model
        self.model_cache: dict[str, BgRemoveModel] = {}
        self.model_cache_lock = Lock()
        self.heavy_inference_semaphore = Semaphore(1)
        self.started = False

    def load(self) -> None:
        self.default_model.load()
        self.model = self.default_model
        if self.settings.warmup_enabled:
            self.default_model.warmup()
        self.started = True

    def _get_model(self, model_id: str | None) -> BgRemoveModel:
        requested = (model_id or "").strip()
        if not requested or requested.lower() == "auto":
            print(f"[BG Remove] Using default model: {self.default_model.model_id}")
            self.model = self.default_model
            return self.default_model

        key = requested.lower()
        with self.model_cache_lock:
            if key in self.model_cache:
                cached = self.model_cache[key]
                print(f"[BG Remove] Using cached model: {cached.model_id}")
                self.model = cached
                return self.model

        print(f"[BG Remove] Loading requested model: {requested}")
        model_settings = replace(self.settings, base_model_ids=(requested,))
        model = BgRemoveModel(model_settings)
        try:
            model.load()
            with self.model_cache_lock:
                self.model_cache[key] = model
                self.model = model
            print(f"[BG Remove] ✓ Model loaded: {model.model_id}")
            return model
        except Exception as e:
            print(f"[BG Remove] ✗ Failed to load {requested}: {e}")
            # BUG-FIX: Remove silent fallback. If a specific model is requested and fails, 
            # we should raise an error so the user knows why it failed (Force Logic).
            raise RuntimeError(f"Requested AI model '{requested}' failed to load: {str(e)}")

    def process(
        self,
        image: Image.Image,
        mode: str | None = None,
        quality: str | None = None,
        model_id: str | None = None,
        force_refine: bool = False,
        return_overlay: bool = False,
        sensitivity: float = 0.5,
        resolution: int = 1024,
        refine_radius: int = 5,
        mask_blur: int = 0,
        mask_contrast: float = 0.0,
        mask_feather: int = 0,
        mask_offset: int = 0,
        refine_foreground: bool = False,
        invert_output: bool = False,
    ) -> Dict[str, Any]:
        if image is None:
            raise ValueError("No input image provided")

        if image.mode != "RGB":
            image = image.convert("RGB")

        normalized_mode = clamp_mode(mode or self.settings.default_mode)
        quality_value = (quality or "auto").strip().lower() or "auto"
        model = self._get_model(model_id)

        start = time.perf_counter()
        with self.heavy_inference_semaphore:
            mask, model_meta = model.predict_mask(
                image,
                normalized_mode,
                quality=quality_value,
                force_refine=bool(force_refine),
                sensitivity=sensitivity,
                resolution=resolution,
                refine_radius=refine_radius,
                mask_blur=mask_blur,
                mask_contrast=mask_contrast,
                mask_feather=mask_feather,
                mask_offset=mask_offset,
                refine_foreground=refine_foreground,
                invert_output=invert_output,
            )
        cutout = apply_alpha_cutout(image, mask)
        overlay = (
            build_overlay_preview(image, mask, alpha=self.settings.overlay_alpha)
            if return_overlay
            else None
        )
        edge = build_edge_preview(mask)
        elapsed_ms = int((time.perf_counter() - start) * 1000)

        return {
            "mask_image": mask,
            "cutout_image": cutout,
            "overlay_image": overlay,
            "edge_image": edge,
            "meta": {
                "pipeline": "direct_python_bg_remove_mixed",
                "mode": normalized_mode,
                "quality": quality_value,
                "requested_model": (model_id or "auto"),
                "time_ms": elapsed_ms,
                **model_meta,
            },
        }
