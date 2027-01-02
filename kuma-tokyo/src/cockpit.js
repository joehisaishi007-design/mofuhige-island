// 運転席の内がわ: 計器、内張り、窓わく。運転席の視点のときだけ見せる
import * as THREE from 'three';
import { GeoBuilder, textCanvas, canvasTex } from './gfx.js';
import { pch } from './car.js';
import { eyeOf, layout } from './drivekit.js';
export { eyeOf };

export class Cockpit {
  constructor(scene) { this.scene = scene; this.kit = new Map(); this.on = null; this.key = ''; this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04, side: THREE.DoubleSide }); this.met = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.75 });
    this.cv = textCanvas(512, 176, () => {}); this.tex = canvasTex(this.cv); this.lcd = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }); }
  /** seat: 運転席の位置（車の中の座標） */
  build(v, sx, sy, sz) {
    const T = v.T, open = v.type === 'open', bus = !!T.bus, W = T.W, b = new GeoBuilder(), m = new GeoBuilder(), g = new THREE.Group(), zf = open ? 0.52 : T.ws[1] - 0.02, yc = pch(T.top, zf) - 0.012, tone = open ? 0x3a2a20 : 0x222427, soft = open ? 0x5a4232 : 0x33363a, zw = layout(T).zw, zb = zw + 0.13, yd = Math.min(yc + 0.015, open ? 9 : eyeOf(T, sy) - 0.2), w = W - 0.2, hx = w / 2;
    // 計器ばん: 前の窓の根もとから手前へなだらかに下がり、ふちで丸く落ちる
    const prof = [[zf + 0.03, yc], [zf - 0.05, yc + 0.004], [(zf + zb) / 2, (yc + yd) / 2 + 0.018], [zb + 0.05, yd], [zb + 0.012, yd - 0.012], [zb, yd - 0.04], [zb + 0.01, yd - 0.09], [zb + 0.06, yd - 0.2], [zb + 0.16, yd - 0.42], [zf, yd - 0.62]];
    for (let i = 0; i < prof.length - 1; i++) { const [z0, y0] = prof[i], [z1, y1] = prof[i + 1]; b.quad([-hx, y0, z0], [hx, y0, z0], [hx, y1, z1], [-hx, y1, z1], i === 5 ? 0x8d9093 : i > 5 ? soft : tone); }
    for (const e of [-1, 0, 1]) { const x = e ? e * (hx - 0.1) : -sx * 0.12; b.box(0.16, 0.055, 0.02, x, yd - 0.075, zb - 0.002, 0x101113); for (let k = 0; k < 4; k++) b.box(0.15, 0.005, 0.024, x, yd - 0.095 + k * 0.013, zb - 0.004, 0x3c3f43); }
    b.box(0.24, 0.13, 0.03, -sx * 0.12, yd - 0.17, zb + 0.03, 0x0c1013); for (let k = 0; k < 3; k++) m.cyl(0.017, 0.017, 0.03, -sx * 0.12 - 0.07 + k * 0.07, yd - 0.275, zb + 0.07, 0xb9bdc0, 14, Math.PI / 2);
    b.box(0.42, 0.03, 0.15, sx, yd + 0.085, zb + 0.06, tone, 0, 0.12); for (const e of [-1, 1]) b.box(0.02, 0.1, 0.13, sx + e * 0.2, yd + 0.04, zb + 0.065, tone); // 計器のひさし
    const by = T.belt[1] + 0.005, z0 = sz - 0.7; for (const e of [-1, 1]) { const x = e * (W / 2 - 0.085); b.box(0.05, by - 0.42, zf - z0, x, (by + 0.42) / 2, (zf + z0) / 2, tone); b.box(0.09, 0.03, zf - z0, x + e * 0.01, by, (zf + z0) / 2, soft); if (!bus) { b.box(0.07, 0.05, 0.42, x - e * 0.03, by - 0.2, sz + 0.24, soft); m.box(0.02, 0.025, 0.12, x - e * 0.03, by - 0.1, sz + 0.4, 0xb9bdc0); } }
    if (!open) { // 窓わくと天井
      const zt = T.ws[0] - 0.02, yt = pch(T.top, zt) - 0.05, tx = W / 2 - 0.10 - Math.max(0, yt - by) * T.lean * 0.9, R = 6; for (const e of [-1, 1]) { const x0 = e * (W / 2 - 0.075), dx = e * tx - x0, dy = yt - by, dz = zt - zf, L = Math.hypot(dx, dy, dz); const c = new THREE.CylinderGeometry(0.032, 0.036, L, R), M = new THREE.Matrix4().compose(new THREE.Vector3(x0 + dx / 2, by + dy / 2, zf + dz / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()), new THREE.Vector3(1, 1, 1)); b.add(c, M, soft); b.box(0.06, 0.05, zt - z0, e * tx, yt, (zt + z0) / 2, soft); const zp = T.pil[0]; if (zp > -5 && zp < zt) b.box(0.06, yt - by, 0.1, e * (tx + W / 2 - 0.09) / 2, (yt + by) / 2, zp, soft); }
      b.box(tx * 2, 0.03, zt - z0, 0, yt + 0.022, (zt + z0) / 2, 0xa9a69e); b.box(tx * 2, 0.05, 0.05, 0, yt, zt, soft); if (!bus) { for (const e of [-1, 1]) b.box(tx * 0.62, 0.01, 0.10, e * tx * 0.5, yt + 0.004, zt - 0.09, 0x8b8881); b.box(0.2, 0.06, 0.022, 0, yt - 0.075, zt - 0.05, 0x101113); m.box(0.185, 0.047, 0.004, 0, yt - 0.075, zt - 0.063, 0x9fb0bb); }
    }
    for (const [q, mat] of [[b, this.mat], [m, this.met]]) { const e = new THREE.Mesh(q.build(), mat); e.receiveShadow = true; g.add(e); }
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.124), this.lcd); p.position.set(sx, yd + 0.022, zb + 0.045); p.rotation.set(0.16, Math.PI, 0, 'YXZ'); g.add(p);
    this.scene.add(g); return g;
  }
  hide() { if (this.on) { this.on.visible = false; this.on = null; } }
  show(v, speed, fuel) {
    if (v.T.kind !== 'car') { this.hide(); return; } let g = this.kit.get(v.type); if (!g) { const L = layout(v.T); this.kit.set(v.type, g = this.build(v, -L.sx, L.sy, L.sz)); } if (this.on !== g) { this.hide(); this.on = g; g.visible = true; }
    g.position.set(v.x, v.y, v.z); g.rotation.set(v.pitch || 0, v.yaw, v.roll || 0, 'YXZ'); const k = Math.round(Math.abs(speed) * 3.6), key = k + '/' + Math.round((v.rpm || 0) * 30) + '/' + Math.round(fuel * 50) + (v.sig || 0) + v.gear; if (key !== this.key) { this.key = key; this.paint(k, v, fuel); }
  }
  paint(k, v, fuel) {
    const c = this.cv.getContext('2d'), F = '"Hiragino Sans","Noto Sans JP",sans-serif'; c.fillStyle = '#07090b'; c.fillRect(0, 0, 512, 176); const dial = (x, f, col, n) => { const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25; c.lineWidth = 9; c.strokeStyle = '#23282d'; c.beginPath(); c.arc(x, 96, 66, a0, a1); c.stroke(); c.strokeStyle = col; c.beginPath(); c.arc(x, 96, 66, a0, a0 + (a1 - a0) * Math.min(1, f)); c.stroke(); c.lineWidth = 2; c.strokeStyle = '#aab2b8'; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; c.beginPath(); c.moveTo(x + Math.cos(a) * 52, 96 + Math.sin(a) * 52); c.lineTo(x + Math.cos(a) * 58, 96 + Math.sin(a) * 58); c.stroke(); } };
    dial(92, v.rpm || 0, '#5fb6e8', 8); dial(420, fuel < 0 ? 1 : fuel, fuel >= 0 && fuel < 0.15 ? '#ff6a4d' : '#9ed36a', 4); c.textAlign = 'center'; c.fillStyle = '#eef3f6'; c.font = `bold 92px ${F}`; c.fillText(k, 256, 116); c.font = `20px ${F}`; c.fillStyle = '#9fb0bb'; c.fillText('km/h', 256, 148); c.fillText('回転', 92, 104); c.fillText('燃料', 420, 104); c.fillStyle = '#ffc27a'; c.font = `bold 26px ${F}`; c.fillText(v.v < -0.2 ? 'R' : 'D' + ((v.gear || 0) + 1), 92, 160); c.fillStyle = '#5fe07a'; if (v.sig > 0) c.fillText('◀', 180, 40); if (v.sig < 0) c.fillText('▶', 332, 40); this.tex.needsUpdate = true;
  }
}
