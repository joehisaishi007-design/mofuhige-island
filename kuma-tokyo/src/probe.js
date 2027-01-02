// 周りの町を写し取って、反射と照り返しに使う。6 方向を何コマかに分けて描き、できたらなめらかに入れかえる
import * as THREE from 'three';
import { FullScreenQuad } from '../lib/addons/postprocessing/Pass.js';
import { SAFE } from './safe.js';
export class Probe {
  /** hide = 写さない物、sky(on) = 写すあいだの空の色かえ */
  constructor(renderer, scene, hide, sky) {
    this.r = renderer; this.scene = scene; this.hide = hide; this.sky = sky; this.pm = new THREE.PMREMGenerator(renderer);
    this.face = -1; this.t = 0; this.k = 1; this.pos = new THREE.Vector3(1e9, 0, 0); this.out = null; this.next = null; this.cube = null; this.last = -1e9; this.tick = 0;
    this.q = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null }, a: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SAFE + 'uniform sampler2D t; uniform float a; varying vec2 v; void main(){ vec3 c = safe3(texture2D(t, v).rgb, 30.0); gl_FragColor = vec4(mix(vec3(dot(c, vec3(0.3, 0.5, 0.2))), c, 0.62), a); }' }));
  }
  /** まわりの明るさ（対数平均）。目の慣れに使う */
  measure(now) {
    if (!this.one) { this.one = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); this.buf = new Uint16Array(4); this.mq = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SAFE + 'uniform sampler2D t; void main(){ float s = 0.0; for (int i = 0; i < 24; i++) for (int j = 0; j < 16; j++) s += log(0.01 + dot(safe3(texture2D(t, vec2((float(i) + 0.5) / 24.0, (float(j) + 0.5) / 32.0)).rgb, 8.0), vec3(0.25, 0.65, 0.1))); gl_FragColor = vec4(exp(s / 384.0)); }' })); }
    const r = this.r, rt = r.getRenderTarget(); this.mq.material.uniforms.t.value = this.next.texture; r.setRenderTarget(this.one); this.mq.render(r); r.setRenderTarget(rt); const got = () => { const v = THREE.DataUtils.fromHalfFloat(this.buf[0]); if (v > 0 && isFinite(v)) this.lum = v; };
    if (now) { r.readRenderTargetPixels(this.one, 0, 0, 1, 1, this.buf); got(); } else r.readRenderTargetPixelsAsync(this.one, 0, 0, 1, 1, this.buf).then(got, () => {});
  }
  size(n) {
    if (this.n === n) return; this.n = n; if (this.cube) this.cube.dispose(); if (this.out) this.out.dispose(); if (this.next) this.next.dispose(); this.out = this.next = null; this.face = -1; this.k = 1;
    this.cube = new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter }); this.cc = new THREE.CubeCamera(0.3, 450, this.cube); this.cc.coordinateSystem = this.r.coordinateSystem; this.cc.updateCoordinateSystem();
  }
  draw(i) {
    const r = this.r, rt = r.getRenderTarget(), was = this.hide().map(o => [o, o.visible]), au = r.shadowMap.autoUpdate; for (const [o] of was) o.visible = false;
    this.sky(true); r.shadowMap.autoUpdate = false; r.setRenderTarget(this.cube, i); r.clear(); r.render(this.scene, this.cc.children[i]); r.setRenderTarget(rt); r.shadowMap.autoUpdate = au; this.sky(false); for (const [o, v] of was) o.visible = v;
  }
  /** 写した 6 面から、計算できない値と強すぎる光を取りのぞく（ぼかす前にしないと全体に広がる） */
  clean() {
    const r = this.r, rt = r.getRenderTarget(), n = this.n; if (!this.cq) this.cq = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null }, f: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SAFE + 'uniform samplerCube t; uniform int f; varying vec2 v; void main(){ vec3 d = f == 0 ? vec3(1.0, -v.y, -v.x) : f == 1 ? vec3(-1.0, -v.y, v.x) : f == 2 ? vec3(v.x, 1.0, v.y) : f == 3 ? vec3(v.x, -1.0, -v.y) : f == 4 ? vec3(v.x, -v.y, 1.0) : vec3(-v.x, -v.y, -1.0); gl_FragColor = vec4(safe3(textureCube(t, d).rgb, 30.0), 1.0); }' }));
    if (!this.cube2 || this.cube2.width !== n) { if (this.cube2) this.cube2.dispose(); this.cube2 = new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, depthBuffer: false }); }
    const u = this.cq.material.uniforms; u.t.value = this.cube.texture; for (let i = 0; i < 6; i++) { u.f.value = i; r.setRenderTarget(this.cube2, i); this.cq.render(r); } r.setRenderTarget(rt); return this.cube2.texture;
  }
  finish(now) {
    this.next = this.pm.fromCubemap(this.clean(), this.next); const T = this.next.texture; this.measure(now);
    if (!this.out) { this.out = new THREE.WebGLRenderTarget(this.next.width, this.next.height, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, colorSpace: T.colorSpace }); this.out.texture.mapping = THREE.CubeUVReflectionMapping; now = true; }
    this.face = -1; this.k = 0; if (now) { this.mix(1); this.k = 1; }
  }
  mix(a) { const r = this.r, rt = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; this.q.material.uniforms.t.value = this.next.texture; this.q.material.uniforms.a.value = a; r.setRenderTarget(this.out); this.q.render(r); r.setRenderTarget(rt); r.autoClear = ac; }
  start(x, y, z) { this.pos.set(x, y, z); this.cc.position.copy(this.pos); this.cc.updateMatrixWorld(true); this.face = 0; this.t = 6; }
  update(dt, x, y, z, now, fast) {
    if (now && performance.now() - this.last > 250 || !this.out) { this.last = performance.now(); this.start(x, y, z); for (let i = 0; i < 6; i++) this.draw(i); this.finish(true); return this.out.texture; }
    this.t -= dt; if (this.k < 1) { const left = 1 - this.k, s = Math.min(left, dt / 0.9); this.mix(s / left); this.k += s; }
    else if (this.face >= 0) { if (fast || ++this.tick & 1) { this.draw(this.face); if (++this.face > 5) this.finish(false); } }
    else if (this.t <= 0 || Math.hypot(x - this.pos.x, z - this.pos.z) > 9 || Math.abs(y - this.pos.y) > 4) this.start(x, y, z);
    return this.out.texture;
  }
}
