# 冒险者六人批

第三批冒险者：葛温（骑士）、奥马（牧师）、芬恩（弓手）、波洛（商人）、萝莎（贵族）、达克斯（赏金猎人）。职业照 tower 的冒险者职业补缺。和前六名同一套图层、骨架、动作，十二人之间脸、发型、衣装全能换。

流程照[守方人形](../../defenders/dolls/WORKFLOW.md)：胸像、无发胸像、后发、无头衣装，一批四张图；取样、分层用同一套脚本（`defenders/dolls/sample.cjs`、`layers.cjs` 的 `make`），配置在这个目录。

## 母图

| 图 | 内容 | 参考图 |
|---|---|---|
| `bust-a.png`、`bust-b.png` | 胸像 2×2 | 冒险者四人胸像（画风、构图） |
| `under-*.png` | 无发胸像 | 上面的胸像 |
| `rear-*.png` | 后发、头饰 | 上面的胸像 |
| `suits-*.png` | 无头衣装四套一排 | 冒险者的衣装图（站位、比例） |

b 组里的见习剑士（第 1 格）、法师（第 3 格）这批不用。

## 步骤

| 步骤 | 脚本 | 做什么 |
|---|---|---|
| `sextet-sample` | `sample.cjs` | 候选图 `out/sextet/candidates.png` 和打分 |
| `sextet-layers` | `layers.cjs` | 按 `selection.json` 取样，分图层，写 `out/sextet/` |

后面并进冒险者目录（`adventurers/dress/catalog.cjs`，十二人）和带守方的全目录（`defenders/dolls/catalog.cjs`）。目录里冒险者在前、守方在后。

## 和守方那批不同的地方

- `registry.json` 写了 `strict`：头像图层多收拾一遍，换给别人也连成一块（`adventurers/dress/test.cjs` 照查）。
  - 脖子只留最大的一块，顶上多留两格；
  - 领口中间被自己下巴挡住的（波洛），空格补成脖子；
  - 不和别的头发相连的一两格丢掉。
- 肤色加两档：乌木（奥马）、瓷白（萝莎）。肤色表全流程一份，下标只往后加：0–3 冒险者原有，4–6 守方，7–8 这里。
- 波洛的 `chin` 标在第一道下巴，不标到双下巴底：头按这个折算，不会被缩小。
- 腿单独取色（和守方衣装一样），不跟袖子一个色。

## 质检

- 组合检查：`adventurers/dress/test.cjs`，十二张脸 × 六种肤色 × 十三种发型 × 十二套衣装。带这批部件的组合，脖子按图层量（头发盖住也算接上）。
- 动作质检基线：`qc.json`（按 id 记）。原版六人的 `battle/qc.json` 不动。重记：`node battle/test.cjs --save`。
- 手持按 `battle/looks.cjs` 里的职业出。商人、贵族不当守卫。

## 加一个人

照守方人形的做法，改这个目录的 `registry.json`、`rig.json`、`selection.json`、`sources.sha256`；`battle/looks.cjs` 加一个职业。
