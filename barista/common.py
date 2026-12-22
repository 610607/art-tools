"""三个脚本共用的路径，加上 lib/pixel.py 里各流程共用的出图、裁图、收颜色。"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "lib"))
from pixel import MAGENTA, check_ratio, crop_to, flatten, generate, limit_colors  # noqa: E402,F401

SCENE = HERE / "vendor" / "scene"
CHARACTER = HERE / "vendor" / "character"


def mae(a: Image.Image, b: Image.Image) -> float:
    return float(np.abs(np.asarray(a.convert("RGB"), float) - np.asarray(b.convert("RGB"), float)).mean())
