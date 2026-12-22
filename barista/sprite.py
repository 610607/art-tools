"""角色动作：python3 barista/sprite.py barista/specs/<名字>.json

先照设定画一张定样，再一次画完整条动作（人形侧视 4 帧，四足 8 帧），抠底缩到 64×64 一格的横条。
一共出 2 张图。姿势卡从 pixel-barista 的角色仓库按固定提交取，放 barista/out/.cards/。
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

import common as C

RIGS = {
    # 人形侧视，朝右。动作 walk、run、jump、idle
    "side": dict(archetype="side_chibi_64", size="2560x1440", ratio=(16, 9), frames=4,
                 pose="mannequins/side_chibi_64/side2/cards/ref_pose_idle_R.png",
                 card="mannequins/side_chibi_64/side2/cards/ref2_{cycle}_R_1x4.png",
                 grid="4 characters in one row, 192x108 virtual pixels"),
    # 四足。体型 cat_chibi、dog_shiba、teacup_piggy、fox_spirit；动作 walk、run、idle；朝向 S、SE、E、NE、N
    "quad": dict(archetype="quad_pet_64", size="2048x1536", ratio=(4, 3), frames=8,
                 pose="mannequins/quad_pet_64/{body}/iso8/ref1_pose_SE.png",
                 card="mannequins/quad_pet_64/{body}/iso8/cards/ref2_{cycle}_{dir}_2x4.png",
                 grid="2 rows x 4 columns, 200x150 virtual pixels"),
}

CRAFT = """Crisp hand-pixeled game sprite, square pixel blocks, 1px dark closed outline, 3-4 flat tones per material,
flat solid pure magenta #FF00FF background, no shadow, no ground, no text, no grid lines, no blur."""

REF = """Draw this character in the exact pose, proportions, facing and virtual pixel grid of the grey mannequin in Image 1.
The mannequin's greys are pose coding only, do not copy them. {more}
Character: {who}
""" + CRAFT

ACTION = """Dress every grey mannequin pose in Image 2 ({grid}) as the exact character of Image 1.
Keep each pose, slot position, limb angle, foot placement and height of Image 2.
Keep the design, colours, face and pixel size of Image 1 identical in every frame; do not redraw highlights between frames.
The mannequin's greys are pose coding only, do not copy them. Frames never touch each other.
""" + CRAFT


def cards() -> Path:
    src = json.loads((C.HERE / "vendor" / "source.json").read_text())["character"]
    at = C.HERE / "out" / ".cards" / src["commit"][:12]
    if not at.exists():
        # 先取到临时目录再改名：两条命令同时跑、或取到一半断了都不会留下半份
        at.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=at.parent) as tmp:
            got = Path(tmp) / "repo"
            got.mkdir()
            for args in (["init", "-q"], ["fetch", "-q", "--depth", "1", src["repo"], src["commit"]],
                         ["checkout", "-q", "FETCH_HEAD", "--", "mannequins"]):
                subprocess.run(["git", "-C", str(got), *args], check=True)
            if not at.exists():
                got.rename(at)
    return at


def clean_edge(strip: Path):
    """洋红底渗进深色描边，抠完剩下暗红的杂点：只把最外圈的这种格子换成描边色。"""
    px = np.asarray(Image.open(strip).convert("RGBA")).copy()
    solid = np.pad(px[..., 3] > 0, 1)
    inner = solid[:-2, 1:-1] & solid[2:, 1:-1] & solid[1:-1, :-2] & solid[1:-1, 2:]
    r, g = px[..., 0].astype(int), px[..., 1].astype(int)
    px[(px[..., 3] > 0) & ~inner & (g < 32) & (r < 130) & (r - g > 30)] = (42, 27, 36, 255)
    Image.fromarray(px).save(strip)


def extract(raw: Path, rig: dict, strip: Path) -> dict:
    """抠底、缩到格子，查有没有出框、少帧。"""
    im = C.flatten(Image.open(raw))
    C.check_ratio(im, *rig["ratio"], raw.name)
    flat = raw.with_name(raw.stem + "-flat.png")
    im.save(flat)
    out = subprocess.run([sys.executable, str(C.CHARACTER / "extract_nb3_strip.py"), "--input", str(flat),
                          "--archetype", rig["archetype"], "--output", str(strip)],
                         check=True, capture_output=True, text=True).stdout
    report = json.loads(out)
    clean_edge(strip)
    alpha = Image.open(strip).convert("RGBA").getchannel("A")
    for i in range(rig["frames"]):
        box = alpha.crop((i * 64, 0, i * 64 + 64, 64)).getbbox()
        if not box:
            print(f"注意：第 {i + 1} 帧是空的")
        elif box[1] == 0 or box[0] == 0 or box[2] == 64:
            print(f"注意：第 {i + 1} 帧碰到格子边，可能被裁掉了")
    return report


def main():
    spec_path = Path(sys.argv[1])
    spec = json.loads(spec_path.read_text())
    rig, cycle = RIGS[spec["rig"]], spec.get("cycle", "walk")
    fill = dict(cycle=cycle, body=spec.get("body", "dog_shiba"), dir=spec.get("dir", "E"))
    out, model, at = C.HERE / "out" / spec_path.stem, spec.get("model", "gpt-image-2.6"), cards()
    refs = [spec_path.parent / r for r in spec.get("refs", [])]
    more = "The other images show the character's design and our pixel style." if refs else ""
    C.generate(out / "ref.png", REF.format(who=spec["who"], more=more), "1024x1024",
               [at / rig["pose"].format(**fill), *refs], model)
    raw = out / f"{cycle}.png"
    C.generate(raw, ACTION.format(grid=rig["grid"]), rig["size"], [out / "ref.png", at / rig["card"].format(**fill)], model)
    strip = out / f"{spec_path.stem}-{cycle}.png"
    extract(raw, rig, strip)
    print(f"出好了：{strip}（{rig['frames']} 帧，每帧 64×64）")


if __name__ == "__main__":
    main()
