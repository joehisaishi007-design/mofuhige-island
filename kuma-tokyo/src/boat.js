// 船: 川と海では屋形船、堀と池では手こぎの小舟。水には歩いて入れないので、船で進む。
import * as THREE from 'three';
import { GeoBuilder } from './gfx.js';
import { plainMaterial } from './surface.js';
import { WORLD } from './geo.js';
import { waterEdge, waterY, bodyAt, baseHeight, isWater, isDeck, moveCircle } from './field.js';
import { freeSpot } from './player.js';
import { Sound } from './audio.js';

const TYPES = {
  yakata: { kind: 'boat', jp: '屋形船', L: 13, W: 3.5, H: 2.1, max: 11, acc: 2.6, turn: 0.42, seat: [0.42, 1.5, -5.15], seat2: [-0.45, 1.3, -5.3], hull: [-5, -2.4, 0.6, 3.4, 5.4], r: 1.6, gap: 2.5, cam: 9.5, eye: 1.9 },
  row: { kind: 'boat', jp: '小舟', L: 3.8, W: 1.3, H: 0.6, max: 3.6, acc: 1.8, turn: 0.95, seat: [0, 0.34, 0.1], seat2: [0, 0.34, -0.95], hull: [-1.2, 0, 1.2], r: 0.55, gap: 0.9, cam: 3.4, eye: 0.75 },
};
/** 船体。secs = [z, 上の半幅, 下の半幅, 上の高さ, 底の高さ] */
function hull(b, secs, col, band, inner) {
  for (let i = 0; i < secs.length - 1; i++) {
    const [z0, a0, c0, t0, k0] = secs[i], [z1, a1, c1, t1, k1] = secs[i + 1];
    for (const s of [1, -1]) {
      const f = (p, q, r, t, c) => s > 0 ? b.quad(p, q, r, t, c) : b.quad(q, p, t, r, c), m0 = t0 - 0.2, m1 = t1 - 0.2, w0 = a0 + (c0 - a0) * 0.2, w1 = a1 + (c1 - a1) * 0.2;
      f([s * c1, k1, z1], [s * c0, k0, z0], [s * w0, m0, z0], [s * w1, m1, z1], col); f([s * w1, m1, z1], [s * w0, m0, z0], [s * a0, t0, z0], [s * a1, t1, z1], band); f([s * (a0 - 0.08), t0, z0], [s * (a1 - 0.08), t1, z1], [s * (a1 - 0.08), k1 + 0.15, z1], [s * (a0 - 0.08), k0 + 0.15, z0], inner);
      f([s * a1, t1, z1], [s * a0, t0, z0], [s * (a0 - 0.08), t0, z0], [s * (a1 - 0.08), t1, z1], band);
    }
    b.quad([c0, k0, z0], [c1, k1, z1], [-c1, k1, z1], [-c0, k0, z0], col);
  }
  const e = secs[0]; b.quad([e[2], e[4], e[0]], [-e[2], e[4], e[0]], [-e[1], e[3], e[0]], [e[1], e[3], e[0]], col);
}
function yakata() {
  const b = new GeoBuilder(), g = new GeoBuilder(), W = 0x6b4a30, D = 0x4a3324, R = 0x8f2a20, K = 0x33383c, T = 0xa9a662;
  hull(b, [[-6.5, 1.35, 1.0, 0.85, -0.35], [-4, 1.72, 1.35, 0.72, -0.5], [1, 1.75, 1.4, 0.7, -0.5], [4, 1.45, 0.9, 0.82, -0.45], [5.8, 0.7, 0.28, 1.08, -0.2], [6.6, 0.12, 0.06, 1.42, 0.35]], D, R, W);
  b.box(3.2, 0.06, 9.6, 0, 0.42, -0.6, T); b.box(2.3, 0.06, 1.7, 0, 0.62, 4.6, W); b.box(3.0, 0.08, 2.0, 0, 0.8, -5.4, W); b.box(0.12, 0.5, 0.12, 0, 1.45, 6.45, D);
  const z0 = -4.2, z1 = 3.7, n = 8, yS = 0.72, yT = 1.62; // 客室
  for (let i = 0; i <= n; i++) for (const s of [1, -1]) b.box(0.09, yT - yS + 0.1, 0.09, s * 1.55, (yS + yT) / 2, z0 + (z1 - z0) * i / n, D);
  for (const s of [1, -1]) {
    b.box(0.07, 0.1, z1 - z0, s * 1.55, yS + 0.04, (z0 + z1) / 2, D); b.box(0.09, 0.09, z1 - z0, s * 1.55, yT, (z0 + z1) / 2, D);
    for (let i = 0; i < n; i++) { const zc = z0 + (z1 - z0) * (i + 0.5) / n, w = (z1 - z0) / n - 0.1; if (i % 2) { g.box(0.03, 0.74, w, s * 1.54, 1.17, zc, 0xfff0cc); for (const q of [-0.25, 0, 0.25]) b.box(0.05, 0.74, 0.018, s * 1.555, 1.17, zc + q * w, D); for (const q of [-0.18, 0.06]) b.box(0.05, 0.018, w, s * 1.555, 1.17 + q, zc, D); } else b.box(0.03, 0.05, w, s * 1.55, 0.98, zc, D); }
  }
  for (const z of [z0, z1]) { b.box(3.1, 0.12, 0.1, 0, yT, z, D); for (const s of [1, -1]) { b.box(0.85, 0.86, 0.06, s * 1.12, 1.17, z, 0xd8c9a4); b.box(0.07, 0.9, 0.09, s * 0.7, 1.17, z, D); } }
  for (let i = 0; i < 4; i++) { const z = z0 + 1.2 + i * 1.85; b.box(1.0, 0.05, 1.3, 0, 0.72, z, 0x7a4a2c); for (const s of [1, -1]) { b.box(0.06, 0.26, 1.1, s * 0.4, 0.58, z, D); b.box(0.4, 0.06, 0.4, s * 0.95, 0.48, z, 0xa03a3a); b.cyl(0.07, 0.05, 0.05, s * 0.25, 0.77, z + 0.25, 0xe8e2d4, 8); } } // 座卓と座ぶとん
  // 屋根: 低いむくり屋根と軒
  const P = [[-1.92, 1.62], [-1.3, 1.82], [-0.55, 1.95], [0, 1.99], [0.55, 1.95], [1.3, 1.82], [1.92, 1.62]], A = z0 - 0.45, B = z1 + 0.5;
  for (let i = 0; i < P.length - 1; i++) { const p = P[i], q = P[i + 1]; b.quad([p[0], p[1], B], [q[0], q[1], B], [q[0], q[1], A], [p[0], p[1], A], K); b.quad([q[0], q[1] - 0.07, B], [p[0], p[1] - 0.07, B], [p[0], p[1] - 0.07, A], [q[0], q[1] - 0.07, A], W); for (const z of [A, B]) { const u = [[p[0], p[1] - 0.09, z], [q[0], q[1] - 0.09, z], [q[0], q[1] + 0.02, z], [p[0], p[1] + 0.02, z]]; b.quad(...u, R); b.quad(u[1], u[0], u[3], u[2], R); } }
  b.box(0.16, 0.08, B - A + 0.1, 0, 2.02, (A + B) / 2, 0x24282b); for (const s of [1, -1]) b.box(0.05, 0.1, B - A, s * 1.93, 1.6, (A + B) / 2, R);
  // 提灯
  const lan = (x, y, z, r, c) => { g.sphere(r, x, y, z, c, 8, 1, 1.18, 1); b.cyl(r * 0.5, r * 0.5, 0.03, x, y + r * 1.15, z, 0x1c1a18, 8); b.cyl(r * 0.5, r * 0.5, 0.03, x, y - r * 1.15, z, 0x1c1a18, 8); };
  for (const s of [1, -1]) for (let i = 0; i < 15; i++) lan(s * 1.86, 1.42, A + 0.3 + i * (B - A - 0.6) / 14, 0.095, i % 2 ? 0xff5a3c : 0xff3a24); for (let i = -2; i <= 2; i++) lan(i * 0.66, 1.42 + 0.1 * (1 - Math.abs(i) / 3), B - 0.05, 0.13, 0xff4a2c);
  // 艫（とも）の操舵台と、へさきの手すり
  b.box(0.9, 0.62, 0.6, 0.42, 1.15, -5.15, 0x5a4030); b.box(0.8, 0.42, 0.55, -0.45, 1.05, -5.3, 0x5a4030); b.box(0.5, 0.05, 0.5, 0.42, 1.48, -5.15, 0xa03a3a); b.box(0.5, 0.05, 0.5, -0.45, 1.28, -5.3, 0x2f4a7a); b.box(0.5, 0.2, 0.2, 0.42, 1.55, -4.62, D);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, c = (i + 1) / 12 * 6.283; b.box(0.03, 0.12, 0.03, 0.42 + Math.cos((a + c) / 2) * 0.2, 1.72 + Math.sin((a + c) / 2) * 0.2, -4.76, 0x2a2018, 0, 0, (a + c) / 2); } b.box(0.36, 0.025, 0.025, 0.42, 1.72, -4.76, 0x2a2018); b.box(0.025, 0.36, 0.025, 0.42, 1.72, -4.76, 0x2a2018);
  for (const s of [1, -1]) { b.box(0.05, 0.05, 2.0, s * 1.4, 1.35, -5.5, D); for (const z of [-6.4, -5.5, -4.6]) b.box(0.05, 0.55, 0.05, s * 1.4, 1.08, z, D); }
  return [b.build(), g.build()];
}
function row() {
  const b = new GeoBuilder(), W = 0xb08a55, D = 0x7a5a36; hull(b, [[-1.9, 0.46, 0.34, 0.42, -0.1], [-0.8, 0.63, 0.46, 0.36, -0.16], [0.6, 0.62, 0.42, 0.37, -0.16], [1.4, 0.36, 0.16, 0.45, -0.08], [1.95, 0.05, 0.03, 0.56, 0.12]], 0xe6e2d6, 0x3d6f9a, W);
  b.box(0.9, 0.03, 2.6, 0, 0.03, -0.3, D); for (const z of [0.1, -0.95]) b.box(1.16, 0.05, 0.3, 0, 0.3, z, W); return [b.build(), null];
}
function oar() { const b = new GeoBuilder(); b.box(1.5, 0.04, 0.04, 0.55, 0, 0, 0xc09a62); b.box(0.42, 0.02, 0.14, 1.35, 0, 0, 0xd8b880); return b.build(); }

export class Boats {
  constructor(scene, world) { this.scene = scene; this.world = world; this.on = null; this.made = {}; this.list = []; this.t = 0; this.land = null; this.glow = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffc27a, emissiveIntensity: 0.2, roughness: 0.6 }); }
  get(type) {
    let v = this.made[type]; if (v) return v; const T = TYPES[type], g = new THREE.Group(), [a, l] = type === 'row' ? row() : yakata(), mat = this.mat || (this.mat = plainMaterial(this.world.D, { roughness: 0.6 })); mat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(a, mat); m.castShadow = m.receiveShadow = true; g.add(m); if (l) g.add(new THREE.Mesh(l, this.glow));
    v = this.made[type] = { type, T, g, x: 0, y: 0, z: 0, yaw: 0, v: 0, yr: 0, roll: 0, pitch: 0, out: false, stroke: 0, oars: [] }; if (type === 'row') { const o = oar(); for (const s of [1, -1]) { const p = new THREE.Mesh(o, mat); p.position.set(s * 0.6, 0.42, 0.45); if (s < 0) p.rotation.y = Math.PI; g.add(p); v.oars.push(p); } }
    const wg = new THREE.PlaneGeometry(1, 1, 6, 12); wg.rotateX(-Math.PI / 2); v.wake = new THREE.Mesh(wg, this.wm || (this.wm = this.wakeMat())); v.wake.frustumCulled = false; v.wake.renderOrder = 3; this.scene.add(v.wake); g.visible = v.wake.visible = false; this.scene.add(g); this.list.push(v); return v;
  }
  wakeMat() { return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 0 }, d: { value: 1 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform float t, k, d; varying vec2 v; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main(){ float s = 1.0 - v.y, x = abs(v.x - 0.5) * 2.0, a = smoothstep(0.16, 0.0, abs(x - (0.12 + s * 0.8))) * 0.8 + smoothstep(0.3 + s * 0.2, 0.0, x) * 0.7 * (1.0 - s); float q = n(vec2(v.x * 26.0, v.y * 40.0 + t * 3.0)) * 0.6 + n(vec2(v.x * 60.0, v.y * 90.0 + t * 4.0)) * 0.4; a *= smoothstep(0.35, 0.75, q) * (1.0 - s) * smoothstep(0.0, 0.06, s); gl_FragColor = vec4(vec3(0.9, 0.95, 0.96) * d, a * k * 0.75); }` }); }
  /** 船体が (x,z,yaw) に入るか */
  fits(T, x, z, yaw) { const s = Math.sin(yaw), c = Math.cos(yaw), q = {}, r = {}, y = waterY(x, z); for (const o of T.hull) { const px = x + s * o, pz = z + c * o; if (waterEdge(px, pz) < T.gap || isDeck(px, pz) || Math.abs(waterY(px, pz) - y) > 0.6) return false; q.x = px; q.z = pz; q.y = y + 0.4; moveCircle(q, T.r, 1.3, r); if (r.hit) return false; } return true; }
  /** 近くの水面をさがして、船をつける */
  call(x, z, R = 70) {
    for (let r = 0; r <= R; r += r < 24 ? 1.5 : 3) for (let k = 0, n = r ? 8 + Math.ceil(r) : 1; k < n; k++) {
      const a = k / n * 6.2832, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (waterEdge(px, pz) < 0.9 || isDeck(px, pz)) continue; const B = bodyAt(px, pz); if (B.kind === 'pool') continue;
      const big = B.kind === 'river'; for (const type of big ? ['yakata'] : ['row']) { const T = TYPES[type], gx = waterEdge(px + 3, pz) - waterEdge(px - 3, pz), gz = waterEdge(px, pz + 3) - waterEdge(px, pz - 3), al = Math.atan2(gx, gz) + Math.PI / 2; for (const d of [0, 0.4, -0.4, 0.8, -0.8, 1.57]) if (this.fits(T, px, pz, al + d)) { const v = this.get(type); Object.assign(v, { x: px, z: pz, y: waterY(px, pz), yaw: al + d, v: 0, yr: 0, out: true, body: B }); this.pose(v, 0); return v; } }
    }
    return null;
  }
  /** 乗れる船（岸から手がとどくところ） */
  near(x, z) { let b = null, bd = 7; for (const v of this.list) { if (!v.out || v === this.on) continue; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), dx = x - v.x, dz = z - v.z, l = Math.max(-v.T.L / 2, Math.min(v.T.L / 2, dx * s + dz * c)), d = Math.hypot(dx - s * l, dz - c * l) - v.T.W / 2; if (d < bd) { bd = d; b = v; } } return b; }
  /** 水ぎわか（船をよべるところ） */
  shore(x, z) { const w = waterEdge(x, z); if (w < -4.5 || w > 1.5) return null; const e = 5, gx = waterEdge(x + e, z) - waterEdge(x - e, z), gz = waterEdge(x, z + e) - waterEdge(x, z - e), l = Math.hypot(gx, gz) || 1, d = 2.5 - w, B = bodyAt(x + gx / l * d, z + gz / l * d); return B.kind === 'pool' ? null : B.kind === 'river' ? 'yakata' : 'row'; }
  enter(v, from) { this.on = v; v.v = v.yr = 0; if (from) this.land = { x: from.x, z: from.z }; Sound.setEngine(v.type === 'yakata', 0, 'scooter'); }
  /** 岸へ上がれる場所。なければ null */
  bank() { const v = this.on; for (let r = v.T.W / 2 + 0.5; r < v.T.L / 2 + 14; r += 1) for (let k = 0, n = 16 + Math.ceil(r); k < n; k++) { const a = v.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / n * 6.2832 + Math.PI / 2, x = v.x + Math.sin(a) * r, z = v.z + Math.cos(a) * r; if (waterEdge(x, z) > -0.9) continue; const q = freeSpot(x, z, 0.5); if (Math.hypot(q.x - x, q.z - z) < 4 && !isWater(q.x, q.z)) return q; } if (this.land && Math.hypot(this.land.x - v.x, this.land.z - v.z) < v.T.L / 2 + 24 && !isWater(this.land.x, this.land.z)) return freeSpot(this.land.x, this.land.z, 0.5); return null; }
  exit() { const v = this.on; this.on = null; if (v) { v.v = 0; Sound.setEngine(false, 0, 'scooter'); } return v; }
  drive(dt, I) {
    const v = this.on, T = v.T, A = I.drive || {}; let thr = Math.max(I.down('KeyW') ? 1 : 0, A.thr || 0), brk = Math.max(I.down('KeyS') ? 1 : 0, A.brk || 0), st = (I.down('KeyA') ? 1 : 0) - (I.down('KeyD') ? 1 : 0) - (A.st || 0); st = Math.max(-1, Math.min(1, st)); const top = T.max * (I.down('ShiftLeft') || I.device === 'pad' && A.thr > 0.9 ? 1 : 0.7);
    if (thr > brk) v.v += T.acc * Math.max(0, 1 - Math.max(0, v.v) / top) * thr * dt * 1.6; else if (brk > 0) v.v -= T.acc * (v.v > 0 ? 1.5 : 0.7) * brk * dt; v.v -= v.v * dt * (thr || brk ? 0.05 : 0.28); v.v = Math.max(-T.max * 0.3, v.v); if (I.down('Space')) v.v *= Math.exp(-dt * 1.3);
    const yr = st * T.turn * Math.min(1, 0.25 + Math.abs(v.v) / (T.max * 0.4)) * (v.v < -0.2 ? -1 : 1) * (Math.abs(v.v) < 0.15 && !thr ? 0.4 : 1); v.yr += (yr - v.yr) * Math.min(1, dt * 1.8); v.yaw += v.yr * dt;
    let s = Math.sin(v.yaw), c = Math.cos(v.yaw); const ox = v.x, oz = v.z, q = {}, r = {}; let x = v.x + s * v.v * dt, z = v.z + c * v.v * dt, hit = 0;
    for (let it = 0; it < 2; it++) for (const o of T.hull) {
      q.x = x + s * o; q.z = z + c * o; const ax = q.x, az = q.z, w = waterEdge(q.x, q.z), e = 2.5; if (w < T.gap * 0.72) { let gx = waterEdge(q.x + e, q.z) - waterEdge(q.x - e, q.z), gz = waterEdge(q.x, q.z + e) - waterEdge(q.x, q.z - e); const l = Math.hypot(gx, gz) || 1, d = Math.min(0.6, T.gap * 0.72 - w); q.x += gx / l * d; q.z += gz / l * d; hit = 1; }
      q.y = v.y + 0.4; moveCircle(q, T.r, 1.3, r); if (r.hit) hit = 1; const dx = q.x - ax, dz = q.z - az; if (dx || dz) { x += dx; z += dz; v.yaw += (dx * c - dz * s) * (o / (T.L * T.L)) * 1.6; s = Math.sin(v.yaw); c = Math.cos(v.yaw); }
    }
    x = Math.max(WORLD.minX + 30, Math.min(WORLD.maxX - 30, x)); z = Math.max(WORLD.minZ + 30, Math.min(WORLD.maxZ - 30, z)); if (waterEdge(x, z) < 0.4 || Math.abs(waterY(x, z) - v.y) > 1.2) { x = ox; z = oz; v.v *= -0.2; hit = 1; }
    const f = ((x - ox) * s + (z - oz) * c) / Math.max(dt, 1e-3); if (hit && Math.abs(v.v) - Math.abs(f) > 0.8 && !(v.hitT > 0)) { v.hitT = 0.6; Sound.impact('wood', Math.min(1, Math.abs(v.v) * 0.12), v.x + s * 4, v.y + 0.5, v.z + c * 4, 2); } if (v.hitT > 0) v.hitT -= dt; if (hit) v.v += (f - v.v) * Math.min(1, dt * 8);
    v.x = x; v.z = z; v.wx = s * v.v; v.wz = c * v.v; if (v.type === 'row') v.stroke += dt * (Math.abs(v.v) > 0.1 || thr ? 1.6 + thr * 2 : 0) * (v.v < -0.1 ? -1 : 1); Sound.setEngine(v.type === 'yakata', Math.min(1, Math.abs(v.v) / T.max * 0.5 + thr * 0.12), 'scooter'); return v;
  }
  pose(v, dt) {
    const w = waterY(v.x, v.z), t = this.t, big = v.type === 'yakata'; v.y += (w - v.y) * (dt ? Math.min(1, dt * 3) : 1); v.roll += ((v.yr * Math.abs(v.v) * 0.02 + Math.sin(t * 1.1 + v.x * 0.02) * (big ? 0.012 : 0.03)) - v.roll) * Math.min(1, dt * 3 || 1); v.pitch = Math.sin(t * 0.8) * (big ? 0.006 : 0.015) - v.v * 0.0016; v.bob = Math.sin(t * 0.95) * 0.035;
    v.g.position.set(v.x, v.y + v.bob, v.z); v.g.rotation.set(v.pitch, v.yaw, v.roll, 'YXZ'); v.oars.forEach((o, i) => { const s = i ? -1 : 1, p = v.stroke; o.rotation.set(0, (i ? Math.PI : 0) + s * Math.sin(p) * 0.55, -0.32 + Math.cos(p) * 0.16); });
    const k = Math.min(1, Math.abs(v.v) / (big ? 6 : 3)), L = (big ? 8 : 2) + Math.abs(v.v) * (big ? 2.4 : 1.2), W = v.T.W * 1.2 + L * 0.42, sg = v.v < 0 ? -1 : 1, off = v.T.L * 0.32 - L / 2; v.wake.visible = v.out && k > 0.06; v.wake.position.set(v.x + Math.sin(v.yaw) * off * sg, w + 0.05, v.z + Math.cos(v.yaw) * off * sg); v.wake.rotation.y = v.yaw + (sg > 0 ? Math.PI : 0); v.wake.scale.set(W, 1, L);
  }
  update(dt, px, pz, night, hide) {
    this.t += dt; this.glow.emissiveIntensity = 0.18 + night * 1.5; if (this.wm) { this.wm.uniforms.t.value = this.t; this.wm.uniforms.d.value = 1 - night * 0.7; if (this.on) this.wm.uniforms.k.value = Math.min(1, Math.abs(this.on.v) / 5); }
    for (const v of this.list) { if (!v.out) continue; const d = Math.hypot(v.x - px, v.z - pz); if (v !== this.on && d > 700) v.out = false; v.g.visible = v.out && !hide; if (v !== this.on) v.v *= Math.exp(-dt); if (hide) v.wake.visible = false; else this.pose(v, dt); }
  }
  /** 座る場所（世界の位置） */
  seat(v, k, out) { const q = k ? v.T.seat2 : v.T.seat; return out.set(q[0], q[1], q[2]).applyEuler(v.g.rotation).add(v.g.position); }
  /** 橋の下では、カメラを床より下へ */
  ceil(x, z) { return waterEdge(x, z) > 0.4 && isDeck(x, z) ? baseHeight(x, z) - 1.35 : 1e9; }
}
