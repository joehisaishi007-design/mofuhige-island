// 街の小物。さわる・押す・たたく・こわす。素材ごとに音と壊れ方が変わる。
import * as THREE from 'three';
import { GeoBuilder, FineBuilder } from './gfx.js';
import { propMaterial } from './surface.js';
import { FINE_PROPS } from './propfine.js';
import { labelMaterial } from './labels.js';
import { Pool } from './cull.js';
import { bicycle, tintWhite } from './bikes.js';
import { groundY, collidersNear, pushOut, addCollider, removeCollider, hash2 } from './field.js';
import { Sound } from './audio.js';

// 素材: rest=はね返り fric=すべりにくさ tough=壊れにくさ brk=壊れ方
export const MATERIALS = {
  metal: { jp: '金属', rest: 0.28, fric: 0.5, tough: 9, brk: 'dent' },
  can: { jp: 'うすい金属', rest: 0.42, fric: 0.35, tough: 3, brk: 'crumple' },
  wood: { jp: '木', rest: 0.32, fric: 0.6, tough: 2.2, brk: 'splinter' },
  glass: { jp: 'ガラス', rest: 0.2, fric: 0.4, tough: 0.7, brk: 'shatter' },
  plastic: { jp: 'プラスチック', rest: 0.48, fric: 0.45, tough: 3, brk: 'crack' },
  paper: { jp: '紙', rest: 0.12, fric: 0.8, tough: 1.2, brk: 'tear' },
  cloth: { jp: '布・ふくろ', rest: 0.05, fric: 0.9, tough: 1.5, brk: 'burst' },
  stone: { jp: '石', rest: 0.1, fric: 0.8, tough: 7, brk: 'crumble' },
  ceramic: { jp: '焼き物', rest: 0.18, fric: 0.6, tough: 0.9, brk: 'shatter' },
  plant: { jp: '草木', rest: 0.1, fric: 0.8, tough: 1.5, brk: 'burst' },
  rubber: { jp: 'ゴム', rest: 0.72, fric: 0.8, tough: 50, brk: 'none' },
  plush: { jp: 'ぬいぐるみ', rest: 0.3, fric: 0.8, tough: 99, brk: 'none' },
};
/** 葉のしげみ: 中心から外へ向く、折れ目のある葉を n 枚 */
function leaves(b, x, y, z, r, n, len, cols, seed = 1) {
  let s = seed * 7919 + 17; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const a = i * 2.39996, e = Math.asin(-0.25 + 1.22 * ((i + 0.5) / n)), cx = Math.cos(a) * Math.cos(e), cy = Math.sin(e), cz = Math.sin(a) * Math.cos(e), k = r * (0.45 + R() * 0.45), L = len * (0.75 + R() * 0.5), w = L * 0.3, tx = -Math.sin(a), tz = Math.cos(a), dy = cy * 0.7 + 0.15 - R() * 0.35;
    const B = [x + cx * k, y + cy * k, z + cz * k], M = q => [B[0] + cx * L * 0.5 + tx * w * q, B[1] + dy * L * 0.5 + Math.abs(q) * w * 0.35, B[2] + cz * L * 0.5 + tz * w * q], T = [B[0] + cx * L, B[1] + dy * L - L * 0.16, B[2] + cz * L], C = M(0), c = cols[R() * cols.length | 0];
    if (b.hd) { // 近く: 先へむかって反る、中央の筋で折れた葉
      const N = 6, P = (t, q) => { const h = w * 0.98 * q * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.85), u = t * t; return [B[0] + cx * L * t + tx * h, B[1] + dy * L * t - L * 0.2 * u + Math.abs(h) * 0.32, B[2] + cz * L * t + tz * h]; }, c2 = new THREE.Color(c).multiplyScalar(1.35).getHex();
      for (let i = 0; i < N; i++) { const t = i / N, u = (i + 1) / N; for (const q of [-1, 1]) for (const [m0, m1, k] of [[0, 0.09, c2], [0.09, 1, c]]) { const A = P(t, m0 * q), D = P(t, m1 * q), E = P(u, m1 * q), F = P(u, m0 * q); if (i) { b.quad(A, D, E, F, k); b.quad(A, F, E, D, k); } else { b.quad(E, F, A, D, k); b.quad(E, D, A, F, k); } } }
      continue; }
    for (const q of [-1, 1]) { const E = M(q); b.quad(B, E, T, C, c); b.quad(B, C, T, E, c); } }
}
/** 5 枚の花びら */
function bloom(b, x, y, z, r, c) { if (b.hd) { // 近く: 丸みのある花びら 5 枚と、しべ
    const N = 5, c2 = new THREE.Color(c).multiplyScalar(0.62).getHex(); for (let i = 0; i < 5; i++) { const a = i * 1.2566, P = (t, q) => { const w = r * 0.62 * Math.pow(Math.sin(Math.PI * (0.12 + t * 0.8)), 0.8) * q, d = r * t; return [x + Math.cos(a) * d - Math.sin(a) * w, y + r * (0.42 * t - 0.3 * t * t) + Math.abs(q) * r * 0.05, z + Math.sin(a) * d + Math.cos(a) * w]; }; for (let k = 0; k < N; k++) for (const q of [-1, 1]) { const A = P(k / N, 0), D = P(k / N, q), E = P((k + 1) / N, q), F = P((k + 1) / N, 0), h = k < 1 ? c2 : c; b.quad(A, D, E, F, h); b.quad(A, F, E, D, h); } }
    b.sphere(r * 0.17, x, y + r * 0.08, z, 0xd8a828, 12); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = r * (0.12 + (i % 3) * 0.05); b.sphere(r * 0.045, x + Math.cos(a) * q, y + r * 0.26, z + Math.sin(a) * q, 0xf4dc60, 6); } return; } for (let i = 0; i < 5; i++) { const a = i * 1.2566, P = (q, d, h) => [x + Math.cos(a + q) * d, y + h, z + Math.sin(a + q) * d]; b.quad(P(0, 0, 0), P(0.5, r * 0.75, r * 0.22), P(0, r, r * 0.3), P(-0.5, r * 0.75, r * 0.22), c); b.quad(P(0, 0, 0), P(-0.5, r * 0.75, r * 0.22), P(0, r, r * 0.3), P(0.5, r * 0.75, r * 0.22), c); } b.sphere(r * 0.24, x, y + r * 0.1, z, 0xe8c040, 5); }
/** しわの寄った、口をしばった袋 */
function bag(b, c) {
  const A = 56, H = 22, pos = [], idx = [], n3 = (x, y, z) => Math.sin(x * 7.1 + y * 3.3) * Math.sin(y * 8.7 + z * 2.9) * Math.sin(z * 6.3 + x * 4.1 + 1.7);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= A; i++) { const t = j / H, a = (i % A) / A * 6.28319, up = Math.max(0, t - 0.45) / 0.55, r0 = t < 0.8 ? 0.27 * Math.pow(Math.sin(0.35 + t * 2.55), 0.7) : 0, nk = 0.27 * Math.pow(Math.sin(0.35 + 0.8 * 2.55), 0.7), q = Math.max(0, (t - 0.8) / 0.2), r = t < 0.8 ? r0 : nk + (0.026 - nk) * Math.sin(q * 1.5708), x = Math.cos(a), z = Math.sin(a), y = -0.235 + 0.36 * t + q * 0.05;
    const f = 1 + up * up * (0.09 * Math.sin(a * 13 + Math.sin(a * 3) * 2) + 0.05 * Math.sin(a * 23 + 1)) + 0.16 * n3(x * 1.1, t * 1.6, z * 1.1) * (1 - q) + 0.05 * n3(x * 3, t * 5, z * 3) * (1 - q) + 0.05 * Math.sin(a * 2 + 0.6); pos.push(x * r * f * 1.04, y, z * r * f * 0.94); }
  for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const k = j * (A + 1) + i; idx.push(k, k + A + 1, k + 1, k + 1, k + A + 1, k + A + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); { const N = g.attributes.normal; for (let j = 0; j <= H; j++) { const p = j * (A + 1), q = p + A, v = [N.getX(p) + N.getX(q), N.getY(p) + N.getY(q), N.getZ(p) + N.getZ(q)], l = Math.hypot(...v) || 1; N.setXYZ(p, v[0] / l, v[1] / l, v[2] / l); N.setXYZ(q, v[0] / l, v[1] / l, v[2] / l); } }
  const n0 = b.n; b.add(g, new THREE.Matrix4(), c); const C = [new THREE.Color(0x9fae92), new THREE.Color(0xc9ab94), new THREE.Color(0x95a7b8), new THREE.Color(0xb9ae8e)]; // すけて見える中身
  for (let k = n0; k < b.n; k++) { const x = b.pos[k * 3], y = b.pos[k * 3 + 1], z = b.pos[k * 3 + 2], m = Math.max(0, Math.min(1, (0.05 - y) * 6)) * (0.25 + 0.3 * Math.sin(x * 17 + y * 21) * Math.sin(z * 19 - y * 13)), q = C[(Math.floor(x * 7 + 9) + Math.floor(z * 7 + 9) + Math.floor(y * 9 + 9)) % 4]; for (const [e, v] of [[0, q.r], [1, q.g], [2, q.b]]) b.col[k * 3 + e] += (v - b.col[k * 3 + e]) * Math.max(0, m); }
  b.cyl(0.031, 0.031, 0.02, 0, 0.172, 0, c, 10); for (const s of [-1, 1]) for (const k of [0, 1]) { const w = k ? 0.02 : -0.02; const P = [[0, 0.17, w], [s * 0.035, 0.235, w + 0.012], [s * 0.095, 0.245, w * 2], [s * 0.06, 0.185, w - 0.012]]; b.quad(...P, c); b.quad(P[0], P[3], P[2], P[1], c); }
}
/** 植木鉢の草花 */
function greens(b) { for (let i = 0; i < 5; i++) b.cyl(0.006, 0.009, 0.24, Math.cos(i * 1.26) * 0.04, 0.05, Math.sin(i * 1.26) * 0.04, 0x5a6a3a, 5, Math.sin(i * 1.26) * 0.25, 0, -Math.cos(i * 1.26) * 0.25); leaves(b, 0, 0.09, 0, 0.15, 58, 0.11, [0x3f6e34, 0x4d7f3c, 0x5b8c46, 0x35602f], 3); bloom(b, -0.08, 0.25, 0.06, 0.05, 0xe0607c); bloom(b, 0.09, 0.22, -0.06, 0.045, 0xe0607c); bloom(b, 0.03, 0.27, 0.09, 0.045, 0xd84a6a); }
const W = 0xf4f4f0;
// 小物の種類。size=[幅,高さ,奥行き] mass=重さ(kg) cap=同時に出せる数 debris=破片の色 drops=壊れたら出てくる物
export const PROP_TYPES = {
  vending: { jp: '自動販売機', mat: 'metal', size: [1.0, 1.83, 0.72], mass: 260, cap: 96, solid: true, debris: [0xe8e8e4, 0xc03030], drops: [['can', 4]], use: 'vend',
    desc: '飲み物の自販機。日本は屋外に自販機がとても多い国で、治安のよさと、どこでも電気が引けることがその理由だと言われます。',
    build: b => { const c = 0xf2f2ee; b.box(1.0, 1.83, 0.72, 0, 0, 0, c); b.box(0.86, 0.9, 0.04, 0, 0.36, 0.36, 0x2a3440); for (let i = 0; i < 12; i++) b.cyl(0.03, 0.03, 0.11, -0.33 + (i % 6) * 0.132, 0.62 - (i / 6 | 0) * 0.3, 0.385, [0xd03030, 0x2a6fd0, 0xe8c020, 0x30a050, 0xf08020, 0xffffff][i % 6], 6); b.box(0.86, 0.1, 0.05, 0, -0.16, 0.365, 0xd03030); b.box(0.5, 0.2, 0.05, 0, -0.62, 0.365, 0x30343a); b.box(0.08, 0.14, 0.05, 0.36, -0.36, 0.365, 0x888888); } },
  cone: { jp: 'カラーコーン', mat: 'rubber', size: [0.38, 0.7, 0.38], mass: 1.2, cap: 128, debris: [0xe8541c],
    desc: '工事や駐車よけの目印。やわらかいので、ぶつかってもよくはずむ。',
    build: b => { b.box(0.38, 0.04, 0.38, 0, -0.33, 0, 0x2a2a2a); b.cyl(0.03, 0.15, 0.66, 0, 0.0, 0, 0xe8541c, 10); b.cyl(0.085, 0.105, 0.12, 0, 0.02, 0, W, 10); } },
  bike: { jp: '自転車', mat: 'metal', size: [0.5, 1.05, 1.7], mass: 16, cap: 192, debris: [0x888888, 0x222222], tint: [0xffffff, 0xc03030, 0x3060c0, 0x30a060, 0xe0c030, 0x303030, 0xe07090], bell: true,
    desc: 'ママチャリ。坂の少ない下町では、買い物も送り迎えもこれ一台。駅前にずらりと並ぶ。',
    build: (b, near) => { bicycle({ add: (...a) => b.add(...a), mat: (x, y, ...a) => b.mat(x, y - 0.525, ...a), cyl: (p, q, h, x, y, ...a) => b.cyl(p, q, h, x, y - 0.525, ...a), box: (w, h, d, x, y, ...a) => b.box(w, h, d, x, y - 0.525, ...a), sphere: (q, x, y, ...a) => b.sphere(q, x, y - 0.525, ...a) }, !near); }, near: 40 },
  trashbag: { jp: 'ごみ袋', mat: 'cloth', size: [0.6, 0.48, 0.55], mass: 4, cap: 96, debris: [0xe8e8e0, 0xd8d0b0, 0x8a8a8a], drops: [['can', 2]], soft: true,
    desc: '朝の集積所に出される、中身の見える袋。からす除けの網をかける町も多い。',
    build: b => { bag(b, 0xdcdcd4); } },
  cardboard: { jp: '段ボール箱', mat: 'paper', size: [0.55, 0.42, 0.42], mass: 2.5, cap: 128, debris: [0xb89460, 0xa88450], drops: [['book', 1]],
    desc: '問屋街や商店の裏に積まれた箱。中身は仕入れたばかりの品物。',
    build: b => { b.box(0.55, 0.42, 0.42, 0, 0, 0, 0xb89460); b.box(0.56, 0.02, 0.07, 0, 0.205, 0, 0xd8c8a0); b.box(0.2, 0.12, 0.005, 0.1, 0.02, 0.212, 0xf0f0e8); } },
  crate: { jp: '木箱', mat: 'wood', size: [0.6, 0.36, 0.42], mass: 5, cap: 96, debris: [0xa8834e, 0x8a6a3c], drops: [['fruit', 4]],
    desc: '八百屋や魚屋の店先の木箱。昔ながらの商店街では、これがそのまま売り台になる。',
    build: b => { const c = 0xa8834e; b.box(0.6, 0.03, 0.42, 0, -0.165, 0, c); for (const z of [-0.2, 0.2]) for (const y of [-0.08, 0.08]) b.box(0.6, 0.1, 0.025, 0, y, z, c); for (const x of [-0.29, 0.29]) for (const y of [-0.08, 0.08]) b.box(0.025, 0.1, 0.42, x, y, 0, 0x98733e); for (let i = 0; i < 6; i++) b.sphere(0.07, -0.2 + (i % 3) * 0.2, 0.1, -0.09 + (i / 3 | 0) * 0.18, [0xd03a2a, 0xe8a020, 0x6aa030][i % 3], 6); } },
  beercrate: { jp: 'ビールケース', mat: 'plastic', size: [0.45, 0.32, 0.36], mass: 6, cap: 128, debris: [0xe8c020, 0xd8b010], drops: [['bottle', 3]], tint: [0xffffff, 0xff7060, 0x70a0ff],
    desc: '居酒屋の裏口に積まれたびんビールのケース。ひっくり返せば椅子にも机にもなる。',
    build: b => { const c = 0xe8c020; b.box(0.45, 0.03, 0.36, 0, -0.145, 0, c); for (const z of [-0.17, 0.17]) b.box(0.45, 0.3, 0.02, 0, 0, z, c); for (const x of [-0.215, 0.215]) b.box(0.02, 0.3, 0.36, x, 0, 0, c); for (let i = 0; i < 6; i++) { b.cyl(0.03, 0.035, 0.26, -0.14 + (i % 3) * 0.14, 0.0, -0.08 + (i / 3 | 0) * 0.16, 0x5a3a18, 6); b.cyl(0.015, 0.015, 0.06, -0.14 + (i % 3) * 0.14, 0.15, -0.08 + (i / 3 | 0) * 0.16, 0xe0c040, 5); } } },
  bottle: { jp: 'びん', mat: 'glass', size: [0.08, 0.3, 0.08], mass: 0.6, cap: 96, debris: [0x6a4a20, 0x8a6a30, 0xc0d0c0],
    desc: '茶色いビールびん。酒屋に返すとまた洗って使われる。',
    build: b => { b.cyl(0.035, 0.04, 0.2, 0, -0.05, 0, 0x5a3a18, 8); b.cyl(0.014, 0.034, 0.07, 0, 0.085, 0, 0x5a3a18, 8); b.cyl(0.016, 0.016, 0.03, 0, 0.135, 0, 0xe0c040, 6); } },
  pot: { jp: '植木鉢', mat: 'ceramic', size: [0.34, 0.6, 0.34], mass: 5, cap: 192, debris: [0xa85a38, 0x6a4a30, 0x4a7a3a], tint: [0xffffff, 0xd8f0d0, 0xf0d0d8, 0xf0f0c0],
    desc: '下町の路地では、家の前の鉢植えが小さな庭。庭を持てない長屋の暮らしから生まれた習慣です。',
    build: b => { b.cyl(0.155, 0.115, 0.24, 0, -0.18, 0, 0xa0583a, 18); b.cyl(0.175, 0.17, 0.05, 0, -0.065, 0, 0xac6242, 18); b.cyl(0.15, 0.15, 0.01, 0, -0.038, 0, 0x3a2a1c, 14); b.cyl(0.19, 0.16, 0.02, 0, -0.29, 0, 0x8a4a30, 18); greens(b); } },
  planter: { jp: 'プランター', mat: 'plastic', size: [0.75, 0.45, 0.3], mass: 7, cap: 96, debris: [0x8a5a3a, 0x4a7a3a],
    desc: '店先や歩道の花。商店会や町内会の人が毎朝水をやっている。',
    build: b => { b.box(0.7, 0.2, 0.25, 0, -0.125, 0, 0x7d5238); b.box(0.75, 0.035, 0.3, 0, -0.02, 0, 0x8a5c40); b.box(0.68, 0.01, 0.23, 0, 0.0, 0, 0x33261b); for (const e of [-1, 1]) b.box(0.05, 0.03, 0.24, e * 0.28, -0.215, 0, 0x5d3d2a); for (let i = 0; i < 4; i++) { const x = -0.27 + i * 0.18; leaves(b, x, 0.06, 0, 0.09, 26, 0.09, [0x47763a, 0x57883f, 0x3b6632], i + 5); for (let k = 0; k < 3; k++) bloom(b, x + Math.cos(k * 2.1 + i) * 0.055, 0.17 + (k % 2) * 0.03, Math.sin(k * 2.1 + i) * 0.06, 0.036, [0xe0607c, 0xe6c444, 0xf0ece4, 0x9a62c4][i]); } } },
  asign: { jp: '立て看板', mat: 'wood', size: [0.55, 0.95, 0.5], mass: 4, cap: 96, debris: [0x3a2a1c, 0xf0f0e0],
    desc: '「本日のおすすめ」を書いた黒板。昼と夜で書きかえる店もある。',
    build: b => { for (const s of [-1, 1]) { b.box(0.55, 0.95, 0.03, 0, 0, s * 0.12, 0x3a2a1c, 0, s * -0.26); b.box(0.45, 0.6, 0.012, 0, 0.08, s * 0.142, 0x24302a, 0, s * -0.26); b.box(0.3, 0.03, 0.014, -0.03, 0.22, s * 0.148, 0xf0f0e0, 0, s * -0.26); b.box(0.22, 0.03, 0.014, -0.06, 0.1, s * 0.152, 0xf0e080, 0, s * -0.26); } } },
  chochin: { jp: '赤ちょうちん', mat: 'paper', size: [0.34, 1.5, 0.34], mass: 2, cap: 64, debris: [0xc8301c, 0xe8e0d0], glow: true,
    desc: '「一杯やっていきませんか」の合図。赤ちょうちんは大衆酒場の代名詞になりました。',
    build: b => { b.cyl(0.02, 0.02, 1.5, 0, 0, 0, 0x2a2a2a, 5); b.box(0.3, 0.04, 0.3, 0, -0.73, 0, 0x2a2a2a); b.sphere(0.16, 0, 0.42, 0, 0xc8301c, 10, 1, 1.35, 1); b.cyl(0.09, 0.09, 0.04, 0, 0.64, 0, 0x1a1a1a, 8); b.cyl(0.09, 0.09, 0.04, 0, 0.2, 0, 0x1a1a1a, 8); } },
  postbox: { jp: '郵便ポスト', mat: 'metal', size: [0.5, 1.3, 0.48], mass: 120, cap: 32, solid: true, debris: [0xc8201c],
    desc: '赤い郵便ポスト。明治の初めは黒でしたが、夜でも目立つように赤になりました。',
    build: b => { b.box(0.2, 0.6, 0.2, 0, -0.35, 0, 0xc8201c); b.box(0.5, 0.7, 0.48, 0, 0.3, 0, 0xc8201c); b.box(0.36, 0.04, 0.02, 0, 0.42, 0.245, 0x1a1a1a); b.box(0.3, 0.16, 0.015, 0, 0.2, 0.245, 0xf0f0e8); } },
  bench: { jp: 'ベンチ', mat: 'wood', size: [1.6, 0.8, 0.55], mass: 30, cap: 64, sit: true, debris: [0x8a6a44, 0x5a5a5a],
    desc: 'ひと休みのベンチ。E ですわれます。',
    build: b => { for (let i = 0; i < 4; i++) b.box(1.6, 0.03, 0.1, 0, 0.02, -0.18 + i * 0.12, 0x8a6a44); for (let i = 0; i < 3; i++) b.box(1.6, 0.09, 0.03, 0, 0.14 + i * 0.12, -0.25, 0x8a6a44, 0, -0.12); for (const x of [-0.7, 0.7]) { b.box(0.05, 0.42, 0.5, x, -0.19, 0, 0x4a4a4a); b.box(0.05, 0.42, 0.05, x, 0.2, -0.25, 0x4a4a4a); } } },
  trashcan: { jp: 'ごみ箱', mat: 'metal', size: [0.5, 0.75, 0.5], mass: 9, cap: 64, debris: [0x7a8a7a, 0x9aa0a0], drops: [['can', 4]],
    desc: 'あみ目のごみ箱。東京の街なかには、じつはごみ箱がほとんどありません。コンビニの前と公園くらい。',
    build: b => { for (let i = 0; i < 10; i++) { const a = i * 0.628; b.box(0.03, 0.72, 0.012, Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24, 0x6a7a6a, -a + 1.57); } b.cyl(0.25, 0.25, 0.03, 0, 0.35, 0, 0x5a6a5a, 12); b.cyl(0.24, 0.24, 0.03, 0, -0.36, 0, 0x5a6a5a, 12); b.cyl(0.25, 0.25, 0.03, 0, 0, 0, 0x5a6a5a, 12); } },
  can: { jp: '空きかん', mat: 'can', size: [0.066, 0.12, 0.066], mass: 0.03, cap: 192, debris: [0xc0c0c0], tint: [0xffffff, 0xff6060, 0x60a0ff, 0xffe060, 0x60d080],
    desc: 'からんころん。けるとよく転がる。',
    build: b => { b.cyl(0.033, 0.033, 0.12, 0, 0, 0, 0xe8e8e8, 8); b.cyl(0.034, 0.034, 0.06, 0, 0, 0, 0xd0d0d0, 8); } },
  stonelantern: { jp: '石灯籠', mat: 'stone', size: [0.7, 1.7, 0.7], mass: 300, cap: 48, solid: true, debris: [0x9a968a, 0x8a867a, 0x7a766a],
    desc: '寺社や庭園の石灯籠。もとは仏さまに明かりをささげるためのもの。重くて、くまの力ではびくともしません。',
    build: b => { const c = 0x9a968a; b.cyl(0.3, 0.35, 0.16, 0, -0.77, 0, c, 6); b.cyl(0.11, 0.13, 0.75, 0, -0.32, 0, c, 6); b.cyl(0.28, 0.14, 0.14, 0, 0.1, 0, c, 6); b.box(0.36, 0.3, 0.36, 0, 0.32, 0, 0xa8a498); b.box(0.14, 0.16, 0.38, 0, 0.32, 0, 0x2a2a28); b.box(0.38, 0.16, 0.14, 0, 0.32, 0, 0x2a2a28); b.cone(0.42, 0.24, 0, 0.59, 0, 0x8a867a, 6); b.sphere(0.07, 0, 0.75, 0, c, 6, 1, 1.4, 1); } },
  barrel: { jp: '酒だる', mat: 'wood', size: [0.62, 0.6, 0.62], mass: 28, cap: 48, debris: [0xd8c8a0, 0x8a6a3c, 0xe8e0d0],
    desc: 'わらで巻いた四斗だる。神社にお酒をおさめるときの形で、祝いの席では木づちでふたを割ります。',
    build: b => { b.cyl(0.3, 0.29, 0.6, 0, 0, 0, 0xe0d4b0, 12); b.cyl(0.305, 0.305, 0.05, 0, 0.2, 0, 0x8a7a50, 12); b.cyl(0.305, 0.305, 0.05, 0, -0.2, 0, 0x8a7a50, 12); b.box(0.3, 0.26, 0.02, 0, 0, 0.295, 0xf4f0e4); b.box(0.2, 0.16, 0.025, 0, 0, 0.297, 0xb82a1c); } },
  nobori: { jp: 'のぼり旗', mat: 'cloth', size: [0.5, 2.6, 0.4], mass: 6, cap: 64, debris: [0xf0f0e8, 0xd03030], tint: [0xffffff, 0xffb0b0, 0xb0d0ff, 0xfff0a0, 0xb0f0c0],
    desc: '店の前でひらひらゆれる旗。戦国時代の軍旗が、いまは「営業中」の目印に。',
    build: b => { b.cyl(0.15, 0.17, 0.12, 0, -1.24, 0, 0x4a4a4a, 8); b.cyl(0.015, 0.015, 2.5, 0, 0.05, 0, 0xe0e0e0, 5); b.box(0.42, 0.012, 0.012, 0.2, 1.25, 0, 0xe0e0e0); b.box(0.4, 1.7, 0.01, 0.21, 0.4, 0, 0xf4f4ee); b.box(0.3, 0.3, 0.014, 0.21, 0.9, 0, 0xd03030); b.box(0.3, 0.3, 0.014, 0.21, 0.5, 0, 0xd03030); b.box(0.3, 0.3, 0.014, 0.21, 0.1, 0, 0xd03030); } },
  phonebooth: { jp: '電話ボックス', mat: 'glass', size: [0.95, 2.25, 0.95], mass: 180, cap: 24, solid: true, debris: [0xc8e0e0, 0xd8f0f0, 0x9a9a9a], drops: [['can', 1]],
    desc: '公衆電話。携帯電話が広まって数はへりましたが、災害のときにつながりやすいので、今も残されています。',
    build: b => { for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) b.box(0.05, 2.2, 0.05, x, 0, z, 0x8a8a8a); b.box(0.95, 0.08, 0.95, 0, 1.08, 0, 0x8a8a8a); b.box(0.95, 0.05, 0.95, 0, -1.1, 0, 0x7a7a7a); for (const s of [-1, 1]) { b.box(0.86, 1.9, 0.012, 0, 0.05, s * 0.45, 0xa8d0d8); b.box(0.012, 1.9, 0.86, s * 0.45, 0.05, 0, 0xa8d0d8); } b.box(0.3, 0.4, 0.2, 0, 0.1, -0.32, 0x30a060); b.box(0.5, 0.04, 0.3, 0, -0.14, -0.28, 0x9a9a9a); } },
  stool: { jp: '丸いす', mat: 'metal', size: [0.34, 0.46, 0.34], mass: 3, cap: 64, sit: true, debris: [0xc03030, 0xb0b0b0], tint: [0xffffff, 0x80b0ff, 0xffe080],
    desc: '屋台やラーメン屋の丸いす。E ですわれます。',
    build: b => { b.cyl(0.17, 0.17, 0.06, 0, 0.2, 0, 0xc03030, 10); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; b.cyl(0.012, 0.012, 0.44, Math.cos(a) * 0.13, -0.02, Math.sin(a) * 0.13, 0xb8b8b8, 4); } b.cyl(0.14, 0.14, 0.012, 0, -0.1, 0, 0xb8b8b8, 8); } },
  gacha: { jp: 'カプセルトイ', mat: 'plastic', size: [0.5, 1.3, 0.45], mass: 22, cap: 48, debris: [0xf0f0f0, 0xe04040, 0x40a0e0], drops: [['capsule', 6]], use: 'gacha',
    desc: 'ハンドルを回すとカプセルが出てくる機械。E で回せます（100 円）。',
    build: b => { const W = 0xf2f0ea, G = 0x8a8e92, K = 0x24262a, C = [0xf0d040, 0xe06090, 0x60c080, 0x8060d0, 0xf08030, 0x50b0e0]; b.box(0.48, 0.05, 0.43, 0, -0.625, 0, K); for (const y of [-0.3, 0.33]) { const c = y > 0 ? 0xd83a3a : 0x2f74c4;
      b.box(0.47, 0.6, 0.4, 0, y, -0.015, W); b.box(0.5, 0.045, 0.44, 0, y + 0.295, 0, c); b.box(0.5, 0.03, 0.44, 0, y - 0.3, 0, c); for (const s of [-1, 1]) { b.box(0.03, 0.56, 0.03, s * 0.235, y, 0.2, c); b.box(0.03, 0.56, 0.03, s * 0.235, y, -0.205, c); b.box(0.008, 0.3, 0.26, s * 0.238, y + 0.03, -0.01, c); for (let q = 0; q < 4; q++) b.box(0.01, 0.008, 0.14, s * 0.24, y - 0.17 - q * 0.02, -0.01, G); } b.box(0.4, 0.44, 0.01, 0, y + 0.03, -0.217, 0xdcd8d0); for (let q = 0; q < 5; q++) b.box(0.2, 0.008, 0.012, 0, y - 0.08 - q * 0.022, -0.22, G); b.box(0.05, 0.05, 0.014, 0.13, y + 0.19, -0.22, G);
      b.box(0.42, 0.3, 0.012, 0, y + 0.115, 0.188, 0x3a4a56); for (let q = 0; q < 24; q++) b.sphere(0.036, -0.165 + (q % 6) * 0.066, y + 0.0 + (q / 6 | 0) * 0.058, 0.186 - (q % 2) * 0.008, C[(q * 5 + (q / 6 | 0)) % 6], 10); b.box(0.42, 0.012, 0.03, 0, y + 0.268, 0.2, G); b.box(0.42, 0.012, 0.03, 0, y - 0.04, 0.2, G); b.box(0.15, 0.1, 0.006, 0.12, y + 0.205, 0.232, 0xfff6d8); b.box(0.13, 0.035, 0.008, 0.12, y + 0.225, 0.233, c);
      b.box(0.44, 0.21, 0.02, 0, y - 0.16, 0.19, c); b.cyl(0.062, 0.066, 0.02, 0.09, y - 0.14, 0.206, W, 24, Math.PI / 2); b.cyl(0.034, 0.038, 0.026, 0.09, y - 0.14, 0.222, G, 18, Math.PI / 2); b.box(0.1, 0.022, 0.024, 0.09, y - 0.14, 0.24, W); b.box(0.008, 0.032, 0.008, 0.185, y - 0.12, 0.203, K); b.cyl(0.062, 0.062, 0.02, -0.11, y - 0.17, 0.2, G, 22, Math.PI / 2); b.cyl(0.052, 0.052, 0.024, -0.11, y - 0.17, 0.2, K, 22, Math.PI / 2); } } },
  capsule: { jp: 'カプセル', mat: 'plastic', size: [0.09, 0.09, 0.09], mass: 0.03, cap: 96, pickup: 'capsule', debris: [0xf0d040], tint: [0xffe060, 0xff80b0, 0x80e0a0, 0xa080ff, 0xffa050],
    desc: 'なにが入っているかな。さわると開けられます。',
    build: b => { b.sphere(0.045, 0, 0, 0, W, 8); b.cyl(0.046, 0.046, 0.008, 0, 0, 0, 0xd0d0d0, 8); } },
  fishbox: { jp: '発泡スチロールの箱', mat: 'plastic', size: [0.6, 0.3, 0.42], mass: 1.5, cap: 64, debris: [0xf8f8f8, 0xe8e8e8], drops: [['fish', 3]],
    desc: '魚を氷ごと運ぶ白い箱。河岸（かし）の朝はこの箱が山になる。軽くて、きゅっと鳴る。',
    build: b => { b.box(0.6, 0.3, 0.42, 0, 0, 0, 0xf6f6f4); b.box(0.52, 0.02, 0.34, 0, 0.145, 0, 0xc8e0f0); b.box(0.3, 0.03, 0.08, 0, 0.16, 0, 0x8aa0b8); } },
  fish: { jp: 'さかな', mat: 'cloth', size: [0.3, 0.06, 0.1], mass: 0.4, cap: 64, pickup: 'food', debris: [0x8aa0b8],
    desc: 'ぴちぴち。',
    build: b => { b.sphere(0.12, 0, 0, 0, 0x8aa0b8, 6, 1, 0.25, 0.4); b.cone(0.05, 0.08, -0.14, 0, 0, 0x6a8098, 4, 0, 0, -Math.PI / 2); } },
  fruit: { jp: 'くだもの', mat: 'plant', size: [0.1, 0.1, 0.1], mass: 0.2, cap: 96, pickup: 'food', debris: [0xd03a2a], tint: [0xff5040, 0xffb030, 0x90c040],
    desc: 'ころころ。さわると食べます。',
    build: b => { b.sphere(0.05, 0, 0, 0, W, 7); b.cyl(0.005, 0.005, 0.03, 0, 0.055, 0, 0x4a3a20, 4); } },
  bookwagon: { jp: '古本のワゴン', mat: 'wood', size: [1.1, 0.85, 0.5], mass: 25, cap: 32, debris: [0x7a5a38, 0xe8dcc0], drops: [['book', 8]],
    desc: '店先の均一本ワゴン。「どれでも100円」。神保町では、本が日に焼けないように店は北向きに並んでいます。',
    build: b => { b.box(1.1, 0.06, 0.5, 0, 0.2, 0, 0x7a5a38); b.box(1.1, 0.2, 0.03, 0, 0.3, 0.235, 0x7a5a38); b.box(1.1, 0.2, 0.03, 0, 0.3, -0.235, 0x7a5a38); for (const x of [-0.5, 0.5]) for (const z of [-0.2, 0.2]) b.box(0.05, 0.6, 0.05, x, -0.12, z, 0x5a4028); for (let i = 0; i < 16; i++) b.box(0.055, 0.2, 0.3, -0.48 + i * 0.064, 0.33, 0, [0xc8b890, 0x8a4a3a, 0x3a5a7a, 0xe8e0c8, 0x4a6a4a, 0xa87a40][i % 6], 0, 0, (hash2(i, 3) - 0.5) * 0.2); } },
  book: { jp: '古本', mat: 'paper', size: [0.15, 0.035, 0.21], mass: 0.3, cap: 128, debris: [0xe8dcc0], tint: [0xfff0d0, 0xd09080, 0x80a0c0, 0xa0c0a0, 0xe0c080],
    desc: 'だれかが読んだ本。次の読み手を待っている。',
    build: b => { b.box(0.15, 0.035, 0.21, 0, 0, 0, W); b.box(0.14, 0.028, 0.2, 0.006, 0, 0, 0xf4eedc); } },
  drum: { jp: 'ドラム缶', mat: 'metal', size: [0.58, 0.9, 0.58], mass: 22, cap: 32, debris: [0x3a6a9a, 0x8a5a30], tint: [0xffffff, 0xff9070, 0x90d0a0],
    desc: 'からっぽのドラム缶。たたくと、ぼうんと長くひびく。',
    build: b => { b.cyl(0.29, 0.29, 0.9, 0, 0, 0, 0x3a6a9a, 14); for (const y of [-0.3, 0, 0.3]) b.cyl(0.3, 0.3, 0.03, 0, y, 0, 0x2a5a8a, 14); b.cyl(0.27, 0.27, 0.02, 0, 0.445, 0, 0x4a7aaa, 14); } },
  barricade: { jp: '工事のバリケード', mat: 'plastic', size: [1.2, 0.8, 0.45], mass: 5, cap: 48, debris: [0xf0c020, 0x222222],
    desc: '東京はいつもどこかが工事中。「ご迷惑をおかけします」のおじぎの絵でおなじみ。',
    build: b => { for (const x of [-0.55, 0.55]) for (const s of [-1, 1]) b.box(0.04, 0.82, 0.04, x, 0, s * 0.14, 0xf0c020, 0, s * -0.3); b.box(1.2, 0.16, 0.03, 0, 0.22, 0, 0xf0c020); for (let i = 0; i < 5; i++) b.box(0.1, 0.16, 0.034, -0.48 + i * 0.24, 0.22, 0, 0x222222, 0, 0, 0.5); b.box(1.2, 0.1, 0.03, 0, -0.1, 0, 0xf0f0f0); } },
  maneki: { jp: '招き猫', mat: 'ceramic', size: [0.3, 0.42, 0.26], mass: 2, cap: 32, debris: [0xf8f8f0, 0xd03030, 0xe8c020],
    desc: '右手は金運、左手は人をまねく。浅草の今戸や世田谷の豪徳寺が発祥の地と言われています。',
    build: b => { b.sphere(0.13, 0, -0.07, 0, 0xf8f8f0, 8, 1, 1.1, 0.9); b.sphere(0.11, 0, 0.1, 0, 0xf8f8f0, 8); b.cone(0.04, 0.07, -0.07, 0.2, 0, 0xf8f8f0, 4); b.cone(0.04, 0.07, 0.07, 0.2, 0, 0xf8f8f0, 4); b.box(0.2, 0.025, 0.2, 0, 0.0, 0.01, 0xd03030); b.sphere(0.03, 0, -0.03, 0.115, 0xe8c020, 6); b.sphere(0.04, 0.12, 0.14, 0.03, 0xf8f8f0, 6, 1, 1.6, 1); b.box(0.09, 0.12, 0.02, 0, -0.12, 0.12, 0xe8c020); } },
  daruma: { jp: 'だるま', mat: 'paper', size: [0.34, 0.36, 0.34], mass: 1.5, cap: 32, debris: [0xc8201c, 0xf8f0e0], wobble: true,
    desc: '七転び八起き。何度たおしても起き上がる、張り子の縁起もの。',
    build: b => { b.sphere(0.17, 0, 0, 0, 0xc8201c, 10, 1, 1.05, 1); b.sphere(0.11, 0, 0.04, 0.085, 0xf8f0e0, 8, 1, 0.9, 0.7); b.sphere(0.025, -0.04, 0.06, 0.16, 0x111111, 5); b.sphere(0.025, 0.04, 0.06, 0.16, 0xffffff, 5); b.box(0.12, 0.012, 0.01, 0, 0.1, 0.155, 0x111111); b.box(0.1, 0.06, 0.01, 0, -0.06, 0.168, 0xe8c020); } },
};
for (const k in PROP_TYPES) { PROP_TYPES[k].id = k; PROP_TYPES[k].m = MATERIALS[PROP_TYPES[k].mat]; }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _a = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _po = {};
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const GC = 3; // 小物を探す格子（m）

export class Props {
  constructor(scene, world) {
    this.world = world; this.list = []; this.awake = []; this.grid = new Map(); this.debris = []; this.onEvent = null;
    this.mesh = {}; this.free = {}; this.pool = {};
    const mats = {}, matOf = m => mats[m] ||= propMaterial(world.D, m), lab = labelMaterial(); // 刷り物は、字の形が読めたあとに描く
    for (const k in PROP_TYPES) {
      const t = PROP_TYPES[k], b = new GeoBuilder(); t.build(b);
      const mt = t.near ? tintWhite(propMaterial(world.D, t.mat)) : matOf(t.mat), g = b.build(), im = new THREE.InstancedMesh(g, mt, t.cap); // im は大きさ・色の置き場。描くのは pool（見える分だけ）
      for (let i = 0; i < t.cap; i++) { im.setMatrixAt(i, ZERO); im.setColorAt(i, _c.set(0xffffff)); }
      let hi = [[g, mt]], lo = null; if (t.near) { const nb = new GeoBuilder(); t.build(nb, true); hi = [[nb.build(), mt]]; lo = [[g, mt]]; }
      const F = FINE_PROPS[k]; if (F || !t.near) { const fb = new FineBuilder(), lb = new GeoBuilder(true); if (!F || !F.over) t.build(fb); if (F && F.f(fb, lb)) greens(fb); hi = [[fb.build(), mt]]; if (!lb.empty) hi.push([lb.build(), lab]); lo = [[g, mt]]; } // 手の届く近さでは、角を丸めて印刷までつけた形 // 自転車は、近くだけスポークまである形
      this.pool[k] = new Pool(scene, { name: 'prop-' + k, hi, lo, sh: [[g, mt]], near: 14, far: 30, res: 64, r: Math.hypot(...t.size) * 0.5, px: 1.6, cap: Math.min(t.cap, 64) });
      this.mesh[k] = im; this.free[k] = Array.from({ length: t.cap }, (_, i) => t.cap - 1 - i);
      t.r = Math.max(t.size[0], t.size[2]) * 0.5;
    }
    // 破片
    this.dMax = 700; this.dMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.75 }), this.dMax); this.dMesh.frustumCulled = false; this.dMesh.castShadow = true;
    for (let i = 0; i < this.dMax; i++) { this.dMesh.setMatrixAt(i, ZERO); this.dMesh.setColorAt(i, _c.set(0xffffff)); }
    scene.add(this.dMesh); this.dFree = Array.from({ length: this.dMax }, (_, i) => i);
    this.stats = { broken: 0 };
  }
  /** 画質ごとの、近い形と絵の切り替えの距離 */
  quality(q) { for (const k in this.pool) { const t = PROP_TYPES[k], big = Math.min(1.5, Math.max(0.55, Math.hypot(...t.size) / 1.4)), o = this.pool[k].o; o.near = (q === 'high' ? 17 : q === 'mid' ? 13 : 7) * big; o.far = (q === 'high' ? 38 : q === 'mid' ? 30 : 18) * big; } }
  /** 見える小物だけを並べる。描く直前に呼ぶ */
  arrange(sunFar) { for (const k in this.pool) this.pool[k].update(sunFar); this.dMesh.visible = this.debris.length > 0; }
  gk(x, z) { return Math.floor(x / GC) * 100003 + Math.floor(z / GC); }
  gridAdd(p) { const k = this.gk(p.x, p.z); p.gk = k; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(p); }
  gridDel(p) { const a = this.grid.get(p.gk); if (a) { const i = a.indexOf(p); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); } if (!a.length) this.grid.delete(p.gk); } }
  /** 小物を 1 つ置く。空きがなければ null */
  spawn(type, x, z, rot, y, ch, id) {
    const t = PROP_TYPES[type], fr = this.free[type]; if (!t || !fr.length) return null;
    const p = { t, type, i: fr.pop(), x, z, y: y !== undefined ? y : groundY(x, z) + t.size[1] / 2, q: new THREE.Quaternion().setFromAxisAngle(_up, rot || 0), vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, awake: false, hp: t.m.tough * (0.6 + Math.cbrt(t.mass) * 0.35), ch, id, dead: false, rest: 0, dent: 0, sc: 1, born: performance.now() };
    if (t.tint) { const h = hash2(x * 7, z * 7, 5); this.mesh[type].setColorAt(p.i, _c.set(t.tint[h * t.tint.length | 0])); this.mesh[type].instanceColor.needsUpdate = true; }
    { const im = this.mesh[type]; p.m = im.instanceMatrix.array.subarray(p.i * 16, p.i * 16 + 16); p.c = im.instanceColor.array.subarray(p.i * 3, p.i * 3 + 3); p.s = 1; this.pool[type].items.push(p); }
    this.solid(p, rot || 0, t.size[1] / 2);
    this.list.push(p); this.gridAdd(p); this.write(p); return p;
  }
  /** 止まっている物の当たり判定。立っていれば箱の形、倒れていれば円 */
  solid(p, yaw, sup) {
    const t = p.t, S = t.size; if (Math.min(Math.max(S[0], S[2]), S[1]) < 0.2 || p.col) return; let up = yaw; const box = Math.abs(S[0] - S[2]) > 0.12;
    if (yaw === null) { const e = _m.makeRotationFromQuaternion(p.q).elements; up = Math.abs(e[5]) > 0.9 ? Math.atan2(e[8], e[10]) : null; }
    p.col = addCollider({ x: p.x, z: p.z, hw: box && up !== null ? S[0] * 0.48 : up === null ? (t.r + Math.min(...S) * 0.5) * 0.5 : t.r * 0.92, hd: S[2] * 0.48, round: !(box && up !== null), rot: up === null ? 0 : -up, y0: p.y - sup, y1: p.y + sup, mat: t.mat, prop: p, thin: !t.solid });
  }
  write(p) { _s.set(p.sc * (1 - p.dent * 0.12), p.sc * (1 - p.dent * 0.05), p.sc); _m.compose(_v.set(p.x, p.y, p.z), p.q, _s); const im = this.mesh[p.type]; im.setMatrixAt(p.i, _m); im.instanceMatrix.needsUpdate = true; }
  remove(p) {
    if (p.dead) return; p.dead = true; this.gridDel(p); this.pool[p.type].remove(p);
    const im = this.mesh[p.type]; im.setMatrixAt(p.i, ZERO); im.instanceMatrix.needsUpdate = true; this.free[p.type].push(p.i);
    if (p.col) { removeCollider(p.col); p.col = null; }
    const i = this.list.indexOf(p); if (i >= 0) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); }
    const j = this.awake.indexOf(p); if (j >= 0) { this.awake[j] = this.awake[this.awake.length - 1]; this.awake.pop(); }
  }
  spawnChunk(ch) {
    ch.propObjs = [];
    ch.props.forEach((d, i) => { const id = ch.k + ':' + i; if (this.world.broken.has(id)) return; const p = this.spawn(d.type, d.x, d.z, d.rot, undefined, ch, id); if (p) ch.propObjs.push(p); });
  }
  freeChunk(ch) { if (ch.propObjs) { for (const p of ch.propObjs) this.remove(p); ch.propObjs = null; } }
  wake(p) { if (!p.awake && !p.dead) { p.awake = true; p.rest = 0; this.awake.push(p); if (p.col) { removeCollider(p.col); p.col = null; } } }
  /** 力を加える（J = 力積 kg·m/s）。dmg = こわす力 */
  impulse(p, jx, jy, jz, dmg = 0, quiet = false) {
    if (p.dead) return;
    const t = p.t, im = 1 / t.mass;
    if (t.mass > 100 && Math.hypot(jx, jy, jz) < t.mass * 1.2) { // 重い物は動かない。音だけ
      if (!quiet) Sound.impact(t.mat, Math.min(1.2, 0.3 + dmg * 0.25), p.x, p.y, p.z, t.size[1]);
      if (dmg > 0) this.damage(p, dmg);
      return;
    }
    this.wake(p);
    p.vx += jx * im; p.vy += jy * im; p.vz += jz * im;
    const sp = Math.hypot(jx, jz) * im;
    p.wx += jz * im * 1.4 + (Math.random() - 0.5) * sp; p.wz -= jx * im * 1.4 + (Math.random() - 0.5) * sp; p.wy += (Math.random() - 0.5) * sp * 2;
    const vmax = 7, v = Math.hypot(p.vx, p.vy, p.vz); if (v > vmax) { p.vx *= vmax / v; p.vy *= vmax / v; p.vz *= vmax / v; }
    if (!quiet) Sound.impact(t.mat, Math.min(1.3, 0.25 + sp * 0.12 + dmg * 0.2), p.x, p.y, p.z, t.size[1]);
    if (dmg > 0) this.damage(p, dmg);
  }
  damage(p, dmg) {
    if (p.dead || p.t.m.brk === 'none') return;
    p.hp -= dmg;
    if (p.t.m.brk === 'dent' || p.t.m.brk === 'crumple') { p.dent = Math.min(3, p.dent + dmg * 0.25); this.write(p); }
    if (p.t.use === 'vend' && dmg > 0.8 && (p.dropped = (p.dropped || 0) + 1) <= 3) this.drop(p, 'can', 1); // たたくと 1 本出てくる
    if (p.hp <= 0) this.shatter(p);
  }
  drop(p, type, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = p.t.r * 0.6;
      const o = this.spawn(type, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, Math.random() * 6, p.y + 0.1); if (!o) return;
      this.wake(o); o.vx = Math.cos(a) * (0.3 + Math.random() * 0.8); o.vz = Math.sin(a) * (0.3 + Math.random() * 0.8); o.vy = 0.6 + Math.random() * 0.8; o.wx = (Math.random() - 0.5) * 5; o.wz = (Math.random() - 0.5) * 5;
    }
  }
  /** こわれる。素材ごとに破片の形と飛び方が変わる */
  shatter(p) {
    const t = p.t, brk = t.m.brk, vol = t.size[0] * t.size[1] * t.size[2];
    Sound.shatter(t.mat, p.x, p.y, p.z, t.size[1]);
    const n = Math.min(26, Math.round((brk === 'shatter' ? 16 : brk === 'splinter' ? 10 : brk === 'tear' ? 9 : 8) * (0.6 + Math.cbrt(vol) * 1.2)));
    for (let i = 0; i < n; i++) {
      const col = t.debris[Math.random() * t.debris.length | 0];
      let sx, sy, sz, grav = 1, drag = 0;
      if (brk === 'shatter') { const s = 0.03 + Math.random() * 0.07; sx = s; sy = s * 0.25; sz = s * 1.4; }                 // するどい破片
      else if (brk === 'splinter') { sx = 0.04 + Math.random() * 0.05; sy = 0.02; sz = 0.2 + Math.random() * t.r * 1.2; }     // 細長い板
      else if (brk === 'tear') { sx = 0.1 + Math.random() * 0.15; sy = 0.006; sz = 0.1 + Math.random() * 0.15; grav = 0.25; drag = 2.5; } // ひらひら舞う紙
      else if (brk === 'burst') { const s = 0.05 + Math.random() * 0.08; sx = s; sy = s * 0.4; sz = s; grav = 0.6; drag = 1.2; }
      else if (brk === 'crumble') { const s = 0.08 + Math.random() * 0.16; sx = s; sy = s * 0.8; sz = s * 0.9; }
      else { const s = 0.06 + Math.random() * 0.12; sx = s; sy = s * 0.5; sz = s * 0.8; }
      const a = Math.random() * 6.28, sp = (brk === 'crumble' ? 0.4 : 0.8) + Math.random() * 1.3;
      this.addDebris(p.x + (Math.random() - 0.5) * t.size[0], p.y + (Math.random() - 0.5) * t.size[1], p.z + (Math.random() - 0.5) * t.size[2], Math.cos(a) * sp + p.vx * 0.5, 0.5 + Math.random() * 1.7, Math.sin(a) * sp + p.vz * 0.5, sx, sy, sz, col, t.mat, grav, drag);
    }
    if (t.drops) for (const [ty, k] of t.drops) this.drop(p, ty, k);
    if (p.id) this.world.broken.add(p.id);
    this.stats.broken++;
    if (this.onEvent) this.onEvent('break', p);
    this.remove(p);
  }
  addDebris(x, y, z, vx, vy, vz, sx, sy, sz, col, mat, grav = 1, drag = 0) {
    if (!this.dFree.length) { const o = this.debris.shift(); if (!o) return; this.dFree.push(o.i); }
    const i = this.dFree.pop();
    this.debris.push({ i, x, y, z, vx, vy, vz, sx, sy, sz, rx: Math.random() * 6, ry: Math.random() * 6, wr: (Math.random() - 0.5) * 14, life: 5 + Math.random() * 4, mat, grav, drag, hit: 0 });
    this.dMesh.setColorAt(i, _c.set(col)); this.dMesh.instanceColor.needsUpdate = true;
  }
  /** 葉っぱ・ほこりなど、当たり判定のない小さな粒 */
  puff(x, y, z, col, n = 6, mat = 'plant') { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; this.addDebris(x, y, z, Math.cos(a) * 1.5, 1 + Math.random() * 2, Math.sin(a) * 1.5, 0.08, 0.005, 0.06, col, mat, 0.2, 2.5); } }

  near(x, z, r, fn) {
    const x0 = Math.floor((x - r) / GC), x1 = Math.floor((x + r) / GC), z0 = Math.floor((z - r) / GC), z1 = Math.floor((z + r) / GC);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const a = this.grid.get(gx * 100003 + gz); if (a) for (let i = a.length - 1; i >= 0; i--) { const p = a[i]; if (p && !p.dead) fn(p); } }
  }
  /** いちばん近い小物（しらべる・さわる用） */
  nearest(x, y, z, r) { let best = null, bd = r; this.near(x, z, r, p => { if (Math.abs(p.y - y - 0.4) > 1.6) return; const d = Math.hypot(p.x - x, p.z - z) - p.t.r; if (d < bd) { bd = d; best = p; } }); return best; }
  /** 動く円（くまや車）が小物にふれる。物は飛ばさず、ふれた面の速さまで地面をすべるだけ。重い物は動かず、くまのほうが止まる（this.bx, bz に押しもどす量） */
  pushBy(x, y, z, r, vx, vz, mass, h = 1, dt = 0) {
    if (mass < 100) return this.lean(x, y, z, r, vx, vz, h, dt);
    const sp = Math.hypot(vx, vz), car = mass > 100; let slow = 0; this.bx = this.bz = 0;
    this.near(x, z, r + 1.2, p => {
      const t = p.t, m = t.mass; if (p.y - t.size[1] / 2 > y + h || p.y + t.size[1] / 2 < y + 0.05) return;
      if (m > 100 && mass < 400) return; // 動かない物は、当たり判定の箱が受け持つ
      let dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), nx, nz, over;
      if (p.col) { if (!pushOut(p.col, x, z, r + (car ? 0.12 : 0.03), _po)) return; nx = -_po.nx; nz = -_po.nz; over = 0; }
      else { const R = r + t.r * 0.8; if (d >= R || d < 1e-4) return; nx = dx / d; nz = dz / d; over = R - d; }
      const vn = vx * nx + vz * nz; if (vn <= 0.05) { if (over > 0) { p.x += nx * over * 0.3; p.z += nz * over * 0.3; if (!p.awake) this.write(p); } return; }
      const big = Math.min(Math.max(t.size[0], t.size[2]), t.size[1]) >= 0.2, k = car ? Math.min(1, 900 / (900 + m)) : m > 14 ? 0 : mass / (mass + m * 2.2); // 重いほど、おそくなる
      if (!k) return;
      const first = !p.awake; this.wake(p); const cur = p.vx * nx + p.vz * nz, want = Math.min(car ? 9 : 3.2, vn * k), dv = Math.max(0, want - cur);
      p.vx += nx * dv; p.vz += nz * dv; if (car && first) { p.vy += Math.min(0.9, vn * 0.07); p.wx += nz * vn * 0.25; p.wz -= nx * vn * 0.25; } else if (!big) { p.wx += nz * dv * 1.5; p.wz -= nx * dv * 1.5; }
      if (over > 0) { const q = big && !car ? 0.45 : 1; p.x += nx * over * q; p.z += nz * over * q; if (!car) { this.bx -= nx * over * (1 - q); this.bz -= nz * over * (1 - q); } }
      if (first) { Sound.impact(t.mat, Math.min(1, 0.12 + vn * (car ? 0.1 : 0.05)), p.x, p.y, p.z, t.size[1]); if (car && vn > 2.5) this.damage(p, vn * 0.35); }
      if (big && !p.dead) slow += 1 - k;
      if (t.bell && !p.rang) { p.rang = true; Sound.bikeBell(p.x, p.y, p.z); }
    });
    return slow;
  }
  /** くまがふれる。ふれただけでは動かない。くまのほうが止まる。
   *  同じ向きにぎゅっと押しつづけると（dt を渡したとき）、軽い物から、ずるずると少しずつ動く。はなせば、その場で止まる */
  lean(x, y, z, r, vx, vz, h, dt) {
    let slow = 0; this.bx = this.bz = 0;
    this.near(x, z, r + 1.2, p => {
      const t = p.t, m = t.mass; if (p.y - t.size[1] / 2 > y + h || p.y + t.size[1] / 2 < y + 0.05 || m > 100) return;
      const small = Math.min(Math.max(t.size[0], t.size[2]), t.size[1]) < 0.2; let dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), nx, nz, over;
      if (p.col) { if (!pushOut(p.col, x, z, r + 0.03, _po)) return; nx = -_po.nx; nz = -_po.nz; over = 0; }
      else { const R = r + t.r * (small ? 0.8 : 0.85); if (d >= R || d < 1e-4) return; nx = dx / d; nz = dz / d; over = R - d; }
      const vn = vx * nx + vz * nz;
      if (small) { if (vn < 0.1) return; if (!p.awake) Sound.impact(t.mat, 0.1, p.x, p.y, p.z, t.size[1]); this.wake(p); const cur = p.vx * nx + p.vz * nz, dv = Math.max(0, Math.min(0.7, vn * 0.4) - cur); p.vx += nx * dv; p.vz += nz * dv; return; } // 空きかんなどは、足でころがす
      this.bx -= nx * over; this.bz -= nz * over; if (!dt || vn < 0.4) return;
      const now = this.time || 0; if (now - (p.pt || -9) > 0.25) p.press = 0; p.pt = now; p.press += dt; slow = 1; if (m > 26 || p.press < 0.3 + m * 0.035) return;
      const v = 0.8 / (1 + m * 0.3), first = !p.awake; this.wake(p); p.vx = nx * v; p.vz = nz * v; p.slide = now; if (first || now - (p.snd || 0) > 0.4) { p.snd = now; Sound.scrape(t.mat, 0.25, p.x, p.y, p.z); }
    });
    return slow;
  }
  /** たたく。前方の小物に力を加える */
  punch(x, y, z, dx, dz, power) {
    let hit = null;
    this.near(x + dx * 0.7, z + dz * 0.7, 1.3, p => {
      const px = p.x - x, pz = p.z - z, d = Math.hypot(px, pz); if (d > 1.35 + p.t.r) return;
      if (d > 0.3 && (px * dx + pz * dz) / d < 0.35) return;
      if (Math.abs(p.y - y - 0.4) > 1.3) return;
      const j = Math.min(power * 28, p.t.mass * 1.1 * Math.sqrt(power)) * (0.8 + Math.random() * 0.3); // 軽い物でも、飛ばさず、押し倒すくらい
      this.impulse(p, dx * j, j * 0.12, dz * j, power * (0.9 + Math.random() * 0.5)); hit = p;
    });
    return hit;
  }

  update(dt, time, eye) { 
    dt = Math.min(dt, 0.033); this.time = time;
    // 起きている小物だけ動かす
    for (let k = this.awake.length - 1; k >= 0; k--) {
      const p = this.awake[k], t = p.t, m = t.m;
      p.vy -= 18 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      // 回転
      const w = Math.hypot(p.wx, p.wy, p.wz);
      if (w > 1e-3) { _q.setFromAxisAngle(_a.set(p.wx / w, p.wy / w, p.wz / w), w * dt); p.q.premultiply(_q).normalize(); }
      // 箱として、いま地面に一番近い点までの高さを求める
      const e = _m.makeRotationFromQuaternion(p.q).elements, hx = t.size[0] / 2, hy = t.size[1] / 2, hz = t.size[2] / 2;
      const sup = Math.abs(e[1]) * hx + Math.abs(e[5]) * hy + Math.abs(e[9]) * hz;
      const g = groundY(p.x, p.z);
      let contact = false;
      if (p.y - sup < g) {
        p.y = g + sup; contact = true;
        if (p.vy < -1.4) { const st = Math.min(1.2, -p.vy * 0.09 * Math.cbrt(t.mass) * 0.5 + 0.1); Sound.impact(t.mat, st, p.x, p.y, p.z, t.size[1]); if (-p.vy > 5) this.damage(p, -p.vy * 0.05 * (m.brk === 'shatter' ? 3 : 1)); if (p.dead) continue; }
        p.vy = p.vy < -0.8 ? -p.vy * m.rest : 0;
        const f = Math.exp(-(p.slide && time - p.slide < 0.5 ? 14 : m.fric * 5) * dt); p.vx *= f; p.vz *= f;
        const round = t.size[0] === t.size[2] && sup < hy * 0.99; // 円い物は転がる
        const wf = Math.exp(-(round ? 1.2 : 6) * dt); p.wx *= wf; p.wz *= wf; p.wy *= Math.exp(-4 * dt);
        if (round) { p.wx = p.wx * 0.9 + (p.vz / Math.max(0.03, hx)) * 0.1; p.wz = p.wz * 0.9 - (p.vx / Math.max(0.03, hx)) * 0.1; }
        // 一番「上」を向いている軸を真上に合わせる向きへ、少しずつ倒れこむ
        const ax = Math.abs(e[1]), ay = Math.abs(e[5]), az = Math.abs(e[9]);
        let ex, ey, ez; if (t.wobble) { ex = e[4]; ey = e[5]; ez = e[6]; } else if (ay >= ax && ay >= az) { ex = e[4]; ey = e[5]; ez = e[6]; } else if (ax >= az) { ex = e[0]; ey = e[1]; ez = e[2]; } else { ex = e[8]; ey = e[9]; ez = e[10]; }
        const sg = t.wobble ? 1 : (ey < 0 ? -1 : 1);
        _a.set(ex, ey, ez); _q2.setFromUnitVectors(_a, _v.set(0, sg, 0));
        const sl = Math.hypot(p.vx, p.vz) + w * 0.2;
        if (sl < 3 || t.wobble) { const kk = Math.min(1, dt * (t.wobble ? 5 : 9) * (1 - Math.min(1, sl / 3) * 0.7)); _q.identity().slerp(_q2, kk); p.q.premultiply(_q).normalize(); }
      } else { const air = Math.exp(-0.3 * dt); p.wx *= air; p.wz *= air; }
      // 人・くま・車に当たったら、はね返って止まる
      if (this.bodies && Math.hypot(p.vx, p.vz) > 0.25) for (const o of this.bodies) { if (o.hide || o.sit) continue; const dx = p.x - o.x, dz = p.z - o.z, R = t.r * 0.8 + 0.2; if (Math.abs(dx) > R || Math.abs(dz) > R || Math.abs(p.y - o.y - 0.8) > 1.1) continue; const d = Math.hypot(dx, dz); if (d >= R || d < 1e-4) continue; const nx = dx / d, nz = dz / d, vn = p.vx * nx + p.vz * nz; p.x += nx * (R - d); p.z += nz * (R - d); if (vn < 0) { p.vx -= 1.15 * vn * nx; p.vz -= 1.15 * vn * nz; } }
      // 建物や柱に当たる
      const cols = collidersNear(p.x, p.z);
      if (cols) for (let i = 0; i < cols.length; i++) {
        const c = cols[i]; if (c.prop === p || c.y1 < p.y - sup + 0.1 || c.y0 > p.y + sup) continue;
        if (pushOut(c, p.x, p.z, t.r * 0.7, _po)) {
          p.x += _po.x; p.z += _po.z; const vn = p.vx * _po.nx + p.vz * _po.nz;
          if (vn < 0) { p.vx -= (1 + m.rest) * vn * _po.nx; p.vz -= (1 + m.rest) * vn * _po.nz; if (vn < -2) { Sound.impact(t.mat, Math.min(1.2, -vn * 0.1), p.x, p.y, p.z, t.size[1]); if (vn < -6) this.damage(p, -vn * 0.06 * (m.brk === 'shatter' ? 3 : 1)); } }
        }
      }
      if (p.dead) continue;
      // ほかの小物に当たる（ドミノ倒し）
      const sp = Math.hypot(p.vx, p.vz);
      if (sp > 0.6) this.near(p.x, p.z, t.r + 0.8, o => {
        if (o === p || o.dead) return; const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), R = (t.r + o.t.r) * 0.75; if (d >= R || d < 1e-4 || Math.abs(o.y - p.y) > (t.size[1] + o.t.size[1]) / 2) return;
        const nx = dx / d, nz = dz / d, vn = (p.vx - o.vx) * nx + (p.vz - o.vz) * nz; if (vn <= 0.3) return;
        const mu = t.mass * o.t.mass / (t.mass + o.t.mass), j = (1 + 0.3) * vn * mu;
        p.vx -= nx * j / t.mass; p.vz -= nz * j / t.mass;
        this.impulse(o, nx * j, j * 0.15, nz * j, vn > 5 ? vn * 0.04 * Math.min(3, t.mass / 5) : 0, vn < 1.5);
        if (vn > 6 && m.brk === 'shatter') this.damage(p, vn * 0.1);
      });
      if (p.dead) continue;
      // 止まったら眠らせる
      if (contact && sp < 0.12 && Math.abs(p.vy) < 0.3 && Math.hypot(p.wx, p.wy, p.wz) < 0.4) { p.rest += dt; if (p.rest > 0.5) { p.awake = false; p.vx = p.vy = p.vz = p.wx = p.wy = p.wz = 0; this.awake[k] = this.awake[this.awake.length - 1]; this.awake.pop(); this.solid(p, null, sup); } } else p.rest = 0;
      if (p.y < -30) { this.remove(p); continue; }
      const nk = this.gk(p.x, p.z); if (nk !== p.gk) { this.gridDel(p); this.gridAdd(p); }
      this.write(p);
    }
    // 破片
    const D = this.debris;
    for (let k = D.length - 1; k >= 0; k--) {
      const d = D[k]; d.life -= dt;
      if (d.life <= 0) { this.dMesh.setMatrixAt(d.i, ZERO); this.dFree.push(d.i); D[k] = D[D.length - 1]; D.pop(); continue; }
      d.vy -= 18 * d.grav * dt; if (d.drag) { const f = Math.exp(-d.drag * dt); d.vx *= f; d.vz *= f; if (d.vy < -1.2) d.vy = -1.2; d.vx += Math.sin(time * 3 + d.i) * dt * 2; }
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.wr * dt; d.ry += d.wr * 0.7 * dt;
      const g = groundY(d.x, d.z) + d.sy * 0.5 + 0.01;
      if (d.y < g) { d.y = g; if (d.vy < -2 && d.hit < 2) { d.hit++; Sound.impact(d.mat, 0.12 + Math.random() * 0.15, d.x, d.y, d.z, 0.15); } d.vy = d.vy < -1.5 ? -d.vy * 0.3 : 0; d.vx *= 0.6; d.vz *= 0.6; d.wr *= 0.5; if (Math.abs(d.vy) < 0.01) { d.rx = 0; d.wr = 0; } }
      const sc = d.life < 0.6 ? d.life / 0.6 : 1;
      _q.setFromEuler(new THREE.Euler(d.rx, d.ry, 0)); _m.compose(_v.set(d.x, d.y, d.z), _q, _s.set(d.sx * sc, d.sy * sc, d.sz * sc)); this.dMesh.setMatrixAt(d.i, _m);
    }
    this.dMesh.instanceMatrix.needsUpdate = true;
  }
}
