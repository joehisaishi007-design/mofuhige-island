// 高架と駅: 首都高（鋼の桁・箱桁）、鉄道の高架（柱と梁・煉瓦のアーチ）、ホームと改札。
// 大きな形は遠くからも見えるように先に作り、細かい部材（びょう・支承・配管・枕木・架線など）は近くへ来たときだけ作る。
import * as THREE from 'three';
import { pathAt, LINES } from './geo.js';
import { hash2, groundY, baseHeight, roadNear, railNear, waterEdge, waterY, addCollider, districtAt } from './field.js';
import { streets, streetNear } from './real.js';
import { JREXT } from './jrext.js';
import { rollOf } from './rolling.js';
import { GeoBuilder, textCanvas, canvasTex, FONT } from './gfx.js';

const TAU = Math.PI * 2, CON = 0xa9a79f, CON2 = 0x9d9b93, DK = 0x4a4b49, STL = 0x7b8184, IRON = 0x2c2e30, BRICK = 0x8f4a36, STONE = 0xc9c2b0;
const PAINT = [0x8d9c93, 0x9aa3a8, 0xa89f88, 0x7f95a0, 0x8f9a86];
/** 道の上の 1 点の枠: o=右左 y=床からの高さ */
const frame = (path, s, h) => { const q = pathAt(path, Math.min(path.len - 0.01, s + 0.01), {}); return { x: q.x, y: baseHeight(q.x, q.z) + h, z: q.z, dx: q.dx, dz: q.dz, nx: -q.dz, nz: q.dx }; };
const pt = (F, o, y) => [F.x + F.nx * o, F.y + y, F.z + F.nz * o];
const mix = (A, B, t) => { const k = q => A[q] + (B[q] - A[q]) * t; return { x: k('x'), y: k('y'), z: k('z'), dx: k('dx'), dz: k('dz'), nx: k('nx'), nz: k('nz') }; };
/** 断面を A から B へのばす。並びは右の上から左回り（外側が表） */
const sweep = (b, A, B, P, cols, open) => { for (let i = 0; i < P.length - (open ? 1 : 0); i++) { const p = P[i], q = P[(i + 1) % P.length], c = Array.isArray(cols) ? cols[i] : cols; if (c === null) continue; b.quad(pt(A, p[0], p[1]), pt(B, p[0], p[1]), pt(B, q[0], q[1]), pt(A, q[0], q[1]), c); } };
/** 2 点を結ぶ角材（w=横 h=たて）と、丸い管 */
const bar = (b, p, q, w, h, c) => { let dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; const L = Math.hypot(dx, dy, dz); if (L < 1e-3) return; dx /= L; dy /= L; dz /= L; let ax = dz, az = -dx; const l = Math.hypot(ax, az); if (l < 0.02) { ax = 1; az = 0; } else { ax /= l; az /= l; } b.brick(w, h, L, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, c, ax, 0, az, dy * az, dz * ax - dx * az, -dy * ax, dx, dy, dz); };
const pipe = (b, p, q, r, c, seg = 7) => { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d); if (L > 1e-3) b.cyl(r, r, L, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, c, seg, Math.acos(Math.max(-1, Math.min(1, d[1] / L))), Math.atan2(d[0], d[2])); };
/** 枠にそろえた箱: w=横 h=高さ l=道の向き。u は道の向きのずれ */
const box = (b, F, o, y, u, w, h, l, c) => b.brick(w, h, l, F.x + F.nx * o + F.dx * u, F.y + y, F.z + F.nz * o + F.dz * u, c, -F.nx, 0, -F.nz, 0, 1, 0, F.dx, 0, F.dz);
/** 角を落とした柱。hw=横の半分 hd=道の向きの半分 */
function prism(b, F, o, hw, hd, y0, y1, k, c, u0 = 0) {
  const P = [[hw, hd - k], [hw - k, hd], [k - hw, hd], [-hw, hd - k], [-hw, k - hd], [k - hw, -hd], [hw - k, -hd], [hw, k - hd]], at = (p, y) => [F.x + F.nx * (o + p[0]) + F.dx * (p[1] + u0), y, F.z + F.nz * (o + p[0]) + F.dz * (p[1] + u0)];
  for (let i = 0; i < 8; i++) { const p = P[i], q = P[(i + 1) % 8]; b.quad(at(q, y0), at(q, y1), at(p, y1), at(p, y0), c); }
  for (let i = 1; i < 7; i++) b.quad(at(P[0], y1), at(P[i], y1), at(P[i + 1], y1), at(P[i + 1], y1), c);
}
/** 横から見た多角形（o,y）を、道の向きに厚み t で押し出す。並びは左上から左回り */
function plate(b, F, P, t, c) {
  const at = (p, u) => [F.x + F.nx * p[0] + F.dx * u, F.y + p[1], F.z + F.nz * p[0] + F.dz * u], n = P.length;
  for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; b.quad(at(p, t / 2), at(q, t / 2), at(q, -t / 2), at(p, -t / 2), c); b.quad(at(p, -t / 2), at(q, -t / 2), at(q, t / 2), at(p, t / 2), c); }
  for (let i = 1; i < n - 1; i++) for (const u of [t / 2, -t / 2]) { b.quad(at(P[0], u), at(P[i], u), at(P[i + 1], u), at(P[i + 1], u), c); b.quad(at(P[0], u), at(P[i + 1], u), at(P[i], u), at(P[i], u), c); }
}
const clearAt = (x, z) => { const rd = {}, sr = {}; roadNear(x, z, rd); if (rd.o && rd.d < rd.o.half + 0.9) return false; streetNear(x, z, sr, 4); return sr.i < 0 || sr.e > 0.7; };
const nearRoad = (x, z) => { const rd = {}, sr = {}; roadNear(x, z, rd); if (rd.o && rd.d < rd.o.half + 4) return true; streetNear(x, z, sr, 6); return sr.i >= 0 && sr.e < 2.5; };
/** 駅のホームの範囲か */
const atStation = (line, s, pad = 43) => line && line.stations.some(q => { let d = Math.abs(q.s - s); if (line.closed) d = Math.min(d, line.path.len - d); return d < pad; });
/** 明治の煉瓦アーチが続くあたり: 山手線の神田〜新橋の少し先 */
const YM = LINES[0], sOf = n => YM.stations.find(q => q.name === n).s, BR = [['有楽町', '新橋', 260], ['神田', '東京', -160]].map(([a, c, p]) => { const u = sOf(a), v = sOf(c); return [Math.min(u, v) - (p > 0 ? 200 : 60), Math.max(u, v) + (p > 0 ? p : 60)]; });
const brickAt = (line, s) => { if (line !== YM) return false; return BR.some(([a, c]) => c - a < 4000 && s > a && s < c || c - a >= 4000 && (s > c - 160 || s < a + 160)); };

const besideBrick = (x, z) => { const q = {}; railNear(x, z, q); return q.o === YM && q.d < 16 && (brickAt(YM, q.s) || atStation(YM, q.s)); };

/** 区画の高架を作る。戻り値の fine は、近くへ来たときに作る部材 */
export function viaducts(W, list, cols) {
  const b = new GeoBuilder(), sb = new GeoBuilder(true), fine = [];
  for (const { path, s0, s1, half: H, h, deck, side, every, rails: rl, low, ex, line } of list) {
    const id = Math.round(path.p[0][0] * 3 + path.p[0][1]), rnd = k => hash2(id, k, 91), steel = ex && rnd(1) < 0.55, paint = PAINT[rnd(2) * PAINT.length | 0], ng = Math.max(2, Math.round(H * 1.6 / 2.3)), gx = Array.from({ length: ng }, (_, i) => ((i + 0.5) / ng * 2 - 1) * H * 0.8);
    let P; const t = 0.24, tb = [];
    if (ex) { P = [[H, 1], [H - t, 1], [H - t, 0], [t - H, 0], [t - H, 1], [-H, 1], [-H, -0.4]]; tb.push(side, side, deck, side, side, side, CON2); if (steel) { P.push([-H * 0.9, -0.5], [H * 0.9, -0.5]); tb.push(0x7d7c77, CON2); } else { P.push([-H * 0.62, -0.62], [-H * 0.5, -1.3], [H * 0.5, -1.3], [H * 0.62, -0.62]); tb.push(CON, 0x8b8a84, CON, CON2); } P.push([H, -0.4]); tb.push(side); }
    else if (low) { P = [[H, 0.35], [H - 0.18, 0.35], [H - 0.18, 0], [0.18 - H, 0], [0.18 - H, 0.35], [-H, 0.35], [-H, -0.4], [-H * 0.62, -0.55], [-H * 0.62, -1.3], [H * 0.62, -1.3], [H * 0.62, -0.55], [H, -0.4]]; tb.push(side, side, deck, side, side, side, CON2, CON2, 0x86857f, CON2, CON2, side); }
    else { const e = H - 0.9, f = H - 1.9; P = [[H, 1], [H - t, 1], [H - t, 0], [t - H, 0], [t - H, 1], [-H, 1], [-H, -0.36], [-e, -0.5], [-e, -1.3], [-f, -1.3], [-f, -0.5], [f, -0.5], [f, -1.3], [e, -1.3], [e, -0.5], [H, -0.36]]; tb.push(side, side, deck, side, side, side, CON2, CON2, 0x86857f, CON2, 0x7d7c77, CON2, 0x86857f, CON2, CON2, side); }
    let next = s0, grp = null;
    for (let s = s0; s < s1 && s < path.len; s += 12) {
      const e = Math.min(path.len, s + 12), A = frame(path, s, h), B = frame(path, e, h), M = mix(A, B, 0.5), wall = ex && hash2(id, Math.floor(s / 96), 7) < 0.42, stn = atStation(line, s + 6), seg = { A, B, s, wall, piers: [], stn };
      if (e - s < 0.5) continue; if (e >= path.len) { const q = pathAt(path, path.len, {}); B.x = q.x; B.z = q.z; }
      sweep(b, A, B, P, tb);
      if (steel) for (const o of gx) sweep(b, A, B, [[o - 0.12, -0.5], [o - 0.12, -1.3], [o + 0.12, -1.3], [o + 0.12, -0.5]], paint, true);
      if (ex) { for (const o of [H - t - 0.45, -(H - t - 0.45)]) sweep(b, A, B, [[o + 0.07, 0.015], [o - 0.07, 0.015]], 0xe6e6e0, true); if (H > 4.5) { const C = mix(A, B, 0.15), D = mix(A, B, 0.6); for (const o of H > 7 ? [-3.4, 0, 3.4] : [0]) sweep(b, C, D, [[o + 0.07, 0.015], [o - 0.07, 0.015]], 0xe6e6e0, true); }
        if (wall) for (const q of [1, -1]) for (const [y0, y1, c] of [[1, 2.4, 0xb9beb9], [2.4, 3.0, 0xc9cec9]]) { sweep(b, A, B, [[q * (H - 0.06), y0], [q * (H - 0.06), y1]], c, true); sweep(b, A, B, [[q * (H - 0.06), y1], [q * (H - 0.06), y0]], c, true); }
        if (Math.floor(s / 36) !== Math.floor((s - 12) / 36)) { const q = Math.floor(s / 36) & 1 ? 1 : -1, p0 = pt(A, q * (H - 0.12), 1), p1 = pt(A, q * (H - 0.12), 8.6), p2 = pt(A, q * (H - 2.6), 9.4); bar(b, p0, p1, 0.16, 0.16, STL); bar(b, p1, p2, 0.1, 0.1, STL); box(b, A, q * (H - 2.9), 9.42, 0, 0.8, 0.13, 0.3, 0xd5d8d6); } }
      if (rl) for (const o of rl) sweep(b, A, B, [[o + 0.045, 0.14], [o - 0.045, 0.14]], 0x6d6863, true);
      if (line && !stn && Math.round(s / 12) % 4 === 1) { for (const q of [1, -1]) box(b, A, q * (H - 0.38), 3.2, 0, 0.2, 6.4, 0.2, 0x8c918f); box(b, A, 0, 6.3, 0, H * 2 - 0.5, 0.24, 0.16, 0x8c918f); seg.mast = true; }
      // 橋脚か、煉瓦のアーチ
      const ok = u => { const F = mix(A, B, u); return [-1, 0, 1].every(k => { const x = F.x + F.nx * k * H, z = F.z + F.nz * k * H; return clearAt(x, z) && waterEdge(x, z) < -3 && !W.inBuilding(x, z); }); };
      if (!stn && brickAt(line, s) && [0, 0.25, 0.5, 0.75, 1].every(ok)) { arch(b, A, B, H, cols); seg.arch = hash2(id, s, 33); next = e; }
      else if (s >= next && !stn && !(low && besideBrick(A.x, A.z)) && !(W.stations || []).some(q => Math.hypot(q.x - A.x, q.z - A.z) < 8.5)) {
        const ax = A.x, az = A.z, clear = o => clearAt(ax + A.nx * o, az + A.nz * o), w = H * 1.1, top = A.y - 1.3, foot = (o, hw, hd) => { const x = ax + A.nx * o, z = az + A.nz * o, g = groundY(x, z), wet = waterEdge(x, z) > -3, wl = wet ? waterY(x, z) : 0, y0 = wet ? Math.min(g, wl) - 2 : g; cols.push(addCollider({ x, z, hw: hw + (wet ? 0 : 0.2), hd: hd + (wet ? 0 : 0.2), rot: Math.atan2(A.nz, A.nx), y0: y0 - 3, y1: top, mat: 'stone' })); if (!wet) prism(b, A, o, hw + 0.2, hd + 0.2, g - 0.6, g + 0.14, 0.12, 0x8f8d86); else { prism(b, A, o, hw + 0.05, hd + 0.05, wl - 1, wl + 0.5, 0.2, 0x4b5341); } return { o, hw, hd, y0: y0 - 1, g: wet ? wl : g, wet }; };
        if ([-1, -0.5, 0, 0.5, 1].every(k => clear(k * w / 2))) {
          next = s + every; const Y = -1.3;
          if (line) { const f = [H - 1.4, 1.4 - H].map(o => foot(o, 0.45, 0.5)); for (const q of f) prism(b, A, q.o, q.hw, q.hd, q.y0, top + 0.02, 0.07, CON); plate(b, A, [[1.0 - H, Y + 0.5], [1.0 - H, Y - 0.05], [1.9 - H, Y - 0.05], [2.7 - H, Y + 0.3], [H - 2.7, Y + 0.3], [H - 1.9, Y - 0.05], [H - 1.0, Y - 0.05], [H - 1.0, Y + 0.5]], 0.9, CON); seg.piers.push(...f.map(q => ({ ...q, top: top - 0.05 }))); }
          else { const c = Math.min(w / 2, ex ? Math.max(0.9, Math.min(1.5, H * 0.32)) : 0.62), a = H * (ex ? 0.94 : 0.85), d = ex ? 2.0 : 0.9, q = foot(0, c, ex ? 0.95 : 0.6); prism(b, A, 0, c, q.hd, q.y0, top - d + 0.1, ex ? 0.22 : 0.1, CON); plate(b, A, [[-a, Y - 0.24], [-a, Y - d * 0.45], [-c, Y - d], [c, Y - d], [a, Y - d * 0.45], [a, Y - 0.24]], q.hd * 1.84, CON); seg.piers.push({ ...q, top: top - d, cap: a, big: ex }); }
        } else if (s >= next + 12 || !low) {
          const sd = [1, -1].map(q => { for (let u = 1.5; u < 26; u++) if (clear(u * q) && !W.inBuilding(ax + A.nx * u * q, az + A.nz * u * q)) return u; return 0; });
          if (sd[0] && sd[1]) { next = s + every; const Y = -1.3 - 0.24, D = ex ? 1.5 : 1.1, a = sd[0] + 0.8, c = sd[1] + 0.8; for (const k of [0, 1]) { const q = foot(sd[k] * (k ? -1 : 1), 0.62, 0.72); prism(b, A, q.o, q.hw, q.hd, q.y0, top - 0.3, 0.1, ex && steel ? paint : CON); seg.piers.push({ ...q, top: top - D, portal: true }); }
            plate(b, A, [[-c, Y], [-c, Y - D], [-c + 1.5, Y - D], [-c + 2.3, Y - D * 0.72], [a - 2.3, Y - D * 0.72], [a - 1.5, Y - D], [a, Y - D], [a, Y]], 1.36, ex && steel ? paint : CON); seg.beam = [-c, a, Y, D, ex && steel]; }
        }
      }
      if (line && !low && !stn && !seg.arch) underShops(W, b, sb, A, B, H, cols, id + Math.round(s / 12));
      if (!grp || grp.n >= 3) fine.push(grp = { x: M.x, z: M.z, n: 0, L: [], f(b2, lit) { for (const q of this.L) detail(b2, lit, q, { H, ex, low, line, steel, paint, gx, rl, id }); } }); grp.L.push(seg); grp.n++; grp.x += (M.x - grp.x) / grp.n; grp.z += (M.z - grp.z) / grp.n;
    }
  }
  return { geo: b.build(), shop: sb.empty ? null : sb.build(), fine };
}
/** 高架下の店（1 柱間 = 12m）: 両がわに店の面、上に庇と幕板。道・歩く道・川・改札・建物にかかる所は、あけておく */
function underShops(W, b, sb, A, B, H, cols, id) {
  const M = mix(A, B, 0.5), hw = H - 0.5, r = {}, d = districtAt(M.x, M.z), p = UNDER[d.profile] || 0; if (hash2(id, 5, 131) > p) return;
  const ok = (u, o) => { const F = mix(A, B, u), x = F.x + F.nx * o, z = F.z + F.nz * o; if (!clearAt(x, z) || waterEdge(x, z) > -3 || W.inBuilding(x, z)) return false; streetNear(x, z, r, 7); return r.i < 0 || r.e > 0.8; };
  for (const u of [0, 0.25, 0.5, 0.75, 1]) for (const o of [-1, -0.4, 0.4, 1]) if (!ok(u, o * (hw + 1.2))) return;
  if ((W.gatePts || []).some(g => Math.hypot(g.x - M.x, g.z - M.z) < 24) || (W.stations || []).some(q => Math.hypot(q.x - M.x, q.z - M.z) < 14)) return;
  const L = Math.hypot(B.x - A.x, B.z - A.z), sof = Math.min(A.y, B.y) - 1.3, gs = [A, M, B].flatMap(F => [-hw, 0, hw].map(o => groundY(F.x + F.nx * o, F.z + F.nz * o))), g = Math.max(...gs), g0 = Math.min(...gs), room = sof - g; if (room < 3.3 || g - g0 > 1.6) return;
  const wall = [0xa9a79f, 0x8f8a80, 0x9aa3a8, 0x6f6a62][hash2(id, 1, 132) * 4 | 0], n = hash2(id, 2, 133) < 0.5 ? 2 : 3, top = Math.min(4.2, room - 0.12), ux = (B.x - A.x) / L, uz = (B.z - A.z) / L, P = (u, y, o) => [A.x + ux * u - uz * o, y, A.z + uz * u + ux * o];
  const Q = (q, o, u0, u1, y0, y1, c, bb, uv) => { const e = q > 0 ? [u0, u1] : [u1, u0]; bb.quad(P(e[0], y0, o * q), P(e[1], y0, o * q), P(e[1], y1, o * q), P(e[0], y1, o * q), c, uv); };
  for (const q of [1, -1]) {
    Q(q, hw - 0.05, 0, L, g0 - 1, sof + 0.05, wall, b); Q(q, hw + 0.06, 0, L, g0 - 1, g + 0.03, 0x8f8d86, b); b.quad(...(q > 0 ? [P(0, g + 0.03, hw + 0.06), P(L, g + 0.03, hw + 0.06), P(L, g + 0.03, hw - 0.05), P(0, g + 0.03, hw - 0.05)] : [P(L, g + 0.03, -hw - 0.06), P(0, g + 0.03, -hw - 0.06), P(0, g + 0.03, 0.05 - hw), P(L, g + 0.03, 0.05 - hw)]), 0x8f8d86);
    for (let k = 0; k < n; k++) { const [uv, open] = W.underCell(d.profile, hash2(id * 3 + k, q, 134)), a = L * k / n + 0.09, c = L * (k + 1) / n - 0.09; if (open) Q(q, hw, a, c, g + 0.03, g + top, 0xffffff, sb, uv); else { Q(q, hw, a + 0.3, c - 0.3, g + 0.03, g + 2.9, 0x9aa09f, b); for (let y = 0.12; y < 2.85; y += 0.16) Q(q, hw + 0.012, a + 0.3, c - 0.3, g + y, g + y + 0.1, 0x868d8c, b); } }
    for (let k = 0; k <= n; k++) { const u = Math.max(0.1, Math.min(L - 0.1, L * k / n)), F = P(u, g + top / 2, q * (hw + 0.02)); b.box(0.2, top, 0.2, F[0], F[1], F[2], shade(wall, 0.82), -Math.atan2(uz, ux)); }
    if (room - top > 0.25) { const F = P(L / 2, g + top + 0.06, q * (hw + 0.22)); b.box(L, 0.12, 0.62, F[0], F[1], F[2], 0x3f4347, -Math.atan2(uz, ux)); }
  }
  for (const [u, s] of [[0, 1], [L, -1]]) { const a = P(u, g0 - 1, hw * s), c = P(u, g0 - 1, -hw * s); b.quad(a, c, [c[0], sof + 0.05, c[2]], [a[0], sof + 0.05, a[2]], wall); }
  cols.push(addCollider({ x: M.x, z: M.z, hw: L / 2, hd: hw + 0.08, rot: Math.atan2(uz, ux), y0: g0 - 3, y1: sof, mat: 'stone' }));
}
const shade = (c, k) => ((c >> 16) * k << 16) | ((c >> 8 & 255) * k << 8) | (c & 255) * k;
/** 街ごとの、高架下が店で埋まる割合 */
const UNDER = { market: 0.95, marketst: 0.95, izakaya: 0.95, night: 0.9, neon: 0.85, electric: 0.95, commercial: 0.85, luxury: 0.9, oldbiz: 0.85, office: 0.7, midoffice: 0.75, wholesale: 0.85, ethnic: 0.9, asakusa: 0.8, sumo: 0.75, student: 0.7, youth: 0.6, trendy: 0.7, book: 0.7, shitamachi: 0.6, mixed: 0.5, printing: 0.5, residential: 0.3 };
const ARC = (F, T, u, g) => { const c = Math.cos(u * Math.PI), s = Math.sin(u * Math.PI); return [-c * 4.55, g + 0.9 + (T - g - 1.75) * s]; };
/** 煉瓦のアーチ 1 つ分（12m）: 両がわの壁、内側の丸天井、奥の店の面 */
function arch(b, A, B, H, cols) {
  const M = mix(A, B, 0.5), T = -1.3, g = Math.min(groundY(M.x, M.z), groundY(A.x, A.z), groundY(B.x, B.z)) - M.y, N = 14, at = (o, u, y) => [M.x + (B.x - A.x) / 12 * u + M.nx * o, M.y + y, M.z + (B.z - A.z) / 12 * u + M.nz * o];
  for (const q of [1, -1]) { const o = q * (H - 0.25), i = q * (H - 1.35), Q = (a, c, d, e, k) => q < 0 ? b.quad(a, c, d, e, k) : b.quad(c, a, e, d, k);
    for (const e of [-1, 1]) Q(at(o, e < 0 ? -4.55 : 6.02, g - 1.5), at(o, e < 0 ? -6.02 : 4.55, g - 1.5), at(o, e < 0 ? -6.02 : 4.55, T + 0.8), at(o, e < 0 ? -4.55 : 6.02, T + 0.8), BRICK);
    for (let k = 0; k < N; k++) { const p = ARC(0, T, k / N, g), r = ARC(0, T, (k + 1) / N, g); Q(at(o, r[0], r[1]), at(o, p[0], p[1]), at(o, p[0], T + 0.8), at(o, r[0], T + 0.8), BRICK); Q(at(o, p[0], p[1]), at(o, r[0], r[1]), at(i, r[0], r[1]), at(i, p[0], p[1]), 0x6f3a2b); }
    for (const e of [-1, 1]) { const a = at(o, e * 4.55, g - 1.5), c = at(o, e * 4.55, g + 0.9), d = at(i, e * 4.55, g + 0.9), f = at(i, e * 4.55, g - 1.5); b.quad(a, c, d, f, BRICK); b.quad(f, d, c, a, BRICK); }
    Q(at(i, 4.6, g - 0.3), at(i, -4.6, g - 0.3), at(i, -4.6, T - 0.3), at(i, 4.6, T - 0.3), 0x5a3f2c);
    bar(b, at(o + q * 0.05, -6, T + 0.72), at(o + q * 0.05, 6, T + 0.72), 0.22, 0.16, STONE); }
  cols.push(addCollider({ x: M.x, z: M.z, hw: 6, hd: H - 0.2, rot: Math.atan2(B.z - A.z, B.x - A.x), y0: M.y + g - 3, y1: M.y + T, mat: 'stone' }));
}

/** 12m 分の細かい部材 */
function detail(b, lit, S, o) {
  const { A, B, s } = S, { H, ex, low, line, steel, paint, gx, rl, id } = o, wl = low ? 0.35 : 1, F = u => mix(A, B, u / 12), side = [1, -1];
  for (const q of side) { // 壁高欄の笠木、継ぎ目、手すり
    const a = q > 0 ? [[H + 0.035, wl], [H + 0.035, wl + 0.06], [H - 0.275, wl + 0.06], [H - 0.275, wl]] : [[0.275 - H, wl], [0.275 - H, wl + 0.06], [-H - 0.035, wl + 0.06], [-H - 0.035, wl]]; sweep(b, A, B, a, 0xb7b5ad);
    for (const u of [0, 4, 8]) box(b, F(u), q * (H + 0.002), (wl - 0.4) / 2, 0, 0.012, wl + 0.38, 0.022, DK); sweep(b, A, B, q > 0 ? [[H + 0.006, -0.38], [H + 0.006, -0.33]] : [[-H - 0.006, -0.33], [-H - 0.006, -0.38]], DK, true);
    if (low) continue; if (!S.wall) { pipe(b, pt(A, q * (H - 0.12), 1.42), pt(B, q * (H - 0.12), 1.42), 0.035, 0xaeb3b2); for (let u = 1; u < 12; u += 2) { const G = F(u); pipe(b, pt(G, q * (H - 0.12), 1.05), pt(G, q * (H - 0.12), 1.42), 0.026, 0xaeb3b2, 5); box(b, G, q * (H - 0.12), 1.07, 0, 0.14, 0.02, 0.14, STL); } }
    else { for (let u = 0; u < 12; u += 2) { const G = F(u); bar(b, pt(G, q * (H - 0.04), 0.7), pt(G, q * (H - 0.04), 3.06), 0.16, 0.13, STL); box(b, G, q * (H + 0.05), 0.75, 0, 0.03, 0.3, 0.26, STL); } for (let y = 1.12; y < 2.35; y += 0.2) for (const k of [0, 0.05]) bar(b, pt(A, q * (H - 0.03 + k), y), pt(B, q * (H - 0.03 + k), y), 0.03, k ? 0.03 : 0.09, 0xa9afa9); bar(b, pt(A, q * (H - 0.05), 3.03), pt(B, q * (H - 0.05), 3.03), 0.12, 0.05, STL); }
  }
  if (ex) {
    // 縦の排水管と電線の管
    const o1 = H * 0.93, y1 = -0.62; pipe(b, pt(A, o1, y1), pt(B, o1, y1), 0.085, 0x8f9692, 9); for (const u of [1.5, 4.5, 7.5, 10.5]) { const G = F(u); box(b, G, o1, y1, 0, 0.2, 0.2, 0.04, STL); bar(b, pt(G, o1, y1 + 0.08), pt(G, o1, -0.42), 0.03, 0.03, STL); } for (const k of [0, 0.09, 0.18]) pipe(b, pt(A, -H * 0.95 + k, -0.55), pt(B, -H * 0.95 + k, -0.55), 0.028, IRON, 5);
    if (steel) { // I 桁: 下フランジ、補剛材、対傾構、継ぎ手のボルト
      const dk = 0x6a7170; for (const g of gx) { bar(b, pt(A, g, -1.29), pt(B, g, -1.29), 0.46, 0.045, paint); for (let u = 1; u < 12; u += 2) for (const k of [-1, 1]) box(b, F(u), g + k * 0.17, -0.9, 0, 0.1, 0.74, 0.025, paint); const G = F(6); for (const k of [-1, 1]) { box(b, G, g + k * 0.135, -0.9, 0, 0.03, 0.62, 0.7, paint); for (let i = -2; i <= 2; i++) if (i) for (let j = 0; j < 5; j++) box(b, G, g + k * 0.156, -1.14 + j * 0.12, i * 0.13, 0.02, 0.035, 0.035, dk); } box(b, G, g, -1.325, 0, 0.42, 0.025, 0.7, paint); for (let i = -2; i <= 2; i++) if (i) for (const k of [-0.15, 0.15]) box(b, G, g + k, -1.345, i * 0.13, 0.035, 0.02, 0.035, dk); }
      for (const u of [3, 9]) { const G = F(u); for (let i = 0; i < gx.length - 1; i++) { const p = gx[i] + 0.14, q = gx[i + 1] - 0.14; bar(b, pt(G, p, -1.18), pt(G, q, -0.62), 0.07, 0.07, paint); bar(b, pt(G, p, -0.62), pt(G, q, -1.18), 0.07, 0.07, paint); bar(b, pt(G, p, -1.2), pt(G, q, -1.2), 0.08, 0.06, paint); } } for (let i = 0; i < gx.length - 1; i++) bar(b, pt(F(i & 1 ? 3 : 9), gx[i] + 0.2, -1.24), pt(F(i & 1 ? 9 : 3), gx[i + 1] - 0.2, -1.24), 0.08, 0.05, paint);
    } else { for (const u of [0, 3, 6, 9]) { box(b, F(u), 0, -1.302, 0, H - 0.1, 0.008, 0.02, DK); for (const k of [-0.32, 0, 0.32]) for (const e of [-0.6, 0.6]) box(b, F(u + 1.5), k * H, -1.302, e, 0.05, 0.008, 0.05, DK); } if (hash2(id, s, 3) < 0.2) { const G = F(5); box(b, G, H * 0.2, -1.315, 0, 0.8, 0.03, 0.8, STL); box(b, G, H * 0.2, -1.335, 0.28, 0.2, 0.02, 0.04, IRON); } }
    if (Math.round(s / 12) % 2 === 0 && nearRoad(A.x, A.z)) { const G = F(6); box(b, G, H * 0.72, -0.72, 0, 0.26, 0.14, 1.3, 0xb9bdba); box(lit, G, H * 0.72, -0.8, 0, 0.2, 0.03, 1.2, 0xfff3dc); }
  } else {
    if (rl) for (let k = 0; k < rl.length; k += 2) { const c = (rl[k] + rl[k + 1]) / 2; for (let u = 0.35; u < 12; u += 0.7) box(b, F(u), c, 0.025, 0, 2.1, 0.09, 0.22, 0xa39f94); for (const r of [rl[k], rl[k + 1]]) { bar(b, pt(A, r, 0.11), pt(B, r, 0.11), 0.07, 0.07, 0x5a4a3e); bar(b, pt(A, r, 0.07), pt(B, r, 0.07), 0.14, 0.02, 0x5a4a3e); for (let u = 0.35; u < 12; u += 0.7) box(b, F(u), r, 0.085, 0, 0.26, 0.03, 0.1, IRON); } }
    if (!low) { for (const q of side) bar(b, pt(A, q * (H - 0.45), 0.13), pt(B, q * (H - 0.45), 0.13), 0.32, 0.22, 0xb3b1a8); if (!S.arch) for (const u of [0.5, 6.5]) box(b, F(u), 0, -0.72, 0, (H - 1.9) * 2, 0.44, 0.34, CON2); }
    if (line) { for (const c of [-1.9, 1.9]) { const P = [0, 3, 6, 9, 12]; for (let i = 0; i < 4; i++) { const g = v => { const m = (Math.round(s / 12) + 3) % 4 * 12 + v, t = m / 48; return 5.35 + 0.55 * (2 * t - 1) ** 2; }, X = F(P[i]), Y = F(P[i + 1]); bar(b, pt(X, c, g(P[i])), pt(Y, c, g(P[i + 1])), 0.02, 0.02, IRON); bar(b, pt(X, c, 5.0), pt(Y, c, 5.0), 0.016, 0.016, 0x8a5a3a); bar(b, pt(X, c, 5.0), pt(X, c, g(P[i])), 0.008, 0.008, IRON); } if (S.mast) { bar(b, pt(A, c, 6.2), pt(A, c, 5.9), 0.05, 0.05, IRON); for (const y of [5.95, 6.02, 6.09]) b.cyl(0.07, 0.07, 0.03, A.x + A.nx * c, A.y + y, A.z + A.nz * c, 0xe8e4d8, 8); } }
      if (S.mast) { for (const q of side) { bar(b, pt(A, q * (H - 0.4), 5.2), pt(A, q * (H - 1.6), 6.2), 0.08, 0.08, 0x8c918f); box(b, A, q * (H - 0.38), 0.1, 0, 0.4, 0.05, 0.4, STL); for (const e of [-0.13, 0.13]) for (const k of [-0.13, 0.13]) box(b, A, q * (H - 0.38) + k, 0.15, e, 0.04, 0.06, 0.04, IRON); } } }
  }
  for (const p of S.piers) pierFine(b, A, p, o); if (S.piers.length && !low) for (const q of side) box(b, A, q * H, 0.3, 0, 0.03, 1.42, 0.09, IRON);
  if (S.beam) { const [c, a, Y, D, st] = S.beam; if (st) for (let u = c + 1; u < a - 0.5; u += 1.5) for (const e of [-1, 1]) box(b, A, u, Y - D * 0.36, e * 0.7, 0.03, D * 0.66, 0.06, paint); else for (let u = c + 1.8; u < a - 0.5; u += 1.8) for (const e of [-1, 1]) box(b, A, u, Y - D * 0.36, e * 0.682, 0.018, D * 0.7, 0.006, DK); }
  if (S.arch !== undefined && S.arch !== false) archFine(b, lit, S, H);
}
/** 橋脚: 支承、落橋防止、型枠の目地と穴、排水管、番号札、虎じま */
function pierFine(b, A, p, { H, ex, line, steel, paint, gx, id }) {
  const at = (o, y, u) => [A.x + A.nx * o + A.dx * u, y, A.z + A.nz * o + A.dz * u], Fy = y => ({ ...A, y }), g = p.g;
  if (!line) for (const o of p.portal ? gx : steel ? gx : [-H * 0.38, H * 0.38]) if (!p.portal || p.o > 0) { const F = A; box(b, F, o, -1.49, 0, 0.62, 0.1, 0.62, 0x8f8d86); box(b, F, o, -1.4, 0, 0.44, 0.09, 0.44, IRON); box(b, F, o, -1.335, 0, 0.54, 0.05, 0.54, STL); for (const e of [-1, 1]) if (p.big) { box(b, F, o, -1.36, e * 0.62, 0.3, 0.3, 0.08, steel ? paint : STL); pipe(b, pt({ ...F, x: F.x + F.dx * e * 0.62, z: F.z + F.dz * e * 0.62 }, o, -1.28), pt({ ...F, x: F.x + F.dx * e * 1.3, z: F.z + F.dz * e * 1.3 }, o, -1.2), 0.03, IRON, 5); } }
  const steelCol = p.portal && ex && steel, y1 = p.top; if (y1 - g < 1) return;
  if (steelCol) { for (let y = g + 0.3; y < y1; y += 1.9) for (const e of [-1, 1]) { box(b, Fy(y), p.o, 0, e * p.hd, p.hw * 2 - 0.2, 0.03, 0.05, paint); box(b, Fy(y), p.o + e * p.hw, 0, 0, 0.05, 0.03, p.hd * 2 - 0.2, paint); } }
  else for (let y = g + 1.8; y < y1; y += 1.8) for (const e of [-1, 1]) { box(b, Fy(y), p.o, 0, e * (p.hd + 0.001), p.hw * 2 - 0.45, 0.014, 0.006, DK); box(b, Fy(y), p.o + e * (p.hw + 0.001), 0, 0, 0.006, 0.014, p.hd * 2 - 0.45, DK); for (const v of [0.45, 1.35]) { const n = Math.max(1, Math.round(p.hw * 2 / 0.95)); for (let i = 0; i < n; i++) if (y - v > g) box(b, Fy(y - v), p.o + ((i + 0.5) / n * 2 - 1) * (p.hw - 0.25), 0, e * (p.hd + 0.001), 0.045, 0.045, 0.006, DK); } }
  if (p.wet) return;
  // 縦の排水管と、足もとの升
  const eo = p.o + (p.o >= 0 ? -1 : 1) * (p.hw * 0.55), u = p.hd + 0.09; pipe(b, at(eo, g + 0.35, u), at(eo, y1, u), 0.065, 0x9aa09c, 9); pipe(b, at(eo, g + 0.35, u), at(eo, g + 0.16, u + 0.14), 0.065, 0x9aa09c, 9); for (let y = g + 0.9; y < y1; y += 1.7) box(b, Fy(y), eo, 0, u - 0.02, 0.2, 0.035, 0.14, STL);
  if (nearRoad(A.x + A.nx * p.o, A.z + A.nz * p.o)) for (const e of [-1, 1]) { // 虎じま
    const w = p.hw - 0.12, z = e * (p.hd + 0.012), y0 = g + 0.25, h = 1.1, Q = (a, c, d, f, k) => { const q = [a, c, d, f].map(([o, y]) => at(p.o + o * e, y, z)); b.quad(q[1], q[0], q[3], q[2], k); }; Q([-w, y0], [w, y0], [w, y0 + h], [-w, y0 + h], 0xd9a91e); const z0 = z; for (let x = -w - h; x < w; x += 0.56) { const cl = v => Math.max(-w, Math.min(w, v)), a = [x, x + 0.28, x + 0.28 + h, x + h].map(cl); if (a[1] - a[0] + a[2] - a[3] < 0.02) continue; const ya = v => y0 + Math.max(0, Math.min(h, v - x)), R = [[a[0], ya(a[0])], [a[1], Math.max(y0, y0 + a[1] - x - 0.28)], [a[2], Math.min(y0 + h, y0 + a[2] - x - 0.28)], [a[3], ya(a[3])]].map(([o, y]) => at(p.o + o * e, y, z0 + e * 0.004)); b.quad(R[1], R[0], R[3], R[2], 0x1c1c1c); } }
  if (ex) { const e = 1, y = g + 2.05; box(b, Fy(y), p.o, 0, e * (p.hd + 0.02), 0.5, 0.32, 0.02, 0xeef0ec); box(b, Fy(y + 0.09), p.o, 0, e * (p.hd + 0.032), 0.4, 0.05, 0.008, 0x2f6a4c); for (let i = 0; i < 4; i++) box(b, Fy(y - 0.05), p.o - 0.135 + i * 0.09, 0, e * (p.hd + 0.032), 0.05, 0.09, 0.008, 0x2a2c2c); }
}
/** 煉瓦アーチの飾りと、ガード下の店 */
function archFine(b, lit, S, H) {
  const { A, B } = S, M = mix(A, B, 0.5), T = -1.3, g = Math.min(groundY(M.x, M.z), groundY(A.x, A.z), groundY(B.x, B.z)) - M.y, k0 = S.arch * 997 | 0, F = { ...M, dx: (B.x - A.x) / 12, dz: (B.z - A.z) / 12 }; F.nx = -F.dz; F.nz = F.dx; const X = (o, y, u, w, h, l, c, m = b) => box(m, F, o, y, u, w, h, l, c), at = (o, u, y) => [F.x + F.nx * o + F.dx * u, F.y + y, F.z + F.nz * o + F.dz * u];
  for (const q of [1, -1]) {
    const o = q * (H - 0.25), N = 26, i = q * (H - 1.33), kind = (k0 + (q > 0 ? 0 : 3)) % 5;
    for (let k = 0; k < N; k++) { const p = ARC(0, T, k / N, g), r = ARC(0, T, (k + 1) / N, g), n = Math.hypot(p[0], (p[1] - g - 0.9)) || 1, ex_ = 1 + 0.3 / n; bar(b, at(o + q * 0.03, p[0] * ex_, g + 0.9 + (p[1] - g - 0.9) * ex_), at(o + q * 0.03, r[0] * ex_, g + 0.9 + (r[1] - g - 0.9) * ex_), 0.1, 0.44, k & 1 ? 0x9a5644 : 0x84432f); }
    X(o + q * 0.09, T - 0.36, 0, 0.2, 0.62, 0.5, STONE); for (const e of [-1, 1]) { X(o + q * 0.06, g + 0.86, e * 5.28, 0.16, 0.2, 1.5, STONE); X(o + q * 0.05, g + 0.22, e * 5.3, 0.14, 0.7, 1.46, 0x9a968c); pipe(b, at(o + q * 0.13, e * 5.92, g + 0.1), at(o + q * 0.13, e * 5.92, T + 0.6), 0.06, IRON, 8); for (let y = g + 1; y < T; y += 1.5) X(o + q * 0.08, y, e * 5.92, 0.12, 0.05, 0.2, IRON); }
    for (let u = -5.8; u < 5.9; u += 0.32) X(o + q * 0.04, T + 0.56, u, 0.12, 0.14, 0.15, 0x84432f); X(o + q * 0.03, T + 0.36, 0, 0.08, 0.08, 12, 0x9a5644);
    // 店の面（奥の壁の手前）
    const z = v => i + q * v, top = g + 2.55, W2 = 4.4; X(z(0.06), top + 0.12, 0, 0.14, 0.24, W2 * 2, 0x33271e); // まぐさ
    if (kind === 1) { for (let y = g + 0.06; y < top; y += 0.12) X(z(0.05), y, 0, 0.05, 0.085, W2 * 2 - 0.3, 0x9aa09f); for (const e of [-1, 0, 1]) X(z(0.1), (g + top) / 2, e * (W2 - 0.1), 0.1, top - g, 0.12, STL); X(z(0.09), g + 0.12, 0, 0.09, 0.16, W2 * 2 - 0.3, STL); } // シャッター
    else {
      const wd = kind === 3 ? 0x2c2e30 : 0x4a3222; X(z(0.03), (g + top) / 2, 0, 0.03, top - g, W2 * 2 - 0.2, kind === 3 ? 0x232c36 : 0xd8c49a); if (kind !== 3) X(z(0.05), (g + 0.75 + top) / 2, 0, 0.012, top - g - 0.85, W2 * 2 - 0.3, 0xffd890, lit);
      X(z(0.07), g + 0.3, 0, 0.07, 0.6, W2 * 2 - 0.2, wd); for (let u = -W2 + 0.1; u <= W2 - 0.05; u += 1.075) X(z(0.09), (g + top) / 2, u, 0.09, top - g, 0.09, wd); if (kind !== 3) for (let u = -W2 + 0.25; u < W2 - 0.1; u += 0.135) X(z(0.075), (g + 0.6 + top) / 2, u, 0.03, top - g - 0.6, 0.022, wd); for (const y of [0.62, 1.3, 1.9]) X(z(0.085), g + y, 0, 0.05, 0.05, W2 * 2 - 0.2, wd);
      if (kind !== 3) { const nc = [0x24365a, 0x7a2a24, 0x2f4a3a, 0x5a3a20][k0 % 4]; pipe(b, at(z(0.3), -1.35, top - 0.08), at(z(0.3), 1.35, top - 0.08), 0.018, 0x8a6a3a, 6); for (let k = 0; k < 5; k++) X(z(0.3 + (k & 1) * 0.02), top - 0.38, -1.06 + k * 0.53, 0.012, 0.58, 0.5, nc); for (const e of [-1, 1]) for (const v of [2.1, 3.3]) { const p = at(z(0.55), e * v, top - 0.12); b.cyl(0.1, 0.1, 0.05, p[0], p[1] + 0.29, p[2], IRON, 10); b.cyl(0.1, 0.1, 0.05, p[0], p[1] - 0.29, p[2], IRON, 10); lit.sphere(1, p[0], p[1], p[2], 0xd23a22, 12, 0.19, 0.27, 0.19); for (let j = -3; j <= 3; j++) { const r = 0.192 * Math.sqrt(1 - (j / 4.4) ** 2); b.cyl(r, r, 0.012, p[0], p[1] + j * 0.066, p[2], 0x7a1a12, 12); } }
        X(z(0.55), g + 0.22, 3.6, 0.42, 0.44, 0.5, 0xc7a21e); X(z(0.55), g + 0.5, 3.6, 0.38, 0.05, 0.38, 0x8f6b42); for (const v of [-2.6, -3.3]) { X(z(0.5), g + 0.4, v, 0.32, 0.05, 0.32, 0x8f6b42); for (const e of [-0.12, 0.12]) for (const f of [-0.12, 0.12]) X(z(0.5) + e, g + 0.19, v + f, 0.035, 0.38, 0.035, 0x5c3f28); } }
    }
    { const y = T - 0.95; X(z(0.1), y, 0, 0.12, 0.42, 3.4, kind === 1 ? 0x8a877c : 0x2f241b); if (kind !== 1) { X(z(0.17), y, 0, 0.02, 0.32, 3.24, 0xe9dcb8); for (const e of [-1, 1]) { pipe(b, at(z(0.16), e * 1.2, y + 0.3), at(z(0.42), e * 1.2, y + 0.42), 0.015, IRON, 5); const p = at(z(0.44), e * 1.2, y + 0.38); b.cyl(0.03, 0.1, 0.1, p[0], p[1], p[2], IRON, 10); X(z(0.44), y + 0.325, e * 1.2, 0.09, 0.02, 0.09, 0xffe2a8, lit); } } } // 看板の板と、笠つきの灯
    if (kind !== 1) { X(z(0.2), T - 1.55, 3.2, 0.3, 0.3, 0.5, 0xb9bcb8); for (let k = 0; k < 4; k++) X(z(0.36), T - 1.64 + k * 0.06, 3.2, 0.02, 0.02, 0.42, STL); }
  }
}

// ───── 駅 ─────
/** 改札の場所 [どちらがわ, 何番目の柱間]。建物や道にかからない所を、dev の検査で選んだもの */
export const GATE = { 'yamanote:tamachi': [-1, 1], 'yamanote:gotanda': [1, 1], 'yamanote:harajuku': [1, 0], 'yamanote:nippori': [1, 3], 'yamanote:akihabara': [1, 3], 'chuosobu:asakusabashi': [-1, 1], 'yamanote:meguro': [-1, 3], 'yamanote:mejiro': [1, 0], 'yamanote:komagome': [1, -1], 'chuosobu:shinanomachi': [-1, 0], 'yamanote:ebisu': [1, 1], 'yamanote:shinjuku': [-1, 3], 'yamanote:tabata': [1, -3], 'chuosobu:shinjuku': [-1, -2], 'chuosobu:yotsuya': [-1, -3], 'chuosobu:ochanomizu': [-1, 3], 'yamanote:osaki': [-1, -3], 'yamanote:shibuya': [1, -1], 'yamanote:otsuka': [1, 0], 'chuosobu:ichigaya': [-1, 0], 'chuosobu:akihabara': [-1, 0] };
/** 駅ビルと重なるので、建物のほうをどける改札 */
export const GATE_CLEAR = ['yamanote:shimbashi', 'yamanote:shinagawa', 'chuosobu:akihabara'];
/** 改札の中心と向き */
export function gateOf(W, line, st) {
  const q = pathAt(line.path, st.s, {}), nx = -q.dz, nz = q.dx, T = GATE[line.id + ':' + st.id], k = T ? T[1] : 0, x = q.x + q.dx * k * 12, z = q.z + q.dz * k * 12; let side = T ? T[0] : hash2(st.x, st.z, 5) < 0.5 ? 1 : -1;
  if (!T && W.noGate(x + nx * side * 15, z + nz * side * 15)) side = -side; return { st, side, k, x: x + nx * side * 15, z: z + nz * side * 15, poly: [[14, -4.5], [14, 4.5], [17, 4.5], [17, -4.5]].map(([o, u]) => [x + nx * side * o + q.dx * u, z + nz * side * o + q.dz * u]) };
}
/** まっすぐ作ったホームを、線路の曲がりに合わせる。F は駅のまんなかの枠、from は作りはじめの頂点 */
const bent = (line, st, F, o, u) => { const L = line.path, s = st.s + u, A = frame(L, line.closed ? (s + L.len) % L.len : Math.max(0, Math.min(L.len, s)), 0), k = line.closed ? 0 : Math.min(0, s) + Math.max(0, s - L.len); return [A.x + A.nx * o + A.dx * k - F.x - F.nx * o - F.dx * u, A.z + A.nz * o + A.dz * k - F.z - F.nz * o - F.dz * u]; };
function bend(b, from, line, st, F) { const P = b.pos; for (let i = from * 3; i < P.length; i += 3) { if (P[i + 1] < F.y - 0.7) continue; const x = P[i] - F.x, z = P[i + 2] - F.z, u = x * F.dx + z * F.dz, o = x * F.nx + z * F.nz; if (Math.abs(u) > 60 || Math.abs(o) > 11.4) continue; const d = bent(line, st, F, o, u); P[i] += d[0]; P[i + 2] += d[1]; } }
/** 編成の長さまでのびたホーム。[左右, 向き, 何番目, 幅の種類] */
const extOf = (line, st) => { const T = (JREXT[line.id + ':' + st.id] || '|').split('|'), out = []; T.forEach((a, i) => { const n = a.length / 2; for (const e of [0, 1]) for (let k = 0; k < n; k++) { const w = +a[e * n + k]; if (!w) break; out.push([i ? 1 : -1, e ? 1 : -1, k, w]); } }); return out; };
const EX = w => w > 1 ? 6.9 : 4.95;
function extend(b, line, st, railH) {
  for (const [s, e, k, w] of extOf(line, st)) { const L = line.path, half = rollOf(line.id).len / 2 + 3, u0 = 40 + k * 10, u1 = Math.min(half, u0 + 10), at = u => { const q = st.s + e * u; return frame(L, line.closed ? (q + L.len) % L.len : Math.max(0, Math.min(L.len, q)), railH); }, M = 2; for (let i = 0; i < M; i++) { let A = at(u0 + (u1 - u0) * i / M), B = at(u0 + (u1 - u0) * (i + 1) / M); if (e < 0) [A, B] = [B, A]; const a = 3.45, c = EX(w), P = s > 0 ? [[c, 1.1], [a, 1.1], [a, 0.72], [a + 0.5, 0.5], [c, 0.5]] : [[-a, 1.1], [-c, 1.1], [-c, 0.5], [-a - 0.5, 0.5], [-a, 0.72]]; sweep(b, A, B, P, [0xb7b2a5, 0x8f8d86, 0x8f8d86, 0x8f8d86, 0x8f8d86]);
      const o = s * (c - 0.08), R = s > 0 ? [[c + 0.35, 4.66], [3.05, 4.5], [3.05, 4.42], [c + 0.35, 4.58]] : [[-3.05, 4.5], [-c - 0.35, 4.66], [-c - 0.35, 4.58], [-3.05, 4.42]]; sweep(b, A, B, R, 0xe8eae7); sweep(b, A, B, [[o + 0.06, 2.4], [o - 0.06, 2.4], [o - 0.06, 1.1], [o + 0.06, 1.1]], 0xc9cbc4); sweep(b, A, B, [[o + 0.025, 3.6], [o - 0.025, 3.6], [o - 0.025, 2.4], [o + 0.025, 2.4]], 0x232c36);
      if (!i) { const C = e < 0 ? B : A, ox = s * (w > 1 ? 5.9 : 4.7); box(b, C, ox, 2.8, 0, 0.18, 3.4, 0.18, 0x77807c); bar(b, pt(C, ox, 3.6), pt(C, s * 3.3, 4.45), 0.12, 0.16, 0x77807c); bar(b, pt(C, s * 3.9, 0.45), pt(C, s * c, 0.45), 0.3, 0.3, CON2); bar(b, pt(C, s * 4.4, -0.9), pt(C, s * c, 0.35), 0.24, 0.3, CON2); } } }
}
/** のびたホームの細かい部材。10m ごと */
function extFine(b, lit, G, line, st, railH, [s, e, k, w]) {
  const L = line.path, half = rollOf(line.id).len / 2 + 3, u0 = 40 + k * 10, u1 = Math.min(half, u0 + 10), at = u => { const q = st.s + e * u; return frame(L, line.closed ? (q + L.len) % L.len : Math.max(0, Math.min(L.len, q)), railH); }, c = EX(w), last = u1 >= half - 0.01 || !extOf(line, st).some(q => q[0] === s && q[1] === e && q[2] === k + 1), N = 4;
  for (let i = 0; i < N; i++) { let A = at(u0 + (u1 - u0) * i / N), B = at(u0 + (u1 - u0) * (i + 1) / N); if (e < 0) [A, B] = [B, A]; const T = (a, z, y, col, m = b) => sweep(m, A, B, s > 0 ? [[z, y], [a, y]] : [[-a, y], [-z, y]], col, true); T(4.2, 4.5, 1.112, 0xe0b41c); T(3.48, 3.6, 1.106, 0xefefe8); for (const q of [4.26, 4.35, 4.44]) for (let v = 0; v < 8; v++) { const C = mix(A, B, (v + 0.5) / 8); box(b, C, s * q, 1.117, 0, 0.035, 0.012, 0.22, 0xc99e12); } for (const q of [3.6, (3.4 + c) / 2, c - 0.1]) box(b, mix(A, B, 0.5), s * q, 4.42, 0, 0.07, 0.08, (u1 - u0) / N + 0.05, 0x8f9692); if (i % 2) { const C = mix(A, B, 0.5); box(b, C, s * (3.4 + c) / 2, 4.3, 0, 0.14, 0.07, 1.5, 0xd9dad6); box(lit, C, s * (3.4 + c) / 2, 4.255, 0, 0.09, 0.03, 1.44, 0xfffaf0); } for (const v of [0.25, 0.75]) box(b, mix(A, B, v), s * (c - 0.08), 3.0, 0, 0.1, 1.24, 0.05, 0x8f9692); }
  const C = at((u0 + u1) / 2), ry = Math.atan2(C.dx, C.dz); if (w > 1 && k % 2 === 0) { for (let i = 0; i < 4; i++) { box(b, C, s * 6.4, 1.53, i * 0.52, 0.42, 0.05, 0.46, 0x3f6f9a); box(b, C, s * 6.6, 1.8, i * 0.52, 0.05, 0.42, 0.46, 0x3f6f9a); } box(b, C, s * 6.4, 1.3, 0.78, 0.3, 0.42, 1.7, 0x6f7678); } void ry;
  if (last) { const E = at(u1 - 0.1); for (const y of [1.5, 1.85, 2.2]) bar(b, pt(E, s * 3.7, y), pt(E, s * c, y), 0.05, 0.05, 0xd9dad6); for (let o = 3.7; o <= c; o += 0.6) box(b, E, s * o, 1.66, 0, 0.05, 1.14, 0.05, 0xd9dad6); }
}
/** 駅の大きな形。戻り値: 改札の位置と、近くで作る部材 */
export function station(W, b, line, st, railH) {
  const q = pathAt(line.path, st.s, {}), y = baseHeight(q.x, q.z) + railH, F0 = { x: q.x, y, z: q.z, dx: q.dx, dz: q.dz, nx: -q.dz, nz: q.dx }, g0 = groundY(q.x, q.z), GT = GATE[line.id + ':' + st.id], gk = GT ? GT[1] : 0; let F = F0; const ang = Math.atan2(-q.dz, q.dx), _r = {}, n0 = b.n, X = (o, v, u, w, h, l, c) => { if (l !== 80) return box(b, F, o, v, u, w, h, l, c); for (let i = 0; i < 8; i++) box(b, F, o, v, u - 35 + i * 10, w, h, 10, c); }, cells = [], off = u => Math.hypot(...bent(line, st, F0, 0, u));
  const { side } = W.gatePts.find(o => o.st === st); const GF = { ...F0, x: F0.x + F0.dx * gk * 12, z: F0.z + F0.dz * gk * 12 };
  // （乗りかえ駅では、となりの駅の壁の中をさける）
  const gx = GF.x + GF.nx * side * 15, gz = GF.z + GF.nz * side * 15, gy = groundY(gx, gz);
  for (const s of [-1, 1]) {
    X(s * 6.8, 0.92, 0, 6.7, 0.36, 80, 0xb7b2a5); X(s * 6.95, 0.32, 0, 6.2, 0.86, 80, 0x8f8d86); // ホームの床と、下がひっこんだ壁
    for (const [o, w, r] of [[3.95, 1.9, 0.12], [5.85, 2.0, 0.05], [7.85, 2.0, -0.05], [9.75, 1.8, -0.1]]) { const c = 0xe8eae7; for (let i = -3.5; i < 4; i++) b.brick(w + 0.03, 0.07, 10, F.x + F.nx * s * o + F.dx * i * 10, F.y + 4.55 + (Math.abs(o - 6.8) - 1) * 0.09, F.z + F.nz * s * o + F.dz * i * 10, c, ...(() => { const a = Math.atan(0.09) * (o < 6.8 ? 1 : -1) * s, C = Math.cos(a), D = Math.sin(a); return [-F.nx * C, D, -F.nz * C, F.nx * D, C, F.nz * D, F.dx, 0, F.dz]; })()); void r; } // 中央が低い屋根
    X(s * 6.8, 4.36, 0, 0.3, 0.22, 80, 0x77807c); X(s * 3.0, 4.72, 0, 0.12, 0.2, 80, 0x8f9692); X(s * 10.62, 4.72, 0, 0.12, 0.2, 80, 0x8f9692);
    for (let k = -3; k <= 3; k++) { X(s * 6.8, 2.75, k * 12, 0.22, 3.3, 0.22, 0x77807c); for (const e of [-1, 1]) { bar(b, pt({ ...F, x: F.x + F.dx * k * 12, z: F.z + F.dz * k * 12 }, s * 6.8 + e * 0.1, 3.5), pt({ ...F, x: F.x + F.dx * k * 12, z: F.z + F.dz * k * 12 }, s * 6.8 + e * 3.4, 4.58), 0.14, 0.18, 0x77807c); } }
    X(s * 10.1, 1.75, 0, 0.12, 1.3, 80, 0xc9cbc4); X(s * 10.1, 3.0, 0, 0.05, 1.2, 80, 0x232c36); X(s * 10.1, 3.64, 0, 0.14, 0.08, 80, 0x8f9692); // 外がわの腰壁と風よけのガラス
    for (let k = -3; k <= 3; k++) {
      const cx = F.x + F.dx * k * 12, cz = F.z + F.dz * k * 12, qx = cx + F.nx * s * 6.8, qz = cz + F.nz * s * 6.8; let cut = off(k * 12) > 2.5 && !(k === gk && s === side);
      for (const u of [-5, 0, 5]) { roadNear(qx + F.dx * u, qz + F.dz * u, _r); if (_r.o && _r.d < _r.o.half + 2) cut = true; streetNear(qx + F.dx * u, qz + F.dz * u, _r, 3); if (_r.i >= 0 && _r.e < 0.3 && streets.w[_r.i] > 3) cut = true; }
      for (const o of W.gatePts) if (o.st !== st && Math.abs(o.x - qx) < 30 && Math.abs(o.z - qz) < 30) for (const u of [-6, -3, 0, 3, 6]) for (const w of [-3.5, 0, 3.5]) { const x = qx + F.dx * u + F.nx * w, z = qz + F.dz * u + F.nz * w; if (Math.hypot(x - o.x, z - o.z) < 8) cut = true; }
      if (cut) { X(s * 6.8, -0.75, k * 12, 6.4, 1.1, 0.9, CON); X(s * 6.8, -0.45, k * 12, 0.9, 0.7, 12, CON2); continue; }
      const h = y - g0 - 0.2, m = (y + g0) / 2 - 0.1 - y; X(s * 6.8, m - 0.6, k * 12, 7, h + 1.2, 12, 0xbfbab0); addCollider({ x: qx, z: qz, hw: 6, hd: 3.5, rot: -ang, y0: g0 - 3, y1: y, mat: 'stone' });
      const dy = g0 - y; X(s * 10.33, dy + 4.0, k * 12, 0.14, 0.5, 12, 0x8a877c); X(s * 10.35, -0.42, k * 12, 0.2, 0.3, 12, 0xa9a79f); cells.push({ s, k, dy });
    }
  }
  bend(b, n0, line, st, F0); extend(b, line, st, railH);
  // 改札口の屋根（地上）と、駅へ続く庇
  F = GF; const d = (gy - y), u0 = side * 15; X(u0, d + 3.52, 0, 5.4, 0.16, 9.4, 0xeceeea); for (const e of [-1, 1]) X(u0, d + 3.5, e * 4.72, 5.44, 0.34, 0.06, line.color); X(u0 + side * 2.72, d + 3.5, 0, 0.06, 0.34, 9.5, line.color); X(side * 11.35, d + 3.5, 0, 2.0, 0.14, 7.6, 0xeceeea);
  for (const e of [-4, 4]) { X(u0, d + 1.72, e, 0.26, 3.44, 0.26, 0x7d8386); addCollider({ x: gx + F.dx * e, z: gz + F.dz * e, hw: 0.24, hd: 0.24, rot: -ang, y0: gy - 1, y1: gy + 3.4, mat: 'metal', thin: true }); }
  F = F0; return { F, GF, gk, x: gx, z: gz, y: gy, px: q.x, pz: q.z, py: y + 1.1, ang, side, fine: [-1, 0, 1].map(j => ({ x: F.x + F.dx * j * 28, z: F.z + F.dz * j * 28, st: true, f: (b2, lit, G) => { const a = b2.n, c = lit.n, L = []; stationFine(b2, lit, { add: m => { L.push(m); G.add(m); }, mat: G.mat }, { F, GF, gk, line, st, side, d, j, cells: cells.filter(c => Math.round(c.k / 2.4) === j) }); bend(b2, a, line, st, F0); bend(lit, c, line, st, F0); for (const q of L) { if (q.position.y < F0.y - 0.7) continue; const x = q.position.x - F0.x, z = q.position.z - F0.z, u = x * F0.dx + z * F0.dz, o = x * F0.nx + z * F0.nz; if (Math.abs(o) > 11.4) continue; const e = bent(line, st, F0, o, u); q.position.x += e[0]; q.position.z += e[1]; } } })).concat(extOf(line, st).map(q => { const L = line.path, w = st.s + q[1] * (45 + q[2] * 10), C = pathAt(L, line.closed ? (w + L.len) % L.len : w, {}); return { x: C.x, z: C.z, st: true, f: (b2, lit, G) => extFine(b2, lit, G, line, st, railH, q) }; })) };
}
/** 駅名や案内の板 */
function board(G, F, o, y, u, w, h, face, draw, px = 512) {
  const t = canvasTex(textCanvas(px, Math.round(px * h / w), draw), false, 8), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), G.mat(t)); m.position.set(F.x + F.nx * o + F.dx * u, F.y + y, F.z + F.nz * o + F.dz * u); m.rotation.y = face; m.userData.own = true; G.add(m);
}
function stationFine(b, lit, G, { F, GF, gk, line, st, side, d, j, cells }) {
  const X = (o, v, u, w, h, l, c, m = b) => { if (l !== 26.7) return box(m, F, o, v, u, w, h, l, c); for (let i = -1; i < 2; i++) box(m, F, o, v, u + i * 8.9, w, h, 8.9, c); }, P = (o, v, u) => [F.x + F.nx * o + F.dx * u, F.y + v, F.z + F.nz * o + F.dz * u], hex = '#' + line.color.toString(16).padStart(6, '0'), L = line.stations, i = L.indexOf(st), nx = L[(i + 1) % L.length], pv = L[(i + L.length - 1) % L.length], u0 = j * 26.7, u1 = u0 - 13.35, u2 = u0 + 13.35, along = Math.atan2(F.nx, F.nz);
  const plate = (g, w, h) => { g.fillStyle = '#f6f6f2'; g.fillRect(0, 0, w, h); g.fillStyle = hex; g.fillRect(0, h * 0.68, w, h * 0.13); g.fillStyle = '#2f7a4a'; g.fillRect(0, h * 0.62, w, h * 0.06); g.fillStyle = '#23262a'; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = h * 0.4; do g.font = `bold ${z}px ${FONT}`; while (g.measureText(st.name).width > w * 0.86 && (z *= 0.92)); g.fillText(st.name, w / 2, h * 0.34); g.font = `bold ${h * 0.115}px ${FONT}`; g.textAlign = 'left'; if (pv && (line.closed || i > 0)) g.fillText('◀ ' + pv.name, w * 0.03, h * 0.9); g.textAlign = 'right'; if (nx && (line.closed || i < L.length - 1)) g.fillText(nx.name + ' ▶', w * 0.97, h * 0.9); };
  for (const s of [-1, 1]) {
    // ホームの上: 点字ブロック、白線、端のゴム、床の目地
    X(s * 4.35, 1.106, u0, 0.3, 0.014, 26.7, 0xe0b41c); for (const o of [4.26, 4.35, 4.44]) for (let u = u1 + 0.1; u < u2; u += 0.3) X(s * o, 1.118, u, 0.035, 0.012, 0.22, 0xc99e12); X(s * 3.53, 1.104, u0, 0.1, 0.01, 26.7, 0xefefe8); X(s * 3.46, 1.0, u0, 0.03, 0.14, 26.7, 0x33363a); for (let u = u1; u < u2; u += 1.5) X(s * 7.2, 1.102, u, 5.4, 0.004, 0.018, 0x8f8d86); for (const o of [5.6, 7.2, 8.8]) X(s * o, 1.102, u0, 0.018, 0.004, 26.7, 0x8f8d86);
    // 屋根の裏: 母屋、折板の筋、蛍光灯、雨どい
    for (const o of [3.6, 4.7, 5.8, 7.8, 8.9, 10.0]) X(s * o, 4.44 + (Math.abs(o - 6.8) - 1) * 0.09, u0, 0.08, 0.1, 26.7, 0x8f9692); for (let u = u1; u < u2; u += 0.45) for (const [a, c] of [[3.05, 6.7], [6.9, 10.55]]) bar(b, P(s * a, 4.51 + (Math.abs(a - 6.8) - 1) * 0.09, u), P(s * c, 4.51 + (Math.abs(c - 6.8) - 1) * 0.09, u), 0.05, 0.03, 0xb4b8b4); for (const o of [5.2, 8.4]) for (let u = u1 + 1.5; u < u2; u += 3) { X(s * o, 4.28, u, 0.14, 0.07, 1.5, 0xd9dad6); X(s * o, 4.235, u, 0.09, 0.03, 1.44, 0xfffaf0, lit); }
    for (let k = -3; k <= 3; k++) if (k * 12 >= u1 && k * 12 < u2) { const u = k * 12; X(s * 6.8, 1.16, u, 0.36, 0.1, 0.36, 0x5f6664); X(s * 6.8, 2.0, u, 0.24, 0.5, 0.24, 0xd9a91e); pipe(b, P(s * 6.98, 1.1, u), P(s * 6.98, 4.3, u), 0.045, 0xb4b8b4, 7); for (const e of [-1, 1]) X(s * 6.8 + e * 0.12, 3.4, u, 0.05, 0.4, 0.3, 0x77807c); }
    // 長いす、自動販売機、ごみ箱、駅名標、時計
    const v = u0 + 4 + s; for (let k = 0; k < 4; k++) { X(s * 7.6, 1.53, v + k * 0.56, 0.42, 0.05, 0.46, 0x3f6f9a); X(s * 7.82, 1.8, v + k * 0.56, 0.05, 0.42, 0.46, 0x3f6f9a); } for (const e of [-0.1, 1.78]) X(s * 7.6, 1.31, v + e, 0.36, 0.42, 0.06, STL); X(s * 9.6, 2.02, u0 - 5, 0.72, 1.84, 1.05, j ? 0xd8dcdc : 0xb52a22); X(s * 9.23, 2.42, u0 - 5, 0.02, 0.8, 0.9, 0xf4f8ff, lit); for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) { const p = P(s * 9.2, 2.16 + r * 0.26, u0 - 5.38 + k * 0.127); b.cyl(0.04, 0.04, 0.16, p[0], p[1], p[2], [0xc03a2a, 0xe0b41c, 0x2f6a9a, 0x3a7a4a, 0xe8e4d8][(k + r) % 5], 7); } X(s * 9.22, 1.5, u0 - 5, 0.03, 0.2, 0.7, IRON); for (const e of [0, 0.5]) { X(s * 9.65, 1.52, u0 - 3.9 + e, 0.5, 0.84, 0.44, 0x9aa3a6); X(s * 9.39, 1.75, u0 - 3.9 + e, 0.02, 0.14, 0.2, IRON); }
    X(s * 6.8, 3.32, u0 - 2.5, 0.12, 0.62, 2.1, 0xe9e9e4); for (const e of [-0.85, 0.85]) pipe(b, P(s * 6.8, 3.6, u0 - 2.5 + e), P(s * 6.8, 4.3, u0 - 2.5 + e), 0.02, STL, 5); for (const e of [1, -1]) board(G, F, s * 6.8 + e * 0.065, 3.32, u0 - 2.5, 2.06, 0.58, along + (e > 0 ? 0 : Math.PI), plate, 640);
    { const p = P(s * 6.8, 3.55, u0 + 7); X(s * 6.8, 3.98, u0 + 7, 0.05, 0.5, 0.05, IRON); b.brick(0.13, 0.52, 0.52, p[0], p[1], p[2], IRON, -F.nx, 0, -F.nz, 0, 1, 0, F.dx, 0, F.dz); for (const e of [-1, 1]) { X(s * 6.8 + e * 0.07, 3.55, u0 + 7, 0.01, 0.44, 0.44, 0xf8f6ee, lit); X(s * 6.8 + e * 0.078, 3.62, u0 + 7, 0.008, 0.16, 0.025, IRON); X(s * 6.8 + e * 0.078, 3.55, u0 + 7.05, 0.008, 0.022, 0.12, IRON); } }
    for (let u = u1; u <= u2; u += 2.225) { X(s * 10.1, 3.0, u, 0.1, 1.24, 0.06, 0x8f9692); X(s * 10.17, 1.75, u, 0.012, 1.28, 0.03, 0x8f8d86); } X(s * 10.1, 2.42, u0, 0.16, 0.07, 26.7, 0x8f9692);
    if (j) { const u = j * 39.9, w = extOf(line, st).find(q => q[0] === s && q[1] === j && q[2] === 0), o0 = w ? EX(w[3]) : 4.6; for (const y of [1.5, 1.85, 2.2]) bar(b, P(s * o0, y, u), P(s * 10, y, u), 0.05, 0.05, 0xd9dad6); for (let o = o0; o <= 10; o += 0.9) X(s * o, 1.66, u, 0.05, 1.14, 0.05, 0xd9dad6); }
  }
  // 高架下の駅の壁: 腰のタイル、店のガラス、よろい戸、掲示板
  for (const { s, k, dy } of cells) { const f = s * 10.3, z = v => f + s * v, u = k * 12, kd = (k * 7 + (s > 0 ? 3 : 0) + (st.s | 0)) % 4, gate = s === side && k === gk, Y = v => dy + v;
    for (const e of [-1, 1]) { X(z(0.09), Y(1.9), u + e * 5.8, 0.24, 4.3, 0.4, 0xa9a79f); X(z(0.12), Y(0.15), u + e * 5.8, 0.34, 0.5, 0.5, 0x8d897f); } X(z(0.05), Y(4.35), u, 0.1, 0.05, 11.6, STL); pipe(b, P(z(0.12), Y(0.1), u + 5.45), P(z(0.12), -0.5, u + 5.45), 0.06, 0x9aa09c, 8);
    if (gate) { X(z(0.03), Y(1.6), u, 0.05, 3.2, 7.4, 0x1d1f21); X(z(0.05), Y(1.25), u, 0.02, 2.3, 6.8, 0x6b6250, lit); X(z(0.065), Y(0.35), u, 0.02, 0.5, 6.8, 0x4a4640, lit); for (let e = -3; e <= 3; e += 1.2) X(z(0.07), Y(2.32), u + e, 0.02, 0.05, 0.9, 0xfff6e4, lit); for (let e = -3.6; e <= 3.61; e += 1.8) X(z(0.1), Y(1.6), u + e, 0.14, 3.2, 0.09, 0xb9bdbb); X(z(0.1), Y(2.55), u, 0.12, 0.09, 7.3, 0xb9bdbb); X(z(0.08), Y(0.06), u, 0.12, 0.12, 7.3, 0xb9bdbb); X(z(0.12), Y(4.9), u, 0.2, 1.1, 8.4, 0xf2f2ee); X(z(0.2), Y(4.4), u, 0.06, 0.1, 8.4, line.color); board(G, F, z(0.225), Y(4.95), u, 7.8, 0.92, along + (s > 0 ? 0 : Math.PI), (g, w, h) => { g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#23262a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${h * 0.68}px ${FONT}`; g.fillText(st.name + '駅', w * 0.46, h * 0.52); g.fillStyle = hex; g.fillRect(w * 0.78, h * 0.2, h * 0.6, h * 0.6); g.fillStyle = '#23262a'; g.font = `bold ${h * 0.34}px ${FONT}`; g.textAlign = 'left'; g.fillText('改札口', w * 0.86, h * 0.52); }, 1024); continue; }
    for (let v = 4.9; v < -dy - 0.8; v += 0.13) X(z(0.05), Y(v), u, 0.05, 0.07, 5, 0x9a9890); X(z(0.04), Y(5.4), u, 0.05, 1.2, 5.2, 0x5f6260);
    if (kd === 0 || kd === 3) { const sc = [0x8a2f28, 0x2f5a4a, 0x2a3f66, 0x6a4a26][(k + 4 + (st.s | 0)) % 4]; X(z(0.03), Y(1.45), u, 0.05, 2.9, 10.6, 0x232c36); X(z(0.045), Y(2.72), u, 0.03, 0.2, 10.4, 0xfff1d8, lit); for (let e = -5.3; e <= 5.31; e += 1.767) X(z(0.08), Y(1.45), u + e, 0.1, 2.9, 0.07, 0xaeb2b0); X(z(0.09), Y(0.12), u, 0.14, 0.24, 10.6, 0x6f6d68); X(z(0.14), Y(3.28), u, 0.26, 0.7, 10.8, sc); X(z(0.28), Y(3.28), u, 0.02, 0.1, 9.6, 0xe9e0c8); for (const e of [-1, 1]) X(z(0.12), Y(1.15), u + e * 0.3, 0.05, 0.5, 0.03, 0xd9dad6); X(z(0.75), Y(2.98), u, 1.3, 0.05, 10.8, sc); X(z(1.4), Y(2.88), u, 0.02, 0.22, 10.8, sc); for (const e of [-5, 0, 5]) bar(b, P(z(0.12), Y(3.4), u + e), P(z(1.38), Y(3.0), u + e), 0.03, 0.03, STL); }
    else { for (let v = 0.12; v < 1.2; v += 0.2) X(z(0.025), Y(v), u, 0.03, 0.185, 11.2, v > 1 ? 0x3f5a50 : 0xcfd0c8); for (let e = -5.6; e <= 5.6; e += 0.2) X(z(0.043), Y(0.62), u + e, 0.004, 1.2, 0.012, 0x8f8d86); if (kd === 1) { X(z(0.05), Y(2.15), u - 1.6, 0.07, 1.36, 4.4, 0x8a9096); const pc = [0x35608a, 0xb8492f, 0xd9b23a, 0x4f7a4a]; for (let e = 0; e < 4; e++) { X(z(0.09), Y(2.15), u - 3.16 + e * 1.04, 0.015, 1.18, 0.86, 0xf2efe4); X(z(0.1), Y(2.4), u - 3.16 + e * 1.04, 0.01, 0.52, 0.76, pc[(e + k + 8) % 4]); for (let r = 0; r < 4; r++) X(z(0.1), Y(2.05 - r * 0.1), u - 3.16 + e * 1.04, 0.01, 0.035, 0.6 - r * 0.07, 0x6a6a66); } X(z(0.2), Y(2.95), u - 1.6, 0.4, 0.06, 4.6, 0x8a9096); X(z(0.2), Y(2.9), u - 1.6, 0.06, 0.03, 4.2, 0xfffaf0, lit); } X(z(0.05), Y(1.05), u + 3.1, 0.08, 2.1, 0.95, 0x7f8a86); X(z(0.1), Y(1.0), u + 2.78, 0.05, 0.12, 0.05, 0xd9dad6); for (let r = 0; r < 7; r++) X(z(0.1), Y(0.35 + r * 0.06), u + 3.1, 0.02, 0.025, 0.6, 0x5f6a66); X(z(0.1), Y(2.35), u + 3.1, 0.16, 0.12, 0.3, 0xfff1d8, lit); }
  }
  if (j !== Math.max(-1, Math.min(1, Math.round(gk / 2.4)))) return; F = GF;
  // 改札: 屋根の裏、柱の根もと、自動改札、きっぷうりば
  const o0 = side * 15, Y = v => d + v; for (let u = -4.4; u <= 4.41; u += 1.1) X(o0, Y(3.42), u, 5.3, 0.05, 0.05, 0xb4b8b4); for (const o of [-1.4, 0, 1.4]) for (const u of [-2.6, 0, 2.6]) { X(o0 + o, Y(3.41), u, 0.16, 0.05, 1.3, 0xd9dad6); X(o0 + o, Y(3.38), u, 0.1, 0.02, 1.24, 0xfffaf0, lit); } for (const e of [-4, 4]) { X(o0, Y(0.06), e, 0.46, 0.12, 0.46, 0x5f6664); X(o0, Y(1.5), e, 0.28, 0.22, 0.28, 0xd9a91e); for (const q of [-1, 1]) bar(b, P(o0 + q * 0.1, Y(2.7), e), P(o0 + q * 1.3, Y(3.4), e), 0.08, 0.1, 0x7d8386); } for (const o of [-2.6, 2.6]) X(o0 + o, Y(3.62), 0, 0.1, 0.1, 9.4, 0x8f9692);
  board(G, F, o0 + side * 2.76, Y(3.5), 0, 5.2, 0.32, along + (side > 0 ? 0 : Math.PI), (g, w, h) => { g.fillStyle = hex; g.fillRect(0, 0, w, h); g.fillStyle = line.id === 'yamanote' || line.color === 0xffd400 ? '#1f2420' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${h * 0.72}px ${FONT}`; g.fillText(st.name + '駅　' + line.name, w / 2, h * 0.54); }, 1024);
}
/** 改札機の位置（当たり判定つき）。大きな形と一緒に作る */
export function gates(b, S, F, d) {
  for (let i = 0; i < 5; i++) { const u = -2.6 + i * 1.3, o = S.side * 12.05, X = (oo, v, uu, w, h, l, c) => box(b, F, oo, d + v, uu, w, h, l, c); X(o, 0.5, u, 1.5, 1.0, 0.22, 0xc9ccca); X(o, 1.02, u, 1.52, 0.05, 0.24, 0x3a3f42); X(o + S.side * 0.5, 1.055, u, 0.3, 0.03, 0.18, 0x2f6fb0); X(o + S.side * 0.76, 0.72, u, 0.02, 0.2, 0.14, i % 2 ? 0x2f9a4a : 0xc03a2a); if (i < 4) for (const e of [0.24, 1.06]) X(o, 0.72, u + e, 0.06, 0.36, 0.26, 0xd0701e); addCollider({ x: F.x + F.nx * o + F.dx * u, z: F.z + F.nz * o + F.dz * u, hw: 0.11, hd: 0.76, rot: Math.atan2(F.dz, F.dx), y0: F.y + d - 1, y1: F.y + d + 1.05, mat: 'metal', thin: true }); }
}
export { pathAt };
