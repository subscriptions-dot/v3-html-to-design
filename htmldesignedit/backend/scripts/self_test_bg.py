from __future__ import annotations

import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw

CURRENT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = CURRENT_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import build_bg_remove_settings
from bg_remove.service import BgRemoveService


def make_demo_image() -> Image.Image:
    img = Image.new("RGB", (960, 640), (240, 240, 242))
    draw = ImageDraw.Draw(img)
    draw.ellipse((120, 110, 520, 590), fill=(40, 118, 220))
    draw.rectangle((510, 190, 860, 560), fill=(220, 140, 30))
    draw.text((80, 40), "BG Remove Pro Self-Test", fill=(25, 25, 25))
    return img


def main() -> int:
    settings = build_bg_remove_settings(str(BACKEND_DIR))
    service = BgRemoveService(settings)
    service.load()

    mode = os.environ.get("BG_REMOVE_SELF_TEST_MODE", "portrait")
    sample = make_demo_image()
    result = service.process(sample, mode=mode, return_overlay=True)

    out_dir = BACKEND_DIR / "model_cache" / "bg_remove_self_test"
    out_dir.mkdir(parents=True, exist_ok=True)
    sample.save(out_dir / "input.png")
    result["mask_image"].save(out_dir / "mask.png")
    result["cutout_image"].save(out_dir / "cutout.png")
    if result["overlay_image"] is not None:
        result["overlay_image"].save(out_dir / "overlay.png")

    print("Self-test complete")
    print("Output dir:", out_dir)
    print("Meta:", result["meta"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
