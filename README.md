# 美术工具

先在这张表里找要做的图，再看那一行的说明。仓库约定（成品包、母图、自动检查）在 [AGENTS.md](AGENTS.md)。

## 要做什么图，用哪个

| 要做的图 | 工具 | 怎么开始 | 游戏里 |
| --- | --- | --- | --- |
| 单位头像（48×48 胸像） | [tower/portraits](tower/portraits/README.md) | 写请求、出母图，`portraits.json` 加一行，`node run.cjs portraits` | 在用 |
| 冒险者、守方人形的换装部件 | [adventurers](tower/adventurers/WORKFLOW.md)、[defenders/dolls](tower/defenders/dolls/WORKFLOW.md) | 照说明出一批四人的母图，`node run.cjs workshop:battle` | 在用（拼头像、衣装） |
| 道具、宝箱、界面图标 | [defenders/treasury](tower/defenders/treasury/README.md) | 母图放进 `src/`，`node defenders/treasury/bake.cjs --publish` 出图集 | 在用 |
| 地区牌、营地牌、场景图（640×360） | [barista](barista/README.md) `scene.py` | `specs/` 写一份设定，约 3 分钟一张 | 在用 |
| 从一格一格的地块拼地图 | [tiles](tiles/README.md) | 编辑页里刷，或 `node tiles/cli.js random` | 还没接 |
| 场景的布局、能走的 3D 白模 | [world](world/README.md) | 写 `world.json`，拍成底图再给 `barista` 画 | 只在出图时用 |
| 会走会跑的小人（64×64 动作） | [barista](barista/README.md) `sprite.py` | `specs/` 写一份设定，约 1 分钟一条 | 还没接，全身线冻结 |
| 战斗小人、骨架动作 | [tower/battle](tower/battle/WORKFLOW.md)、`tower/motion/` | `node run.cjs workshop:battle` | 冻结：不删，不再加 |
| 兽形整只（待机、出手、受击、倒地） | [defenders/beasts](tower/defenders/beasts/README.md) | `node run.cjs beasts` | 冻结：不删，不再加 |

表里 `node` 开头的，除了 `tiles` 那条，都在 `tower/` 里跑。`node run.cjs --list` 看全部步骤，整条流程见 [tower/README.md](tower/README.md)。

不在这个仓库的：

- 边框、币章、符文图标、石墙和旗帜由代码画，在 `610607/dungeon-tower` 的 `web/stoneart.py`、`web/pxframe.py`。
- RPG 线（搁置）的立体像素出图 `engine/artkit` 在 `610607/idle-prototype`。

## 共用的零件

| 零件 | 做什么 | 谁在用 |
| --- | --- | --- |
| [lib/imagegen.cjs](lib/imagegen.cjs) | 按请求文件出图，请求里的 `model` 决定用哪家。GPT（`gpt-image-2.6`）要设 `IMAGE_API_BASE`、`IMAGE_API_KEY`；Gemini（`gemini-nano-banana-3`）要设 `GEMINI_API_KEY`，云端不用设，一张 1K 图约 0.034 美元，不支持遮罩 | 全部 |
| [lib/pixel.py](lib/pixel.py) | 批量出图、补洋红底、裁宽高比、收颜色 | `barista`、`tiles` |
| [tiles/cut.py](tiles/cut.py) | 一张多件的图切成单件，找回像素格，缩到 1:1 | `tiles` |
| [tower/lib/sample.cjs](tower/lib/sample.cjs) | 切格、去绿底、缩到 48 格 | `tower` |
| [tower/lib/palette.cjs](tower/lib/palette.cjs)、[ramps.json](tower/battle/ramps.json) | 压色、按色阶换色 | `tower` |
| [tower/battle/qc.cjs](tower/battle/qc.cjs) | 动作质检：头抖、颈错、脚滑、出框 | `tower` |

## 母图

每条流程一份清单，路径从仓库根写起：[tower/masters.sha256](tower/masters.sha256)、[barista/masters.sha256](barista/masters.sha256)、[tiles/masters.sha256](tiles/masters.sha256)。文件在 Google Drive `/game/art/library/masters/`，目录和仓库一样，拷回仓库根就能接着跑。核对：

```sh
sha256sum -c tiles/masters.sha256
```

出了新母图，同一个改动里把清单补上，并把图存进 Drive（见 [AGENTS.md](AGENTS.md)“母图”）。

## 检查

自动检查跑下面这些。改了哪条流程就先在本机跑哪条：

```sh
(cd tower && npm ci --ignore-scripts && npm run ci)
python3 barista/test.py && python3 barista/cards.py
node tiles/test.js && python3 tiles/atlas.py --check
```
