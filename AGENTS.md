# 项目约定

这份文件给所有在这个仓库里干活的代理看（`CLAUDE.md` 只是指到这里）。

这个仓库放美术的出图流程：脚本、配方、提示词、小的源文件。2026-12-13 从 `610607/dungeon-tower` 的 `art-draft/` 带历史搬出来（设计者定：引擎、美术、各游戏各一个仓库）。

**这个仓库是公开的。** 买来的素材、母图、参考图一律不进仓库，放 Google Drive `/game/art/library/`（私有，不开链接分享；`external/` 是买来的素材，`masters/` 是自己出的母图）。

## 现在有什么

要做一张图先看 [README.md](README.md)：哪种图用哪个工具。

- `lib/`：几条流程共用的：`imagegen.cjs` 按请求文件调 GPT 出图（接口地址和密钥走环境变量，不进仓库），`pixel.py` 是 Python 那边的出图、裁图、收颜色。两条流程以上要用的才放这里。
- `tower/`：tower 的全部美术（月蚀王庭 48 格），见 [tower/README.md](tower/README.md)。2026-12-13 第 6 步从 `court48/` 改名：
  - `lib/`：两条线共用的切图采样、压色、起浏览器、校验清单。
  - `defenders/`：守方（层主、部下、小怪、道具图标）：`src/` 第一卷母图和名录，`faces/` G 版面部，`party/` 第二卷差分和纸娃娃渲染器，`treasury/` 宝库和大厅，加第一卷的出图、图鉴、检查脚本。 `dolls/` 守方人形进纸娃娃（和冒险者同一套图层、骨架，见 [tower/defenders/dolls/WORKFLOW.md](tower/defenders/dolls/WORKFLOW.md)），`beasts/` 非人形守方整只出图（见 [tower/defenders/beasts/README.md](tower/defenders/beasts/README.md)）。
  - `adventurers/`：冒险者：`duo/` 双人批（原 aurora/studio）、`quartet/` 四人批（原 aurora/expedition）、`sextet/` 六人批（走守方人形那套流程）、`dress/` 十二人合并换装（原 aurora/company），加 `raw/`、`light-study/`、`guide.cjs`。
  - `motion/`：动作骨架和人台（原 fitting/motion）；`fitting/`：跨批次换装实验。
  - `battle/`：战斗小人、复核图、发布和成品包清单（原 aurora/battle）。
  - `portraits/`：头像（胸像 48×48）的规格、单张头像的取样、头像图集（见 [tower/portraits/README.md](tower/portraits/README.md)）。全身那条线（战斗小人、骨架动作、整只出图）冻结：不删，不再加东西。
  - `layers/`、`dist/`、`run.cjs`、`masters.cjs`、`paths.cjs`：图层、成品包、一条命令、母图、路径。
  - 输出目录 `out/` 下的子目录名（studio、expedition、company）、步骤名和 npm 命令名没改。

- `barista/`：等距像素场景和角色动作，照外部项目 pixel-barista 的做法，出图用 GPT，见 [barista/README.md](barista/README.md)。五个地区的场景图在 `barista/scenes/`，`barista/cards.py --publish` 裁成地区牌、营地牌的图窗，写进成品包。
- `world/`：3D 白模，先定布局再给 `barista/` 出图，也能在浏览器里试走，见 [world/README.md](world/README.md)。工具是 `.claude/skills/hd2d-world-builder/`（外部项目原样拷来，不在这里改）。
- `tiles/`：等距像素地块拼地图，一格一格拼，相邻地形自动过渡，上面分层摆围栏和物件；地图是 JSON，能随机生成、能在页面里刷，见 [tiles/README.md](tiles/README.md)。还没接进游戏。

RPG 线的立体像素出图（`art/`、`engine/artkit`、`icons/`）还在 `610607/idle-prototype`，那边的网页构建直接用它，等 RPG 线恢复时再搬。

## 和游戏仓库怎么接

美术只往一个方向给游戏：出成品包 `tower/dist/`，游戏按提交号来取。美术不读写游戏仓库，这个仓库签在哪都行。

- 成品包 `tower/dist/`：15 张图和数据（`party48.png`、`wardrobe48.png`、`faces48.png`、`treasury.png`、`hall.png`、`battle.png`、整只出图的 `beasts.png` 和 `beasts.json`、头像图集 `portraits.png` 和 `portraits.json`、地区牌和营地牌的 `scenes.png` 和 `scenes.json`、`company48/` 下的 `catalog.json`、`bust-parts.png`、`library.json.gz`）、全部运行脚本和数据（纸娃娃渲染器 `party48.js`、`party-layer.js`，`company48/` 下的骨架、动作、战斗适配、舞台、名录、槽位表），带清单 `dist/manifest.sha256`。目录和 tower 的 `web/` 一样。提交进仓库。
- 出图脚本的 `--publish`、`--write` 都写 `dist/`。改了运行脚本或重出了图，跑 `node run.cjs --publish`（或单跑 `npm run release`：拷运行脚本、重写清单），和改动一起提交。`npm run release:check` 核对，自动检查也跑。
- 纸娃娃渲染器归美术：`tower/defenders/party/party48.js`、`party-layer.js`。
- 层主名单由 tower 导出，提交在 `tower/defenders/party/leaders.json`（带 tower 的提交号）。tower 改了层主，在 tower 跑 `node playtest/art.js leaders` 拿到新名单提交到这里；tower 的检查会拦过期的名单。
- 游戏那边：tower 的 `art.lock` 记着用哪个提交的成品包，`node playtest/art.js fetch <提交号>` 取包进 `web/`，开合并请求。“进游戏点一遍”的浏览器检查在 tower 的 `playtest/`。

## 一条命令

- 在 `tower/` 跑 `node run.cjs`：按步骤表（`run.cjs` 开头的 `STEPS`，51 步）从头走，读写的文件都没变的步骤跳过。`node run.cjs --list` 看步骤和目标；`node run.cjs <目标>` 只跑一个目标（旧的 `npm run` 名字都还在，现在都经它）；`--from <步骤>` 从某步起重跑；`--force` 全部重跑；`--publish` 出成品包。
- 跳过靠记录：每一步跑时经 `run-trace.cjs` 记下读写了仓库里哪些文件，存在 `out/run-state.json`。起了浏览器的步骤看不全它读什么，每次都跑。
- 加一步：在 `STEPS` 里按顺序加一行（要母图的写 `masters: true`，发布时要带参数的写 `publish`），要的话加进某个目标。

## 48 格图层和自动检查

- 要母图的步骤（`run.cjs` 里 `masters: true` 的，经 `node layers.cjs step …` 跑：切图、采样、压色）出的图提交在 `tower/layers/`，哪一步出哪些图记在 `layers/steps.json`，校验值在 `layers/manifest.sha256`。
- 有母图时这些步骤照常跑，跑完核对和提交的一致；不一致就报错。有意改了出图：`node layers.cjs save`，和改动一起提交，合并请求里写明为什么变。
- 新加一个要母图的步骤：在 `run.cjs` 的 `STEPS` 里写 `masters: true`，它出、后面步骤要读的图加进 `layers/steps.json`，再 `save`。
- 自动检查（`.github/workflows/check.yml`）跑 `npm run ci`（`node run.cjs --force`）：从图层起跑，不要母图、不要游戏仓库。

## 协作

- 设计者本机的 Codex 可以直推这个仓库的 `main`（设计者 2026-12-12）。别的代理走分支和合并请求。
- 画法、尺寸、色板的决定归设计者。新的画法先出样图给设计者挑。
- 提交说明和文档用中文。

## 母图

母图是出图流程的源头大图：生成的母图、原始出图、参考图。不进仓库，放 Google Drive `/game/art/library/masters/`（私有）。

存放规范：

- Drive 上的路径和仓库里的路径一一对应：仓库里的 `tower/defenders/src/p1.png` 就是 Drive 的 `library/masters/tower/defenders/src/p1.png`。一张一个文件，不打包。以后别的流程照样：`library/masters/<流程目录>/…`。
- 目录和文件名全小写英文，用连字符，不带空格和中文。
- 仓库里每条流程留一份清单：`tower/masters.sha256`、`barista/masters.sha256`、`tiles/masters.sha256`（每张的校验值和路径）。哪些算母图、是不是最新，以清单为准；`.gitignore` 挡住这些路径。
- 改名前 Drive 上是 `library/masters/court48/…`：`masters.cjs` 两种目录都认。换成新目录：有母图时 `node tower/masters.cjs export <Drive 那份>` 拷一份新目录，确认能取以后删掉旧的 `court48/`。
- 母图不覆盖：改了就换文件名（`mira-v1.png`、`mira-v2.png`），旧的留着，清单里只列现在用的。

取（没有母图时，要母图的步骤跳过、用 `tower/layers/` 里提交的 48 格图层，其余照跑）：

```sh
export TOWER_MASTERS=/path/to/game/art/library/masters   # Drive 桌面版同步下来的那份
cd tower && npm run masters                      # 拷回仓库目录，核对校验值
```

存（加了或换了母图）：

1. 把新图放到仓库目录里该在的位置，在 `tower/masters.sha256` 里加一行或改一行（`sha256sum <路径>`，路径从仓库根写起），`.gitignore` 里挡住它。
2. `node tower/masters.cjs export /path/to/game/art/library/masters`：核对校验值，按原路径拷进 Drive 那份，它自己同步上去。
3. 提交清单和 `.gitignore` 的改动。
