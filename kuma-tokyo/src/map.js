// 地図の画面: ひろげる・ちぢめる、動かす、ピンを打つ、種類でしぼる、一覧、道案内
import { WORLD, LANDMARKS, LM, LINES as RAIL, METRO, ROADS, DISTRICTS, PARKS, EXPRESSWAYS } from './geo.js';
import { streets as S, streetIdx, linesIn, areas, waters } from './real.js';
import { bodyAt } from './field.js';
import { cityBuildings, frontShops } from './city.js';
import { SHOPS } from './textures.js';
import { G } from './state.js';
import { Sound } from './audio.js';

const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; }, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FOOD = ['ramen', 'izakaya', 'yakitori', 'soba', 'sushi', 'unagi', 'tempura', 'monja', 'chanko', 'curry', 'korean', 'niku', 'burger', 'gyudon', 'famires', 'chuka', 'udon'], CAFE = ['cafe', 'kissaten', 'bakery', 'wagashi', 'taiyaki', 'crepe', 'senbei', 'ningyoyaki', 'snack', 'bar', 'donut'];
/** しぼりこみの種類: [番号, 名前, 色, 印, 店の種類] */
export const KINDS = [['story', '物語', '#f2c500', '!'], ['pin', 'ピン', '#c8352b', '▼'], ['sight', '名所', '#7a4fb0', '★'], ['food', '食事', '#d9541e', '食', FOOD], ['cafe', '喫茶・おやつ', '#a8672a', '茶', CAFE], ['conbini', 'コンビニ・薬', '#1a8a5a', 'コ', ['conbini', 'drug']], ['shop', '買いもの', '#2b6fb8', '店', null], ['car', '車の店', '#30363d', '車'], ['gas', 'ガソリン', '#b3261e', '油'], ['jr', '駅', '#15181c', '駅'], ['metro', '地下鉄', '#0a78c2', 'M'], ['board', '案内板', '#5f9a10', '?']];
const NOSHOP = new Set(['back', 'house', 'mansion', 'office', 'ware', 'gov', 'temple']);
const kindOf = c => { for (const k of KINDS) if (k[4] && k[4].includes(c)) return k[0]; return 'shop'; };
const CH = 128, cache = new Map();
/** 区画の店の一覧。町を細かく作るときと同じ手順で決めるので、行けば、そこにその店がある */
export function shopsIn(cx, cz) {
  const k = cx * 4096 + cz; let L = cache.get(k); if (L) return L; L = []; for (const B of cityBuildings(cx, cz)) { if (B.open || B.tower) continue; const seen = new Set(); for (const s of frontShops(B)) { const T = SHOPS[s.i]; if (!T || !T.name || NOSHOP.has(T.cat) || seen.has(T.name)) continue; seen.add(T.name); L.push({ x: s.x, z: s.z, name: T.name, cat: T.cat, kind: kindOf(T.cat) }); } }
  cache.set(k, L); return L;
}

export class MapView {
  /** h: {go(目的地), stop(), nav, warp(x,z), travel(駅), places()} */
  constructor(ui, body, st, h) {
    this.ui = ui; this.h = h; this.st = st; this.body = body; const M = G.map || (G.map = { k: 0.3, f: ['story', 'pin', 'sight', 'jr', 'metro'] }); this.M = M; this.x = st.x; this.z = st.z; this.k = Math.max(0.05, Math.min(6, M.k)); this.f = new Set(M.f); this.sel = null; this.alive = true; this.hot = [];
    body.style.position = 'relative'; const cv = this.cv = el('canvas'); cv.id = 'map'; cv.setAttribute('aria-label', '東京の地図'); body.appendChild(cv); this.g = cv.getContext('2d');
    const side = this.side = el('div', 'mside'), fl = el('div', 'mfil'); side.appendChild(fl); for (const [k, n, c, i] of KINDS) { const b = el('button', this.f.has(k) ? 'on' : '', `<i style="background:${c}">${i}</i>${n}`); b.type = 'button'; b.onclick = () => { this.f.has(k) ? this.f.delete(k) : this.f.add(k); b.classList.toggle('on', this.f.has(k)); M.f = [...this.f]; Sound.ui('select'); this.dirty = true; this.listT = 0; }; fl.appendChild(b); } this.list = el('div', 'mlist'); side.appendChild(this.list); body.appendChild(side);
    const zb = el('div', 'mzoom'); for (const [t, l, f] of [['＋', 'ひろげる', () => this.zoom(1.6)], ['－', 'ちぢめる', () => this.zoom(1 / 1.6)], ['◎', 'いまいる所', () => { this.x = st.x; this.z = st.z; this.k = Math.max(this.k, 0.6); this.dirty = true; }], ['☰', '一覧を出す・しまう', () => { side.classList.toggle('shut'); }]]) { const b = el('button', '', t); b.type = 'button'; b.title = l; b.setAttribute('aria-label', l); b.onclick = () => { f(); Sound.ui('select'); }; zb.appendChild(b); } body.appendChild(zb);
    this.card = el('div', 'mcard hide'); body.appendChild(this.card); const cu = this.cu = el('div', 'hide'); cu.id = 'mcur'; body.appendChild(cu); this.cur = { x: cv.clientWidth / 2, y: cv.clientHeight / 2 };
    if (body.clientWidth < 720) side.classList.add('shut'); this.size(); this.events(); this.places(); this.dirty = true; this.listT = 0; const loop = () => { if (!this.alive || !cv.isConnected) { this.alive = false; return; } requestAnimationFrame(loop); this.tick(); }; loop();
  }
  size() { const W = this.W = this.cv.clientWidth, H = this.H = this.cv.clientHeight, d = this.d = Math.min(2, devicePixelRatio || 1); this.cv.width = W * d; this.cv.height = H * d; this.dirty = true; }
  P(x, z) { return [(x - this.x) * this.k + this.W / 2, (z - this.z) * this.k + this.H / 2]; }
  inv(x, y) { return [(x - this.W / 2) / this.k + this.x, (y - this.H / 2) / this.k + this.z]; }
  zoom(f, mx = this.W / 2, my = this.H / 2) { const [x, z] = this.inv(mx, my), k = Math.max(Math.min(this.W / 11600, this.H / 14880) * 0.9, Math.min(6, this.k * f)); this.k = this.M.k = k; this.x = x - (mx - this.W / 2) / k; this.z = z - (my - this.H / 2) / k; this.clamp(); this.dirty = true; }
  clamp() { this.x = Math.max(WORLD.minX, Math.min(WORLD.maxX, this.x)); this.z = Math.max(WORLD.minZ, Math.min(WORLD.maxZ, this.z)); }
  events() {
    const cv = this.cv, T = new Map(); let moved = 0, pd = 0; cv.style.touchAction = 'none'; const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.onpointerdown = e => { try { cv.setPointerCapture(e.pointerId); } catch { /* 合成した入力 */ } T.set(e.pointerId, at(e)); if (T.size === 1) moved = 0; pd = 0; };
    cv.onpointermove = e => { const o = T.get(e.pointerId); if (!o) return; const n = at(e); if (T.size === 1) { moved += Math.hypot(n[0] - o[0], n[1] - o[1]); if (moved > 5) { this.x -= (n[0] - o[0]) / this.k; this.z -= (n[1] - o[1]) / this.k; this.clamp(); this.dirty = true; } } T.set(e.pointerId, n); if (T.size === 2) { moved = 99; const [a, b] = [...T.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) this.zoom(d / pd, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pd = d; } };
    cv.onpointerup = e => { if (!T.delete(e.pointerId)) return; pd = 0; if (moved <= 5 && !T.size) this.tap(...at(e)); }; cv.onpointercancel = e => { T.delete(e.pointerId); pd = 0; };
    cv.onwheel = e => { e.preventDefault(); this.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.006)), ...at(e)); };
    cv.onclick = e => { if (e.synthetic) this.tap(...at(e)); };
  }
  /** コントローラー: 左スティックで印を動かし、右スティックで地図、L2・R2 で大きさ */
  pad(n) {
    const c = this.cur; c.x += (n.lx + n.dx * 1.2) * 420 * n.dt; c.y += (n.ly + n.dy * 1.2) * 420 * n.dt; const ov = (v, m) => v < 30 ? v - 30 : v > m - 30 ? v - m + 30 : 0, ox = ov(c.x, this.W), oy = ov(c.y, this.H); c.x -= ox; c.y -= oy; const mx = ox + n.rx * 520 * n.dt, my = oy + n.ry * 520 * n.dt; if (mx || my) { this.x += mx / this.k; this.z += my / this.k; this.clamp(); this.dirty = true; }
    if (n.zin || n.zout) this.zoom(Math.exp(((n.zin || 0) - (n.zout || 0)) * 1.8 * n.dt), c.x, c.y); this.cu.style.left = c.x + 'px'; this.cu.style.top = c.y + 'px'; this.cu.classList.remove('hide');
    if (n.ok) { const b = this.sel && !this.card.classList.contains('hide') && Math.hypot(this.sx - c.x, this.sy - c.y) < 4 ? this.card.querySelector('button') : null; if (b) b.click(); else { this.tap(c.x, c.y); this.sx = c.x; this.sy = c.y; } }
    if (n.back) { if (this.sel) this.pick(null); else this.ui.close(); }
  }
  /** いつも同じ場所にあるもの */
  places() {
    const A = this.fix = [], b = this.ui.boards; for (const l of LANDMARKS) { const q = b.find(v => v.id === l.id); A.push({ kind: 'sight', x: l.x, z: l.z, gx: q ? q.x : l.x, gz: q ? q.z : l.z, name: l.name }); } for (const q of b) if (!G.codex[q.id]) A.push({ kind: 'board', x: q.x, z: q.z, name: (LM[q.id] ? LM[q.id].name + 'の' : '') + '案内板' });
    const w = this.ui.world, seen = new Set(); for (const s of w.stations) { if (seen.has(s.st.name)) continue; seen.add(s.st.name); A.push({ kind: 'jr', x: s.x, z: s.z, name: s.st.name + '駅', sub: s.line.name, st: s, ok: G.stamps[s.line.id + ':' + s.st.id] }); }
    if (this.ui.metro) for (const e of this.ui.metro.entrances) A.push({ kind: 'metro', x: e.x, z: e.z, name: e.st.name + '駅', sub: e.line.name, st: e, col: '#' + e.line.color.toString(16).padStart(6, '0'), ok: G.stamps[e.line.id + ':' + e.st.id] });
    for (const p of this.h.places ? this.h.places() : []) A.push(p); this.pins();
  }
  pins() { this.mov = []; const t = this.ui.target; if (t) this.mov.push({ kind: 'story', x: t.x, z: t.z, name: t.name || '物語の、つぎの場所' }); for (const p of G.pins || []) this.mov.push({ kind: 'pin', x: p.x, z: p.z, name: p.n, pin: p }); this.dirty = true; }
  shopKinds() { return KINDS.filter(k => (k[4] !== undefined) && this.f.has(k[0])).map(k => k[0]); }
  /** 画面の中の店。大きくしたときだけ、少しずつ調べる */
  shops() {
    const K = this.shopKinds(); this.vis = []; if (!K.length || this.k < 0.28) { this.more = false; return; } const [x0, z0] = this.inv(0, 0), [x1, z1] = this.inv(this.W, this.H), L = []; for (let i = Math.floor(x0 / CH); i <= Math.floor(x1 / CH); i++) for (let j = Math.floor(z0 / CH); j <= Math.floor(z1 / CH); j++) L.push([i, j]);
    const cx = this.x / CH - 0.5, cz = this.z / CH - 0.5; L.sort((a, b) => (a[0] - cx) ** 2 + (a[1] - cz) ** 2 - (b[0] - cx) ** 2 - (b[1] - cz) ** 2); const t0 = performance.now(); this.more = false; for (const [i, j] of L) { if (!cache.has(i * 4096 + j)) { if (performance.now() - t0 > 9) { this.more = true; continue; } } for (const s of shopsIn(i, j)) if (K.includes(s.kind)) this.vis.push(s); }
  }
  tick() {
    if (this.cv.clientWidth !== this.W || this.cv.clientHeight !== this.H) this.size(); if (this.dirty || this.more) { this.dirty = false; this.shops(); this.draw(); } if (--this.listT <= 0) { this.listT = this.more ? 20 : 45; this.fill(); }
  }
  draw() {
    const { g, W, H, k, d } = this, mc = this.ui.world.mapCanvas; g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#a9cfe0'; g.fillRect(0, 0, W, H); const [x0, z0] = this.inv(0, 0), [x1, z1] = this.inv(W, H);
    if (k < 0.4) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; const [ox, oy] = this.P(WORLD.minX, WORLD.minZ); g.drawImage(mc.canvas, ox, oy, mc.canvas.width / mc.sc * k, mc.canvas.height / mc.sc * k); }
    else this.detail(x0, z0, x1, z1);
    g.setTransform(d, 0, 0, d, 0, 0); const line = (p, w, c, a = 1) => { g.globalAlpha = a; g.beginPath(); p.forEach((q, i) => { const [x, y] = this.P(q[0], q[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.lineWidth = w; g.strokeStyle = c; g.lineJoin = g.lineCap = 'round'; g.stroke(); g.globalAlpha = 1; };
    if (this.f.has('metro')) for (const l of METRO) line(l.path.p, 3, '#' + l.color.toString(16).padStart(6, '0'), 0.65);
    const R = this.h.nav && this.h.nav.on; if (R) { const p = R.P.filter(q => q.s >= R.s - 5).map(q => [q.x, q.z]); line(p, 9, '#fff', 0.9); line(p, 5.5, '#1f7de0'); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; const txt = (t, x, y, f, c = '#15181c') => { g.font = f; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.92)'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }, F = '"Hiragino Sans","Noto Sans JP",sans-serif';
    const boxes = []; const fit = (x, y, w, h) => { if (x + w / 2 < 0 || x - w / 2 > W || y < 0 || y > H) return false; for (const b of boxes) if (Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < (b[3] + h) / 2) return false; boxes.push([x, y, w, h]); return true; };
    this.hot = []; const all = [...this.mov, ...this.fix.filter(p => this.f.has(p.kind)), ...this.vis], draw = []; for (const p of all) { if (p.kind === 'pin' && !this.f.has('pin')) continue; if (p.kind === 'story' && !this.f.has('story')) continue; const [x, y] = this.P(p.x, p.z); if (x < -12 || y < -12 || x > W + 12 || y > H + 12) continue; draw.push([p, x, y]); }
    const r = Math.max(6.5, Math.min(11, 6 + k * 4)); for (let i = draw.length - 1; i >= 0; i--) { const [p, x, y] = draw[i], K = KINDS.find(q => q[0] === p.kind), R2 = p.kind === 'story' || p.kind === 'pin' ? r + 4 : r; this.hot.push({ x, y, p }); g.beginPath(); if (p.kind === 'pin') { g.moveTo(x, y); g.arc(x, y - R2 * 1.5, R2, 0.8, Math.PI - 0.8, true); g.closePath(); } else if (p.kind === 'story') { g.moveTo(x, y - R2); g.lineTo(x + R2, y); g.lineTo(x, y + R2); g.lineTo(x - R2, y); g.closePath(); } else g.arc(x, y, R2, 0, 7); g.fillStyle = p.col || K[2]; g.fill(); g.lineWidth = 1.8; g.strokeStyle = this.sel === p ? '#15181c' : '#fff'; g.stroke(); g.fillStyle = p.kind === 'story' ? '#15181c' : '#fff'; g.font = `bold ${Math.round(R2 * 1.15)}px ${F}`; if (R2 > 7 || p.kind === 'story' || p.kind === 'pin') g.fillText(p.kind === 'pin' ? '●' : K[3], x, p.kind === 'pin' ? y - R2 * 1.5 : y + 0.5); }
    for (const [p, x, y] of draw) { const min = { story: 0, pin: 0, sight: 0.16, jr: 0.14, metro: 0.42, gas: 0.3, car: 0.1, board: 0.5 }[p.kind] ?? 0.95; if (k < min && this.sel !== p) continue; const t = p.name, w = t.length * 11.5 + 6; if (this.sel === p || fit(x, y + r + 9, w, 15)) txt(t, x, y + r + 9, `${p.kind === 'sight' || p.kind === 'jr' || p.kind === 'story' ? 'bold ' : ''}11.5px ${F}`); }
    if (k < 1.2) for (const q of DISTRICTS) { const [x, y] = this.P(q.x, q.z), w = q.name.length * 15; if ((k > 0.11 || q.idx % 3 === 0) && fit(x, y, w, 18)) txt(q.name, x, y, `bold 14px ${F}`, '#5b6470'); }
    if (k > 0.35) for (const o of ROADS) { const s = o.path.len; for (let i = 1; i < 24; i++) { const q = o.path.p[Math.floor(o.path.p.length * i / 24)]; if (!q) continue; const [x, y] = this.P(q[0], q[1]); if (fit(x, y, o.name.length * 11, 14)) { txt(o.name, x, y, `11px ${F}`, '#7a5a16'); i += 3; } } }
    if (this.sel && this.sel.free) { const [x, y] = this.P(this.sel.x, this.sel.z); g.strokeStyle = '#c8352b'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 9, 0, 7); g.moveTo(x - 15, y); g.lineTo(x + 15, y); g.moveTo(x, y - 15); g.lineTo(x, y + 15); g.stroke(); }
    const [px, py] = this.P(this.st.x, this.st.z); g.save(); g.translate(px, py); g.rotate(-this.st.yaw + Math.PI); g.fillStyle = '#c8352b'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fill(); g.stroke(); g.restore();
    { const m = [20, 50, 100, 200, 500, 1000, 2000].find(v => v * k > 60) || 5000, w = m * k; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(W - w - 26, H - 30, w + 16, 22); g.strokeStyle = '#15181c'; g.lineWidth = 2; g.beginPath(); g.moveTo(W - w - 18, H - 17); g.lineTo(W - w - 18, H - 12); g.lineTo(W - 18, H - 12); g.lineTo(W - 18, H - 17); g.stroke(); g.fillStyle = '#15181c'; g.font = `11px ${F}`; g.fillText(m < 1000 ? m + ' m' : m / 1000 + ' km', W - 18 - w / 2, H - 22); }
  }
  /** 大きくしたとき: 道・公園・水面・建物を、線の形から描きなおす */
  detail(x0, z0, x1, z1) {
    const { g, k, d } = this; g.setTransform(d * k, 0, 0, d * k, d * (this.W / 2 - this.x * k), d * (this.H / 2 - this.z * k)); g.fillStyle = '#e9e4d8'; g.fillRect(Math.max(x0, WORLD.minX), Math.max(z0, WORLD.minZ), Math.min(x1, WORLD.maxX) - Math.max(x0, WORLD.minX), Math.min(z1, WORLD.maxZ) - Math.max(z0, WORLD.minZ));
    const tr = (L, i) => { for (let q = L.o[i]; q < L.o[i + 1]; q++) q === L.o[i] ? g.moveTo(L.pt[q * 2], L.pt[q * 2 + 1]) : g.lineTo(L.pt[q * 2], L.pt[q * 2 + 1]); }; g.lineJoin = g.lineCap = 'round';
    const B = this.box || (this.box = Array.from({ length: areas.n }, (_, i) => { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (let q = areas.o[i]; q < areas.o[i + 1]; q++) { const x = areas.pt[q * 2], z = areas.pt[q * 2 + 1]; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); e = Math.max(e, z); } return [a, b, c, e]; })), out = b => b[2] < x0 || b[0] > x1 || b[3] < z0 || b[1] > z1;
    for (let i = 0; i < areas.n; i++) { const v = areas.k[i]; if (v > 250 || out(B[i])) continue; const pk = PARKS[v - 1]; g.beginPath(); tr(areas, i); g.fillStyle = pk && pk.kind === 'grave' ? '#cfd6bd' : pk && pk.kind === 'campus' ? '#e6dfc4' : '#b9d6a2'; g.fill(); }
    const WB = this.wbox || (this.wbox = waters.map(w => { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (const q of w.p) { a = Math.min(a, q[0]); c = Math.max(c, q[0]); b = Math.min(b, q[1]); e = Math.max(e, q[1]); } return [a, b, c, e]; })); g.beginPath(); waters.forEach((w, i) => { if (!out(WB[i])) for (const r of [w.p, ...w.holes]) { r.forEach((q, j) => j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); } }); g.fillStyle = '#a9cfe0'; g.fill('evenodd');
    const by = [[], [], [], [], [], [], [], []]; for (const i of linesIn(streetIdx, x0, z0, x1, z1)) by[Math.min(7, S.k[i])].push(i);
    if (k > 0.9) { const t0 = performance.now(); g.fillStyle = '#d6cfbf'; g.strokeStyle = '#bdb5a3'; g.lineWidth = 0.8 / k; for (let i = Math.floor(x0 / CH); i <= Math.floor(x1 / CH); i++) for (let j = Math.floor(z0 / CH); j <= Math.floor(z1 / CH); j++) { const key = i * 4096 + j, C = this.bl || (this.bl = new Map()); let p = C.get(key); if (!p) { if (performance.now() - t0 > 14) { this.late = true; continue; } p = new Path2D(); for (const b of cityBuildings(i, j)) { b.poly.forEach((q, n) => n ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); } C.set(key, p); } g.fill(p); if (k > 1.6) g.stroke(p); } if (this.late) { this.late = false; this.dirty = true; } }
    for (const [ks, e, c] of [[[7, 6, 5], 0, '#f3efe4'], [[4], 0, '#fff'], [[3], 0, '#fff'], [[2], 0, '#fff'], [[1], 0, '#fff']]) for (const q of ks) { if (q > 5 && k < 0.8) continue; const G2 = new Map(); for (const i of by[q]) { const w = Math.max(S.w[i], 1.6 / k); (G2.get(w) || G2.set(w, []).get(w)).push(i); } for (const [w, L] of G2) { g.beginPath(); for (const i of L) tr(S, i); g.lineWidth = w; g.strokeStyle = c; g.stroke(); } }
    const line = (p, w, c) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }; for (const r of ROADS) line(r.path.p, r.half * 2 + 5, '#fff'); for (const r of ROADS) line(r.path.p, r.half * 2, r.cls === 'A' ? '#f6d98a' : '#fbf3cf'); g.globalAlpha = 0.55; for (const e of EXPRESSWAYS) line(e.path.p, 9, '#8fb7a5'); g.globalAlpha = 1;
    for (const l of RAIL) { line(l.path.p, 9, '#555'); g.setLineDash([12, 12]); line(l.path.p, 5.5, l.id === 'yamanote' ? '#8fc31f' : '#ffd400'); g.setLineDash([]); }
  }
  tap(mx, my) { let b = null, bd = this.ui.input.device === 'key' ? 14 : 24; for (const h of this.hot) { const d = Math.hypot(h.x - mx, (h.p.kind === 'pin' ? h.y - 16 : h.y) - my); if (d < bd) { bd = d; b = h.p; } } if (b) { this.pick(b); return; } const [x, z] = this.inv(mx, my); if (x < WORLD.minX || x > WORLD.maxX || z < WORLD.minZ || z > WORLD.maxZ) return; this.pick({ free: true, x, z, name: 'この場所', kind: 'pin' }); }
  pick(p) {
    this.sel = p; const c = this.card; c.classList.toggle('hide', !p); this.dirty = true; if (!p) return; Sound.ui('select'); const x = p.gx ?? p.x, z = p.gz ?? p.z, D = Math.hypot(x - this.st.x, z - this.st.z), K = KINDS.find(k => k[0] === p.kind); c.innerHTML = `<h3>${esc(p.name)}</h3><p>${p.free ? '' : esc(p.sub || K[1]) + '　'}ここから ${D < 1000 ? Math.round(D / 10) * 10 + ' m' : (D / 1000).toFixed(1) + ' km'}</p>`; const m = el('div', 'mbtn'), add = (t, f, k) => { const b = el('button', k || '', t); b.type = 'button'; b.onclick = f; m.appendChild(b); };
    const N = this.h.nav, on = N && N.dest && Math.hypot(N.dest.x - x, N.dest.z - z) < 3; if (on) add('案内をやめる', () => { N.stop(); this.pick(p); }); else add('ここまで案内', () => { if (this.h.go({ x, z, name: p.free ? '' : p.name })) { this.pick(null); } }, 'main');
    if (p.pin) { add('名前をかえる', () => this.rename(p)); add('ピンをはずす', () => { G.pins = G.pins.filter(q => q !== p.pin); this.pins(); this.pick(null); }); } else add('ピンを打つ', () => { const L = G.pins || (G.pins = []); if (L.length >= 40) L.shift(); L.push({ x: Math.round(x), z: Math.round(z), n: p.free ? 'ピン ' + (L.length + 1) : p.name }); this.f.add('pin'); this.side.querySelectorAll('.mfil button')[1].classList.add('on'); this.pins(); this.pick(this.mov[this.mov.length - 1]); });
    if (p.st && (p.ok || G.dev)) add('電車で移動', () => { this.ui.close(); if (p.ok) this.h.travel(p.st); else this.h.warp(p.st.x, p.st.z, p.st.st.name + '駅', true); }); if (G.dev) add('ここへとぶ', () => { this.ui.close(); this.h.warp(x, z, ''); }); c.appendChild(m);
  }
  rename(p) { const c = this.card, i = el('input'); i.type = 'text'; i.maxLength = 16; i.value = p.name; i.setAttribute('aria-label', 'ピンの名前'); c.querySelector('h3').replaceWith(i); i.focus(); i.select(); const done = () => { if (!i.isConnected) return; p.pin.n = i.value.trim() || p.name; this.pins(); this.pick(this.mov.find(q => q.pin === p.pin)); }; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) done(); }; i.onblur = done; }
  /** 近い順の一覧。店は、近くの区画から順に調べる */
  fill() {
    const K = this.shopKinds(), L = [...this.mov, ...this.fix].filter(p => this.f.has(p.kind)), { x, z } = this.st, D = p => Math.hypot(p.x - x, p.z - z); let more = false; if (K.length) { const cx = Math.floor(x / CH), cz = Math.floor(z / CH), t0 = performance.now(); let n = 0; for (let R = 0; R < 9 && !more && n < 60; R++) for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== R) continue; if (!cache.has((cx + i) * 4096 + cz + j) && performance.now() - t0 > 12) { more = true; continue; } for (const s of shopsIn(cx + i, cz + j)) if (K.includes(s.kind)) { L.push(s); n++; } } }
    if (more) this.listT = 3; const top = L.sort((a, b) => (a.kind === 'story' ? -1e9 : D(a)) - (b.kind === 'story' ? -1e9 : D(b))).slice(0, 60), key = top.map(p => p.name + (p.x | 0)).join(); if (key === this.lkey) return; this.lkey = key; const s = this.list.scrollTop; this.list.innerHTML = ''; if (!top.length) this.list.appendChild(el('p', '', '上のボタンで、見たい種類をえらんでください。'));
    for (const p of top) { const q = KINDS.find(k => k[0] === p.kind), d = D(p), b = el('button', '', `<i style="background:${p.col || q[2]}">${q[3]}</i><span>${esc(p.name)}</span><small>${d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1) + ' km'}</small>`); b.type = 'button'; b.onclick = () => { this.x = p.x; this.z = p.z; this.k = Math.max(this.k, 1); this.pick(p); }; this.list.appendChild(b); } this.list.scrollTop = s;
  }
}
