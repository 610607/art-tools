# 3D 白模：先定布局，再出图

工具是 [hd2d-world-builder](https://github.com/Return7-T/hd2d-world-builder)（MIT），整份放在 `.claude/skills/hd2d-world-builder/`，没有改动，取自旁边 `source.json` 写的提交。它把一份地图数据变成能在浏览器里走的 3D 白模，也导出 GLB 和 Godot 工程，并检查路走不走得通。

我们用它做两件事：

- **试走**：建筑、台阶、围栏摆好以后，进去走一圈，看路线和高低差。
- **给场景图定布局**：以前布局只能用文字描述，每次出图位置都会变。现在按白模画，建筑、路、围栏都在白模摆的位置上。

## 用法

要 Node 18、Python 3、`pillow`、`numpy`，在仓库根目录跑：

```sh
S=.claude/skills/hd2d-world-builder/scripts
node $S/check-world.mjs world/village/world.json                        # 检查站位和路线
node $S/blockout.mjs world/village/world.json world/out/village/walk    # 试走页，双击 index.html；目录要是空的
python3 world/shoot.py world/village                                    # 拍等距底图，列出每个地点在图上的坐标
python3 barista/scene.py barista/specs/village-world.json               # 照白模出 640×360 像素图，约 3 分钟
```

输出都在 `world/out/`、`barista/out/`，不进仓库。

## 加一张图

1. `world/<名字>/world.json`、`routes.json`：地面、建筑、地点和要走通的路线，格式见 [blockout.md](../.claude/skills/hd2d-world-builder/references/blockout.md)。
2. `world/<名字>/view.json`：画面中心和横向多少米。草地要铺满画面，露出边角会报错。
3. `barista/specs/<名字>.json`：`world` 指向这个目录，`scene` 写每个方块是什么（“右边高台上的院子是兵营，围墙是木栅”）。

## 注意

- 模型大体照着白模画，但会加小东西（石头、灌木、烟囱）。出图后和底图对一眼。
- 白模只有方块、房子、塔、树四种形状，建筑只能横平竖直。别的形状靠 `scene` 里的文字说明。
- 上游的精模、贴图和 Godot 灯光那几步没有试过，我们现在也用不上。
- 游戏里还没有能走的地图，试走页只用来定布局。
