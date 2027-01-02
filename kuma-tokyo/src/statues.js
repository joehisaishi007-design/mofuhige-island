// 彫った像。形は dev/statues.py が作る assets/statues.bin（外の素材は使っていない）
import * as THREE from 'three';
let H = null, D = null, base = 0;
/** 圧縮されたままのデータを受け取る */
export async function readStatues(buf) {
  const u = new Uint8Array(buf); if (u[0] === 0x1f && u[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true); H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); D = buf; base = 4 + n;
}
export const hasStatue = id => !!(H && H[id]);
const _c = new THREE.Color(), _p = new THREE.Color(), _d = new THREE.Color();
/** 像の点を取り出す。くぼみは暗く、青銅ではくぼみと上向きの面に緑青、角は地金が光る */
export function statueRaw(id, color, metal) {
  const h = H[id], o = base + h.o, q = new Uint16Array(D.slice(o, o + h.v * 6)), r = new Int8Array(D, o + h.v * 6, h.v * 4), a = new Uint8Array(D, o + h.v * 6, h.v * 4), idx = new Uint16Array(D.slice(o + h.v * 10, o + h.v * 10 + h.f * 6));
  const pos = new Float32Array(h.v * 3), nor = new Float32Array(h.v * 3), col = new Float32Array(h.v * 3); _c.set(color); _p.set(metal ? 0x5f8a78 : 0x565a44);
  for (let i = 0; i < h.v; i++) {
    const x = pos[i * 3] = h.lo[0] + q[i * 3] * h.s, y = pos[i * 3 + 1] = h.lo[1] + q[i * 3 + 1] * h.s, z = pos[i * 3 + 2] = h.lo[2] + q[i * 3 + 2] * h.s; for (let k = 0; k < 3; k++) nor[i * 3 + k] = r[i * 4 + k] / 127;
    const ao = a[i * 4 + 3] / 255, up = nor[i * 3 + 1], w = 0.5 + 0.5 * Math.sin(x * 7 + 2 * Math.sin(z * 5 + y * 3)) * Math.sin(y * 6 + 1.7 * Math.sin(x * 9)), cav = Math.max(0, Math.min(1, (0.62 - ao) * 2.4)), pat = Math.min(1, metal ? cav * 0.55 + Math.max(0, up) * w * 0.55 + w * w * 0.12 : cav * 0.5 + Math.max(0, up) * w * 0.35), sh = (0.3 + 0.7 * ao) * (metal ? 0.92 + 0.5 * Math.max(0, ao - 0.86) * 5 * 0.3 : 0.9 + 0.2 * w);
    _d.copy(_c).lerp(_p, pat).multiplyScalar(sh); col[i * 3] = _d.r; col[i * 3 + 1] = _d.g; col[i * 3 + 2] = _d.b;
  }
  return { pos, nor, col, idx };
}
export function statueGeo(id, color, metal) { const r = statueRaw(id, color, metal), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(r.col, 3)); g.setIndex(new THREE.BufferAttribute(r.idx, 1)); return g; }
