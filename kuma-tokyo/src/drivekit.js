// くまが運転するための道具と、車の中。
// 足のとどかない子どもがピアノでつかう補助ペダルのように、床から台を立てて、足もとまでペダルを上げる。
// いすは前へ出し、クッションで高くして、小さめのハンドルに両手がとどくようにする。
import * as THREE from 'three';
import { GeoBuilder } from './gfx.js';
import { pch } from './car.js';

/** くまの体の座標 1 が、車の中で何 m か（2 匹のまん中の大きさ） */
export const U = 0.437;
/** 体の座標でのハンドル: 中心 y, z、半径、かたむき。B = すわったときに体が下がる分 */
export const WH = { y: 0.47, z: 0.345, r: 0.24, tilt: 0.32, tube: 0.026 }, SINK = -0.05, HIP = -1.0;
const RATIO = 3.2, HOME = [Math.PI - 0.12, 0.12];

/** 天井と前の窓から決まる、目の高さの上限（車の中の座標） */
const roofEye = T => pch(T.top, T.ws[0] - 0.02) - 0.215;
/** 目の高さ。seat = すわる面の高さ */
export function eyeOf(T, sy) { return T.kind !== 'car' ? sy + 0.5 : T.ws[0] > 8 || T.bus ? sy + 0.37 : Math.min(sy + 0.37, roofEye(T)); }
/** 運転席まわりの寸法。車の種類ごとに一度だけ計算する */
export function layout(T) {
  if (T._lay) return T._lay; const open = !!T.cut, base = T.sill + (T.bus ? 0.6 : 0.1), top = open ? 0.6 : base + 0.2, old = open ? -0.22 : T.cab ? T.cab[0] + 0.4 : T.bus ? 3.6 : T.sg[1] - 1.05;
  const sy = open ? 0.7 : Math.min(Math.max(T.sill + 0.12, Math.min(T.H - 0.56, 1.3)), T.bus ? 9 : roofEye(T) - 0.35), y = T.bus ? 1.45 : sy, zf = open ? 0.52 : T.ws[1] - 0.02, zw = open ? 0.2 : Math.min(zf - 0.36, old + 0.44);
  return T._lay = { open, sx: open ? 0.36 : T.W * 0.21, sy: y, sz: zw - WH.z * U, old, top: Math.min(top, y - 0.05), floor: open ? 0.48 : base - 0.02, zw, zf, wy: y + (WH.y + SINK) * U };
}
const box = (b, w, h, d, x, y, z, c, ry = 0, rx = 0) => b.box(w, h, d, x, y, z, c, ry, rx);

export class DriveKit {
  constructor(scene) {
    this.scene = scene; this.kits = new Map(); this.on = null; this.grip = [0, 0]; this.re = [null, null]; this.press = [0, 0]; this.last = null; this.hands = [new THREE.Vector3(), new THREE.Vector3()];
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02 }); this.met = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.8 });
  }
  build(v) {
    const T = v.T, L = layout(T), g = new THREE.Group(), b = new GeoBuilder(), m = new GeoBuilder(), S = -L.sx, FAB = 0xc9b48c, SEAT = L.open ? 0xe6d6b8 : 0x34373b, TRIM = 0x24262a, o = (y, z) => [L.sy + (y + SINK) * U, L.sz + z * U];
    // いす: 運転席は前へ出す。となりは、もとの場所
    for (const [x, z] of [[S, L.sz - 0.03], [L.sx, L.old]]) {
      const lo = L.top - 0.16; if (x > 0 && !L.open) box(b, 0.46, 0.16, 0.48, x, lo + 0.08, z, SEAT); if (x < 0) { box(b, 0.44, 0.16, 0.4, x, lo + 0.08, z - 0.04, SEAT); for (const e of [-1, 1]) box(m, 0.03, 0.02, 0.86, x + e * 0.16, L.floor + 0.02, L.old + 0.12, 0x9a9da0); }
      if (x < 0 || !L.open) box(b, 0.42, Math.max(0.2, L.sy + 0.16 - L.top), 0.1, x, (L.top + L.sy + 0.16) / 2, z - (x < 0 ? 0.2 : 0.2), SEAT, 0, -0.12);
      const h = L.sy - L.top, n = Math.max(1, Math.round(h / 0.075)); if (h > 0.02) for (let k = 0; k < n; k++) { const e = 0.008 * (k & 1); box(b, 0.32 - e * 2, h / n - 0.006, 0.25 - e * 2, x, L.top + h * (k + 0.5) / n, z + 0.01, k & 1 ? 0xb39c74 : FAB); box(b, 0.31 - e * 2, 0.006, 0.24 - e * 2, x, L.top + h * (k + 1) / n - 0.003, z + 0.01, 0x9a845f); } // かさねたクッション
    }
    // 補助ペダルの台: 床から立つ箱と、もとのペダルへつながる棒
    const [py, pz] = o(0.02, 0.22), hz = pz + 0.075, h = Math.max(0.06, py - L.floor); box(b, 0.23, h, 0.1, S, L.floor + h / 2, hz, 0x5a3a22); box(b, 0.25, 0.018, 0.12, S, L.floor + h, hz, 0x7a5232); box(b, 0.27, 0.02, 0.14, S, L.floor + 0.01, hz, 0x3c2615); m.cyl(0.008, 0.008, 0.24, S, L.floor + h * 0.5, hz - 0.052, 0xd8b66a, 10, 0, 0, Math.PI / 2);
    for (const e of [-1, 1]) { const x = S + e * 0.13 * U; m.cyl(0.006, 0.006, 0.24, x, L.floor + 0.06, hz + 0.15, 0xc8ccd0, 8, Math.PI / 2); box(b, 0.05, 0.07, 0.014, x, L.floor + 0.075, hz + 0.275, 0x141517, 0, -0.5); }
    // ハンドルの軸
    { const y = L.wy, z = L.zw, len = L.open ? 0.16 : 0.24, a = new THREE.Vector3(0, -Math.sin(WH.tilt), Math.cos(WH.tilt)), M = new THREE.Matrix4().compose(new THREE.Vector3(S, y, z).addScaledVector(a, len / 2 + 0.012), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(1, 1, 1)); b.add(new THREE.CylinderGeometry(0.026, 0.018, len, 16), M, TRIM); for (const e of [-1, 1]) box(b, 0.1, 0.012, 0.014, S + e * 0.065, y - 0.004, z + 0.034, 0x101113, 0, 0); }
    const add = (q, mat, to = g) => { const e = new THREE.Mesh(q.build(), mat); e.castShadow = e.receiveShadow = true; to.add(e); return e; }; add(b, this.mat); add(m, this.met);
    // ハンドル。下と左右に 3 本のスポーク。上に、向きのわかる印
    const st = new THREE.Group(), w = new GeoBuilder(), r = WH.r * U, tb = WH.tube * U; st.position.set(S, L.wy, L.zw); st.rotation.x = WH.tilt; w.add(new THREE.TorusGeometry(r, tb, 12, 44), new THREE.Matrix4(), L.open ? 0x4a3424 : 0x17181a); w.cyl(0.03, 0.034, 0.022, 0, 0, 0.004, 0x1d1f22, 22, Math.PI / 2);
    for (const a of [0, Math.PI, -Math.PI / 2]) w.box(r - 0.02, 0.018, 0.008, Math.cos(a) * (r / 2 + 0.008), Math.sin(a) * (r / 2 + 0.008), 0.004, 0x8f9498, 0, 0, a); { const c = new THREE.TorusGeometry(r, tb * 1.08, 12, 6, 0.24); w.add(c, new THREE.Matrix4().makeRotationZ(Math.PI / 2 - 0.12), 0xe0b04a); }
    const wh = add(w, this.mat, st); g.add(st);
    // 上げたペダル。足のうらと同じかたむき。右がアクセル、左がブレーキ
    const ped = [-1, 1].map(e => { const q = new THREE.Group(), p = new GeoBuilder(), c = new GeoBuilder(); const [y, z] = o(0.19, 0.02); q.position.set(S + e * 0.13 * U, y, z); q.rotation.x = HIP; const wd = 0.14 * U, ln = 0.2 * U; p.box(wd, 0.009, ln, 0, -0.234 * U, 0.075 * U, 0x1b1c1f); for (let k = 0; k < 4; k++) p.box(wd * 0.86, 0.004, 0.008, 0, -0.234 * U + 0.005, (0.012 + k * 0.042) * U, 0x55585c); c.cyl(0.007, 0.007, 0.09, 0, -0.234 * U - 0.046, 0.05 * U, 0xd8b66a, 10); add(p, this.mat, q); add(c, this.met, q); g.add(q); return q; });
    // 車の中: 床・内張り・天井。内がわだけに面があるので、外からは、開いたドアや窓ごしにだけ見える
    let tub = null; if (!L.open) {
      const t = new GeoBuilder(), hx = T.W / 2 - 0.05, z0 = T.cab ? T.cab[0] + 0.05 : T.bus ? -T.L / 2 + 0.15 : Math.max(-T.L / 2 + 0.3, T.sg[0] + 0.12), z1 = L.zf + 0.02, y0 = L.floor, by = Math.min(T.belt[0], T.belt[1]) - 0.01, C = 0x8d877c, D = 0x5f5b54, FL = 0x3a3835, yt = z => pch(T.top, z) - 0.06, tx = z => Math.max(0.2, T.W / 2 * 0.972 - Math.max(0, yt(z) - by) * T.lean * 1.12 - 0.05);
      t.quad([-hx, y0, z1], [hx, y0, z1], [hx, y0, z0], [-hx, y0, z0], FL); t.quad([-hx, y0, z0], [hx, y0, z0], [hx, by, z0], [-hx, by, z0], D); t.quad([hx, y0, z1], [-hx, y0, z1], [-hx, by, z1], [hx, by, z1], D);
      for (const e of [-1, 1]) { const P = [[e * hx, y0, z0], [e * hx, y0, z1], [e * hx, by - 0.16, z1], [e * hx, by - 0.16, z0]], Q = [[e * hx, by - 0.16, z0], [e * hx, by - 0.16, z1], [e * hx, by, z1], [e * hx, by, z0]]; if (e > 0) { t.quad(...P, D); t.quad(...Q, C); } else { t.quad(...P.reverse(), D); t.quad(...Q.reverse(), C); } }
      const n = 8, za = Math.max(z0, T.rw[1] > -5 ? T.rw[1] : z0), zb = T.ws[0]; for (let k = 0; k < n; k++) { const a = za + (zb - za) * k / n, c = za + (zb - za) * (k + 1) / n; t.quad([-tx(a), yt(a), a], [tx(a), yt(a), a], [tx(c), yt(c), c], [-tx(c), yt(c), c], 0xa9a59b); }
      if (!T.cab && !T.bus && z0 < L.old - 0.9) { t.box(T.W * 0.74, 0.18, 0.46, 0, L.top - 0.09, L.old - 0.82, SEAT); t.box(T.W * 0.74, 0.44, 0.12, 0, L.top + 0.16, L.old - 1.08, SEAT, 0, -0.16); } // うしろの席
      t.box(T.W * 0.78, 0.2, 0.3, 0, T.belt[1] - 0.09, Math.max(L.zw + 0.3, T.ws[1] - 0.34), TRIM); tub = add(t, this.mat); tub.castShadow = false;
    }
    g.userData = { wh, st, ped, tub, L }; this.scene.add(g); return g;
  }
  hide() { if (this.on) { this.on.visible = false; this.on = null; } this.last = null; }
  /** v の中を見せる。view2 = 運転席の視点（内張りは、そちらで描く） */
  show(v, dt, view2 = false) {
    let g = this.kits.get(v.type); if (!g) this.kits.set(v.type, g = this.build(v)); if (this.on !== g) { this.hide(); this.on = g; g.visible = true; } if (this.last !== v) { this.last = v; this.grip[0] = this.grip[1] = -v.steer * RATIO; this.re[0] = this.re[1] = null; this.press[0] = this.press[1] = 0; }
    const D = g.userData, w = -v.steer * RATIO; g.position.set(v.x, v.y, v.z); g.rotation.set(v.pitch || 0, v.yaw, v.roll || 0, 'YXZ'); D.wh.rotation.z = w; if (D.tub) D.tub.visible = !view2;
    // ペダル: 0 右足=アクセル 1 左足=ブレーキ
    const want = [v.thr || 0, v.brk || 0]; for (let i = 0; i < 2; i++) { this.press[i] += (want[i] - this.press[i]) * Math.min(1, dt * 12); const q = D.ped[i], p = this.press[i] * 0.045 * U, [y, z] = [D.L.sy + (0.19 + SINK) * U, D.L.sz + 0.02 * U]; q.position.y = y - Math.cos(HIP) * p; q.position.z = z - Math.sin(HIP) * p; }
    // 手: ハンドルをにぎったまま、いっしょに回る。回しきる前に、片手ずつ持ちかえる
    g.updateMatrixWorld(true); const c = 0.62;
    for (let i = 0; i < 2; i++) {
      const R = this.re[i]; let dev = w - this.grip[i], lift = 0; if (R) { R.t += dt / 0.2; const k = Math.min(1, R.t), e = k * k * (3 - 2 * k); dev = R.a + (R.b - R.a) * e; lift = Math.sin(k * Math.PI) * 0.07; this.grip[i] = w - dev; if (k >= 1) this.re[i] = null; }
      else if (!this.re[1 - i]) { if (Math.abs(dev) > c) this.re[i] = { t: 0, a: dev, b: -Math.sign(dev) * 0.42 }; else if (Math.abs(w) < 0.12 && Math.abs(dev) > 0.2) this.re[i] = { t: 0, a: dev, b: 0 }; }
      dev = Math.max(-c - 0.12, Math.min(c + 0.12, dev)); const a = HOME[i] + dev, r = WH.r * U; this.hands[i].set(Math.cos(a) * r, Math.sin(a) * r, -(0.02 + lift) * U).applyMatrix4(D.st.matrixWorld);
    }
    return this;
  }
}
