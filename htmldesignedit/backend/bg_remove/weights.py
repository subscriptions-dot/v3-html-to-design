from __future__ import annotations

import os
from typing import Dict, Optional


def get_hf_token() -> Optional[str]:
    return (
        os.environ.get("HF_TOKEN")
        or os.environ.get("HUGGINGFACE_HUB_TOKEN")
        or os.environ.get("HUGGINGFACE_TOKEN")
    )


def ensure_cache_dir(path: Optional[str]) -> Optional[str]:
    if not path:
        return None
    os.makedirs(path, exist_ok=True)
    return path


def build_from_pretrained_kwargs(
    cache_dir: Optional[str],
    token: Optional[str],
) -> Dict[str, object]:
    kwargs: Dict[str, object] = {}
    # Avoid meta-tensor initialization paths that fail on some custom remote-code models.
    kwargs["low_cpu_mem_usage"] = False
    if cache_dir:
        kwargs["cache_dir"] = cache_dir
    if token:
        # Transformers/HF support token argument in current versions.
        kwargs["token"] = token
    return kwargs
