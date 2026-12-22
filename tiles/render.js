// 分层格子 → 一张图。一格 32×16 像素（2:1 等距），抬高一级 12 像素。全在内存里算，node 和网页共用。
//
// 地形过渡：在四个格心之间插值，离哪种地形近就画哪种；次序在 terrains.json 里靠后的盖住靠前的。
// 过渡是现算的，加一种地形只要一张能平铺的纹理，不用画它和别的地形之间的过渡图。
const tilesRender = (() => {
  const LIFT = 12, SKIRT = 16, TOP = 100, INK = [42, 27, 36];
  const ROUGH = { liquid: 60, soft: 110, grass: 190, snow: 150, hard: 40 }; // 边缘毛糙程度，千分之几格
  const noise = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (((h ^ (h >>> 16)) >>> 0) % 1024 - 512) / 512; };
  const view = m => ({ width: (m.W + m.H) * 16 + 16, height: (m.W + m.H) * 8 + TOP + SKIRT + 8, X0: m.H * 16 + 8, Y0: TOP });

  function render(m, atlas, set, opt = {}) {
    const { W, H, ground, level } = m, { width: cw, height: ch, X0, Y0 } = view(m), A = atlas.data, AW = atlas.width, at = atlas.at;
    const out = new Uint8ClampedArray(cw * ch * 4), depth = new Int16Array(cw * ch).fill(-1), high = new Uint8Array(cw * ch), tone = new Uint8Array(cw * ch).fill(255);
    const ter = Object.entries(set.terrains), tex = ter.map(([n]) => at['tex:' + n]), edge = ter.map(([, t]) => t.edge), rough = edge.map(e => ROUGH[e] / 1000), slant = ter.map(([, t]) => t.slant ? 1 : 0);
    const lv = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? -1 : opt.level === false ? 0 : level[y * W + x], gr = (x, y) => ground[(y < 0 ? 0 : y >= H ? H - 1 : y) * W + (x < 0 ? 0 : x >= W ? W - 1 : x)];
    const put = (k, s, f) => { const d = k * 4; out[d] = A[s] * f >> 8; out[d + 1] = A[s + 1] * f >> 8; out[d + 2] = A[s + 2] * f >> 8; out[d + 3] = 255; };
    const ink = (k, a) => { const d = k * 4; for (let i = 0; i < 3; i++) out[d + i] = (out[d + i] * (256 - a) + INK[i] * a) >> 8; };
    const mod = (a, n) => ((a % n) + n) % n;

    // 每个像素是哪种地形
    for (let py = -8; py < (W + H) * 8 + 8; py++) for (let px = -H * 16 - 4; px < W * 16 + 4; px++) {
      const a = (px / 16 + py / 8) / 2 - .5, b = (py / 8 - px / 16) / 2 - .5, x = Math.floor(a), y = Math.floor(b), c0 = gr(x, y), c1 = gr(x + 1, y), c2 = gr(x, y + 1), c3 = gr(x + 1, y + 1); let g = c0;
      if (c0 !== c1 || c0 !== c2 || c0 !== c3) {
        const u = a - x, v = b - y, w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = (1 - u) * v, w3 = u * v, n = noise(px >> 2, py >> 1); g = 256; let low = 256;
        for (let c of [c0, c1, c2, c3]) { if (c < low) low = c; const s = (c0 >= c ? w0 : 0) + (c1 >= c ? w1 : 0) + (c2 >= c ? w2 : 0) + (c3 >= c ? w3 : 0); if (s + n * rough[c] > .5 && (g === 256 || c > g)) g = c; }
        if (g === 256) g = low;
      }
      tone[(py + Y0) * cw + px + X0] = g;
    }
    const texel = (g, x, y) => { const t = tex[g]; return ((t[1] + mod(slant[g] ? y - (x >> 1) : y, t[3])) * AW + t[0] + mod(x, t[2])) * 4; };
    function diamond(x, y, lift, L) {
      const sx = X0 + (x - y) * 16, sy = Y0 + (x + y) * 8;
      for (let j = 0; j < 16; j++) { const half = j < 8 ? (j + 1) * 2 : (16 - j) * 2; for (let i = -half; i < half; i++) {
        const q = (sy + j) * cw + sx + i, k = q - lift * cw, g = tone[q], e = edge[g]; put(k, texel(g, sx + i - X0, sy + j - Y0), 256); depth[k] = x + y; high[k] = L;
        const up = tone[q - cw], dn = tone[q + cw], l = tone[q - 1], r = tone[q + 1]; if (up === g && dn === g && l === g && r === g && (e !== 'liquid' || (tone[q - 2 * cw] === g && tone[q - 3 * cw] === g))) continue;
        if (e === 'liquid') { const dry = o => o !== 255 && edge[o] !== 'liquid'; if (dry(up)) ink(k, 210); else if (dry(tone[q - 2 * cw]) || dry(tone[q - 3 * cw])) ink(k, 130); else if (dry(l) || dry(r) || dry(dn)) ink(k, 150); }
        else if (e === 'hard') { if ([up, dn, l, r].some(o => o !== g && o !== 255 && (o < g || edge[o] === 'hard') && edge[o] !== 'liquid')) ink(k, 150); }
        else if (dn < g && edge[dn] !== 'liquid') ink(k, e === 'grass' ? 70 : e === 'snow' ? 90 : 30);
      } }
    }
    // 竖着的一片：正面条子斜切。'n' 朝左下（亮），'w' 朝右下（暗）。ground = 坡面，要记深度
    function panel(name, x, y, side, lift, z, L, rows) {
      const t = at['wall:' + name], sx = X0 + (x - y) * 16, sy = Y0 + (x + y) * 8, h = rows || t[3], f = side === 'n' ? 256 : 196;
      for (let i = 0; i < 16; i++) { const px = side === 'n' ? sx + i : sx - 1 - i, u = ((side === 'n' ? x : y) * 16 + i) % t[2], by = sy + (i >> 1) - lift;
        for (let j = 0; j < h; j++) { const s = ((t[1] + j) * AW + t[0] + u) * 4; if (!A[s + 3]) continue; const py = by - h + 1 + j; if (py < 0 || py >= ch) continue; const k = py * cw + px; if (rows) { depth[k] = z; high[k] = L; } else if (high[k] > L && depth[k] > z) continue; put(k, s, f); } }
    }
    // 第一遍：地面和坡面，从后往前
    for (let s = 0; s < W + H - 1; s++) for (let y = Math.max(0, s - W + 1); y <= Math.min(H - 1, s); y++) {
      const x = s - y, L = lv(x, y); diamond(x, y, L * LIFT, L);
      for (const [u, v, side] of [[x, y + 1, 'n'], [x + 1, y, 'w']]) { const M = lv(u, v); if (M >= L) continue; const drop = M < 0 ? L * LIFT + SKIRT : (L - M) * LIFT; for (let d = 0; d < drop; d += LIFT) { const n = Math.min(LIFT, drop - d); panel('cliff', u, v, side, L * LIFT - d - n, s, L, n + 1); } }
    }
    if (opt.grid) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const L = lv(x, y) * LIFT; for (let i = 0; i < 16; i++) for (const px of [X0 + (x - y) * 16 + i, X0 + (x - y) * 16 - 1 - i]) ink((Y0 + (x + y) * 8 + (i >> 1) - L) * cw + px, 90); }
    // 第二遍：围栏和物件，从后往前
    const list = [];
    if (opt.fences !== false) for (const [e, style] of m.fences) { const [x, y, s] = e.split(','); list.push({ style, x: +x, y: +y, s, z: +x + +y - .5 }); }
    if (opt.objects !== false) for (const o of m.objects) list.push({ ...o, z: o.x + o.y + o.w + o.h - 2 + o.dy / 16 });
    list.sort((a, b) => a.z - b.z || a.x - b.x);
    for (const o of list) {
      if (o.style) { const L = Math.max(0, lv(o.x, o.y), o.s === 'n' ? lv(o.x, o.y - 1) : lv(o.x - 1, o.y)); panel(o.style, o.x, o.y, o.s, L * LIFT, o.z, L); continue; }
      const flip = o.id.endsWith('~'), name = o.id.replace('~', ''), t = at[name], small = set.objects[name].kind === '花草', step = name === 'steps', big = o.w * o.h > 1, L = lv(o.x, o.y);
      const cx = X0 + (o.x + o.w / 2 - o.y - o.h / 2) * 16 + o.dx, cy = Y0 + (o.x + o.y + (o.w + o.h) / 2) * 8 - L * LIFT + o.dy, foot = step ? 8 : big ? Math.round((o.w + o.h) * 4 - 3) : Math.min(5, t[3] >> 2), left = Math.round(cx - t[2] / 2), top = Math.round(cy + foot - t[3]);
      if (!small && !step) { const rx = Math.min(t[2] * .5, 14 * Math.max(o.w, o.h) + 2), ry = big ? foot * .8 : 4, my = Math.round(cy) + (big ? 1 : foot - 2);
        for (let j = -ry | 0; j <= ry; j++) for (let i = -rx | 0; i <= rx; i++) { if ((i / rx) ** 2 + (j / ry) ** 2 > 1) continue; const px = Math.round(cx) + i + 2, py = my + j; if (px < 0 || px >= cw || py < 0 || py >= ch) continue; const k = py * cw + px; if (depth[k] >= 0 && high[k] === L) ink(k, 80); } }
      for (let j = 0; j < t[3]; j++) for (let i = 0; i < t[2]; i++) { const s = ((t[1] + j) * AW + t[0] + (flip ? t[2] - 1 - i : i)) * 4; if (!A[s + 3]) continue; const px = left + i, py = top + j; if (px < 0 || px >= cw || py < 0 || py >= ch) continue; const k = py * cw + px; if (high[k] > L && depth[k] > o.z) continue; put(k, s, 256); }
    }
    return { data: out, width: cw, height: ch };
  }

  // 图上的点落在哪一格（算上高低）；给编辑器用
  // 点在画面上的哪一格：从高往低试，坡面算上面那格
  function pick(m, px, py) {
    const { X0, Y0 } = view(m), a = (px - X0) / 16;
    for (let z = 3 * LIFT; z >= 0; z--) {
      const b = (py - Y0 + z) / 8, x = Math.floor((a + b) / 2), y = Math.floor((b - a) / 2);
      if (x < 0 || y < 0 || x >= m.W || y >= m.H) continue;
      const L = m.level[y * m.W + x]; if (L * LIFT >= z) return { x, y, u: (a + b) / 2 - x, v: (b - a) / 2 - y, L };
    }
    return null;
  }
  return { render, pick, view, LIFT };
})();
if (typeof module !== 'undefined') module.exports = tilesRender;
