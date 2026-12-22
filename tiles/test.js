// 不联网、不要原始出图的检查：node tiles/test.js [种子数]
const assert = require('assert'), F = require('./format.js'), G = require('./gen.js'), R = require('./render.js'), set = require('./load.js')(), N = +process.argv[2] || 200;
const ids = Object.keys(set.terrains), same = (a, b) => assert.deepStrictEqual(a, b);

// 数据表：图都在，字不重复，引用的东西都有
for (const n of ids) assert(set.at['tex:' + n], n); assert.equal(new Set(ids.map(n => set.terrains[n].key)).size, ids.length);
for (const n in set.objects) assert(set.at[n], n); for (const n in set.fences) assert(set.at['wall:' + n], n);
for (const [id, p] of Object.entries(set.plots)) {
  assert(p.ground.length === G.SIDE && p.ground.every(r => r.length === G.SIDE), id); assert(!!p.hub !== !!p.wild, id);
  for (const [o] of p.objects) assert(set.objects[F.bare(o)], `${id}: ${o}`); for (const [f] of [...p.fences || [], ...p.lines || []]) assert(set.fences[f], `${id}: ${f}`);
  same(G.flip(G.flip(p)).ground, p.ground);
}
for (const r of Object.values(set.regions)) for (const id of [...r.camps, ...r.more, ...r.wild]) assert(set.plots[id], id);

// 随机生成：每个地区一批种子，路都通、不重叠；写成 JSON 再读回来一样；同一个种子两次一样
let again = 0; const t0 = Date.now();
for (const region in set.regions) for (let seed = 1; seed <= N; seed++) {
  const m = G.generate({ region, seed, plots: [3, 3] }, set); same(m.problems, []); again += m.tries > 1;
  if (seed > 20) continue;
  const j = F.stringify(m, set); same(F.stringify(F.parse(JSON.parse(F.pretty(j)), set), set), j); same(F.stringify(G.generate({ region, seed, plots: [3, 3] }, set), set), j);
}
const gen = (Date.now() - t0) / N / 5;

// 过渡：任意两种地形挨着，画面里只有这两种的颜色（加描边），而且次序靠后的多占一点
const W = 1024, H = Math.max(...Object.values(set.at).map(a => a[1] + a[3])), data = new Uint8Array(W * H * 4);
ids.forEach((n, i) => { const [x, y, w, h] = set.at['tex:' + n]; for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) data.set([0, 100 + i, 0, 255], ((y + v) * W + x + u) * 4); });
const atlas = { data, width: W, at: set.at }, flat = f => ({ W: 6, H: 6, ground: Uint8Array.from({ length: 36 }, (_, i) => f(i % 6, i / 6 | 0)), level: new Uint8Array(36), fences: new Map(), objects: [] });
for (let a = 0; a < ids.length; a++) for (let b = 0; b < a; b++) {
  const o = R.render(flat(x => x < 3 ? a : b), atlas, set), seen = {}; let empty = 0; const { X0, Y0 } = R.view({ W: 6, H: 6 });
  for (let i = 0; i < o.data.length; i += 4) if (o.data[i + 3] && o.data[i] === 0) seen[o.data[i + 1] - 100] = (seen[o.data[i + 1] - 100] || 0) + 1;
  for (let y = 0; y < 96; y++) for (let x = -90; x < 90; x++) if (Math.abs(x) / 2 + Math.abs(y - 48) < 46 && !o.data[((y + Y0) * o.width + x + X0) * 4 + 3]) empty++;
  same(Object.keys(seen).map(Number).sort((p, q) => p - q), [b, a]); assert.equal(empty, 0);
}

// 坏的 JSON 要报错，不能画出错的图
const ok = { size: [2, 1], legend: { g: 'grass' }, ground: ['gg'] }; F.parse(ok, set);
for (const bad of [{ ground: ['g'] }, { ground: ['gx'] }, { size: [0, 1] }, { level: ['09'] }, { fences: [['nope', 0, 0, 'n']] }, { objects: [['keep', 0, 0]] }, { objects: [['nope', 0, 0]] }]) assert.throws(() => F.parse({ ...ok, ...bad }, set));
// 点选：每格的中心点回自己
const p = G.generate({ region: 'village', seed: 5, plots: [3, 3] }, set), { X0, Y0 } = R.view(p);
for (let y = 0; y < p.H; y++) for (let x = 0; x < p.W; x++) { const L = p.level[y * p.W + x], q = R.pick(p, X0 + (x - y) * 16, Y0 + (x + y) * 8 + 8 - L * R.LIFT); if (q.L === L) same([q.x, q.y], [x, y]); else assert(q.L > L); }
{ const { data, width, height } = R.render({ ...p, objects: [], fences: new Map() }, { data: new Uint8Array(W * H * 4).fill(255), width: W, at: set.at }, set); let miss = 0; // 图里画了地面的地方都点得到，外沿的石边除外
  for (let y = 0; y < height - 24; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] && Math.abs(x - X0) / 2 + Math.abs(y - Y0 - p.W * 8) < p.W * 8 - 40 && !R.pick(p, x + .5, y + .5)) miss++; assert.equal(miss, 0); }
console.log(`通过：${N * 5} 张随机图（重拼过 ${again} 张，每张 ${gen.toFixed(2)} 毫秒），${ids.length * (ids.length - 1) / 2} 对地形过渡，${Object.keys(set.plots).length} 个样板，${Object.keys(set.objects).length} 件物件`);
