# 地块拼地图

等距像素地图，一格一格拼，做法类似 RPG Maker：相邻的不同地形自动过渡，上面分层摆围栏和物件。地图是一份 JSON，可以手写、在页面里刷，或按地区随机生成。

编辑页：`python3 tiles/build.py` 出的 `tiles/out/index.html`，单个文件，双击就能开。

## 地图格式

```json
{
  "size": [4, 3],
  "legend": {"g": "grass", "w": "water"},
  "ground": ["gggg", "ggww", "gggw"],
  "level": ["1100", "0000", "0000"],
  "fences": [["palisade", 0, 0, "n", 2]],
  "objects": [["pine-a", 0, 2], ["hall~", 1, 0]]
}
```

- `ground`：每格一个字，`legend` 说明是哪种地形。`level`：每格 0–3，可以不写。
- `fences`：样式、x、y、边（`n` 北、`w` 西）、连续几格。
- `objects`：名字、x、y，后面可加像素偏移。名字带 `~` 是左右翻转。

格子 32×16，一级高 12 像素。画的次序：地形和坡面，围栏，物件，按前后遮挡排。

## 过渡怎么来

`render.js` 逐像素看相邻四格的地形，决定这个像素归谁。`terrains.json` 里排在后面的盖住前面的，`edge` 定边缘样子：`grass`、`snow` 毛糙，`hard` 描边，`liquid` 有岸，`soft` 平滑。所以一种地形只要一张能平铺的纹理，不用画两两之间的过渡图。

## 命令

```sh
node tiles/cli.js random village 5 out.json   # 随机一张
node tiles/cli.js draw out.json out.png 2     # JSON 画成图，2 倍
python3 tiles/build.py                        # 编辑页 → tiles/out/index.html
node tiles/test.js                            # 检查
python3 tiles/atlas.py --check                # 图集和单件一致
```

## 加东西

- **地形**：`ground/<名字>.png` 放一张能平铺的纹理，`terrains.json` 加一行，跑 `atlas.py`。
- **物件**：`parts/<名字>.png`，`objects.json` 加一行（名字、类别、占几格），跑 `atlas.py`。
- **围栏**：同上，表是 `fences.json`，取哪一段写在 `atlas.py` 的 `STRIPS`。
- **样板**：`plots.json`，8×8 格一块，随机生成时用。`hub` 是接路的格子，没有就写 `wild`。
- **地区**：`regions.json`，用哪些地形、样板和树。

用 GPT 出新图：`sheets.json` 加一张，`python3 tiles/draw.py <名字>` 出图（`IMAGE_API_BASE` 见 `lib/imagegen.cjs`），`python3 tiles/cut.py <名字>` 切成单件。地面纹理用 `atlas.py ground` 从原图重切。原始出图在 `tiles/out/raw/`，是母图，不进仓库，清单在 `masters.sha256`。

## 还没有

水面和熔岩不会动。建筑只有一个朝向，翻转是镜像。地图外沿的石边只有一种。
