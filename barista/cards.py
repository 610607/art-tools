"""tower 地区牌、营地牌的图窗：从 barista/scenes/ 的场景图裁出来，拼成 tower/dist/scenes.png 和 scenes.json。

python3 barista/cards.py            核对 dist/ 里的是最新的（自动检查跑这个）
python3 barista/cards.py --publish  写进 dist/，接着在 tower/ 跑 npm run release 重写清单

地区牌用整张场景缩到图窗大小；营地牌按原大小取场景里的一角。取哪里写在 cards.json：
top 是整张图从第几行取起，at 是一角的左上角，focus 是小牌只露中间一截时对准的横坐标（图窗里的格）。
"""
import json
import sys

import numpy as np
from PIL import Image

import common as C

CONFIG = json.loads((C.HERE / "cards.json").read_text())
DIST = C.HERE.parent / "tower" / "dist"
W, H = CONFIG["size"]
COLS = 3


def scene(name):
    im = Image.open(C.HERE / "scenes" / f"{name}.png").convert("RGB")
    assert im.size == (640, 360), name
    return im


def tiles():
    """(key, 图, focus)。key 照 tower 的：map:<地区>、camp:<营地>。"""
    for name, c in CONFIG["areas"].items():
        h = round(640 * H / W)
        assert 0 <= c["top"] <= 360 - h, name
        im = scene(name).crop((0, c["top"], 640, c["top"] + h)).resize((W, H), Image.Resampling.BOX)
        yield "map:" + name, C.limit_colors(im, 64), c["focus"]
    for name, c in CONFIG["camps"].items():
        x, y = c["at"]
        assert 0 <= x <= 640 - W and 0 <= y <= 360 - H, name
        yield "camp:" + name, scene(c["from"]).crop((x, y, x + W, y + H)), c["focus"]


def build():
    found = list(tiles())
    sheet = Image.new("RGB", (COLS * W, -(-len(found) // COLS) * H))
    table = {}
    for n, (key, im, focus) in enumerate(found):
        sheet.paste(im, (n % COLS * W, n // COLS * H))
        table[key] = {"at": n, "focus": focus}
    data = {"size": [W, H], "cols": COLS, "tiles": table}
    return C.limit_colors(sheet, 256), json.dumps(data, ensure_ascii=False, indent=1) + "\n"


def check(sheet, table):
    old = Image.open(DIST / "scenes.png").convert("RGB")
    same = old.size == sheet.size and np.array_equal(np.asarray(old), np.asarray(sheet))
    if not same or (DIST / "scenes.json").read_text(encoding="utf-8") != table:
        sys.exit("dist/scenes.png、scenes.json 不是最新的：跑 python3 barista/cards.py --publish，再在 tower/ 跑 npm run release")


if __name__ == "__main__":
    sheet, table = build()
    if "--publish" in sys.argv:
        palette, index = np.unique(np.asarray(sheet).reshape(-1, 3), axis=0, return_inverse=True)
        flat = Image.fromarray(index.reshape(sheet.height, sheet.width).astype(np.uint8), "P")
        flat.putpalette(palette.tobytes())
        flat.save(DIST / "scenes.png", optimize=True)
        (DIST / "scenes.json").write_text(table, encoding="utf-8")
    check(sheet, table)
    print(f"牌面场景 {len(json.loads(table)['tiles'])} 张，{(DIST / 'scenes.png').stat().st_size // 1024} KB")
