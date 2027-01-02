// 歩いて近づいた建物にだけ付ける、細かい部材。壁を 12m ごとに区切り、目から約 20m までの所を、少しずつ作っては片づける
//  ・窓の枠と召し合わせ、クレセント錠、ねじ、パッキン ・ドアの丁番、錠、蹴り板、押す札、営業時間 ・集合ポスト、インターホン、表札、街区の札
//  ・電線管とサドル、換気フード、点検口、メーターの目もり ・シャッターの羽根
import * as THREE from 'three';
import { FineBuilder, GeoBuilder } from './gfx.js';
import { groundY, hash2 } from './field.js';
import { SHOPS } from './textures.js';
import { plainMaterial } from './surface.js';
import { nearOnly } from './far.js';
import { labelMaterial, stick } from './labels.js';

const CH = 128, PI = Math.PI, AL = 0xb4b8ba, SS = 0xc6cacc, DK = 0x2b2d2f, GK = 0x1c1d1e, BR = 0xb08d3c;
/** 壁の面にそった座標（横 = 面の右左、縦 = 高さ、奥 = 壁から手前）で部材を置く道具 */
class Kit {
  constructor(f) { this.f = f; this.b = new FineBuilder(false, 0.006); this.L = new GeoBuilder(true); this.a = -Math.atan2(f.s, f.c); }
  p(lx, y, lz) { const f = this.f; return [f.x + lx * f.c - lz * f.s, y, f.z + lx * f.s + lz * f.c]; }
  box(w, h, d, lx, y, lz, c, rx = 0, rz = 0) { const q = this.p(lx, y, lz); this.b.box(w, h, d, q[0], q[1], q[2], c, this.a, rx, rz); }
  /** 壁から手前へ出る丸（ボタン・ねじ） */
  dot(r, d, lx, y, lz, c, n = 10) { const q = this.p(lx, y, lz); this.b.cyl(r, r, d, q[0], q[1], q[2], c, n, PI / 2, this.a, 0); }
  /** 縦の管・横の管 */
  tube(r, l, lx, y, lz, c, side) { const q = this.p(lx, y, lz); this.b.cyl(r, r, l, q[0], q[1], q[2], c, 10, 0, side ? this.a : 0, side ? PI / 2 : 0); }
  ball(r, lx, y, lz, c, sx, sy, sz) { const q = this.p(lx, y, lz); this.b.sphere(r, q[0], q[1], q[2], c, 12, sx, sy, sz); }
  label(k, w, h, lx, y, lz) { const q = this.p(lx, y, lz); stick(this.L, k, w, h, q[0], q[1], q[2], this.a); }
  /** 四角い枠。x0..x1, y0..y1 は内のり */
  frame(x0, x1, y0, y1, w, d, z, c) { const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2; this.box(x1 - x0 + w * 2, w, d, xm, y1 + w / 2, z, c); this.box(x1 - x0 + w * 2, w, d, xm, y0 - w / 2, z, c); for (const s of [-1, 1]) this.box(w, y1 - y0, d, s < 0 ? x0 - w / 2 : x1 + w / 2, ym, z, c); }
}
/** 引きちがいの窓。n = 障子の枚数 */
function sash(K, x0, x1, y0, y1, n, c, h, lock = true) {
  const w = x1 - x0, H = y1 - y0, ym = (y0 + y1) / 2, xm = (x0 + x1) / 2; if (w < 0.3 || H < 0.3) return;
  K.frame(x0 + 0.03, x1 - 0.03, y0 + 0.03, y1 - 0.03, 0.036, 0.05, 0.022, c); K.frame(x0 - 0.008, x1 + 0.008, y0 - 0.008, y1 + 0.008, 0.012, 0.012, 0.006, 0x55585a); // 枠と、まわりのコーキング
  for (let i = 0; i < n; i++) { const a = x0 + 0.03 + (w - 0.06) * i / n, b = x0 + 0.03 + (w - 0.06) * (i + 1) / n, z = i % 2 ? 0.026 : 0.012, m = (a + b) / 2; for (const x of [a + 0.014, b - 0.014]) K.box(0.03, H - 0.07, 0.022, x, ym, z, c); K.box(b - a, 0.032, 0.022, m, y1 - 0.048, z, c); K.box(b - a, 0.05, 0.022, m, y0 + 0.056, z, c); K.box(b - a - 0.05, 0.006, 0.024, m, y0 + 0.084, z, GK); K.box(b - a - 0.05, 0.006, 0.024, m, y1 - 0.066, z, GK); if (h > 0.4) K.box(0.012, 0.09, 0.008, i % 2 ? a + 0.014 : b - 0.014, ym - 0.05, z + 0.013, 0x7a7e80); }
  for (const e of [-1, 1]) { K.box(w - 0.04, 0.006, 0.006, xm, y0 + 0.02 + e * 0.006, 0.05, 0x8a8e90); K.box(0.03, 0.007, 0.006, xm + e * w * 0.36, y0 + 0.006, 0.05, GK); } // レールと水抜き穴
  if (lock && n > 1) { const x = x0 + w / n; K.box(0.022, 0.065, 0.016, x, ym - 0.02, 0.044, SS); K.dot(0.011, 0.014, x, ym - 0.01, 0.054, SS); K.box(0.01, 0.045, 0.01, x + 0.012, ym + 0.012, 0.058, SS, 0, -0.5); }
}
/** 室外機。floor = ベランダの床に置く（壁なら、うで金で受ける） */
function aircon(K, x0, x1, y0, y1, floor) {
  const w = x1 - x0, h = y1 - y0, m = (x0 + x1) / 2, y = (y0 + y1) / 2, D = 0.27, z = floor ? 0.2 : 0.17, f = z + D / 2, r = Math.min(h * 0.4, w * 0.3), cx = x0 + w * 0.38, C = 0xdad9d1; K.box(w + 0.01, h + 0.01, D, m, y, z, C); K.box(w + 0.02, 0.02, D + 0.015, m, y1 + 0.004, z, 0xe6e5dd);
  K.dot(r, 0.006, cx, y, f + 0.001, 0x23272a, 32); K.dot(r * 0.2, 0.02, cx, y, f + 0.016, 0x3a3e42, 20); for (let i = 1; i <= 4; i++) { const R = r * (0.2 + i * 0.2), n = 18; for (let j = 0; j < n; j++) { const a = (j + 0.5) / n * PI * 2; K.box(R * 2 * PI / n * 1.04, 0.005, 0.005, cx + Math.cos(a) * R, y + Math.sin(a) * R, f + 0.022, 0xb9b8b0, 0, a + PI / 2); } } for (let j = 0; j < 8; j++) { const a = j / 8 * PI; K.box(r * 2.02, 0.005, 0.005, cx, y, f + 0.018, 0xb9b8b0, 0, a); }
  for (let j = 0; j < 7; j++) K.box(w * 0.16, 0.006, 0.006, x1 - w * 0.13, y1 - h * 0.12 - j * 0.02, f + 0.002, 0xa9a8a0); K.box(w * 0.16, 0.03, 0.004, x1 - w * 0.13, y0 + h * 0.16, f + 0.002, 0x5a7a96); for (const e of [-1, 1]) { if (floor) K.box(0.05, 0.05, D + 0.04, m + e * w * 0.36, y0 - 0.028, z, 0x4a4c4e); else { K.box(0.035, 0.035, D + 0.1, m + e * w * 0.36, y0 - 0.022, 0.18, SS); K.box(0.03, 0.26, 0.03, m + e * w * 0.36, y0 - 0.14, 0.016, SS); K.box(0.02, 0.33, 0.012, m + e * w * 0.36, y0 - 0.14, 0.14, SS, 0.95); } }
  K.tube(0.022, 0.5, x1 - 0.04, y1 + 0.22, 0.03, 0xe2e0d6); K.box(0.02, 0.04, 0.12, x1 - 0.04, y + h * 0.1, 0.06, 0xe2e0d6);
}
const lever = (K, x, y, z, s, c = SS) => { K.box(0.04, 0.17, 0.01, x, y, z, c); K.dot(0.012, 0.045, x, y + 0.03, z + 0.024, c); K.box(0.115, 0.018, 0.016, x + s * 0.048, y + 0.03, z + 0.05, c); K.dot(0.013, 0.012, x, y - 0.045, z + 0.008, 0x8a8e90, 14); K.box(0.003, 0.013, 0.004, x, y - 0.045, z + 0.0145, GK); };
const hinge = (K, x, y, z) => { K.tube(0.009, 0.1, x, y, z, SS); K.box(0.045, 0.1, 0.004, x, y, z - 0.004, SS); };
const phone = (K, x, y, z) => { K.box(0.095, 0.15, 0.024, x, y, z, 0xe2e3df); K.box(0.07, 0.045, 0.004, x, y + 0.038, z + 0.013, 0x20262a); K.dot(0.009, 0.006, x + 0.02, y + 0.04, z + 0.015, 0x3c5058); for (let i = 0; i < 5; i++) K.box(0.05, 0.003, 0.003, x, y - 0.004 - i * 0.008, z + 0.0125, 0x6a6c6c); K.dot(0.013, 0.008, x, y - 0.055, z + 0.014, 0xcfd6da, 16); };
/** 1 階の 1 区画。X・Y は店先の絵（256 × 176）の座標 */
function shopFront(K, c, x0, cw, y0, gfl, seed) {
  const sh = SHOPS[c], t = sh.type, X = p => x0 + p / 256 * cw, Y = p => y0 + gfl * (1 - p / 176), h = q => hash2(seed, q, 41);
  if (t === 'glass' || t === 'lobby') {
    if (!sh.name) { const c = t === 'lobby' ? 0x43474a : 0x8d9194, F = (p, q, u, v, d) => K.frame(X(p), X(q), Y(v), Y(u), 0.055, d, d / 2, c), V = (p, u, v, w, z, d, k) => K.box(w, Y(u) - Y(v), d, X(p), (Y(u) + Y(v)) / 2, z, k); F(12, 112, 50, 164, 0.1); F(124, 184, 50, 175, 0.12); F(196, 244, 50, 164, 0.1); V(62, 50, 164, 0.05, 0.05, 0.08, c); V(154, 50, 175, 0.05, 0.06, 0.08, c); K.box(X(112) - X(12), 0.04, 0.06, X(62), Y(73), 0.045, c); // 名前のない玄関には、ここで枠を付ける
      for (const q of [149.8, 158.6]) { K.tube(0.017, Y(98) - Y(134), X(q), Y(116), 0.115, SS); for (const e of [101, 131]) K.dot(0.011, 0.1, X(q), Y(e), 0.06, SS); } }
    const z = 0.125, a = X(124), b = X(184), m = X(154); for (const e of [-1, 1]) { const u = e < 0 ? a : m, v = e < 0 ? m : b, w = v - u; K.box(w - 0.04, 0.17, 0.012, (u + v) / 2, Y(174) + 0.1, 0.085, SS); for (const s of [-1, 1]) K.dot(0.005, 0.004, (u + v) / 2 + s * (w / 2 - 0.05), Y(174) + 0.16, 0.093, 0x8a8e90, 6); K.box(0.012, Y(52) - Y(172), 0.03, e < 0 ? m - 0.014 : m + 0.014, (Y(52) + Y(172)) / 2, 0.075, GK); hinge(K, e < 0 ? a + 0.01 : b - 0.01, Y(166), z + 0.004); hinge(K, e < 0 ? a + 0.01 : b - 0.01, Y(62), z + 0.004); } // 蹴り板・戸当たりのゴム・丁番
    K.box(0.3, 0.055, 0.05, (a + m) / 2, Y(53), 0.13, 0x9a9ea0); K.box(0.2, 0.012, 0.02, (a + m) / 2 + 0.12, Y(53) + 0.02, 0.17, 0x9a9ea0); K.dot(0.014, 0.014, X(151), Y(160), 0.095, SS, 16); K.box(0.004, 0.014, 0.004, X(151), Y(160), 0.103, GK);
    K.label('push', 0.055, 0.075, X(145), Y(112), 0.012); K.label('push', 0.055, 0.075, X(164), Y(112), 0.012); if (t === 'glass') K.label('hours', 0.24, 0.3, X(171), Y(92), 0.012); if (h(1) < 0.6) K.label('alarm', 0.1, 0.1, X(131), Y(66), 0.012);
    const PC = t === 'lobby' ? 0x55595c : [0x8f9598, 0x3c3a38, 0xa9a196][seed % 3], yT = Y(50), yB = Y(176); for (const [u, v] of [[0, 9.6], [114.2, 121.8], [186.2, 193.8], [246.4, 256]]) { const w = X(v) - X(u); if (w < 0.03) continue; K.box(w, yT - yB - 0.12, 0.05, (X(u) + X(v)) / 2, (yT + yB) / 2 + 0.06, 0.03, PC); for (const q of [0.3, 0.7]) K.box(w + 0.002, 0.005, 0.051, (X(u) + X(v)) / 2, yB + (yT - yB) * q, 0.0305, GK); } // 柱型の金属パネルと、その目地
    for (const [u, v] of [[12, 112], [196, 244]]) { for (const q of [u, v]) for (const r of [52, 162]) K.dot(0.006, 0.005, X(q) + (q === u ? -0.022 : 0.022), Y(r), 0.102, 0x7a7e80, 6); K.box(X(v) - X(u), 0.01, 0.012, (X(u) + X(v)) / 2, Y(163), 0.055, GK); K.box(X(v) - X(u) + 0.06, 0.018, 0.05, (X(u) + X(v)) / 2, Y(164) - 0.02, 0.12, AL); }
  } else if (t === 'bright') {
    const a = X(166), b = X(248), m = X(207); for (const [u, v] of [[a, m], [m, b]]) { K.box(v - u - 0.04, 0.1, 0.012, (u + v) / 2, Y(174) + 0.06, 0.068, SS); K.box(0.01, Y(62) - Y(172), 0.02, u === a ? m - 0.02 : m + 0.02, (Y(62) + Y(172)) / 2, 0.062, GK); } K.box(b - a, 0.012, 0.035, m, Y(174) + 0.004, 0.1, SS); K.label('push', 0.06, 0.082, X(200), Y(112), 0.014); K.label('hours', 0.24, 0.3, X(228), Y(96), 0.014); K.label('alarm', 0.1, 0.1, X(173), Y(74), 0.014); K.ball(0.02, m - 0.06, Y(48) - 0.02, 0.185, 0x3a1010); K.dot(0.007, 0.006, m + 0.07, Y(48), 0.182, 0x40c060);
    for (const p of [8, 58, 108, 158]) for (const r of [54, 164]) K.dot(0.006, 0.005, X(p) + 0.02, Y(r), 0.092, 0x7a7e80, 6);
  } else if (t === 'noren') {
    for (const q of [122, 145, 169, 193]) { K.dot(0.02, 0.006, X(q), Y(128), 0.073, 0x1c1410, 18); K.dot(0.014, 0.008, X(q), Y(128), 0.072, 0x3a2a1c, 16); } for (const y of [100, 140]) for (const x of [18, 88]) K.box(0.03, 0.03, 0.01, X(x), Y(y), 0.125, 0x2a1c14); K.box(X(206) - X(110), 0.02, 0.05, X(158), Y(173), 0.09, 0x6a4c30); K.label('hours', 0.16, 0.2, X(99), Y(96), 0.012); K.box(0.2, 0.25, 0.012, X(99), Y(96), 0.005, 0x3a2a1c); K.box(0.13, 0.3, 0.05, X(231), Y(150), 0.03, 0x4a3324);
  } else if (t === 'house' || t === 'house2') {
    const a = X(130), b = X(210), T = Y(50), g = Y(176), w = b - a, m = (a + b) / 2, D = t === 'house2' ? 0x4a3626 : 0x6a5a4a; K.frame(a, b, g, T, 0.05, 0.1, 0.04, t === 'house2' ? 0x33241a : 0x8a8478); K.box(w, T - g, 0.03, m, (T + g) / 2, 0.012, D); for (let i = 0; i < 5; i++) K.box(w * 0.13, T - g - 0.3, 0.012, a + w * (0.14 + i * 0.18), (T + g) / 2 + 0.03, 0.03, i === 2 ? 0x2a3034 : D); // 玄関の戸
    lever(K, b - 0.1, g + 0.98, 0.032, -1); K.dot(0.014, 0.01, b - 0.1, g + 1.2, 0.034, SS, 16); K.dot(0.009, 0.008, m, g + 1.5, 0.04, SS, 14); for (const y of [0.25, 1.0, 1.75]) hinge(K, a + 0.006, g + y, 0.045); K.box(0.3, 0.05, 0.012, m, g + 0.78, 0.034, SS); K.box(0.27, 0.03, 0.006, m, g + 0.78, 0.041, 0x9a9ea0); K.box(w * 0.96, 0.012, 0.09, m, g + 0.006, 0.05, SS);
    if (X(252) - X(213) > 0.36) { phone(K, X(227), g + 1.32, 0.014); K.box(0.2, 0.09, 0.018, X(227), g + 1.52, 0.01, 0x8d8880); K.box(0.16, 0.055, 0.004, X(227), g + 1.52, 0.021, 0xe8e4d8); K.box(0.3, 0.34, 0.12, X(227), g + 1.02, 0.06, 0x9a3028); K.box(0.31, 0.03, 0.14, X(227), g + 1.19, 0.065, 0x7a241e); K.box(0.24, 0.03, 0.008, X(227), g + 1.11, 0.122, GK); K.dot(0.01, 0.008, X(227), g + 0.93, 0.124, SS, 14); } else phone(K, (X(212) + X(254)) / 2, g + 1.32, 0.014);
    sash(K, X(20), X(96), Y(116), Y(60), 2, 0x9a9d9c, 1); for (let x = X(20) + 0.08, n = 0; x < X(96) && n < 30; x += 0.1, n++) K.box(0.014, Y(56) - Y(120), 0.014, x, (Y(56) + Y(120)) / 2, 0.11, 0x6f7374); for (const y of [Y(62), Y(114)]) K.box(X(98) - X(18), 0.022, 0.012, X(58), y, 0.118, 0x6f7374); for (const e of [18.5, 97.5]) for (const y of [Y(62), Y(114)]) K.box(0.025, 0.025, 0.11, X(e), y, 0.06, 0x6f7374); // 面格子
  } else if (t === 'entrance') {
    const a = X(10), b = X(70), T = Y(70), g = Y(114), w = b - a, H = T - g; K.box(w + 0.1, H + 0.14, 0.05, (a + b) / 2, (T + g) / 2, 0.022, 0x9ca0a2); for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const x = a + w * (i + 0.5) / 4, y = T - H * (j + 0.5) / 3, W = w / 4 - 0.014, Z = H / 3 - 0.014; K.box(W, Z, 0.02, x, y, 0.052, SS); K.box(W * 0.78, 0.022, 0.006, x, y + Z * 0.3, 0.0625, GK); K.box(W * 0.84, 0.026, 0.004, x, y + Z * 0.33, 0.066, AL, 0.4); K.dot(0.015, 0.012, x + W * 0.26, y - Z * 0.14, 0.066, 0x3a3d40, 18); K.box(0.003, 0.012, 0.003, x + W * 0.26, y - Z * 0.14 + 0.004, 0.073, 0xf0f0ec); if (hash2(seed + i, j, 3) < 0.7) K.box(W * 0.5, 0.022, 0.003, x - W * 0.16, y - Z * 0.14, 0.063, 0xf4f1e6); } // 集合ポスト
    const p = X(84), q = X(172), m = (p + q) / 2, G = Y(176), U = Y(50); K.frame(p, q, G, U, 0.05, 0.09, 0.04, AL); K.box(q - p, 0.05, 0.05, m, Y(76), 0.03, AL); for (const e of [-1, 1]) { K.box(0.04, Y(76) - G, 0.035, m + e * 0.022, (Y(76) + G) / 2, 0.022, AL); K.tube(0.013, 0.6, m + e * 0.1, G + 1.05, 0.09, SS); for (const d of [-0.24, 0.24]) K.dot(0.009, 0.06, m + e * 0.1, G + 1.05 + d, 0.06, SS); K.box((q - p) / 2 - 0.06, 0.14, 0.02, m + e * (q - p) / 4, G + 0.09, 0.022, SS); } phone(K, X(180), G + 1.35, 0.014); K.label('alarm', 0.1, 0.1, X(78), G + 1.6, 0.006); K.label('nopark', 0.26, 0.18, X(196), G + 1.42, 0.006);
  } else if (t === 'back' || t === 'back2') {
    const a = X(196), b = X(242), g = Y(176), T = Y(56), m = (a + b) / 2, w = b - a; K.frame(a, b, g, T, 0.045, 0.08, 0.03, 0x74797c); K.box(w, T - g, 0.028, m, (T + g) / 2, 0.012, 0x646a70); K.box(w - 0.24, 0.32, 0.006, m, g + 0.36, 0.028, 0x5a6066); for (let i = 0; i < 9; i++) K.box(w - 0.28, 0.012, 0.018, m, g + 0.23 + i * 0.032, 0.034, 0x737980, 0.6); lever(K, b - 0.09, g + 1.0, 0.03, -1); for (const y of [0.25, 1.0, 1.75]) hinge(K, a + 0.006, g + y, 0.04); K.box(0.24, 0.05, 0.045, a + 0.2, T - 0.05, 0.055, 0x9a9ea0); K.box(w * 0.98, 0.012, 0.08, m, g + 0.006, 0.045, SS); if (h(4) < 0.6) K.label('notice', 0.21, 0.14, m, g + 1.52, 0.0275);
    const x = X(163), y = (Y(50) + Y(84)) / 2; K.box(X(176) - X(150), Y(50) - Y(84), 0.12, x, y, 0.06, 0xa6a8a0); K.box(X(176) - X(150) + 0.03, 0.02, 0.15, x, Y(50) + 0.01, 0.07, 0x8c8e88); K.dot(0.09, 0.03, x, y + 0.05, 0.13, 0xb8bcbc, 28); K.label('meter', 0.155, 0.155, x, y + 0.05, 0.1465); K.tube(0.026, gfl - 0.1, X(102.5), y0 + gfl / 2, 0.04, 0x85898a); K.tube(0.018, X(150) - X(104), (X(104) + X(150)) / 2, Y(62), 0.04, 0x85898a, 1); for (let q = 0.4; q < gfl; q += 0.85) { K.box(0.1, 0.022, 0.006, X(102.5), y0 + q, 0.006, SS); K.box(0.062, 0.022, 0.05, X(102.5), y0 + q, 0.045, SS); for (const e of [-1, 1]) K.dot(0.005, 0.005, X(102.5) + e * 0.042, y0 + q, 0.011, 0x7a7e80, 6); }
  } else if (t === 'door') {
    const a = X(40), b = X(102), g = Y(176), T = Y(60), m = (a + b) / 2, w = b - a, W = 0x3c281a, V = 0x2c1c12; K.frame(a, b, g, T, 0.055, 0.1, 0.04, 0x8b7355); K.box(w, T - g, 0.035, m, (T + g) / 2, 0.014, V); for (const [y, H] of [[g + 0.45, 0.6], [g + 1.42, 0.85]]) { if (y + H / 2 > T) continue; K.frame(a + 0.13, b - 0.13, y - H / 2, y + H / 2, 0.03, 0.02, 0.036, W); K.box(w - 0.34, H - 0.1, 0.014, m, y, 0.034, W); } K.dot(0.026, 0.01, b - 0.09, g + 1.0, 0.038, BR, 20); K.dot(0.011, 0.05, b - 0.09, g + 1.0, 0.06, BR); K.ball(0.028, b - 0.09, g + 1.0, 0.095, BR); K.box(0.022, 0.05, 0.006, b - 0.09, g + 0.91, 0.035, BR); for (const y of [0.25, 1.75]) hinge(K, a + 0.006, g + y, 0.05); K.box(w - 0.08, 0.16, 0.006, m, g + 0.1, 0.035, BR); K.label('hours', 0.2, 0.25, X(19), Y(128), 0.012); K.box(0.24, 0.29, 0.012, X(19), Y(128), 0.004, 0x3a2a1c); phone(K, X(125), Y(102), 0.014);
  } else if (t === 'shutter') {
    const a = X(14), b = X(242), m = (a + b) / 2, w = b - a, g = Y(176), T = Y(30), n = Math.min(60, Math.floor((T - g) / 0.075)); for (let i = 1; i < n; i++) K.box(w, 0.062, 0.02, m, g + i * 0.075 + 0.03, 0.012, sh.bg === '#ffffff' ? 0xc8cac8 : 0xa9adae); for (const x of [a - 0.03, b + 0.03]) K.box(0.07, T - g, 0.07, x, (T + g) / 2, 0.03, 0x8a8e90); K.box(w, 0.09, 0.035, m, g + 0.045, 0.02, 0x8f9395); for (const e of [-1, 1]) K.box(0.14, 0.035, 0.02, m + e * w * 0.24, g + 0.05, 0.045, GK); K.dot(0.018, 0.012, m, g + 0.55, 0.026, SS, 18); K.label('nopark', 0.34, 0.235, m + w * 0.2, g + 1.35, 0.0235); K.box(w + 0.14, 0.22, 0.14, m, T + 0.1, 0.07, 0x9a9e9f);
  }
}
/** 壁の 1 区切り（横 a〜b） */
function build(world, B, f, a, b) {
  const K = new Kit(f), hw = f.hw, W = hw * 2, y0 = B.y0, gfl = B.gfl, fh = B.fh, street = f.front || f.st, inR = x => x >= a && x < b, seed = B.id * 7 + Math.round(f.x) * 3 + Math.round(f.z), h = (i, q) => hash2(seed + i * 5.3, a + 0.5, q), G = lx => { const q = K.p(lx, 0, 0.3); return groundY(q[0], q[2]); };
  const cells = f.front && B.shopCells && B.shopCells.length ? B.shopCells : W < 1.6 ? [] : f.cells || [], cw = W / (cells.length || 1), door = [];
  cells.forEach((c, k) => { if (c < 0) return; const x0 = -hw + cw * k; if (cw > 2.2 && inR(x0 + cw / 2)) shopFront(K, c, x0, cw, y0, gfl, seed + k); door.push([x0, x0 + cw]); });
  if (street && B.floors > 1 && !B.blank && fh) { // 上の階の窓
    const s = B.style, n = Math.max(1, Math.round(W / (s === 4 ? 2.4 : 3.2))), bw = W / n, u0 = Math.round((B.uoff - B.skin * 100) * 8), m = Math.min(B.floors, 5), low = B.floors;
    for (let k = 1; k < m; k++) { const y = y0 + gfl + (k - 1) * fh, Y = q => y + (1 - q / 128) * fh, grp = (k - 1) % 4, nf = Math.min(4, low - 1 - (k - 1 - grp)), row = nf - 1 - grp;
      for (let i = 0; i < n; i++) { const X = q => -hw + (i + q / 256) * bw; if (!inR(X(128))) continue; const S = (a, b, c, d, n, col, H, lk) => sash(K, X(a), X(b), Y(c), Y(d), n, col, H, lk), ac = world.T.wac[s * 32 + row * 8 + (u0 + i) % 8]; if (ac) aircon(K, X(ac[0]), X(ac[0] + ac[2]), Y(ac[1] + ac[3]), Y(ac[1]), s === 2);
        if (s === 1) S(4, 252, 88, 26, 3, 0x8d9294, h(i + k * 9, 3), false);
        else if (s === 2) S(18, 166, 110, 18, 2, 0xc3c8ca, 1);
        else if (s === 3) { const w = world.T.win3[row * 8 + (u0 + i) % 8] || 96; if (w > 0) S(20, 20 + w, 90, 24, w > 130 ? 3 : 2, 0x959a9d, h(i + k * 9, 3)); }
        else if (s === 5) S(56, 190, 96, 26, 2, 0xc3c7c9, h(i + k * 9, 3)); } }
  }
  if (!street) { // わき・裏の壁: 電線管、換気フード、引込みの箱
    const free = x => !door.some(d => x > d[0] - 0.1 && x < d[1] + 0.1), xs = [0.2, 0.45, 0.7].map(q => a + (b - a) * q).filter(x => free(x) && x > -hw + 0.4 && x < hw - 0.5);
    xs.forEach((x, i) => { const g = G(x), top = Math.min(B.top - 0.3, g + 7), q = h(i, 11); if (top - g < 2) return;
      if (q < 0.45) { K.tube(0.014, top - g - 0.35, x, (top + g + 0.35) / 2, 0.026, 0x9a9c98); for (let y = g + 0.6; y < top; y += 0.8) { K.box(0.062, 0.016, 0.004, x, y, 0.004, SS); K.box(0.034, 0.016, 0.03, x, y, 0.028, SS); for (const e of [-1, 1]) K.dot(0.004, 0.004, x + e * 0.025, y, 0.008, 0x7a7e80, 6); } K.box(0.12, 0.12, 0.06, x, g + 1.5, 0.03, 0xb4b6b0); for (const e of [-1, 1]) for (const r of [-1, 1]) K.dot(0.004, 0.004, x + e * 0.048, g + 1.5 + r * 0.048, 0.062, 0x7a7e80, 6); K.box(0.075, 0.11, 0.045, x, g + 0.36, 0.024, 0xc8cac4); K.box(0.06, 0.05, 0.012, x, g + 0.39, 0.052, 0xb4b6b0, 0.2); K.box(0.02, 0.02, 0.004, x, g + 0.335, 0.047, GK); } // 屋外コンセント
      else if (q < 0.8) { const y = g + 2.15; K.dot(0.075, 0.03, x, y, 0.014, SS, 26); K.ball(0.078, x, y + 0.005, 0.03, SS, 1, 1, 0.75); for (let j = 0; j < 5; j++) K.box(0.11 - Math.abs(j - 2) * 0.012, 0.004, 0.02, x, y - 0.045 - j * 0.006, 0.055, GK); K.box(0.03, 0.5, 0.0015, x, y - 0.34, 0.0015, 0x6a675f); if (h(i, 13) < 0.4) K.label('gas', 0.13, 0.078, x + 0.24, g + 1.25, 0.003); }
      else { K.box(0.34, 0.44, 0.012, x, g + 0.95, 0.005, 0xaaaca6); K.box(0.31, 0.41, 0.012, x, g + 0.95, 0.011, 0xb8bab4); K.box(0.03, 0.05, 0.008, x + 0.12, g + 0.95, 0.019, SS); for (const y of [0.8, 1.1]) K.box(0.02, 0.05, 0.012, x - 0.16, g + y, 0.012, SS); K.label('hydrant', 0.18, 0.07, x, g + 1.26, 0.004); } });
    if (b >= hw - 0.01 && W > 2.2 && B.style !== 0) { const x = hw - 0.22, g = G(x); for (let y = g + 0.6; y < Math.min(B.top, g + 8); y += 2.7) for (const e of [-1, 1]) K.dot(0.006, 0.006, x + e * 0.055, y, 0.122, 0x7a7e80, 6); for (const y of [g + 2.05, g + 4.75]) if (y < B.top - 0.5) { K.tube(0.048, 0.075, x, y, 0.09, 0x8a867b); } } // といの継ぎ手とねじ
  } else if (a <= -hw + 0.01 && W > 3 && h(1, 17) < 0.5) { const x = -hw + 0.13, y = y0 + Math.min(2.1, gfl - 0.5); K.box(0.03 + 0.2, 0.09, 0.006, x + 0.02, y, 0.082, 0xd8dad6); K.label('plate', 0.22, 0.088, x + 0.02, y, 0.0866); } // 街区の札
  if (street && !f.front && W > 3) { const x = (a + b) / 2; if (!door.some(d => x > d[0] && x < d[1]) && h(2, 19) < 0.35) K.label('poster', 0.36, 0.504, x, G(x) + 1.45, 0.004); }
  return K;
}
export class Near {
  constructor(world) {
    this.world = world; this.on = new Map(); this.t = 0; this.R = 21; this.group = new THREE.Group(); world.pools.add(this.group); this.u = { value: new THREE.Vector2(16, 20.5) }; this.mat = nearOnly(plainMaterial(world.D), this.u); this.lab = null; this.list = [];
  }
  quality(q, lite) { this.R = lite ? 0 : q === 'high' ? 23 : q === 'mid' ? 21 : 11; this.u.value.set(this.R * 0.74, this.R * 0.98); }
  /** 区画の壁を 12m ごとに区切った一覧 */
  units(ch) {
    if (ch.near && ch.nearB === ch.bld) return ch.near; ch.nearB = ch.bld; const U = ch.near = [];
    for (const B of ch.bld) { if (B.tower || B.open || !B.faces || B.y0 === undefined || !B.gfl) continue; for (const f of B.faces) { const W = f.hw * 2; if (W < 1.7) continue; const n = Math.max(1, Math.ceil(W / 12)); for (let k = 0; k < n; k++) { const a = -f.hw + W * k / n, b = -f.hw + W * (k + 1) / n, m = (a + b) / 2; U.push({ B, f, a, b, x: f.x + m * f.c, z: f.z + m * f.s, r: (b - a) / 2, y: B.y0 }); } } }
    return U;
  }
  drop(u) { for (const m of u.ms) { this.group.remove(m); m.geometry.dispose(); } u.ms = null; this.on.delete(u); }
  /** 目のまわりを見て、足りない区切りを作り、離れた物を片づける */
  update(cam, all) {
    const R = this.R, W = this.world; if (!all && --this.t > 0) return; this.t = this.list.length ? 2 : 10;
    for (const u of [...this.on.keys()]) if (!R || u.ch.lod !== 0 || u.ch.bld !== u.ch.nearB || W.chunks.get(u.ch.k) !== u.ch || this.dist(u, cam) > R + 6) this.drop(u);
    const L = this.list; L.length = 0; if (!R) return; for (const ch of W.chunks.values()) { if (ch.lod !== 0 || !ch.bld || W.job && W.job.k === ch.k) continue; if (cam.x < ch.x0 - R - 30 || cam.x > ch.x0 + CH + R + 30 || cam.z < ch.z0 - R - 30 || cam.z > ch.z0 + CH + R + 30) continue; for (const u of this.units(ch)) { if (u.ms) continue; const d = this.dist(u, cam); if (d < R + 2 && (cam.x - u.f.x) * -u.f.s + (cam.z - u.f.z) * u.f.c > -1) { u.d = d; u.ch = ch; L.push(u); } } }
    L.sort((a, b) => a.d - b.d); const t0 = performance.now(); let n = 0; while (L.length && (all || n < 1 || performance.now() - t0 < 1.5)) { this.make(L.shift()); n++; }
  }
  dist(u, c) { const f = u.f, dx = c.x - u.x, dz = c.z - u.z, l = Math.max(0, Math.abs(dx * f.c + dz * f.s) - u.r), n = -dx * f.s + dz * f.c; return Math.hypot(l, n, Math.max(0, c.y - u.y - 14)); }
  make(u) {
    this.lab ||= nearOnly(labelMaterial(), this.u); const K = build(this.world, u.B, u.f, u.a, u.b); u.ms = []; this.on.set(u, 1);
    for (const [b, m] of [[K.b, this.mat], [K.L, this.lab]]) if (!b.empty) { const q = new THREE.Mesh(b.build(), m); q.receiveShadow = true; q.name = 'near'; q.matrixAutoUpdate = false; this.group.add(q); u.ms.push(q); }
  }
}
