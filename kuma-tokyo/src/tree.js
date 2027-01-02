// 木: 根もとのふくらみ、曲がる幹、枝分かれ、枝先の葉の束。種類ごとに枝ぶりを変える。
import * as THREE from 'three';
import { Pool } from './cull.js';
import { GeoBuilder } from './gfx.js';
import { hash2 } from './field.js';

/** 葉の束の多さ（画質で変える） */
export const TREES = { q: 1, lo: 0 };
const _c = new THREE.Color(), _n = new THREE.Color();
const len = v => Math.hypot(v[0], v[1], v[2]) || 1, unit = v => { const l = len(v); return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** 葉の絵の中で、葉の内側だけがある場所（一枚ずつの葉の地色に使う） */
const LEAFUV = [[0.08398, 0.92188], [0.41797, 0.87891], [0.62891, 0.09375], [0.80859, 0.87109]];
/** 枝ぶり: H=高さ clear=枝下 n=大枝の数 tilt=ひらく角度 up=上へ曲がる強さ limb=大枝の長さ */
const KIND = {
  tree: { bark: 0, col: 0x8a7f70, leaf: 0, S: 1.0, n: 6, sub: 4, clear: 0.34, spread: 0.52, tilt: [0.45, 1.05], up: 0.16, tr: 0.030, cards: 11, tones: [0x55772f, 0x648738, 0x4a6d30, 0x70903f] },
  keyaki: { bark: 0, col: 0x968b7b, leaf: 0, S: 0.92, n: 7, sub: 4, clear: 0.30, spread: 0.62, tilt: [0.28, 0.72], up: 0.02, tr: 0.030, cards: 11, tones: [0x6a8c3a, 0x5d8034, 0x779644] },
  sakura: { bark: 1, col: 0x6e5c54, leaf: 1, S: 1.05, n: 6, sub: 4, clear: 0.26, spread: 0.66, tilt: [0.7, 1.2], up: 0.12, tr: 0.036, cards: 12, tones: [0xffd3de, 0xffe2e9, 0xfbc6d4] },
  ginkgo: { bark: 0, col: 0x8f8472, leaf: 3, S: 0.92, n: 13, sub: 2, clear: 0.24, spread: 0.30, tilt: [0.75, 1.15], up: 0.34, tr: 0.026, cards: 9, tones: [0x92a83c, 0xa6b441, 0x82a03e], leader: 1 },
  bush: { bark: 0, col: 0x5d5040, leaf: 0, S: 1.5, n: 12, sub: 3, clear: 0.10, spread: 0.50, tilt: [0.2, 1.35], up: 0.10, tr: 0.012, cards: 5, tones: [0x4f7430, 0x5b8038, 0x466a2c], bush: 1 },
  willow: { bark: 0, col: 0x83786a, leaf: 0, S: 1.0, n: 7, sub: 3, clear: 0.34, spread: 0.46, tilt: [0.4, 0.95], up: -0.05, tr: 0.034, cards: 9, tones: [0x88a052, 0x7c984a], hang: 1 },
  pine: { bark: 2, col: 0x8a6a54, leaf: 2, S: 0.95, n: 9, sub: 3, clear: 0.34, spread: 0.44, tilt: [1.15, 1.5], up: 0.03, tr: 0.034, cards: 9, tones: [0x4a6d3c, 0x527642, 0x426338], leader: 1, bend: 1, flat: 1 },
  cedar: { bark: 2, col: 0x7d5a44, leaf: 2, S: 1.05, n: 26, sub: 1, clear: 0.20, spread: 0.23, tilt: [1.35, 1.75], up: 0.05, tr: 0.024, cards: 8, tones: [0x3e6034, 0x466a3a, 0x385832], leader: 1, taper: 1 },
};

/** 曲がる管。uv は (まわり m, 長さ m + 樹皮の種類×100) */
function tube(b, P, R, seg, bark, c, root) {
  const base = b.n, m = P.length; let along = 0, side = null; _c.set(c);
  for (let i = 0; i < m; i++) {
    const d = unit([0, 1, 2].map(k => P[Math.min(m - 1, i + 1)][k] - P[Math.max(0, i - 1)][k])); if (i) along += len([0, 1, 2].map(k => P[i][k] - P[i - 1][k]));
    if (!side) side = unit(cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d)); else { const q = side[0] * d[0] + side[1] * d[1] + side[2] * d[2]; side = unit([side[0] - d[0] * q, side[1] - d[1] * q, side[2] - d[2] * q]); }
    const o = cross(d, side), g = Math.max(1, Math.round(6.283 * R[0] * 1.1)), ao = root ? Math.min(1, 0.55 + P[i][1] - P[0][1]) : 1;
    for (let s = 0; s <= seg; s++) {
      const a = s / seg * 6.2832, x = Math.cos(a), y = Math.sin(a), nx = side[0] * x + o[0] * y, ny = side[1] * x + o[1] * y, nz = side[2] * x + o[2] * y, fl = root && i < 3 ? 1 + (0.24 - i * 0.09) * Math.cos(a * 5 + root * 6) : 1, r = R[i] * fl;
      b.pos.push(P[i][0] + nx * r, P[i][1] + ny * r, P[i][2] + nz * r); b.nor.push(nx, ny, nz); b.col.push(_c.r * ao, _c.g * ao, _c.b * ao); b.uv.push(s / seg * g, along + bark * 100 + 1);
    }
  }
  const w = seg + 1; for (let i = 0; i < m - 1; i++) for (let s = 0; s < seg; s++) { const a = base + i * w + s; b.idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  b.n += m * w;
}

/** pb.bk に幹、lb に葉を足す。sc=1 で高さ約 6.5m */
export function growTree(pb, lb, x, z, kind, sc, y) {
  const K = KIND[kind] || KIND.tree, bk = pb.bk || (pb.bk = new GeoBuilder(true)); let hs = 0; const H = () => hash2(x + 0.13, z - 0.37, 11 + hs++);
  const v = H(), HT = (kind === 'cedar' ? 5.6 + H() * 2 : 5.6 + H() * 1.8) * sc, r0 = HT * K.tr * (0.9 + H() * 0.25) + 0.02, az0 = H() * 6.283, lean = (H() - 0.5) * (K.bend ? 0.5 : 0.14), la = H() * 6.283;
  const tone = _n.set(K.tones[v * K.tones.length | 0]).clone().multiplyScalar(kind === 'sakura' ? 1.35 : 2.5);
  const top = K.leader ? HT * 0.93 : HT * K.clear * 1.15, n = K.leader ? 9 : 6, TP = [], TR = [];
  for (let i = 0; i <= n; i++) { // 幹
    const t = i / n, h = i < 3 ? [-0.25, 0.12 * sc + 0.02, 0.45 * sc][i] : 0.45 * sc + (top - 0.45 * sc) * (i - 2) / (n - 2), q = h / HT, w = Math.sin(q * 5 + az0) * (K.bend ? 0.075 : 0.018) * HT;
    TP.push([x + Math.sin(la) * (lean * h + w), y + h, z + Math.cos(la) * (lean * h + w)]); TR.push(r0 * (i === 0 ? 1.85 : i === 1 ? 1.42 : i === 2 ? 1.08 : K.leader ? Math.max(0.12, 1 - q * 0.98) : 1 - t * 0.16));
  }
  if (!K.leader) { const e = TP[n], d = unit([0, 1, 2].map(k => e[k] - TP[n - 1][k])), r = TR[n]; for (const [f, q] of [[0.45, 0.86], [0.8, 0.52], [0.95, 0.02]]) { TP.push([0, 1, 2].map(k => e[k] + d[k] * r * f)); TR.push(r * q); } } // 幹の先を丸くとじる
  tube(bk, TP, TR, TREES.lo ? 6 : sc > 0.8 ? 11 : 8, K.bark, K.col, 1 + v);
  const at = h => { const f = Math.max(0, Math.min(n - 1e-3, 2 + (h - 0.45 * sc) / (top - 0.45 * sc) * (n - 2))), i = f | 0, t = f - i; return [0, 1, 2].map(k => TP[i][k] + (TP[i + 1][k] - TP[i][k]) * t).concat(TR[i] + (TR[i + 1] - TR[i]) * t); };
  // 葉の束を置く場所を集めてから、樹冠の中心と比べて明るさを決める
  const tips = [], q = TREES.q, grow = (p, d, L, r, dep) => {
    const m = dep ? (TREES.lo ? 2 : 3) : TREES.lo ? 3 : 5, P = [p], R = [r]; let e = d;
    for (let i = 1; i <= m; i++) { const w = dep ? 0.42 : 0.26; e = unit([e[0] + (H() - 0.5) * w, e[1] + (H() - 0.5) * w * 0.7 + K.up * (dep ? 0.6 : 1), e[2] + (H() - 0.5) * w]); const o = P[i - 1]; P.push([o[0] + e[0] * L / m, o[1] + e[1] * L / m, o[2] + e[2] * L / m]); R.push(r * (1 - i / m * (dep ? 0.75 : 0.62))); }
    tube(bk, P, R, dep ? (TREES.lo ? 3 : 4) : TREES.lo ? 4 : 6, K.bark, K.col);
    if (dep) { const c = Math.max(2, Math.round(K.cards * q)); for (let k = 0; k < c; k++) { const f = 0.25 + 0.75 * (k + 1) / c, i = Math.min(m - 1, f * m | 0), t = f * m - i; const w = L * (K.flat || K.taper ? 0.16 : 0.24) * (0.3 + 0.7 * f), O = [(H() - 0.5) * 2 * w, (H() - 0.5) * (K.flat ? 0.5 : 2) * w, (H() - 0.5) * 2 * w]; tips.push([0, 1, 2].map(j => P[i][j] + (P[i + 1][j] - P[i][j]) * Math.min(1, t) + O[j]).concat(e, [0, 1, 2].map(j => P[i][j] + (P[i + 1][j] - P[i][j]) * Math.min(1, t)))); } }
    else for (let k = 0; k < K.sub + 1; k++) { const end = k === K.sub, i = end ? m : 1 + (k * (m - 1) / K.sub | 0) + (H() < 0.5 ? 1 : 0), o = P[Math.min(m, i)], a = H() * 6.283, s = unit(cross(e, [Math.sin(a), 0.3, Math.cos(a)])), w = end ? 0.12 : 0.75 + H() * 0.5; let g = unit([e[0] + s[0] * w, (e[1] + s[1] * w) * (K.flat ? 0.35 : 1) + 0.05, e[2] + s[2] * w]); grow(o, g, L * (0.42 + H() * 0.22) * (end ? 0.9 : 1), Math.max(0.012, R[Math.min(m, i)] * (end ? 1 : 0.62)), 1); }
  };
  for (let k = 0; k < K.n; k++) {
    const f = (k + H() * 0.5) / K.n, h = K.leader ? HT * (K.clear + (0.90 - K.clear) * f) : top * (0.80 + 0.2 * f), a = az0 + k * 2.39996 + (H() - 0.5) * 0.4, o = at(h), ti = K.tilt[0] + (K.tilt[1] - K.tilt[0]) * (K.leader ? 1 - f : H());
    const L = HT * K.spread * (K.leader ? (K.taper ? 1.05 - f * 0.86 : Math.sin(Math.min(1, 0.28 + f * 0.85) * 3.0) * 0.8 + 0.28) : 0.8 + H() * 0.35);
    grow([o[0], o[1], o[2]], [Math.sin(ti) * Math.sin(a), Math.cos(ti), Math.sin(ti) * Math.cos(a)], L, Math.max(0.02, Math.min(o[3] * 0.62, L * 0.034)), 0);
  }
  if (K.leader) { const o = TP[n]; for (let k = 0; k < 7; k++) tips.push([o[0], o[1] - k * 0.16 * sc, o[2], (H() - 0.5), 1, (H() - 0.5), o[0], o[1] - k * 0.16 * sc, o[2]]); }
  let cx = 0, cy = 0, cz = 0, y0 = 1e9, y1 = -1e9; for (const t of tips) { cx += t[0]; cy += t[1]; cz += t[2]; y0 = Math.min(y0, t[1]); y1 = Math.max(y1, t[1]); } cx /= tips.length; cy /= tips.length; cz /= tips.length;
  let rm = 0.1; for (const t of tips) rm = Math.max(rm, Math.hypot(t[0] - cx, t[2] - cz)); const hh = Math.max(0.5, (y1 - y0) / 2), S0 = K.S * (0.56 + 0.44 * Math.sqrt(sc)) / Math.pow(q, 0.42);
  for (const t of tips) {
    const S = S0 * (0.75 + H() * 0.5); let ox = (t[0] - cx) / rm, oy = (t[1] - cy) / hh, oz = (t[2] - cz) / rm; const od = Math.min(1, Math.hypot(ox, oy, oz));
    let D = unit([t[3] * 0.7 + ox * 0.6 + (H() - 0.5) * 1.3, t[4] * 0.6 + (K.flat ? 0.75 : 0.18) + (H() - 0.5) * 0.9, t[5] * 0.7 + oz * 0.6 + (H() - 0.5) * 1.3]), W = S * 0.56, LN = S;
    if (K.hang) { D = unit([D[0] * 0.22, -1, D[2] * 0.22]); LN = S * (1.5 + H() * 1.3); W = S * 0.34; } else if (K.taper) D = unit([D[0], D[1] - 0.45, D[2]]);
    const fine = !TREES.lo && TREES.q >= 0.75 && K.leaf === 2; if (fine) { W *= 0.62; LN *= 0.66; } // 針の葉を一本ずつ描く木では、葉の絵は奥のかげだけにする
    const a = H() * 6.283, B0 = unit(cross(D, Math.abs(D[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), N0 = cross(B0, D), ca = Math.cos(a) , sa = Math.sin(a), B = [0, 1, 2].map(k => B0[k] * ca + N0[k] * sa), N = cross(B, D), fo = W * 0.35;
    const row = H() < 0.5 ? 0 : 1, u0 = K.leaf / 4 + 0.002, u1 = K.leaf / 4 + 0.248, v0 = row ? 0.002 : 0.502, v1 = row ? 0.498 : 0.998, p = [t[0] - D[0] * LN * 0.12, t[1] - D[1] * LN * 0.12, t[2] - D[2] * LN * 0.12];
    const sh = (fine ? 0.72 : 1) * (0.40 + 0.60 * Math.min(1, od * 1.05)) * (0.84 + 0.16 * Math.max(-1, Math.min(1, oy))) * (0.84 + H() * 0.32), ye = (H() - 0.5) * 0.22; const cr = tone.r * sh * (1 + ye), cg = tone.g * sh, cb = tone.b * sh * (1 - ye * 0.6);
    const nx = ox * 0.9 + N[0] * 0.35, ny = oy * 0.7 + 0.35 + N[1] * 0.35, nz = oz * 0.9 + N[2] * 0.35, base = lb.n;
    for (const [s, e] of [[-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
      const f = Math.abs(s) * fo + e * LN * 0.10; lb.pos.push(p[0] + B[0] * s * W + D[0] * e * LN - N[0] * f, p[1] + B[1] * s * W + D[1] * e * LN - N[1] * f - e * LN * (K.hang ? 0 : 0.1), p[2] + B[2] * s * W + D[2] * e * LN - N[2] * f);
      const l = [nx + B[0] * s * 0.35 + D[0] * e * 0.3, ny + B[1] * s * 0.35 + D[1] * e * 0.3, nz + B[2] * s * 0.35 + D[2] * e * 0.3], k = len(l), g = e ? 1.1 : 0.82; lb.nor.push(l[0] / k, l[1] / k, l[2] / k); lb.col.push(cr * g, cg * g, cb * g); lb.uv.push(s < 0 ? u0 : s ? u1 : (u0 + u1) / 2, e ? v1 : v0);
    }
    lb.idx.push(base, base + 1, base + 4, base, base + 4, base + 3, base + 1, base + 2, base + 5, base + 1, base + 5, base + 4); lb.n += 6;
    if (!TREES.lo && TREES.q >= 0.75 && K.leaf !== 2) for (let e = K.bush ? 3 : 6; e--;) { // 近くの木には、本当の形をした葉や花を一枚ずつ足す
      const u = (H() - 0.5) * 1.3 * W, v = (0.18 + 0.74 * H()) * LN, w = (H() - 0.35) * 0.22 * LN, o = [0, 1, 2].map(k => p[k] + B[k] * u + D[k] * v + N[k] * w - (k === 1 && !K.hang ? v * v / LN * 0.1 : 0)), d = K.hang ? unit([D[0] + (H() - .5) * .7, -1, D[2] + (H() - .5) * .7]) : unit([D[0] * 0.5 + ox * 0.5 + (H() - 0.5) * 1.6, -0.15 + (H() - 0.5) * 1.1, D[2] * 0.5 + oz * 0.5 + (H() - 0.5) * 1.6]), sd = unit(cross(d, [(H() - 0.5) * 0.9, 1, (H() - 0.5) * 0.9])), up = cross(sd, d), z_ = (0.8 + H() * 0.45) * Math.sqrt(sc), g = sh * (0.86 + H() * 0.34), y = (H() - 0.5) * 0.3, c = [tone.r * g * (1 + y), tone.g * g, tone.b * g * (1 - y)], b0 = lb.n;
      const put = (a, s, h, n, m) => { lb.pos.push(o[0] + d[0] * a + sd[0] * s + up[0] * h, o[1] + d[1] * a + sd[1] * s + up[1] * h, o[2] + d[2] * a + sd[2] * s + up[2] * h); const l = [0, 1, 2].map(k => up[k] * 0.85 + sd[k] * n * 0.55 + [nx, ny, nz][k] * 0.5), q = len(l); lb.nor.push(l[0] / q, l[1] / q, l[2] / q); lb.col.push(c[0] * m, c[1] * m, c[2] * m); lb.uv.push(...LEAFUV[K.leaf]); return lb.n++; };
      if (K.leaf === 1) { const c0 = put(0, 0, 0, 0, 0.72), R_ = 0.030 * z_; for (let k = 0; k < 5; k++) { const a = k * 1.2566, f = (t, r, h) => put(Math.cos(a + t) * r * R_, Math.sin(a + t) * r * R_, h * R_, Math.sin(a + t) * 0.5, 1.08), i1 = f(-0.5, 0.78, 0.22), i2 = f(-0.17, 1.04, 0.34), i3 = f(0.17, 1.04, 0.34), i4 = f(0.5, 0.78, 0.22); lb.idx.push(c0, i1, i2, c0, i2, i3, c0, i3, i4); } }
      else if (K.leaf === 3) { const R_ = 0.062 * z_, a0 = put(0, 0, 0, 0, 0.8), q = [-0.95, -0.5, -0.1, 0.1, 0.5, 0.95].map((t, i) => put(Math.cos(t) * R_ * (i === 2 || i === 3 ? 0.9 : 1), Math.sin(t) * R_, (i & 1 ? 0.05 : -0.05) * R_ - R_ * 0.12, t * 0.4, 1)); for (let i = 0; i < 5; i++) lb.idx.push(a0, q[i], q[i + 1]); }
      else { const L_ = (K.hang ? 0.12 : 0.088) * z_, w_ = L_ * (K.hang ? 0.09 : 0.24), a = put(0, 0, 0, 0, 0.85), m1 = put(L_ * 0.42, 0, -w_ * 0.28, 0, 1.12), t = put(L_, 0, -L_ * 0.22, 0, 1), l1 = put(L_ * 0.36, w_, w_ * 0.12, 1, 0.96), r1 = put(L_ * 0.36, -w_, w_ * 0.12, -1, 0.96), l2 = put(L_ * 0.70, w_ * 0.72, -L_ * 0.06, 1, 0.98), r2 = put(L_ * 0.70, -w_ * 0.72, -L_ * 0.06, -1, 0.98); lb.idx.push(a, l1, m1, a, m1, r1, m1, l1, l2, m1, l2, t, m1, r2, r1, m1, t, r2); }
    }
    const te = [0, 1, 2].map(k => p[k] + D[k] * LN * 0.75), q0 = [t[6], t[7], t[8]]; if (fine) { // 枝から葉のかたまりへ、小枝をのばす
      const d = [0, 1, 2].map(k => te[k] - q0[k]), l = len(d), s = unit(cross(d, [0.3, 1, 0.2])), s2 = unit(cross(d, s)), b = lb.n; for (const [f, r] of [[0, 0.009], [0.55, 0.006], [1, 0.002]]) for (const a of [0, 1, 2]) { const c = Math.cos(a * 2.094), i = Math.sin(a * 2.094), n = [0, 1, 2].map(k => s[k] * c + s2[k] * i); lb.pos.push(...[0, 1, 2].map(k => q0[k] + d[k] * f + n[k] * r * Math.sqrt(sc) - (k === 1 ? Math.sin(f * 3.14) * l * 0.08 : 0))); lb.nor.push(...n); lb.col.push(0.42, 0.29, 0.20); lb.uv.push(...LEAFUV[2]); lb.n++; }
      for (const o of [0, 3]) for (let a = 0; a < 3; a++) { const x = b + o + a, y = b + o + (a + 1) % 3; lb.idx.push(x, y, x + 3, y, y + 3, x + 3); } }
    if (fine) for (let e = K.taper ? 3 : 5; e--;) { // 松と杉: 小枝の先に、細い葉を一本ずつ放射状につける
      const f0 = e ? 0.30 + 0.70 * H() : 1, u = (H() - 0.5) * 0.22 * sc, w0 = (H() - 0.35) * 0.16 * sc, o = [0, 1, 2].map(k => q0[k] + (te[k] - q0[k]) * f0 + (e ? B[k] * u + (k === 1 ? Math.abs(w0) : 0) : 0)), d = K.taper ? unit([D[0] + (H() - .5) * .6, -0.25 + (H() - .5) * .5, D[2] + (H() - .5) * .6]) : unit([D[0] * 0.55 + ox * 0.5 + (H() - 0.5) * 0.9, 0.75 + (H() - 0.5) * 0.5, D[2] * 0.55 + oz * 0.5 + (H() - 0.5) * 0.9]), s1 = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), s2 = cross(d, s1), z_ = Math.sqrt(sc) * (0.8 + H() * 0.4), Tw = (K.taper ? 0.15 : 0.075) * z_, nn = K.taper ? 9 : 11, g = sh * (1.45 + H() * 0.45), y = (H() - 0.5) * 0.24, uvn = LEAFUV[2];
      const v = (q, n, m) => { lb.pos.push(...q); const l = [0, 1, 2].map(k => n[k] * 0.7 + [nx, ny, nz][k] * 0.6), r = len(l); lb.nor.push(l[0] / r, l[1] / r, l[2] / r); lb.col.push(tone.r * g * (1 + y) * m, tone.g * g * m, tone.b * g * (1 - y) * m); lb.uv.push(...uvn); return lb.n++; };
      { const a = v([0, 1, 2].map(k => o[k] + s1[k] * 0.004 - d[k] * 0.05), s1, 0.42), b = v([0, 1, 2].map(k => o[k] - s1[k] * 0.004 - d[k] * 0.05), s1, 0.42), c = v([0, 1, 2].map(k => o[k] + d[k] * Tw), s1, 0.5); lb.idx.push(a, b, c); } // 小枝の軸
      for (let i = 0; i < nn; i++) { const f = i / nn, az = i * 2.39996 + H() * 0.5, op = K.taper ? 0.95 : 1.15 - 0.85 * f, r = [0, 1, 2].map(k => s1[k] * Math.cos(az) + s2[k] * Math.sin(az)), dir = [0, 1, 2].map(k => d[k] * Math.cos(op) + r[k] * Math.sin(op)), L = (K.taper ? 0.032 : 0.115) * z_ * (0.8 + H() * 0.4), q = [0, 1, 2].map(k => o[k] + d[k] * Tw * f), sd = unit(cross(dir, r[1] > 0.95 ? [1, 0, 0] : [r[2], 0.3, -r[0]])), wd = (K.taper ? 0.0050 : 0.0040) * z_, dr = -L * L * 1.1;
        const a = v([0, 1, 2].map(k => q[k] + sd[k] * wd), r, 0.62), b = v([0, 1, 2].map(k => q[k] - sd[k] * wd), r, 0.62), c = v([q[0] + dir[0] * L, q[1] + dir[1] * L + dr, q[2] + dir[2] * L], r, 1.25); lb.idx.push(a, b, c); }
    }
  }
}

// ───── 使い回す木 ─────（種類 × 大きさ 2 段 × 形 3 つ。近く用と遠く用）
const cache = new Map(), NV = 3;
function shape(kind, big, v, lo) {
  const k = kind + big + v + lo + TREES.q; let g = cache.get(k); if (g) return g;
  const q0 = TREES.q, pb = {}, lb = new GeoBuilder(true); TREES.lo = lo; TREES.q = lo ? q0 * 0.5 : q0 * 1.25; growTree(pb, lb, 1000 + v * 37.7 + big * 5, 1000, kind, big ? 1.6 : 1, 0); TREES.q = q0; TREES.lo = 0;
  for (const b of [pb.bk, lb]) for (let i = 0; i < b.pos.length; i += 3) { b.pos[i] -= 1000 + v * 37.7 + big * 5; b.pos[i + 2] -= 1000; }
  g = { bark: pb.bk.build(), leaf: lb.build() }; cache.set(k, g); return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** list=[{x,y,z,kind,sc}] を、種類ごとの入れ物へ。1 本ずつ、近い・遠い・見えないを決めて描く。[入れ物, 木] の一覧を返す */
const pools = new Map();
export function plantTrees(list, mat, group) {
  const out = []; for (const t of list) {
    const big = t.sc > 1.25 ? 1 : 0, v = hash2(t.x, t.z, 301) * NV | 0, k = t.kind + '_' + big + '_' + v + '_' + TREES.q; let P = pools.get(k);
    if (!P) { const H = shape(t.kind, big, v, 0), L = shape(t.kind, big, v, 1), b = L.leaf.boundingSphere, pair = g => [[g.bark, mat.bark], [g.leaf, mat.leaf]]; P = new Pool(group, { name: 'tree', hi: pair(H), lo: pair(L), sh: pair(L), r: Math.max(b.radius, b.center.y + b.radius) * 0.62, cy: b.center.y * 0.75, px: 3, far: 60, res: 128, leaf: 1 }); P.tree = true; pools.set(k, P); }
    const r = n => hash2(t.x, t.z, 302 + n), s = t.sc / (big ? 1.6 : 1), w = 0.9 + r(1) * 0.2, m = new Float32Array(16); _m.compose(_p.set(t.x, t.y, t.z), _q.setFromAxisAngle(UP, r(0) * 6.283), _s.set(s * w, s * (0.9 + r(2) * 0.22), s * w)).toArray(m, 0); const b = 0.86 + r(3) * 0.28, h = (r(4) - 0.5) * 0.16;
    out.push([P, { x: t.x, y: t.y, z: t.z, s, m, c: new Float32Array([b * (1 + h), b, b * (1 - h * 0.5)]) }]);
  }
  return out;
}
export const treePools = () => pools.values();
