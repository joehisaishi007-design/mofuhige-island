// 昔の町の舞台。物語の中で、くまのランプが光ったときに入りこむ。上空に床を作り、そのあいだ現代の町は隠す。
import * as THREE from 'three';
import { GeoBuilder } from './gfx.js';
import { rng, addCollider, removeCollider } from './field.js';

export const STAGE_Y = 900;
const S = {
  edo: { label: '江戸の町', wood: 1, tower: 1, lanterns: 1 }, edonight: { label: '江戸の夜の堀ばた', wood: 1, lanterns: 1, canal: 1, reeds: 1 }, edosnow: { label: '雪の本所', wood: 1, snow: 1, walls: 1, lanterns: 1 },
  edofire: { label: '1657年 浅草橋', wood: 1, fire: 1, gate: 1, tower: 1, carts: 1 }, edoruin: { label: '焼けあとの江戸', wood: 1, ruin: 0.75, keep: 1 },
  meijisea: { label: '1870年 高輪の海', wood: 1, sea: 1, boats: 1 }, meijirail: { label: '1872年 高輪の海', wood: 1, sea: 1, boats: 1, rail: 1 },
  taisho: { label: '1923年 下町', wood: 1, brick: 1, poles: 1 }, taishoruin: { label: '1923年 震災のあと', wood: 1, ruin: 0.55, poles: 1, well: 1 },
  showafire: { label: '1945年3月10日', wood: 1, fire: 1, poles: 1, ruin: 0.25 }, showaruin: { label: '1945年 夜明け', wood: 1, ruin: 0.95, poles: 1, school: 1, canal: 1 },
  showa: { label: '昭和の町', wood: 1, brick: 1, poles: 1, signs: 1 }, showadark: { label: '戦争のころの町', wood: 1, brick: 1, poles: 1, dim: 1 },
};
export function buildPast(id, world, ox, oz) {
  const o = S[id] || S.edo, R = rng([...id].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) >>> 0), Y = STAGE_Y, group = new THREE.Group(), lamps = [], disposers = [], NS = world.T.facadeRows;
  const pb = new GeoBuilder(), fb = new GeoBuilder(true), rb = new GeoBuilder(), gb = new GeoBuilder();
  const soil = o.snow ? 0xe4e9ef : o.ruin > 0.5 ? 0x4b443c : /showa|taisho/.test(id) ? 0x7d7568 : 0x9a8462, y = Y;
  gb.box(400, 0.4, 400, ox, y - 0.2, oz, soil);
  // 道のわだちと、小石・板きれ
  for (let i = 0; i < 140; i++) { const x = ox + (R() - 0.5) * 22, z = oz + (R() - 0.5) * 60, q = 0.015 + R() * R() * 0.06; pb.box(q * 2, q * 0.6, q * 1.5, x, y + q * 0.2, z, o.snow ? 0xf2f5f8 : 0x7a6c54, R() * 3); }
  /** 町家 1 軒: x の向き dir へ正面を向ける */
  const house = (cx, cz, w, d, floors, dir, style, burnt) => {
    const h = floors * 3 + 0.5, x0 = cx - d / 2, x1 = cx + d / 2, z0 = cz - w / 2, z1 = cz + w / 2, front = dir > 0 ? x1 : x0, tint = style === 4 ? [0xffffff, 0xe6d6c4, 0xd6c8b4][R() * 3 | 0] : 0xffffff;
    if (burnt) { // 焼けのこった柱と瓦の山
      for (let k = 0; k < 7; k++) { const hh = 0.6 + R() * 2.6; pb.box(0.18, hh, 0.18, x0 + R() * d, y + hh / 2, z0 + R() * w, 0x17130f, R(), (R() - 0.5) * 0.3, (R() - 0.5) * 0.3); }
      for (let k = 0; k < 16; k++) { const q = 0.2 + R() * 0.6; pb.box(q * 2, q * 0.5, q, x0 + R() * d, y + q * 0.2, z0 + R() * w, [0x3a342e, 0x5a5048, 0x2a2622, 0x6b5a4a][R() * 4 | 0], R() * 3, R() * 0.4, R() * 0.4); }
      for (let k = 0; k < 3; k++) pb.box(0.14, 0.14, 2 + R() * 2.5, cx + (R() - 0.5) * d, y + 0.4 + R() * 0.6, cz + (R() - 0.5) * w, 0x1a1512, R() * 3, (R() - 0.5) * 0.7); return;
    }
    const e = 0.002, v1 = 1 - style / NS - e, v0 = 1 - (style + Math.min(4, floors) / 4) / NS + e, u = (R() * 8 | 0) / 8, W = (a, b) => fb.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], tint, [u, v0, u + Math.hypot(a[0] - b[0], a[1] - b[1]) / 20, v1]);
    W([x1, z1], [x1, z0]); W([x0, z0], [x0, z1]); W([x0, z1], [x1, z1]); W([x1, z0], [x0, z0]);
    rb.gable(w + 0.9, d * 0.27, d + 1.2, cx, y + h, cz, o.snow ? 0xe8edf2 : [0x3f4347, 0x4a4f55, 0x4d463e][R() * 3 | 0], Math.PI / 2, style === 4 ? 0x5a4636 : 0xb8a88c);
    // 庇、格子、のれん、縁台、たる
    rb.box(1.3, 0.08, w, front + dir * 0.55, y + 2.65, cz, o.snow ? 0xe8edf2 : 0x3f4347, 0, 0, -dir * 0.28); const fx = front + dir * 0.09;
    for (let k = 0; k < w / 0.22; k++) if ((k * 0.22) % w > w * 0.42) pb.box(0.06, 2.1, 0.07, fx, y + 1.15, z0 + 0.2 + k * 0.22, 0x2e2118); pb.box(0.1, 0.14, w, fx, y + 2.3, cz, 0x2a1e15); pb.box(0.14, 0.22, w, fx, y + 0.11, cz, 0x4a3b2c);
    if (!o.dim && R() < 0.7) { const c = [0x23395d, 0x7a2430, 0x3a5a4a, 0x5a4a30, 0x2a2a2e][R() * 5 | 0], ww = w * 0.36; for (let k = 0; k < 3; k++) pb.box(0.03, 0.85, ww / 3 - 0.04, fx + dir * 0.08, y + 1.85, z0 + 0.35 + ww * (k + 0.5) / 3, c, 0, 0, dir * 0.08); }
    if (R() < 0.45) { pb.box(0.6, 0.07, 1.5, front + dir * 1.0, y + 0.42, cz + w * 0.18, 0x8a6a45); for (const s of [-0.6, 0.6]) pb.box(0.5, 0.4, 0.07, front + dir * 1.0, y + 0.2, cz + w * 0.18 + s, 0x6a4f34); }
    if (R() < 0.5) { pb.cyl(0.34, 0.3, 0.75, front + dir * 0.7, y + 0.38, z1 - 0.6, 0x9a7850, 12); for (const q of [0.2, 0.58]) pb.cyl(0.355, 0.345, 0.05, front + dir * 0.7, y + q, z1 - 0.6, 0x5a4528, 12); }
    if (o.lanterns && R() < 0.5) { const lz = cz + w * 0.3; pb.cyl(0.16, 0.16, 0.42, front + dir * 0.9, y + 2.1, lz, 0xf4e2b8, 10); pb.cyl(0.1, 0.1, 0.05, front + dir * 0.9, y + 2.34, lz, 0x1a1512, 8); lamps.push([front + dir * 1.1, y + 2, lz, 0xffb45e, 0.5]); }
    if (o.signs && R() < 0.8) { const c = [0xc23a2e, 0x2f5d9a, 0xe0a92e, 0x2c7a56][R() * 4 | 0]; pb.box(0.12, 0.7, w * 0.7, front + dir * 0.2, y + 3.2, cz, c); pb.box(0.14, 0.4, w * 0.5, front + dir * 0.22, y + 3.2, cz, 0xf4efe0); lamps.push([front + dir * 1.6, y + 3, cz, 0xffd08a, 0.5]); }
    if (o.dim) for (let k = 0; k < 2; k++) { pb.box(0.03, 0.05, 1.0, fx + dir * 0.02, y + 4.4, cz + (k - 0.5) * w * 0.5, 0xeae4d4, 0, 0.75); pb.box(0.03, 0.05, 1.0, fx + dir * 0.02, y + 4.4, cz + (k - 0.5) * w * 0.5, 0xeae4d4, 0, -0.75); }
  };
  for (const side of [-1, 1]) { if (o.sea && side > 0) continue; for (let row = 0; row < 3; row++) { let z = oz + 34; while (z > oz - 62) { const w = 4.6 + R() * 3.4; const d = 7 + R() * 3, fl = R() < 0.6 ? 2 : 1, br = o.brick && R() < 0.3 && row === 0; if (R() > 0.05) house(ox + side * (11.4 + d / 2 + row * 13), z - w / 2, w, d, br ? 3 : fl, -side, br ? 6 : (id.startsWith('showa') && R() < 0.4 ? 5 : 4), R() < (o.ruin || 0)); z -= w + 0.35 + R() * 0.5; } } }
  // 通りの突きあたり
  if (o.gate) { const z = oz - 19; for (const s of [-1, 1]) { pb.box(0.9, 5.6, 0.9, ox + s * 3.6, y + 2.8, z, 0x2f2219); pb.box(5.6, 3.4, 0.7, ox + s * 7, y + 1.7, z, 0xd8cdb8); pb.box(5.8, 0.9, 0.9, ox + s * 7, y + 0.45, z, 0x5f5b54); rb.gable(6, 0.7, 1.7, ox + s * 7, y + 3.4, z, 0x3f4347, 0); pb.box(3.1, 4.4, 0.22, ox + s * 1.6, y + 2.2, z, 0x4a3524); for (let k = 0; k < 4; k++) pb.box(3.0, 0.12, 0.3, ox + s * 1.6, y + 0.6 + k * 1.1, z, 0x1f1a16); } pb.box(6.6, 0.32, 0.36, ox, y + 2.0, z + 0.25, 0x3a2a1c); pb.box(9.4, 0.7, 1.0, ox, y + 5.2, z, 0x2f2219); rb.gable(10.6, 1.9, 4.4, ox, y + 5.6, z, 0x3f4347, 0); }
  if (o.tower) { const x = ox + 9.2, z = oz - 26; for (const a of [-1, 1]) for (const b of [-1, 1]) pb.box(0.2, 11, 0.2, x + a * 1.1, y + 5.5, z + b * 1.1, 0x4a3524, 0, b * -0.05, a * 0.05); for (let k = 0; k < 5; k++) pb.box(2.5 - k * 0.12, 0.12, 2.5 - k * 0.12, x, y + 2 + k * 2.1, z, 0x5a4330); rb.hip(3.2, 1.2, 3.2, x, y + 11.6, z, 0x3f4347, 0, 0.1); pb.cyl(0.22, 0.28, 0.5, x, y + 11, z, 0x5f6a4c, 10); }
  if (o.carts) for (let k = 0; k < 4; k++) { const x = ox - 8 + k * 1.2, z = oz + 6 + k * 2.4; pb.box(1.3, 0.12, 2.6, x, y + 0.75, z, 0x6a4f34, 0.3); for (const s of [-1, 1]) pb.cyl(0.55, 0.55, 0.1, x + s * 0.75, y + 0.55, z, 0x3a2a1c, 14, 0, 0.3, Math.PI / 2); pb.box(0.9, 0.8, 0.8, x, y + 1.2, z - 0.5, 0x7a4a30, 0.3); pb.box(1.0, 0.5, 0.9, x + 0.1, y + 1.05, z + 0.5, 0x3a5a7a, 0.4); pb.cyl(0.3, 0.3, 0.9, x, y + 1.75, z + 0.2, 0xd8cfb8, 10, 0, 0.3, Math.PI / 2); }
  if (o.poles) for (let k = 0; k < 7; k++) for (const s of [-1, 1]) { const x = ox + s * 9.8, z = oz + 26 - k * 13; pb.cyl(0.11, 0.16, 8.4, x, y + 4.2, z, 0x4a3b2e, 8, 0, 0, (o.ruin || 0) > 0.5 ? (R() - 0.5) * 0.35 : 0); for (const h of [7.4, 6.8]) { pb.box(1.7, 0.12, 0.12, x, y + h, z, 0x3e3126); for (const q of [-0.7, 0, 0.7]) pb.cyl(0.05, 0.06, 0.14, x + q, y + h + 0.13, z, 0xe8e6de, 6); } if ((o.ruin || 0) < 0.5) for (const q of [-0.7, 0, 0.7]) pb.box(0.03, 0.03, 13, x + q, y + 7.5, z - 6.5, 0x1a1a1a); if (!o.dim && !o.ruin && k % 2 === 0) { pb.box(0.7, 0.05, 0.05, x - s * 0.35, y + 4.6, z, 0x3e3126); pb.cone(0.24, 0.2, x - s * 0.7, y + 4.5, z, 0xe8e6de, 10); lamps.push([x - s * 0.8, y + 4.3, z, 0xffc070, 0.7]); } }
  if (o.canal || o.sea) { const sea = o.sea, w = sea ? 170 : 9, cx = sea ? ox + 14 + w / 2 : ox, cz = sea ? oz - 10 : oz - 21; const g = new THREE.PlaneGeometry(w, sea ? 320 : 7); g.rotateX(-Math.PI / 2); const m = new THREE.MeshStandardMaterial({ color: sea ? 0x35606c : 0x2a3a3c, roughness: 0.12, metalness: 0.2, bumpMap: null }); const ws = new THREE.Mesh(sea ? g : new THREE.PlaneGeometry(200, 9).rotateX(-Math.PI / 2), m); ws.position.set(cx, y + 0.06, cz); ws.receiveShadow = true; group.add(ws); disposers.push(() => { ws.geometry.dispose(); m.dispose(); });
    if (!sea) for (const s of [-1, 1]) pb.box(200, 0.6, 0.5, ox, y + 0.2, cz + s * 4.6, 0x77736a);
    else for (let k = 0; k < 90; k++) { const q = 0.4 + R() * 0.6; pb.blob(q, ox + 13.4 + R() * 1.6, y + 0.05, oz + 30 - k * 1.1, 0x6f6b62, 0, 1, 0.6, 1, R() * 3); } }
  if (o.reeds) for (let k = 0; k < 260; k++) { const h = 0.7 + R() * 1.1, x = ox + 2 + R() * 9, z = oz - 7.5 - R() * 7; pb.box(0.03, h, 0.03, x, y + h / 2, z, [0x6a7a3e, 0x8a8a4a, 0x55682f][R() * 3 | 0], R() * 3, (R() - 0.5) * 0.4, (R() - 0.5) * 0.4); }
  if (o.boats) for (let k = 0; k < 6; k++) { const x = ox + 22 + R() * 45, z = oz + 14 - k * 11; pb.box(1.2, 0.5, 5.4, x, y + 0.25, z, 0x6a5238, R() - 0.5); pb.cyl(0.06, 0.08, 4.6, x, y + 2.5, z, 0x5a4330, 6); if (k % 2) pb.box(0.05, 2.8, 2.2, x, y + 3, z, 0xe8e0cc, 0.5); }
  let train = null;
  if (o.rail) { const x = ox + 36; pb.box(6, 1.7, 300, x, y + 0.85, oz - 10, 0x8a8478); for (let k = 0; k < 60; k++) for (const s of [-1, 1]) for (let q = 0; q < 2; q++) pb.box(0.3, 0.75, 4.7, x + s * (3.15 - q * 0.12), y + 0.4 + q * 0.78, oz + 130 - k * 4.9 + q * 2, [0x9a9488, 0x7f7a70, 0xaaa396][R() * 3 | 0]); for (let k = 0; k < 190; k++) pb.box(2.2, 0.12, 0.25, x, y + 1.76, oz + 130 - k * 1.5, 0x4a3a2a); for (const s of [-0.55, 0.55]) pb.box(0.09, 0.14, 300, x + s, y + 1.88, oz - 10, 0x8d9296);
    const tb = new GeoBuilder(); tb.cyl(0.55, 0.55, 3.2, 0, 1.55, 2.2, 0x1c2a22, 18, Math.PI / 2); tb.cyl(0.16, 0.2, 1.1, 0, 2.5, 3.4, 0x15181a, 12); tb.cyl(0.26, 0.2, 0.2, 0, 3.05, 3.4, 0x15181a, 12); tb.sphere(0.32, 0, 2.1, 2.1, 0xb08a3a, 12); tb.box(1.7, 1.9, 1.6, 0, 1.7, -0.1, 0x1c2a22); tb.box(1.9, 0.1, 1.9, 0, 2.7, -0.1, 0x15181a); tb.box(1.7, 0.2, 5, 0, 0.8, 1.4, 0x8a2a20); for (const z of [0.2, 1.7, 3.1]) for (const s of [-1, 1]) tb.cyl(0.5, 0.5, 0.1, s * 0.62, 0.5, z, 0x26282a, 16, 0, 0, Math.PI / 2);
    for (let c = 0; c < 5; c++) { const z = -4 - c * 5.6; tb.box(1.9, 0.2, 5.1, 0, 0.75, z, 0x26201a); tb.box(1.9, 1.7, 5, 0, 1.7, z, c < 1 ? 0xd8d0b8 : 0x6a3420); tb.box(2.1, 0.12, 5.2, 0, 2.62, z, 0x3a3630); for (let k = 0; k < 5; k++) for (const s of [-1, 1]) tb.box(0.03, 0.7, 0.6, s * 0.96, 2.0, z - 1.9 + k * 0.95, 0x20303a); for (const q of [-1.6, 1.6]) for (const s of [-1, 1]) tb.cyl(0.38, 0.38, 0.1, s * 0.62, 0.4, z + q, 0x26282a, 14, 0, 0, Math.PI / 2); }
    train = new THREE.Mesh(tb.build(), world.mat.plain); train.position.set(x, y + 1.9, oz - 120); train.castShadow = true; group.add(train); disposers.push(() => train.geometry.dispose()); }
  if (o.well) { const x = ox, z = oz - 15.2; for (const s of [-1, 1]) { pb.box(1.5, 0.75, 0.14, x, y + 0.37, z + s * 0.7, 0x7a6248); pb.box(0.14, 0.75, 1.5, x + s * 0.7, y + 0.37, z, 0x7a6248); pb.box(0.12, 2.3, 0.12, x + s * 0.7, y + 1.15, z, 0x4a3828); } rb.gable(2.2, 0.5, 1.8, x, y + 2.3, z, 0x4d463e, 0); pb.cyl(0.18, 0.15, 0.3, x + 1.1, y + 0.15, z + 0.8, 0x8a6a45, 10); }
  if (o.school) for (const s of [-1, 1]) { pb.box(0.7, 2.3, 0.7, ox - 7.4 + s * 1.5, y + 1.15, oz - 8.6, 0xa8a49a); pb.box(0.85, 0.15, 0.85, ox - 7.4 + s * 1.5, y + 2.37, oz - 8.6, 0x8d897f); }
  if (o.keep) { const z = oz - 60; for (let k = 0; k < 5; k++) pb.box(24 - k * 1.1, 2, 20 - k * 1.1, ox - 4, y + 1 + k * 2, z, 0xb5b0a2); }
  const add = (b, m) => { if (b.empty) return; const q = new THREE.Mesh(b.build(), m); q.castShadow = b !== gb; q.receiveShadow = true; q.frustumCulled = false; group.add(q); disposers.push(() => q.geometry.dispose()); };
  add(gb, world.mat.plain); add(pb, world.mat.plain); add(fb, world.mat.facade); add(rb, world.mat.roof);
  // 炎・火の粉・煙
  let fire = null;
  if (o.fire || o.ruin > 0.5) {
    const n = o.fire ? 520 : 70, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 2, 0, -1, 2, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(n * 4), b = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const kind = !o.fire ? 1 : i < 260 ? 0 : i < 380 ? 1 : 2, s = R() < 0.5 ? -1 : 1; a.set(kind === 2 ? [ox + (R() - 0.5) * 34, y + R() * 9, oz + (R() - 0.5) * 60, R()] : [ox + s * (12.5 + R() * 26), y + (o.fire ? 2 + R() * 5 : 0.3), oz + 30 - R() * 90, R()], i * 4); b.set([kind, kind === 0 ? 1.0 + R() * 2.4 : kind === 1 ? (o.fire ? 4 + R() * 7 : 1.5 + R() * 2) : 0.035 + R() * 0.05], i * 2); }
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(b, 2)); g.instanceCount = n;
    fire = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 } }, vertexShader: `attribute vec4 aP; attribute vec2 aK; uniform float t; varying vec2 vU; varying float vL, vK, vS; void main(){ vU = uv; vK = aK.x; vS = aP.w; float sp = aK.x < 0.5 ? 0.9 : aK.x < 1.5 ? 0.10 : 0.35; vL = fract(t * sp + aP.w); vec3 c = aP.xyz; float s = aK.y;
        if (aK.x > 1.5) { c += vec3(sin(t * 1.3 + aP.w * 40.0) * 1.5 + vL * 9.0, vL * 5.0, cos(t + aP.w * 30.0)); } else if (aK.x > 0.5) { c += vec3(vL * 12.0, vL * 22.0, 0.0); s *= 0.5 + vL * 1.8; } else { c.y += vL * 0.8; s *= 0.7 + 0.5 * sin(vL * 3.14); }
        vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += position.xy * s * vec2(0.6, aK.x > 1.5 ? 0.6 : 1.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float t; varying vec2 vU; varying float vL, vK, vS; float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ vec2 p = vU * 2.0 - 1.0; if (vK > 1.5) { gl_FragColor = vec4(vec3(5.0, 1.9, 0.5) * (1.0 - vL), step(length(p), 0.8)); return; }
          if (vK > 0.5) { float d = 1.0 - length(p); float a = smoothstep(0.0, 0.7, d + n(vU * 4.0 + vS * 20.0) * 0.5 - 0.25) * 0.42 * (1.0 - vL) * smoothstep(0.0, 0.1, vL); gl_FragColor = vec4(mix(vec3(0.30, 0.13, 0.06) * ${o.fire ? '1.0' : '0.3'}, vec3(0.05), min(1.0, vL * 2.0)), a); return; }
          float q = n(vec2(vU.x * 3.0 + vS * 30.0, vU.y * 3.0 - t * 2.6)) * 0.7 + n(vec2(vU.x * 7.0, vU.y * 6.0 - t * 4.0 + vS * 9.0)) * 0.3; float f = smoothstep(0.15, 0.75, q * 1.2 + (1.0 - vU.y) * 0.75 - abs(p.x) * (0.7 + vU.y) - vU.y * 0.35); gl_FragColor = vec4(mix(vec3(2.2, 0.35, 0.03), vec3(3.6, 2.0, 0.5), f * (1.0 - vU.y)), f * 0.85); }` });
    const m = new THREE.Mesh(g, fire); m.frustumCulled = false; m.renderOrder = 5; group.add(m); disposers.push(() => { g.dispose(); fire.dispose(); });
    if (o.fire) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) lamps.unshift([ox + s * 11, y + 3.5, oz + 2 - k * 11, 0xff7a2a, 1.6]);
  }
  // かがり火・あんどん（暗い夜の場面）
  if (/taishoruin|edonight|showadark/.test(id)) for (const [dx, dz] of [[-7.5, -4], [7.5, -9], [-6.5, -15]]) lamps.push([ox + dx, y + 2.2, oz + dz, 0xffa050, o.dim ? 0.5 : 0.95]);
  const slab = addCollider({ x: ox, z: oz, hw: 60, hd: 60, rot: 0, y0: y - 1, y1: y, mat: 'soil', stage: true });
  let t = 0;
  // 通りを行く人: [見た目, 人数, 速さ]
  const crowd = o.fire ? [id === 'edofire' ? ['kimono'] : ['casual', 'worker', 'elder', 'kid'], 26, 3.4] : id === 'showaruin' ? [['casual', 'worker', 'elder'], 5, 0.5] : id === 'taishoruin' ? [['casual', 'worker', 'kimono'], 8, 0.8] : id === 'edosnow' || id === 'edonight' ? [['kimono'], 4, 1.0] : /^edo|^meiji/.test(id) ? [['kimono', 'kimono', 'kimono', 'monk'], o.ruin ? 10 : 18, 1.1] : [['casual', 'office', 'kimono', 'worker', 'student', 'elder'], 16, 1.2];
  return { id, o, group, lamps, crowd, ox, oz, y, tint: o.fire ? 0xff7030 : 0, fog: o.fire ? [6, 75] : o.sea ? [60, 420] : [22, 130], bounds: o.sea ? [-9.5, 11.5, -26, 16] : [-9.5, 9.5, o.gate ? -17.4 : -19, 16],
    update(dt) { t += dt; if (fire) fire.uniforms.t.value = t; if (train) { train.position.z = oz - 120 + (t * 7) % 260; } if (o.fire) for (const l of lamps) if (l[4] > 1) l[4] = 1.3 + Math.sin(t * 9 + l[2]) * 0.2 + Math.sin(t * 23 + l[0]) * 0.15; },
    dispose() { removeCollider(slab); for (const d of disposers) d(); } };
}
