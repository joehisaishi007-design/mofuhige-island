// 実際の輪郭・高さ・階数・用途・色から、建物の立体を作る。
import * as THREE from 'three';
import { ROADS } from './geo.js';
import { buildingsIn, shopsIn, streetNear, linesIn, streetIdx, streets, streetAt, streetLen } from './real.js';
import { hash2, rng, groundY, baseHeight, roadNear, railNear, waterEdge, waterY, landmarkZone, districtAt } from './field.js';
import { PROFILES } from './profiles.js';
import { brandOf } from './brands.js';
import { shopsByCat, SHOPS } from './textures.js';
import { famous, faceAt } from './famous.js';

const _r = {}, _s = {}, _c = new THREE.Color();
const FLAT = [0x8c8c88, 0x9a9890, 0x7c7f82, 0xa5a29a], TILE = [0x3f4347, 0x4a4f55, 0x56524a, 0x3d4a5a, 0x5a4636, 0x6a3f32];
const pick = (R, list) => { let t = 0; for (const e of list) t += e[1]; let r = R() * t; for (const e of list) { r -= e[1]; if (r <= 0) return e[0]; } return list[0][0]; };
const hex = (c, k = 1, lift = 0) => (Math.min(255, c[0] * k + lift) << 16) | (Math.min(255, c[1] * k + lift) << 8) | Math.min(255, c[2] * k + lift);
/** 手作りの名所が立つ場所か */
const skip = [];
export function reserve(test) { skip.push(test); }

/** 外壁の種類を、実際の用途・構造・階数・色から決める（番号は profiles.js） */
function styleOf(b, fl, area, p, R) {
  const w = b.wall, l = w ? (w[0] + w[1] + w[2]) / 3 : 150, blue = w ? w[2] - w[0] : 0, tall = b.h > 31;
  switch (b.use) {
    case 1: case 6: return b.fire === 1 && fl > 3 ? (R() < 0.6 ? 2 : 3) : b.fire === 3 && b.pitch > 0.4 && R() < (p.styles.some(s => s[0] === 4) ? 0.55 : 0.15) ? 4 : 5;
    case 2: return fl >= 3 || b.fire === 1 ? 2 : 5;
    case 3: return fl >= 4 ? (area > 260 && fl > 7 ? 2 : 3) : b.fire === 3 && R() < 0.35 ? 4 : b.fire === 1 ? 3 : 5;
    case 4: return tall ? (blue > 4 || l < 135 ? 0 : R() < 0.3 ? 0 : 1) : l < 105 && area > 200 ? 0 : R() < 0.45 ? 1 : 3;
    case 7: return tall && blue > 0 ? 0 : area > 1500 ? (b.id === 233982 ? 6 : 1) : R() < 0.75 ? 3 : 1;
    case 12: return l > 150 && R() < 0.4 ? 6 : 1;
    case 5: case 11: return fl > 7 && b.use === 11 ? 2 : fl <= 2 && b.fire === 3 ? 4 : 1;
    case 8: case 10: case 13: return 7;
    default: return b.h > 12 ? 1 : b.fire === 3 ? 5 : 7;
  }
}

/** 幹線道路にかかる建物は、車道の外の線で切りそろえる。残りが小さすぎれば null */
const segsBy = new Map(), PAD = 1.3;
function segsAt(cx, cz) {
  if (!segsBy.size) for (const r of ROADS) { if (r.id === 'rainbow') continue; const p = r.path.p; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) continue; const s = [a[0], a[1], (b[0] - a[0]) / L, (b[1] - a[1]) / L, L, r.half + PAD], w = s[5] + 70; for (let x = Math.floor((Math.min(a[0], b[0]) - w) / 128); x <= Math.floor((Math.max(a[0], b[0]) + w) / 128); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - w) / 128); z <= Math.floor((Math.max(a[1], b[1]) + w) / 128); z++) { const k = x + '_' + z; let l = segsBy.get(k); if (!l) segsBy.set(k, l = []); l.push(s); } } }
  return segsBy.get(cx + '_' + cz);
}
const areaOf = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += (p[0] - P[0][0]) * (q[1] - P[0][1]) - (q[0] - P[0][0]) * (p[1] - P[0][1]); } return Math.abs(a / 2); };
function trim(P, S) {
  const A = areaOf(P); let cut = false;
  for (const [ax, az, dx, dz, L, w] of S) {
    let hit = false; for (let i = 0; i < P.length && !hit; i++) { const p = P[i], q = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2); for (let k = 0; k < n; k++) { const x = p[0] + (q[0] - p[0]) * k / n - ax, z = p[1] + (q[1] - p[1]) * k / n - az, u = x * dx + z * dz; if (u >= 0 && u <= L && Math.abs(z * dx - x * dz) < w - 0.02) { hit = true; break; } } }
    if (!hit) continue; const side = sg => { const o = [], v = p => sg * ((p[1] - az) * dx - (p[0] - ax) * dz) - w; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], a = v(p), b = v(q); if (a >= 0) o.push(p); if ((a >= 0) !== (b >= 0)) { const t = a / (a - b); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o.filter((p, i) => { const q = o[(i + 1) % o.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; }); };
    const a = side(1), b = side(-1); P = (a.length > 2 ? areaOf(a) : 0) > (b.length > 2 ? areaOf(b) : 0) ? a : b; cut = true; if (P.length < 3) return null;
  }
  if (!cut) return P; const a = areaOf(P); return a < 14 || a < A * 0.2 ? null : P;
}
/** 区画の建物をそろえる */
/** 日本のビルによくあるタイルの色 */
const TILE_TINTS = [0xf4efe4, 0xf4efe4, 0xe2d2b8, 0xd8c3a2, 0xc79c7c, 0xb4806a, 0xb8aa98, 0x9c9084, 0xe8e6e0, 0xcfd0cc, 0x8d7a6c];
/** 吹き抜けの 1 階の高さ */
export const PIL = 5.2;
/** 高い所に、本当に屋根だけがかかっているもの（東京駅八重洲口の大屋根） */
const CANOPY = new Set([248459]);
/** 建物の下をくぐる車の道の点。この道が中を通る建物は、1 階を吹き抜けにする */
function passages(cx, cz) {
  const o = [], x0 = cx * 128, z0 = cz * 128, q = {}; for (const j of linesIn(streetIdx, x0 - 20, z0 - 20, x0 + 148, z0 + 148)) { if (streets.k[j] > 4 || streets.f[j] & 1) continue; const L = streetLen(j), hw = Math.min(2, streets.w[j] / 2 - 0.4); for (let s = 0.7; s < L; s += 1.5) { streetAt(j, s, q); if (q.x > x0 - 40 && q.x < x0 + 168 && q.z > z0 - 40 && q.z < z0 + 168) o.push([q.x, q.z, hw]); } } return o;
}
export function cityBuildings(cx, cz) {
  const out = [], S = segsAt(cx, cz), way = passages(cx, cz);
  for (const b of buildingsIn(cx, cz)) {
    if (b.tower) b.open = 0; let P = b.poly; if (S && !b.open) { P = trim(P, S); if (!P) continue; } const n = P.length; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, a2 = 0, gx = 0, gz = 0;
    for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], k = (p[0] - P[0][0]) * (q[1] - P[0][1]) - (q[0] - P[0][0]) * (p[1] - P[0][1]); a2 += k; gx += (p[0] + q[0] - 2 * P[0][0]) * k; gz += (p[1] + q[1] - 2 * P[0][1]) * k; x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); }
    const area = Math.abs(a2 / 2), X = a2 ? P[0][0] + gx / a2 / 3 : (x0 + x1) / 2, Z = a2 ? P[0][1] + gz / a2 / 3 : (z0 + z1) / 2;
    let no = false; for (const f of skip) if (f(X, Z, b)) { no = true; break; } if (no) continue;
    roadNear(X, Z, _r); if (_r.o && _r.d < _r.o.half * 0.8 && area < 900) continue; // 車道のまん中に重なるもの
    railNear(X, Z, _r); if (_r.o && _r.d < 5) continue;
    { const we = waterEdge(X, Z); if (we > 5 || (we > 2 && area < 160)) continue; } // 水門や桟橋の小屋など、水のまん中のもの
    const R = rng(b.id * 7919 + 13), d = districtAt(X, Z), p = PROFILES[d.profile] || PROFILES.mixed;
    // 「壁のない建物」で背の高いもの: 上の階が建ち、1 階だけ吹き抜け（道をまたぐ建物など）。小さいものは、となりの建物の高さを測っているので、低い屋根にする
    let thru = 0; if (!b.open && !b.tower) for (const w of way) if (w[0] > x0 && w[0] < x1 && w[1] > z0 && w[1] < z1 && within(P, w[0], w[1])) thru++;
    if (thru > 1 && b.h <= 8 && area < 90 && thru * 1.5 > Math.sqrt(area) * 0.7) continue; // 道の上にのった小屋
    if (thru > 2 && b.h > 8 && area > 40 && (area < 700 || thru * 6 > area * 0.12)) b.open = 1; else thru = 0;
    const pil = !!b.open && b.h > 8 && (area > 60 || thru) && b.use !== 8 && !CANOPY.has(b.id); let fl = b.fl || Math.max(1, Math.round((b.h - 0.6) / 3.3)); if (pil) fl = 1 + Math.max(1, Math.round((b.h - PIL) / 3.7)); const h = b.open && !pil && b.h > 6 && area <= 60 ? 3.2 : Math.max(2.4, b.h), per = fl > 1 ? (h - 3.6) / (fl - 1) : h; if (!pil && fl > 1 && (per < 2.4 || per > 4.8)) fl = Math.max(1, 1 + Math.round((h - 3.6) / 3.3));
    if (h < 6.2 && fl > 1) fl = h > 5.4 ? 2 : 1;
    const st0 = styleOf(b, fl, area, p, R), style = pil && st0 !== 0 && st0 !== 3 ? 1 : st0, pitched = !pil && b.pitch > 0.38 && fl <= 4 && area < 700 && n <= 14, house = style === 4 || style === 5;
    const rh = pitched ? Math.min(h * 0.38, 0.5 + Math.sqrt(area) * 0.16) : 0;
    let tint = b.wall ? hex(b.wall, 1.18, 10) : p.tints[R() * p.tints.length | 0]; if (style === 4 && !b.wall) tint = 0xe8dcc6;
    // 外壁の仕上げ: 0=吹きつけ 1=タイル 2=打ち放し 3=板 4=そのまま 7=花崗岩 8=金属パネル 9=外壁パネル 10=型枠の跡 11=小さなタイル 12=波板 13=ガラス 14=れんが（surface.js の SKINX）
    const sk = hash2(b.id, 71), pick = (...l) => { for (let i = 0; i < l.length; i += 2) if (sk < l[i]) return l[i + 1]; return l[l.length - 1]; }, skin = style === 1 ? pick(0.16, 1, 0.18, 14, 0.48, 11, 0.62, 7, 0.76, 8, 0.9, 10, 1, 2) : style === 2 ? pick(0.24, 1, 0.27, 14, 0.74, 11, 0.88, 0, 1, 10) : style === 3 ? pick(0.14, 1, 0.17, 14, 0.44, 11, 0.70, 9, 0.88, 8, 1, 0) : style === 5 ? 0 : style === 4 ? 3 : style === 7 ? 12 : style === 6 ? 4 : sk < 0.5 ? 8 : 4;
    if (skin === 1 || skin === 11) { const c = TILE_TINTS[hash2(b.id, 72) * TILE_TINTS.length | 0], k = b.wall ? 0.6 : 1, m = q => Math.round((tint >> q & 255) * (1 - k) + (c >> q & 255) * k) << q; tint = m(16) | m(8) | m(0); }
    if (!house) { const r = tint >> 16 & 255, g = tint >> 8 & 255, l = tint & 255, y = r * 0.3 + g * 0.59 + l * 0.11, k = y < 176 ? (0.32 * y + 120) / Math.max(y, 8) : 1, ch = skin === 2 || skin === 10 ? 0.12 : 0.38, m = (c, q) => Math.min(255, Math.round((c * ch + y * (1 - ch)) * k)) << q; if (k > 1 || ch < 0.2) tint = m(r, 16) | m(g, 8) | m(l, 0); } // 空から撮った壁の色は日かげで暗く写るので、つぶれた黒を持ち上げる
    if (style === 1 || style === 3) { const m = (q, k) => Math.min(255, Math.round((tint >> q & 255) * k)) << q; tint = m(16, 0.9) | m(8, 0.955) | m(0, 1.06); } // 壁の絵の黄みを打ち消して、写真から取った壁の色をそのまま出す
    const roof = b.roof ? hex(b.roof, pitched ? 0.62 : 1) : pitched ? TILE[R() * TILE.length | 0] : FLAT[R() * FLAT.length | 0];
    out.push({ id: b.id, poly: P, X, Z, area, bb: [x0, z0, x1, z1], h, eave: h - rh, rh, floors: fl, style, pitched, open: b.open, pil, thru, tint, skin, roofCol: roof, use: b.use, seed: b.id * 31 + 7, p, d, house, tower: b.tower, twin: b.twin, faces: null, profile: d.profile }); { const B = out[out.length - 1]; if (b.use === 7 && area > 1500 && style === 1 && !pil && fl > 2 && hash2(b.id, 81) < 0.55) { B.blank = 1; B.style = 6; B.skin = 13; const y = Math.max(150, Math.min(238, ((tint >> 16) * 0.3 + (tint >> 8 & 255) * 0.59 + (tint & 255) * 0.11))), k = 0.96 + hash2(b.id, 82) * 0.06; B.tint = Math.min(255, y * 1.02 * k) << 16 | Math.min(255, y * k) << 8 | Math.min(255, y * (0.95 + hash2(b.id, 83) * 0.05) * k); } famous(B); } // 大きな店: 半分ほどは、窓の少ない白い板の壁
  }
  return out;
}
/** 建物の格に合う店をえらぶ。ビルや大きな建物の足もとには、ガラス張りや明るい店 */
export function pickShop(B, R) { const modern = B.style === 0 || B.style === 1 || B.style === 6 || B.area > 420; for (let k = 0; k < 9; k++) { const l = shopsByCat[B.p.cats[R() * B.p.cats.length | 0]]; if (!l) continue; const s = l[R() * l.length | 0], t = SHOPS[s].type; if (!modern || t === 'glass' || t === 'bright') return s; } const l = shopsByCat[['cafe', 'conbini', 'bakery', 'drug', 'book'][R() * 5 | 0]] || shopsByCat.conbini; return l[R() * l.length | 0]; }
const byName = {}; for (const s of SHOPS) byName[s.name] = s.idx;
const plainCat = {}; for (const k in shopsByCat) { const l = shopsByCat[k].filter(i => !(brandOf[SHOPS[i].name] && !brandOf[SHOPS[i].name].own)); plainCat[k] = l.length ? l : shopsByCat[k]; }
// 1 階にありそうな業種ほど大きい（医院や塾や美容室は、上の階のことが多い）
const GF = { conbini: 9, drug: 7, bank: 7, clinic: -7, juku: -7, fudosan: -2, barber: -3, bar: -2, snack: -4, hotel: -1, karaoke: 1, tonya: -3, office: -8 };
const edge = (P, x, z) => { let m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j][0], az = P[j][1], vx = P[i][0] - ax, vz = P[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1))); m = Math.min(m, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return m; };
const within = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
/** この建物に実際に入っている店を、1 階らしい順に。返すのは SHOPS の番号 */
export function realShops(B) {
  const b = B.bb, L = shopsIn(b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3), a = []; let any = false;
  for (const [x, z, c, w] of L) { const inn = within(B.poly, x, z); if (inn) any = true; else if (edge(B.poly, x, z) > 2.5) continue; const n = byName[c], cat = n === undefined ? c : SHOPS[n].cat, l = plainCat[cat]; if (n === undefined && !l) continue; const h = hash2(x, z, 41); a.push([(inn ? 0 : -20) + w * 4 + (GF[cat] || 0) + h * 3, n === undefined ? l[h * 977 % l.length | 0] : n, inn]); }
  a.sort((p, q) => q[0] - p[0]); const o = []; for (const q of a) if ((q[2] || !any) && !o.includes(q[1]) && o.length < 12) o.push(q[1]); return o;
}
/** 面（辺）ごとの向きと、道に面しているかを調べ、店を割りあてる。近くで細かく作るときだけ */
export function dress(B) {
  if (B.faces) return; const { poly: P, p } = B, n = P.length, R = rng(B.seed), F = []; let best = null, bs = -1e9;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.12) continue;
    const f = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, c: -dx / L, s: -dz / L, hw: L / 2, st: 0, w: 0 }; F.push(f); if (L < 2.2) continue;
    const ox = f.x - f.s * 1.2, oz = f.z + f.c * 1.2; roadNear(ox, oz, _r); let e = 1e9, w = 0, ax = 0;
    if (_r.o) { e = _r.d - _r.o.half - _r.o.walk; w = _r.o.half * 2; ax = Math.abs(_r.dx * f.c + _r.dz * f.s); } streetNear(ox, oz, _s, 5); if (_s.i >= 0 && _s.e < e - 1) { e = _s.e; w = 4; ax = Math.abs(_s.dx * f.c + _s.dz * f.s); }
    if (B.fam && L > 6) f.st = 1; if (e < 6 && ax > 0.55) { f.st = 1; f.w = w; const sc = Math.min(16, w) * 0.8 + Math.min(L, 14) - Math.max(0, e) * 1.5; if (sc > bs) { bs = sc; best = f; } }
  }
  B.faces = F; if (!best) { for (const f of F) if (!best || f.hw > best.hw) best = f; } if (!best) { B.faces = []; best = { x: B.X, z: B.Z, c: 1, s: 0, hw: 1 }; }
  if (B.fam && B.fam.length) best = faceAt(B, B.fam[0][1]) || best; best.front = true; B.front = 1; B.x = best.x; B.z = best.z; B.c = best.c; B.s = best.s; B.hw = best.hw; B.hd = 0; B.f0 = best;
  // 1 階の店: 商業・併用は必ず、事務所や集合住宅は地区のにぎわいに合わせて
  const use = B.use, sure = use === 3 || use === 7, can = use === 4 || use === 2 || use === 11 || use === 0; let shop = -1; const real = B.real = realShops(B).filter(i => !(B.house && GF[SHOPS[i].cat] < -2));
  if (real.length) shop = real[0]; else if (use === 3 ? R() < 0.5 : use === 7) { const s = pickShop(B, R), l = plainCat[SHOPS[s].cat]; shop = l.includes(s) ? s : l[R() * l.length | 0]; } // 実在の店が分かる建物はそのとおりに。分からない商業の建物だけ、町に合う店を
  B.isShop = shop >= 0; if (shop < 0) { const l = B.house ? shopsByCat.house : B.style === 2 ? shopsByCat.mansion : B.style === 7 ? shopsByCat.ware : shopsByCat.office; shop = l[R() * l.length | 0]; } B.shop = shop;
}
/** 1階の間口ごとの店。BR は建物の乱数（この順で使うこと） */
export function assignCells(B, BR) {
  const big = B.area > 420 && B.use !== 7 && B.use !== 3, extra = () => big && BR() < 0.6 ? shopsByCat.office[BR() * shopsByCat.office.length | 0] : pickShop(B, BR);
  if (B.real && B.real.length) { // 実在の店を、正面から順にならべる。店の数より間口が多ければ、広い店は 2 間つづき
    const L = B.real, blank = () => (big ? shopsByCat.office : B.style === 2 ? shopsByCat.mansion : B.house ? shopsByCat.house : shopsByCat.office)[0]; let q = 0;
    for (const f of [...B.faces].sort((a, b) => (b.front ? 1 : 0) - (a.front ? 1 : 0))) { const len = f.hw * 2, n = Math.max(1, Math.round(len / 5.2)); f.cells = []; const show = f.front || (f.st && len > 3); for (let k = 0; k < n; k++) f.cells.push(!show ? (B.house ? shopsByCat.house[1 - (BR() * 2 | 0)] : shopsByCat.back[BR() * 2 | 0]) : q < L.length ? L[q++] : f.front && k && BR() < 0.5 ? f.cells[k - 1] : !f.front && BR() < 0.4 ? L[0] : blank()); } return;
  }
  for (const f of B.faces) { const len = f.hw * 2, n = Math.max(1, Math.round(len / 5.2)); f.cells = []; for (let k = 0; k < n; k++) f.cells.push(f.front ? B.isShop ? (k === 0 || BR() < 0.6 ? B.shop : extra()) : B.shop : f.st && len > 3 ? B.isShop && BR() < 0.75 ? (BR() < 0.5 ? B.shop : extra()) : B.shop : B.house ? shopsByCat.house[1 - (BR() * 2 | 0)] : shopsByCat.back[BR() * 2 | 0]); }
}
/** 地図用: 正面の店だけを、建物を作らずに調べる */
export function frontShops(B) { dress(B); if (!B.isShop) return []; const BR = rng(B.seed); BR(); assignCells(B, BR); const f = B.f0, o = []; if (!f.cells) return o; const n = f.cells.length; f.cells.forEach((i, k) => { const lx = -f.hw + f.hw * 2 * (k + 0.5) / n; o.push({ i, x: f.x + lx * f.c - 1.2 * f.s, z: f.z + lx * f.s + 1.2 * f.c }); }); return o; }
/** 遠景: 輪郭を立ち上げただけの形 */
export function lodGeometry(list, gb) {
  for (const B of list) {
    if (B.tower) continue; const y0 = footY(B), P = B.poly, n = P.length, dp = waterEdge(B.X, B.Z) > -14 ? Math.max(3, y0 - waterY(B.X, B.Z) + 1) : Math.max(3, y0 - B.lo + 1), c = _c.set(B.tint).multiplyScalar(B.style === 0 ? 0.62 : 0.82).getHex(), top = y0 + B.eave;
    const bt = B.pil ? y0 + PIL : B.open ? top - 0.4 : y0 - dp; if (B.open) cap(gb, P, bt, 0x8c8a84, true);
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; gb.quad([b[0], bt, b[1]], [a[0], bt, a[1]], [a[0], top, a[1]], [b[0], top, b[1]], c); }
    if (B.pitched) hipRoof(gb, B, top, B.roofCol, 0.2); else cap(gb, P, top, B.roofCol);
  }
}
/** 平らなふた */
export function cap(gb, P, y, col, dn = false) {
  _c.set(col); const n0 = gb.n, up = dn ? -1 : 1, m0 = gb.idx.length, flip = () => { if (dn) for (let i = m0; i < gb.idx.length; i += 3) { const t = gb.idx[i + 1]; gb.idx[i + 1] = gb.idx[i + 2]; gb.idx[i + 2] = t; } }; // dn = 下向き（天井・軒裏）
  for (const q of P) { gb.pos.push(q[0], y, q[1]); gb.nor.push(0, up, 0); gb.col.push(_c.r, _c.g, _c.b); if (gb.uv) gb.uv.push(0, 0); } gb.n += P.length;
  if (gb.mark) gb.mark(9);
  if (P.length === 4 && convex(P)) { gb.idx.push(n0, n0 + 2, n0 + 1, n0, n0 + 3, n0 + 2); flip(); return; }
  for (const t of THREE.ShapeUtils.triangulateShape(P.map(q => new THREE.Vector2(q[0], q[1])), [])) { const [a, b, c] = t, k = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]); if (k > 0) gb.idx.push(n0 + a, n0 + c, n0 + b); else gb.idx.push(n0 + a, n0 + b, n0 + c); }
  flip();
}
function convex(P) { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], c = P[(i + 2) % P.length], k = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (k * s < 0) return false; if (k) s = k; } return true; }
/** 勾配屋根。四角に近ければ棟のある屋根、そうでなければ中心へ寄せた屋根 */
export function hipRoof(gb, B, y, col, over = 0.45, eb = null) {
  const P = B.poly, n = P.length; if (!B.ob) B.ob = obb(P); const o = B.ob;
  if (o.hw * o.hd * 4 < B.area * 1.28) { const along = o.hw >= o.hd, w = (along ? o.hw : o.hd) * 2 + over * 2, d = (along ? o.hd : o.hw) * 2 + over * 2, a = -Math.atan2(o.s, o.c) + (along ? 0 : Math.PI / 2), g = hash2(B.id, 3) < 0.55; if (g) gb.gable(w, B.rh, d, o.x, y, o.z, col, a, B.tint); else gb.hip(w, B.rh, d, o.x, y, o.z, col, a, 0.1);
    if (eb) { eb.box(w - 0.02, 0.09, d - 0.02, o.x, y - 0.045, o.z, 0x8a8378, a); const c = Math.cos(a), t = Math.sin(a), P = (u, v) => [o.x + u * c + v * t, o.z - u * t + v * c]; // 軒の裏と、雨どい、けらばの板
      for (const q of [-1, 1]) { const e = P(0, q * (d / 2 + 0.045)); eb.box(w, 0.075, 0.1, e[0], y + 0.01, e[1], 0x4c4742, a); if (g) for (const r of [-1, 1]) { const l = Math.hypot(d / 2, B.rh), m = P(q * (w / 2 + 0.012), r * d / 4); eb.box(0.05, 0.17, l + 0.04, m[0], y + B.rh / 2 - 0.03, m[1], 0x6a5e50, a, r * Math.atan2(B.rh, d / 2)); } } }
    return; }
  const k = 0.34, q = P.map(p => [B.X + (p[0] - B.X) * k, B.Z + (p[1] - B.Z) * k]), e = P.map(p => { const dx = p[0] - B.X, dz = p[1] - B.Z, l = Math.hypot(dx, dz) || 1; return [p[0] + dx / l * over, p[1] + dz / l * over]; });
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; gb.quad([e[j][0], y, e[j][1]], [e[i][0], y, e[i][1]], [q[i][0], y + B.rh, q[i][1]], [q[j][0], y + B.rh, q[j][1]], col); } cap(gb, q, y + B.rh, col);
}
function obb(P) { let best = null; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue; const c = (b[0] - a[0]) / L, s = (b[1] - a[1]) / L; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of P) { const u = p[0] * c + p[1] * s, v = -p[0] * s + p[1] * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = { A, hw: (u1 - u0) / 2, hd: (v1 - v0) / 2, c, s, x: u * c - v * s, z: u * s + v * c }; } } return best || { A: 1, hw: 1, hd: 1, c: 1, s: 0, x: P[0][0], z: P[0][1] }; }
export { obb };
/** 建物の足もとの高さ */
/** 1 階の床の高さ。坂では、低い側と高い側の中ほど（低い側には段と基礎が出る） */
export function footY(B) { if (B.fy !== undefined) return B.fy; let y = 1e9, m = -1e9; const s = Math.max(1, Math.floor(B.poly.length / 24)); for (let i = 0; i < B.poly.length; i += s) { const h = baseHeight(B.poly[i][0], B.poly[i][1]); y = Math.min(y, h); m = Math.max(m, h); } B.lo = y; const f = B.f0; // 正面の道の高さに 1 階を合わせる（うしろや横が高ければ埋まり、低ければ基礎が出る）
  if (f && B.faces && B.faces.length) { let s = 0; for (const t of [-0.8, -0.4, 0, 0.4, 0.8]) s += baseHeight(f.x + f.c * f.hw * t - f.s * 0.5, f.z + f.s * f.hw * t + f.c * 0.5); s /= 5; return B.fy = Math.max(y, Math.min(m + 0.3, s)) + 0.03; }
  return B.fy = y + Math.min(0.5, (m - y) * 0.5) + 0.03; }
