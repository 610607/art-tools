# 非人形守方：整只出图

不进纸娃娃的守方（鼠王、炎魔）一只一张母图，几个关键姿势画在一起，整只缩到像素格。

## 做法

1. 母图：一张图上每格一个姿势，同一缩放、同一地面线、朝右、洋红或透明底。提示词在 `source/<id>.json`，参考图是冒险者小人（画风）和概念图（长相）。
2. `node defenders/beasts/bake.cjs`：
   - 格距 = 待机帧的高 ÷ `height`，各姿势共用；
   - 每帧脚底对齐 `ground` 行，左右居中；
   - 每格 5×5 个点，去底，按亮度取第 36 百分位的原色；
   - 色板从待机帧取（最多 `colors` 色），其余姿势压到同一份；
   - 轮廓外补一圈 `outline` 色。
3. `node defenders/beasts/test.cjs`：不透明度、留边、地面行、色数、连成一块。

配置在 `beasts.json`。加一只：出母图，登记进 `tower/masters.sha256`、`.gitignore`、`sources.sha256`，`beasts` 加一行，`layers/steps.json` 补上新帧，`node layers.cjs save`，`node run.cjs --publish`。

## 成品包里的格式

- `beasts.png`：一行一只，一列一个姿势，每帧 `cell` 大小（现在 80×64）。
- `beasts.json`：

```json
{"cell": [80, 64], "pivot": [40, 63], "facing": "right",
 "beasts": [{"id": "ratking", "name": "鼠王", "group": "boss", "row": 0, "poses": ["idle", "attack", "hurt", "down"], "colors": 37},
            {"id": "salamander", "name": "炎魔", "group": "boss", "row": 1, "poses": ["idle", "attack", "hurt", "down"], "colors": 37}]}
```

第 `row` 行、`poses` 里第几个就是第几列。`pivot` 是脚底中点，对到格子的地面。图朝右，守方由游戏镜像。

## 游戏怎么接

tower 现在从 `treasury.png` 按 `layout.json` 取鼠王的单张图。换成这套：读 `beasts.json`，按 id 找到行，待机用 `idle`，出手、受击、倒下换对应的列；每帧 80×64，比战斗小人（48×54）宽，按 `pivot` 对脚底。`treasury.png` 里的旧图没删。

## 现有的

| id | 名字 | 母图 | 说明 |
|---|---|---|---|
| `ratking` | 鼠王 | `source/ratking-v2.png` | 兽形，紫披风（设计者 2026-12-14：留兽形，披风靠回设定的紫色）。在红披风那张 `ratking.png` 上只改披风颜色，四个姿势一起改 |
| `salamander` | 炎魔 | `source/salamander.png` | 照第一卷设定图（`salamander-concept.png`，从 `defenders/src` 的头像、全身、装备各切一格拼的）出的四个姿势 |
