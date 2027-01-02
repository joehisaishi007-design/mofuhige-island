// 描画まわりの共通の道具。
import * as THREE from 'three';
import { clusterize } from './cull.js';

/** 遠くまで見せたい物（名所・高架）は、霧のかかり方を弱くする */
export function farFog(mat, k = 0.42) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_FOG\n vFogDepth *= ' + k.toFixed(2) + ';\n#endif');
  };
  mat.customProgramCacheKey = () => 'farfog' + k;
  return mat;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
const unitBox = new THREE.BoxGeometry(1, 1, 1), BP = unitBox.attributes.position.array, BN = unitBox.attributes.normal.array;
const colC = new Map(), rgb = c => { if (typeof c !== 'number') { _c.set(c); return [_c.r, _c.g, _c.b]; } let q = colC.get(c); if (!q) { _c.set(c); if (colC.size > 20000) colC.clear(); colC.set(c, q = [_c.r, _c.g, _c.b]); } return q; };
const cylCache = new Map(), sphCache = new Map(), coneCache = new Map();

/**
 * たくさんの形を、頂点色つきの 1 つのジオメトリにまとめる。
 * 色は 0xRRGGBB。uv を使う面は quad() で個別に足す。
 */
/** 向きと色は半分の大きさ（16 ビット）で持つ。見た目は変わらず、メモリが 1 頂点あたり 8 バイト減る。GPU へ送ったあとは手もとの写しも捨てる */
export const drop = function () { this.array = this.array.subarray(0, 0).slice(); };
function half(a, sign) {
  const n = a.length / 3; if (!sign) for (let i = 0; i < a.length; i++) if (a[i] > 1) return new THREE.Float32BufferAttribute(a, 3); // 光る色はそのまま
  const T = sign ? Int16Array : Uint16Array, k = sign ? 32767 : 65535, o = new T(n * 4); for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) { const v = a[i * 3 + e] * k; o[i * 4 + e] = v < 0 ? v - 0.5 : v + 0.5; }
  const b = new THREE.InterleavedBuffer(o, 4); b.onUpload(drop); return new THREE.InterleavedBufferAttribute(b, 3, 0, true);
}
export class GeoBuilder {
  constructor(withUV = false) { this.pos = []; this.nor = []; this.col = []; this.uv = withUV ? [] : null; this.idx = []; this.n = 0; this.pr = []; }
  /** ここから先の三角形は、太さ t(m) の部材（cull.js が、遠くで省くときに使う） */
  mark(t) { this.pr.push(this.idx.length, t); }
  /** 任意のジオメトリを行列つきで足す */
  add(geo, matrix, color, uvFn) {
    const p = geo.attributes.position, nr = geo.attributes.normal, uv = geo.attributes.uv, gi = geo.index;
    _nm.getNormalMatrix(matrix); _c.set(color);
    const base = this.n; { const e = matrix.elements, b = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox), l = i => Math.hypot(e[i], e[i + 1], e[i + 2]), a = [(b.max.x - b.min.x) * l(0), (b.max.y - b.min.y) * l(4), (b.max.z - b.min.z) * l(8)].sort((p, q) => p - q); this.mark(a[1]); }
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(matrix); this.pos.push(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(nr, i).applyMatrix3(_nm).normalize(); this.nor.push(_n.x, _n.y, _n.z);
      this.col.push(_c.r, _c.g, _c.b);
      if (this.uv) { if (uvFn) uvFn(this.uv, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); else this.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); }
    }
    if (gi) for (let i = 0; i < gi.count; i++) this.idx.push(base + gi.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    this.n += p.count; return this;
  }
  mat(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); return _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)); }
  /** 箱。中心 (x,y,z)、大きさ (w,h,d)、Y 回転 ry */
  box(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) { // いちばん多く使うので、行列を通さずに直接書く
    let a = 1, b = 0, c = 0, e = 0, f = 1, g = 0, i = 0, j = 0, k = 1; // 回転（列が横・縦・奥）
    if (rx || rz) { _e.set(rx, ry, rz, 'YXZ'); const m = _m.makeRotationFromEuler(_e).elements; a = m[0]; b = m[1]; c = m[2]; e = m[4]; f = m[5]; g = m[6]; i = m[8]; j = m[9]; k = m[10]; } else if (ry) { a = k = Math.cos(ry); i = Math.sin(ry); c = -i; }
    return this.brick(w, h, d, x, y, z, color, a, b, c, e, f, g, i, j, k);
  }
  /** 向きを 3 本の軸で渡す箱（X・Y・Z は長さ 1 のベクトル） */
  slab(w, h, d, x, y, z, color, X, Y, Z) { return this.brick(w, h, d, x, y, z, color, X.x, X.y, X.z, Y.x, Y.y, Y.z, Z.x, Z.y, Z.z); }
  brick(w, h, d, x, y, z, color, a, b, c, e, f, g, i, j, k) {
    const [r, G, B] = rgb(color), P = this.pos, N = this.nor, C = this.col, U = this.uv, I = this.idx, n = this.n; { const A = Math.abs(w), D = Math.abs(h), E = Math.abs(d); this.pr.push(I.length, Math.max(Math.min(A, D), Math.min(Math.max(A, D), E))); }
    const ax = a * w / 2, ay = b * w / 2, az = c * w / 2, ex = e * h / 2, ey = f * h / 2, ez = g * h / 2, kx = i * d / 2, ky = j * d / 2, kz = k * d / 2;
    for (let q = 0; q < 6; q++) { const m = q * 12, u = BN[m], v = BN[m + 1], t = BN[m + 2], X = a * u + e * v + i * t, Y = b * u + f * v + j * t, Z = c * u + g * v + k * t;
      const p0 = BP[m] * 2, p1 = BP[m + 1] * 2, p2 = BP[m + 2] * 2, q0 = BP[m + 3] * 2, q1 = BP[m + 4] * 2, q2 = BP[m + 5] * 2, r0 = BP[m + 6] * 2, r1 = BP[m + 7] * 2, r2 = BP[m + 8] * 2, s0 = BP[m + 9] * 2, s1 = BP[m + 10] * 2, s2 = BP[m + 11] * 2;
      P.push(x + p0 * ax + p1 * ex + p2 * kx, y + p0 * ay + p1 * ey + p2 * ky, z + p0 * az + p1 * ez + p2 * kz, x + q0 * ax + q1 * ex + q2 * kx, y + q0 * ay + q1 * ey + q2 * ky, z + q0 * az + q1 * ez + q2 * kz, x + r0 * ax + r1 * ex + r2 * kx, y + r0 * ay + r1 * ey + r2 * ky, z + r0 * az + r1 * ez + r2 * kz, x + s0 * ax + s1 * ex + s2 * kx, y + s0 * ay + s1 * ey + s2 * ky, z + s0 * az + s1 * ez + s2 * kz);
      N.push(X, Y, Z, X, Y, Z, X, Y, Z, X, Y, Z); C.push(r, G, B, r, G, B, r, G, B, r, G, B); if (U) U.push(0, 1, 1, 1, 0, 0, 1, 0); const l = n + q * 4; I.push(l, l + 2, l + 1, l + 2, l + 3, l + 1); }
    this.n = n + 24; return this;
  }
  /** 円柱。中心 (x,y,z)。rt=上の半径, rb=下の半径 */
  cyl(rt, rb, h, x, y, z, color, seg = 10, rx = 0, ry = 0, rz = 0) {
    const k = rt + '_' + rb + '_' + seg; let g = cylCache.get(k);
    if (!g) cylCache.set(k, g = new THREE.CylinderGeometry(rt, rb, 1, seg));
    return this.add(g, this.mat(x, y, z, rx, ry, rz, 1, h, 1), color);
  }
  /** 球（つぶしたいときは sx,sy,sz） */
  sphere(r, x, y, z, color, seg = 10, sx = 1, sy = 1, sz = 1) {
    let g = sphCache.get(seg); if (!g) sphCache.set(seg, g = new THREE.SphereGeometry(1, seg, Math.max(4, seg * 0.6 | 0)));
    return this.add(g, this.mat(x, y, z, 0, 0, 0, r * sx, r * sy, r * sz), color);
  }
  /** 多面体のかたまり（木の葉や岩） */
  blob(r, x, y, z, color, detail = 1, sx = 1, sy = 1, sz = 1, ry = 0) {
    const k = 'i' + detail; let g = sphCache.get(k); if (!g) sphCache.set(k, g = new THREE.IcosahedronGeometry(1, detail));
    return this.add(g, this.mat(x, y, z, 0, ry, 0, r * sx, r * sy, r * sz), color);
  }
  cone(r, h, x, y, z, color, seg = 8, rx = 0, ry = 0, rz = 0) {
    let g = coneCache.get(seg); if (!g) coneCache.set(seg, g = new THREE.ConeGeometry(1, 1, seg));
    return this.add(g, this.mat(x, y, z, rx, ry, rz, r, h, r), color);
  }
  /** 四角形 1 枚（a,b,c,d は反時計回りの [x,y,z]）。uv は [u0,v0,u1,v1] */
  quad(a, b, c, d, color, uv) {
    const [cr, cg, cb] = rgb(color);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const q of [a, b, c, d]) { this.pos.push(q[0], q[1], q[2]); this.nor.push(nx, ny, nz); this.col.push(cr, cg, cb); }
    if (this.uv) { const u = uv || [0, 0, 1, 1]; this.uv.push(u[0], u[1], u[2], u[1], u[2], u[3], u[0], u[3]); }
    const n = this.n; this.mark(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz))); this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3); this.n += 4; return this;
  }
  /** 切妻屋根（棟は x 方向）。中心 (x,y,z) が軒の高さ */
  gable(w, h, d, x, y, z, color, ry = 0, wallColor = null) {
    const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hd = d / 2;
    const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
    this.quad(P(-hw, 0, hd), P(hw, 0, hd), P(hw, h, 0), P(-hw, h, 0), color, [0, 0, w / 3, 1]);
    this.quad(P(hw, 0, -hd), P(-hw, 0, -hd), P(-hw, h, 0), P(hw, h, 0), color, [0, 0, w / 3, 1]);
    const wc = wallColor === null ? color : wallColor;
    this.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(-hw, h, 0), P(-hw, h, 0), wc);
    this.quad(P(hw, 0, hd), P(hw, 0, -hd), P(hw, h, 0), P(hw, h, 0), wc);
    return this;
  }
  /** 寄棟・入母屋風の屋根（上が小さい台形）。top = 上面の縮み率 0..1 */
  hip(w, h, d, x, y, z, color, ry = 0, top = 0.15) {
    const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hd = d / 2, tw = hw * Math.max(top, 1 - d / w * (1 - top)), td = hd * top;
    const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
    this.quad(P(-hw, 0, hd), P(hw, 0, hd), P(tw, h, td), P(-tw, h, td), color);
    this.quad(P(hw, 0, -hd), P(-hw, 0, -hd), P(-tw, h, -td), P(tw, h, -td), color);
    this.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(-tw, h, td), P(-tw, h, -td), color);
    this.quad(P(hw, 0, hd), P(hw, 0, -hd), P(tw, h, -td), P(tw, h, td), color);
    this.quad(P(-tw, h, td), P(tw, h, td), P(tw, h, -td), P(-tw, h, -td), color);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), pr = this.pr; while (pr.length && pr[pr.length - 2] >= this.idx.length) pr.length -= 2; if (pr[0] > 0) pr.unshift(0, 9); const k = clusterize(this.pos, this.idx, pr), idx = k ? k.idx : this.idx; if (k) g.userData.cl = k.cl;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', half(this.nor, true)); g.setAttribute('color', half(this.col, false));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  get empty() { return this.n === 0; }
}

/** 小さな部材（細い桟・金具・ねじ）だけを、区画を 4 つに割った別の入れ物へ分ける。遠くでは描かずにすむ */
export class SplitBuilder extends GeoBuilder {
  constructor(x, z) { super(); this.cx = x; this.cz = z; this.fine = [0, 1, 2, 3].map(() => new GeoBuilder()); }
  at(x, z) { return this.fine[(x > this.cx ? 1 : 0) + (z > this.cz ? 2 : 0)]; }
  box(w, h, d, x, y, z, color, ry, rx, rz) { const m = Math.max(w, h, d), i = Math.min(w, h, d), e = w + h + d - m - i; if ((e <= 0.16 && m <= 1.7) || m <= 0.4) { this.at(x, z).box(w, h, d, x, y, z, color, ry, rx, rz); return this; } return super.box(w, h, d, x, y, z, color, ry, rx, rz); }
  cyl(rt, rb, h, x, y, z, color, seg, rx, ry, rz) { if (Math.max(rt, rb) <= 0.09 && h <= 1.7 || Math.max(rt * 2, rb * 2, h) <= 0.4) { this.at(x, z).cyl(rt, rb, h, x, y, z, color, seg, rx, ry, rz); return this; } return super.cyl(rt, rb, h, x, y, z, color, seg, rx, ry, rz); }
}

/** 文字入りの画像を作る */
export function textCanvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); return c; }
export const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP","IPAGothic",sans-serif';
export const FONT_MIN = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","IPAMincho",serif';
export function canvasTex(canvas, repeat = false, aniso = 4) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ───── 近くで見る物の形 ─────
const BV = []; for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const u of [-1, 1]) for (const v of [-1, 1]) { const p = [0, 0, 0]; p[a] = s; p[(a + 1) % 3] = u; p[(a + 2) % 3] = v; BV.push([a, p]); }
const BT = (() => { // 面 6・角の丸み 12・かど 8 の三角形（外向き）
  const T = [], at = (a, p) => BV.findIndex(q => q[0] === a && q[1].every((x, i) => x === p[i])), P = i => BV[i][1].map((x, k) => x * (k === BV[i][0] ? 1 : 0.9));
  const tri = (i, j, k) => { const a = P(i), b = P(j), c = P(k), u = b.map((x, q) => x - a[q]), v = c.map((x, q) => x - a[q]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; n[0] * a[0] + n[1] * a[1] + n[2] * a[2] > 0 ? T.push(i, j, k) : T.push(i, k, j); };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const p = [0, 0, 0]; p[a] = s; p[(a + 1) % 3] = u; p[(a + 2) % 3] = v; return at(a, p); }); tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); }
  for (let c = 0; c < 3; c++) { const a = (c + 1) % 3, b = (c + 2) % 3; for (const s of [-1, 1]) for (const t of [-1, 1]) { const f = e => { const p = [0, 0, 0]; p[a] = s; p[b] = t; p[c] = e; return p; }, i = at(a, f(-1)), j = at(a, f(1)), k = at(b, f(1)), l = at(b, f(-1)); tri(i, j, k); tri(i, k, l); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at(0, [x, y, z]), at(1, [x, y, z]), at(2, [x, y, z]));
  return T;
})();
/** 角を丸めた箱と、なめらかな円柱を作る GeoBuilder。近くにだけ使う */
export class FineBuilder extends GeoBuilder {
  constructor(uv = false, r = 0.012) { super(uv); this.r = r; this.hd = true; }
  brick(w, h, d, x, y, z, color, a, b, c, e, f, g, i, j, k) {
    const mn = Math.min(Math.abs(w), Math.abs(h), Math.abs(d)); if (mn < 0.006 || this.uv) return super.brick(w, h, d, x, y, z, color, a, b, c, e, f, g, i, j, k);
    const r = Math.min(this.r, mn * 0.24), [R, G, B] = rgb(color), n = this.n, H = [w / 2, h / 2, d / 2]; this.mark(mn);
    for (const [A, p] of BV) { const X = p[0] * (H[0] - (A === 0 ? 0 : r)), Y = p[1] * (H[1] - (A === 1 ? 0 : r)), Z = p[2] * (H[2] - (A === 2 ? 0 : r)), s = p[A]; this.pos.push(x + a * X + e * Y + i * Z, y + b * X + f * Y + j * Z, z + c * X + g * Y + k * Z); A === 0 ? this.nor.push(a * s, b * s, c * s) : A === 1 ? this.nor.push(e * s, f * s, g * s) : this.nor.push(i * s, j * s, k * s); this.col.push(R, G, B); }
    for (const t of BT) this.idx.push(n + t); this.n += 24; return this;
  }
  cyl(rt, rb, h, x, y, z, color, seg = 10, rx, ry, rz) { const r = Math.max(rt, rb); return super.cyl(rt, rb, h, x, y, z, color, seg < 8 && r > 0.07 ? seg : r < 0.006 ? 6 : r < 0.03 ? 12 : r < 0.1 ? 20 : 32, rx, ry, rz); }
  sphere(r, x, y, z, color, seg = 10, sx, sy, sz) { return super.sphere(r, x, y, z, color, Math.max(seg, r < 0.03 ? 10 : r < 0.08 ? 16 : 26), sx, sy, sz); }
}
