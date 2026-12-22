"""不联网的检查：python3 barista/test.py。用假的回图走一遍切块、拼回、抠底。"""
import random
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

import common as C
import scene
import sprite


def pattern(w, h):
    rnd = random.Random(7)
    im = Image.new("RGB", (w, h), (70, 60, 90))
    d = ImageDraw.Draw(im)
    for _ in range(260):
        x, y, s = rnd.randrange(w), rnd.randrange(h), rnd.randrange(4, 30)
        d.rectangle((x, y, x + s, y + s // 2), fill=tuple(rnd.randrange(30, 220) for _ in range(3)), outline=(42, 27, 36))
    return im


def test_scene(tmp):
    src = pattern(scene.W, scene.H)
    src.save(tmp / "guide.png")

    def draw(t, image, swatch, raw):
        assert (swatch is None) == (t == "C0")
        raw.parent.mkdir(exist_ok=True)
        # 和接口的实际回图一样大
        Image.open(image).resize((1672, 941), Image.Resampling.NEAREST).save(raw)
    out = Image.open(scene.forge(tmp / "guide.png", tmp / "work", draw))
    assert out.size == (640, 360)
    assert C.mae(out, src) < 1.5, C.mae(out, src)
    few = C.limit_colors(out, 64)
    assert len(few.getcolors(1 << 20)) <= 64
    # 大片灰底上一小点火焰色，收完还得是火焰色
    im = pattern(320, 180)
    im.paste((255, 150, 30), (10, 10, 14, 14))
    r, g, b = C.limit_colors(im, 64).getpixel((12, 12))
    assert abs(r - 255) + abs(g - 150) + abs(b - 30) < 60, (r, g, b)


def test_ratio():
    assert C.crop_to(Image.new("RGB", (1774, 887)), 16, 9).size == (1577, 887)
    assert C.crop_to(Image.new("RGB", (1000, 1000)), 16, 9).size == (1000, 562)
    C.check_ratio(Image.new("RGB", (1672, 941)), 16, 9, "x")
    try:
        C.check_ratio(Image.new("RGB", (1774, 887)), 16, 9, "x")
    except SystemExit:
        return
    raise AssertionError("2:1 的图应该拦下")


def test_sprite(tmp):
    # 4 个带黑描边的方块人，透明底：垫回洋红以后每帧一个，描边还在
    k = 9
    card = Image.new("RGBA", (192 * k, 108 * k), (0, 0, 0, 0))
    d = ImageDraw.Draw(card)
    for i in range(4):
        x = i * 48 + 12
        d.rectangle((x * k, 30 * k, (x + 24) * k - 1, 84 * k - 1), fill=(0, 0, 0, 255))
        # 身上铺满逐格不同的颜色：脚本靠颜色跳变认格距
        rnd = random.Random(3)
        for gy in range(31, 83):
            for gx in range(x + 1, x + 23):
                c = rnd.choice([(200, 120, 40, 255), (230, 170, 80, 255), (30, 60, 200, 255), (120, 70, 40, 255)])
                d.rectangle((gx * k, gy * k, gx * k + k - 1, gy * k + k - 1), fill=c)
    card.save(tmp / "walk.png")
    sprite.extract(tmp / "walk.png", sprite.RIGS["side"], tmp / "strip.png")
    strip = Image.open(tmp / "strip.png").convert("RGBA")
    assert strip.size == (256, 64)
    for i in range(4):
        cell = strip.crop((i * 64, 0, i * 64 + 64, 64))
        x0, y0, x1, y1 = cell.getchannel("A").getbbox()
        assert abs((x1 - x0) - 24) <= 1 and abs((y1 - y0) - 54) <= 1, (i, x0, y0, x1, y1)
        assert sum(cell.getpixel(((x0 + x1) // 2, y0))[:3]) < 60
        assert not any(p[3] and p[0] > 200 and p[1] < 60 and p[2] > 200 for _, p in cell.getcolors(4096))


def test_world():
    """每张白模：站得住、路走得通、拍出来铺满画面、地点都在画面里。"""
    for world in sorted(p.parent for p in (C.HERE.parent / "world").glob("*/world.json")):
        subprocess.run(["node", str(scene.shoot.SKILL / "check-world.mjs"), str(world / "world.json")],
                       check=True, stdout=subprocess.DEVNULL)
        assert scene.shoot.shoot(world).size == (1280, 720)
        for name, (x, y) in scene.shoot.spots(world).items():
            assert 0 <= x < 640 and 0 <= y < 360, (world.name, name, x, y)


if __name__ == "__main__":
    test_world()
    test_ratio()
    for t in (test_scene, test_sprite):
        with tempfile.TemporaryDirectory() as d:
            t(Path(d))
    print("barista 检查通过")
