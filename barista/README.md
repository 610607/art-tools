# pixel-barista：场景图和角色动作

[pixel-barista](https://github.com/cayden970207/pixel-barista) 是一个目录页，工具在它指向的三个仓库里。原来配的是 nano banana，这里换成 GPT 出图（`lib/imagegen.cjs`，模型 `gpt-image-2.6`）。

| 仓库 | 接不接 | 用来做什么 |
|---|---|---|
| `nb3-pixel-scene-craft` | 接 | 等距像素场景，640×360 |
| `nb3-pixel-character-craft` | 接 | 按姿势卡一次画完整条动作：人形侧视 4 帧、四足 8 帧，每帧 64×64 |
| `pixel-water-and-25d-layers` | 不接 | 着色器和模板是给 Godot 4 的，我们是网页 |

`vendor/` 里是原样拷来的三个脚本（MIT，许可证在旁边），取自 `vendor/source.json` 写的提交。姿势卡（CC0，约 17 MB）不进仓库，第一次用时按同一个提交取到 `out/.cards/`。

## 用法

要 Python 3、`pillow`、`numpy`、Node。接口地址和密钥走环境变量，和 `imagegen.cjs` 一样：

```sh
export IMAGE_API_BASE=https://…/v1 IMAGE_API_KEY=…
python3 barista/scene.py barista/specs/village.json       # 场景，出 10 张图，约 3 分钟
python3 barista/sprite.py barista/specs/snow-wolf.json    # 动作，出 2 张图，约 1 分钟
python3 barista/test.py                                   # 不联网的检查
```

结果和中间图都在 `barista/out/<名字>/`，不进仓库。已经有的图不重出：哪张不满意就删掉哪张再跑，后面的步骤会接着做。

场景重画了某一块（`tiles/T3.png`）以后，贴着它的块也最好删掉一起重出，不然接边会对不上。

## 设定文件

场景：`scene` 写画什么、在哪个方位（英文，模型听得更准），`world` 可选，指向一张 3D 白模（[world/](../world/README.md)），写了就照白模的布局画，`refs` 可选参考图，`colors` 是最后收到多少色（默认 64）。

动作：

- `rig`：`side`（人形侧视，朝右）或 `quad`（四足）。
- `cycle`：`walk`、`run`、`idle`，人形还有 `jump`。
- `body`（四足）：`cat_chibi`、`dog_shiba`、`teacup_piggy`、`fox_spirit`；`dir`：`S`、`SE`、`E`、`NE`、`N`。
- `who`：长相。`refs`：参考图。

## GPT 和 nano banana 不一样的地方

- **宽高比不一定听。** 要 16:9 回过 2:1。整图从正中裁；对位用的块宽高比不对就停下，要重出。
- **尺寸不听。** 不管要多大，回来都在 160 万像素左右。一格 7–9 个像素，够认格子。
- **洋红底有时变成透明底。** 抠底前先垫回洋红，不然黑描边会被当成底色抠掉。
- 每块留的重叠边、对位和接缝用原来的脚本，没改。

## 和现在的流程怎么分工

- 卡上的头像照旧走 `tower/portraits/`。
- 全身动作现在冻结（设计者 2026-12-16），角色这条先备着，等要会走的小人时用。
- 角色动作还没进成品包。
- 五个地区的场景已经进了：成品（640×360）提交在 `scenes/`，牌面从它裁。原始出图（整张构图、9 块重画）是母图，不进仓库，清单在 `masters.sha256`。

## 地区牌和营地牌

`cards.py` 从 `scenes/` 裁出 tower 的 11 张牌面，每张 296×150：五张地区牌是整张场景缩小，六张营地牌按原大小取场景里的一角。取哪里写在 `cards.json`。

```sh
python3 barista/cards.py --publish     # 写 tower/dist/scenes.png、scenes.json
cd tower && npm run release            # 重写清单
```

换一张场景：改 `specs/<地区>.json`，删掉 `out/<地区>/` 重出，拷进 `scenes/`，再跑上面两条。营地在图里的位置变了就改 `cards.json`。加了地区或营地，key 照 tower 的 id。
