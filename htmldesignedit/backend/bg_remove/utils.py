from __future__ import annotations

import base64
import io
from typing import Tuple

import numpy as np
import torch
from PIL import Image, ImageChops, ImageFilter


def resolve_device(preferred: str = "auto") -> str:
    pref = (preferred or "auto").strip().lower()
    if pref == "cuda" and torch.cuda.is_available():
        return "cuda"
    if pref == "mps" and torch.backends.mps.is_available():
        return "mps"
    if pref == "cpu":
        return "cpu"

    if torch.cuda.is_available():
        return "cuda"
    if torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def resize_longest_side(image: Image.Image, max_side: int) -> Image.Image:
    w, h = image.size
    if w <= 0 or h <= 0:
        raise ValueError("Invalid input image dimensions")
    longest = max(w, h)
    if longest <= max_side:
        return image
    scale = float(max_side) / float(longest)
    new_w = max(1, int(round(w * scale)))
    new_h = max(1, int(round(h * scale)))
    return image.resize((new_w, new_h), Image.Resampling.LANCZOS)


def pil_to_data_url_png(image: Image.Image) -> str:
    buff = io.BytesIO()
    image.save(buff, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buff.getvalue()).decode("utf-8")


def apply_alpha_cutout(image_rgb: Image.Image, mask_l: Image.Image) -> Image.Image:
    rgb = image_rgb.convert("RGB")
    mask = mask_l.convert("L")
    if rgb.size != mask.size:
        mask = mask.resize(rgb.size, Image.Resampling.BILINEAR)
    rgba = rgb.convert("RGBA")
    rgba.putalpha(mask)
    return rgba


def build_overlay_preview(
    image_rgb: Image.Image,
    mask_l: Image.Image,
    alpha: float = 0.42,
) -> Image.Image:
    base = image_rgb.convert("RGB")
    mask = mask_l.convert("L")
    if base.size != mask.size:
        mask = mask.resize(base.size, Image.Resampling.BILINEAR)

    base_np = np.array(base, dtype=np.float32)
    mask_np = (np.array(mask, dtype=np.float32) / 255.0)[..., None]

    tint = np.array([30.0, 200.0, 125.0], dtype=np.float32)[None, None, :]
    blend = np.clip(base_np * (1.0 - alpha * mask_np) + tint * (alpha * mask_np), 0, 255)
    return Image.fromarray(blend.astype(np.uint8), mode="RGB")


def build_edge_preview(mask_l: Image.Image) -> Image.Image:
    mask = mask_l.convert("L")
    expanded = mask.filter(ImageFilter.MaxFilter(size=5))
    contracted = mask.filter(ImageFilter.MinFilter(size=5))
    edge_mask = ImageChops.difference(expanded, contracted)
    edge_mask = edge_mask.filter(ImageFilter.GaussianBlur(radius=1))
    edge_preview = Image.new("RGBA", mask.size, (18, 18, 18, 255))
    highlight = Image.new("RGBA", mask.size, (255, 222, 173, 255))
    edge_preview.paste(highlight, mask=edge_mask)
    return edge_preview


def clamp_mode(mode: str) -> str:
    value = (mode or "").strip().lower()
    if value in {"portrait", "hair"}:
        return "portrait"
    if value in {"fashion", "product"}:
        return "fashion"
    if value == "fast":
        return "fast"
    return "portrait"
