#!/usr/bin/env python3
"""
Pre-download backend model weights for faster first run.

Usage:
  ./venv/bin/python download_models.py

Optional env:
  HF_TOKEN=hf_xxx  # Required for gated repos like facebook/sam3
"""

import os
import urllib.request
from urllib.error import URLError, HTTPError


def download_sam2():
    print("[download] SAM2 tiny...")
    try:
        from sam2.sam2_image_predictor import SAM2ImagePredictor

        # This call downloads and caches the model.
        _ = SAM2ImagePredictor.from_pretrained("facebook/sam2-hiera-tiny", device="cpu")
        print("[download] SAM2 tiny OK")
    except Exception as e:
        print(f"[download] SAM2 tiny failed: {e}")


def download_sam3():
    print("[download] SAM3 tracker...")
    hf_ok = False
    token = (
        os.environ.get("HF_TOKEN")
        or os.environ.get("HUGGINGFACE_HUB_TOKEN")
        or os.environ.get("HUGGINGFACE_TOKEN")
    )
    try:
        from transformers import Sam3TrackerModel, Sam3TrackerProcessor

        kwargs = {}
        if token:
            kwargs["token"] = token

        _ = Sam3TrackerProcessor.from_pretrained("facebook/sam3", **kwargs)
        _ = Sam3TrackerModel.from_pretrained("facebook/sam3", **kwargs)
        print("[download] SAM3 tracker OK")
        hf_ok = True
    except TypeError:
        # Older HF API versions may still use use_auth_token
        if not token:
            print("[download] SAM3 tracker failed: missing HF_TOKEN")
            hf_ok = False
        else:
            try:
                _ = Sam3TrackerProcessor.from_pretrained("facebook/sam3", use_auth_token=token)
                _ = Sam3TrackerModel.from_pretrained("facebook/sam3", use_auth_token=token)
                print("[download] SAM3 tracker OK")
                hf_ok = True
            except Exception as e:
                print(f"[download] SAM3 tracker failed: {e}")
    except Exception as e:
        print(f"[download] SAM3 tracker failed: {e}")

    # Fallback path: pull raw files from ModelScope mirror.
    if not hf_ok:
        download_sam3_from_modelscope()


def download_grounding_dino():
    print("[download] GroundingDINO detector...")
    model_id = os.environ.get("GROUNDING_DINO_MODEL_ID", "IDEA-Research/grounding-dino-base")
    try:
        from transformers import AutoProcessor, AutoModelForZeroShotObjectDetection

        _ = AutoProcessor.from_pretrained(model_id)
        _ = AutoModelForZeroShotObjectDetection.from_pretrained(model_id)
        print(f"[download] GroundingDINO OK ({model_id})")
    except Exception as e:
        print(f"[download] GroundingDINO failed ({model_id}): {e}")


def download_bg_remove_models():
    print("[download] BG Remove models...")
    model_ids = []
    base_ids = os.environ.get("BG_REMOVE_BASE_MODEL_IDS", "bria-rmbg,u2net")
    for model_id in base_ids.split(","):
        cleaned = model_id.strip()
        if cleaned:
            model_ids.append(cleaned)
    refine_id = os.environ.get("BG_REMOVE_REFINE_MODEL_ID", "ZhengPeng7/BiRefNet").strip()
    if refine_id:
        model_ids.append(refine_id)

    token = (
        os.environ.get("HF_TOKEN")
        or os.environ.get("HUGGINGFACE_HUB_TOKEN")
        or os.environ.get("HUGGINGFACE_TOKEN")
    )

    try:
        from transformers import AutoImageProcessor, AutoModelForImageSegmentation
    except Exception as e:
        print(f"[download] BG Remove skipped (transformers unavailable): {e}")
        return

    for model_id in model_ids:
        if model_id.lower() in {"u2net", "u2-net"}:
            print("[download] BG Remove base fallback model is local: u2net")
            continue
        try:
            kwargs = {}
            if token:
                kwargs["token"] = token
            kwargs["trust_remote_code"] = True
            _ = AutoImageProcessor.from_pretrained(model_id, **kwargs)
            _ = AutoModelForImageSegmentation.from_pretrained(model_id, **kwargs)
            print(f"[download] BG Remove model OK ({model_id})")
        except TypeError:
            # Older API compatibility
            kwargs = {"trust_remote_code": True}
            if token:
                kwargs["use_auth_token"] = token
            try:
                _ = AutoImageProcessor.from_pretrained(model_id, **kwargs)
                _ = AutoModelForImageSegmentation.from_pretrained(model_id, **kwargs)
                print(f"[download] BG Remove model OK ({model_id})")
            except Exception as e:
                print(f"[download] BG Remove model failed ({model_id}): {e}")
        except Exception as e:
            print(f"[download] BG Remove model failed ({model_id}): {e}")


def download_file(url: str, dest_path: str):
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0"},
    )
    with urllib.request.urlopen(req, timeout=120) as resp, open(dest_path, "wb") as f:
        while True:
            chunk = resp.read(1024 * 1024)
            if not chunk:
                break
            f.write(chunk)


def download_sam3_from_modelscope():
    target_dir = os.environ.get(
        "SAM3_MODEL_DIR",
        os.path.join(os.path.dirname(__file__), "model_cache", "sam3"),
    )
    include_large = os.environ.get("SAM3_DOWNLOAD_LARGE", "1").strip() == "1"

    # Preferred path: official ModelScope snapshot API (downloads complete set).
    try:
        from modelscope import snapshot_download

        print("[download] SAM3 ModelScope snapshot...")
        _ = snapshot_download(
            "facebook/sam3",
            local_dir=target_dir,
        )
        print("[download] SAM3 ModelScope snapshot OK")
        return
    except Exception as e:
        print(f"[download] SAM3 ModelScope snapshot unavailable, fallback to raw files: {e}")

    base_url = os.environ.get(
        "SAM3_MODELSCOPE_BASE_URL",
        "https://www.modelscope.cn/models/facebook/sam3/resolve/master",
    ).rstrip("/")

    small_files = [
        "config.json",
        "processor_config.json",
        "tokenizer.json",
        "tokenizer_config.json",
        "special_tokens_map.json",
        "merges.txt",
        "vocab.json",
        "README.md",
        "LICENSE",
    ]
    large_files = [
        "model.safetensors",
    ]
    files = small_files + (large_files if include_large else [])

    print(f"[download] SAM3 ModelScope fallback target: {target_dir}")
    ok = 0
    failed = 0
    for fname in files:
        dst = os.path.join(target_dir, fname)
        if os.path.isfile(dst) and os.path.getsize(dst) > 0:
            print(f"[download] SAM3 skip existing: {fname}")
            ok += 1
            continue
        url = f"{base_url}/{fname}"
        try:
            print(f"[download] SAM3 ModelScope -> {fname}")
            download_file(url, dst)
            print(f"[download] SAM3 saved: {fname}")
            ok += 1
        except (HTTPError, URLError, TimeoutError) as e:
            print(f"[download] SAM3 ModelScope failed {fname}: {e}")
            failed += 1
        except Exception as e:
            print(f"[download] SAM3 ModelScope failed {fname}: {e}")
            failed += 1

    if failed == 0:
        print("[download] SAM3 ModelScope fallback OK")
    else:
        print(f"[download] SAM3 ModelScope fallback partial: ok={ok}, failed={failed}")


if __name__ == "__main__":
    download_sam2()
    download_sam3()
    download_grounding_dino()
    download_bg_remove_models()
