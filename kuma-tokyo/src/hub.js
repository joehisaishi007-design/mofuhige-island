// 人の波が渡る大きな交差点。四隅で信号を待ち、歩行者だけの青で、ななめにも渡る。
import { ROADS, pathAt } from './geo.js';

/** 角: [中心x, 中心z, 広がり]。場所は、地図の歩道の広がりから */
export const HUBS = [
  { id: 'scramble', x: -4725, z: 2851, r: 55, n: 0.7, corners: [[-4737, 2841, 4.5], [-4688, 2843, 5], [-4698, 2889, 9], [-4757, 2870, 6]],
    ground: [[-4748, 2847], [-4718, 2845], [-4712, 2836], [-4699, 2836], [-4694, 2850], [-4690, 2876], [-4712, 2886], [-4744, 2880], [-4748, 2866], [-4756, 2858]], mark: [-4722, 2861, 21],
    zebra: [[-4736, 2846, -4702, 2883], [-4697, 2848, -4750, 2868], [-4729, 2846, -4702, 2842], [-4694, 2849, -4695, 2880], [-4707, 2885, -4748, 2873], [-4751, 2865, -4741, 2847]] },
];
const CYC = 74;
/** 信号の順番: 0=道A 1=道B 2=歩行者だけ */
export function hubPhase(h, t) { const p = (t + h.x) % CYC, q = p < 0 ? p + CYC : p; return q < 17 ? [0, 17 - q] : q < 20 ? [-1, 0] : q < 33 ? [1, 33 - q] : q < 36 ? [-1, 0] : q < 68 ? [2, 68 - q] : [-1, 0]; }
/** 車の信号にも、この交差点を足す */
for (const h of HUBS) { const _p = {}; let k = 0; for (const r of ROADS) { let b = 1e9, s = 0; for (let q = 0; q < r.path.len; q += 2) { pathAt(r.path, q, _p); const d = Math.hypot(_p.x - h.x, _p.z - h.z); if (d < b) { b = d; s = q; } } if (b > 24 || r.noCar || k > 1) continue; const c = h.c || (h.c = { x: h.x, z: h.z, hub: h, a: { road: r, s }, b: { road: r, s } }); if (k) c.b = { road: r, s }; (r.cross ||= []).push({ s, c, isA: !k }); r.cross.sort((p, q) => p.s - q.s); k++; } }
export const hubNear = (x, z, R) => { for (const h of HUBS) if (Math.hypot(h.x - x, h.z - z) < h.r + R) return h; return null; };
const spot = c => { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * c[2]; return [c[0] + Math.sin(a) * d, c[1] + Math.cos(a) * d]; };
/** 角に立つ場所。空いていれば返す */
export function hubSpot(h, i, blocked) { for (let k = 0; k < 6; k++) { const p = spot(h.corners[i]); if (!blocked(p[0], p[1])) return p; } return null; }
/** 1 人ぶんの動き。歩いた先の向きを返す */
export function hubStep(n, h, t, step, dt, blocked) {
  const [ph, left] = hubPhase(h, t);
  if (n.hs === 0) { // 待つ: 渡る先のほうを向く
    const c = h.corners[n.hd]; n.tyaw = Math.atan2(c[0] - n.x, c[1] - n.z) + Math.sin(n.ph * 7) * 0.25;
    if (ph === 2) { n.hw -= dt; if (n.hw <= 0) { const q = hubSpot(h, n.hd, blocked); if (q && Math.hypot(q[0] - n.x, q[1] - n.z) / n.sp < left + 5) { n.ht = q; n.hs = 1; } else n.hw = 9; } } else n.hw = Math.random() * 3.5; return 0;
  }
  const dx = n.ht[0] - n.x, dz = n.ht[1] - n.z, d = Math.hypot(dx, dz); if (d < 0.4) { n.hc = n.hd; n.hd = (n.hc + 1 + (Math.random() * (h.corners.length - 1) | 0)) % h.corners.length; n.hs = 0; n.hw = Math.random() * 3.5; return 0; }
  const m = Math.min(d, step * (ph === 2 ? 1 : 1.35)); n.x += dx / d * m; n.z += dz / d * m; n.tyaw = Math.atan2(dx, dz); return 1;
}
