"""把 3D 白模拍成等距底图：python3 world/shoot.py world/village [输出.png]

机位和 barista/ 的场景一样：正等距、仰角 30 度、16:9。同时算出每个地点落在 640×360 图上的坐标，
裁营地牌时直接用。拍哪里写在 world.json 旁边的 view.json：center 是画面中心的 [x, z]，width 是画面横向多少米。
"""
import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
SKILL = HERE.parent / ".claude" / "skills" / "hd2d-world-builder" / "scripts"
W, H = 1280, 720
# 白模原本几乎全白，出图认不出路和草地：按用途上底色
FLOOR = {"land": "6f7a52", "deck": "9a93a6", "bridge": "a98a63", "ramp": "9a93a6", "stairs": "b4adbd"}
R2, SIN, COS = math.sqrt(2), 0.5, math.cos(math.radians(30))

DUMP = """
import {pathToFileURL as u} from 'node:url'
const [dir,file]=process.argv.slice(1)
const {load}=await import(u(dir+'/check-world.mjs')), {geometry}=await import(u(dir+'/geometry.mjs'))
const {w}=load(file)
process.stdout.write(JSON.stringify({w,parts:geometry(w)}))
"""


def load(world: Path):
    out = subprocess.run(["node", "--input-type=module", "-e", DUMP, "--", str(SKILL), str(world / "world.json")],
                         check=True, capture_output=True, text=True).stdout
    data = json.loads(out)
    view = json.loads((world / "view.json").read_text())
    return data["w"], data["parts"], view


def project(p, view, width=W):
    """世界坐标 (x, y, z) → 图上的 (列, 行, 离镜头远近)。"""
    p = np.asarray(p, float)
    k = width / view["width"]
    x, y, z = p[..., 0] - view["center"][0], p[..., 1], p[..., 2] - view["center"][1]
    return np.stack([width / 2 + (x - z) / R2 * k,
                     width * 9 / 32 + ((x + z) / R2 * SIN - y * COS) * k,
                     (x + z) / R2 * COS + y * SIN], -1)


def color(part, w):
    kind, n = part["name"].split("_")[:2]
    if kind == "Floor":
        return FLOOR[w["floors"][int(n)]["type"]]
    return part["color"]


def shoot(world: Path) -> Image.Image:
    w, parts, view = load(world)
    image = np.full((H, W, 3), 40, np.uint8)
    depth = np.full((H, W), -np.inf)
    light = np.array([0.35, 0.85, 0.55])
    light /= np.linalg.norm(light)
    for part in parts:
        rgb = np.array([int(color(part, w)[i:i + 2], 16) for i in (0, 2, 4)], float)
        points = project(np.reshape(part["positions"], (-1, 3, 3)), view)
        normals = np.reshape(part["normals"], (-1, 3, 3))[:, 0]
        for tri, normal in zip(points, normals):
            x0, y0 = np.maximum(np.floor(tri[:, :2].min(0)), 0).astype(int)
            x1, y1 = np.minimum(np.ceil(tri[:, :2].max(0)) + 1, (W, H)).astype(int)
            (ax, ay, az), (bx, by, bz), (cx, cy, cz) = tri
            area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
            if x0 >= x1 or y0 >= y1 or abs(area) < 1e-9:
                continue
            gy, gx = np.mgrid[y0:y1, x0:x1] + 0.5
            u = ((bx - gx) * (cy - gy) - (by - gy) * (cx - gx)) / area
            v = ((cx - gx) * (ay - gy) - (cy - gy) * (ax - gx)) / area
            z = u * az + v * bz + (1 - u - v) * cz
            old = depth[y0:y1, x0:x1]
            hit = (u >= 0) & (v >= 0) & (u + v <= 1) & (z > old)
            old[hit] = z[hit]
            shade = 1.1 if part["glow"] else 0.55 + 0.5 * max(0, float(normal @ light))
            image[y0:y1, x0:x1][hit] = np.clip(rgb * shade, 0, 255)
    if np.isinf(depth).any():
        sys.exit(f"{world.name}：画面里有没铺到地面的角，把 world.json 的草地铺大，或改 view.json")
    return Image.fromarray(image)


def spots(world: Path):
    """地点名 → 640×360 图上的 [列, 行]。"""
    w = json.loads((world / "world.json").read_text())
    view = json.loads((world / "view.json").read_text())
    return {name: [round(float(n)) for n in project([x, y, z], view, 640)[:2]] for name, x, z, y in w["spots"]}


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else HERE / "out" / folder.name / "shot.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    shoot(folder).save(out)
    print(f"拍好了：{out}")
    for name, at in spots(folder).items():
        print(f"  {name} {at}")
