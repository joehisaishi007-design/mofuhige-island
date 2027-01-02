// 操車場: 地上に線路が何本もならぶ所に、止まっている電車を置く
import { groundY, landAt, addCollider, removeCollider } from './field.js';
import { rails, linesIn } from './real.js';
import { cityBuildings } from './city.js';
import { TrainSet, rollOf } from './train.js';
import { clear, onTrack } from './track.js';

const CELL = 256, REACH = 620, CARS = 72, SETS = 12, hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
export class Yard {
  constructor(world, scene, line) { this.world = world; this.line = line; this.S = rollOf(line.id); this.set = null; this.scene = scene; this.cells = new Map(); this.bld = new Map(); this.on = new Set(); this.x = this.z = 1e9; this.t = 0; }
  /** この点が建物の中か */
  walled(x, z) { const cx = Math.floor(x / 128), cz = Math.floor(z / 128), k = cx * 4096 + cz; let L = this.bld.get(k); if (!L) { if (this.bld.size > 40) this.bld.clear(); this.bld.set(k, L = (this.world.chunks.get(k) || {}).bld || cityBuildings(cx, cz)); } return L.some(B => x > B.bb[0] - 0.3 && x < B.bb[2] + 0.3 && z > B.bb[1] - 0.3 && z < B.bb[3] + 0.3 && within(B.poly, x, z)); }
  /** マスの中に真ん中がある編成。場所は線路の番号だけで決まるので、いつ来ても同じ */
  cell(cx, cz) {
    const out = [], L = this.S.L + 0.6, x0 = cx * CELL, z0 = cz * CELL, idx = this.world.railIdx;
    for (const i of linesIn(idx, x0, z0, x0 + CELL, z0 + CELL)) {
      if (rails.k[i]) continue; const a = rails.o[i], b = rails.o[i + 1], cum = [0]; for (let q = a; q < b - 1; q++) cum.push(cum[q - a] + Math.hypot(rails.pt[q * 2 + 2] - rails.pt[q * 2], rails.pt[q * 2 + 3] - rails.pt[q * 2 + 1]));
      const len = cum[cum.length - 1], n = 4 + (hash(i, 1) * 3 | 0), T = n * L, at = s => { let q = 1; while (q < cum.length - 1 && cum[q] < s) q++; const u = (s - cum[q - 1]) / (cum[q] - cum[q - 1] || 1), p = (a + q - 1) * 2; return [rails.pt[p] + (rails.pt[p + 2] - rails.pt[p]) * u, rails.pt[p + 1] + (rails.pt[p + 3] - rails.pt[p + 1]) * u]; };
      for (let s = 6 + hash(i, 2) * 14, k = 0; s + T < len - 6; s += T + 24 + hash(i, k + 9) * 60, k++) {
        const m = at(s + T / 2); if (m[0] < x0 || m[0] >= x0 + CELL || m[1] < z0 || m[1] >= z0 + CELL || hash(i, k + 50) > 0.6 || landAt(m[0], m[1]) !== 254) continue;
        let near = 0; for (const j of linesIn(idx, m[0] - 16, m[1] - 16, m[0] + 16, m[1] + 16)) if (j !== i && !rails.k[j]) near++; if (near < 3) continue;
        const cars = []; for (let c = 0; c < n; c++) {
          const p = at(s + c * L + 0.3), q = at(s + (c + 1) * L - 0.3), dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1, mid = at(s + (c + 0.5) * L), g0 = groundY(p[0], p[1]), g1 = groundY(q[0], q[1]); let ok = Math.abs(g0 - g1) < 0.3;
          for (const w of [p, mid, q]) if (ok && (!clear(w[0], w[1]) || onTrack(idx, w[0], w[1], 3.1, i) || [-1.5, 1.5].some(o => this.walled(w[0] - dz / l * o, w[1] + dx / l * o)))) ok = false;
          if (!ok) { cars.length = 0; break; } cars.push({ x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, y: Math.max((g0 + g1) / 2, groundY(mid[0], mid[1])) + 1.12, yaw: Math.atan2(-dx, -dz), dx: dx / l, dz: dz / l });
        }
        if (cars.length) out.push({ x: m[0], z: m[1], cars });
      }
    }
    return out;
  }
  update(dt, px, pz) {
    this.t -= dt; if (this.t > 0) return; this.t = 0.25; const c0 = Math.floor(px / CELL), c1 = Math.floor(pz / CELL); let miss = null, md = 1e9;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const k = (c0 + i) + ',' + (c1 + j); if (!this.cells.has(k)) { const d = i * i + j * j; if (d < md) { md = d; miss = [c0 + i, c1 + j, k]; } } }
    if (miss) { if (this.cells.size > 90) this.cells.clear(); this.cells.set(miss[2], this.cell(miss[0], miss[1])); this.x = 1e9; if (md > 0) return; }
    if (Math.hypot(px - this.x, pz - this.z) < 8) return; this.x = px; this.z = pz; const want = [];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const t of this.cells.get((c0 + i) + ',' + (c1 + j)) || []) { t.d = Math.hypot(t.x - px, t.z - pz); if (t.d < REACH) want.push(t); }
    want.sort((a, b) => a.d - b.d); let n = 0; const keep = new Set(); for (const t of want) { if (keep.size >= SETS || n + t.cars.length > CARS) break; n += t.cars.length; keep.add(t); }
    for (const t of this.on) if (!keep.has(t)) { for (const c of t.cols) removeCollider(c); t.cols = null; this.on.delete(t); }
    for (const t of keep) if (!t.cols) { t.cols = t.cars.map(c => addCollider({ x: c.x, z: c.z, hw: this.S.L / 2 + 0.3, hd: this.S.W / 2, rot: Math.atan2(c.dz, c.dx), y0: c.y - 2, y1: c.y + this.S.H + 0.5, mat: 'metal' })); this.on.add(t); }
    if (!keep.size && !this.set) return; const S = this.set || (this.set = new TrainSet(this.scene, this.line, CARS, SETS)); S.screen('回送', '', '回送'); S.eye = { x: px, z: pz }; S.far = 50; S.begin();
    for (const t of keep) { const C = t.cars, e = C.length - 1; C.forEach((c, k) => S.put(c.x, c.y, c.z, c.yaw, 0, 0, (k ? 0 : 2) | (k === e ? 1 : 0), k)); S.ends(C[0], C[e], C[0].yaw, C[e].yaw); S.fl.setMatrixAt(S.ne - 1, S.fl.matrixWorld.clone().makeScale(0, 0, 0)); S.fr.setMatrixAt(S.ne - 1, S.fr.matrixWorld.clone().makeScale(0, 0, 0)); }
    S.done();
  }
}
const within = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
