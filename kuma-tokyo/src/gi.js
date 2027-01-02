// 太陽の照り返し（グローバルイルミネーション）: 太陽の側から町を写し、明るく照らされた面の一つずつを小さな光源とみなして、
// 立体の格子（80×25×80m）に「どの向きから、どれだけ光がとどくか」をためる。画面の外の壁や地面からの照り返しもとどく
import * as THREE from 'three';
import { FullScreenQuad } from '../lib/addons/postprocessing/Pass.js';
import { SAFE } from './safe.js';
export const NX = 32, NY = 10, CELL = 2.5, R = 52;
const _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
/** 格子を読む GLSL。wp = 場所、wn = 面の向き。返り値は、白い面が返す明るさ */
export const VOL = `uniform sampler2D tG; uniform vec3 gO; uniform float gK;
  vec4 gsl(vec3 g, float iy, float k){ return texture2D(tG, vec2(clamp(g.x, 0.5, ${NX}.0 - 0.5) + iy * ${NX}.0, clamp(g.z, 0.5, ${NX}.0 - 0.5) + k * ${NX}.0) / vec2(${NX * NY}.0, ${NX * 3}.0)); }
  vec3 bounce(vec3 wp, vec3 wn){ if (gK <= 0.0) return vec3(0.0); vec3 g = (wp + wn * 1.2 - gO) / ${CELL.toFixed(2)}, e = min(g, vec3(${NX}.0, ${NY}.0, ${NX}.0) - g); float f = clamp(min(e.x, e.z) / 5.0, 0.0, 1.0) * clamp(e.y + 1.0, 0.0, 1.0); if (f <= 0.0) return vec3(0.0);
    float y = clamp(g.y - 0.5, 0.0, ${NY}.0 - 1.001), i = floor(y), t = y - i; vec3 o; vec4 s = vec4(0.25, wn * 0.5); for (int k = 0; k < 3; k++) { float v = max(0.0, dot(mix(gsl(g, i, float(k)), gsl(g, i + 1.0, float(k)), t), s)); if (k == 0) o.r = v; else if (k == 1) o.g = v; else o.b = v; } return o * f * gK * 0.3183; }`;
export class SunBounce {
  constructor(renderer, scene, hide) {
    this.r = renderer; this.scene = scene; this.hide = hide; this.t = 0; this.at = new THREE.Vector3(1e9, 0, 0); this.ld = new THREE.Vector3(); this.k = 0;
    this.cam = new THREE.OrthographicCamera(-R, R, R, -R, 5, 420); this.rt = new THREE.WebGLRenderTarget(384, 384, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(384, 384, THREE.UnsignedIntType) });
    this.t = 0; this.vol = new THREE.WebGLRenderTarget(NX * NY, NX * 3, { type: THREE.HalfFloatType, depthBuffer: false });
    this.u = { tG: { value: this.vol.texture }, gO: { value: new THREE.Vector3() }, gK: { value: 0 } };
    this.q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tC: { value: this.rt.texture }, tD: { value: this.rt.depthTexture }, M: { value: new THREE.Matrix4() }, I: { value: new THREE.Matrix4() }, O: this.u.gO, sd: { value: new THREE.Vector3() } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: SAFE + `uniform sampler2D tC, tD; uniform mat4 M, I; uniform vec3 O, sd;
      vec3 wp(vec2 q){ return (I * vec4(vec3(q, texture2D(tD, q).x) * 2.0 - 1.0, 1.0)).xyz; }
      void main(){ vec2 f = floor(gl_FragCoord.xy); float ix = mod(f.x, ${NX}.0), iy = floor(f.x / ${NX}.0), iz = mod(f.y, ${NX}.0), k = floor(f.y / ${NX}.0); vec3 c = O + (vec3(ix, iy, iz) + 0.5) * ${CELL.toFixed(2)}; vec2 b = (M * vec4(c, 1.0)).xy * 0.5 + 0.5; vec4 s = vec4(0.0);
        const float RR = 26.0; for (int i = 0; i < 72; i++) { float t = (float(i) + 0.5) / 72.0, r = RR * t, a = float(i) * 2.39996 + 0.7; vec2 q = b + vec2(cos(a), sin(a)) * r / ${(2 * R).toFixed(1)}; if (q.x < 0.004 || q.y < 0.004 || q.x > 0.996 || q.y > 0.996 || texture2D(tD, q).x > 0.9999) continue;
          vec3 p = wp(q), X = wp(q + vec2(1.0 / 384.0, 0.0)) - p, X2 = p - wp(q - vec2(1.0 / 384.0, 0.0)), Y = wp(q + vec2(0.0, 1.0 / 384.0)) - p, Y2 = p - wp(q - vec2(0.0, 1.0 / 384.0)); if (dot(X2, X2) < dot(X, X)) X = X2; if (dot(Y2, Y2) < dot(Y, Y)) Y = Y2; vec3 n = normalize(cross(X, Y)); float cs = dot(n, sd); if (cs < 0.0) { n = -n; cs = -cs; }
          vec3 w = p + n * 0.2 - c; float d2 = dot(w, w), l = sqrt(d2); w /= l; float g = max(0.0, dot(n, -w)) / (d2 + 2.5); float A = 6.2832 * r * RR / 72.0 / max(cs, 0.22); vec3 L = safe3(texture2D(tC, q).rgb, 4.0); float e = (k < 0.5 ? L.r : k < 1.5 ? L.g : L.b) * g * A * smoothstep(1.0, 0.75, t); s += vec4(e, w * e); }
        gl_FragColor = clamp(s, vec4(-60.0), vec4(60.0)); }` }));
  }
  /** dir = 太陽の向き、c = まんなか、on = 使うか */
  update(dt, dir, c, on) {
    this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 2); this.u.gK.value = this.k * 0.8; if (!on) { if (this.k < 0.01) this.k = this.u.gK.value = 0; return; }
    this.t -= dt; if (this.t <= 0 || this.at.distanceTo(c) > 8 && this.t < 3.4 || this.ld.distanceTo(dir) > 0.03) this.draw(dir, c);
  }
  draw(dir, c) {
    const r = this.r, S = this.scene, C = this.cam, rt = r.getRenderTarget(), au = r.shadowMap.autoUpdate, fog = S.fog, fn = fog.near, ff = fog.far, was = this.hide().map(o => [o, o.visible]); this.t = 4; this.at.copy(c); this.ld.copy(dir);
    _d.copy(dir).normalize(); _r.crossVectors(Y, _d).normalize(); _u.crossVectors(_d, _r); C.position.copy(c).addScaledVector(_d, 200); C.up.copy(Y); C.lookAt(c); C.updateMatrixWorld(true);
    for (const [o] of was) o.visible = false; fog.near = 1e5; fog.far = 2e5; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(S, C); fog.near = fn; fog.far = ff; r.shadowMap.autoUpdate = au; for (const [o, v] of was) o.visible = v;
    const u = this.q.material.uniforms; u.M.value.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); u.I.value.copy(u.M.value).invert(); u.sd.value.copy(_d); const s = CELL * 2, h = NX * CELL / 2; u.O.value.set(Math.round(c.x / s) * s - h, Math.floor((c.y - 4) / s) * s, Math.round(c.z / s) * s - h);
    r.setRenderTarget(this.vol); this.q.render(r); r.setRenderTarget(rt);
  }
}
