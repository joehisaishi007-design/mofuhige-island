// 高い建物（60m 以上）の、実際の立体（PLATEAU LOD2）。1km ごとにまとめ、近くは立体、遠くは輪郭だけの形で見せる。
import * as THREE from 'three';
import { baseHeight } from './field.js';
const TR = 600;
/** 外観を決めてある棟。255=石の百貨店 254=白い格子（surface.js の towerMaterial） */
const FACE = { 266060: 255, 266022: 254 };
/** ガラスの壁の棟（ファイルの順に 1 ビットずつ）。dev/city/glass.py が、空から撮った色から決める */
const GLASS = Uint8Array.from(atob('AAAAAAoAAACAAAAAAAAAAAAAAAAAAAAAAAAAACAAzgAENAAIAM4AgBCABQADAABIAAAMAAAMAAACAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAADAAEAAABAQAAABAEAAgwAAACAbgEMCAEAAkAAAAAAABAAAACQAIABAAAAAMAAgACAAAAAAAgAACAAAAiACAACAAIAAAAAGQAAAAAAEAABAAAAAAAAQIAACAAAEEhACwAAAA=='), c => c.charCodeAt(0));
/** 手作りの模型と入れかわる棟を外す判定 */
export class Towers {
  constructor(buf, mat, group, taken) {
    this.cells = new Map(); this.group = group; this.mat = mat; this.live = new Map(); this.taken = taken; if (!buf) return;
    const dv = new DataView(buf), n = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), at = k => 8 + n + H.sec[k][0], len = k => H.sec[k][1];
    const id = new Uint32Array(buf, at('id'), H.n), nv = new Uint32Array(buf, at('nv'), H.n), nf = new Uint32Array(buf, at('nf'), H.n), c = new Float32Array(buf, at('c'), H.n * 2), L = len('v0') / 2;
    const un = (k, T, m) => { const b = new Uint8Array(buf, at(k), m * 2), o = new T(m); let v = 0; for (let i = 0; i < m; i++) { v = v + (b[i] | b[i + m] << 8) & 65535; o[i] = v; } return o; };
    this.v = [0, 1, 2].map(i => un('v' + i, Int16Array, L)); this.u = [0, 1].map(i => un('u' + i, Uint16Array, L)); this.f = un('f', Uint16Array, len('f') / 2);
    globalThis.KUMA_CITY.tw = null; let vo = 0, fo = 0; for (let i = 0; i < H.n; i++) { const t = { id: id[i], gl: GLASS[i >> 3] >> (i & 7) & 1, x: c[i * 2], z: c[i * 2 + 1], vo, nv: nv[i], fo, nf: nf[i] * 3 }; vo += nv[i]; fo += nf[i] * 3; const k = Math.floor(t.x / TR) + '_' + Math.floor(t.z / TR); let l = this.cells.get(k); if (!l) this.cells.set(k, l = []); l.push(t); }
  }
  build(list) {
    list = list.filter(t => !this.taken(t.x, t.z)); let V = 0, F = 0; for (const t of list) { V += t.nv; F += t.nf; } if (!F) return null;
    const pos = new Float32Array(V * 3), nor = new Int8Array(V * 3), uv = new Uint16Array(V * 2), hg = new Float32Array(V), sd = new Uint8Array(V), idx = new Uint32Array(F); let o = 0, q = 0; const [vx, vy, vz] = this.v;
    for (const t of list) {
      const y0 = baseHeight(t.x, t.z);
      const kd = Math.abs(Math.round(t.x * 7.3 + t.z * 3.1)) * 2654435761 % 250, sp = FACE[t.id]; // 棟ごとの種（外壁の材質と窓割り）。いちばん下のビットは、ガラスの壁か
      for (let i = 0; i < t.nv; i++) { sd[o + i] = sp || (kd & 254 | t.gl); const s = t.vo + i, d = o + i, y = vy[s] / 20; pos[d * 3] = t.x + vx[s] / 20; pos[d * 3 + 1] = y0 + (y < 0.6 ? y - 3 : y); pos[d * 3 + 2] = t.z + vz[s] / 20; uv[d * 2] = this.u[0][s]; uv[d * 2 + 1] = 65535 - this.u[1][s]; hg[d] = y; }
      for (let i = 0; i < t.nf; i += 3) { const a = this.f[t.fo + i] + o, b = this.f[t.fo + i + 1] + o, e = this.f[t.fo + i + 2] + o, A = a * 3, B = b * 3, E = e * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], wx = pos[E] - pos[A], wy = pos[E + 1] - pos[A + 1], wz = pos[E + 2] - pos[A + 2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx *= 127 / l; ny *= 127 / l; nz *= 127 / l; idx[q++] = a; idx[q++] = b; idx[q++] = e; for (const k of [A, B, E]) { nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz; } }
      o += t.nv;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('aH', new THREE.BufferAttribute(hg, 1)); g.setAttribute('aB', new THREE.BufferAttribute(sd, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
  }
  update(px, pz, far) {
    const want = new Set(), r = Math.ceil(far / TR), cx = Math.floor(px / TR), cz = Math.floor(pz / TR);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const dx = Math.max(0, Math.abs((cx + i + 0.5) * TR - px) - TR / 2), dz = Math.max(0, Math.abs((cz + j + 0.5) * TR - pz) - TR / 2), k = (cx + i) + '_' + (cz + j); if (dx * dx + dz * dz < far * far && this.cells.has(k)) want.add(k); }
    for (const [k, m] of this.live) if (!want.has(k)) { if (m) { this.group.remove(m); m.geometry.dispose(); } this.live.delete(k); }
    let left = 1; const dk = k => { const [i, j] = k.split('_'); return Math.hypot((+i + 0.5) * TR - px, (+j + 0.5) * TR - pz); }, miss = [...want].filter(k => !this.live.has(k)); if (miss.length > 1) miss.sort((a, b) => dk(a) - dk(b)); for (const k of miss) if (!this.live.has(k) && left-- > 0) { const g = this.build(this.cells.get(k)); if (!g) { this.live.set(k, null); continue; } const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; m.name = 'tower'; this.group.add(m); this.live.set(k, m); }
  }
}
