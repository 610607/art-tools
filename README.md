# 月蚀王庭美术生产流程

当前游戏使用 G 版。头像、静态全身、纸娃娃动作帧和物件都在 48 × 48 像素画布上交付。原稿与实际生成请求一起保存。重发提示词会有随机差异，改色、调整采样和检查回归都从保存的原稿开始。

> 美术出成品包 `tower/dist/`（图、纸娃娃渲染器、运行脚本和数据，带清单），游戏按提交号来取，美术不读写游戏仓库，见 [AGENTS.md](AGENTS.md)。路径都在 [tower/paths.cjs](tower/paths.cjs)。
>
> 母图不在仓库里（#635）：`tower/` 下的生成母图、原始出图和参考图（单张超过 100 KB 的 43 张，约 82 MB）放在 Google Drive `/game/art/library/masters/tower/`（一张一个文件，路径和仓库里一样，规范见 [AGENTS.md](AGENTS.md)“母图”），清单和校验值在 [masters.sha256](tower/masters.sha256)。游戏构建（`web/build.py`）不用它们。
>
> 一条命令：在 `tower/` 跑 `node run.cjs`，按步骤表走，没变的步骤跳过（`--list` 看步骤，`--from <步骤>`、`--force`、`--publish`，旧的 `npm run` 名字都还能用），见 [AGENTS.md](AGENTS.md)“一条命令”。开跑前先过 [masters.cjs](tower/masters.cjs)：母图齐了照常跑；缺了而环境变量 `TOWER_MASTERS` 指向 Drive `/game/art/library/masters` 在本机的那份，先拷回来、验哈希再跑；两样都没有，就只跳过要母图的步骤（切图、采样、压色），后面的从仓库里的 48 格图层接着跑，最后列出跳过了哪几步。`.gitignore` 挡住母图，不会再提交。
>
> 48 格图层（`tower/layers/`）：要母图的步骤出的图，提交在仓库里，见 [layers.cjs](tower/layers.cjs)。有母图时这些步骤照常重出，并核对和提交的一致；有意改了出图，跑 `node layers.cjs save` 后一起提交。自动检查（`.github/workflows/check.yml`，`npm run ci`）只从图层起跑，不要母图、不要游戏仓库。
>
> ```sh
> export TOWER_MASTERS=/path/to/game/art/library/masters   # Windows：set TOWER_MASTERS=G:\我的云端硬盘\game\art\library\masters
> npm run masters                                   # 只还原、检查
> ```
>
> 成品包：运行要的脚本和数据（动作骨架、战斗适配、头像、舞台、名录、槽位表、纸娃娃渲染器）由 `npm run release` 拷进 `tower/dist/`，同时重写清单 `dist/manifest.sha256`。改了这些源文件、或用 `--publish` 重出了 `dist/` 下的图，跑一次 `npm run release` 一起提交；`npm run publish:battle` 最后会自动跑。`npm run release:check` 核对清单，源改了没进包、图换了没记清单都会拦。游戏那边按提交号取包。战斗面板的文字在 tower 的 `locales/zh.json` 的 `ui` 下（`crew_*`、`dress_*`、`hat_*`）。

## 从名录到画面

```mermaid
flowchart TD
  A[玩法 ID 与角色外观表] --> B[锁定同一批参考图与提示词]
  B --> C[原始 PNG 和请求归档]
  C --> D[分格 找边 去背景 统一脚底]
  D --> E[按角色压色 保留暗线 从原稿恢复口部]
  E --> F[G 版头像与持装全身]
  F --> G[冒险者 身份与动作分层]
  F --> H[层主 部下 传说化身]
  C --> I[道具 图标 兽形和背景切图]
  I --> J[游戏图集]
  G --> J
  H --> J
  J --> K[离线 HTML 手机与桌面验收]
```

| 阶段 | 输入、约定和产物 |
| --- | --- |
| 角色名录 | 用 content/tower.json 的 ID 对齐 [第一卷](tower/defenders/src/cast.json)、[冒险者差分](tower/defenders/party/people.json) 和 [游戏槽位顺序](tower/defenders/treasury/layout.json)。同一人跨形态保留发色、饰品和主色。 |
| 生成 | [第一卷请求](tower/defenders/prompts/v1/requests.json) 保存 9 张母图的提示词和参考顺序。新批次始终对照已确认的参考图。头像用四分之三侧脸，全身朝右，约两头身，深紫轮廓，左上光，按整块明暗组织颜色。 |
| 分离 | [lib/sample.cjs](tower/lib/sample.cjs) 在预期行列附近找空隙，去掉绿底，按有效轮廓等比采样。头像长边 47 格，全身长边 43 格，脚底锚点 y=46。透明底物件按 alpha 裁边，长边 46 格。禁止从截图二次缩图。 |
| 压色与脸部 | [lib/palette.cjs](tower/lib/palette.cjs) 让头像与身体共用 62 色预算，手持与图标共用 40 色预算。[G 版规则](tower/defenders/faces/README.md) 保留眼睛与刘海，按角色从高清稿局部取回嘴线或齿缝。短线可只占一个像素，胡须和面甲保留。新面孔仍需校准取样框。 |
| 组装 | 先画空手身体，再叠手持和前景遮挡。第一卷 48 人在 out/g，冒险者另有 16 名差分。25 个身份共用一副骨架，按来袭、降服、收编、层主输出 83 套。头像沿用常态脸。装备和姿势见 [纸娃娃说明](tower/defenders/party/README.md)。 |
| 游戏分发 | [treasury](tower/defenders/treasury/README.md) 用第一卷持装图和四组新进阶形态拼守方，战斗图向左，头像保留原方向。基础兽形保留剪影。[王庭分层](tower/defenders/party/court.cjs) 从同一批源图分出骷髅兵、十种进阶人形和七位层主供换装。 |
| 页面 | web/court.py 将命名图块打包并复用相同像素，web/build.py 内嵌游戏图集、纸娃娃和背景。编队用全身，图鉴列表与成长卡用头像，详情用全身。界面从引擎读取进度，渲染不消耗战斗随机数。 |

## 重建与检查

在 `tower/` 里跑，需要 Node、npm，交互检查需要 Playwright 和 Chromium，可用 CHROME 指定浏览器。Playwright 不在 `package.json` 里，要另装（`npm install --no-save --package-lock=false playwright`）；浏览器默认找 `/usr/bin/chromium`，别处的用 `CHROME=<路径>`。

```sh
cd tower
npm ci --ignore-scripts
export TOWER_MASTERS=/path/to/game/art/library/masters   # 没有就只跑不要母图的步骤
npm run verify:game
npm run test:gallery
npm run test:party
npm run release:check
```

进游戏点一遍在 tower 仓库：取包（`ART_TOOLS=<这个仓库> node playtest/art.js fetch --local`）后 `node playtest/art-party.js`、`node playtest/art-battle.js`。

- verify:game 校对第一卷提示词、原图、图层合成、两卷面部、纸娃娃图集、三名定稿和静态游戏图集。校验模式不覆盖 dist 下的素材。
- 检查 out/g/review.html 的头像与全身、out/g/evolution.png 的四组进阶、party/out/index.html 的换装与动作。party/out/fit.png 每行一个角色，左起为原装和九套职业装。重点看原尺寸的眼口、衣领衔接、轮廓漏绿、持物遮脸和脚底漂移。
- 试玩检查仓库与追踪是否独立、选择状态是否清除、图鉴头像是否对应全身、首次开箱与跨层上阵是否可用。进阶全览使用测试进度，游戏开局没有提前解锁。
- 确认变更后，按影响范围运行 node defenders/party/bake.cjs --publish、node defenders/party/court.cjs --publish 或 node defenders/treasury/bake.cjs --publish，再 `npm run release`，重新校验。历史请求引用的母图应按批次存档。淘汰试稿可从 Git 历史查找，不再进入构建或分发。
