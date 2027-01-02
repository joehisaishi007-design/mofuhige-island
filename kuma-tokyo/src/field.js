// 地形・道路・水辺・地区を、座標から引くための関数群。
import { WORLD, ROADS, PARKS, DISTRICTS, LANDMARKS, LINES, EXPRESSWAYS } from './geo.js';
import { GEO, sdf, kindGrid, dem, waters, streetNear } from './real.js';
import { TWIN, inTwin, twinY, twinMix, twinBase } from './twindata.js';

// ───── 乱数（場所から決まる。同じ場所はいつも同じ結果） ─────
export function hash2(x, y, seed = 0) {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263 + seed * 1274126177;
  h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export { rng } from './rng.js'; import { rng } from './rng.js';
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, 7), b = hash2(xi + 1, yi, 7), c = hash2(xi, yi + 1, 7), d = hash2(xi + 1, yi + 1, 7);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ───── 線分の格子（近くの線分をすばやく探す） ─────
class SegGrid {
  constructor(cell) { this.cell = cell; this.m = new Map(); }
  add(path, payload, pad) {
    const p = path.p, c = this.cell;
    for (let i = 0; i < p.length - 1; i++) {
      const x0 = Math.floor((Math.min(p[i][0], p[i + 1][0]) - pad) / c), x1 = Math.floor((Math.max(p[i][0], p[i + 1][0]) + pad) / c);
      const z0 = Math.floor((Math.min(p[i][1], p[i + 1][1]) - pad) / c), z1 = Math.floor((Math.max(p[i][1], p[i + 1][1]) + pad) / c);
      for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
        const k = gx * 100003 + gz; let a = this.m.get(k); if (!a) this.m.set(k, a = []);
        a.push(payload, path, i);
      }
    }
  }
  // 一番近い線分。out = {o(payload), d, s, dx, dz, side}
  nearest(x, z, out, filter) {
    const a = this.m.get(Math.floor(x / this.cell) * 100003 + Math.floor(z / this.cell));
    out.o = null; out.d = 1e9;
    if (!a) return out;
    for (let k = 0; k < a.length; k += 3) {
      const o = a[k]; if (filter && !filter(o)) continue;
      const path = a[k + 1], i = a[k + 2], p = path.p;
      const ax = p[i][0], az = p[i][1], bx = p[i + 1][0], bz = p[i + 1][1];
      const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1;
      let t = ((x - ax) * vx + (z - az) * vz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + vx * t, pz = az + vz * t, d = Math.hypot(x - px, z - pz);
      const eff = o.half !== undefined ? d - o.half : d; // 道は幅を引いた距離で比べる
      if (eff < out.e || out.o === null) {
        const L = Math.sqrt(L2);
        out.o = o; out.d = d; out.e = eff; out.s = path.cum[i] + L * t; out.dx = vx / L; out.dz = vz / L;
        out.side = (vx * (z - az) - vz * (x - ax)) > 0 ? 1 : -1; // 進行方向の右なら +1
      }
    }
    return out;
  }
}
const roadGrid = new SegGrid(48), railGrid = new SegGrid(48), expGrid = new SegGrid(48);
for (const r of ROADS) roadGrid.add(r.path, r, 46);
for (const l of LINES) railGrid.add(l.path, l, 40);
for (const e of EXPRESSWAYS) expGrid.add(e.path, e, 30);

const _r = {}, _rl = {};
/** 近くの幹線道路。corridor 内なら inRoad=true。戻り値は使い回しのオブジェクト。 */
export function roadNear(x, z, out = _r) {
  roadGrid.nearest(x, z, out);
  if (out.o) { out.inRoad = out.d < out.o.half; out.inWalk = !out.inRoad && out.d < out.o.half + out.o.walk; }
  else { out.inRoad = out.inWalk = false; }
  return out;
}
export function railNear(x, z, out = _rl) { return railGrid.nearest(x, z, out); }
export function expNear(x, z, out = {}) { return expGrid.nearest(x, z, out); }

const RG = GEO.G, RW = GEO.W, RH = GEO.H;
/** 水の中なら正（岸からの距離）、陸なら負（岸までの距離、-42 まで）。4m 格子をなめらかに読む */
export function waterEdge(x, z) {
  let fx = (x - GEO.X0) / RG - 0.5, fz = (z - GEO.Z0) / RG - 0.5; fx = fx < 0 ? 0 : fx > RW - 1.001 ? RW - 1.001 : fx; fz = fz < 0 ? 0 : fz > RH - 1.001 ? RH - 1.001 : fz;
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * RW + i;
  return ((sdf[k] * (1 - u) + sdf[k + 1] * u) * (1 - v) + (sdf[k + RW] * (1 - u) + sdf[k + RW + 1] * u) * v - 128) / 3;
}
/** 土地の種類の番号（0=街 1..=公園の番号 250=芝 251=運動場 252=広場 253=学校 254=線路の敷地） */
export function landAt(x, z) { const i = Math.floor((x - GEO.X0) / RG), j = Math.floor((z - GEO.Z0) / RG); return i < 0 || j < 0 || i >= RW || j >= RH ? 0 : kindGrid[j * RW + i]; }

// ───── 公園 ─────
export function parkAt(x, z) { const k = landAt(x, z); return k > 0 && k < 250 ? PARKS[k - 1] || null : null; }
export function landmarkZone(x, z) {
  for (const l of LANDMARKS) { if (l.r > 0) { const dx = x - l.x, dz = z - l.z; if (dx * dx + dz * dz < l.r * l.r) return l; } }
  return null;
}

// ───── 高さ ─────  実際の標高（建物の足もとの高さから作った 30m 格子）
/** なだらかな地面の高さ（水辺のくぼみは含まない） */
export function baseHeight(x, z) { const h = baseHeight0(x, z); return TWIN && inTwin(x, z) ? twinBase(x, z, h) : h; }
/** 測りなおす前の、区の地形データの高さ */
export function baseHeight0(x, z) {
  const W = GEO.dw, H = GEO.dh; let fx = (x - GEO.X0) / GEO.D, fz = (z - GEO.Z0) / GEO.D; fx = fx < 0 ? 0 : fx > W - 1.001 ? W - 1.001 : fx; fz = fz < 0 ? 0 : fz > H - 1.001 ? H - 1.001 : fz;
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * W + i;
  return dem[k] * (1 - u) * (1 - v) + dem[k + 1] * u * (1 - v) + dem[k + W] * (1 - u) * v + dem[k + W + 1] * u * v;
}
const _g = {}, _sg = {};
// ───── 水面の高さと、橋の床 ─────
// 海とつながる川・運河（いちばん大きい水面）は潮の高さ。堀と池は、それぞれの岸から決める
const WB = waters.map((w, i) => {
  let a = 0; const n = w.p.length; for (let k = 0; k < n; k++) { const q = w.p[k], r = w.p[(k + 1) % n]; a += q[0] * r[1] - r[0] * q[1]; } a = Math.abs(a / 2);
  const hs = w.p.map(q => baseHeight(q[0], q[1])).sort((p, q) => p - q), lo = hs[Math.floor(n * 0.08)];
  return { i, w, area: a, y: lo - (a < 700 ? 0.35 : a < 9000 ? 0.7 : 1.5), kind: a > 5e6 ? 'river' : a < 700 ? 'pool' : a > 13000 ? 'moat' : 'pond' };
});
const BIG = WB.find(b => b.kind === 'river');
const wcell = new Map(); for (const b of WB) { if (b === BIG) continue; const B = b.w.bb; for (let i = Math.floor((B[0] - 8) / 64); i <= Math.floor((B[2] + 8) / 64); i++) for (let j = Math.floor((B[1] - 8) / 64); j <= Math.floor((B[3] + 8) / 64); j++) { const k = i * 100003 + j; let a = wcell.get(k); if (!a) wcell.set(k, a = []); a.push(b); } }
function ringDist(P, x, z) { let ins = false, d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j][0], az = P[j][1], vx = P[i][0] - ax, vz = P[i][1] - az; if ((P[i][1] > z) !== (az > z) && x < vx * (z - az) / vz + ax) ins = !ins; let t = ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; d = Math.min(d, (x - ax - vx * t) ** 2 + (z - az - vz * t) ** 2); } d = Math.sqrt(d); return ins ? -d : d; }
const wcache = new Map();
/** (x,z) に近い水面（川・堀・池） */
export function bodyAt(x, z) {
  const a = wcell.get(Math.floor(x / 64) * 100003 + Math.floor(z / 64)); if (!a) return BIG; const k = Math.floor(x / 4) * 200003 + Math.floor(z / 4); let b = wcache.get(k); if (b) return b;
  b = BIG; let bd = 6; for (const q of a) { const B = q.w.bb; if (x < B[0] - 6 || x > B[2] + 6 || z < B[1] - 6 || z > B[3] + 6) continue; const d = ringDist(q.w.p, x, z); if (d < bd) { bd = d; b = q; } } if (wcache.size > 60000) wcache.clear(); wcache.set(k, b); return b;
}
// 潮の高さ: ふだんは標高 0m。低い土地では、岸より 3.4m 下にする（船が橋をくぐれる高さ）（なだらかに変わるよう、粗い格子でならす）
const TG = 96, tW = Math.ceil((WORLD.maxX - WORLD.minX) / TG) + 3, tH = Math.ceil((WORLD.maxZ - WORLD.minZ) / TG) + 3; let tide = new Float32Array(tW * tH);
for (let j = 0; j < tH; j++) for (let i = 0; i < tW; i++) { let lo = 1e9; for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) lo = Math.min(lo, baseHeight(WORLD.minX + (i - 1 + u * 0.4) * TG, WORLD.minZ + (j - 1 + v * 0.4) * TG)); tide[j * tW + i] = Math.min(0, lo - 3.4); }
for (let n = 0; n < 3; n++) { const o = tide.slice(); for (let j = 0; j < tH; j++) for (let i = 0; i < tW; i++) { let s = 0, c = 0; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const a = i + u, b = j + v; if (a < 0 || b < 0 || a >= tW || b >= tH) continue; s += o[b * tW + a]; c++; } tide[j * tW + i] = s / c; } }
export function tideY(x, z) { let fx = (x - WORLD.minX) / TG + 1, fz = (z - WORLD.minZ) / TG + 1; fx = fx < 0 ? 0 : fx > tW - 1.001 ? tW - 1.001 : fx; fz = fz < 0 ? 0 : fz > tH - 1.001 ? tH - 1.001 : fz; const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * tW + i; return (tide[k] * (1 - u) + tide[k + 1] * u) * (1 - v) + (tide[k + tW] * (1 - u) + tide[k + tW + 1] * u) * v; }
/** 水面の高さ */
export function waterY(x, z, b = bodyAt(x, z)) { return b === BIG ? tideY(x, z) : Math.min(b.y, baseHeight(x, z) - 0.3); }
/** 橋の床の、道からのはり出し */
export const DECK = 1.2;
/** 道が通っているところか（水の上なら橋の床） */
export function isDeck(x, z) {
  roadGrid.nearest(x, z, _g); if (_g.o && _g.d < _g.o.half + _g.o.walk) return true;
  streetNear(x, z, _sg, 7); return _sg.i >= 0 && _sg.e < DECK;
}
/** 地面の高さ。岸は切り立っていて、水の上では水面の高さ。橋の床は地面と同じ高さ */
/** 見えている地面（4m の三角形の網）の高さ。足の高さを、絵とぴったり合わせる */
export function meshHeight(x, z) { const i = Math.floor(x / 4), j = Math.floor(z / 4), u = x / 4 - i, v = z / 4 - j, X = i * 4, Z = j * 4, b = baseHeight(X + 4, Z), c = baseHeight(X, Z + 4); if (u + v < 1) { const a = baseHeight(X, Z); return a + (b - a) * u + (c - a) * v; } const d = baseHeight(X + 4, Z + 4); return d + (c - d) * (1 - u) + (b - d) * (1 - v); }
export function groundY(x, z) {
  if (TWIN && inTwin(x, z)) { const y = twinY(x, z), k = twinMix(x, z); if (y !== null) { const h = baseHeight0(x, z) + 0.05; return h + (y - h) * k; } }
  const h = meshHeight(x, z); if (waterEdge(x, z) < 0.4 || isDeck(x, z)) return h; return waterY(x, z);
}
/** 歩けない水面か（橋の上は歩ける） */
export function isWater(x, z) { return waterEdge(x, z) >= 0.4 && !isDeck(x, z); }

// ───── 地区 ─────
const DG = 48, dW = Math.ceil((WORLD.maxX - WORLD.minX) / DG) + 1, dH = Math.ceil((WORLD.maxZ - WORLD.minZ) / DG) + 1;
const dgrid = new Uint8Array(dW * dH);
for (let j = 0; j < dH; j++) for (let i = 0; i < dW; i++) {
  const x = WORLD.minX + i * DG, z = WORLD.minZ + j * DG; let best = 1e18, bi = 0;
  for (const d of DISTRICTS) { const dx = x - d.x, dz = z - d.z, q = (dx * dx + dz * dz) / (d.w * d.w); if (q < best) { best = q; bi = d.idx; } }
  dgrid[j * dW + i] = bi;
}
export function districtAt(x, z) {
  let i = Math.round((x - WORLD.minX) / DG), j = Math.round((z - WORLD.minZ) / DG);
  i = i < 0 ? 0 : i >= dW ? dW - 1 : i; j = j < 0 ? 0 : j >= dH ? dH - 1 : j;
  return DISTRICTS[dgrid[j * dW + i]];
}
// 地区の格子の向きは、中心に一番近い幹線道路の向きに合わせる（街区は大通りに沿って割られる）
for (const d of DISTRICTS) {
  let best = 1e9, ang = 0;
  for (const r of ROADS) {
    const p = r.path.p;
    for (let i = 0; i < p.length - 1; i += 2) {
      const dd = Math.hypot(p[i][0] - d.x, p[i][1] - d.z);
      if (dd < best) { best = dd; ang = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]); }
    }
  }
  d.angle = ang; d.cos = Math.cos(ang); d.sin = Math.sin(ang);
}

// ───── 交差点（信号） ─────
export const CROSSINGS = []; // {x,z,a:{road,s},b:{road,s},phase}
(function () {
  const C = 64, m = new Map();
  ROADS.forEach((r, ri) => { const p = r.path.p; for (let a = 0; a < p.length - 1; a++) { const x0 = Math.floor(Math.min(p[a][0], p[a + 1][0]) / C), x1 = Math.floor(Math.max(p[a][0], p[a + 1][0]) / C), z0 = Math.floor(Math.min(p[a][1], p[a + 1][1]) / C), z1 = Math.floor(Math.max(p[a][1], p[a + 1][1]) / C); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 100003 + j; let l = m.get(k); if (!l) m.set(k, l = []); l.push(ri, a); } } });
  const found = [];
  for (const l of m.values()) for (let u = 0; u < l.length; u += 2) for (let w = u + 2; w < l.length; w += 2) {
    let i = l[u], a = l[u + 1], j = l[w], b = l[w + 1]; if (i === j) continue; if (i > j) { [i, j] = [j, i]; [a, b] = [b, a]; }
    const A = ROADS[i].path, B = ROADS[j].path, a0 = A.p[a], a1 = A.p[a + 1], b0 = B.p[b], b1 = B.p[b + 1], rx = a1[0] - a0[0], rz = a1[1] - a0[1], sx = b1[0] - b0[0], sz = b1[1] - b0[1], den = rx * sz - rz * sx, ln = Math.hypot(rx, rz) * Math.hypot(sx, sz) || 1; if (Math.abs(den) < 0.3 * ln) continue; // ほとんど平行な重なりは交差点にしない
    const t = ((b0[0] - a0[0]) * sz - (b0[1] - a0[1]) * sx) / den, q = ((b0[0] - a0[0]) * rz - (b0[1] - a0[1]) * rx) / den; if (t < 0 || t >= 1 || q < 0 || q >= 1) continue;
    found.push({ i, j, x: a0[0] + rx * t, z: a0[1] + rz * t, sa: A.cum[a] + Math.hypot(rx, rz) * t, sb: B.cum[b] + Math.hypot(sx, sz) * q });
  }
  found.sort((p, q) => p.i - q.i || p.j - q.j || p.sa - q.sa);
  for (const f of found) {
    if (CROSSINGS.some(c => Math.hypot(c.x - f.x, c.z - f.z) < 40)) continue;
    const c = { x: f.x, z: f.z, a: { road: ROADS[f.i], s: f.sa }, b: { road: ROADS[f.j], s: f.sb }, phase: hash2(f.x, f.z, 3) * 40 }; CROSSINGS.push(c);
    (ROADS[f.i].cross ||= []).push({ s: f.sa, c, isA: true }); (ROADS[f.j].cross ||= []).push({ s: f.sb, c, isA: false });
  }
  for (const r of ROADS) if (r.cross) r.cross.sort((p, q) => p.s - q.s);
})();
/** 信号: その道が青かどうか */
export function isGreen(cross, isA, time) { if (cross.hub) { const p = (((time + cross.hub.x) % 74) + 74) % 74; return isA ? p < 17 : p > 20 && p < 33; } const ph = (time + cross.phase) % 44; if (cross.solo) return isA ? ph < 26 : ph > 30 && ph < 41; return isA ? ph < 19 : (ph > 22 && ph < 41); }

// ───── 当たり判定の箱（全体で共有） ─────
// {x,z,hw,hd,c,s,y0,y1,kind,mat}  c,s = cos/sin(回転)。円は hd=0, hw=半径, round=true。
const CG = 16; const cmap = new Map();
function cellsOf(c, fn) {
  if (c.poly) { for (let gx = Math.floor(c.bb[0] / CG); gx <= Math.floor(c.bb[2] / CG); gx++) for (let gz = Math.floor(c.bb[1] / CG); gz <= Math.floor(c.bb[3] / CG); gz++) fn(gx * 100003 + gz); return; }
  const r = c.round ? c.hw : Math.hypot(c.hw, c.hd);
  const x0 = Math.floor((c.x - r) / CG), x1 = Math.floor((c.x + r) / CG), z0 = Math.floor((c.z - r) / CG), z1 = Math.floor((c.z + r) / CG);
  for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) fn(gx * 100003 + gz);
}
export function addCollider(c) {
  if (c.poly && !c.bb) { let a = 1e9, b = 1e9, d = -1e9, e = -1e9; for (const q of c.poly) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); d = Math.max(d, q[0]); e = Math.max(e, q[1]); } c.bb = [a, b, d, e]; }
  if (c.c === undefined) { c.c = Math.cos(c.rot || 0); c.s = Math.sin(c.rot || 0); }
  cellsOf(c, k => { let a = cmap.get(k); if (!a) cmap.set(k, a = []); a.push(c); });
  return c;
}
export function removeCollider(c) { cellsOf(c, k => { const a = cmap.get(k); if (a) { const i = a.indexOf(c); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } if (!a.length) cmap.delete(k); } }); }
/** 点検用: 今ある当たりをすべて */
export function allColliders() { const o = new Set(); for (const a of cmap.values()) for (const c of a) o.add(c); return o; }
export function collidersNear(x, z) { return cmap.get(Math.floor(x / CG) * 100003 + Math.floor(z / CG)); }
/** 点が箱の内側か（余白 pad つき）。内側なら押し出しベクトルを out に入れる。 */
export function pushOut(c, x, z, pad, out) {
  if (c.poly) { // 実際の建物の輪郭
    const B = c.bb, p = c.poly, n = p.length; if (x < B[0] - pad || x > B[2] + pad || z < B[1] - pad || z > B[3] + pad) return false;
    let inside = false, bd = 1e9, bx = 0, bz = 0, ex = 0, ez = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = p[j][0], az = p[j][1], vx = p[i][0] - ax, vz = p[i][1] - az; if ((p[i][1] > z) !== (az > z) && x < vx * (z - az) / vz + ax) inside = !inside;
      let t = ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const px = ax + vx * t, pz = az + vz * t, d = (x - px) ** 2 + (z - pz) ** 2; if (d < bd) { bd = d; bx = px; bz = pz; ex = vz; ez = -vx; }
    }
    bd = Math.sqrt(bd); if (!inside && bd >= pad) return false; const k = inside ? bd + pad : pad - bd; let nx = inside ? bx - x : x - bx, nz = inside ? bz - z : z - bz; const l = Math.hypot(nx, nz); if (l < 1e-4) { const q = Math.hypot(ex, ez) || 1; nx = ex / q; nz = ez / q; } else { nx /= l; nz /= l; }
    out.x = nx * k; out.z = nz * k; out.nx = nx; out.nz = nz; return true;
  }
  const dx = x - c.x, dz = z - c.z;
  if (c.round) {
    const d = Math.hypot(dx, dz), R = c.hw + pad; if (d >= R) return false;
    const k = d > 1e-4 ? (R - d) / d : 0; out.x = dx * k; out.z = dz * k; out.nx = d > 1e-4 ? dx / d : 1; out.nz = d > 1e-4 ? dz / d : 0; return true;
  }
  const lx = dx * c.c + dz * c.s, lz = -dx * c.s + dz * c.c;
  const ox = c.hw + pad - Math.abs(lx), oz = c.hd + pad - Math.abs(lz);
  if (ox <= 0 || oz <= 0) return false;
  let px = 0, pz = 0;
  if (ox < oz) px = lx > 0 ? ox : -ox; else pz = lz > 0 ? oz : -oz;
  out.x = px * c.c - pz * c.s; out.z = px * c.s + pz * c.c;
  const l = Math.hypot(out.x, out.z) || 1; out.nx = out.x / l; out.nz = out.z / l;
  return true;
}
const _po = {};
// ───── 地面にうすく敷いた石畳や道（見た目の高さと、足の高さをそろえる） ─────
const paves = new Map();
/** 敷石の矩形。中心 x,z、半分の幅 hw,hd、向き c,s、地面からの高さ lift */
export function addPave(p) { const e = Math.hypot(p.hw, p.hd); for (let i = Math.floor((p.x - e) / 16); i <= Math.floor((p.x + e) / 16); i++) for (let j = Math.floor((p.z - e) / 16); j <= Math.floor((p.z + e) / 16); j++) { const k = i * 100003 + j; let a = paves.get(k); if (!a) paves.set(k, a = []); a.push(p); } return p; }
export function paveLift(x, z) {
  const a = paves.get(Math.floor(x / 16) * 100003 + Math.floor(z / 16)); if (!a) return 0; let m = 0;
  for (const p of a) { const dx = x - p.x, dz = z - p.z; if (p.lift > m && Math.abs(dx * p.c + dz * p.s) <= p.hw && Math.abs(-dx * p.s + dz * p.c) <= p.hd) m = p.lift; } return m;
}
/** その点に立ったときの床の高さ（押し出しなし）。y より up 高い所までを床とみなす */
export function floorAt(x, z, y, up = 0.4) {
  let f = y > 800 ? -1e9 : groundY(x, z) + paveLift(x, z); const gx = Math.floor(x / CG), gz = Math.floor(z / CG);
  for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) { const a = cmap.get((gx + ix) * 100003 + gz + iz); if (a) for (const c of a) if (c.y1 > f && c.y1 <= y + up && !c.prop && !c.fence && pushOut(c, x, z, 0, _po)) f = c.y1; }
  return f;
}
/** 円（半径 r、足元 y、背丈 h）を動かす。段差 0.5m までは上れる。戻り値: 乗っている面の高さ。 */
export function moveCircle(pos, r, h, res) {
  let floor = groundY(pos.x, pos.z) + paveLift(pos.x, pos.z); res.hit = null; res.floorMat = null;
  for (let iter = 0, moved = 0; iter < 2 || (moved && iter < 3); iter++) {
    if (moved) { floor = groundY(pos.x, pos.z) + paveLift(pos.x, pos.z); res.floorMat = null; } const last = iter === 2; moved = 0; // 壁に押しもどされたら、もどった場所で床を測りなおす
    const gx = Math.floor(pos.x / CG), gz = Math.floor(pos.z / CG);
    for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) {
      const a = cmap.get((gx + ix) * 100003 + gz + iz); if (!a) continue;
      for (let i = 0; i < a.length; i++) {
        const c = a[i];
        if (c.y1 <= pos.y + (c.prop || c.fence ? 0.14 : 0.5)) { // 上に乗れる（小物や柵は、とばないと乗れない）
          if (pushOut(c, pos.x, pos.z, 0, _po) && c.y1 > floor) { floor = c.y1; res.floorMat = c.mat || null; }
          continue;
        }
        if (last || c.y0 >= pos.y + h) continue; // 頭より上（鳥居の貫や高架）
        if (pushOut(c, pos.x, pos.z, r + (c.grow || 0), _po)) { pos.x += _po.x; pos.z += _po.z; moved = 1; res.hit = c; res.nx = _po.nx; res.nz = _po.nz; }
      }
    }
  }
  return floor;
}
const _cf = {};
/** カメラの最後の守り。床の下と、壁や台の中へは、どんな場面でも入れない。
 *  c: カメラの位置 / a: 見ている相手（かならず空いている所）/ feet: 相手の足元の高さ / R: まわりに空けるすき間 */
export function guardCamera(c, ax, ay, az, feet, R = 0.16) {
  const boat = view.boat, base = (x, z) => boat ? viewY(x, z) : feet > 800 ? -1e9 : groundY(x, z) + paveLift(x, z);
  const f = Math.max(boat ? viewY(c.x, c.z) : floorAt(c.x, c.z, feet, 0.5), base(c.x, c.z), feet > 800 ? feet - 0.6 : -1e9); if (c.y < f + 0.17) c.y = f + 0.17;
  const dx = c.x - ax, dy = c.y - ay, dz = c.z - az, len = Math.hypot(dx, dy, dz); if (len < 0.05) return 1;
  const bad = (x, y, z, own) => { if (!own && y < base(x, z) + 0.1) return true; const a = collidersNear(x, z), g = own || skip; if (a) for (const k of a) { if (k.thin || k.prop || k.fence || view.drv && k.veh && k.y1 - k.y0 < 2.6 || y > k.y1 + 0.1 || y < k.y0 - 0.1 || g && !own && g.includes(k)) continue; if (pushOut(k, x, z, R, _cf)) { if (own) own.push(k); else return true; } } return false; };
  let skip = []; { const own = []; bad(ax, ay, az, own); skip = own; }
  const n = Math.max(2, Math.ceil(len / 0.12)); let t = 1; for (let i = 1; i <= n; i++) { const q = i / n; if (bad(ax + dx * q, ay + dy * q, az + dz * q)) { t = (i - 1) / n; break; } }
  if (t < 1) { c.x = ax + dx * t; c.y = ay + dy * t; c.z = az + dz * t; } return t;
}
/** 線分 a→b が背の高い箱に当たるか（カメラ用）。当たる割合 0..1 を返す。 */
/** 船に乗っているあいだは、橋の床を地面とみなさない */
/** 木を植えない場所 [x,z,半径]（名所の道など） */
export const CLEAR = [];
/** 道ばたの店（ガソリンスタンド・車の店）の敷地。並木・街灯・柵などを置かない */
const SITE_TWIN = { twin: true };
export const SITES = [], siteAt = (x, z, m = 0) => { if (TWIN && inTwin(x, z, -1)) return SITE_TWIN; for (const s of SITES) if (Math.abs(s.x - x) + Math.abs(s.z - z) < 70 && s.has(x, z, m)) return s; return null; };
/** 名所に作り付けのベンチ {x, y, z, yaw}。y = すわる面の高さ */
export const SEATS = [];
export const view = { boat: false };
const viewY = (x, z) => view.boat && waterEdge(x, z) > 0.4 ? waterY(x, z) : groundY(x, z);
export function rayBlock(ax, ay, az, bx, by, bz) {
  const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6));
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t;
    if (y < viewY(x, z) + 0.1) return (i - 1) / n;
    const a = collidersNear(x, z); if (!a) continue;
    for (let k = 0; k < a.length; k++) { const c = a[k]; if (c.thin || view.drv && c.veh && c.y1 - c.y0 < 2.6 || y > c.y1 || y < c.y0) continue; if (pushOut(c, x, z, 0.2, _po)) return (i - 1) / n; }
  }
  return 1;
}
