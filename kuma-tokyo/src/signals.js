// 信号機。実際の信号の場所（地図のデータ）を、近くの横断歩道と交差点に結びつけ、灯の色を車と人の動きにそろえる。
import * as THREE from 'three';
import { CROSSINGS, isGreen, roadNear, groundY, waterEdge, hash2 } from './field.js';
import { streets, streetNear } from './real.js';
import { pathAt } from './geo.js';
import { HUBS } from './hub.js';
import { patched } from './surface.js';

const cellOf = (x, z, C) => Math.floor(x / C) * 100003 + Math.floor(z / C);
/** 信号のある横断歩道に sg = {c: 交差点, ax: またぐ道の番（0 か 1）, line} をつける。大きな交差点でない所には、小さな交差点（solo）を足す */
export function linkSignals(world) {
  const sig = new Map(), C = 32; for (const l of world.pts.sig.values()) for (const q of l) { const k = cellOf(q[0], q[1], C); let a = sig.get(k); if (!a) sig.set(k, a = []); a.push(q); }
  const lit = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of sig.get(cellOf(x + i * C, z + j * C, C)) || []) if (Math.hypot(q[0] - x, q[1] - z) < 26) return true; return false; };
  const solo = new Map(), touched = new Set(), G = 48, near = (x, z) => { let b = null, bd = 34; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of solo.get(cellOf(x + i * G, z + j * G, G)) || []) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; b = c; } } return b; };
  const r = {}, big = [], small = [];
  for (const l of world.pts.cross.values()) for (const q of l) { if (!lit(q[0], q[1])) continue; const L = world.zebraLine(q); if (!L) continue; roadNear(q[0], q[1], r); const o = r.o && r.d < r.o.half + 1 ? r.o : null; if (!o && L[4] < 3.2) continue; (o ? big : small).push({ q, L, o, s: r.s }); }
  const drawn = new Map(), first = L => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const d of drawn.get(cellOf(L[0] + i * C, L[1] + j * C, C)) || []) if (Math.hypot(d[0] - L[0], d[1] - L[1]) < 9 && Math.abs(d[2] * L[2] + d[3] * L[3]) > 0.8) return false; const k = cellOf(L[0], L[1], C); let a = drawn.get(k); if (!a) drawn.set(k, a = []); a.push(L); return true; };
  const put = (e, c, ax) => { e.q.sg = { draw: first(e.L), c, ax, line: e.L, half: e.o ? e.o.half : e.L[4] - 0.6, big: !!e.o }; };
  for (const e of [...big, ...small]) { const { L, o } = e, dx = -L[3], dz = L[2]; // 道の向き
    const h = HUBS.find(h => Math.hypot(h.x - L[0], h.z - L[1]) < 45); if (h) continue; // スクランブル交差点は下で立てる
    let c = null, bd = o ? 46 : 38; for (const k of CROSSINGS) { const d = Math.hypot(k.x - L[0], k.z - L[1]); if (d < bd && (!o || k.a.road === o || k.b.road === o)) { bd = d; c = k; } }
    if (c) { let ax; if (o) ax = c.a.road === o ? 0 : 1; else { const A = pathAt(c.a.road.path, c.a.s, {}), B = pathAt(c.b.road.path, c.b.s, {}); ax = Math.abs(A.dx * dx + A.dz * dz) >= Math.abs(B.dx * dx + B.dz * dz) ? 0 : 1; } put(e, c, ax); continue; }
    c = near(L[0], L[1]); if (c && o && c.road && c.road !== o) c = null;
    if (!c) { c = { x: L[0], z: L[1], solo: true, phase: hash2(L[0], L[1], 3) * 40, ux: dx, uz: dz, road: o }; const k = cellOf(c.x, c.z, G); let a = solo.get(k); if (!a) solo.set(k, a = []); a.push(c);
      if (o && !o.noCar) { const g = { half: 1, noCar: true }; c.g = g; c.s0 = c.s1 = e.s; c.a = { road: o, s: e.s }; c.b = { road: g, s: 0 }; c.cr = { s: e.s, c, isA: true }; (o.cross ||= []).push(c.cr); touched.add(o); } }
    else if (o && c.cr) { c.s0 = Math.min(c.s0, e.s); c.s1 = Math.max(c.s1, e.s); c.cr.s = c.a.s = (c.s0 + c.s1) / 2; c.g.half = (c.s1 - c.s0) / 2 + 1; }
    put(e, c, Math.abs(c.ux * dx + c.uz * dz) > 0.7 ? 0 : 1); }
  for (const h of HUBS) { const c = h.c; if (!c) continue; const A = pathAt(c.a.road.path, c.a.s, {}), B = pathAt(c.b.road.path, c.b.s, {}), out = [];
    for (const [ax, az, bx, bz] of h.zebra) { const l = Math.hypot(bx - ax, bz - az); if (l > 45) continue; const ux = (bx - ax) / l, uz = (bz - az) / l; out.push({ q: {}, c, ax: Math.abs(-uz * A.dx + ux * A.dz) >= Math.abs(-uz * B.dx + ux * B.dz) ? 0 : 1, line: [(ax + bx) / 2, (az + bz) / 2, ux, uz, l / 2], half: l / 2 + 0.6, big: true, draw: true }); }
    for (const s of out) { const k = Math.floor(s.line[0] / 128) * 4096 + Math.floor(s.line[1] / 128); (world.hubSig ||= new Map()).set(k, [...(world.hubSig.get(k) || []), s]); } }
  for (const o of touched) o.cross.sort((a, b) => a.s - b.s);
}
/** 歩く人の青: またぐ道の車が赤で、渡りきる時間があるか */
export function walkGreen(sg, t, need = 5) { return isGreen(sg.c, sg.ax === 1, t) && isGreen(sg.c, sg.ax === 1, t + need); }

const POLE = 0xb9bcb8, CASE = 0x2b2e30, ARM = 0xaeb2af;
/** 横断歩道 1 つぶんの信号機。pb=柱と箱、lb=灯の面、col=当たり判定 */
export function buildSignal(sg, pb, lb, col) {
  const [x, z, ax_, az_] = sg.line, half = sg.half, dx = -az_, dz = ax_, r = {}, mode = sg.c.hub ? 2 : sg.c.solo ? 1 : 0, ph = new THREE.Color();
  const lamp = (P, kind, axis) => { ph.setRGB((kind + 0.5) / 8, mode === 2 ? ((sg.c.hub.x % 74) + 74) % 74 / 74 : sg.c.phase / 44, (mode * 2 + axis + 0.5) / 8); lb.quad(P[0], P[1], P[2], P[3], ph, [0, 0, 1, 1]); };
  for (const s of [1, -1]) { // s=+1: 道の向き d へ走る車の信号。左がわの、横断歩道の先に立てる
    const fx = dx * s, fz = dz * s, lx = fz, lz = -fx; let ok = false, px, pz; // l=進む向きの左
    for (const [o, u] of [[half + 0.75, 2.5], [half + 1.5, 2.5], [half + 0.75, 3.6], [half + 2.4, 3], [half + 0.75, 1.7]]) { px = x + lx * o + fx * u; pz = z + lz * o + fz * u; roadNear(px, pz, r); if (r.o && r.d < r.o.half + 0.3 || waterEdge(px, pz) > -1) continue; const e = streetNear(px, pz, {}, 4); if (e.i >= 0 && e.e < (streets.w[e.i] > 9 && !sg.big ? -Math.min(3.2, streets.w[e.i] * 0.17) + 0.3 : 0.15) || col.blocked(px, pz)) continue; ok = true; break; }
    if (!ok) continue; const own = sg.c.poles || (sg.c.poles = []); if (own.some(q => (q[2] !== sg || q[3] !== s) && Math.hypot(q[0] - px, q[1] - pz) < 3)) continue; if (!own.some(q => q[2] === sg && q[3] === s)) own.push([px, pz, sg, s]);
    const y = groundY(px, pz), ry = Math.atan2(-fx, -fz), rx = -lx, rz = -lz, H = 5.9, arm = Math.min(sg.big ? 4.6 : 2.2, half * 0.72), hy = y + 5.25;
    col(px, pz, 0.13, y, H, 'metal'); pb.cyl(0.075, 0.105, H, px, y + H / 2, pz, POLE, 10); pb.cyl(0.16, 0.18, 0.1, px, y + 0.05, pz, 0x8f8d86, 10); pb.box(0.24, 0.42, 0.18, px - fx * 0.13, y + 1.35, pz - fz * 0.13, 0xc3c5bf, ry);
    const at = (a, h, f) => [px + rx * a - fx * f, h, pz + rz * a - fz * f];
    for (const h of [hy + 0.34, hy - 0.3]) { const q = at(arm / 2, h, 0); pb.box(arm, 0.07, 0.07, q[0], q[1], q[2], ARM, ry); } for (let k = 1; k < 3; k++) { const q = at(arm * k / 3, hy + 0.02, 0); pb.box(0.04, 0.6, 0.04, q[0], q[1], q[2], ARM, ry); }
    const c0 = arm - 0.1, q = at(c0, hy, 0.12); pb.box(1.2, 0.42, 0.14, q[0], q[1], q[2], CASE, ry); pb.box(1.24, 0.03, 0.3, ...(p => [p[0], p[1], p[2]])(at(c0, hy + 0.225, 0.2)), CASE, ry);
    for (let k = 0; k < 3; k++) { const u = c0 + (k - 1) * 0.385, e = 0.165, f = 0.2; // 左から青・黄・赤
      lamp([at(u - e, hy - e, f), at(u + e, hy - e, f), at(u + e, hy + e, f), at(u - e, hy + e, f)], 2 - k, sg.ax);
      for (const w of [-1, 1]) { const v = at(u + w * 0.175, hy + 0.08, 0.27); pb.box(0.012, 0.2, 0.16, v[0], v[1], v[2], CASE, ry); } }
    // 歩く人の信号: 道の向こうの人から見える向き
    const ny = y + 2.75, py = Math.atan2(-lx, -lz), T = (a, h, f) => [px - lx * (0.16 + f) + fx * a, h, pz - lz * (0.16 + f) + fz * a]; { const v = T(0, ny, 0.09); pb.box(0.34, 0.72, 0.16, v[0], v[1], v[2], CASE, py); const w = T(0, ny, 0); pb.box(0.06, 0.3, 0.2, w[0], w[1], w[2], POLE, py); }
    for (let k = 0; k < 2; k++) { const h = ny + 0.17 - k * 0.34, e = 0.14, w = -1; lamp([T(e * w, h - e, 0.175), T(-e * w, h - e, 0.175), T(-e * w, h + e, 0.175), T(e * w, h + e, 0.175)], 3 + k, sg.ax); const v = T(0, h + 0.155, 0.23); pb.box(0.32, 0.015, 0.12, v[0], v[1], v[2], CASE, py); }
  }
}
/** 灯の面: 色と時刻から、いま光っているかを決める。近くでは LED の粒と、人の形が見える */
export function signalMaterial() {
  return patched({ vertexColors: true, roughness: 0.35, metalness: 0 }, {}, {
    head: 'varying vec2 vSg; vec3 sgE;\nfloat sgB(vec2 p, vec2 c, vec2 h) { vec2 d = abs(p - c) - h; return step(max(d.x, d.y), 0.0); }\n', vhead: 'varying vec2 vSg;\n', vertex: 'vSg = uv;',
    color: `{ float k_ = floor(vColor.r * 8.0), m_ = floor(vColor.b * 8.0), hb_ = step(3.5, m_), cy_ = mix(44.0, 74.0, hb_), ax_ = mod(m_, 2.0), so_ = step(1.5, m_); float t_ = mod(uT + vColor.g * cy_, cy_);
      vec2 A_ = vec2(0.0, mix(19.0, 26.0, so_)), B_ = vec2(mix(22.0, 30.0, so_), 41.0), W_ = ax_ < 0.5 ? A_ : B_, X_ = ax_ < 0.5 ? B_ : A_; if (hb_ > 0.5) { W_ = ax_ < 0.5 ? vec2(0.0, 17.0) : vec2(20.0, 33.0); X_ = vec2(36.0, 68.0); } float gr_ = step(W_.x, t_) * step(t_, W_.y), ye_ = step(W_.y, t_) * step(t_, W_.y + 2.6), wk_ = step(X_.x, t_) * step(t_, X_.y - 1.0); if (t_ > X_.y - 5.0) wk_ *= step(0.5, fract(t_ * 1.6));
      float on_ = k_ < 0.5 ? (1.0 - gr_) * (1.0 - ye_) : k_ < 1.5 ? ye_ : k_ < 2.5 ? gr_ : k_ < 3.5 ? 1.0 - step(X_.x, t_) * step(t_, X_.y - 1.0) : wk_; vec3 c_ = k_ < 0.5 || (k_ > 2.5 && k_ < 3.5) ? vec3(0.62, 0.0, 0.0) : k_ < 1.5 ? vec3(1.0, 0.55, 0.03) : vec3(0.02, 0.85, 0.55);
      vec2 q_ = vSg * 2.0 - 1.0; float r_ = length(q_), s_; if (k_ < 2.5) { if (r_ > 1.0) discard; s_ = 1.0; } else { s_ = step(length(q_ - vec2(0.0, 0.58)), 0.17); if (k_ < 3.5) s_ = max(s_, max(sgB(q_, vec2(0.0, 0.08), vec2(0.2, 0.27)), max(sgB(q_, vec2(-0.1, -0.5), vec2(0.075, 0.32)), sgB(q_, vec2(0.1, -0.5), vec2(0.075, 0.32))))); else { float w_ = q_.y + 0.18; s_ = max(s_, max(sgB(q_, vec2(0.0, 0.1), vec2(0.13, 0.26)), max(step(abs(q_.x - w_ * 0.55), 0.085) * step(-0.62, w_) * step(w_, 0.05), step(abs(q_.x + w_ * 0.62), 0.085) * step(-0.62, w_) * step(w_, 0.05)))); s_ = max(s_, step(abs(q_.x - (q_.y - 0.14) * 1.1), 0.07) * step(abs(q_.x), 0.32) * step(abs(q_.y - 0.1), 0.26)); } }
      vec2 d_ = q_ * (k_ < 2.5 ? 8.0 : 11.0), f_ = fract(d_) - 0.5; float fw_ = max(fwidth(d_.x), fwidth(d_.y)), dt_ = mix(smoothstep(0.46, 0.2, length(f_)) * 1.5, 0.8, smoothstep(0.35, 0.9, fw_));
      diffuseColor.rgb = mix(vec3(0.03), c_ * 0.10 + 0.02, s_ * dt_); sgE = c_ * on_ * s_ * dt_ * mix(3.0, 2.0, uNight) + (k_ < 2.5 ? c_ * on_ * 0.35 : vec3(0.0)); }`,
    emissive: 'totalEmissiveRadiance += sgE;',
  }, 'signal');
}
