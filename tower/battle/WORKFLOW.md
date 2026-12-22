# 月蚀王庭 · 六人地城试玩

常规版构建、角色来源和发布步骤见[制作与发布流程](../adventurers/WORKFLOW.md)。本页说明如何在独立存档中复核实战。

试玩页在 tower 仓库出：取包后 `python3 web/build.py --company`，打开 `dist/company.html` 即可离线试玩。采用单独的存档键 `dicheng-company48-preview-v1`。如需保留进度，请使用同一个浏览器、文件名和目录。部分浏览器会限制本地文件写入存档。

## 试玩路线

开门后保持 1 倍速，第一位来客是银发的伊凡。进「同伴」可以看牢房，也能打开「六人演武」。收编伊凡后，在头像旁换装，再让他上阵。若已放满骷髅，点「第 1 层换人」后选择要调下的那一位，也可以花金币解锁格位。回到战场看同一个人从左向右走入，随后作为守军转身迎敌。

试验开局使用种子 1、500 金币、已通商路、空着的第二个部下位、钉板和传说修女。战斗仍按地城规则运行，改变布阵会影响结果。原型为六个形象循环分配来客编号，后续同名者加序号。演武里展示的职业搭配是示例，实战里的职业随来客生成。一人一套穿戴记录。脸、肤色与默认耳饰跟随身份，手持改变动作外观，战斗数值由引擎决定。

## 从母图重建

使用 Node.js 22 或更新版。在美术仓库根目录执行以下命令。

```sh
cd tower
npm ci
npm run workshop:battle
```

已有六人衣橱产物时，运行 `npm run battle:build` 可以只重建战斗版（动作库和 proof.png）。

| 阶段 | 复用和检查 |
| --- | --- |
| 母图与采样 | studio、expedition、company 的原始请求、图像、网格、遮罩与角色表留在 adventurers/ 各自目录。沿用 classic 的选稿。其他候选只作对照。 |
| 头像 | 从 bust-parts.png 按脸、发型和衣装合成，复用衣橱的 dresser 和 compose。头饰在最后绘制，避开五官保护区。 |
| 小人 | 先保留整脸、鬓角与前发的遮挡关系，后发另存。单独还原衣服、皮肤色阶与完整颈部连接块，再从鞋底、袖口等区域拆分。手臂由骨骼和衣料配色绘制。 |
| 动作与配件 | motion 的 standard、skeleton、rig 提供整数关节和帧轨迹。头饰来自 attachments/jade，披风来自 wings，手持来自游戏图集；职业以外的手持（第 10 种幽月镰起）在 `battle/extras.json`，图取自第一卷装备母图，动作借现成的轨迹。施法、拉弓与近战走各自出手轨迹。当前为一个朝向加镜像。 |
| 游戏 | 用 visitorId 在访客、牢房和收编单位间找回形象。衣橱按单位保存。怪物和未参与试验的角色沿用游戏原渲染器。 |
| 复核图 | proof.png 每行依次为头像、待机、迈步、蓄力、出手、受击、倒地、庆祝。 |

## 验证

```sh
node battle/test.cjs
node battle/bench.cjs
npm install --no-save --package-lock=false playwright
CHROME=/usr/bin/chromium npm run test:battle
```

浏览器脚本使用本机 Chromium，可通过 CHROME 指定可执行文件。每个尺寸分别走一次自然俘获流程，另一次先补满队伍，测试换人、解锁格位、同职业换装隔离。后一项在首次自然收编后插入一名同职业俘虏作为测试数据。

测试按 12 张脸 × 12 个发型 × 12 套衣装（十二名冒险者之间）检查 1,728 张未戴头饰的头像。战斗测试再遍历 11 种手持状态（空手、九种职业、幽月镰）和 37 帧动作，共 703,296 帧。守方八张脸 × 守方的发型、衣装的同一套检查在 `defenders/dolls/test.cjs`（208,384 帧）。冒险者和守方的部件不互穿，动作库里没有这些组合，要了会报错（两边的测试都查）。头饰和披风轮换抽样。逐帧检查受保护面部像素、颈部 3 × 3 连接区及画布边界，另对比 9 种职业共 333 帧的事件和时长。像素检查不能评判姿态与发型是否美观。性能脚本只统计未命中缓存时组装一帧所花的 CPU 时间。

## 人台关键帧与手修（老仓库 #644）

骨架第 2 版有 15 个点，披风共用近肩、远肩。改姿势看 motion/skeleton.js 的 keys 和 beats。待机两姿、步行四姿、蓄力一姿、出手两姿、受击一姿、倒地两姿、庆祝两姿。动作之间复用待机和受击。倒地末帧分别转动头、衣装和靴子，重新放置四肢。沿用 37 帧和原来的事件时间。运行 `node battle/proof.cjs` 在 out/company/battle/ 写 proof.png 和每段 1x、3x 的循环 GIF，charge 和 strike 是 attack 的分段复核。

从 tower/ 运行。先用 `npm run ci` 生成图层和动作库。以伊凡迈步第 3 帧为例（帧从 0 算）。

```sh
node battle/overlays.cjs ivan walk 2
# 用输出的底图作参考，只在 overlays/ivan/walk-2/paint.png 上画，保留透明背景。
node battle/bake.cjs
node battle/proof.cjs
node battle/test.cjs
node battle/publish.cjs --write
npm run release
npm run release:check
```

提交 battle/overlays/ 下的 frame.json 和 48×48 的 paint.png，以及更新后的 dist/。脚本默认使用该人的初始穿戴。手修按脸、发型、衣装、手持、披风、帽子、动作和帧匹配，攻击还区分特效开关。透明处保留原像素，半透明处混色。手修在描边之后合成，仍须通过五官和颈部检查。重建时对未手修的整帧 RGBA 核对 SHA-256。若提示“覆盖层过期”，先把旧手修目录移出 overlays/，重新生成底图，逐像素复核后再移植笔触。
