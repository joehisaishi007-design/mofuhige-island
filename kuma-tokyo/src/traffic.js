// 車の流れ、乗れる乗り物、電車
import * as THREE from 'three';
import { ROADS, LINES, pathAt } from './geo.js';
import { GeoBuilder } from './gfx.js';
import { groundY, baseHeight, roadNear, isGreen, addCollider, removeCollider, moveCircle, isWater, collidersNear, pushOut } from './field.js';
import { streets, streetNear } from './real.js';
import { Sound } from './audio.js';
import { bicycle, scooter, tintWhite } from './bikes.js';
import { patched } from './surface.js';
import { CARS, carGeo, carMaterial } from './car.js';
import { TrainSet, rollOf } from './train.js';
import { Yard } from './yard.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _P = {}, _r = {}, _res = {};
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const TYRE = 0x1b1b1d;
// 乗り物の形。車は car.js、二輪はここで。前が +z。
export const VEH = {
  ...CARS,
  scooter: { jp: 'スクーター', L: 1.75, W: 0.66, H: 1.1, max: 13, acc: 6, turn: 2.6, mass: 90, seat: [0, 0.6, -0.2], kind: 'bike', tint: [0xd03a2a, 0xf2f2f2, 0x2a4a8a, 0x2a2a2a, 0xe8c040],
    build: scooter },
  bicycle: { jp: '自転車', L: 1.7, W: 0.55, H: 1.05, max: 8, acc: 4.5, turn: 2.8, mass: 20, seat: [0, 0.74, -0.25], kind: 'bike', tint: [0x3a7a5a, 0x8a8a8a, 0x2a4a8a, 0xb03a3a, 0xe8e8e0, 0x3a3a3a],
    build: bicycle },
};
const MIX = { A: 'sedan sedan sedan suv suv kei taxi taxi taxi van van truck truck bus sport'.split(' '), B: 'sedan sedan suv kei kei taxi taxi van truck bus sport'.split(' '), C: 'kei kei kei sedan van keitruck keitruck taxi suv'.split(' ') };
const PARK = 'sedan suv kei kei sedan taxi'.split(' ');
/** 変速のめやす（最高の速さに対する割合） */
const GEARS = [0, 0.17, 0.34, 0.54, 0.77, 1.4];
const HI = 16, LO = 90;

/** 車線の変更・右左折に使う曲線 */
const bez = (T, u, o) => { const a = 1 - u, b0 = a * a * a, b1 = 3 * a * a * u, b2 = 3 * a * u * u, b3 = u * u * u, P = T.P; o.x = P[0] * b0 + P[2] * b1 + P[4] * b2 + P[6] * b3; o.z = P[1] * b0 + P[3] * b1 + P[5] * b2 + P[7] * b3; o.dx = 3 * a * a * (P[2] - P[0]) + 6 * a * u * (P[4] - P[2]) + 3 * u * u * (P[6] - P[4]); o.dz = 3 * a * a * (P[3] - P[1]) + 6 * a * u * (P[5] - P[3]) + 3 * u * u * (P[7] - P[5]); const l = Math.hypot(o.dx, o.dz) || 1; o.l = l; o.dx /= l; o.dz /= l; return o; };

export class Traffic {
  constructor(scene, world, max = 40) {
    this.world = world; this.max = max; this.cars = []; this.parked = []; this.peek = null; this.show = []; this.net = null; /* 通信の相手の車 */ this.driven = null; this.own = null; this.spawnT = 0; this.onEvent = null; this.group = new THREE.Group(); scene.add(this.group); this.near = 30; this.cam = { x: 0, y: 0, z: 0 };
    const mat = patched({ vertexColors: true, roughness: 0.3, metalness: 0.25 }, {}, { head: 'float ty_;\n', color: 'ty_ = 1.0 - smoothstep(0.010, 0.0125, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));', rough: 'roughnessFactor = mix(0.3, 0.92, ty_);', metal: 'metalnessFactor *= 1.0 - ty_;' }, 'bike');
    tintWhite(mat); // 塗る所（白）だけに車体の色
    this.mesh = {}; this.clear = {};
    const inst = (g, m, cap) => { const q = new THREE.InstancedMesh(g, m, cap); q.count = 0; q.frustumCulled = false; q.castShadow = true; q.receiveShadow = true; this.group.add(q); return q; };
    for (const k in VEH) {
      if (VEH[k].build) { this.mesh[k] = [0, 1].map(l => { const b = new GeoBuilder(), n = l ? LO : HI; VEH[k].build(b, l); const m = inst(b.build(), mat, n); for (let i = 0; i < n; i++) m.setColorAt(i, _c.set(0xffffff)); return m; }); continue; }
      const m = carMaterial(world.D, k); this.mesh[k] = [0, 1].map(l => { const cap = l ? LO : HI, g = carGeo(k, !!l); for (const [n, z] of [['iS', 4], ['iT', 4], ['iC', 3]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * z), z); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); } return inst(g, m, cap); });
    }
    // 夜、路面に落ちる前照灯の光
    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
    this.pool = new THREE.InstancedMesh(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0); p.xyz *= 0.997; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec2 v; uniform float k; void main(){ float y = v.y; float x = (v.x - 0.5) * 2.0; float w = 0.35 + 0.65 * (1.0 - y); float a = smoothstep(1.0, 0.0, abs(x) / w) * smoothstep(0.0, 0.35, y) * smoothstep(1.02, 0.8, y) * (0.35 + 0.9 * y); gl_FragColor = vec4(vec3(1.0, 0.90, 0.72) * a * k, 1.0); }' }), 160);
    this.pool.count = 0; this.pool.frustumCulled = false; this.pool.renderOrder = 3; this.group.add(this.pool);
    this.night = 0;
    this.buildTrains(scene);
  }
  // ───── 1台の出し入れ ─────
  alloc(type, x, z, yaw, seed) {
    const T = VEH[type]; if (seed === undefined) seed = Math.random(); const tint = T.tint[Math.floor(seed * T.tint.length) % T.tint.length];
    return { type, T, x, z, y: groundY(x, z), yaw, v: 0, dead: false, roll: 0, pitch: 0, seed: (seed * 7.31) % 1, col3: new THREE.Color(tint), spin: seed * 6, steer: 0, brake: 0, sig: 0 };
  }
  release(v) { if (v.dead) return; v.dead = true; if (v.col) { removeCollider(v.col); v.col = null; } }
  write() { /* 描く内容は flush でまとめて作る */ }
  /** 見える車を、近い形・遠い形に分けて並べる */
  flush(vis) {
    const C = this.cam, seen = new Set(), N2 = this.near * this.near; for (const k in this.mesh) for (const m of this.mesh[k]) m.count = 0; let np = 0; const blink = (this.t % 0.72) < 0.38 ? 1 : 0, pk = this.peek;
    const put = v => {
      if (v.dead) return; const dx = v.x - C.x, dz = v.z - C.z, d2 = dx * dx + dz * dz; if (d2 > 90000 || vis && v !== this.driven && d2 > 900 && !vis.ball(v.x, v.y + v.T.H / 2, v.z, v.T.L * 0.56 + 0.6)) return;
      let m = this.mesh[v.type][d2 < N2 || v === this.driven || pk && v === pk.v ? 0 : 1]; if (m.count >= m.instanceMatrix.count) m = this.mesh[v.type][1]; if (m.count >= m.instanceMatrix.count) return; const i = m.count++; seen.add(m);
      _e.set(v.pitch || 0, v.yaw, v.roll || 0, 'YXZ'); _q.setFromEuler(_e); _m.compose(_v.set(v.x, v.y, v.z), _q, _s.set(1, 1, 1)); m.setMatrixAt(i, _m);
      if (v === this.net) this.netSeen = this.t; const car = !v.T.build, lit = (!v.parked && !v.moved && !v.left && this.night > 0.25) || (v === this.driven && this.night > 0.12) ? 1 : 0;
      if (car) { const g = m.geometry.attributes; g.iS.setXYZW(i, v.spin, v.steer, v.brake, lit); const bl = v === this.driven ? v.blink || 0 : blink; g.iT.setXYZW(i, v.seed, v.sig > 0 ? bl : 0, v.sig < 0 ? bl : 0, v === this.driven || pk && v === pk.v ? 1 + (pk && pk.v === v ? (pk.l ? 2 : 0) + (pk.r ? 4 : 0) : 0) : 0); g.iC.setXYZ(i, v.col3.r, v.col3.g, v.col3.b); } else m.setColorAt(i, v.col3);
      if (lit && np < 160 && d2 < 26000) { const L = car ? 11 : 6, o = v.T.L / 2 + L * 0.42; _e.set(0, v.yaw + Math.PI, 0); _q.setFromEuler(_e); _m.compose(_v.set(v.x + Math.sin(v.yaw) * o, v.y + 0.05, v.z + Math.cos(v.yaw) * o), _q, _s.set(car ? 6.5 : 3, 1, L)); this.pool.setMatrixAt(np++, _m); }
    };
    const first = this.driven || pk && pk.v; if (first) put(first); for (const v of this.cars) if (v !== first) put(v); for (const v of this.parked) if (v !== first) put(v); for (const v of this.show) put(v); if (this.net) put(this.net); if (this.own && this.own !== first && !this.parked.includes(this.own)) put(this.own);
    _s.set(1, 1, 1);
    for (const m of seen) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; const g = m.geometry.attributes; if (g.iS) { g.iS.needsUpdate = g.iT.needsUpdate = g.iC.needsUpdate = true; } }
    this.pool.count = np; this.pool.instanceMatrix.needsUpdate = true; this.pool.material.uniforms.k.value = this.night * 0.42;
    for (const k in this.clear) this.clear[k].visible = false;
    const D = first; if (D && !D.T.build && D.type !== 'open') { // 乗っている車だけ、ガラスを本当に透かす
      let g = this.clear[D.type]; if (!g) { const h = this.mesh[D.type][0], q = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'aK', 'aC', 'color']) q.setAttribute(n, h.geometry.attributes[n]); q.setIndex(h.geometry.index); for (const [n, z] of [['iS', 4], ['iT', 4], ['iC', 3]]) q.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(z), z)); g = this.clear[D.type] = new THREE.InstancedMesh(q, carMaterial(this.world.D, D.type, true), 1); g.frustumCulled = false; g.renderOrder = 5; this.group.add(g); }
      g.visible = true; this.mesh[D.type][0].getMatrixAt(0, _m); g.setMatrixAt(0, _m); g.instanceMatrix.needsUpdate = true; { const a = g.geometry.attributes.iT; a.setXYZW(0, 0, 0, 0, this.mesh[D.type][0].geometry.attributes.iT.getW(0)); a.needsUpdate = true; }
    }
  }
  collider(v) { if (v.col) removeCollider(v.col); v.col = addCollider({ x: v.x, z: v.z, hw: v.T.W / 2, hd: v.T.L / 2, rot: -v.yaw, y0: v.y - 0.5, y1: v.y + v.T.H * (v.T.kind === 'bike' ? 0.5 : 1), mat: 'metal', veh: v, thin: v.T.kind === 'bike' }); }
  // ───── 止めてある乗り物（区画といっしょに出し入れ） ─────
  spawnChunk(ch) {
    ch.vehObjs = [];
    (ch.parked || []).forEach((d, i) => {
      const sd = ((d.x * 13.7 + d.z * 7.1) % 1 + 1) % 1, type = d.kind === 'car' ? PARK[Math.floor(sd * 97) % PARK.length] : d.kind; if (!VEH[type]) return;
      const v = this.alloc(type, d.x, d.z, d.rot, sd);
      v.parked = true; v.ch = ch; this.write(v); this.collider(v); ch.vehObjs.push(v); this.parked.push(v);
    });
  }
  freeChunk(ch) { if (!ch.vehObjs) return; for (const v of ch.vehObjs) { if (v === this.driven || v.moved) { v.ch = null; continue; } this.dropParked(v); } ch.vehObjs = null; }
  dropParked(v) { const i = this.parked.indexOf(v); if (i >= 0) { this.parked[i] = this.parked[this.parked.length - 1]; this.parked.pop(); } this.release(v); }
  nearestParked(x, z, r) { let best = null, bd = r; for (const v of this.parked) { if (v === this.driven) continue; const d = Math.hypot(v.x - x, v.z - z) - v.T.W / 2; if (d < bd) { bd = d; best = v; } } return best; }
  // ───── 自分で運転 ─────
  enter(v) { this.driven = v; v.moved = true; v.wx = v.wz = v.yr = 0; if (v.col) { removeCollider(v.col); v.col = null; } v.v = 0; Sound.setEngine(true, 0, v.type === 'bicycle' ? 'bicycle' : v.T.kind === 'bike' ? 'scooter' : 'car'); }
  exit() { const v = this.driven; if (!v) return null; this.driven = null; v.v = 0; v.roll = 0; v.steer = 0; v.brake = 0; v.sig = v.sigM = v.blink = v.thr = v.brk = 0; v.pitch -= v.dive || 0; v.dive = 0; this.write(v); this.collider(v); Sound.setEngine(false, 0, 'car'); return v; }
  /** 自分の車をよぶ。近くの道のはしに置く */
  summon(px, pz, type = 'open') {
    let best = null; for (let r = 0; r <= 60 && !best; r += 12) for (let k = 0; k < (r ? 8 : 1); k++) { roadNear(px + Math.sin(k * 0.785) * r, pz + Math.cos(k * 0.785) * r, _r); if (_r.o && _r.d < 70 && !_r.o.noCar) { best = { o: _r.o, s: _r.s }; break; } }
    if (this.own && this.own === this.driven) return null; let x, z, yaw;
    if (!best) { // 幹線道路が遠いときは、近くのふつうの道のはしに
      let st = null; for (let r = 0; r <= 90 && !st; r += 10) for (let k = 0; k < (r ? 10 : 1); k++) { const q = streetNear(px + Math.sin(k * 0.628) * r, pz + Math.cos(k * 0.628) * r, {}, 3); if (q.i < 0 || q.e > 12 || streets.w[q.i] < 5) continue; const off = Math.max(0, streets.w[q.i] / 2 - 1.6), sd = r % 20 ? 1 : -1, X = q.px + q.dz * off * sd, Z = q.pz - q.dx * off * sd, y = groundY(X, Z), po = {}; if (isWater(X, Z) || (collidersNear(X, Z) || []).some(c => c.y1 > y + 0.3 && c.y0 < y + 1.5 && pushOut(c, X, Z, 1, po))) continue; st = { x: X, z: Z, yaw: Math.atan2(q.dx * sd, q.dz * sd) }; break; }
      if (!st) return null; ({ x, z, yaw } = st);
    } else { const o = best.o, s = Math.max(8, Math.min(o.path.len - 8, best.s)); pathAt(o.path, s, _P); const sd = ((px - _P.x) * _P.dz - (pz - _P.z) * _P.dx) > 0 ? 1 : -1, off = o.half - 1.1; x = _P.x + _P.dz * off * sd; z = _P.z - _P.dx * off * sd; yaw = Math.atan2(_P.dx * sd, _P.dz * sd); }
    if (this.own) { const i = this.parked.indexOf(this.own); if (i >= 0) this.parked.splice(i, 1); this.release(this.own); }
    for (const c of this.cars.slice()) if (Math.hypot(c.x - x, c.z - z) < 7) { this.release(c); this.cars.splice(this.cars.indexOf(c), 1); }
    const v = this.own = this.alloc(type, x, z, yaw, 0.1); v.moved = true; v.mine = true; this.collider(v); this.parked.push(v); return v;
  }
  /** ウインカー。曲がる少し前に出し、曲がりおわるまで出しておく。ctx.turn = 案内の次の角 {want, d}。sigM = 自分で出した向き */
  signal(v, st, vf, dt, ctx) {
    const sp = Math.abs(vf), T = ctx.turn, in_ = Math.abs(st) > 0.4 && vf > -0.5 && sp < 16 ? Math.sign(st) : 0; v.sgT = in_ && in_ === v.sgD ? (v.sgT || 0) + dt : 0; v.sgD = in_;
    let want = 0; if (v.sigM) { want = v.sigM; v.sgM = (v.sgM || 0) + dt; if (Math.sign(v.steer) === want && Math.abs(v.steer) > 0.14) v.sgU = 1; else if (v.sgU && Math.abs(v.steer) < 0.05 || v.sgM > 25) { v.sigM = v.sgU = v.sgM = 0; want = 0; } }
    else if (T && T.d < Math.max(30, sp * 3) && vf > -0.5) want = T.want; else if (v.sgT > (ctx.auto ? 0.45 : sp > 10 ? 0.4 : 0.14)) want = in_;
    if (want) { if (v.sig !== want) { v.sig = want; v.sgA = 0; } v.sgH = 0.7; } else if (v.sig) { if (Math.sign(v.steer) === v.sig && Math.abs(v.steer) > 0.1) v.sgH = 0.7; else v.sgH -= dt; if (v.sgH <= 0 && v.sgA > 1.4) v.sig = 0; }
    if (v.sig) v.sgA = (v.sgA || 0) + dt; const b = v.sig && v.sgA % 0.72 < 0.38 ? 1 : 0; if (b !== (v.blink || 0)) { v.blink = b; if (v.T.kind === 'car' || v.type === 'scooter') Sound.tick(b); }
  }
  /** 運転。I.drive があればアナログ入力（コントローラー・スマホ） */
  drive(dt, I, ctx) {
    const v = this.driven, T = v.T, bike = T.kind === 'bike', A = I.drive || {};
    let thr = Math.max(I.down('KeyW') ? 1 : 0, A.thr || 0), brk = Math.max(I.down('KeyS') ? 1 : 0, A.brk || 0), st = (I.down('KeyA') ? 1 : 0) - (I.down('KeyD') ? 1 : 0) - (A.st || 0); st = Math.max(-1, Math.min(1, st));
    const hand = I.down('Space'), boost = I.down('ShiftLeft') || I.device === 'pad' && A.thr > 0.9 ? 1 : 0.74;
    v.thr = thr; v.brk = Math.max(brk, hand ? 1 : 0);
    let sy = Math.sin(v.yaw), cy = Math.cos(v.yaw); if (v.wx === undefined) { v.wx = 0; v.wz = 0; }
    let vf = v.wx * sy + v.wz * cy, vl = v.wx * cy - v.wz * sy; const v0 = vf, top = v.dry ? 4 : T.max * boost, wet = ctx.wet ? 1 : 0;
    // 変速: 段が上がる一しゅん、力が抜ける
    { const s = Math.max(0, vf) / T.max, L = GEARS; let g = v.gear || 0; if (g < L.length - 2 && s > L[g + 1]) { g++; v.shift = bike ? 0.1 : 0.2; } else if (g > 0 && s < L[g] * 0.82) g--; v.gear = g; v.shift = Math.max(0, (v.shift || 0) - dt); const r = Math.max(0.12, Math.min(1, (s - L[g] * 0.62) / (L[g + 1] - L[g] * 0.62))); v.rpm = (v.rpm || 0) + ((thr > 0.05 && Math.abs(vf) < 1.5 ? 0.34 : r) - (v.rpm || 0)) * Math.min(1, dt * 7); }
    if (thr > brk) vf += (vf < -0.3 ? 9 : T.acc * Math.max(0, 1 - Math.pow(Math.max(0, vf) / top, 2.2)) * thr * (v.shift > 0 ? 0.3 : 1) * (1.12 - 0.1 * v.gear) * (wet && !bike ? 0.86 : 1)) * dt; else if (brk > 0) vf -= (vf > 0.4 ? wet ? 6.8 : 9.6 : T.acc * 0.45) * brk * dt; else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (0.5 + Math.abs(vf) * 0.10) * dt);
    if (vf > top) vf += (top - vf) * Math.min(1, dt * 1.5); if (hand) vf *= Math.exp(-dt * 1.1); vf = Math.max(-T.max * 0.28, vf);
    v.steer += (st * (bike ? 0.55 : 0.62) / (1 + Math.abs(vf) * 0.055) - v.steer) * Math.min(1, dt * (st ? 6 : 9));
    const wbase = bike ? 1.1 : T.wb[0] - T.wb[1]; let yr = vf * Math.tan(v.steer) / wbase * (T.L > 5.5 ? 1 : 0.9); const lim = (hand ? 12 : wet ? 6 : T.mass > 3000 ? 6 : 8.6) / Math.max(1, Math.abs(vf)); yr = Math.max(-lim, Math.min(lim, yr)); if (hand && Math.abs(vf) > 4) yr *= 1.45;
    v.yr = (v.yr || 0) + (yr - (v.yr || 0)) * Math.min(1, dt * 9); v.yaw += v.yr * dt;
    // 車体の向きと進む向きのずれ = すべり
    const wx = sy * vf + cy * vl, wz = cy * vf - sy * vl; sy = Math.sin(v.yaw); cy = Math.cos(v.yaw); vf = wx * sy + wz * cy; vl = (wx * cy - wz * sy) * Math.exp(-dt * (bike ? 14 : hand ? 1.7 : ctx.wet ? 5 : 8.5)); v.slip = Math.abs(vl);
    v.wx = sy * vf + cy * vl; v.wz = cy * vf - sy * vl;
    const acc = (vf - v0) / Math.max(dt, 1e-3); v.brake = brk > 0.05 && v0 > 0.3 ? 1 : 0; this.signal(v, st, vf, dt, ctx); v.spin += vf * dt / (bike ? 0.3 : T.r);
    const rollT = bike ? -v.yr * Math.abs(vf) * 0.05 : v.yr * vf * 0.0065; { // ばね: かたむきは少し遅れてつき、行きすぎてから、おさまる
      const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n, K = bike ? 90 : T.mass > 3000 ? 38 : 62, C = bike ? 16 : T.mass > 3000 ? 7 : 8.5, rt = Math.max(-0.5, Math.min(0.5, rollT)), dv = Math.max(-0.032, Math.min(0.048, -acc * 0.0042)), sp = Math.min(1, Math.abs(vf) / 12), bump = bike ? 0 : (Math.sin(v.spin * 0.43) + Math.sin(v.spin * 0.173 + 1.3) * 1.4) * 0.0011 * sp; v.dive = v.dive || 0; for (let i = 0; i < n; i++) { v.rv = (v.rv || 0) + ((rt + bump * 1.4 - v.roll) * K - (v.rv || 0) * C) * h; v.roll += v.rv * h; v.dvv = (v.dvv || 0) + ((dv + bump - v.dive) * K - (v.dvv || 0) * C) * h; v.dive += v.dvv * h; } }
    const ox = v.x, oz = v.z, pos = { x: v.x + v.wx * dt, y: v.y, z: v.z + v.wz * dt }, rad = bike ? 0.4 : T.W * 0.52, sp = Math.hypot(v.wx, v.wz); let hit = null;
    const offs = bike ? [0] : T.L > 6 ? [T.L * 0.4, T.L * 0.13, -T.L * 0.13, -T.L * 0.4] : [T.L * 0.31, 0, -T.L * 0.31];
    for (const off of offs) { const q = { x: pos.x + sy * off, y: pos.y, z: pos.z + cy * off }, qx = q.x, qz = q.z; moveCircle(q, rad, 1.2, _res); if (_res.hit) { hit = _res.hit; const px_ = q.x - qx, pz_ = q.z - qz; v.yaw += (px_ * cy - pz_ * sy) * (off / (T.L * T.L)) * 1.5; pos.x += px_; pos.z += pz_; } }
    for (const c of this.cars) { const dx = pos.x - c.x, dz = pos.z - c.z; if (Math.abs(dx) + Math.abs(dz) > 12) continue; for (const a of offs) for (const b of [c.T.L * 0.3, -c.T.L * 0.3]) { const ex = pos.x + sy * a - c.x - c.fx * b, ez = pos.z + cy * a - c.z - c.fz * b, d = Math.hypot(ex, ez) || 1, need = rad + c.T.W * 0.5; if (d < need) { pos.x += ex / d * (need - d); pos.z += ez / d * (need - d); hit = { mat: 'metal' }; c.v *= 0.4; c.jolt = 1.5; } } }
    if (isWater(pos.x, pos.z)) { pos.x = ox; pos.z = oz; v.wx *= -0.3; v.wz *= -0.3; }
    if (hit && sp > 1.2) { const mx = (pos.x - ox) / Math.max(dt, 1e-3), mz = (pos.z - oz) / Math.max(dt, 1e-3), lost = Math.hypot(v.wx - mx, v.wz - mz); if (lost > 1.4 && !(v.hitT > 0)) { v.hitT = 0.25; Sound.impact(hit.mat || 'stone', Math.min(1.3, lost * 0.12), v.x, v.y + 0.5, v.z, 2); if (lost > 6 && this.onEvent) this.onEvent('crash', v, hit); } const m = Math.hypot(mx, mz), k = Math.min(1, sp / Math.max(m, 0.01)); v.wx = mx * k * 0.9; v.wz = mz * k * 0.9; }
    if (v.hitT > 0) v.hitT -= dt; v.x = pos.x; v.z = pos.z; v.v = v.wx * sy + v.wz * cy;
    const g = groundY(v.x, v.z), gf = groundY(v.x + sy * T.L * 0.4, v.z + cy * T.L * 0.4), gb = groundY(v.x - sy * T.L * 0.4, v.z - cy * T.L * 0.4);
    v.y += (Math.max(g, (gf + gb) / 2) - v.y) * Math.min(1, dt * 14); v.pitch = Math.atan2(gb - gf, T.L * 0.8) * 0.9 + v.dive;
    if (ctx.props && Math.abs(v.v) > 0.5) ctx.props.pushBy(v.x + sy * T.L * 0.3, v.y, v.z + cy * T.L * 0.3, rad + 0.1, v.wx, v.wz, T.mass, 1.4); // 小物をはねとばす
    if (v.slip > 2.2 && !bike) { v.sk = (v.sk || 0) - dt; if (v.sk <= 0) { v.sk = 0.16; Sound.skid && Sound.skid(Math.min(1, v.slip / 8), v.x, v.y, v.z); } }
    Sound.setEngine(true, Math.min(1, v.rpm * (0.55 + 0.25 * thr) + Math.abs(v.v) / T.max * 0.2), v.type === 'bicycle' ? 'bicycle' : bike ? 'scooter' : 'car');
    return v;
  }
  // ───── 車の流れ ─────
  spawnCar(px, pz, camYaw, hour, first) {
    const a = Math.random() * 6.283, d = first ? 20 + Math.random() * 220 : 110 + Math.random() * 130, x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d;
    roadNear(x, z, _r); const o = _r.o; if (!o || _r.d > 80 || o.cls === 'C' && Math.random() < 0.5) return;
    if (o.noCar) return;
    const s = _r.s; if (s < 20 || s > o.path.len - 20) return;
    const dir = Math.random() < 0.5 ? 1 : -1, lanes = o.lanes, lane = Math.floor(Math.random() * lanes);
    for (const c of this.cars) if (c.road === o && c.dir === dir && c.lane === lane && Math.abs(c.s - s) < 16) return;
    pathAt(o.path, s, _P); if (Math.hypot(_P.x - px, _P.z - pz) < (first ? 14 : 95)) return;
    const M = MIX[o.cls] || MIX.B; let type = M[Math.floor(Math.random() * M.length)];
    if (type === 'bus' && lane !== lanes - 1) type = 'sedan';
    if (hour > 23 || hour < 5) { if (Math.random() < 0.6) type = 'taxi'; }
    const v = this.alloc(type, _P.x, _P.z, 0);
    v.road = o; v.s = s; v.dir = dir; v.lane = v.laneF = lane; v.vmax = (o.cls === 'A' ? 13 : o.cls === 'B' ? 10.5 : 6.5) * (0.85 + Math.random() * 0.3) * (type === 'bus' || type === 'truck' ? 0.82 : type === 'sport' ? 1.12 : 1); v.v = v.vmax * 0.7; v.honk = 0; v.stopT = 0; v.lcT = 3 + Math.random() * 6; v.hd = 1.0 + Math.random() * 0.7;
    this.cars.push(v); this.placeCar(v, 0);
  }
  placeCar(v, dt) {
    let tx, tz;
    if (v.turnB) { const B = v.turnB; bez(B, B.u, _P); tx = _P.dx; tz = _P.dz; v.x = _P.x; v.z = _P.z; }
    else { const o = v.road; pathAt(o.path, v.s, _P); const off = o.half / o.lanes * (v.laneF + 0.5); tx = _P.dx * v.dir; tz = _P.dz * v.dir; v.x = _P.x + tz * off; v.z = _P.z - tx * off; } // 左側通行
    let ty = Math.atan2(tx, tz) + (v.turnB ? 0 : v.laneV * Math.min(0.2, 1 / Math.max(2, v.v)) || 0), dy = ty - v.yaw; while (dy > Math.PI) dy -= 6.2832; while (dy < -Math.PI) dy += 6.2832;
    if (dt > 0) { const w = v.T.wb ? v.T.wb[0] - v.T.wb[1] : 1.2, k = v.v > 0.4 ? Math.atan(dy / dt * w / Math.max(v.v, 1.5)) : v.steer; v.steer += (Math.max(-0.6, Math.min(0.6, k)) - v.steer) * Math.min(1, dt * 6); v.spin += v.v * dt / (v.T.r || 0.3); v.yaw += dy * Math.min(1, dt * 12); if (!v.T.build) { const rt = Math.max(-0.05, Math.min(0.05, dy * Math.min(1, dt * 12) / dt * v.v * 0.006)); v.rv = (v.rv || 0) + ((rt - (v.roll || 0)) * 40 - (v.rv || 0) * 8) * Math.min(dt, 0.05); v.roll = (v.roll || 0) + v.rv * Math.min(dt, 0.05); } } else v.yaw += dy;
    v.fx = tx; v.fz = tz; const L = v.T.L * 0.36, ga = groundY(v.x + tx * L, v.z + tz * L), gb = groundY(v.x - tx * L, v.z - tz * L); v.y = (ga + gb) / 2; v.pitch = Math.atan2(gb - ga, L * 2) + (v.dive || 0);
  }
  /** 交差点で曲がる道すじを作る */
  planTurn(v, cr, want) {
    const c = cr.c, me = cr.isA ? c.a : c.b, ot = cr.isA ? c.b : c.a, O = ot.road; if (O.noCar) return null;
    pathAt(O.path, ot.s, _P); const lx = v.fz, lz = -v.fx, d2 = (_P.dx * lx + _P.dz * lz) * want > 0 ? 1 : -1, tx = _P.dx * d2, tz = _P.dz * d2; if (Math.abs(tx * lx + tz * lz) < 0.5) return null;
    const s2 = ot.s + d2 * (me.road.half + 5), lane = want > 0 ? O.lanes - 1 : 0; if (s2 < 14 || s2 > O.path.len - 14) return null; pathAt(O.path, s2, _P); const ux = _P.dx * d2, uz = _P.dz * d2, off = O.half / O.lanes * (lane + 0.5), bx = _P.x + uz * off, bz = _P.z - ux * off, d = Math.hypot(bx - v.x, bz - v.z);
    if (d > 60) return null; return { road: O, s: s2, dir: d2, lane, bx, bz, ux, uz, want, cr };
  }
  startTurn(v, p) { const k = Math.hypot(p.bx - v.x, p.bz - v.z) * (p.uturn ? 0.9 : 0.55); v.turnB = { P: [v.x, v.z, v.x + v.fx * k, v.z + v.fz * k, p.bx - p.ux * k, p.bz - p.uz * k, p.bx, p.bz], u: 0, to: p }; v.plan = null; }
  update(dt, ctx) {
    const { px, pz, hour, time, camYaw } = ctx; this.t = time; if (ctx.cam) this.cam = ctx.cam; else { this.cam = { x: px, y: 0, z: pz }; }
    if (Math.hypot(px - (this.opx ?? 1e9), pz - (this.opz ?? 1e9)) > 90) ctx.first = true; this.opx = px; this.opz = pz;
    const dens = hour < 5 ? 0.25 : hour < 7 ? 0.6 : hour < 20 ? 1 : hour < 23 ? 0.7 : 0.4, want = Math.round(this.max * dens);
    this.spawnT -= dt;
    if (!this.hold && this.cars.length < want && (this.spawnT <= 0 || ctx.first)) { for (let k = 0; k < (ctx.first ? 300 : 4); k++) { if (this.cars.length >= want) break; this.spawnCar(px, pz, camYaw, hour, ctx.first); } this.spawnT = 0.25; }
    const C = this.cars; let nearCar = 0; const D = this.driven;
    for (let k = C.length - 1; k >= 0; k--) {
      const v = C[k], dist = Math.hypot(v.x - px, v.z - pz);
      if (dist > 300) { this.release(v); C[k] = C[C.length - 1]; C.pop(); continue; }
      // 前との間合い。gap=すきま dv=近づく速さ
      let acc = 2.6 * (1 - Math.pow(v.v / Math.max(0.5, v.turnB ? Math.min(v.vmax, 5.2) : v.plan ? Math.min(v.vmax, 7.5) : v.vmax), 4)), lead = null, slow = 60; const see = (gap, dv) => { const need = 1.8 + Math.max(0, v.v * v.hd + v.v * dv / 6.4), a = gap < 0.4 ? -9 : 2.6 * (1 - Math.pow(v.v / v.vmax, 4) - (need / Math.max(0.4, gap)) ** 2); if (a < acc) acc = a; };
      const o = v.road, len = o.path.len;
      for (let j = 0; j < C.length; j++) { const u = C[j]; if (u === v) continue;
        if (!v.turnB && !u.turnB && u.road === o) { if (u.dir !== v.dir || (u.lane !== v.lane && Math.abs(u.laneF - v.laneF) > 0.75)) continue; const ds = (u.s - v.s) * v.dir; if (ds > 0 && ds < 60) { const g = ds - (u.T.L + v.T.L) / 2; see(g, v.v - u.v); if (g < slow) { slow = g; lead = u; } } continue; }
        const ox = u.x - v.x, oz = u.z - v.z; if (Math.abs(ox) + Math.abs(oz) > 22) continue; const ah = ox * v.fx + oz * v.fz, lat = Math.abs(ox * v.fz - oz * v.fx), al = Math.abs(u.fx * v.fx + u.fz * v.fz); if (ah > 0 && ah < 15 && lat < v.T.W / 2 + u.T.W / 2 * al + u.T.L / 2 * (1 - al) + 0.25 && !(v.waitT > 6)) see(ah - v.T.L / 2 - (al * u.T.L + (1 - al) * u.T.W) / 2, v.v - u.v * (u.fx * v.fx + u.fz * v.fz)); }
      let near = 99; v.sig = v.turnB ? v.turnB.to.want : v.plan ? v.plan.want : v.laneF !== v.lane ? Math.sign(v.lane - v.laneF) : 0;
      if (o.cross && !v.turnB) for (const cr of o.cross) { const ds = (cr.s - v.s) * v.dir; if (ds <= 0 || ds > 48) continue; near = Math.min(near, ds); const other = cr.isA ? cr.c.b.road : cr.c.a.road, stop = ds - (cr.c.hub ? 20 : other.half + 3.2) - v.T.L / 2, green = isGreen(cr.c, cr.isA, time);
        if (v.seen !== cr) { v.seen = cr; v.plan = null; const q = cr.c.solo ? 0.5 : Math.random(); if (v.lane === o.lanes - 1 && q < 0.24) v.plan = { want: 1 }; else if (v.lane === 0 && q > 0.84 && v.T.L < 7) v.plan = { want: -1 }; }
        if (stop > -1.5 && !green && !(stop < 2.5 && v.v > 6)) see(Math.max(0.1, stop + 1.2), v.v);
        else if (green && v.plan && stop < 1) { const p = this.planTurn(v, cr, v.plan.want); if (!p) v.plan = null; else { let free = true; if (p.want < 0) for (const u of C) if (u.road === o && u.dir !== v.dir && !u.turnB) { const f = (u.s - cr.s) * v.dir; if (f > -6 && f < 26 && u.v > 0.8) { free = false; break; } } if (free) this.startTurn(v, p); else see(Math.max(0.2, stop + 3), v.v); } } }
      for (const ob of ctx.obstacles) { const ox = ob.x - v.x, oz = ob.z - v.z; if (Math.abs(ox) + Math.abs(oz) > 24) continue; const ah = ox * v.fx + oz * v.fz, lat = Math.abs(ox * v.fz - oz * v.fx); if (ah > 0 && ah < 18 && lat < v.T.W / 2 + ob.r + 0.45) { see(ah - v.T.L / 2 - ob.r - 0.4, v.v); if (ob.player && v.v < 0.5) { v.stopT += dt; if (v.stopT > 1.8 && v.honk <= 0) { v.honk = 6; Sound.horn(v.x, v.y + 1, v.z, v.type === 'bus' ? 'bus' : 'car'); } } } }
      if (v.honk > 0) v.honk -= dt; if (v.v > 1) { v.stopT = 0; v.waitT = 0; } else if (!lead) v.waitT = (v.waitT || 0) + dt; if (v.waitT > 9) v.waitT = 0;
      // 前がつまっていたら、となりの車線へ
      v.lcT -= dt; if (v.lcT <= 0 && !v.turnB && !v.plan) { v.lcT = 2 + Math.random() * 3; if (o.lanes > 1 && v.v > 2.5 && lead && lead.v < v.vmax * 0.72 && slow < 22 && near > 30) { const L = v.lane + (v.lane === 0 ? 1 : v.lane === o.lanes - 1 ? -1 : Math.random() < 0.5 ? 1 : -1); let ok = true; for (const u of C) if (u !== v && u.road === o && u.dir === v.dir && (u.lane === L || Math.abs(u.laneF - L) < 0.6)) { const ds = (u.s - v.s) * v.dir; if (ds > -11 && ds < 15) { ok = false; break; } } if (ok) { v.lane = L; v.lcT = 7; } } }
      const lw = o.half / o.lanes, dl = v.lane - v.laneF, vlat = Math.sign(dl) * Math.min(Math.abs(dl) * 1.6 + 0.05, 0.55) * Math.min(1, v.v / 4); if (Math.abs(dl) < 0.02) { v.laneF = v.lane; v.laneV = 0; } else { v.laneF += vlat * dt; v.laneV = vlat * lw; }
      if (v.jolt > 0) { v.jolt -= dt; acc = Math.min(acc, -4); }
      acc = Math.max(-9, acc); v.v = Math.max(0, v.v + acc * dt); v.brake = acc < -0.7 || v.v < 0.15 ? 1 : 0; v.dive = (v.dive || 0) + (Math.max(-0.02, Math.min(0.03, -acc * 0.004)) * (v.v > 0.2 ? 1 : 0) - (v.dive || 0)) * Math.min(1, dt * 5);
      if (v.turnB) { const B = v.turnB; bez(B, B.u, _P); B.u += v.v * dt / Math.max(1, _P.l); if (B.u >= 1) { const t = B.to; v.road = t.road; v.s = t.s; v.dir = t.dir; v.lane = v.laneF = t.lane; v.turnB = null; v.seen = t.uturn ? null : (t.road.cross || []).find(q => q.c === t.cr.c); v.vmax = Math.min(v.vmax, t.road.cls === 'C' ? 7 : 13); } }
      else { v.s += v.v * v.dir * dt; const end = v.dir > 0 ? len - v.s : v.s; if (end < 9) { if (dist > 120) { this.release(v); C[k] = C[C.length - 1]; C.pop(); continue; } pathAt(o.path, v.s, _P); const off = o.half / o.lanes * 0.5; this.startTurn(v, { road: o, s: v.s, dir: -v.dir, lane: 0, bx: _P.x - _P.dz * v.dir * off, bz: _P.z + _P.dx * v.dir * off, ux: -v.fx, uz: -v.fz, want: -1, uturn: true }); } }
      this.placeCar(v, dt);
      if (dist < 40) nearCar = Math.max(nearCar, (1 - dist / 40) * Math.min(1, v.v / 8));
    }
    this.nearCar = nearCar;
    // 遠くへ置いてきた乗り物を片づける
    for (let k = this.parked.length - 1; k >= 0; k--) { const v = this.parked[k]; if (!v.ch && v !== D && Math.hypot(v.x - px, v.z - pz) > (v === this.own ? 900 : 260)) { if (v === this.own) this.own = null; this.dropParked(v); } }
    this.updateTrains(dt, ctx); this.flush();
  }
  /** くまが車にぶつかったら押し出す。はねられたら {car} を返す */
  bump(p, r) {
    for (const v of this.cars) {
      const dx = p.x - v.x, dz = p.z - v.z; if (Math.abs(dx) + Math.abs(dz) > 9) continue;
      const lz = dx * v.fx + dz * v.fz, lx = -dx * v.fz + dz * v.fx, hw = v.T.W / 2 + r, hl = v.T.L / 2 + r;
      if (Math.abs(lx) >= hw || Math.abs(lz) >= hl || p.y > v.y + v.T.H) continue;
      const ox = hw - Math.abs(lx), oz = hl - Math.abs(lz);
      if (ox < oz) { const s = lx > 0 ? 1 : -1; p.x += -v.fz * ox * s; p.z += v.fx * ox * s; } else { const s = lz > 0 ? 1 : -1; p.x += v.fx * oz * s; p.z += v.fz * oz * s; }
      return v;
    }
    return null;
  }

  // ───── 電車 ─────
  buildTrains(scene) {
    this.yard = new Yard(this.world, scene, LINES.find(l => l.closed) || LINES[0]);
    this.trains = []; let n = 0; this.sets = new Map(); // 路線ごとに、実際と同じ長さの編成を走らせる
    for (const l of LINES) { const cnt = l.closed ? 4 : 2; this.sets.set(l, new TrainSet(scene, l, cnt * 2 * rollOf(l.id).n, cnt * 2)); for (const dir of [1, -1]) for (let k = 0; k < cnt; k++) this.trains.push({ line: l, R: rollOf(l.id), dir, s: ((k + (dir > 0 ? 0 : 0.5)) / cnt) * l.path.len * (l.closed ? 1 : 0.9) + 30, v: 0, state: 'run', wait: 0, idx: n++, cars: rollOf(l.id).n, next: null }); }
    for (const t of this.trains) this.pickNext(t);
    this.riding = null; this.nearTrain = 0;
  }
  wrap(l, s) { const L = l.path.len; return l.closed ? ((s % L) + L) % L : Math.max(0, Math.min(L, s)); }
  /** 次に止まる駅を決める */
  pickNext(t) {
    const l = t.line, L = l.path.len; let best = null, bd = 1e9;
    for (const st of l.stations) { let ds = (st.s - t.s) * t.dir; if (l.closed) ds = ((ds % L) + L) % L; if (ds > 3 && ds < bd) { bd = ds; best = st; } }
    if (!best) { t.dir = -t.dir; return this.pickNext(t); } // 終点で折り返す
    t.next = best;
  }
  /** 進む向きの、つぎの駅 */
  after(t, st) { const l = t.line, o = l.ord || (l.ord = l.stations.slice().sort((a, b) => a.s - b.s)), i = o.indexOf(st) + t.dir; return o[l.closed ? (i + o.length) % o.length : i] || null; }
  destOf(t) { const o = t.line.ord; if (!o) { this.after(t, t.next); return this.destOf(t); } if (!t.line.closed) return (t.dir > 0 ? o[o.length - 1] : o[0]).name; const big = ['東京', '上野', '池袋', '新宿', '渋谷', '品川'], i = o.indexOf(t.next); for (let k = 2; k < o.length; k++) { const n = o[(i + k * t.dir + o.length * 2) % o.length].name; if (big.includes(n)) return n + '方面'; } return ''; }
  distTo(t, st) { const L = t.line.path.len; let ds = (st.s - t.s) * t.dir; if (t.line.closed) ds = ((ds % L) + L) % L; return ds; }
  trainPos(t, car, out) {
    const l = t.line, raw = t.s - t.dir * (car - (t.cars - 1) / 2) * t.R.PIT, s = this.wrap(l, raw), over = l.closed ? 0 : raw - s; pathAt(l.path, s, _P); _P.x += _P.dx * over; _P.z += _P.dz * over;
    const tx = _P.dx * t.dir, tz = _P.dz * t.dir; out.x = _P.x + tz * 1.9; out.z = _P.z - tx * 1.9; out.y = baseHeight(_P.x, _P.z) + this.world.railH + 1.12; out.yaw = Math.atan2(tx, tz); return out;
  }
  updateTrains(dt, ctx) {
    let near = 0; const o = {}, fast = ctx.fast && this.riding ? 2.6 : 1;
    for (const t of this.trains) {
      const mine = t === this.riding, k = mine ? fast : 1;
      if (t.state === 'dwell') { t.wait -= dt * k; if (t.wait <= 0) { t.state = 'run'; t.at = null; this.pickNext(t); if (mine && this.onEvent) this.onEvent('depart', t); } }
      else {
        const ds = this.distTo(t, t.next), vmax = 23 * k;
        const tgt = Math.min(vmax, Math.sqrt(2 * 1.5 * k * Math.max(0, ds - 0.3)) + 0.4);
        t.v += Math.max(-4 * k * dt, Math.min(1.3 * k * dt, tgt - t.v));
        t.s = this.wrap(t.line, t.s + t.v * t.dir * dt);
        if (ds < 0.8 || (ds < 3 && t.v < 0.6)) { t.v = 0; t.state = 'dwell'; t.wait = 10; t.at = t.next; if (this.onEvent) this.onEvent('arrive', t); }
      }
      t.door = t.state === 'dwell' ? Math.max(0, Math.min(1, Math.min((10 - t.wait) * 0.8 - 0.2, (t.wait - 0.4) * 0.8))) : 0;
      t.d = 1e9; for (const c of t.ks || (t.ks = [0, 0.25, 0.5, 0.75, 1].map(k => Math.round(k * (t.cars - 1))))) { this.trainPos(t, c, o); t.d = Math.min(t.d, Math.hypot(o.x - ctx.px, o.z - ctx.pz)); } if (mine) t.d = -1; if (t.d < 160) near = Math.max(near, (1 - Math.max(0, t.d) / 160) * Math.min(1, t.v / 10));
    }
    // 近い車両は中まで作った形、遠い車両は同じ絵の簡単な形
    if (this.yard) this.yard.update(dt, ctx.px, ctx.pz);
    for (const [l, S] of this.sets) { S.eye = { x: ctx.px, z: ctx.pz }; S.far = this.carFar || 58; S.begin(); let top = null; for (const t of this.trains) { if (t.line !== l) continue; if (!top || t.d < top.d) top = t; if (t.d > 1500) continue; let a, b; for (let c = 0; c < t.cars; c++) { const q = this.trainPos(t, c, c === 0 ? a = {} : c === t.cars - 1 ? b = {} : o); S.put(q.x, q.y, q.z, q.yaw, t.door, 1, (c ? 0 : 2) | (c === t.cars - 1 ? 1 : 0), c); } S.ends(a, b, a.yaw, b.yaw); } S.done();
      if (top && top.d < 90) { const at = top.at, nx = at ? this.after(top, at) : top.next, L = []; let q = nx; for (let k = 0; k < 6 && q; k++) { L.push(q.name); q = this.after(top, q); } S.screen(nx ? nx.name : at.name, at ? 'ただいま ' + at.name + ' / つぎは' : this.distTo(top, top.next) < 260 ? 'まもなく' : 'つぎは', this.destOf(top), L, l.stations.indexOf(top.next) % 8); } }
    this.nearTrain = near;
  }
  /** その駅に、もうすぐ来る電車を用意する（遠くの電車を手前へ移す） */
  callTrain(line, st, dir) {
    let best = null, bd = 1e9;
    for (const t of this.trains) { if (t.line !== line || t.dir !== dir || t === this.riding) continue; if (t.at === st) return t; const ds = this.distTo(t, st); if (t.next === st && ds < 400) return t; if (ds < bd) { bd = ds; best = t; } }
    if (!best) { for (const t of this.trains) if (t.line === line && t !== this.riding) { best = t; break; } if (!best) return null; best.dir = dir; }
    if (bd > 330) { best.s = this.wrap(line, st.s - dir * 300); if (!line.closed && (st.s - dir * 300 < 0 || st.s - dir * 300 > line.path.len)) best.s = this.wrap(line, st.s - dir * 40); best.v = 14; best.state = 'run'; best.at = null; }
    best.next = st; return best;
  }
  /** その駅に止まっている電車 */
  trainAt(line, st, dir) { for (const t of this.trains) if (t.line === line && t.at === st && t.state === 'dwell' && (dir === 0 || t.dir === dir)) return t; return null; }
}
