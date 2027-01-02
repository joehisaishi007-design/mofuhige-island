// 足もとの小さな物: 草むら、落ち葉、花びら、小石。くまの目の高さで見えるので、近くにだけ細かく置く
import * as THREE from 'three';
import { hash2, groundY, isWater } from './field.js';
import { patched } from './surface.js';
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
function tuft() { // 7 枚の葉が、根もとから開く
  const P = [], N = [], C = [], I = [];
  for (let b = 0; b < 7; b++) { const a = b * 2.4, h = 0.6 + 0.4 * ((b * 37) % 10) / 10, l = 0.18 + 0.42 * ((b * 53) % 10) / 10, w = 0.045, dx = Math.sin(a), dz = Math.cos(a), o = 0.09 * (b % 3), n = P.length / 3;
    for (let k = 0; k <= 3; k++) { const t = k / 3, r = o + l * t * t, y = h * (t - 0.18 * t * t), ww = w * (1 - t * 0.92); for (const s of [-1, 1]) { P.push(dx * r + dz * ww * s, y, dz * r - dx * ww * s); N.push(dx * 0.35, 1, dz * 0.35); const g = 0.34 + 0.8 * t; C.push(g, g, g); } if (k) { const i = n + k * 2; I.push(i - 2, i - 1, i, i, i - 1, i + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
function leaf() { // そりかえった一枚の葉
  const P = [], C = [], I = [], pr = [0.06, 0.62, 0.95, 0.8, 0.34, 0.0];
  pr.forEach((w, k) => { const t = k / 5; for (const s of [-1, 0, 1]) { P.push(w * 0.36 * s, 0.05 + 0.22 * (t - 0.5) * (t - 0.5) * 2 + Math.abs(s) * w * 0.12, t - 0.5); const g = s ? 1 : 0.72; C.push(g, g, g); } if (k) { const i = k * 3; for (const q of [0, 1]) I.push(i - 3 + q, i + q, i - 2 + q, i - 2 + q, i + q, i + 1 + q); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export class Clutter {
  constructor(scene, world) {
    this.world = world; this.x = 1e9; this.z = 1e9; this.on = true; this.group = new THREE.Group(); scene.add(this.group); this.at = { value: new THREE.Vector3() }; this.R = { value: 13 }; this.bear = { value: [new THREE.Vector3(), new THREE.Vector3()] };
    const mat = (k, wind) => patched({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }, {}, { sss: ' sssC = vec3(0.5, 0.6, 0.2); sssT = 1.1; sssK = 0.8;', vhead: 'uniform float uT; uniform vec3 uAt, uB[2]; uniform float uR;\n', vertex: `{ vec3 o_ = instanceMatrix[3].xyz; float f_ = smoothstep(uR, uR * 0.72, distance(o_.xz, uAt.xz)); transformed *= f_; ${wind ? `
      vec3 w_ = vec3(sin(uT * 1.6 + o_.x * 0.7 + o_.z * 0.4), 0.0, cos(uT * 1.3 + o_.z * 0.8)) * 0.10; for (int i = 0; i < 2; i++) { vec2 d_ = o_.xz - uB[i].xz; float l_ = length(d_); w_.xz += d_ / max(l_, 0.02) * smoothstep(0.42, 0.1, l_) * 0.9; } transformed.xz += (w_.xz * mat2(instanceMatrix[0].xz, instanceMatrix[2].xz) / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 1e-6) * length(instanceMatrix[0].xyz)) * position.y * position.y;` : ''} }`,
      normal: wind ? 'normal = normalize(mat3(viewMatrix) * normalize(vWN)); ' : '', emissive: `totalEmissiveRadiance += diffuseColor.rgb * vec3(0.9, 1.0, 0.5) * ${wind ? '0.12' : '0.03'} * uDay;` }, k);
    const mk = (g, m, cap) => { const b = m.onBeforeCompile; m.onBeforeCompile = sh => { b(sh); Object.assign(sh.uniforms, { uAt: this.at, uR: this.R, uB: this.bear }); }; const i = new THREE.InstancedMesh(g, m, cap); i.count = 0; i.frustumCulled = false; i.castShadow = false; i.receiveShadow = true; i.setColorAt(0, _c); this.group.add(i); return i; };
    this.grass = mk(tuft(), mat('kusa', true), 13000); this.leaf = mk(leaf(), mat('ha', false), 1400); this.stone = mk(new THREE.IcosahedronGeometry(0.5, 1), mat('koishi', false), 500);
    { const g = this.stone.geometry, a = new Float32Array(g.attributes.position.count * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
  }
  put(m, x, y, z, yaw, tx, tz, sx, sy, sz, col) { const i = m.count; if (i >= m.instanceMatrix.count) return; _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(tx, yaw, tz)), _s.set(sx, sy, sz)); m.setMatrixAt(i, _m); m.setColorAt(i, _c.setHex(col)); m.count = i + 1; }
  update(x, y, z, bears, quality, off) {
    this.group.visible = !off && quality !== 'low'; if (!this.group.visible) { this.x = 1e9; return; }
    this.at.value.set(x, y, z); bears.forEach((b, i) => this.bear.value[i].copy(b.group.position)); const R = this.R.value = quality === 'high' ? 15 : 11;
    if (Math.hypot(x - this.x, z - this.z) < 1.4 && this.q === quality) return; this.x = x; this.z = z; this.q = quality;
    const G = this.grass, L = this.leaf, S = this.stone, W = this.world; G.count = L.count = S.count = 0; const R1 = R + 1.5, U = 1.2, hi = quality === 'high';
    // 1.2m のます目ごとに、地面の種類を 1 回だけしらべる
    for (let i = Math.floor((x - R1) / U); i <= (x + R1) / U; i++) for (let j = Math.floor((z - R1) / U); j <= (z + R1) / U; j++) {
      const cx = (i + 0.5) * U, cz = (j + 0.5) * U, dd = Math.hypot(cx - x, cz - z); if (dd > R1 || isWater(cx, cz)) continue; const s = W.surfaceAt(cx, cz), gy = groundY(cx, cz), cl = hash2(i >> 2, j >> 2, 17);
      const n = dd < 5 ? (hi ? 72 : 44) : dd < 9 ? (hi ? 34 : 18) : hi ? 14 : 8;
      if (s === 'grass') for (let k = 0; k < n; k++) { const h = hash2(i * 64 + k, j, 3), h2 = hash2(i, j * 64 + k, 4), h3 = hash2(i * 64 + k, j * 64 + k, 5), px = (i + h) * U, pz = (j + h2) * U; if (h3 < 0.12) continue; const q = 0.05 + 0.075 * h3 * (0.5 + cl * 0.9); this.put(G, px, groundY(px, pz) - 0.01, pz, h * 40, 0, 0, q * 1.5, q * (0.7 + h2 * 0.6), q * 1.5, h3 > 0.978 ? 0xa8a058 : h2 > 0.6 ? 0x7f9a4a : 0x66863c); }
      const nl = s === 'grass' || s === 'gravel' || s === 'sand' ? 2 + (cl > 0.5 ? 3 : 0) : cl > 0.62 ? 2 : hash2(i, j, 9) < 0.2 ? 1 : 0;
      for (let k = 0; k < nl; k++) { const h = hash2(i * 8 + k, j, 21), h2 = hash2(i, j * 8 + k, 22), h3 = hash2(i + k * 31, j - k * 17, 23), px = (i + h) * U, pz = (j + h2) * U, q = 0.028 + h3 * 0.034; this.put(L, px, groundY(px, pz) + 0.004, pz, h * 50, (h2 - 0.5) * 0.4, (h3 - 0.5) * 0.4, q, q, q * 1.25, [0x8a5a2a, 0xa8742e, 0xc49a3a, 0x6e4a26, 0x7a7a34, 0x9a4a28][(h3 * 97 | 0) % 6]); }
      if (hash2(i, j, 31) < (s === 'gravel' || s === 'sand' ? 0.9 : 0.16)) { const h = hash2(i, j, 32), h2 = hash2(i, j, 33), px = (i + h) * U, pz = (j + h2) * U, q = 0.012 + h * h2 * 0.04; this.put(S, px, groundY(px, pz) + q * 0.2, pz, h * 9, h, h2, q, q * 0.66, q * 0.85, h > 0.5 ? 0x8d8a82 : 0x6f6c66); }
    }
    for (const m of [G, L, S]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
}
