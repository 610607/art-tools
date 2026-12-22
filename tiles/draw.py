"""出图：python3 tiles/draw.py [哪几张…]。照 sheets.json 出到 tiles/out/raw/，已有的不重出。

接口地址和密钥走环境变量（见 barista/README.md）。参考图是同地区的场景图，放大三倍喂进去。
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "barista"))
import common as C  # noqa: E402

SHEETS = json.loads((HERE / "sheets.json").read_text())
RAW = HERE / "out" / "raw"


def draw(name):
    s = SHEETS[name]
    ref = HERE / "out" / "ref" / f"{s['scene']}.png"
    if not ref.exists():
        im = Image.open(HERE.parent / "barista" / "scenes" / f"{s['scene']}.png").convert("RGB")
        im.resize((im.width * 3, im.height * 3), Image.Resampling.NEAREST).save(ref)
    C.generate(RAW / f"{name}.png", s["prompt"], s["size"], [ref])


if __name__ == "__main__":
    (HERE / "out" / "ref").mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(draw, sys.argv[1:] or SHEETS))
