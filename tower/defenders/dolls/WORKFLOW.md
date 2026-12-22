# 守方人形进纸娃娃

第一批五人：骷髅兵、死神、巫妖、幻术师、魅魔。第二批三人：美杜莎、圣骑士、吸血鬼（母图和第一批是同一批）。和冒险者同一套图层、骨架、动作；守方之间头、发型、衣装、手持互相能换。长相照第一卷设定图（`defenders/src/p1.png`）。

## 母图

每批四人，一批四张图。提示词和参考图顺序在同名 JSON 里，`node ../lib/imagegen.cjs <请求.json>` 按它出图。

| 图 | 内容 | 参考图 |
|---|---|---|
| `bust-*.png` | 胸像 2×2 | 冒险者四人胸像（画风、构图）加设定图拼的 `ident-*.png` |
| `under-*.png` | 无发胸像：只去掉头发、头饰 | 上面的胸像 |
| `rear-*.png` | 后发、兜帽、帽子：补上被头挡住的部分 | 上面的胸像 |
| `suits-*.png` | 无头衣装四套一排 | 冒险者的衣装图（站位、比例） |

- a 组的胸像、衣装是在小样（`-v1`）上改的：魅魔合上领口，骷髅兵四肢改钢灰。
- 帽子、王冠要低：近眼往上只有 13 格，高了出画布。

## 步骤

| 步骤 | 脚本 | 做什么 |
|---|---|---|
| `court-sample` | `sample.cjs` | 每人每个视图 8×8 个偏移出候选（`out/court/candidates.png`）和打分 |
| `court-layers` | `layers.cjs` | 按 `selection.json` 取样，分图层，写 `out/court/` |
| `court-catalog` | `catalog.cjs` | 和冒险者并成一份目录（`out/court/all/`），成品包的 `catalog.json`、`bust-parts.png` 用这份 |
| `court-test` | `test.cjs` | 组合检查、动作质检 |
| `court-board` | `board.cjs` | 对比图 `out/court/compare.png` |

前两步要母图，没有时用 `layers/` 里提交的图层。

## 标定（`rig.json`）

对着胸像母图，每人标这几样（每格 627 像素内的坐标）：

- `iris`、`far`、`chin`：近眼、远眼、下巴底。格距按近眼到下巴折算，头和冒险者一样大。
- `skull`：无发图里头的范围，含下颌，脖子在外。
- `collar`：身体的上沿。
- `safe`：五官保护框，别人的发型盖不住。
- `face`（可选）：脸的范围。骷髅、兜帽里的黑脸要标；人脸不用标，胸像和无发图逐格对比，一样的是脸，不一样的是头发。

## 加一个人

1. 出四张母图（或在现有组里用空着的格子），登记进 `tower/masters.sha256` 和 `.gitignore`，重写 `sources.sha256`。
2. `registry.json` 的 `cast` 加一行，`rig.json` 加标定。
3. `node defenders/dolls/sample.cjs` 看候选，选的偏移写进 `selection.json`。
4. `layers/steps.json` 里补上新出的图层，`node layers.cjs save`。
5. `node run.cjs --publish`，`node defenders/dolls/test.cjs --save` 重记动作质检基线。

## 四肢

骨架按色阶画手臂和腿。守方的衣装腿单独取色（大腿那一段），不再跟袖子一个色。`registry.json` 里可以写 `limbs` 改掉：`{"leg": [5 个色], "arm": "skin"}`，`"skin"` 是穿着者的肤色。骷髅兵的腿取到的是垂下来的红布，手写了钢灰。

## 游戏怎么用

- 冒险者照旧，`cast` 只列冒险者（现在十二名）。
- 守方：`rig.defender(id, 手持)` 得到一身，再 `rig.render(look, 动作, 帧)`、`rig.portrait(look)`。id 是 `skeleton`、`shade`、`lich`、`doppel`、`succubus`、`manticore`（美杜莎）、`hero_knight`（圣骑士）、`bat`（吸血鬼）。名录在 `attach.court`。
- 不给手持时用 `registry.json` 里写的 `gear`：死神拿幽月镰（`scythe`），其余空手。
- **守方和冒险者的部件不互穿**（设计者 2026-12-14）：守方的头、发型、衣装不进冒险者衣柜，动作库里也没烘这些组合，要了会报错。守方之间能互换。
- 图朝右，守方由游戏镜像。
