"""等距像素场景：python3 barista/scene.py barista/specs/<名字>.json

先出一张整图定构图，缩到 640×360，再切成 9 块（每块 256×144，互相重叠）逐块重画成清楚的像素，
沿最不显眼的线拼回去，收颜色。一共出 10 张图。
设定里写了 world（一张 3D 白模的目录）就照白模的布局画。中间文件和结果在 barista/out/<名字>/。
"""
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

import common as C

sys.path.insert(0, str(C.HERE.parent / "world"))
import shoot  # noqa: E402

W, H = 640, 360
# 每一轮里的块互不依赖，可以同时出；下一轮要接着上一轮画好的边
WAVES = [["C0"], ["T1", "T2", "T3", "T4"], ["T5", "T6", "T7", "T8"]]

STYLE = """2:1 isometric (30 degree elevation) hand-pixeled RPG game scene, 640x360 logical pixels, 16:9.
1px dark plum outlines (#2a1b24), 3-4 flat tones per material, clear silhouettes, crisp square pixel blocks.
No people, no animals, no text, no UI, no blur, no gradients.
Scene: """

TILE = """Re-pixelize Image 1 into razor-sharp hand-pixeled 2:1 isometric pixel art on an EXACT 256x144 logical pixel grid
(chunky square nearest-neighbor blocks). Unified 1px dark plum outlines (#2a1b24), flat 3-4 tone clusters,
zero blur, zero gradients, zero pure black. ZERO SHIFT, ZERO ZOOM: keep every object of Image 1 at its exact
position, size and colour, add nothing, remove nothing. No people, no text. Same 16:9 framing."""

# 有白模时，布局照白模，模型只管画
WORLD = """Image 1 is a plain 3D blockout of this exact scene. Paint over it: keep the camera, the framing and every building, wall, road, tree and prop
at its exact position, footprint and height. Same number of objects. Replace the grey boxes with finished art. Fill empty ground only with grass, small stones and bushes.
What the blocks are: """

JOIN = """ Parts of Image 1 that are already crisp pixel art are finished: keep them unchanged and continue them seamlessly.
Match the pixel block size, outlines, ground colours and craft of Image 2."""


def domino(*args):
    out = subprocess.run([sys.executable, str(C.SCENE / "domino_v52.py"), *map(str, args)],
                         check=True, capture_output=True, text=True).stdout
    return out.strip()


def forge(guide: Path, work: Path, draw) -> Path:
    """guide 是 640×360 的底图；draw(块名, 对位图, 样板图或 None, 输出路径) 负责出图。"""
    domino("init", "--guide", guide, "--out", work, "--erode-margin", 12)
    swatch = work / "swatch.png"
    for wave in WAVES:
        for t in wave:
            domino("guide", "--work", work, "--tile", t)

        def one(t):
            raw = work.parent / "tiles" / f"{t}.png"
            draw(t, work / t / "guide_1344x756.png", None if t == "C0" else swatch, raw)
            C.check_ratio(Image.open(raw), 16, 9, raw.name)
            return raw
        with ThreadPoolExecutor(4) as pool:
            raws = list(pool.map(one, wave))
        for t, raw in zip(wave, raws):
            print(domino("commit", "--work", work, "--tile", t, "--raw", raw, "--max-shift", 3, "--extract", "median"))
        if wave == ["C0"]:
            Image.open(work / "C0" / "aligned_256x144.png").resize((1344, 756), Image.Resampling.NEAREST).save(swatch)
    out = work / "joined.png"
    domino("restitch", "--work", work, "--out", out, "--margin", 12)
    bad = [t for t in json.loads((work / "plan.json").read_text())["tiles"]
           if t["overlap_mae"] > 12 or t["shift"] != [0, 0]]
    for t in bad:
        print(f"注意：{t['name']} 没对齐（偏移 {t['shift']}，接边差 {t['overlap_mae']}），删掉 tiles/{t['name']}.png 重跑")
    return out


def main():
    spec_path = Path(sys.argv[1])
    spec = json.loads(spec_path.read_text())
    out = C.HERE / "out" / spec_path.stem
    model = spec.get("model", "gpt-image-2.6")
    shell = out / "shell.png"
    refs, prompt = [spec_path.parent / r for r in spec.get("refs", [])], STYLE + spec["scene"]
    if "world" in spec:
        shot = out / "blockout.png"
        out.mkdir(parents=True, exist_ok=True)
        shoot.shoot(spec_path.parent / spec["world"]).save(shot)
        refs, prompt = [shot, *refs], STYLE + WORLD + spec["scene"]
    C.generate(shell, prompt, "1536x864", refs, model)
    guide = out / "guide.png"
    C.crop_to(Image.open(shell).convert("RGB"), W, H).resize((W, H), Image.Resampling.BOX).save(guide)

    def draw(t, image, swatch, raw):
        C.generate(raw, TILE + (JOIN if swatch else ""), "1536x864", [image] + ([swatch] if swatch else []), model)
    joined = forge(guide, out / "work", draw)
    final = out / f"{spec_path.stem}.png"
    C.limit_colors(Image.open(joined), spec.get("colors", 64)).save(final, optimize=True)
    print(f"出好了：{final}")


if __name__ == "__main__":
    main()
