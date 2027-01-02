// 水辺: 護岸の壁と手すり、橋の桁・橋脚・欄干。川の輪郭と道の形（実際のデータ）から作る。
import { ROADS, WORLD, pathAt } from './geo.js';
import { waters, streets, streetIdx, linesIn, rails } from './real.js';
import { hash2, baseHeight, waterEdge, waterY, bodyAt, isWater, addCollider, DECK } from './field.js';

/** 名所として作りこんだ橋。ここでは欄干を作らない {x,z,r} */
export const OWN = [];
/** 橋のたもと: ここには岸の柵を置かない。S=橋の Site hw=幅の半分 hl=長さの半分 */
export const MOUTH = [];
const mouth = (x, z) => MOUTH.some(m => { const dx = x - m.S.x, dz = z - m.S.z; return Math.abs(dx * m.S.ca + dz * m.S.sa) < m.hw && Math.abs(-dx * m.S.sa + dz * m.S.ca) < m.hl; });
const own = (x, z) => OWN.find(o => Math.hypot(x - o.x, z - o.z) < o.r);
// 川の輪郭を 4m 以下に切って、区画ごとに分けておく
let segs = null;
function cut(CH) {
  segs = new Map();
  waters.forEach(w => [w.p, ...w.holes].forEach((P, h) => {
    let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } const sg = (a > 0 ? 1 : -1) * (h ? -1 : 1);
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.05) continue; const n = Math.ceil(L / 4), dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L;
      for (let k = 0; k < n; k++) { const x0 = p[0] + dx * L * k / n, z0 = p[1] + dz * L * k / n, x1 = p[0] + dx * L * (k + 1) / n, z1 = p[1] + dz * L * (k + 1) / n, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; if (mx < WORLD.minX + 3 || mx > WORLD.maxX - 3 || mz < WORLD.minZ + 3 || mz > WORLD.maxZ - 3) continue;
        const c = Math.floor(mx / CH) + '_' + Math.floor(mz / CH); let l = segs.get(c); if (!l) segs.set(c, l = []); l.push([x0, z0, x1, z1, -dz * sg, dx * sg]); } // 最後の 2 つは水のほうへの向き
    }
  }));
}
/** 岸の作り: 川・運河はコンクリートと鉄の手すり、堀は石垣、池は低い柵 */
const BANK = {
  river: { wall: 0xa9a69c, cap: 0xb9b6ac, rail: 0x5d6b68, h: 1.1, bars: [1.08, 0.62, 0.3] },
  moat: { wall: 0x8b877c, cap: 0x9c988c, rail: 0x4a4f4c, h: 0.95, bars: [0.93, 0.5] },
  pond: { wall: 0x7f7a6c, cap: 0x8f8a7c, rail: 0x6b5238, h: 0.8, bars: [0.78, 0.42] },
  pool: { wall: 0xb4b2aa, cap: 0xc2c0b8, rail: 0, h: 0, bars: [] },
};
const PAINT = [0x5f7f9a, 0x4f7f78, 0x8a9a92, 0xb7b09a, 0x7d8a96, 0x9a5a4a, 0x6f8a5e];
const _a = {}, _b = {};

export function waterside(ch, b, CH, full) {
  if (!segs) cut(CH); const x0 = ch.x0, z0 = ch.z0, x1 = x0 + CH, z1 = z0 + CH;
  const fence = (ax, az, bx, bz, y, h, mat) => ch.cols.push(addCollider({ x: (ax + bx) / 2, z: (az + bz) / 2, hw: Math.hypot(bx - ax, bz - az) / 2 + 0.05, hd: 0.09, rot: Math.atan2(bz - az, bx - ax), y0: y - 0.4, y1: y + h, mat, thin: true, fence: true }));
  // ── 岸 ──
  for (const [ax, az, bx, bz, nx, nz] of segs.get(ch.cx + '_' + ch.cz) || []) {
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, B = bodyAt(mx, mz), S = BANK[B.kind], ya = baseHeight(ax, az), yb = baseHeight(bx, bz), wa = waterY(ax, az, B) - 1, wb = waterY(bx, bz, B) - 1, L = Math.hypot(bx - ax, bz - az), r = -Math.atan2(bz - az, bx - ax);
    const P = [ax, ya, az], Q = [bx, yb, bz], q = [bx, wb, bz], p = [ax, wa, az]; b.quad(p, q, Q, P, S.wall); b.quad(q, p, P, Q, S.wall);
    if (!full) continue; const y = (ya + yb) / 2, tilt = Math.atan2(yb - ya, L); const link = !isWater(mx + nx * 1.6, mz + nz * 1.6), cp = (t, w, up) => b.box(w, 0.2, 0.5, ax + (bx - ax) * t - nx * 0.1, ya + (yb - ya) * t + (up ? 0.05 : -0.085), az + (bz - az) * t - nz * 0.1, S.cap, r, 0, tilt); // 縁石。橋へ渡る所では、道と同じ高さに下げる
    if (link) cp(0.5, L + 0.12, false); else if (!MOUTH.length || ![0, 0.25, 0.5, 0.75, 1].some(t => mouth(ax + (bx - ax) * t, az + (bz - az) * t))) cp(0.5, L + 0.12, true); else { const n = Math.ceil(L / 0.8); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; cp(t, L / n + 0.02, !mouth(ax + (bx - ax) * t, az + (bz - az) * t)); } }
    if (!link && !S.h) ch.cols.push(addCollider({ x: mx - nx * 0.1, z: mz - nz * 0.1, hw: L / 2 + 0.06, hd: 0.25, rot: Math.atan2(bz - az, bx - ax), y0: y - 1, y1: y + 0.15, mat: 'stone', thin: true }));
    if (link) continue; // 橋につながるところには、手すりを置かない
    if (S.h && L > 3 && MOUTH.length && [0.1, 0.3, 0.5, 0.7, 0.9].some(t => mouth(ax + (bx - ax) * t, az + (bz - az) * t))) { // 橋の口にかかる分だけ、柵をあける
      const n = Math.ceil(L / 0.8); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, X = ax + (bx - ax) * t - nx * 0.12, Z = az + (bz - az) * t - nz * 0.12, Y = ya + (yb - ya) * t, w = L / n; if (mouth(X, Z)) continue; for (const h of S.bars) b.box(w + 0.03, h > 0.7 ? 0.07 : 0.045, h > 0.7 ? 0.08 : 0.045, X, Y + h, Z, S.rail, r, 0, tilt); if (k % 2 === 0) b.box(0.08, S.h, 0.08, X, Y + S.h / 2, Z, S.rail, r); const ux = (bx - ax) / L * w / 2, uz = (bz - az) / L * w / 2; fence(X - ux, Z - uz, X + ux, Z + uz, Y, S.h, 'metal'); } continue; }
    if (S.h && !mouth(mx, mz)) { for (const h of S.bars) b.box(L + 0.03, h > 0.7 ? 0.07 : 0.045, h > 0.7 ? 0.08 : 0.045, mx - nx * 0.12, y + h, mz - nz * 0.12, S.rail, r, 0, tilt); const n = Math.max(1, Math.round(L / 2)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; b.box(0.08, S.h, 0.08, ax + (bx - ax) * t - nx * 0.12, ya + (yb - ya) * t + S.h / 2, az + (bz - az) * t - nz * 0.12, S.rail, r); } fence(ax - nx * 0.12, az - nz * 0.12, bx - nx * 0.12, bz - nz * 0.12, y, S.h, 'metal'); }
  }
  // ── 橋 ──
  const span = (at, len, half, big, tone, step) => {
    let prev = null; for (let s = 0; s < len + step; s += step) {
      const o = at(Math.min(len, s), {}); const cur = { x: o.x, z: o.z, nx: -o.dz, nz: o.dx, s: Math.min(len, s) }; const p = prev; prev = cur; if (!p) continue;
      const mx = (p.x + cur.x) / 2, mz = (p.z + cur.z) / 2; if (mx < x0 || mx >= x1 || mz < z0 || mz >= z1) continue;
      const nx = (p.nx + cur.nx) / 2, nz = (p.nz + cur.nz) / 2, we = [0, half, -half].map(q => waterEdge(mx + nx * q, mz + nz * q)); if (Math.max(...we) < -0.6) continue;
      const ya = baseHeight(p.x, p.z), yb = baseHeight(cur.x, cur.z), T = big ? 1.0 : half > 2 ? 0.7 : 0.4, F = (c, q, y) => [c.x + c.nx * q, y, c.z + c.nz * q];
      b.quad(F(p, half, ya - T), F(cur, half, yb - T), F(cur, -half, yb - T), F(p, -half, ya - T), 0x5f605c); b.quad(F(p, -half, ya - T), F(cur, -half, yb - T), F(cur, half, yb - T), F(p, half, ya - T), 0x5f605c);
      if (big && we[0] > 7 && Math.floor(p.s / 32) !== Math.floor(cur.s / 32)) { const w = waterY(mx, mz) - 2, y = (ya + yb) / 2 - T; b.box(half * 1.7, y - w, 2.0, mx, (y + w) / 2, mz, 0xa8a59b, -Math.atan2(nz, nx)); const ra = -Math.atan2(nz, nx), wy = w + 2; b.box(half * 1.9, 0.8, 2.6, mx, y - 0.4, mz, 0xb2afa5, ra); if (full) { for (const e of [-1, 1]) { b.cyl(1, 1, y - w - 0.8, mx + nx * half * 0.85 * e, (y - 0.8 + w) / 2, mz + nz * half * 0.85 * e, 0xa8a59b, 14); b.cyl(1.06, 1.08, 0.75, mx + nx * half * 0.85 * e, wy + 0.18, mz + nz * half * 0.85 * e, 0x4b5341, 14); b.cyl(1.3, 1.3, 0.8, mx + nx * half * 0.95 * e, y - 0.4, mz + nz * half * 0.95 * e, 0xb2afa5, 14); } b.box(half * 1.7, 0.75, 2.12, mx, wy + 0.18, mz, 0x4b5341, ra); } if (full) ch.cols.push(addCollider({ x: mx, z: mz, hw: half * 0.85, hd: 1, rot: Math.atan2(nz, nx), y0: w - 3, y1: y, mat: 'stone' })); }
      const O = own(mx, mz), tn = O && (O.tone || O.edge) || tone;
      if (full && half > 2 && we[0] > -0.6) { // 床の下: たての桁と横桁
        const Lm = Math.hypot(cur.x - p.x, cur.z - p.z), rr = -Math.atan2(cur.z - p.z, cur.x - p.x), tl = Math.atan2(yb - ya, Lm), y = (ya + yb) / 2 - T, dk = 0x6d7371, ng = Math.max(2, Math.round(half / 2.2));
        for (let g = 0; g < ng; g++) { const q = ((g + 0.5) / ng * 2 - 1) * (half - 0.5), gx = mx + nx * q, gz = mz + nz * q; b.box(Lm + 0.02, 0.42, 0.09, gx, y - 0.21, gz, dk, rr, 0, tl); b.box(Lm + 0.02, 0.045, 0.3, gx, y - 0.43, gz, dk, rr, 0, tl); } b.box(0.14, 0.3, half * 2 - 1.05, mx, y - 0.15, mz, dk, rr);
      }
      for (const sd of [1, -1]) {
        const q = half * sd, ex = mx + nx * (half + 0.7) * sd, ez = mz + nz * (half + 0.7) * sd; if (!isWater(ex, ez)) continue; const A = F(p, q, ya), C = F(cur, q, yb), D = F(cur, q, yb - T), E = F(p, q, ya - T); b.quad(E, D, C, A, tn); b.quad(D, E, A, C, tn);
        if (O && !O.tone) continue; const L = Math.hypot(C[0] - A[0], C[2] - A[2]), r = -Math.atan2(C[2] - A[2], C[0] - A[0]), i = q - 0.16 * sd, U = F(p, i, 0), V = F(cur, i, 0), cx = (U[0] + V[0]) / 2, cz = (U[2] + V[2]) / 2, y = (ya + yb) / 2, tilt = Math.atan2(yb - ya, L); if (L < 0.1) continue;
        if (!full) { b.box(L, 0.12, 0.12, cx, y + 1.05, cz, tn, r, 0, tilt); continue; }
        b.box(L + 0.04, 0.26, 0.34, cx, y + 0.13, cz, 0xb5b2a8, r, 0, tilt); b.box(L + 0.04, 0.1, 0.14, cx, y + 1.1, cz, tn, r, 0, tilt); b.box(L, 0.05, 0.05, cx, y + 0.36, cz, tn, r, 0, tilt);
        const n = Math.max(1, Math.round(L / 0.34)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, main = k % 6 === 0; b.box(main ? 0.11 : 0.032, 0.82, main ? 0.11 : 0.032, U[0] + (V[0] - U[0]) * t, ya + (yb - ya) * t + 0.67, U[2] + (V[2] - U[2]) * t, tn, r); }
        fence(U[0], U[2], V[0], V[2], y, 1.15, 'metal');
        // 岸ぎわの親柱
        const e0 = waterEdge(p.x + p.nx * q, p.z + p.nz * q), e1 = waterEdge(cur.x + cur.nx * q, cur.z + cur.nz * q); if (!O && (e0 < 0.2) !== (e1 < 0.2) && half > 2.6) { const c = e0 < e1 ? p : cur, G = F(c, q - 0.1 * sd, 0), yy = baseHeight(G[0], G[2]); b.box(0.62, 1.5, 0.62, G[0], yy + 0.75, G[2], 0xaaa69a, r); b.box(0.74, 0.12, 0.74, G[0], yy + 1.54, G[2], 0xb8b4a8, r); b.box(0.74, 0.18, 0.74, G[0], yy + 0.09, G[2], 0xb8b4a8, r); b.box(0.66, 0.05, 0.66, G[0], yy + 1.42, G[2], 0xb8b4a8, r); b.cone(0.44, 0.16, G[0], yy + 1.68, G[2], 0xaaa69a, 4, 0, r + Math.PI / 4); const cr = Math.cos(r), sr = Math.sin(r); for (const [u, v] of [[0.315, 0], [-0.315, 0], [0, 0.315], [0, -0.315]]) { b.box(u ? 0.03 : 0.24, 0.62, u ? 0.24 : 0.03, G[0] + u * cr + v * sr, yy + 0.92, G[2] - u * sr + v * cr, 0x4f4a38, r); } }
      }
    }
  };
  for (const r of ROADS) { const p = r.path.p, W = r.half + r.walk; let s0 = -1, s1 = -1; for (let i = 0; i < p.length; i++) if (p[i][0] > x0 - 60 && p[i][0] < x1 + 60 && p[i][1] > z0 - 60 && p[i][1] < z1 + 60) { if (s0 < 0) s0 = r.path.cum[i]; s1 = r.path.cum[i]; } if (s0 < 0) continue; s0 = Math.max(0, Math.floor((s0 - 40) / 4) * 4); s1 = Math.min(r.path.len, s1 + 40); span((s, o) => pathAt(r.path, s0 + s, o), s1 - s0, W, true, PAINT[r.idx % PAINT.length], 4); }
  for (const i of linesIn(streetIdx, x0, z0, x1, z1)) {
    const a = streets.o[i], e = streets.o[i + 1], P = streets.pt; let wet = false; for (let q = a; q < e - 1 && !wet; q++) { const L = Math.hypot(P[q * 2 + 2] - P[q * 2], P[q * 2 + 3] - P[q * 2 + 1]), n = Math.ceil(L / 6); for (let k = 0; k <= n; k++) if (waterEdge(P[q * 2] + (P[q * 2 + 2] - P[q * 2]) * k / n, P[q * 2 + 1] + (P[q * 2 + 3] - P[q * 2 + 1]) * k / n) > -streets.w[i] / 2 - 2) { wet = true; break; } } if (!wet) continue;
    const cum = [0], pp = []; for (let q = a; q < e; q++) { pp.push([P[q * 2], P[q * 2 + 1]]); if (q > a) cum.push(cum[cum.length - 1] + Math.hypot(P[q * 2] - P[q * 2 - 2], P[q * 2 + 1] - P[q * 2 - 1])); } const path = { p: pp, cum, len: cum[cum.length - 1] };
    const k = streets.k[i], m = pp[pp.length >> 1]; span((s, o) => pathAt(path, s, o), path.len, streets.w[i] / 2 + DECK, k <= 2, PAINT[Math.floor(hash2(Math.floor(m[0] / 70), Math.floor(m[1] / 70), 8) * PAINT.length)], path.len < 12 ? Math.max(1.5, path.len / 3) : 4);
  }
}
