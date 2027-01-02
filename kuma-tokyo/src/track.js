// 地上を走る線路。じゃりの床・まくらぎ・レールを立体で作る（高架の線路は viaduct.js）
import * as THREE from 'three';
import { groundY, roadNear, isWater } from './field.js';
import { rails, streetNear, linesIn } from './real.js';
import { GeoBuilder } from './gfx.js';

const BED = 0x857f73, TIE = 0x918d84, HEAD = 0xaab0b4, WEB = 0x6f5444, CH = 128, TOP = 0.115, _s = {}, _q = {};
let tie = null;
/** まくらぎ 1 本: 上の面と、長いほうの横 2 面。端の面は、じゃりに埋もれる */
function tieGeo() {
  if (tie) return tie; const b = new GeoBuilder(), w = 1.05, d = 0.115, t = 0.035, y = -0.03;
  b.quad([-w, t, d - 0.015], [w, t, d - 0.015], [w, t, -d + 0.015], [-w, t, -d + 0.015], TIE);
  b.quad([-w, y, d], [w, y, d], [w, t, d - 0.015], [-w, t, d - 0.015], TIE); b.quad([w, y, -d], [-w, y, -d], [-w, t, -d + 0.015], [w, t, -d + 0.015], TIE);
  return tie = b.build();
}
/** 線路を置ける所か（踏切・水の上は、地面に描いた線だけにする） */
export const clear = (x, z) => { if (isWater(x, z)) return false; roadNear(x, z, _s); if (_s.o && _s.d < _s.o.half + 0.6) return false; streetNear(x, z, _q, 4); return !(_q.i >= 0 && _q.e < 0.3); };

/** 地上の線路から r m 以内か */
export function onTrack(idx, x, z, r, but = -1) {
  for (const i of linesIn(idx, x - r, z - r, x + r, z + r)) { if (rails.k[i] || i === but) continue; for (let q = rails.o[i]; q < rails.o[i + 1] - 1; q++) { const ax = rails.pt[q * 2], az = rails.pt[q * 2 + 1], vx = rails.pt[q * 2 + 2] - ax, vz = rails.pt[q * 2 + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1))); if (Math.hypot(x - ax - vx * t, z - az - vz * t) < r) return true; } }
  return false;
}
/** 区画の中の線路を作る。戻り値は、まくらぎのメッシュ（なければ null） */
export function buildTracks(ch, pb, idx, mat) {
  const M = [], m4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), x1 = ch.x0 + CH, z1 = ch.z0 + CH;
  for (const i of linesIn(idx, ch.x0, ch.z0, x1, z1)) {
    if (rails.k[i]) continue; let ph = 0;
    for (let q = rails.o[i]; q < rails.o[i + 1] - 1; q++) {
      const ax = rails.pt[q * 2], az = rails.pt[q * 2 + 1], vx = rails.pt[q * 2 + 2] - ax, vz = rails.pt[q * 2 + 3] - az, L = Math.hypot(vx, vz); if (L < 0.05) continue;
      const dx = vx / L, dz = vz / L, n = Math.max(1, Math.ceil(L / 6)), P = (u, o, h) => { const x = ax + dx * u, z = az + dz * u; return [x - dz * o, groundY(x, z) + h, z + dx * o]; };
      for (let k = 0; k < n; k++) {
        const a = L * k / n, b = L * (k + 1) / n, c = (a + b) / 2, mx = ax + dx * c, mz = az + dz * c;
        if (mx < ch.x0 || mx >= x1 || mz < ch.z0 || mz >= z1 || !clear(mx, mz) || !clear(ax + dx * a, az + dz * a) || !clear(ax + dx * b, az + dz * b)) continue;
        const strip = (o0, h0, o1, h1, col) => pb.quad(P(a, o1, h1), P(a, o0, h0), P(b, o0, h0), P(b, o1, h1), col);
        strip(1.45, 0.018, -1.45, 0.018, BED); strip(1.95, -0.03, 1.45, 0.018, BED); strip(-1.45, 0.018, -1.95, -0.03, BED);
        for (const s of [-0.5335, 0.5335]) { strip(s + 0.033, TOP, s - 0.033, TOP, HEAD); strip(s + 0.06, 0.03, s + 0.033, TOP, WEB); strip(s - 0.033, TOP, s - 0.06, 0.03, WEB); }
        for (let u = a + (0.62 - (ph + a) % 0.62) % 0.62; u < b; u += 0.62) { const p = P(u, 0, 0), g = P(u + 0.3, 0, 0); X.set(dz, 0, -dx); Z.set(dx, (g[1] - p[1]) / 0.3, dz).normalize(); Y.crossVectors(Z, X); m4.makeBasis(X, Y, Z).setPosition(p[0], p[1], p[2]); M.push(...m4.elements); }
      }
      ph = (ph + L) % 0.62;
    }
  }
  if (!M.length) return null; const im = new THREE.InstancedMesh(tieGeo(), mat, M.length / 16); im.instanceMatrix.array.set(M); im.receiveShadow = true; im.userData.keep = true; im.computeBoundingSphere(); return im;
}
