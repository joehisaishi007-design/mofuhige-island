// 名の知れた建物を、一棟ずつ本物の外観に合わせる。形と高さは PLATEAU、場所は OpenStreetMap / Overture の建物名から。広告の中身は架空（ads.js）。
import { WIDE, TALL, SQ } from './ads.js';
import { hash2 } from './field.js';

/* 1 行 = [x, z, 直すところ, 板の一覧]
   板: [種類, 向き(北0 東90 の度), 横の位置(-1〜1), 高さの位置(0〜1、2階の床から軒まで), 幅m, 高さm]   種類: 'v'=大型ビジョン、数字=広告の番号
   blank=窓のない壁（百貨店や量販店）  style / skin / tint は city.js の番号と色 */
const F = [
  // ── 渋谷 ──
  [-4742, 2809, { style: 0, skin: 13, tint: 0xd4e2e8 }, [['v', 150, 0, 0.52, 21, 24]]],
  [-4689, 2814, { style: 3, skin: 8, tint: 0xdfeaff }, [['v', 225, 0, 0.72, 15, 8.4], [8, 225, -0.62, 0.3, 5, 10], [4, 225, 0.25, 0.28, 14, 7], [15, 180, 0, 0.6, 8, 8]]],
  [-4781, 2882, { style: 0, skin: 4, tint: 0xb9c9d2 }, [['v', 45, -0.2, 0.7, 14, 8], [9, 45, 0.7, 0.45, 5.5, 11], [2, 45, -0.2, 0.32, 14, 7], [10, 0, 0, 0.55, 6, 12]]],
  [-4783, 2816, { tint: 0xe8e6e0 }, [[12, 135, -0.4, 0.62, 7, 7], [11, 135, 0.5, 0.5, 5.5, 11], [14, 180, 0, 0.6, 6, 6]]],
  [-4890, 2841, { style: 3, skin: 8, tint: 0xe6e8ea, blank: 1 }, [['v', 110, 0, 0.42, 9, 6.5], [8, 65, 0, 0.5, 6, 12], [11, 160, 0, 0.5, 6, 12]]],
  [-4746, 2771, { skin: 10, tint: 0xd9dbdc, blank: 1 }, [[8, 120, 0.3, 0.55, 8, 16]]], [-4749, 2708, { skin: 10, tint: 0xd4d6d8, blank: 1 }, [[6, 120, 0, 0.6, 14, 7]]],
  [-4946, 2818, { style: 3, skin: 8, tint: 0xf0f0ee, blank: 1 }, [[7, 60, 0, 0.7, 16, 8], ['v', 60, 0, 0.3, 11, 6.2]]], [-4817, 2873, { blank: 1, tint: 0xf2f2f0 }, [[7, 0, 0, 0.6, 16, 8], [7, 180, 0, 0.6, 14, 7]]],
  [-4969, 2741, { blank: 1, tint: 0x2a2a2c, skin: 8 }, [[7, 90, 0, 0.55, 18, 9], [16, 0, 0, 0.6, 9, 9]]], [-4684, 2779, { style: 0, skin: 4, tint: 0xb5b8bf }, [[0, 225, 0, 0.75, 13, 6.5]]],
  // ── 新宿 ──
  [-4658, -834, { blank: 1, skin: 8, tint: 0xdfe0e0 }, [['v', 200, 0, 0.55, 15, 9.5], [4, 200, 0, 0.88, 14, 5]]], [-4702, -901, { style: 1, skin: 8, tint: 0xe4e4e2 }, [['v', 340, 0, 0.7, 16, 9], [1, 340, 0, 0.36, 15, 7.5], [9, 270, 0, 0.6, 6, 12]]],
  [-4609, -755, { blank: 1, skin: 8, tint: 0xf4f4f2 }, [[7, 180, 0, 0.72, 20, 10], [15, 180, -0.7, 0.32, 9, 9], [7, 0, 0, 0.7, 18, 9]]], [-4616, -953, { blank: 1, skin: 8, tint: 0x33302c }, [[7, 180, 0, 0.6, 14, 7], [10, 180, 0.8, 0.5, 4.5, 9], [16, 90, 0, 0.6, 8, 8]]],
  [-4550, -728, { style: 3 }, [[12, 200, 0, 0.6, 9, 9], [12, 90, 0, 0.6, 9, 9]]], [-4960, -372, { blank: 1, tint: 0xf0f0ee, skin: 8 }, [[7, 90, 0, 0.7, 15, 7.5]]], [-4966, -500, { blank: 1, tint: 0xece8dc, skin: 8 }, [[7, 90, 0, 0.6, 14, 7], [2, 0, 0, 0.6, 12, 6]]],
  [-4357, -715, { style: 6, skin: 11, tint: 0xd8c4a0 }, []], [-4406, -635, { style: 6, skin: 7, tint: 0xe6e4de }, []],
  // ── 池袋 ──
  [-3541, -5075, { blank: 1, skin: 8, tint: 0xf2f2f0 }, [['v', 250, 0, 0.72, 15, 8.5], [7, 250, 0, 0.35, 18, 9]]], [-3610, -5160, { blank: 1, skin: 8, tint: 0xf4f2ee }, [[7, 180, 0, 0.6, 16, 8]]], [-3656, -5155, { blank: 1, skin: 8, tint: 0xe8e8ea }, [[11, 90, 0, 0.55, 6, 12], [18, 0, 0, 0.6, 8, 8]]],
  // ── 秋葉原 ──
  [1732, -1407, { style: 3, skin: 8, tint: 0xeceae6 }, [[18, 270, -0.5, 0.75, 8, 8], [10, 270, 0.5, 0.6, 6, 12], [16, 270, -0.5, 0.35, 8, 8]]], [1725, -1724, { blank: 1, skin: 8, tint: 0x2e2c2a }, [[11, 270, 0, 0.55, 8, 16], [7, 180, 0, 0.7, 12, 6]]],
  [1642, -1558, { blank: 1, skin: 8, tint: 0xc8202a }, [[16, 90, 0, 0.62, 11, 11]]], [1728, -1507, { style: 0, skin: 13, tint: 0xb8c4cc }, [['v', 250, 0, 0.6, 9, 12]]], [1985, -1511, { blank: 1, skin: 8, tint: 0xdcdcda }, [[7, 270, 0, 0.7, 22, 11], [2, 270, -0.6, 0.35, 14, 7], [0, 200, 0, 0.6, 18, 9]]],
  // ── 銀座 ──
  [1071, 1556, { style: 0, skin: 13, tint: 0xcfdde4 }, []], [1123, 1497, { style: 1, skin: 11, tint: 0xd8c0a4 }, []], [1254, 1433, { style: 6, skin: 13, tint: 0xf4f6f6, blank: 1 }, []],
];
const at = new Map(); for (const f of F) { const k = Math.floor(f[0] / 32) + '_' + Math.floor(f[1] / 32); (at.get(k) || at.set(k, []).get(k)).push(f); }
export function famous(B) {
  const cx = Math.floor(B.X / 32), cz = Math.floor(B.Z / 32); let best = null, bd = 9;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const f of at.get((cx + i) + '_' + (cz + j)) || []) { const d = Math.hypot(f[0] - B.X, f[1] - B.Z); if (d < bd && B.area > 60) { bd = d; best = f; } }
  if (!best) return; if (!B.tower) Object.assign(B, best[2]); B.fam = best[3];
}
/** 向きに合う面をえらぶ */
export function faceAt(B, deg) { const a = deg * Math.PI / 180, dx = Math.sin(a), dz = -Math.cos(a); let b = null, bs = 0; for (const f of B.faces) { const c = -f.s * dx + f.c * dz, s = c > 0.55 ? c * c * Math.min(f.hw, 12) : 0; if (s > bs) { bs = s; b = f; } } return b; }
const BUSY = { neon: 0.62, electric: 0.8, commercial: 0.42, night: 0.45, izakaya: 0.3, youth: 0.3, ethnic: 0.35 };
/** この建物の壁に付ける板: [面, 種類, 横の中心, 高さの中心, 幅, 高さ]（高さは y0 から） */
export function boardsOf(B, y1, top) {
  const o = [], room = top - y1; if (room < 5) return o;
  const add = b => { for (const q of o) if (q[0] === b[0] && Math.abs(q[2] - b[2]) < (q[4] + b[4]) / 2 + 0.3 && Math.abs(q[3] - b[3]) < (q[5] + b[5]) / 2 + 0.3) return; o.push(b); };
  if (B.fam) { for (const [k, deg, u, v, w, h] of B.fam) { const f = faceAt(B, deg); if (!f) continue; const W = f.hw * 2, r = Math.min(1, W > 3 ? Math.max(W - 0.6, Math.min(w, 9)) / w : 1, (room - 0.8) / h), ww = w * r, hh = h * r; add([f, k, u * Math.max(0, f.hw - ww / 2 - 0.3), Math.min(top - hh / 2 - 0.3, Math.max(y1 + hh / 2 + 0.4, y1 + room * v)), ww, hh]); } return o; }
  const p = BUSY[B.profile || '']; if (!p || B.house || B.floors < 5 || B.use !== 7 && B.use !== 3) return o; let n = 0;
  for (let t = 0; t < (B.profile === 'electric' || B.profile === 'neon' ? 3 : 1); t++) for (const f of B.faces) { // にぎやかな通りの商業ビル: 通りに面した壁に、縦長・横長・正方の広告
    if (!(f.st || f.front) || f.hw < 3 || n > 4 || hash2(B.id, f.hw * 10 | 0, 51 + t) > p - t * 0.15) continue; n++; const W = f.hw * 2, q = hash2(B.id, 52, n), i = hash2(B.id, 53, n) * 997 | 0; let k, w, h;
    if (q < 0.45 && room > 11) { k = TALL[i % 4]; w = Math.min(W * 0.42, 6, room * 0.36); h = w * 2; } else if (q < 0.72) { k = SQ[i % 8]; w = h = Math.min(W * 0.6, 8, room * 0.4); } else { k = WIDE[i % 8]; w = Math.min(W - 2.4, 14, room * 0.8); h = w / 2; }
    if (w < 2.2) continue; add([f, k, (hash2(B.id, 54, n) - 0.5) * Math.max(0, W - w - 2.4), Math.max(y1 + h / 2 + 0.4, top - h / 2 - 0.5 - hash2(B.id, 55, n) * Math.max(0, room * (t ? 0.8 : 0.35) - 1)), w, h]); }
  return o;
}
