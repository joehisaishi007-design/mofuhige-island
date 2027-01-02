// 見えない物を描かないしくみ（どの画質でも働く）
//  1. 区画わけ: まとめた形の三角形を、約16mの区画ごと・部材の太い順に並べておき、映る区画だけを描く
//  2. 建物のかげ: 手前の建物が空のどの高さまでふさぐかを方角ごとに調べ、うしろに隠れた物を描かない
//  3. 遠くの細い部材: 画面で1画素に満たない太さの部材を省く
//  4. 影: 影の範囲に入る区画だけを、影の細かさに合う部材だけで落とす
import * as THREE from 'three';
import { fading, Card, BAND } from './far.js';
const TH = [0.5, 0.2, 0.1, 0.05, 0.025], NT = TH.length + 1; // 部材の太さの段（m）
const CELL = 16;

/** idx を区画・太さの順に並べかえ、一覧を返す。pr = [三角形のはじまり(idx の位置), 太さ, …] */
export function clusterize(pos, idx, pr, CS = CELL) {
  const n = pr.length / 2, N = idx.length; if (n < 24 || N < 4500) return null;
  const by = new Map(), key = new Array(n);
  for (let p = 0; p < n; p++) {
    const a = pr[p * 2], b = p + 1 < n ? pr[p * 2 + 2] : N; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = a; i < b; i++) { const v = idx[i] * 3, x = pos[v], y = pos[v + 1], z = pos[v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (a === b) { key[p] = null; continue; }
    const k = Math.floor((x0 + x1) / 2 / CS) * 4e6 + Math.floor((z0 + z1) / 2 / CS) * 64 + Math.max(0, Math.min(31, Math.floor((y0 + y1) / 2 / 20) + 2)); let c = by.get(k);
    if (!c) by.set(k, c = { b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], q: Array.from({ length: NT }, () => []) }); const B = c.b;
    if (x0 < B[0]) B[0] = x0; if (y0 < B[1]) B[1] = y0; if (z0 < B[2]) B[2] = z0; if (x1 > B[3]) B[3] = x1; if (y1 > B[4]) B[4] = y1; if (z1 > B[5]) B[5] = z1;
    const t = pr[p * 2 + 1]; let s = 0; while (s < NT - 1 && t < TH[s]) s++; c.q[s].push(a, b);
  }
  const m = by.size; if (m < 2) return null; const box = new Float32Array(m * 6), start = new Uint32Array(m), cnt = new Uint32Array(m * NT), out = new Array(N); let o = 0, i = 0;
  if (pr[0] > 0) return null;
  for (const c of by.values()) { box.set(c.b, i * 6); start[i] = o; for (let s = 0; s < NT; s++) { for (let j = 0; j < c.q[s].length; j += 2) for (let e = c.q[s][j]; e < c.q[s][j + 1]; e++) out[o++] = idx[e]; cnt[i * NT + s] = o - start[i]; } i++; }
  return { idx: out, cl: { box, start, cnt, n: m } };
}
/** 部材の印のない形（地面など）を、三角形ごとに区画へ分ける */
export function clusterTris(geo, cs = CELL, thick = 9) { const P = geo.attributes.position.array, I = geo.index.array, pr = []; for (let i = 0; i < I.length; i += 3) pr.push(i, thick); const r = clusterize(P, I, pr, cs); if (r) { geo.index.array.set(r.idx); geo.index.needsUpdate = true; geo.userData.cl = r.cl; } return geo; }

// ───── 描く範囲を 1 回の命令で渡す ─────
const RS = new Int32Array(4096), RC = new Int32Array(4096); let rn = -1; // -1 = ふつうに描く
/** 影を描いている間だけ true。影だけを落とす物の見え隠れに使う */
export const pass = { shadow: false };
export const stat = { on: true, occ: true, thin: true, card: true, tris: 0, draws: 0, shTris: 0, shDraws: 0, clusters: 0, hidden: 0 };
export function install(renderer) {
  info = renderer.info;
  const gl = renderer.getContext(), de = gl.drawElements.bind(gl), di = gl.drawElementsInstanced.bind(gl), ext = gl.getExtension('WEBGL_multi_draw'), O = new Int32Array(4096);
  const add = (n, d) => { if (pass.shadow) { stat.shTris += n / 3; stat.shDraws += d; } else { stat.tris += n / 3; stat.draws += d; } };
  gl.drawElements = (mode, count, type, off) => {
    if (rn < 0) { add(count, 1); return de(mode, count, type, off); } if (!rn) return; const k = type === gl.UNSIGNED_INT ? 4 : 2; let s = 0; for (let i = 0; i < rn; i++) s += RC[i]; add(s, 1);
    if (rn === 1) return de(mode, RC[0], type, RS[0] * k); if (ext) { for (let i = 0; i < rn; i++) O[i] = RS[i] * k; ext.multiDrawElementsWEBGL(mode, RC, 0, type, O, 0, rn); } else for (let i = 0; i < rn; i++) de(mode, RC[i], type, RS[i] * k);
  };
  gl.drawElementsInstanced = (mode, count, type, off, n) => { add(count * n, 1); return di(mode, count, type, off, n); };
  const sm = renderer.shadowMap, r0 = sm.render.bind(sm); sm.render = (a, b, c) => { pass.shadow = true; try { r0(a, b, c); } finally { pass.shadow = false; } };
}

// ───── 目（カメラか、影の光）ごとの視野 ─────
const _pm = new THREE.Matrix4(), views = new Map();
class View {
  constructor() { this.pl = new Float32Array(24); this.frame = -1; this.sig = new Float64Array(3); this.k = 0; this.x = this.y = this.z = 0; }
  set(cam) { const e = _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, P = this.pl; for (let i = 0; i < 6; i++) { const a = i >> 1, s = i & 1 ? 1 : -1, x = e[3] + s * e[a], y = e[7] + s * e[4 + a], z = e[11] + s * e[8 + a], w = e[15] + s * e[12 + a], l = Math.hypot(x, y, z) || 1; P[i * 4] = x / l; P[i * 4 + 1] = y / l; P[i * 4 + 2] = z / l; P[i * 4 + 3] = w / l; } const m = cam.matrixWorld.elements; this.x = m[12]; this.y = m[13]; this.z = m[14]; }
  box(x0, y0, z0, x1, y1, z1) { const P = this.pl; for (let i = 0; i < 24; i += 4) { const a = P[i], b = P[i + 1], c = P[i + 2]; if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + P[i + 3] < 0) return false; } return true; }
  ball(x, y, z, r) { const P = this.pl; for (let i = 0; i < 24; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -r) return false; return true; }
}
let mainCam = null, height = 900, info = null; const main = new View(); let frameNo = 0;
function viewOf(cam) { if (cam === mainCam) return main; let v = views.get(cam); if (!v) views.set(cam, v = new View()); const f = info.render.frame; if (v.frame !== f) { v.frame = f; v.set(cam); } return v; }

// ───── 建物のかげ ─────
const W = 720, DB = [5, 9, 15, 24, 36, 52, 75, 105, 150, 215], NB = DB.length, HZ = Array.from({ length: NB }, () => new Float32Array(W)), TAU = Math.PI * 2, RAY = new Float32Array(W * 2); for (let i = 0; i < W; i++) { RAY[i * 2] = Math.sin(i / W * TAU); RAY[i * 2 + 1] = Math.cos(i / W * TAU); }
const hit = new Float32Array(W), stamp = new Int32Array(W); let lf = 0, st = 0, occOn = false, list = [], lx = 1e9, lz = 1e9, lk = -1, sun = 0;
/** 近くの建物から、かげを作る物をえらぶ */
function pick(world, x, z) {
  list = []; lf = frameNo; for (const ch of world.chunks.values()) { if (!ch.bld || ch.lod < 0) continue; const dx = Math.max(ch.x0 - x, x - ch.x0 - 128, 0), dz = Math.max(ch.z0 - z, z - ch.z0 - 128, 0); if (dx * dx + dz * dz > 48400) continue;
    for (const B of ch.bld) { if (B.open || B.tower || B.area < 14) continue; const b = B.bb, ex = Math.max(b[0] - x, x - b[2], 0), ez = Math.max(b[1] - z, z - b[3], 0), d = Math.hypot(ex, ez); if (d > 215) continue; const w = Math.max(b[2] - b[0], b[3] - b[1]); if (B.eave * Math.min(w, 30) / (d + 4) ** 2 < 0.012) continue; list.push([d, B]); } }
  list.sort((a, b) => a[0] - b[0]); if (list.length > 420) list.length = 420; for (const q of list) if (q[1].oy === undefined) q[1].oy = world.footOf(q[1]);
}
function horizon(ex, ey, ez) {
  for (const h of HZ) h.fill(-1e9);
  for (const [, B] of list) {
    const P = B.poly, n = P.length, top = B.oy + B.eave - 0.25 - ey, b = B.bb; if (ex > b[0] - 0.4 && ex < b[2] + 0.4 && ez > b[1] - 0.4 && ez < b[3] + 0.4) continue; st++; let lo = 1e9, hi = -1e9;
    for (let i = 0; i < n; i++) { // 方角ごとに、いちばん手前の壁までの距離
      const ax = P[i][0] - ex, az = P[i][1] - ez, q = P[(i + 1) % n], bx = q[0] - ex, bz = q[1] - ez; let a0 = Math.atan2(ax, az), a1 = Math.atan2(bx, bz), da = a1 - a0; if (da > Math.PI) da -= TAU; else if (da < -Math.PI) da += TAU; if (da < 0) { a0 = a1; da = -da; } if (a0 < 0) a0 += TAU;
      const c0 = Math.ceil(a0 / TAU * W - 1e-6), c1 = Math.floor((a0 + da) / TAU * W + 1e-6); if (c1 < c0) { continue; } const vx = bx - ax, vz = bz - az, cr = ax * vz - az * vx;
      for (let c = c0; c <= c1; c++) { const j = c % W, dn = RAY[j * 2] * vz - RAY[j * 2 + 1] * vx; if (Math.abs(dn) < 1e-6) continue; const t = cr / dn; if (t <= 0) continue; if (stamp[j] !== st || t < hit[j]) hit[j] = t; stamp[j] = st; if (c < lo) lo = c; if (c > hi) hi = c; }
    }
    if (hi - lo < 1 || hi - lo > W) { if (hi - lo > W) { lo = 0; hi = W; } else continue; }
    for (let c = lo; c < hi; c++) { const j = c % W, k = (c + 1) % W; if (stamp[j] !== st || stamp[k] !== st) continue; const d = Math.max(hit[j], hit[k]), t = Math.min(top / hit[j], top / hit[k]); let s = 0; while (s < NB && DB[s] < d) s++; if (s < NB && t > HZ[s][j]) HZ[s][j] = t; }
  }
  for (let s = 1; s < NB; s++) { const a = HZ[s - 1], b = HZ[s]; for (let i = 0; i < W; i++) if (a[i] > b[i]) b[i] = a[i]; }
}
/** 箱が、手前の建物にすっかり隠れているか */
function covered(x0, y0, z0, x1, y1, z1) {
  const ex = main.x, ez = main.z, dx = Math.max(x0 - ex, ex - x1, 0), dz = Math.max(z0 - ez, ez - z1, 0), d = Math.hypot(dx, dz); if (d < DB[0] + 0.6) return false; let s = NB - 1; while (s >= 0 && DB[s] > d - 0.6) s--; if (s < 0) return false;
  const up = y1 - main.y, far = Math.hypot(Math.max(Math.abs(x0 - ex), Math.abs(x1 - ex)), Math.max(Math.abs(z0 - ez), Math.abs(z1 - ez))), t = up > 0 ? up / d : up / far, H = HZ[s], m = Math.atan2((x0 + x1) / 2 - ex, (z0 + z1) / 2 - ez); let lo = 0, hi = 0;
  for (let i = 0; i < 4; i++) { let a = Math.atan2((i & 1 ? x1 : x0) - ex, (i & 2 ? z1 : z0) - ez) - m; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; if (a < lo) lo = a; if (a > hi) hi = a; }
  const c0 = Math.floor((m + lo) / TAU * W), c1 = Math.floor((m + hi) / TAU * W); for (let c = c0; c <= c1; c++) if (H[((c % W) + W) % W] < t) return false; return true;
}
/** 1 コマの始めに呼ぶ。world = 建物の一覧を持つ町（室内では null） */
export function begin(renderer, camera, world) {
  mainCam = camera; rend = renderer; shots = 0; info = renderer.info; frameNo++; camera.updateMatrixWorld(); main.set(camera); height = renderer.domElement.height; main.k = 2 * Math.tan(camera.fov * Math.PI / 360) / camera.zoom / Math.max(500, Math.min(height, 1300)) * 0.8;
  stat.tris = stat.draws = stat.shTris = stat.shDraws = stat.clusters = stat.hidden = 0; occOn = !!world && stat.occ && stat.on;
  if (occOn) { const e = main; if (Math.hypot(e.x - lx, e.z - lz) > 6 || world.lodGen !== lk && frameNo - lf > 20) { lx = e.x; lz = e.z; lk = world.lodGen; pick(world, e.x, e.z); } horizon(e.x, e.y, e.z); }
}
export const seen = { // 1 つずつの物に使う
  /** 画面に映るか（半径 r の玉） */
  ball: (x, y, z, r) => !stat.on || main.ball(x, y, z, r) && !(occOn && covered(x - r, y - r, z - r, x + r, y + r, z + r)),
  dist: (x, y, z) => Math.hypot(x - main.x, y - main.y, z - main.z), get k() { return main.k; },
};
function runs(cl, v, isMain, thin) {
  rn = 0; const { box, start, cnt, n } = cl; let e = -1;
  for (let i = 0; i < n; i++) {
    const o = i * 6, x0 = box[o], y0 = box[o + 1], z0 = box[o + 2], x1 = box[o + 3], y1 = box[o + 4], z1 = box[o + 5]; if (!v.box(x0, y0, z0, x1, y1, z1)) continue; stat.clusters++; if (isMain && occOn && covered(x0, y0, z0, x1, y1, z1)) { stat.hidden++; continue; }
    let s = NT - 1; if (stat.thin) { let t = thin > 0 ? thin : Math.hypot(Math.max(x0 - v.x, v.x - x1, 0), Math.max(y0 - v.y, v.y - y1, 0), Math.max(z0 - v.z, v.z - z1, 0)) * (thin < 0 ? -thin : main.k); if (!thin && stat.card) t *= t > main.k * 24 ? Math.min(1.7, 1 + (t / main.k - 24) / 80) : 1; while (s > 0 && TH[s - 1] < t) s--; }
    const c = cnt[i * NT + s], a = start[i]; if (!c) continue; if (a === e) { RC[rn - 1] += c; e += c; } else { if (rn >= 4095) { rn = -1; return; } RS[rn] = a; RC[rn++] = c; e = a + c; }
  }
}
const one = { box: null, start: new Uint32Array(1), cnt: new Uint32Array(NT), n: 1 };
function before(r, scene, cam, geo) {
  if (!stat.on) return; const v = viewOf(cam), c = geo.userData.cl; if (c) return runs(c, v, cam === mainCam, cam === mainCam ? 0 : -0.008); if (cam !== mainCam || !occOn) return; const b = geo.boundingBox; if (b && covered(b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z)) { stat.hidden++; rn = 0; }
}
function beforeSh(r, o, cam, sc, geo) { if (!stat.on) return; const c = geo.userData.cl; if (c) runs(c, viewOf(sc), false, sc.right > 60 ? 0.11 : 0.03); }
const after = () => { rn = -1; };
/** 町の形（世界の座標でまとめたもの）に、上のしくみをつける */
export function watch(m) { if (m.isGroup) return watchGroup(m); if (!m.isMesh || m.isInstancedMesh || m.userData.cull || m.userData.noCull) return; if (!m.geometry.index) return; m.updateMatrix(); if (m.matrix.elements.some((v, i) => Math.abs(v - (i % 5 ? 0 : 1)) > 1e-6)) return; if (!m.geometry.boundingBox && m.geometry.attributes.position.array.length) m.geometry.computeBoundingBox(); m.userData.cull = 1; m.onBeforeRender = before; m.onBeforeShadow = beforeSh; m.onAfterRender = m.onAfterShadow = after; }
export function watchGroup(g) { for (const c of g.children) watch(c); g.addEventListener('childadded', e => watch(e.child)); }

// ───── くり返し置く物（木・室外機・小物） ─────
/** 影だけを落とす材質。画面には出ない */
const shMats = new Map(); export function shadowOnly(mat) { let m = shMats.get(mat); if (!m) { m = mat.clone(); Object.defineProperty(m, 'visible', { get: () => pass.shadow && mat.visible, set() { } }); shMats.set(mat, m); } return m; }
let rend = null, shots = 0; // shots: 1 コマに撮る絵は 1 種類まで
/**
 * 1 つずつ、視野・かげ・遠さを見て、近い形・遠い形・絵・影の形に分けて並べる。境目では二つを溶けこませる。
 * o: { hi, lo, sh: [[形, 材質], …], cap, near: 近い形の距離, far: 絵にする距離（0 = しない）, res, leaf: 絵の細かさと、木かどうか,
 *      r: 半径, cy: 中心の高さ, px: これより小さく映る物は省く（画素） }
 */
export class Pool {
  constructor(group, o) {
    this.o = o; this.group = group; this.items = []; this.sets = {}; const cap = o.cap || 64; this.bHi = { value: new THREE.Vector4(-2, -1, 1e8, 2e8) }; this.bLo = { value: new THREE.Vector4(-2, -1, 1e8, 2e8) }; this.bIm = { value: new THREE.Vector4(1, 2, 0, 0) };
    this.add('hi', o.hi, cap); if (o.lo) this.add('lo', o.lo, cap); if (o.sh) this.add('sh', o.sh, cap); if (o.far) this.card = new Card(o.lo || o.hi, { res: o.res, leaf: o.leaf, band: this.bIm });
    if (this.sets.sh) { const S = this.sets.sh; for (const q of S.ms) { q.onBeforeShadow = (r, ob, c, sc) => { ob.count = sc.right > 60 ? S.n : S.near; }; } }
  }
  add(k, parts, cap) { const o = this.o, S = this.sets[k] = { cap: 0, n: 0, near: 0, ms: parts.map(([g, m]) => { const q = new THREE.InstancedMesh(g, k === 'sh' ? shadowOnly(m) : m, 0); q.frustumCulled = false; q.castShadow = k === 'sh'; q.receiveShadow = k !== 'sh'; if (o.name) q.name = o.name + '-' + k; this.group.add(q); return q; }) }; this.grow(S, cap); return S; }
  grow(S, n) { S.cap = n; S.M = new Float32Array(n * 16); S.C = new Float32Array(n * 3); const a = new THREE.InstancedBufferAttribute(S.M, 16), c = new THREE.InstancedBufferAttribute(S.C, 3); a.setUsage(THREE.DynamicDrawUsage); c.setUsage(THREE.DynamicDrawUsage); for (const m of S.ms) { m.dispose(); m.instanceMatrix = a; m.instanceColor = c; } }
  put(k, it) { let S = this.sets[k]; if (!S) { const h = k === 'hx'; S = this.add(k, (h ? this.o.hi : this.o.lo).map(([g, m]) => [g, fading(m, h ? this.bHi : this.bLo)]), 8); } if (S.n >= S.cap) { const M = S.M, C = S.C; this.grow(S, S.cap * 2); S.M.set(M); S.C.set(C); } S.M.set(it.m, S.n * 16); S.C.set(it.c, S.n * 3); S.n++; }
  update(sunFar) {
    const o = this.o, lod = stat.on, has = !!o.lo, zoom = Math.min(3, Math.max(1, 0.577 / Math.tan((mainCam ? mainCam.fov : 60) * Math.PI / 360))), near = has ? (o.near || 0) * zoom : 1e8, L = this.items, late = this.late || (this.late = []); let far = o.far && lod && stat.card ? Math.max(o.far * zoom, has ? near * 1.35 : 0, Math.min(o.far * zoom * 1.7, 0.6 * 2 * o.r / (o.res || 64) / main.k)) : 1e8; const n0 = near * (1 - BAND), n1 = near * (1 + BAND), f0 = far * (1 - BAND), f1 = far * (1 + BAND); late.length = 0;
    this.bHi.value.set(-2, -1, has ? n0 : f0, has ? n1 : f1); this.bLo.value.set(n0, n1, f0, f1); this.bIm.value.set(f0, f1, 0, 0); for (const k in this.sets) this.sets[k].n = 0;
    for (const it of L) {
      const r = o.r * it.s, y = it.y + (o.cy || 0) * it.s, d = seen.dist(it.x, y, it.z); if (o.sh && d < 24 + r) this.put('sh', it); else if (o.sh && sunFar && d < 170 && r > 0.35) late.push(it);
      if (lod && r < d * main.k * (o.px || 1.5)) continue; if (!seen.ball(it.x, y, it.z, r)) continue;
      const e = seen.dist(it.x, it.y, it.z); let card = e > f0 && Math.abs(main.y - y) < e * 0.5 && it.m[5] > 0.93 * it.s; // 倒れた物と、真上や真下から見る物は、絵にしない
      if (card && !this.sets.im) { if (!rend || shots) card = false; else { shots++; this.add('im', this.card.make(rend), 32); } }
      if (e < n0 && !(card && !has)) { this.put('hi', it); continue; }
      if (has && e < n1) { this.put('hx', it); this.put('lx', it); continue; }
      if (!card) this.put(has ? 'lo' : 'hi', it); else { if (e < f1) this.put(has ? 'lx' : 'hx', it); this.put('im', it); }
    }
    if (o.sh) { this.sets.sh.near = this.sets.sh.n; for (const it of late) this.put('sh', it); }
    for (const k in this.sets) { const S = this.sets[k]; for (const m of S.ms) { m.count = S.n; m.visible = S.n > 0; } if (S.n) { S.ms[0].instanceMatrix.needsUpdate = true; S.ms[0].instanceColor.needsUpdate = true; const a = S.ms[0].instanceMatrix, c = S.ms[0].instanceColor; a.clearUpdateRanges(); a.addUpdateRange(0, S.n * 16); c.clearUpdateRanges(); c.addUpdateRange(0, S.n * 3); } }
  }
  remove(it) { const i = this.items.indexOf(it); if (i >= 0) { this.items[i] = this.items[this.items.length - 1]; this.items.pop(); } }
}
