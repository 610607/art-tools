// 地图 JSON ↔ 分层格子。只有这一种格式：手写、编辑器、随机生成都落到它。node 和网页共用。
//   size    [宽, 高]，单位格
//   legend  一个字代表哪种地形
//   ground  每格一个字，一行一串（地形层）
//   level   每格一个数字 0–3（高低层），全平就不写
//   fences  [样式, x, y, "n"|"w", 连续几格]：贴在格子北边或西边（围栏层）
//   objects [名字, x, y, 可选像素偏移 dx, dy]：名字后面加 ~ 是左右翻转（物件层）
const tilesFormat = (() => {
  const bare = id => id.replace('~', '');
  const footprint = (id, OBJ) => { const [w, h] = (OBJ[bare(id)] || {}).size || [1, 1]; return id.endsWith('~') ? [h, w] : [w, h]; };

  function parse(json, set) {
    const need = (ok, why) => { if (!ok) throw Error(why); };
    need(Array.isArray(json.size) && json.size.length === 2 && json.size.every(n => Number.isInteger(n) && n >= 1 && n <= 64), 'size 要写成 [宽, 高]，各 1 到 64');
    const [W, H] = json.size, ids = Object.keys(set.terrains), ground = new Uint8Array(W * H), level = new Uint8Array(W * H), fences = new Map();
    const rows = (name, f) => { need(Array.isArray(json[name]) && json[name].length === H, `${name} 要有 ${H} 行`); json[name].forEach((r, y) => { need(typeof r === 'string' && r.length === W, `${name} 第 ${y + 1} 行要有 ${W} 个字`); [...r].forEach((c, x) => f(c, y * W + x)); }); };
    rows('ground', (c, i) => { const t = ids.indexOf((json.legend || {})[c]); need(t >= 0, `ground 里的 ${c} 不在 legend 里，或没有这种地形`); ground[i] = t; });
    if (json.level) rows('level', (c, i) => { need(/[0-3]/.test(c), 'level 只能是 0 到 3'); level[i] = +c; });
    for (const [style, x, y, side, n = 1] of json.fences || []) {
      need(style in set.fences, `没有围栏 ${style}`); need(side === 'n' || side === 'w', '围栏的边只能是 n 或 w');
      for (let k = 0; k < n; k++) { const a = side === 'n' ? x + k : x, b = side === 'w' ? y + k : y; need(a >= 0 && b >= 0 && a <= W && b <= H, `围栏 ${style} 出界`); fences.set(`${a},${b},${side}`, style); }
    }
    const objects = (json.objects || []).map(([id, x, y, dx = 0, dy = 0]) => { need(bare(id) in set.objects, `没有物件 ${id}`); const [w, h] = footprint(id, set.objects); need(x >= 0 && y >= 0 && x + w <= W && y + h <= H, `物件 ${id} 出界`); return { id, x, y, w, h, dx, dy }; });
    return { W, H, ground, level, fences, objects };
  }

  function stringify(m, set) {
    const ids = Object.keys(set.terrains), key = i => set.terrains[ids[i]].key, cut = f => Array.from({ length: m.H }, (_, y) => Array.from({ length: m.W }, (_, x) => f(y * m.W + x)).join(''));
    const legend = {}; for (const t of [...new Set(m.ground)].sort((a, b) => a - b)) legend[key(t)] = ids[t];
    const out = { size: [m.W, m.H], legend, ground: cut(i => key(m.ground[i])) };
    if (m.level.some(Boolean)) out.level = cut(i => m.level[i]);
    const left = new Map(m.fences), runs = [], order = [...left.keys()].map(k => { const [x, y, s] = k.split(','); return [+x, +y, s]; }).sort((a, b) => a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[2] === 'n' ? a[1] - b[1] || a[0] - b[0] : a[0] - b[0] || a[1] - b[1]);
    for (const [x, y, s] of order) { const style = left.get(`${x},${y},${s}`); if (!style) continue; let n = 0; for (;;) { const k = s === 'n' ? `${x + n},${y},n` : `${x},${y + n},w`; if (left.get(k) !== style) break; left.delete(k); n++; } runs.push(n > 1 ? [style, x, y, s, n] : [style, x, y, s]); }
    if (runs.length) out.fences = runs;
    if (m.objects.length) out.objects = m.objects.map(o => o.dx || o.dy ? [o.id, o.x, o.y, o.dx, o.dy] : [o.id, o.x, o.y]);
    return out;
  }

  // 排得能读：一行地图一行字，物件几个一行
  function pretty(json) {
    const list = (v, per) => { const a = v.map(e => JSON.stringify(e)), l = []; for (let i = 0; i < a.length; i += per) l.push('    ' + a.slice(i, i + per).join(', ')); return '[\n' + l.join(',\n') + '\n  ]'; };
    return '{\n' + Object.keys(json).map(k => `  "${k}": ` + (k === 'ground' || k === 'level' ? list(json[k], 1) : k === 'fences' || k === 'objects' ? list(json[k], 4) : JSON.stringify(json[k]))).join(',\n') + '\n}\n';
  }
  return { parse, stringify, pretty, footprint, bare };
})();
if (typeof module !== 'undefined') module.exports = tilesFormat;
