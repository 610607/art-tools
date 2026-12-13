# 项目约定

这份文件给所有在这个仓库里干活的代理看（`CLAUDE.md` 只是指到这里）。

这个仓库放美术的出图流程：脚本、配方、提示词、小的源文件。2026-12-13 从 `610607/dungeon-tower` 的 `art-draft/` 带历史搬出来（设计者定：引擎、美术、各游戏各一个仓库）。

**这个仓库是公开的。** 买来的素材、母图、参考图一律不进仓库，放 Google Drive `/game/art`（私有，不开链接分享）。

## 现在有什么

- `court48/`：tower 的月蚀王庭 48 格流程，见 [README.md](README.md)。

RPG 线的立体像素出图（`art/`、`engine/artkit`、`icons/`）还在 `610607/idle-prototype`，那边的网页构建直接用它，等 RPG 线恢复时再搬。

## 和游戏仓库怎么接

`court48/` 的脚本按相对路径读写 tower 的 `web/` 和 `content/`。所以把这个仓库签出到 tower 仓库里的 `art-draft/` 目录下用：

```sh
git clone https://github.com/610607/dungeon-tower
git clone https://github.com/610607/art-tools dungeon-tower/art-draft
```

tower 仓库的 `.gitignore` 挡住 `art-draft/`，两边各提交各的。

发布：在 `court48/` 里跑 `npm run release`（或 `npm run publish:battle`，最后会自动跑它）。它把运行文件拷进 tower 的 `web/company48/`，重写清单 `web/company48/manifest.sha256`。然后**在 tower 仓库里**把 `web/` 下变了的文件开合并请求。tower 的自动检查会核对发布件和清单对得上。

## 协作

- 设计者本机的 Codex 可以直推这个仓库的 `main`（设计者 2026-12-12）。别的代理走分支和合并请求。
- 画法、尺寸、色板的决定归设计者。新的画法先出样图给设计者挑。
- 提交说明和文档用中文。

## 母图

`court48/` 下 43 张大图（约 82 MB）不在仓库里，清单和校验值在 `court48/masters.sha256`。从 Drive `/game/art` 取 `court48-masters.tar`，把环境变量 `COURT48_MASTERS` 指到它所在的目录，再跑 `npm run masters`。没有母图时各脚本打印“跳过”，退出码 0。
