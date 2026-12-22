// 随机拼一张：地区 + 种子 → 地图 JSON（format.js 的格式）。只用整数，同一个种子每次结果一样。
// 先按疏密撒地形，再盖上几个营地样板（plots.json，8×8 格），修路连起来，最后撒花草。
const tilesGen = (F => {
  const SIDE = 8, LIQUID = new Set(['water', 'deepwater', 'lava', 'swamp']);
  const SOFT = /^(pine|bush|rock|flatrock|grass|fern|tuft|flower|pebble|leaf|stump|branch|sapling|boulder)/; // 修路时可以清掉的
  const EXTRA = { w: 'water', D: 'deepwater', a: 'farm', r: 'mosaic', b: 'planks', s: 'sand', S: 'snow', I: 'ice', L: 'lava', P: 'swamp', V: 'cave' };
  function rng(seed) { let a = seed >>> 0; const f = n => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; }; f.pick = l => l[f(l.length)]; return f; }
  function hash(x, y, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) % 1024; }
  // 大片的疏密：4 格一个点，中间插值，0–1023
  function patch(x, y, s) { const X = x >> 2, Y = y >> 2, u = x & 3, v = y & 3, a = hash(X, Y, s), b = hash(X + 1, Y, s), c = hash(X, Y + 1, s), d = hash(X + 1, Y + 1, s); return ((a * (4 - u) + b * u) * (4 - v) + (c * (4 - u) + d * u) * v) >> 4; }
  const SWAP = { 'cottage-a': 'cottage-b', 'cottage-b': 'cottage-a' };
  // 沿对角线翻转一个样板：同一份当两份用，物件跟着左右翻
  function flip(p) {
    const s = d => d === 'n' ? 'w' : 'n';
    return { ...p, hub: p.hub && [p.hub[1], p.hub[0]], ground: p.ground.map((_, y) => p.ground.map(r => r[y]).join('')), level: (p.level || []).map(([x, y, w, h, l]) => [y, x, h, w, l]),
      fences: (p.fences || []).map(([n, x, y, w, h]) => [n, y, x, h, w]), gates: (p.gates || []).map(([x, y, d]) => [y, x, s(d)]), lines: (p.lines || []).map(([n, x, y, d, k]) => [n, y, x, s(d), k]),
      objects: p.objects.map(([id, x, y]) => [SWAP[id] || (id.endsWith('~') ? id.slice(0, -1) : id + '~'), y, x]) };
  }

  function layout(spec, region, set, r) {
    const [w, h] = spec.plots, slots = Array(w * h).fill(null), free = slots.map((_, i) => i);
    const put = (at, id) => { slots[at] = id + (r(2) ? '~' : ''); free.splice(free.indexOf(at), 1); }, same = (i, id) => slots[i] && F.bare(slots[i]) === id;
    const want = spec.need || [...region.camps, ...region.more].slice(0, Math.max(1, Math.floor(w * h * .45)));
    for (const id of want) {
      if (!free.length) break;
      const near = i => slots.some((s, j) => s && set.plots[F.bare(s)].hub && Math.abs(i % w - j % w) + Math.abs((i / w | 0) - (j / w | 0)) < 2), far = free.filter(i => !near(i));
      put(r.pick(far.length ? far : free), id);
    }
    for (const i of [...free]) {
      const ok = region.wild.filter(k => !(i % w && same(i - 1, k) || (i + 1) % w && same(i + 1, k) || same(i - w, k) || same(i + w, k))), few = ok.filter(k => !slots.some((_, j) => same(j, k)));
      put(i, r.pick(few.length ? few : ok.length ? ok : region.wild));
    }
    return slots;
  }

  function once(spec, set, t) {
    const seed = spec.seed | 0, r = rng(seed + 1 + t * 100003), region = set.regions[spec.region || 'village'], [pw, ph] = spec.plots, W = pw * SIDE, H = ph * SIDE, at = (x, y) => y * W + x, inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    const ids = Object.keys(set.terrains), T = c => ids.indexOf(region.ground[c] || EXTRA[c]), liquid = i => LIQUID.has(ids[i]), slots = layout(spec, region, set, r);
    const m = { W, H, ground: new Uint8Array(W * H), level: new Uint8Array(W * H), fences: new Map(), objects: [] }, used = new Uint8Array(W * H), kept = new Uint8Array(W * H), stair = new Uint8Array(W * H), hubs = [], problems = [];
    const lush = Math.round((spec.grass == null ? region.lush : spec.grass) * 1024);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m.ground[at(x, y)] = T(patch(x, y, seed + 7) < lush ? 'g' : 'd');
    slots.forEach((slot, i) => {
      const id = F.bare(slot), ox = i % pw * SIDE, oy = (i / pw | 0) * SIDE; let p = set.plots[id]; if (slot.endsWith('~')) p = flip(p);
      p.ground.forEach((row, y) => [...row].forEach((c, x) => { if (c === '.') return; m.ground[at(ox + x, oy + y)] = T(c); if (p.hub && c !== 'g') kept[at(ox + x, oy + y)] = 1; }));
      for (const [x, y, w, h, l] of p.level || []) for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) m.level[at(ox + x + u, oy + y + v)] = l;
      const edge = (n, x, y, s) => { if (!(p.gates || []).some(g => g[0] === x && g[1] === y && g[2] === s)) m.fences.set(`${ox + x},${oy + y},${s}`, n); };
      for (const [n, x, y, w, h] of p.fences || []) { for (let k = 0; k < w; k++) { edge(n, x + k, y, 'n'); edge(n, x + k, y + h, 'n'); } for (let k = 0; k < h; k++) { edge(n, x, y + k, 'w'); edge(n, x + w, y + k, 'w'); } }
      for (const [n, x, y, s, k = 1] of p.lines || []) for (let j = 0; j < k; j++) edge(n, s === 'n' ? x + j : x, s === 'w' ? y + j : y, s);
      for (const [name, x, y] of p.objects) {
        const [w, h] = F.footprint(name, set.objects); m.objects.push({ id: name, x: ox + x, y: oy + y, w, h, dx: 0, dy: 0 });
        if (x < 0 || y < 0 || x + w > SIDE || y + h > SIDE) problems.push(`${id} 的 ${name} 出了样板`);
        for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) { const c = at(ox + x + u, oy + y + v); if (used[c]) problems.push(`${id} 的 ${name} 和别的物件重叠`); used[c] = SOFT.test(name) ? 3 : 1; if (F.bare(name) === 'steps') { used[c] = 2; stair[c] = 1; } }
      }
      if (p.hub) hubs.push({ id, x: ox + p.hub[0], y: oy + p.hub[1] });
    });
    // 两格之间过不过得去：围栏挡，高低差要有台阶
    const wall = (x, y, u, v) => m.fences.has(u > x ? `${u},${y},w` : u < x ? `${x},${y},w` : v > y ? `${x},${v},n` : `${x},${y},n`);
    const walk = (x, y, u, v) => { if (!inside(u, v) || used[at(u, v)] === 1 || wall(x, y, u, v)) return false; const a = m.level[at(x, y)], b = m.level[at(u, v)]; return a === b || (Math.abs(a - b) === 1 && stair[at(x, y)] + stair[at(u, v)] > 0); };
    const road = new Uint8Array(W * H);
    function route(from, goal) {
      const cost = new Int32Array(W * H).fill(1e9), prev = new Int32Array(W * H).fill(-1), q = [[from]]; cost[from] = 0;
      for (let c = 0; c < q.length; c++) for (const i of q[c] || []) {
        if (cost[i] !== c) continue; if (goal(i)) { for (let k = i; k >= 0; k = prev[k]) road[k] = 1; return true; }
        const x = i % W, y = i / W | 0;
        for (const [u, v] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (!walk(x, y, u, v)) continue; const j = at(u, v), k = c + (road[j] ? 1 : (used[j] === 3 ? 60 : 0) + (liquid(m.ground[j]) ? 70 : 0) + 6 + (hash(u >> 1, v >> 1, seed + 3) >> 6)); if (k < cost[j]) { cost[j] = k; prev[j] = i; (q[k] = q[k] || []).push(j); } }
      }
      return false;
    }
    if (spec.roads !== false && hubs.length) {
      const o = hubs[0], far = h => Math.abs(h.x - o.x) + Math.abs(h.y - o.y), side = hash(1, 2, seed) & 3; road[at(o.x, o.y)] = 1;
      for (const h of hubs.slice(1).sort((a, b) => far(a) - far(b))) if (!route(at(h.x, h.y), i => road[i])) problems.push(`${set.plots[h.id].name} 没有路`);
      if (!route(at(o.x, o.y), i => { const x = i % W, y = i / W | 0; return [y === H - 1, x === W - 1, x === 0, y === 0][side]; })) problems.push('没有路通到地图外');
      for (let i = 0; i < road.length; i++) if (road[i]) m.ground[i] = T(liquid(m.ground[i]) ? 'b' : 'c'); // 过水的地方铺木板
      m.objects = m.objects.filter(o => { for (let v = 0; v < o.h; v++) for (let u = 0; u < o.w; u++) if (road[at(o.x + u, o.y + v)] && !stair[at(o.x, o.y)]) return false; return true; });
    }
    const many = Math.round((spec.scatter == null ? .22 : spec.scatter) * 1024), n8 = (a, i) => a + '-' + (i % 8 + 1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = at(x, y), g = m.ground[i]; if (used[i] || road[i] || kept[i] || (g !== T('g') && g !== T('d')) || hash(x, y, seed + 11) >= many) continue;
      const k = hash(x, y, seed + 13), v = hash(x, y, seed + 23), id = g === T('g') ? (k < 420 ? n8('tuft', v) : k < 640 ? n8('flower', v) : k < 720 ? n8('leaf', v) : k < 780 ? n8('pebble', v) : region.trees[v % region.trees.length]) : k < 480 ? n8('pebble', v) : k < 840 ? n8('tuft', v) : n8('leaf', v);
      const [w, h] = F.footprint(id, set.objects); if (w * h > 1) continue;
      m.objects.push({ id, x, y, w, h, dx: hash(x, y, seed + 17) % 13 - 6, dy: hash(x, y, seed + 19) % 7 - 3 }); used[i] = 1;
    }
    return { ...m, slots, problems };
  }
  // 拼完就查，有问题换一种排法再拼（最多 20 次，结果仍由种子决定）
  function generate(spec, set) { let m; for (let t = 0; t < 20; t++) { m = once(spec, set, t); m.tries = t + 1; if (!m.problems.length) break; } return m; }
  return { generate, flip, hash, SIDE };
})(typeof tilesFormat !== 'undefined' ? tilesFormat : require('./format.js'));
if (typeof module !== 'undefined') module.exports = tilesGen;
