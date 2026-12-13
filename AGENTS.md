# 项目约定

这份文件给所有在这个仓库里干活的代理看（`CLAUDE.md` 只是指到这里）。

这个仓库放美术的出图流程：脚本、配方、提示词、小的源文件。2026-12-13 从 `610607/dungeon-tower` 的 `art-draft/` 带历史搬出来（设计者定：引擎、美术、各游戏各一个仓库）。

**这个仓库是公开的。** 买来的素材、母图、参考图一律不进仓库，放 Google Drive `/game/art/library/`（私有，不开链接分享；`external/` 是买来的素材，`masters/` 是自己出的母图）。

## 现在有什么

- `court48/`：tower 的月蚀王庭 48 格流程，见 [README.md](README.md)。

RPG 线的立体像素出图（`art/`、`engine/artkit`、`icons/`）还在 `610607/idle-prototype`，那边的网页构建直接用它，等 RPG 线恢复时再搬。

## 和游戏仓库怎么接

`court48/` 的脚本读写 tower 的 `web/` 和 `content/`，路径都从 [court48/paths.cjs](court48/paths.cjs) 取，不靠当前目录。tower 仓库在哪由环境变量 `TOWER_ROOT` 定；没设时按老接法找：这个仓库签在 tower 仓库的 `art-draft/` 下。

```sh
git clone https://github.com/610607/dungeon-tower
git clone https://github.com/610607/art-tools            # 签在哪都行
export TOWER_ROOT=$PWD/dungeon-tower
```

只有 `npm run battle:build`（`workshop:battle`、`publish:battle` 里也有）要用 tower 的 `web/build.py --company`，它只认 `art-draft/court48`，这一条还得签在 tower 里（或在 `art-draft` 放一个指过来的链接）。tower 仓库的 `.gitignore` 挡住 `art-draft/`，两边各提交各的。

发布：在 `court48/` 里跑 `npm run release`（或 `npm run publish:battle`，最后会自动跑它）。它把运行文件拷进 tower 的 `web/company48/`，重写清单 `web/company48/manifest.sha256`。然后**在 tower 仓库里**把 `web/` 下变了的文件开合并请求。tower 的自动检查会核对发布件和清单对得上。

## 48 格图层和自动检查

- 要母图的步骤（`package.json` 里经 `node layers.cjs step …` 的：切图、采样、压色）出的图提交在 `court48/layers/`，哪一步出哪些图记在 `layers/steps.json`，校验值在 `layers/manifest.sha256`。
- 有母图时这些步骤照常跑，跑完核对和提交的一致；不一致就报错。有意改了出图：`node layers.cjs save`，和改动一起提交，合并请求里写明为什么变。
- 新加一个要母图的步骤：在 `package.json` 里经 `node layers.cjs step` 跑，它出、后面步骤要读的图加进 `layers/steps.json`，再 `save`。
- 自动检查（`.github/workflows/check.yml`）跑 `npm run ci`：从图层起跑，不要母图、不要游戏仓库。

## 协作

- 设计者本机的 Codex 可以直推这个仓库的 `main`（设计者 2026-12-12）。别的代理走分支和合并请求。
- 画法、尺寸、色板的决定归设计者。新的画法先出样图给设计者挑。
- 提交说明和文档用中文。

## 母图

母图是出图流程的源头大图：生成的母图、原始出图、参考图。不进仓库，放 Google Drive `/game/art/library/masters/`（私有）。

存放规范：

- Drive 上的路径和仓库里的路径一一对应：仓库里的 `court48/src/p1.png` 就是 Drive 的 `library/masters/court48/src/p1.png`。一张一个文件，不打包。以后别的流程照样：`library/masters/<流程目录>/…`。
- 目录和文件名全小写英文，用连字符，不带空格和中文。
- 仓库里留清单：`court48/masters.sha256`（每张的校验值和路径）。哪些算母图、是不是最新，以清单为准；`.gitignore` 挡住这些路径。
- 母图不覆盖：改了就换文件名（`mira-v1.png`、`mira-v2.png`），旧的留着，清单里只列现在用的。

取（没有母图时，要母图的步骤跳过、用 `court48/layers/` 里提交的 48 格图层，其余照跑）：

```sh
export COURT48_MASTERS=/path/to/game/art/library/masters   # Drive 桌面版同步下来的那份
cd court48 && npm run masters                      # 拷回仓库目录，核对校验值
```

存（加了或换了母图）：

1. 把新图放到仓库目录里该在的位置，在 `court48/masters.sha256` 里加一行或改一行（`sha256sum <路径>`，路径从仓库根写起），`.gitignore` 里挡住它。
2. `node court48/masters.cjs export /path/to/game/art/library/masters`：核对校验值，按原路径拷进 Drive 那份，它自己同步上去。
3. 提交清单和 `.gitignore` 的改动。
