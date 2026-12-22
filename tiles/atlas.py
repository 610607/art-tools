"""parts/ 单件和 ground/ 纹理 → atlas.png、atlas.json。

有原始出图时（out/raw/）先用 `python3 atlas.py ground` 重出 ground/ 里的地面纹理。
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

R = Path(__file__).resolve().parent
sys.path.insert(0, str(R.parent / "barista"))
import common as C  # noqa: E402

read = lambda n: json.loads((R / n).read_text())  # noqa: E731
# 围栏条：去掉两头，把柱子间距拉到整格（一格边 = 16 像素宽）。起点、终点、拉到多宽
STRIPS = {"palisade": (0, 197, 192), "ironfence": (0, 184, 192), "lowwall": (2, 201, 192), "castlewall": (17, 180, 160),
          "railfence": (0, 192, 192), "cliff": (2, 199, 192), "marblewall": (0, 163, 160), "darkwall": (3, 197, 192),
          "balustrade": (3, 196, 192), "hedgewall": (3, 193, 192), "stakes": (0, 204, 192), "drystone": (3, 199, 192)}


def seam(a, b):
    """两条重叠带沿差别最小的竖缝拼起来：左边用 b，右边用 a。"""
    c = ((a.astype(int) - b) ** 2).sum(2).astype(float)
    for y in range(1, len(c)):
        up = np.pad(c[y - 1], 1, constant_values=9e9)
        c[y] += np.minimum(np.minimum(up[:-2], up[2:]), up[1:-1])
    x, m = int(c[-1].argmin()), np.zeros(c.shape, bool)
    for y in range(len(c) - 1, -1, -1):
        m[y, :x] = True
        if y:
            lo = max(0, x - 1)
            x = lo + int(c[y - 1, lo:x + 2].argmin())
    return np.where(m[..., None], b, a)


def loop(t, o=28):
    """裁成上下左右都能接着铺的纹理。"""
    for _ in range(2):
        w = t.shape[1]
        u = t[:, :w - o].copy()
        u[:, :o] = seam(t[:, :o], t[:, w - o:])
        t = u.transpose(1, 0, 2)
    return t


def grounds():
    (R / "ground").mkdir(exist_ok=True)
    for name, s in read("sheets.json").items():
        if "terrains" not in s:
            continue
        g = Image.open(R / "out" / "raw" / f"{name}.png").convert("RGB")
        h = g.width // 2
        for i, n in enumerate(s["terrains"]):
            if not n:
                continue
            q = np.asarray(g.crop((i % 2 * h + 6, i // 2 * h + 6, i % 2 * h + h - 4, i // 2 * h + h - 4)))
            p = g.width / 256
            k = ((np.arange(int(q.shape[0] / p)) + .5) * p).astype(int)
            C.limit_colors(Image.fromarray(loop(q[np.ix_(k, k)])), 6).save(R / "ground" / f"{n}.png", optimize=True)


def main():
    items = {}
    for n in read("objects.json"):
        items[n] = np.asarray(Image.open(R / "parts" / f"{n}.png").convert("RGBA"))
    for n in [*read("fences.json"), "cliff"]:
        a = np.asarray(Image.open(R / "parts" / f"{n}.png").convert("RGBA"))
        x0, x1, w = STRIPS[n]
        a = a[:, x0:x1]
        a = a[:, (np.arange(w) * a.shape[1] / w).astype(int)]
        items["wall:" + n] = a[np.nonzero(a[..., 3].any(1))[0][0]:]
    # 物件和围栏一起收到 96 色；地面各自已经是 6 色
    solid = [a[a[..., 3] > 0][:, :3] for a in items.values()]
    few = np.asarray(C.limit_colors(Image.fromarray(np.concatenate(solid)[None]), 96))[0]
    k = 0
    for n, a in items.items():
        a = a.copy()
        m = a[..., 3] > 0
        a[m, :3] = few[k:k + m.sum()]
        a[~m] = 0
        k += m.sum()
        items[n] = a
    for n in read("terrains.json"):
        t = np.asarray(Image.open(R / "ground" / f"{n}.png").convert("RGB"))
        items["tex:" + n] = np.dstack([t, np.full(t.shape[:2], 255, np.uint8)])
    width, at, x, y, row = 1024, {}, 0, 0, 0
    for n in sorted(items, key=lambda k: (-items[k].shape[0], k)):
        h, w = items[n].shape[:2]
        if x + w > width:
            x, y, row = 0, y + row + 1, 0
        at[n] = [x, y, w, h]
        x, row = x + w + 1, max(row, h)
    o = np.zeros((y + row, width, 4), np.uint8)
    for n, (x, y, w, h) in at.items():
        o[y:y + h, x:x + w] = items[n]
    colors, back = np.unique(o.reshape(-1, 4), axis=0, return_inverse=True)
    assert len(colors) <= 256 and not colors[0].any(), len(colors)
    im = Image.fromarray(back.reshape(o.shape[:2]).astype(np.uint8), "P")
    im.putpalette(colors[:, :3].tobytes())
    im.save(R / "atlas.png", optimize=True, transparency=0)
    (R / "atlas.json").write_text(json.dumps(at, separators=(",", ":")) + "\n")
    print(im.size, f"{len(items)} 件，{len(colors)} 色，{(R / 'atlas.png').stat().st_size // 1000} KB")


if __name__ == "__main__":
    if sys.argv[1:] == ["ground"]:
        grounds()
    old = np.asarray(Image.open(R / "atlas.png").convert("RGBA")) if sys.argv[1:] == ["--check"] else None
    main()
    if old is not None and not np.array_equal(old, np.asarray(Image.open(R / "atlas.png").convert("RGBA"))):
        sys.exit("atlas.png 和 parts/、ground/ 对不上，跑 python3 tiles/atlas.py 再提交")
