"""两条命令共用的：调 GPT 出图、把回图收拾成 pixel-barista 的脚本认得的样子。"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
IMAGEGEN = HERE.parent / "tower" / "lib" / "imagegen.cjs"
SCENE = HERE / "vendor" / "scene"
CHARACTER = HERE / "vendor" / "character"
MAGENTA = (255, 0, 255)


def generate(out: Path, prompt: str, size: str, refs=(), model="gpt-image-2.6"):
    """出一张图。已经有了就不重出：要重出先删掉那张。"""
    if out.exists():
        print(f"已有 {out.name}，不重出")
        return
    out.parent.mkdir(parents=True, exist_ok=True)
    request = {"model": model, "size": size, "prompt": prompt,
               "referenced_image_paths": [str(Path(r).resolve()) for r in refs]}
    spec = out.with_suffix(".json")
    spec.write_text(json.dumps(request, ensure_ascii=False, indent=1))
    subprocess.run(["node", str(IMAGEGEN), str(spec)], check=True)


def flatten(im: Image.Image) -> Image.Image:
    """GPT 有时把洋红底直接给成透明底，垫回洋红，不然抠图脚本会把描边当底色。"""
    im = im.convert("RGBA")
    base = Image.new("RGBA", im.size, MAGENTA + (255,))
    base.alpha_composite(im)
    return base.convert("RGB")


def crop_to(im: Image.Image, w: int, h: int) -> Image.Image:
    """GPT 不一定按要的宽高比出图（要 16:9 回过 2:1），从正中裁回来。"""
    iw, ih = im.size
    cw, ch = min(iw, round(ih * w / h)), min(ih, round(iw * h / w))
    x, y = (iw - cw) // 2, (ih - ch) // 2
    return im.crop((x, y, x + cw, y + ch))


def check_ratio(im: Image.Image, w: int, h: int, name: str):
    """对位用的图不能裁，宽高比差一成分以上就要重出。"""
    got, want = im.size[0] / im.size[1], w / h
    if abs(got / want - 1) > 0.01:
        sys.exit(f"{name} 回来是 {im.size[0]}×{im.size[1]}，要 {w}:{h}。删掉它重跑。")


def limit_colors(im: Image.Image, n: int, rounds=12) -> Image.Image:
    """收到 n 色。按像素数开方加权聚类：直接用 Pillow 的中位切分，火焰、旗子这些面积小的亮色会并进草地里。"""
    px = np.asarray(im.convert("RGB")).reshape(-1, 3)
    colors, back, count = np.unique(px, axis=0, return_inverse=True, return_counts=True)
    # 先并成 8 级一档，聚类只算几千种颜色
    coarse, group = np.unique(colors // 8, axis=0, return_inverse=True)
    group = group.reshape(-1)
    total = np.bincount(group, count)
    mean = np.stack([np.bincount(group, count * colors[:, c]) / total for c in range(3)], 1)
    weight = np.sqrt(total)
    # 起点：每次取离已选颜色最远（乘权重）的一种，结果固定，不用随机
    centers = [mean[np.argmax(total)]]
    dist = ((mean - centers[0]) ** 2).sum(1)
    while len(centers) < min(n, len(mean)):
        centers.append(mean[np.argmax(dist * weight)])
        dist = np.minimum(dist, ((mean - centers[-1]) ** 2).sum(1))
    centers = np.array(centers)
    for _ in range(rounds):
        near = ((mean[:, None] - centers[None]) ** 2).sum(2).argmin(1)
        for k in range(len(centers)):
            w = weight[near == k]
            if len(w):
                centers[k] = (mean[near == k] * w[:, None]).sum(0) / w.sum()
    near = ((mean[:, None] - centers[None]) ** 2).sum(2).argmin(1)
    out = centers.round().astype(np.uint8)[near][group][back.reshape(-1)]
    return Image.fromarray(out.reshape(im.size[1], im.size[0], 3))


def mae(a: Image.Image, b: Image.Image) -> float:
    return float(np.abs(np.asarray(a.convert("RGB"), float) - np.asarray(b.convert("RGB"), float)).mean())
