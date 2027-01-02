// 実際の東京のデータ。道・水・公園は OpenStreetMap / Overture Maps、建物と地形は国土交通省 PLATEAU から作ったもの。
import { CUT } from './railcut.js';
import { TWIN_IDS } from './twindata.js';
const C = globalThis.KUMA_CITY;
function open(buf) { const dv = new DataView(buf), n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))); return { head, get(name, T) { const s = head.sec[name]; return s ? new T(buf, 8 + n + s[0], s[1] / T.BYTES_PER_ELEMENT) : new T(0); } }; }
const g = open(C.geo), H = g.head;
export const GEO = H;
export const sdf = g.get('sdf', Uint8Array), kindGrid = g.get('kind', Uint8Array);
export const dem = (() => { const d = g.get('dem', Int16Array), o = new Float32Array(d.length); for (let j = 0, k = 0; j < H.dh; j++) { let v = 0; for (let i = 0; i < H.dw; i++, k++) { v += d[k]; o[k] = v / 20; } } return o; })();

/** 折れ線の束。k=種類 w=幅 f=旗 o=始まりの番号、点は pt[2i],pt[2i+1] */
function lines(hn, cn, g_ = g) {
  const h = g_.get(hn, Uint8Array), c = g_.get(cn, Int16Array), n = h.length / 4, L = { n, k: new Uint8Array(n), w: new Float32Array(n), f: new Uint8Array(n), o: new Uint32Array(n + 1), pt: new Float32Array(c.length) };
  let q = 0; for (let i = 0; i < n; i++) { L.k[i] = h[i * 4]; L.w[i] = h[i * 4 + 1] / 5; L.f[i] = h[i * 4 + 2]; L.o[i] = q; let x = 0, z = 0; for (let j = h[i * 4 + 3]; j > 0; j--, q++) { x += c[q * 2]; z += c[q * 2 + 1]; L.pt[q * 2] = x / 4; L.pt[q * 2 + 1] = z / 4 + H.ZC; } } L.o[n] = q;
  return L;
}
/** 地下を走る区間を、線路の束から取りのぞく */
function surface(L) {
  const cut = new Map(CUT.map(c => [c[0], c.slice(1)])), k = [], w = [], f = [], o = [0], pt = []; const put = (i, p) => { if (p.length < 2) return; k.push(L.k[i]); w.push(L.w[i]); f.push(L.f[i]); for (const q of p) pt.push(q[0], q[1]); o.push(pt.length / 2); };
  for (let i = 0; i < L.n; i++) { const P = []; for (let q = L.o[i]; q < L.o[i + 1]; q++) P.push([L.pt[q * 2], L.pt[q * 2 + 1]]); const c = cut.get(i); if (!c) { put(i, P); continue; }
    for (let j = 0; j < c.length; j += 2) { const p = []; let s = 0; for (let q = 0; q < P.length - 1; q++) { const a = P[q], b = P[q + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, u = Math.max(0, (c[j] - s) / l), v = Math.min(1, (c[j + 1] - s) / l); if (u < v) { const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (!p.length) p.push(at(u)); p.push(at(v)); } s += l; } put(i, p); } }
  return { n: k.length, k: Uint8Array.from(k), w: Float32Array.from(w), f: Uint8Array.from(f), o: Uint32Array.from(o), pt: Float32Array.from(pt) };
}
export const streets = lines('stH', 'stC'), express = lines('exH', 'exC'), rails = surface(lines('rlH', 'rlC')), areas = lines('suH', 'suC');
export const waters = (() => { const h = g.get('waH', Uint32Array), c = g.get('waC', Int16Array), out = []; let q = 0; for (let i = 0; i < h.length; i += 2) { const p = []; let x = 0, z = 0; for (let j = 0; j < h[i + 1]; j++, q++) { x += c[q * 2]; z += c[q * 2 + 1]; p.push([x / 4, z / 4 + H.ZC]); } if (h[i] === 0) out.push({ p, holes: [] }); else out[out.length - 1].holes.push(p); }
  for (const w of out) { let a = 1e9, b = 1e9, c2 = -1e9, d = -1e9; for (const q2 of w.p) { a = Math.min(a, q2[0]); b = Math.min(b, q2[1]); c2 = Math.max(c2, q2[0]); d = Math.max(d, q2[1]); } w.bb = [a, b, c2, d]; } return out; })();
/** 点の束を cell(m) ごとの表にしておく */
export function points(name) { const a = g.get('p_' + name, Int16Array), out = new Array(a.length / 2); for (let i = 0; i < out.length; i++) out[i] = [a[i * 2] / 4, a[i * 2 + 1] / 4 + H.ZC]; return out; }

/** 線分の番号を、升目ごとに引ける表（型つき配列だけで作る） */
export class CellIndex {
  constructor(L, cell, pad) {
    this.L = L; this.cell = cell; this.x0 = H.X0 - 200; this.z0 = H.Z0 - 200; this.nx = Math.ceil((H.X1 - H.X0 + 400) / cell); this.nz = Math.ceil((H.Z1 - H.Z0 + 400) / cell);
    const cnt = new Uint32Array(this.nx * this.nz + 1), P = L.pt, run = fn => { for (let i = 0; i < L.n; i++) { const r = pad + L.w[i] / 2; for (let q = L.o[i]; q < L.o[i + 1] - 1; q++) { const ax = P[q * 2], az = P[q * 2 + 1], bx = P[q * 2 + 2], bz = P[q * 2 + 3], i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - this.x0) / cell)), i1 = Math.min(this.nx - 1, Math.floor((Math.max(ax, bx) + r - this.x0) / cell)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - r - this.z0) / cell)), j1 = Math.min(this.nz - 1, Math.floor((Math.max(az, bz) + r - this.z0) / cell)); for (let u = i0; u <= i1; u++) for (let v = j0; v <= j1; v++) fn(v * this.nx + u, i, q); } } };
    run(k => cnt[k + 1]++); for (let k = 0; k < this.nx * this.nz; k++) cnt[k + 1] += cnt[k]; const at = cnt.slice(), seg = new Uint32Array(cnt[this.nx * this.nz]), ln = new Uint32Array(seg.length); run((k, i, q) => { seg[at[k]] = q; ln[at[k]++] = i; }); this.start = cnt; this.seg = seg; this.ln = ln;
  }
  range(x, z) { const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i; }
}
const sIdx = new CellIndex(streets, 32, 13);
/** 一番近い細い道。out: i(番号,-1=なし) d(中心までの距離) e(道のはしまで。負なら道の上) dx,dz(向き) px,pz(道の上の点)。kmax=種類の上限 */
export function streetNear(x, z, out, kmax = 5, but = -1) {
  out.i = -1; out.e = 1e9; const c = sIdx.range(x, z); if (c < 0) return out; const P = streets.pt;
  for (let a = sIdx.start[c]; a < sIdx.start[c + 1]; a++) {
    const i = sIdx.ln[a]; if (streets.k[i] > kmax || i === but) continue; const q = sIdx.seg[a] * 2, ax = P[q], az = P[q + 1], vx = P[q + 2] - ax, vz = P[q + 3] - az, L2 = vx * vx + vz * vz || 1; let t = ((x - ax) * vx + (z - az) * vz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = ax + vx * t, pz = az + vz * t, d = Math.hypot(x - px, z - pz), e = d - streets.w[i] / 2;
    if (e < out.e) { const L = Math.sqrt(L2); out.i = i; out.e = e; out.d = d; out.dx = vx / L; out.dz = vz / L; out.px = px; out.pz = pz; }
  }
  return out;
}
/** 細い道 i の長さ */
export function streetLen(i) { let L = 0; const P = streets.pt; for (let q = streets.o[i]; q < streets.o[i + 1] - 1; q++) L += Math.hypot(P[q * 2 + 2] - P[q * 2], P[q * 2 + 3] - P[q * 2 + 1]); return L; }
/** 細い道 i を始まりから s(m) 進んだ点と向き */
export function streetAt(i, s, out) { const P = streets.pt; for (let q = streets.o[i]; q < streets.o[i + 1] - 1; q++) { const ax = P[q * 2], az = P[q * 2 + 1], vx = P[q * 2 + 2] - ax, vz = P[q * 2 + 3] - az, L = Math.hypot(vx, vz) || 1e-3; if (s <= L || q === streets.o[i + 1] - 2) { const t = Math.max(0, Math.min(L, s)); out.x = ax + vx / L * t; out.z = az + vz / L * t; out.dx = vx / L; out.dz = vz / L; return out; } s -= L; } return out; }
/** (x,z) を通る、except 以外の細い道の一覧 [番号, 始まりからの距離, ...] */
export function streetsAt(x, z, except, r = 1.6, kmax = 6) {
  const c = sIdx.range(x, z), P = streets.pt, o = []; if (c < 0) return o;
  for (let a = sIdx.start[c]; a < sIdx.start[c + 1]; a++) { const i = sIdx.ln[a]; if (i === except || streets.k[i] > kmax || o.includes(i)) continue; const q = sIdx.seg[a], ax = P[q * 2], az = P[q * 2 + 1], vx = P[q * 2 + 2] - ax, vz = P[q * 2 + 3] - az, L = Math.hypot(vx, vz) || 1e-3, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (L * L))); if (Math.hypot(x - ax - vx * t, z - az - vz * t) > r) continue; let s = L * t; for (let u = streets.o[i]; u < q; u++) s += Math.hypot(P[u * 2 + 2] - P[u * 2], P[u * 2 + 3] - P[u * 2 + 1]); o.push(i, s); }
  return o;
}
/** 四角い範囲にかかる線の番号の集まり */
export function linesIn(idx, x0, z0, x1, z1) { const s = new Set(); for (let x = x0; x < x1 + idx.cell; x += idx.cell) for (let z = z0; z < z1 + idx.cell; z += idx.cell) { const c = idx.range(Math.min(x, x1), Math.min(z, z1)); if (c < 0) continue; for (let a = idx.start[c]; a < idx.start[c + 1]; a++) s.add(idx.ln[a]); } return s; }
export const streetIdx = sIdx;

// ───── 本物の配置: 店・地下鉄の出入口・柵 ─────
const tn = open(C.town), TX = tn.get('shX', Int16Array), TZ = tn.get('shZ', Int16Array), TC = tn.get('shC', Uint8Array), TW = tn.get('shW', Uint8Array), TG = 32, tnx = Math.ceil((H.X1 - H.X0) / TG) + 2, tStart = new Uint32Array(tnx * (Math.ceil((H.Z1 - H.Z0) / TG) + 2) + 1), tOrd = new Uint32Array(TX.length);
const tCell = (x, z) => Math.floor((z - H.Z0) / TG + 1) * tnx + Math.floor((x - H.X0) / TG + 1);
{ for (let i = 0; i < TX.length; i++) tStart[tCell(TX[i] / 4, TZ[i] / 4 + H.ZC) + 1]++; for (let i = 1; i < tStart.length; i++) tStart[i] += tStart[i - 1]; const at = tStart.slice(); for (let i = 0; i < TX.length; i++) tOrd[at[tCell(TX[i] / 4, TZ[i] / 4 + H.ZC)]++] = i; }
/** 四角の中にある実在の店 [x, z, 業種かもじりの名前, 確かさ] */
export function shopsIn(x0, z0, x1, z1) { const o = []; for (let j = Math.floor((z0 - H.Z0) / TG + 1); j <= Math.floor((z1 - H.Z0) / TG + 1); j++) for (let i = Math.floor((x0 - H.X0) / TG + 1); i <= Math.floor((x1 - H.X0) / TG + 1); i++) { const k = j * tnx + i; if (k < 0 || k + 1 >= tStart.length) continue; for (let a = tStart[k]; a < tStart[k + 1]; a++) { const q = tOrd[a], x = TX[q] / 4, z = TZ[q] / 4 + H.ZC; if (x >= x0 && x <= x1 && z >= z0 && z <= z1) o.push([x, z, tn.head.codes[TC[q]], TW[q]]); } } return o; }
/** 地下鉄などの、本物の出入口 [x, z, 下りていく向き] */
export const exits = (() => { const p = tn.get('enP', Int16Array), a = tn.get('enA', Uint8Array), o = []; for (let i = 0; i < a.length; i++) o.push([p[i * 2] / 4, p[i * 2 + 1] / 4 + H.ZC, a[i] / 256 * Math.PI * 2]); return o; })();
/** 柵など。k: 0=ガードレール 1=柵 2=生け垣 3=塀 4=車止め */
export const bars = lines('bhH', 'bhC', tn), barIdx = new CellIndex(bars, 64, 1), bollards = (() => { const p = tn.get('blP', Int16Array), o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i] / 4, p[i + 1] / 4 + H.ZC]); return o; })();

// ───── 建物 ─────
const b = open(C.bld), BH = b.head, S = { n: b.get('n', Uint8Array), use: b.get('use', Uint8Array), h: b.get('h', Uint16Array), fl: b.get('fl', Uint8Array), roof: b.get('roof', Uint8Array), wall: b.get('wall', Uint16Array), rc: b.get('rc', Uint16Array), ax: b.get('ax', Int16Array), az: b.get('az', Int16Array), cnt: b.get('cnt', Uint16Array), lo: b.get('lo', Uint8Array), hi: b.get('hi', Uint8Array) };
const bStart = new Uint32Array(S.cnt.length + 1), vStart = new Uint32Array(S.n.length + 1); for (let i = 0; i < S.cnt.length; i++) bStart[i + 1] = bStart[i] + S.cnt[i]; for (let i = 0; i < S.n.length; i++) vStart[i + 1] = vStart[i] + S.n[i];
const c565 = v => [(v >> 11) * 255 / 31 | 0, (v >> 5 & 63) * 255 / 63 | 0, (v & 31) * 255 / 31 | 0];
/** 区画 (cx,cz) の建物。poly は東・南の座標で、外向きの面は b→a の順 */
export function buildingsIn(cx, cz) {
  const i = cx - BH.cx0, j = cz - BH.cz0, out = []; if (i < 0 || j < 0 || i >= BH.nx || j >= BH.nz) return out; const k = j * BH.nx + i;
  for (let a = bStart[k]; a < bStart[k + 1]; a++) {
    const n = S.n[a], p = new Array(n); let x = cx * 128 + S.ax[a] / 10, z = cz * 128 + S.az[a] / 10, v = vStart[a] * 2;
    for (let q = 0; q < n; q++, v += 2) { if (q) { x += ((S.lo[v] | S.hi[v] << 8) << 16 >> 16) / 10; z += ((S.lo[v + 1] | S.hi[v + 1] << 8) << 16 >> 16) / 10; } p[q] = [x, z]; }
    const u = S.use[a], w = S.wall[a], r = S.rc[a]; out.push({ id: a, poly: p, use: u & 15, fire: u >> 4 & 3, open: u >> 6 & 1, tower: u >> 7 || +TWIN_IDS.has(a), twin: TWIN_IDS.has(a), h: S.h[a] / 10, fl: S.fl[a], pitch: S.roof[a] / 255, wall: w ? c565(w) : null, roof: r ? c565(r) : null });
  }
  return out;
}
export const USE = ['不明', '住宅', '共同住宅', '店舗等併用住宅', '業務施設', '文教厚生施設', '作業所併用住宅', '商業施設', '運輸倉庫施設', 'その他', '工場', '宿泊施設', '官公庁施設', '供給処理施設'];
