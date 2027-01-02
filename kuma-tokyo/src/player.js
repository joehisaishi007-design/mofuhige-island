// 操作: キーボードとマウス、くまの移動、カメラ
import * as THREE from 'three';
import { groundY, moveCircle, rayBlock, collidersNear, pushOut, isWater, waterEdge, waterY, view, guardCamera } from './field.js';
import { WORLD } from './geo.js';
import { Sound } from './audio.js';

/** 建物の中や水の上なら、近くの空いた場所をさがす */
export function freeSpot(x, z, rad = 2.2) {
  const q = { x, y: 0, z }, res = {};
  for (let r = 0; r < 60; r += 1.5) for (let k = 0, n = r ? Math.ceil(r * 1.6) + 4 : 1; k < n; k++) {
    const a = k / n * Math.PI * 2; q.x = x + Math.sin(a) * r; q.z = z + Math.cos(a) * r; q.y = groundY(q.x, q.z) + 0.9; const ox = q.x, oz = q.z, y = moveCircle(q, r < 40 ? rad : 0.9, 1.6, res);
    if (!res.hit && (!isWater(ox, oz) || y > groundY(ox, oz) + 0.1)) return { x: ox, y, z: oz };
  }
  for (let r = 60; r < 1600; r += 10) for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (X < WORLD.minX + 40 || X > WORLD.maxX - 40 || Z < WORLD.minZ + 40 || Z > WORLD.maxZ - 40 || waterEdge(X, Z) > -3) continue; q.x = X; q.z = Z; q.y = groundY(X, Z) + 0.9; const y = moveCircle(q, 0.9, 1.6, res); if (!res.hit) return { x: X, y, z: Z }; } // 海のまん中なら、いちばん近い岸へ
  return { x, y: groundY(x, z), z };
}
const _res = {}, _po = {};
/** くまの大きさ。背は大きい子で約 50 センチ（だっこできるぬいぐるみ） */
export const BEAR_SCALE = 0.42, EYE = 0.42, CAM_D = 2.2;

export class Player {
  constructor(camera, input) {
    this.cam = camera; this.in = input;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0;
    this.camYaw = 0; this.camPitch = 0.22; this.camDist = CAM_D; this.camCur = CAM_D; this.camPos = new THREE.Vector3(); this.camTarget = new THREE.Vector3();
    this.ground = true; this.sit = false; this.mode = 'walk'; this.vehicle = null; this.train = null;
    this.r = 0.17; this.h = 0.5; this.speed = 0; this.moving = false; this.stepAcc = 0; this.bumpT = 0; this.lift = 0; this.power = 1;
    this.fwd = new THREE.Vector3(0, 0, 1);
  }
  place(x, z, yaw = 0) {
    const q = freeSpot(x, z); x = q.x; z = q.z;
    this.pos.set(x, q.y, z); this.vel.set(0, 0, 0); 
    // うしろに壁があるとカメラが寄りすぎるので、いちばん空いている向きをえらぶ
    let best = -1, by = yaw; for (let k = 0; k < 12; k++) { const a = yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.524, t = rayBlock(x, q.y + 1.1, z, x - Math.sin(a) * 6, q.y + 2, z - Math.cos(a) * 6), f = rayBlock(x, q.y + 1.1, z, x + Math.sin(a) * 9, q.y + 1.4, z + Math.cos(a) * 9), v = t * 1.6 + f - k * 0.03; if (v > best + 0.05) { best = v; by = a; } }
    this.yaw = by; this.camYaw = by; this.snapCam = true; }
  /** 歩く。ctx: {world, props, dt, canMove} */
  update(dt, ctx, look) {
    const I = this.in, p = this.pos, v = this.vel;
    // 視点
    const sens = 0.0026;
    this.camYaw -= I.mx * sens; this.camPitch = Math.max(-0.35, Math.min(1.25, this.camPitch + I.my * sens));
    if (I.down('ArrowLeft')) this.camYaw += dt * 1.9; if (I.down('ArrowRight')) this.camYaw -= dt * 1.9;
    if (I.down('ArrowUp')) this.camPitch = Math.max(-0.35, this.camPitch - dt); if (I.down('ArrowDown')) this.camPitch = Math.min(1.25, this.camPitch + dt);
    const T_ = this.vehicle && this.vehicle.T, near_ = (this.mode === 'drive' || this.mode === 'pass') && T_ ? (T_.kind === 'car' ? T_.L * 0.5 + 1.7 : 2.4) : 0.9;
    this.camDist = Math.max(near_, Math.min(this.mode === 'walk' ? 14 : 30, this.camDist + I.wheel * (this.mode === 'walk' ? 0.12 + this.camDist * 0.1 : 0.6)));
    if (this.mode !== 'walk' || look) return;
    // 入力
    let ix = 0, iz = 0;
    if (ctx.canMove) [ix, iz] = I.move();
    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
    let wx = sy * iz - cy * ix, wz = cy * iz + sy * ix; const l = Math.hypot(wx, wz), an = l > 0 ? Math.min(1, Math.max(0.3, l * 1.08)) : 0;
    const run = I.down('ShiftLeft');
    const tired = ctx.energy !== undefined && ctx.energy < 8;
    const max = (run ? (tired ? 4.2 : 6.8) : 2.7 * an + (l > 0 ? 0 : 2.7)) * (this.slow ? 0.6 : 1);
    if (l > 0) { wx /= l; wz /= l; if (this.sit) this.sit = false; }
    const acc = this.ground ? 26 : 7;
    const tx = wx * max * (l > 0 ? 1 : 0), tz = wz * max * (l > 0 ? 1 : 0);
    const k = Math.min(1, acc * dt / Math.max(0.5, max));
    v.x += (tx - v.x) * k; v.z += (tz - v.z) * k;
    if (l > 0) { let d = Math.atan2(wx, wz) - this.yaw; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; this.yaw += d * Math.min(1, dt * 11); }
    if (ctx.canMove && I.hit('Space') && this.ground && !this.sit) { v.y = 5.6; this.ground = false; Sound.bearVoice('effort'); }
    v.y -= 19 * dt;
    // 進む
    const ox = p.x, oz = p.z;
    p.x += v.x * dt; p.z += v.z * dt; p.y += v.y * dt;
    p.x = Math.max(WORLD.minX + 20, Math.min(WORLD.maxX - 20, p.x)); p.z = Math.max(WORLD.minZ + 20, Math.min(WORLD.maxZ - 20, p.z));
    const hvx = v.x, hvz = v.z, floor = moveCircle(p, this.r, this.h, _res);
    this.floorMat = _res.floorMat;
    if (_res.hit) { const vn = v.x * _res.nx + v.z * _res.nz; if (vn < 0) { v.x -= vn * _res.nx; v.z -= vn * _res.nz; } }
    // 水には入らない（ぬいぐるみは水がにがて）
    if (p.y < 800 && isWater(p.x, p.z) && floor < groundY(p.x, p.z) + 0.2 && !isWater(ox, oz)) { p.x = ox; p.z = oz; v.x = v.z = 0; if (!this.waterWarn || this.waterWarn < 0) { this.waterWarn = 3; ctx.say && ctx.say('水はにがて…'); } }
    if (this.waterWarn > 0) this.waterWarn -= dt;
    const wasGround = this.ground;
    if (p.y <= floor) { if (!wasGround && v.y < -5) { this.landed = -v.y; Sound.step(ctx.surface || 'asphalt', 1); } p.y = floor; v.y = 0; this.ground = true; }
    else if (p.y > floor + 0.08) this.ground = false;
    else { p.y = floor; this.ground = true; if (v.y < 0) v.y = 0; }
    this.speed = Math.hypot(v.x, v.z); this.moving = l > 0 && this.speed > 0.2;
    this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    // 小物を押しのける
    this.slow = false;
    if (Math.hypot(hvx, hvz) > 0.3 && ctx.props) { const s = ctx.props.pushBy(p.x, p.y, p.z, this.r + 0.05, hvx, hvz, 9 * this.power, this.h, dt); if (s > 0.25) this.slow = true; if (ctx.props.bx || ctx.props.bz) { p.x += ctx.props.bx; p.z += ctx.props.bz; } }
    // 足音
    if (this.ground && this.moving) { this.stepAcc += this.speed * dt; const stride = run ? 0.85 : 0.4; if (this.stepAcc > stride) { this.stepAcc = 0; Sound.step(this.floorMat ? ({ wood: 'wood', metal: 'metal', stone: 'stone' }[this.floorMat] || 'stone') : (ctx.surface || 'asphalt'), Math.min(1, this.speed / 7)); } }
  }
  /** たたく。当たった相手を返す */
  punch(ctx) {
    const p = this.pos, f = this.fwd; let what = null;
    const hit = ctx.props.punch(p.x, p.y, p.z, f.x, f.z, this.power);
    if (hit) return { prop: hit };
    // 壁・木・柱: 素材ごとの音だけ
    for (const d of [0.55, 0.9]) {
      const x = p.x + f.x * d, z = p.z + f.z * d, a = collidersNear(x, z); if (!a) continue;
      for (const c of a) { if (c.y1 < p.y + 0.3 || c.y0 > p.y + 1) continue; if (pushOut(c, x, z, 0.15, _po)) { what = c; break; } }
      if (what) break;
    }
    if (what) { Sound.impact(what.mat || 'stone', 0.55 * this.power, p.x + f.x * 0.6, p.y + 0.6, p.z + f.z * 0.6, what.round ? 1 : 3); return { col: what }; }
    return null;
  }
  /** カメラ */
  updateCamera(dt, tx, ty, tz, far) {
    const want = far || this.camDist;
    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw), ray = a => { const c = Math.cos(a); return rayBlock(tx, ty, tz, tx - sy * c * want, ty + Math.sin(a) * want, tz - cy * c * want); };
    // うしろが壁で下がれないときは、体に近づくかわりに、頭の上へ回りこむ
    const drv = view.drv = this.mode === 'drive' || this.mode === 'pass'; let up = 0; if (this.mode === 'walk') { const need = Math.min(want, 0.85); if (ray(this.camPitch) * want - 0.2 < need) { let b = -1; for (let a = this.camPitch; a < 1.4; a += 0.15) { const f = ray(a) * want - 0.2; if (f > b + 0.05) { b = f; up = a - this.camPitch; } if (f >= need) break; } } }
    this.lift += (up - this.lift) * (this.snapCam ? 1 : Math.min(1, dt * (up > this.lift ? 12 : 4)));
    const pt = Math.min(1.42, this.camPitch + this.lift), cp = Math.cos(pt), sp = Math.sin(pt), dx = -sy * cp, dy = sp, dz = -cy * cp;
    let t = ray(pt);
    const d = Math.max(0.55, t < 1 ? want * t - 0.2 : want);
    this.camCur += (d - this.camCur) * Math.min(1, dt * (d < this.camCur ? drv ? 12 : 20 : drv ? 2.2 : 4));
    if (this.snapCam) { this.camCur = d; this.snapCam = false; this.camTarget.set(tx, ty, tz); }
    // 運転: 車に、ぴったり付ける。速さが変わっても、コマが落ちても、車は画面のまん中から動かない。乗った時のずれだけ、時間でなめらかに消す
    if (drv) { const o = this.off || (this.off = new THREE.Vector3()), T = this.camTarget; if (!this.rigid) { o.set(T.x - tx, T.y - ty, T.z - tz); if (o.length() > 6) o.set(0, 0, 0); this.rigid = true; } o.multiplyScalar(Math.exp(-dt * 6)); T.set(tx + o.x, ty + o.y, tz + o.z); } else { this.rigid = false;
    this.camTarget.x += (tx - this.camTarget.x) * Math.min(1, dt * 14); this.camTarget.y += (ty - this.camTarget.y) * Math.min(1, dt * 9); this.camTarget.z += (tz - this.camTarget.z) * Math.min(1, dt * 14); }
    const T = this.camTarget; if (this.mode === 'walk' && T.y < ty - 0.3) T.y = ty - 0.3; // 急に上がっても、見る点は床の上に
    this.cam.position.set(T.x + dx * this.camCur, T.y + dy * this.camCur, T.z + dz * this.camCur);
    const g = (view.boat ? waterY(this.cam.position.x, this.cam.position.z) + 0.4 : groundY(this.cam.position.x, this.cam.position.z)) + 0.16; if (view.ceil) this.cam.position.y = Math.min(this.cam.position.y, view.ceil(this.cam.position.x, this.cam.position.z)); if (this.cam.position.y < g) this.cam.position.y = g;
    this.cam.lookAt(T.x, T.y + 0.09, T.z);
  }
  /** 毎フレームの最後に呼ぶ: 床と壁の外にいることを確かめ、ちがっていれば直す */
  secure(ax, ay, az, feet, look) { const c = this.cam, y = c.position.y, t = guardCamera(c.position, ax, ay, az, feet); if (t < 1 || c.position.y !== y) { if (t < 1) this.camCur = Math.min(this.camCur, Math.max(0.3, c.position.distanceTo(this.camTarget))); if (look) c.lookAt(look.x, look.y, look.z); } }
  /** 体の当たり判定: カメラを、くまや人の体の外へ押し出す。S = [x, y, z, 半径] の球 */
  keepOut(S) {
    const c = this.cam.position, floor = () => { const g = groundY(c.x, c.z) + 0.13; if (this.mode === 'walk' && c.y < g && c.y > g - 1) c.y = g; }, inside = q => (c.x - q[0]) ** 2 + (c.y - q[1]) ** 2 + (c.z - q[2]) ** 2 < q[3] * q[3] * 0.98; let moved = false; floor();
    for (let k = 0; k < 6; k++) { let hit = false; for (const q of S) { if (!inside(q)) continue; let dx = c.x - q[0], dy = Math.max(0, c.y - q[1]), dz = c.z - q[2], l = Math.hypot(dx, dy, dz); if (l < 0.03) { dx = -this.fwd.x; dy = 0.6; dz = -this.fwd.z; l = Math.hypot(dx, dy, dz); } dy += l * 0.15; l = Math.hypot(dx, dy, dz); const r = q[3]; c.set(q[0] + dx / l * r, q[1] + dy / l * r, q[2] + dz / l * r); hit = moved = true; } floor(); if (!hit) return moved; }
    for (let k = 0; k < 40 && S.some(inside); k++) c.y += 0.04; // 2 匹にはさまれたときは、上へぬける
    return moved;
  }
}
