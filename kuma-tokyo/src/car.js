// 車の形と質感。断面をなめらかにつないで車体を作り、窓・灯り・ドアの線などは絵の計算（シェーダー）で描く
import * as THREE from 'three';
import { GeoBuilder, canvasTex } from './gfx.js';
import { patched } from './surface.js';

const W1 = [0xf4f4f2, 0xf4f4f2, 0x101114, 0x1a1b1e, 0xa9adb1, 0x8b9095, 0x6e1518, 0x15305c, 0x2c3a34, 0xc9c1ad, 0x5b6a78];
/** P: top=中心線の高さ [z,y]（後ろ→前）、belt=窓の下の線、sg=横の窓、ws/rw=前後の窓、pil=柱、door=ドアの線、hl/tl=灯り[高さ,半分の高さ,内側の端,奥行き]、gr=前の口 */
export const CARS = {
  sedan: { jp: 'セダン', L: 4.7, W: 1.8, H: 1.44, wb: [1.42, -1.38], r: 0.335, max: 22, acc: 7, mass: 1500, tint: W1, sill: 0.3, lean: 0.36, rend: [0.5, 0.42],
    top: [[-2.35, 0.82], [-2.2, 0.98], [-1.75, 1.05], [-1.62, 1.08], [-0.85, 1.4], [-0.35, 1.44], [0.1, 1.425], [0.42, 1.36], [1.12, 1.0], [1.3, 0.96], [1.9, 0.86], [2.2, 0.74], [2.35, 0.6]], belt: [0.99, 0.93], sg: [-1.32, 0.86], ws: [0.4, 1.12], rw: [-1.62, -0.86], pil: [-0.24, -9, -9, -9], door: [0.86, -0.24, -1.14, -9], hl: [0.7, 0.075, 0.5, 0.55], tl: [0.84, 0.075, 0.44, 0.36], gr: [0.52, 0.72, 0.42, 0], lo: [0.24, 0.42, 0.62] },
  suv: { jp: 'SUV', L: 4.6, W: 1.85, H: 1.68, wb: [1.36, -1.36], r: 0.37, max: 21, acc: 6.5, mass: 1700, tint: W1, sill: 0.4, lean: 0.3, rend: [0.42, 0.34],
    top: [[-2.3, 0.95], [-2.24, 1.12], [-2.05, 1.32], [-1.72, 1.6], [-1.3, 1.665], [-0.3, 1.685], [0.2, 1.65], [0.45, 1.58], [1.05, 1.17], [1.2, 1.12], [1.85, 1.04], [2.15, 0.92], [2.3, 0.74]], belt: [1.14, 1.08], sg: [-1.82, 0.82], ws: [0.42, 1.06], rw: [-2.12, -1.72], pil: [-0.26, -1.22, -9, -9], door: [0.86, -0.26, -1.16, -9], hl: [0.88, 0.07, 0.46, 0.6], tl: [1.0, 0.09, 0.42, 0.34], gr: [0.6, 0.84, 0.44, 1], lo: [0.3, 0.5, 0.6], clad: 1 },
  kei: { jp: '軽自動車', L: 3.4, W: 1.48, H: 1.72, wb: [1.24, -1.22], r: 0.29, max: 17, acc: 5.5, mass: 900, tint: [0xf4f4f2, 0xe9e2cf, 0xb7ccd2, 0x9fb08c, 0xc98a86, 0x2a2b2e, 0xd9b84a, 0x7b8fa6], sill: 0.27, lean: 0.13, rend: [0.3, 0.2],
    top: [[-1.7, 1.0], [-1.68, 1.3], [-1.6, 1.62], [-1.4, 1.71], [0.0, 1.72], [0.4, 1.7], [0.62, 1.64], [1.1, 1.12], [1.22, 1.03], [1.5, 0.96], [1.63, 0.86], [1.7, 0.66]], belt: [0.98, 0.95], sg: [-1.42, 0.98], ws: [0.6, 1.12], rw: [-1.7, -1.58], pil: [-0.2, 0.62, -9, -9], door: [0.72, -0.2, -1.18, -9], hl: [0.8, 0.1, 0.42, 0.42], tl: [0.98, 0.16, 0.56, 0.16], gr: [0.62, 0.74, 0.34, 2], lo: [0.24, 0.42, 0.5], yplate: 1 },
  taxi: { jp: 'タクシー', L: 4.4, W: 1.7, H: 1.72, wb: [1.4, -1.36], r: 0.32, max: 19, acc: 6, mass: 1400, tint: [0x15182a, 0x15182a, 0x15182a, 0xe9b91c, 0x1f7a4a], sill: 0.28, lean: 0.2, rend: [0.42, 0.26],
    top: [[-2.2, 0.95], [-2.17, 1.15], [-2.0, 1.5], [-1.75, 1.68], [-0.8, 1.73], [0.0, 1.72], [0.42, 1.63], [1.14, 1.1], [1.3, 1.05], [1.8, 0.95], [2.08, 0.84], [2.2, 0.66]], belt: [1.02, 0.97], sg: [-1.75, 0.96], ws: [0.4, 1.14], rw: [-2.14, -1.78], pil: [-0.16, -1.2, -9, -9], door: [0.88, -0.16, -1.16, -9], hl: [0.78, 0.085, 0.46, 0.5], tl: [0.95, 0.19, 0.58, 0.2], gr: [0.52, 0.74, 0.42, 0], lo: [0.24, 0.42, 0.56], sign: 1 },
  sport: { jp: 'スポーツカー', L: 4.4, W: 1.86, H: 1.26, wb: [1.36, -1.26], r: 0.345, max: 30, acc: 11, mass: 1350, tint: [0xa5121a, 0xf2f2f0, 0x111214, 0x1c4f9c, 0xe0a818, 0x4b5258], sill: 0.22, lean: 0.42, rend: [0.62, 0.42],
    top: [[-2.2, 0.8], [-2.1, 0.95], [-1.8, 0.985], [-1.5, 1.03], [-0.8, 1.2], [-0.35, 1.26], [0.0, 1.24], [0.25, 1.18], [1.0, 0.86], [1.2, 0.83], [1.75, 0.74], [2.05, 0.62], [2.2, 0.48]], belt: [0.9, 0.82], sg: [-1.1, 0.7], ws: [0.22, 1.02], rw: [-1.6, -0.76], pil: [-0.62, -9, -9, -9], door: [0.78, -0.58, -9, -9], hl: [0.63, 0.055, 0.48, 0.62], tl: [0.82, 0.05, 0.3, 0.4], gr: [0.26, 0.42, 0.5, 1], lo: [0.2, 0.34, 0.7] },
  open: { jp: 'くまのオープンカー', L: 4.1, W: 1.74, H: 1.24, wb: [1.24, -1.2], r: 0.335, max: 26, acc: 9, mass: 1100, tint: [0xe2b45c, 0xb9322c, 0x7fb3b8, 0xefe6d2], sill: 0.24, lean: 0.3, rend: [0.55, 0.45], cut: [-0.98, 0.5],
    top: [[-2.05, 0.66], [-1.95, 0.84], [-1.6, 0.92], [-1.1, 0.95], [0.4, 0.93], [0.7, 0.92], [1.2, 0.87], [1.7, 0.77], [1.95, 0.64], [2.05, 0.5]], belt: [0.94, 0.91], sg: [9, 9], ws: [9, 9.1], rw: [9, 9.1], pil: [-9, -9, -9, -9], door: [0.6, -0.62, -9, -9], hl: [0.66, 0.1, 0.5, 0.5], tl: [0.74, 0.07, 0.5, 0.3], gr: [0.42, 0.6, 0.36, 0], lo: [0.2, 0.32, 0.55] },
  keitruck: { jp: '軽トラック', L: 3.3, W: 1.46, H: 1.76, wb: [1.02, -1.06], r: 0.27, max: 15, acc: 5.5, mass: 750, tint: [0xf4f4f0, 0xf4f4f0, 0xc8d4dc, 0x5a7a9a], sill: 0.4, lean: 0.12, rend: [0.18, 0.05], cab: [0.36, 1.65],
    top: [[0.36, 1.7], [0.42, 1.74], [0.9, 1.76], [1.06, 1.7], [1.44, 1.08], [1.52, 0.98], [1.6, 0.84], [1.65, 0.66]], belt: [1.02, 0.98], sg: [0.46, 1.22], ws: [1.04, 1.46], rw: [0.3, 0.37], pil: [-9, -9, -9, -9], door: [1.3, 0.44, -9, -9], hl: [0.72, 0.09, 0.4, 0.2], tl: [0, 0, 9, 0], gr: [0.52, 0.58, 0.3, 2], lo: [0.4, 0.46, 0.3], yplate: 1 },
  van: { jp: '配達のバン', L: 4.7, W: 1.72, H: 1.98, wb: [1.36, -1.3], r: 0.32, max: 17, acc: 5.5, mass: 1700, tint: [0xf4f4f2, 0xf4f4f2, 0xa9adb1, 0x24563c, 0x203f78], sill: 0.32, lean: 0.12, rend: [0.32, 0.16],
    top: [[-2.35, 1.2], [-2.33, 1.6], [-2.24, 1.9], [-2.0, 1.97], [0.6, 1.98], [1.1, 1.93], [1.32, 1.84], [1.88, 1.22], [2.0, 1.1], [2.2, 0.96], [2.35, 0.7]], belt: [1.2, 1.12], sg: [-2.05, 1.62], ws: [1.3, 1.9], rw: [-2.35, -2.22], pil: [0.56, -0.66, 1.4, -9], door: [1.5, 0.52, -0.7, -9], hl: [0.84, 0.1, 0.44, 0.42], tl: [1.2, 0.2, 0.62, 0.14], gr: [0.6, 0.76, 0.4, 0], lo: [0.28, 0.46, 0.55] },
  truck: { jp: '宅配トラック', L: 6.2, W: 2.0, H: 2.85, wb: [2.1, -1.5], r: 0.38, max: 15, acc: 4, mass: 3500, tint: [0xf4f4f2, 0x2c5a48, 0x2b4c86, 0xe0dccf], sill: 0.5, lean: 0.08, rend: [0.2, 0.05], cab: [1.4, 3.1],
    top: [[1.4, 2.16], [1.5, 2.22], [2.2, 2.24], [2.5, 2.18], [2.84, 1.4], [2.94, 1.26], [3.03, 1.1], [3.1, 0.8]], belt: [1.3, 1.24], sg: [1.62, 2.66], ws: [2.46, 2.88], rw: [1.3, 1.41], pil: [-9, -9, -9, -9], door: [2.72, 1.6, -9, -9], hl: [0.8, 0.1, 0.5, 0.2], tl: [0, 0, 9, 0], gr: [0.95, 1.12, 0.5, 2], lo: [0.44, 0.6, 0.6] },
  bus: { jp: '路線バス', L: 10.4, W: 2.45, H: 3.0, wb: [2.9, -2.6], r: 0.47, max: 14, acc: 3.2, mass: 9000, tint: [0x8fb79a, 0xd9cfae, 0x9cb4cc], sill: 0.34, lean: 0.035, rend: [0.3, 0.2],
    top: [[-5.2, 1.2], [-5.18, 2.5], [-5.05, 2.88], [-4.8, 2.97], [0, 3.0], [4.7, 2.98], [4.98, 2.84], [5.12, 2.4], [5.18, 1.4], [5.2, 0.8]], belt: [1.34, 1.3], sg: [-4.9, 4.95], ws: [4.97, 5.21], rw: [-5.21, -5.06], pil: [1.46, 0, 0, -99], door: [4.7, 3.5, 0.62, -0.62], hl: [0.78, 0.11, 0.52, 0.18], tl: [1.15, 0.24, 0.78, 0.1], gr: [0.5, 0.56, 0.4, 2], lo: [0.38, 0.44, 0.4], bus: 1 },
};
for (const k in CARS) { const c = CARS[k]; c.kind = 'car'; c.turn = 1.9; }

export const pch = (P, z) => { // 行きすぎない三次補間
  const n = P.length; if (z <= P[0][0]) return P[0][1]; if (z >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (z > P[i + 1][0]) i++;
  const d = j => (P[j + 1][1] - P[j][1]) / (P[j + 1][0] - P[j][0]), sl = j => { if (j <= 0) return d(0); if (j >= n - 1) return d(n - 2); const a = d(j - 1), b = d(j); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const h = P[i + 1][0] - P[i][0], t = (z - P[i][0]) / h, a = sl(i) * h, b = sl(i + 1) * h; return ((2 * t - 3) * t * t + 1) * P[i][1] + ((t - 2) * t + 1) * t * a + (3 - 2 * t) * t * t * P[i + 1][1] + (t - 1) * t * t * b;
};

/** 部品番号: 0 車体 1 タイヤ 2 ホイール 3 色つきの部品 4 塗装の部品 5 金属 6 番号札 7 屋根の灯 */
class Parts {
  constructor() { this.p = []; this.n = []; this.k = []; this.c = []; this.col = []; this.i = []; }
  vert(x, y, z, k0, k1, k2, k3, c, r, g, b) { this.p.push(x, y, z); this.n.push(0, 1, 0); this.k.push(k0, k1, k2, k3); this.c.push(c ? c[0] : 0, c ? c[1] : 0, c ? c[2] : 0); this.col.push(r ?? 1, g ?? 1, b ?? 1); return this.p.length / 3 - 1; }
  grid(nu, nv, f, flip) { const base = this.p.length / 3; for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) f(u, v); const st = nv + 1; for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) { const a = base + u * st + v, b = a + st; if (flip) this.i.push(a, b, a + 1, a + 1, b, b + 1); else this.i.push(a, a + 1, b, a + 1, b + 1, b); } this.smooth(base, nu, nv); }
  smooth(base, nu, nv) { const st = nv + 1, P = this.p, N = this.n, s = this.i; const acc = new Float32Array((nu + 1) * st * 3); const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let q = s.length - nu * nv * 6; q < s.length; q += 3) { a.fromArray(P, s[q] * 3); b.fromArray(P, s[q + 1] * 3); c.fromArray(P, s[q + 2] * 3); b.sub(a); c.sub(a); b.cross(c); for (let e = 0; e < 3; e++) { const o = (s[q + e] - base) * 3; acc[o] += b.x; acc[o + 1] += b.y; acc[o + 2] += b.z; } }
    for (let q = 0; q < acc.length; q += 3) { const l = Math.hypot(acc[q], acc[q + 1], acc[q + 2]) || 1; N[base * 3 + q] = acc[q] / l; N[base * 3 + q + 1] = acc[q + 1] / l; N[base * 3 + q + 2] = acc[q + 2] / l; } }
  /** GeoBuilder で作った部品を足す */
  extra(b, part, ctr, kz = 0) { const o = this.p.length / 3; for (let q = 0; q < b.n; q++) { this.p.push(b.pos[q * 3], b.pos[q * 3 + 1], b.pos[q * 3 + 2]); this.n.push(b.nor[q * 3], b.nor[q * 3 + 1], b.nor[q * 3 + 2]); const e = Math.floor(q / 24) * 24, yc = part === 6 ? (Math.max(...b.pos.slice(e * 3, e * 3 + 72).filter((_, i) => i % 3 === 1)) - 0.0825) : 0, f = b.pos[q * 3 + 2] > 0 ? 1 : -1; this.k.push(part, part === 6 ? b.pos[q * 3] / 0.33 * f + 0.5 : 0, part === 6 ? (b.pos[q * 3 + 1] - yc) / 0.165 + 0.5 : 0, kz); this.c.push(...(ctr || [0, 0, 0])); this.col.push(b.col[q * 3], b.col[q * 3 + 1], b.col[q * 3 + 2]); } for (const i of b.idx) this.i.push(o + i); }
  build() { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.p, 3); f('normal', this.n, 3); f('aK', this.k, 4); f('aC', this.c, 3); f('color', this.col, 3); g.setIndex(this.i); return g; }
}

function shell(G, P, lo, type_) {
  const z0 = P.cab ? P.cab[0] : -P.L / 2, z1 = P.cab ? P.cab[1] : P.L / 2, N = lo ? 26 : 64, Z = [];
  for (let i = 0; i <= N; i++) { const t = i / N; Z.push(z0 + (z1 - z0) * (t + 0.105 * -Math.sin(t * 2 * Math.PI))); } // 端を細かく
  const kl = lo ? 3 : 7, kg = lo ? 2 : 6, ka = lo ? 1 : 4, kr = lo ? 3 : 7, nv = kl + kg + ka + kr, rf = P.rend[0], rr = P.rend[1], ym = 0.56;
  const sec = z => {
    const df = z1 - z, dr = z - z0, tf = Math.min(1, df / rf), tr = Math.min(1, dr / rr), pf = 1 - Math.pow(1 - tf, 2.6), pr = 1 - Math.pow(1 - tr, 2.6), pl = (0.86 + 0.14 * pf) * (P.cab ? 1 : 0.90 + 0.10 * pr), cf = Math.min(1, df / 0.07), cr = Math.min(1, dr / 0.06), cc = Math.sqrt(1 - (1 - cf) ** 2) * (P.cab ? 1 : Math.sqrt(1 - (1 - cr) ** 2));
    const hw = P.W / 2 * pl, t = (z - z0) / (z1 - z0), tp = pch(P.top, z), yt = ym + (tp - ym) * (0.72 + 0.28 * cc), yb = P.sill - 0.06 + (ym - P.sill) * (1 - cc) * 0.10 + (P.cab ? 0 : 0.05 * (1 - Math.min(1, dr / 0.5))), rc = P.bus ? 0.16 : 0.075, belt = P.belt[0] + (P.belt[1] - P.belt[0]) * t, ys = Math.min(belt, yt - rc), xs = hw * (0.86 + 0.14 * cc), pts = [];
    const lean = P.lean, x0 = xs * 0.972;
    for (let k = 0; k <= kl; k++) { const v = k / kl, q = v < 0.5 ? 0.93 + 0.07 * Math.sin(v * Math.PI) : 1 - 0.028 * Math.pow((v - 0.5) * 2, 2.2); pts.push([xs * q, yb + (ys - yb) * v, v]); }
    const h = Math.max(0, yt - rc - ys), xe = x0 - h * lean * 1.12;
    for (let k = 1; k <= kg; k++) { const w = k / kg; pts.push([x0 - h * lean * (w * 0.86 + 0.26 * w * w), ys + h * w, 1 + w]); }
    const crown = 0.028 + 0.03 * P.W * 0.4, xi = xe - rc * 0.95; for (let k = 1; k <= ka; k++) { const a = k / ka * Math.PI / 2; pts.push([xi + rc * 0.95 * Math.cos(a), ys + h + (yt - crown - ys - h) * Math.sin(a), 2 + k / ka]); }
    for (let k = 1; k <= kr; k++) { const x = xi * (1 - k / kr); pts.push([x, yt - crown * (x / xi) ** 2, 3 + k / kr]); }
    return { pts, yt, z };
  };
  const S = Z.map(sec), hw0 = P.W / 2, bowF = P.bus || type_ === 'truck' ? 0.05 : 0.15, bowR = P.cab ? 0 : 0.08; let skip = P.cut;
  // 弓なり: 端に近いほど、横へ行くにつれて引っこむ。面の高さによる段（バンパーのふくらみと、下の口のくぼみ）も付ける
  const warp = (x, y, z) => { const a = Math.min(1, Math.abs(x) / hw0), f = Math.max(0, 1 - (z1 - z) / 0.62), b = Math.max(0, 1 - (z - z0) / 0.5), e = Math.max(0, 1 - (z1 - z) / 0.16), e2 = Math.max(0, 1 - (z - z0) / 0.16); return z - bowF * f * f * Math.pow(a, 2.4) + bowR * b * b * Math.pow(a, 2.4) + (P.cab ? 0 : 0.028 * e * (Math.exp(-(((y - 0.5) / 0.09) ** 2)) - 1.3 * Math.exp(-(((y - P.lo[0] - 0.05) / 0.09) ** 2))) - 0.026 * e2 * Math.exp(-(((y - 0.52) / 0.1) ** 2))); };
  for (const s of [1, -1]) {
    G.grid(N, nv, (u, v) => { const a = S[u], q = a.pts[v]; let x = q[0], y = q[1], k = q[2]; if (skip && a.z > skip[0] && a.z < skip[1] && k > 3) y = 0.42; G.vert(x * s, y, warp(x, y, a.z), 0, k, a.yt, 0); }, s < 0);
    for (const e of [0, N]) { const a = S[e], m = kl + kg + ka, nu = lo ? 3 : 8; // 前とうしろの面も、細かい網で丸みを付ける
      G.grid(m, nu, (u, v) => { const q = a.pts[u], x = q[0] * v / nu, xi = a.pts[m][0], y = u === m ? a.yt - (a.yt - q[1]) * (v / nu) ** 2 : q[1]; G.vert(x * s, y, warp(x, y, a.z), 0, Math.min(q[2], 3.5), a.yt, 1); }, (s > 0) !== (e > 0)); }
  }
}
function wheel(G, x, r, z, w, lo, sp) {
  const seg = lo ? 12 : 28, s = Math.sign(x), prof = lo ? [[0.62, 0.5], [0.97, 0.46], [1, 0.2], [1, -0.3], [0.9, -0.5]] : [[0.655, 0.44], [0.70, 0.49], [0.86, 0.52], [0.96, 0.46], [0.995, 0.34], [1, 0.1], [1, -0.1], [0.995, -0.34], [0.9, -0.5]], c = [x, r, z];
  G.grid(seg, prof.length - 1, (u, v) => { const a = u / seg * Math.PI * 2, q = prof[v]; G.vert(x + s * q[1] * w, r + Math.cos(a) * r * q[0], z + Math.sin(a) * r * q[0], 1, q[0], 0, 0, c); }, s > 0);
  const deep = !lo && sp, rim = lo ? [[0.66, 0.42], [0, 0.30]] : deep ? [[0.665, 0.47], [0.645, 0.49], [0.625, 0.47], [0.60, 0.40], [0.585, 0.06], [0.42, 0.04], [0.40, 0.10], [0.2, 0.10], [0.17, 0.16], [0, 0.16]] : [[0.665, 0.45], [0.63, 0.455], [0.60, 0.36], [0.35, 0.30], [0.16, 0.34], [0, 0.35]];
  G.grid(seg, rim.length - 1, (u, v) => { const a = u / seg * Math.PI * 2, q = rim[v]; G.vert(x + s * q[1] * w, r + Math.cos(a) * r * q[0], z + Math.sin(a) * r * q[0], 2, q[0], 0, deep ? 1 : 0, c); }, s > 0);
  if (deep) { const h = new GeoBuilder(), tw = sp > 20, n = sp % 20; for (let i = 0; i < n; i++) for (const o of tw ? [-0.105, 0.105] : [0]) { const a = i / n * Math.PI * 2 + o, m = r * 0.355, L = r * 0.50, wd = r * (tw ? 0.085 : n > 6 ? 0.10 : 0.17); h.box(w * 0.13, L, wd, x + s * w * 0.33, r + Math.cos(a) * m, z + Math.sin(a) * m, 0xffffff, 0, a); h.box(w * 0.05, L * 0.9, wd * 0.45, x + s * w * 0.40, r + Math.cos(a) * m, z + Math.sin(a) * m, 0xffffff, 0, a); }
    h.cyl(r * 0.16, r * 0.17, w * 0.16, x + s * w * 0.34, r, z, 0xffffff, 16, 0, 0, Math.PI / 2); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3; h.cyl(r * 0.022, r * 0.022, w * 0.05, x + s * w * 0.43, r + Math.cos(a) * r * 0.105, z + Math.sin(a) * r * 0.105, 0x777777, 6, 0, 0, Math.PI / 2); } G.extra(h, 2, c, 2); }
}
/** スポークの数。20 を足したものは 2 本ずつの組 */
const SPOKE = { sedan: 10, suv: 25, kei: 7, taxi: 9, sport: 25, open: 12, van: 6 };
export function carGeo(type, lo) {
  const P = CARS[type], G = new Parts(), b = new GeoBuilder(), pb = new GeoBuilder(), mb = new GeoBuilder(), pl = new GeoBuilder(), D = 0x141517, hx = P.W / 2; shell(G, P, lo, type);
  const tw = P.bus ? 0.28 : 0.215;
  for (const z of P.wb) for (const s of [-1, 1]) { wheel(G, s * (hx - tw * 0.5 - 0.012), P.r, z, tw, lo, SPOKE[type]);
    if (!lo) { const R = P.r * 1.17, pt = (x, a, q) => [s * x, P.r + Math.sin(a) * R * q, z + Math.cos(a) * R * q]; // 車輪のまわり: 奥まで続く黒い囲いと、ふちの折り返し
      for (const fl of [0, 1]) G.grid(18, 1, (u, v) => { const p = pt(hx - (v ? 0.30 : 0.004), -0.36 + u / 18 * (Math.PI + 0.72), 1); G.vert(...p, 3, 0, 0, 0, null, 0.012, 0.012, 0.013); }, !!fl);
      const a0 = Math.asin(Math.max(0, Math.min(0.3, (P.r - P.sill - 0.02) / R))); const clad = P.clad || type === 'van' || type === 'truck' || type === 'keitruck'; for (const fl of [0, 1]) G.grid(18, 4, (u, v) => { const a = -a0 + u / 18 * (Math.PI + 2 * a0), t = v / 4 * Math.PI, p = pt(hx + Math.sin(t) * (clad ? 0.030 : 0.011) - 0.003, a, 1 + (1 - Math.cos(t)) * (clad ? 0.075 : 0.022)); G.vert(...p, clad ? 3 : 4, 0, 0, 0, null, ...(clad ? [0.03, 0.03, 0.032] : [1, 1, 1])); }, !!fl); } const wb = new GeoBuilder(); wb.cyl(P.r * 1.16, P.r * 1.16, tw * 1.5, s * (hx - tw * 1.35), P.r + 0.02, z, 0x0a0a0b, lo ? 10 : 18, 0, 0, Math.PI / 2); G.extra(wb, 3); }
  const zc = P.cab ? 0 : 0; b.box(P.W * 0.8, 0.12, P.L * 0.9, 0, 0.24 + (P.sill - 0.28), zc, 0x0c0c0d);
  for (const s of [-1, 1]) if (P.sg[1] < 9) { const z = P.cab ? P.cab[1] - 0.42 : P.sg[1] - 0.06, y = P.belt[1] + (P.bus ? 1.1 : 0.1), k = P.bus ? 1.8 : P.cab ? 1.4 : 1; b.box(0.08, 0.03, 0.05, s * (hx + 0.03), y - 0.03, z, D); pb.sphere(1, s * (hx + 0.12), y + 0.02 * k, z, 0xffffff, lo ? 6 : 12, 0.115 * Math.min(k, 1.2), 0.062 * k, 0.065); mb.box(0.15, 0.1 * k, 0.012, s * (hx + 0.12), y + 0.02 * k, z - 0.055, 0xb8c4cc); }
  if (!lo) for (let i = 1; i < 3; i++) { const z = P.door[i]; if (z < -5 || P.bus) continue; const dz = P.door[i - 1]; if (dz - z < 0.5) continue; for (const s of [-1, 1]) pb.box(0.024, 0.026, 0.15, s * (hx - 0.002), P.belt[0] - 0.12, z + 0.17, 0xffffff); }
  if (!lo && !P.bus && type !== 'truck') { // 前の口の枠と桟、霧灯、下のへり、ワイパー、排気管、アンテナ
    const F = P.cab ? P.cab[1] : P.L / 2, B = P.cab ? P.cab[0] : -P.L / 2, top = P.top, zAt = y => { for (let z = F; z > F - 1.2; z -= 0.01) if (pch(top, z) >= y) return z; return F; }, bow = (x, z) => z - 0.15 * Math.max(0, 1 - (F - z) / 0.62) ** 2 * Math.pow(Math.min(1, Math.abs(x) / hx), 2.4);
    const g0 = P.gr[0], g1 = P.gr[1], gw = P.gr[2], seg = 6, chrome = P.gr[3] === 0 ? mb : b, cc = P.gr[3] === 0 ? 0xd2d5d7 : 0x18191b; if (P.gr[3] < 2) { const n = Math.max(3, Math.round((g1 - g0) / 0.038)); for (let k = 0; k <= n; k++) { const y = g0 + (g1 - g0) * k / n, z = zAt(y), ed = k === 0 || k === n; for (let i = 0; i < seg; i++) { const x = -gw + 2 * gw * (i + 0.5) / seg, w = 2 * gw / seg + 0.004, z2 = bow(x, z), dz = bow(x + 0.05, z) - bow(x - 0.05, z); (ed ? chrome : b).box(w, ed ? 0.02 : 0.009, ed ? 0.034 : 0.026, x, y, z2 + 0.008, ed ? cc : 0x2a2b2d, -Math.atan2(dz, 0.1)); } }
      for (const q of [-1, 1]) { const z = (zAt(g0) + zAt(g1)) / 2; chrome.box(0.02, g1 - g0 + 0.02, 0.034 + Math.abs(zAt(g0) - zAt(g1)) * 0.5, q * gw, (g0 + g1) / 2, bow(gw, z) + 0.008, cc); } mb.cyl(0.052, 0.052, 0.022, 0, (g0 + g1) / 2 + 0.01, zAt((g0 + g1) / 2) + 0.028, 0xdfe2e4, 20, Math.PI / 2); b.cyl(0.036, 0.036, 0.024, 0, (g0 + g1) / 2 + 0.01, zAt((g0 + g1) / 2) + 0.030, 0x1b1c1e, 16, Math.PI / 2); }
    const l0 = P.lo[0], l1 = P.lo[1], lw = P.lo[2]; if (!P.cab) { for (let k = 1; k < 4; k++) for (let i = 0; i < seg; i++) { const x = -lw + 2 * lw * (i + 0.5) / seg; b.box(2 * lw / seg + 0.004, 0.012, 0.03, x, l0 + (l1 - l0) * k / 4, bow(x, F) - 0.022, 0x26272a); }
      for (const q of [-1, 1]) { const x = q * (hx * 0.72), z = bow(x, F) - 0.018; mb.cyl(0.042, 0.046, 0.03, x, (l0 + l1) / 2 + 0.02, z + 0.012, 0xc8ccce, 14, Math.PI / 2); b.cyl(0.055, 0.055, 0.02, x, (l0 + l1) / 2 + 0.02, z + 0.004, 0x141517, 14, Math.PI / 2); }
      for (let i = 0; i < 8; i++) { const x = -hx * 0.78 + hx * 1.56 * (i + 0.5) / 8, d = bow(x + 0.05, F) - bow(x - 0.05, F); b.box(hx * 1.56 / 8 + 0.01, 0.03, 0.09, x, P.sill - 0.05, bow(x, F) - 0.05, 0x101113, -Math.atan2(d, 0.1)); }
      mb.cyl(0.032, 0.032, 0.12, -hx * 0.62, P.sill - 0.01, B + 0.05, 0x8d9093, 12, Math.PI / 2); for (const q of [-1, 1]) b.box(0.16, 0.045, 0.015, q * hx * 0.72, P.sill + 0.16, B + 0.012, 0x7a0f10); b.box(P.W * 0.62, 0.09, 0.05, 0, P.sill + 0.0, B + 0.03, 0x141517); }
    if (P.ws[1] < 9) { const z = P.ws[1] - 0.03, y = pch(top, z); for (const q of [-1, 0]) b.box(0.62, 0.012, 0.016, q * 0.66 + 0.28, y + 0.022 - Math.abs(q + 0.5) * 0.006, z + 0.03, 0x0d0e0f, 0.05); b.box(P.W * 0.72, 0.012, 0.09, 0, y - 0.004, z + 0.075, 0x141517); }
    if (P.top.length > 9 && !P.cab && !P.cut) { const z = P.rw[1] + 0.12, y = pch(top, z); pb.box(0.035, 0.05, 0.13, 0, y + 0.012, z, 0xffffff); } if (type === 'suv' || type === 'van') for (const q of [-1, 1]) { mb.box(0.03, 0.028, 1.7, q * P.W * 0.34, P.H + 0.018, -0.75, 0x9ea2a5); for (const k of [-1.5, -0.1]) b.box(0.03, 0.05, 0.07, q * P.W * 0.34, P.H - 0.012, k, 0x1b1c1e); }
  }
  const zf = P.cab ? P.cab[1] : P.L / 2, yp = P.bus ? 0.55 : P.cab ? 0.58 : 0.42; pl.box(0.33, 0.165, 0.014, 0, type === 'sport' ? 0.36 : yp, zf + (type === 'sport' ? 0.075 : 0.012), 0xffffff); pl.box(0.33, 0.165, 0.014, 0, P.cab ? 0.6 : P.tl[0] - (P.bus ? 0.3 : 0.17), -P.L / 2 - 0.012, 0xffffff);
  if (P.sign) { const t = new GeoBuilder(); t.box(0.5, 0.13, 0.15, 0, P.H + 0.075, 0.05, 0xffffff); G.extra(t, 7); }
  if (type === 'keitruck') { pb.box(1.42, 0.28, 0.035, 0, 0.98, -1.63, 0xffffff); for (const s of [-1, 1]) { pb.box(0.035, 0.28, 1.96, s * 0.7, 0.98, -0.66, 0xffffff); for (let k = 0; k < 4; k++) pb.box(0.05, 0.28, 0.04, s * 0.71, 0.98, -1.55 + k * 0.58, 0xe8e8e4); b.box(0.2, 0.1, 0.03, s * 0.56, 0.68, -1.645, 0x8a1010); } b.box(1.4, 0.05, 1.98, 0, 0.84, -0.66, 0x7c7d78); b.box(0.8, 0.2, 1.9, 0, 0.6, -0.6, 0x17181a); for (const s of [-1, 1]) b.box(0.03, 0.6, 0.03, s * 0.66, 1.42, 0.3, 0x222325); b.box(1.34, 0.03, 0.03, 0, 1.7, 0.3, 0x222325); }
  if (type === 'truck') { pb.box(2.0, 1.95, 4.4, 0, 1.86, -0.86, 0xffffff); b.box(0.9, 0.24, 4.6, 0, 0.68, -0.7, 0x17181a); for (const s of [-1, 1]) { mb.box(0.03, 0.05, 4.4, s * 1.005, 0.92, -0.86, 0xbfc3c6); mb.box(0.03, 0.05, 4.4, s * 1.005, 2.82, -0.86, 0xbfc3c6); b.box(0.24, 0.12, 0.03, s * 0.8, 0.66, -3.09, 0x8a1010); mb.box(0.05, 1.8, 0.05, s * 0.98, 1.86, -3.07, 0xbfc3c6); } b.box(0.02, 1.8, 0.02, 0, 1.86, -3.07, 0x303234); }
  if (type === 'open') { // 屋根なし: いす・ハンドル・風よけ
    b.box(1.3, 0.08, 1.5, 0, 0.44, -0.2, 0x3a2a20); const own = new GeoBuilder(); for (const s of [-1, 1]) { const q = s < 0 ? own : b; q.box(0.5, 0.16, 0.52, s * 0.36, 0.52, -0.22, 0xe6d6b8); q.box(0.5, 0.52, 0.15, s * 0.36, 0.82, -0.56, 0xe6d6b8, 0, -0.18); mb.box(0.035, 0.36, 0.035, s * 0.7, 1.08, 0.4, 0xc4c8cb, 0, -0.55); } mb.box(1.36, 0.03, 0.03, 0, 1.245, 0.3, 0xc4c8cb); b.box(1.36, 0.2, 0.28, 0, 0.82, 0.42, 0x3a2a20); b.box(1.42, 0.08, 0.42, 0, 0.93, -0.86, 0x2a201a); const g = new THREE.TorusGeometry(0.17, 0.018, 8, 22); own.add(g, own.mat(-0.36, 0.92, 0.2, 0.32, 0, 0), 0x2a2a2c); G.extra(own, 3, null, 9); }
  if (P.bus) { b.box(2.0, 0.16, 2.6, 0, 3.05, -1.6, 0xd8dad8); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) b.box(0.42, 0.5, 0.44, s * 0.82, 1.2, -4 + k * 1.05, 0x35507c); }
  G.extra(b, 3); G.extra(pb, 4); G.extra(mb, 5); G.extra(pl, 6); return G.build();
}

const V_HEAD = 'attribute vec4 aK; attribute vec3 aC; attribute vec4 iS, iT; attribute vec3 iC; varying vec4 vK, vS, vT; varying vec3 vL, vC3_, vCd, vA; \n';
const ROT = `if (aK.x > 0.5 && aK.x < 2.5) { float sp_ = iS.x, st_ = aC.z > 0.0 ? iS.y : 0.0; float c1 = cos(sp_), s1 = sin(sp_), c2 = cos(st_), s2 = sin(st_); `;
const HEAD = `
varying vec4 vK, vS, vT; varying vec3 vL, vC3_, vCd, vA; uniform sampler2D tPl; uniform vec4 pil, dor, hl, tl, gr, wsw; uniform vec4 sgb; uniform vec4 dim; uniform vec3 lo_; uniform vec4 whl; uniform float uBus, uGl, uClad, uYel;
float cR, cM, gls; vec3 cE; float ln(float d, float w){ float f = fwidth(d) + 1e-5; return 1.0 - smoothstep(w, w + f * 1.2, abs(d)); }
float bx2(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float cv(float d){ return clamp(0.5 - d / (fwidth(d) + 1e-5), 0.0, 1.0); }
`;
const COLOR = `
  cR = 0.5; cM = 0.0; gls = 0.0; cE = vec3(0.0); vec3 col = vCd; float part = floor(vK.x + 0.5), z = vL.z, y = vL.y, ax = abs(vL.x), hwd = dim.x * 0.5, zF = dim.z, zR = dim.w; float sd_ = vT.x; vec3 V_ = normalize(vWP - cameraPosition);
  { bool sL_ = mod(floor(vT.w * 0.5 + 0.25), 2.0) > 0.5, sR_ = vT.w > 3.5; if (vT.w > 0.5 && part > 2.5 && part < 3.5 && vK.w > 8.5) discard; // 運転席は、くま用の道具と入れかえる
    if ((vL.x > 0.0 ? sL_ : sR_) && z > dor.y && z < dor.x && y > dim.y + 0.05 && (part < 0.5 ? vK.y < 2.95 && (sgb.x > 8.0 || y < vK.z - 0.10) : part > 2.5 && part < 5.5 && ax > hwd - 0.07 && y < sgb.z + 0.45)) discard; } // 開いているドアの口は、本当にあける
  if (part < 0.5 || (part > 3.5 && part < 4.5)) { col = part > 1.0 ? vCd * vC3_ : vC3_; cR = 0.24; cM = 0.28; }
  if (part < 0.5) {
    for (int i = 0; i < 2; i++) { vec2 q = vec2(z - (i == 0 ? whl.x : whl.y), y - whl.z); if (length(q) < whl.z * 1.17 && ax > hwd * 0.62 && y < whl.z * 2.25) discard; }
    float k = vK.y, yt = vK.z, belt = mix(sgb.z, sgb.w, clamp((z - zR) / (zF - zR), 0.0, 1.0)), black = 0.0, seam = 0.0;
    // 横の窓
    float d1 = max(max(belt + 0.035 - y, y - yt + (uBus > 0.5 ? 0.42 : 0.095)), max(sgb.x - z + (y - belt) * 0.35, z - sgb.y + (y - belt) * 0.25)); d1 = k > 0.99 && k < 2.6 ? d1 : 1.0;
    float pw = 1.0; if (uBus > 0.5) { pw = abs(fract((z + 0.1) / pil.x) - 0.5) * pil.x; pw = pil.x * 0.5 - pw; } else { pw = min(min(abs(z - pil.x), abs(z - pil.y)), min(abs(z - pil.z), abs(z - pil.w))); }
    float win = d1 < 1.0 ? cv(d1) : 0.0; black = d1 < 1.0 ? cv(d1 - 0.022) : 0.0; gls = win * smoothstep(0.034, 0.040, pw);
    // 前とうしろの窓
    if (k > 1.6) { float edge = k < 3.0 ? 0.0 : 1.0; float d2 = max(wsw.x - z, z - wsw.y), d3 = max(wsw.z - z, z - wsw.w); float side = (k < 3.0 ? (k - 2.0) * 0.06 : 0.06 + (k - 3.0) * 0.5) - 0.05; if (uBus > 0.5) side = 0.1; float w2 = cv(max(d2, -side)), w3 = cv(max(d3, -side)); float a2 = cv(max(d2 + 0.035, -side + 0.035)), a3 = cv(max(d3 + 0.03, -side + 0.03)); if (uBus > 0.5) { a2 *= step(1.25, y) * step(y, 2.45); w2 *= step(1.2, y); w3 *= step(1.7, y); a3 *= step(1.75, y) * step(y, 2.6); } black = max(black, max(w2, w3)); gls = max(gls, max(a2, a3)); }
    // すき間の線
    if (k < 1.02 && y > dim.y + 0.05) { seam = max(max(ln(z - dor.x - (belt - y) * 0.10, 0.0035), ln(z - dor.y, 0.0035)), max(ln(z - dor.z - (y < belt - 0.3 ? (belt - 0.3 - y) * 0.35 : 0.0), 0.0035), ln(z - dor.w, 0.0035))); seam *= step(y, belt + 0.01); if (y < dim.y + 0.07) seam = max(seam, 0.0); }
    if (k > 2.5) { seam = max(seam, step(wsw.y, z) * step(z, zF - 0.24) * ln(ax - hwd * (0.86 - (z - wsw.y) * 0.05), 0.0035)); seam = max(seam, step(ax, hwd * 0.86) * ln(z - zF + 0.24, 0.0035)); seam = max(seam, step(zR + 0.1, z) * step(z, wsw.z) * ln(ax - hwd * 0.74, 0.0035)); }
    if (uBus < 0.5) { float yb_ = dim.y + 0.30; seam = max(seam, ln(y - yb_, 0.0035) * step(z, zR + 0.42) * step(z, whl.y - whl.z * 1.17)); seam = max(seam, ln(y - yb_ - 0.02, 0.003) * step(whl.x + whl.z * 1.17, z) * step(hwd * gr.z / hwd + 0.05, ax) * step(z, zF - 0.02)); } // バンパーの合わせ目
    // 下まわり
    float low = cv(y - dim.y - 0.045); if (uClad > 0.5) { for (int i = 0; i < 2; i++) { float w_ = length(vec2(z - (i == 0 ? whl.x : whl.y), y - whl.z)); low = max(low, cv(w_ - whl.z * 1.17 - 0.055)); } low = max(low, cv(y - dim.y - 0.12)); }
    col = mix(col, vec3(0.018), low); cR = mix(cR, 0.7, low); cM *= 1.0 - low;
    if (uBus > 0.5) { float st = cv(abs(y - 1.05) - 0.13); col = mix(vec3(0.80, 0.80, 0.76), col, max(st, step(y, 0.62))); float dr = 0.0; if (vL.x < 0.0 && k < 2.4) { vec2 q1 = vec2(z - (dor.x + dor.y) * 0.5, y - 1.42), q2 = vec2(z - (dor.z + dor.w) * 0.5, y - 1.42); float w_ = min(bx2(q1, vec2(0.58, 1.0), 0.05), bx2(q2, vec2(0.6, 1.0), 0.05)); dr = cv(w_); float in1 = min(bx2(vec2(abs(q1.x) - 0.29, q1.y), vec2(0.25, 0.92), 0.04), bx2(vec2(abs(q2.x) - 0.3, q2.y), vec2(0.26, 0.92), 0.04)); black = mix(black, 1.0, dr); gls = mix(gls, cv(in1), dr); } }
    // 前の顔
    if (z > zF - hl.w - 0.1 && k < 3.99) { float fr = smoothstep(zF - 0.30, zF - 0.12, z); vec2 p = vec2(ax, y);
      float dg = bx2(p - vec2(0.0, (gr.x + gr.y) * 0.5), vec2(gr.z, (gr.y - gr.x) * 0.5), 0.03); float g_ = cv(dg) * step(zF - 0.2, z); float bars = gr.w < 0.5 ? step(0.35, fract(y * 34.0)) : gr.w < 1.5 ? step(0.28, fract((ax + y) * 26.0)) * step(0.28, fract((ax - y) * 26.0)) : 1.0;
      vec3 gc = mix(vec3(0.35), vec3(0.008), bars); col = mix(col, gc, g_); cR = mix(cR, 0.35, g_); cM = mix(cM, 0.6 * (1.0 - bars), g_); float rim_ = cv(abs(dg) - 0.007) * step(zF - 0.2, z); col = mix(col, vec3(0.62), rim_); cM = mix(cM, 0.9, rim_); cR = mix(cR, 0.16, rim_);
      float dl = bx2(p - vec2(0.0, (lo_.x + lo_.y) * 0.5), vec2(lo_.z, (lo_.y - lo_.x) * 0.5), 0.04), l_ = cv(dl) * step(zF - 0.25, z); col = mix(col, vec3(0.012), l_); cR = mix(cR, 0.6, l_); cM *= 1.0 - l_;
      float t_ = clamp((ax - hl.z * hwd * 1.2) / (hwd * 0.5), 0.0, 1.0); vec2 q = vec2(ax - hwd * (hl.z + 1.0) * 0.5 - 0.03, y - hl.x - t_ * 0.045); float dh = bx2(q, vec2(hwd * (1.0 - hl.z) * 0.5 + 0.03, hl.y * (1.0 - 0.35 * t_)), hl.y * 0.6); dh = max(dh, zF - hl.w - z); float h_ = cv(dh);
      if (h_ > 0.0 && k < 3.6) { // 透明なカバーの奥に、暗いめっきの箱と、丸いレンズ 2 つ、外側に橙の反射板
        vec3 dv = normalize(vA); float pr_ = 0.05 / max(abs(dv.z), 0.35); vec2 in_ = vec2(ax + dv.x * sign(vL.x) * pr_, y + dv.y * pr_); // 奥行きのぶん、ずれて見える
        float cx_ = (in_.x - hl.z * hwd - 0.01) / (hl.y * 2.1), id_ = floor(cx_); vec2 c_ = vec2(fract(cx_) - 0.5, (in_.y - hl.x - t_ * 0.045) / (hl.y * 2.1)); float rr = length(c_), two = step(-0.5, id_) * step(id_, 1.5), out_ = step(1.5, id_);
        vec3 box_ = vec3(0.045, 0.047, 0.05) + vec3(0.10) * smoothstep(0.4, -0.5, c_.y) * smoothstep(0.48, 0.36, rr), lens = vec3(0.05, 0.06, 0.075) + vec3(0.55, 0.60, 0.66) * smoothstep(0.13, 0.0, length(c_ - vec2(-0.08, 0.10))) + vec3(0.18) * smoothstep(0.10, 0.26, rr) * smoothstep(0.1, -0.25, c_.y);
        vec3 ref = mix(box_, vec3(0.50, 0.51, 0.53), two * smoothstep(0.045, 0.02, abs(rr - 0.31))); ref = mix(ref, lens, two * smoothstep(0.29, 0.265, rr)); ref = mix(ref, vec3(0.42, 0.15, 0.03) * (0.6 + 0.4 * step(0.5, fract(in_.x * 90.0))), out_ * 0.75);
        float drl = cv(abs(dh + 0.012) - 0.0028) * smoothstep(0.0, -hl.y * 0.5, y - hl.x - t_ * 0.045), rim_ = smoothstep(-0.007, -0.001, dh); ref *= 1.0 - 0.8 * rim_; if (two < 0.5) rr = 1.0;
        col = mix(col, ref, h_); cR = mix(cR, 0.05, h_); cM = mix(cM, 0.15, h_); float amb = (vL.x > 0.0 ? vT.y : vT.z); cE += h_ * (vec3(1.0, 0.95, 0.86) * (drl * (0.22 + 1.8 * vS.w) + smoothstep(0.30, 0.05, rr) * vS.w * 5.0) + vec3(1.0, 0.42, 0.05) * amb * 3.0 * (1.0 - smoothstep(0.0, 0.02, abs(dh + 0.03)))); gls *= 1.0 - h_; black *= 1.0 - h_; } }
    if (z < zR + tl.w + 0.05 && k < 3.9) { vec2 q = vec2(ax - hwd * (tl.z + 1.0) * 0.5 - 0.03, y - tl.x); float dt_ = max(bx2(q, vec2(hwd * (1.0 - tl.z) * 0.5 + 0.03, tl.y), 0.03), z - zR - tl.w), h_ = cv(dt_); if (h_ > 0.0) { float strip = cv(abs(dt_ + 0.022) - 0.008), am = cv(abs(q.y) - tl.y * 0.28) * step(hwd * 0.7, ax); float amb = vL.x > 0.0 ? vT.y : vT.z; col = mix(col, mix(vec3(0.20, 0.006, 0.008), vec3(0.5, 0.5, 0.5), am * 0.5), h_); cR = mix(cR, 0.07, h_); cM = mix(cM, 0.0, h_); cE += h_ * (vec3(1.0, 0.03, 0.02) * (strip * (vS.w * 1.3 + vS.z * 3.0) + vS.z * 1.1 * (1.0 - am) + 0.012) + vec3(1.0, 0.36, 0.03) * am * amb * 3.2); gls *= 1.0 - h_; black *= 1.0 - h_; } }
    col = mix(col, vec3(0.012), black); cR = mix(cR, 0.16, black); cM = mix(cM, 0.0, black); col *= 1.0 - seam * 0.9; cM *= 1.0 - seam;
    if (gls > 0.02) { if (uGl > 0.5 && vT.w > 0.5 && gls > 0.5) discard;
      vec3 d_ = normalize(vA), o_ = vL; vec3 inn = vec3(0.012); float zs = sgb.y - 1.2; // 車の中: いすの頭と、向こうの窓のあかり
      float t1 = abs(d_.x) > 1e-3 ? ((d_.x > 0.0 ? hwd * 0.86 : -hwd * 0.86) - o_.x) / d_.x : 99.0; vec3 e_ = o_ + d_ * t1; if (t1 > 0.0 && t1 < 5.0 && e_.y > belt + 0.05 && e_.y < yt - 0.1 && e_.z > sgb.x && e_.z < sgb.y) inn = vec3(0.10, 0.12, 0.13) * uDay + uNight * vec3(0.02, 0.018, 0.013);
      for (int i = 0; i < 2; i++) { float zz = zs - float(i) * 0.9; float t2 = (zz - o_.z) / (abs(d_.z) < 1e-3 ? 1e-3 : d_.z); vec3 h_ = o_ + d_ * t2; if (t2 > 0.0 && t2 < 4.0) { vec2 s_ = vec2(abs(h_.x) - hwd * 0.42, h_.y - belt); if (bx2(s_ - vec2(0.0, 0.10), vec2(0.13, 0.09), 0.06) < 0.0 || bx2(s_ + vec2(0.0, 0.2), vec2(0.25, 0.2), 0.08) < 0.0) inn = vec3(0.022); } }
      col = mix(col, inn * 0.5, gls); cE += inn * gls * 0.35; cR = mix(cR, 0.03, gls); cM = mix(cM, 0.0, gls);
      vec3 R_ = reflect(V_, normalize(vWN)); float fr_ = 0.05 + 0.95 * pow(1.0 - abs(dot(V_, normalize(vWN))), 5.0); float az = atan(R_.x, R_.z) * 6.0 + vWP.x * 0.03 + vWP.z * 0.02; float sk = 0.12 + 0.42 * h21(vec2(floor(az), 3.0)); float b_ = smoothstep(sk + 0.02, sk - 0.02, R_.y) * smoothstep(-0.05, 0.03, R_.y); vec3 bc = vec3(0.10 + 0.24 * h21(vec2(floor(az), 9.0))) * uDay; cE += gls * b_ * bc * max(fr_, 0.10) * 1.6; cE += gls * b_ * uNight * step(0.72, h21(floor(vec2(az * 9.0, R_.y * 60.0)))) * vec3(0.5, 0.36, 0.2) * fr_ * 0.6; }
    float dust = texture2D(tM, vec2(z, y) / 2.1).r; col = mix(col, vec3(0.16, 0.145, 0.12), smoothstep(dim.y + 0.32, dim.y - 0.05, y) * 0.28 * dust * (1.0 - gls)); cR += smoothstep(dim.y + 0.35, dim.y, y) * 0.25 * (1.0 - gls);
  } else if (part > 1.5 && part < 2.5 && vK.w > 0.5) { if (vK.w > 1.5) { col = vCd * (sd_ < 0.8 ? vec3(0.60, 0.61, 0.62) : vec3(0.05)); cR = 0.24; cM = 0.9; } else if (vK.y > 0.60) { col = sd_ < 0.8 ? vec3(0.60) : vec3(0.07); cR = 0.22; cM = 0.9; } else if (vK.y > 0.18 && vK.y < 0.43) { col = vec3(0.30, 0.29, 0.28) * (0.85 + 0.15 * sin(vK.y * 900.0)); cR = 0.34; cM = 0.85; } else { col = vec3(0.022); cR = 0.8; } // 奥のブレーキの円板
  } else if (part < 1.5) { float a_ = atan(vL.y - vA.y, vL.z - vA.z); float tr = vK.y > 0.97 ? step(0.25, fract(a_ * 14.0 + abs(vL.x) * 18.0)) * step(0.18, fract(abs(vL.x) * 24.0)) : 1.0; col = vec3(0.022) * (0.55 + 0.45 * tr); if (vK.y < 0.9 && vK.y > 0.74) col *= 1.0 + 0.5 * step(0.55, fract(a_ * 5.0)); cR = 0.88; }
  else if (part < 2.5) { float a_ = atan(vL.y - vA.y, vL.z - vA.z), n_ = sd_ < 0.3 ? 5.0 : sd_ < 0.65 ? 10.0 : 7.0, w_ = abs(fract(a_ / 6.28318 * n_ + 0.5) - 0.5) / n_ * 6.28318 * vK.y; float sp = max(cv(w_ - (0.060 + 0.05 * (0.62 - vK.y))), max(cv(vK.y - 0.17), cv(0.595 - vK.y))); col = mix(vec3(0.02), mix(vec3(0.62, 0.63, 0.64), vec3(0.06), step(0.8, sd_)), sp); cR = mix(0.7, 0.26, sp); cM = 0.85 * sp; if (vK.y < 0.075) { col = vec3(0.05); } }
  else if (part > 2.5 && part < 3.5 && z < 0.0 && vCd.r > 0.2 && vCd.g < 0.012) { float o_ = step(0.0, ax - hwd * 0.72 + 0.04); cE += vec3(1.0, 0.03, 0.02) * (0.1 * vS.w + 0.9 * vS.z) * (1.0 - o_) + vec3(1.0, 0.36, 0.03) * o_ * (vL.x > 0.0 ? vT.y : vT.z) * 3.0; }
  else if (part > 4.5 && part < 5.5) { cR = 0.12; cM = 0.95; }
  else if (part > 5.5 && part < 6.5) { vec2 u_ = vec2(vK.y * 0.5 + 0.5 * step(0.5, fract(sd_ * 7.0)), vK.z); col = uYel > 0.5 ? vec3(0.9, 0.68, 0.05) : vec3(0.82); vec4 pt = texture2D(tPl, u_); col = mix(col, uYel > 0.5 ? vec3(0.02) : vec3(0.02, 0.14, 0.07), pt.r); cR = 0.4; cE += col * vS.w * 0.25 * step(z, 0.0); }
  else if (part > 6.5) { col = vec3(0.85, 0.82, 0.7); cE += vec3(1.0, 0.86, 0.55) * (0.15 + 1.3 * vS.w) * step(0.04, abs(fract(vL.x * 6.0) - 0.5)); cR = 0.4; }
  diffuseColor.rgb = col * (1.0 - uWet * 0.1);`;

let plate = null;
export function carMaterial(D, type, clear) {
  if (!plate) plate = canvasTex((() => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#fff'; g.textAlign = 'center'; [['下町 530', 'く', '20-26'], ['山手 311', 'ま', '・8-15']].forEach((t, i) => { const x = i * 256; g.font = 'bold 34px sans-serif'; g.fillText(t[0], x + 128, 38); g.font = 'bold 34px sans-serif'; g.fillText(t[1], x + 30, 92); g.font = 'bold 72px sans-serif'; g.fillText(t[2], x + 148, 110, 200); }); return c; })(), false);
  const P = CARS[type], v4 = (...a) => ({ value: new THREE.Vector4(...a) }), zF = P.cab ? P.cab[1] : P.L / 2, zR = P.cab ? P.cab[0] : -P.L / 2;
  const U = { tPl: { value: plate }, tM: D.u.macro, pil: v4(...P.pil), dor: v4(...P.door), hl: v4(...P.hl), tl: v4(...P.tl), gr: v4(...P.gr), wsw: v4(...P.ws, ...P.rw), sgb: v4(...P.sg, ...P.belt), dim: v4(P.W, P.sill, zF, zR), lo_: { value: new THREE.Vector3(...P.lo) }, whl: v4(P.wb[0], P.wb[1], P.r, 0), uBus: { value: P.bus ? 1 : 0 }, uGl: { value: 1 }, uClad: { value: P.clad ? 1 : 0 }, uYel: { value: P.yplate ? 1 : 0 } };
  const m = patched({ vertexColors: true, roughness: 0.3, metalness: 0, ...(clear ? { transparent: true, depthWrite: false } : {}) }, U, {
    vhead: V_HEAD, vnormal: ROT + 'vec3 o = objectNormal; o = vec3(o.x, o.y * c1 - o.z * s1, o.y * s1 + o.z * c1); objectNormal = vec3(o.x * c2 + o.z * s2, o.y, -o.x * s2 + o.z * c2); }',
    vertex: `vK = aK; vS = iS; vT = iT; vC3_ = iC; vCd = color; vL = position; vA = aC;
      ${ROT} vec3 o = position - aC; o = vec3(o.x, o.y * c1 - o.z * s1, o.y * s1 + o.z * c1); transformed = aC + vec3(o.x * c2 + o.z * s2, o.y, -o.x * s2 + o.z * c2); }
      if (aK.x < 0.5) { mat4 M_ = modelMatrix * instanceMatrix; vA = transpose(mat3(M_)) * ((M_ * vec4(position, 1.0)).xyz - cameraPosition); }`,
    head: 'uniform sampler2D tM;\n' + HEAD, color: COLOR + (clear ? ' if (gls < 0.5) discard; diffuseColor = vec4(vec3(0.0), 0.16); cR = 0.02;' : ''), rough: 'roughnessFactor = clamp(cR, 0.03, 1.0);', metal: 'metalnessFactor = cM;', emissive: 'totalEmissiveRadiance += cE;',
  }, 'carb' + (clear ? 'c' : ''));
  if (clear) m.onBeforeCompile = (f => sh => { f(sh); sh.uniforms.uGl = { value: 0 }; })(m.onBeforeCompile);
  return m;
}
export { V_HEAD };
