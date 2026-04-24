from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Tuple


def _env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_int(name: str, default: int, min_value: int, max_value: int) -> int:
    raw = os.environ.get(name)
    if raw is None:
        return default
    try:
        value = int(raw)
    except ValueError:
        return default
    return max(min_value, min(max_value, value))


def _env_float(name: str, default: float, min_value: float, max_value: float) -> float:
    raw = os.environ.get(name)
    if raw is None:
        return default
    try:
        value = float(raw)
    except ValueError:
        return default
    return max(min_value, min(max_value, value))


@dataclass(frozen=True)
class BgRemoveSettings:
    base_model_ids: Tuple[str, ...]
    refine_model_id: str
    refine_enabled: bool
    refine_force_modes: Tuple[str, ...]
    refine_edge_threshold: float
    refine_hole_threshold: float
    strict_startup: bool
    warmup_enabled: bool
    cache_dir: str | None
    mode_fast_res: int
    mode_portrait_res: int
    mode_fashion_res: int
    threshold_fast: float
    threshold_portrait: float
    threshold_fashion: float
    overlay_alpha: float
    default_mode: str

    @staticmethod
    def normalize_mode(mode: str | None) -> str:
        value = (mode or "").strip().lower()
        if value in {"portrait", "hair"}:
            return "portrait"
        if value in {"fashion", "product"}:
            return "fashion"
        if value == "fast":
            return "fast"
        return "portrait"


def build_bg_remove_settings(base_dir: str) -> BgRemoveSettings:
    model_ids_raw = os.environ.get(
        "BG_REMOVE_BASE_MODEL_IDS",
        "bria-rmbg,u2net",
    )
    base_model_ids = tuple(
        model_id.strip() for model_id in model_ids_raw.split(",") if model_id.strip()
    )
    if not base_model_ids:
        base_model_ids = ("u2net",)

    refine_modes_raw = os.environ.get("BG_REMOVE_REFINE_FORCE_MODES", "")
    refine_force_modes = tuple(
        BgRemoveSettings.normalize_mode(x.strip()) for x in refine_modes_raw.split(",") if x.strip()
    )

    cache_dir = os.environ.get("BG_REMOVE_CACHE_DIR")
    if not cache_dir:
        cache_dir = os.path.join(base_dir, "weights")

    return BgRemoveSettings(
        base_model_ids=base_model_ids,
        refine_model_id=os.environ.get("BG_REMOVE_REFINE_MODEL_ID", "ZhengPeng7/BiRefNet"),
        refine_enabled=_env_bool("BG_REMOVE_REFINE_ENABLED", True),
        refine_force_modes=refine_force_modes,
        refine_edge_threshold=_env_float("BG_REMOVE_REFINE_EDGE_THRESHOLD", 0.16, 0.01, 0.6),
        refine_hole_threshold=_env_float("BG_REMOVE_REFINE_HOLE_THRESHOLD", 0.012, 0.001, 0.2),
        strict_startup=_env_bool("BG_REMOVE_STRICT_STARTUP", True),
        warmup_enabled=_env_bool("BG_REMOVE_WARMUP", True),
        cache_dir=cache_dir,
        mode_fast_res=_env_int("BG_REMOVE_FAST_RES", 640, 256, 2048),
        mode_portrait_res=_env_int("BG_REMOVE_PORTRAIT_RES", 1024, 256, 2048),
        mode_fashion_res=_env_int("BG_REMOVE_FASHION_RES", 1280, 256, 2048),
        threshold_fast=_env_float("BG_REMOVE_FAST_THRESHOLD", 0.58, 0.05, 0.95),
        threshold_portrait=_env_float(
            "BG_REMOVE_PORTRAIT_THRESHOLD", 0.50, 0.05, 0.95
        ),
        threshold_fashion=_env_float("BG_REMOVE_FASHION_THRESHOLD", 0.55, 0.05, 0.95),
        overlay_alpha=_env_float("BG_REMOVE_OVERLAY_ALPHA", 0.42, 0.05, 0.95),
        default_mode=BgRemoveSettings.normalize_mode(
            os.environ.get("BG_REMOVE_DEFAULT_MODE", "portrait")
        ),
    )
