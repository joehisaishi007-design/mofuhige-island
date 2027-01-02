// 遠くの物を 1 枚の絵で見せるしくみと、形の切り替えを目立たせないための溶けこみ
//  ・絵は、起動したあと、その物の「遠い形」を 8 つの向きから自分で撮って作る（色と、面の向き）。光は、その場の光をあてなおす
//  ・切り替えは、新しい形が出そろってから、古い形を消す。遠い絵は、濃い所（葉のしげった所）から現れる。画素ごとの点々を、空や壁の前に出さないため
import * as THREE from 'three';
import { patched, env } from './surface.js';

/** 画素ごとの、かたよりの少ないしきい値 */
export const IGN = 'float ign_(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n';
const DIST = 'vFd = distance(cameraPosition, (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz);';
/** 切り替えの幅（距離の割合） */
export const BAND = 0.07;
/** mat と同じ見た目で、距離 band.x〜y で現れ、band.z〜w で消える材質 */
export function fading(mat, band) {
  const m = mat.clone(), a = mat.onBeforeCompile, k = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  m.onBeforeCompile = (sh, r) => {
    if (a) a.call(mat, sh, r); sh.uniforms.uBand = band;
    sh.vertexShader = 'varying float vFd;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + DIST);
    sh.fragmentShader = IGN + 'varying float vFd; uniform vec4 uBand;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n { float q_ = ign_(gl_FragCoord.xy); if (q_ >= clamp((vFd - uBand.x) / (uBand.y - uBand.x) * 2.0, 0.0, 1.0) || q_ < clamp((vFd - uBand.z) / (uBand.w - uBand.z) * 2.0 - 1.0, 0.0, 1.0)) discard; }');
  };
  m.customProgramCacheKey = () => k + '-fade'; return m;
}

// ───── 8 方向の写し ─────
const VIEWS = 8;
const shotMat = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { map: { value: null }, uMap: { value: 0 }, uN: { value: 0 }, uTint: { value: 0 } }, defines: { USE_UV: '' },
  vertexShader: 'attribute vec3 color; varying vec3 vC, vN; varying vec2 vU; void main() { vC = color; vN = normal; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D map; uniform float uMap, uN, uTint; varying vec3 vC, vN; varying vec2 vU; void main() { vec3 c = vC; if (uMap > 0.5) { vec4 t = texture2D(map, vU); if (t.a < 0.4) discard; c *= t.rgb; } gl_FragColor = vec4(uN > 0.5 ? normalize(vN) * 0.5 + 0.5 : sqrt(clamp(c, 0.0, 1.0)), 1.0); }',
});
let SM = null;
/** parts = [[形, 材質], …]（足もとが y = 0 でなくてもよい） → { tex, R, y0, y1, ratio } */
function shoot(renderer, parts, res) {
  SM ||= shotMat(); const box = new THREE.Box3(); let R = 0; for (const [g] of parts) { if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingBox.isEmpty()) box.union(g.boundingBox); }
  R = Math.hypot(Math.max(-box.min.x, box.max.x), Math.max(-box.min.z, box.max.z)); { const P = parts.map(p => p[0].attributes.position); let r = 0; for (const p of P) if (p.array && p.array.length) for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); if (r > 0) R = Math.min(R, r); }
  const y0 = box.min.y, y1 = box.max.y, H = y1 - y0, w = res, h = Math.max(16, Math.min(res * 2, Math.round(res * H / (2 * R) / 4) * 4));
  const rt = new THREE.WebGLRenderTarget(w * VIEWS, h * 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2 }), sc = new THREE.Scene(), ms = [];
  for (const [g, m] of parts) { if (!g.index || !g.index.count) continue; const q = new THREE.Mesh(g, SM.clone()); q.frustumCulled = false; q.material.uniforms.map.value = m.alphaTest ? m.map : null; q.material.uniforms.uMap.value = m.alphaTest && m.map ? 1 : 0; sc.add(q); ms.push(q.material); }
  const cam = new THREE.OrthographicCamera(-R, R, H / 2, -H / 2, 0, R * 4 + 1), o = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc); const sh = renderer.shadowMap.enabled, ac = renderer.autoClear; renderer.shadowMap.enabled = false; renderer.setClearColor(0x000000, 0); renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.clear();
  for (let n = 0; n < 2; n++) { for (const m of ms) m.uniforms.uN.value = n; for (let k = 0; k < VIEWS; k++) { const a = k / VIEWS * Math.PI * 2; cam.position.set(Math.sin(a) * R * 2, (y0 + y1) / 2, Math.cos(a) * R * 2); cam.lookAt(0, (y0 + y1) / 2, 0); rt.viewport.set(k * w, n * h, w, h); rt.scissor.set(k * w, n * h, w, h); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(sc, cam); } }
  rt.viewport.set(0, 0, w * VIEWS, h * 2); rt.scissorTest = false; renderer.shadowMap.enabled = sh; renderer.autoClear = ac; renderer.setClearColor(cc, ca); renderer.setRenderTarget(o); for (const m of ms) m.dispose();
  return { tex: rt.texture, rt, R, y0, H };
}
const quad = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g; })();
/** 写しを貼る材質。leaf = 木（日に透ける葉） */
function cardMaterial(S, band, leaf) {
  const m = patched({ roughness: leaf ? 0.72 : 0.6, side: THREE.DoubleSide }, { tI: { value: S.tex }, uBand: band, uR: { value: S.R }, uY: { value: new THREE.Vector2(S.y0, S.H) } }, {
    vhead: 'uniform float uR; uniform vec2 uY; varying float vFd; varying vec2 vIu; flat varying float vAz; flat varying vec3 vIx, vIz;\n',
    vertex: `${DIST} { vec3 o_ = instanceMatrix[3].xyz, ix_ = instanceMatrix[0].xyz, iy_ = instanceMatrix[1].xyz, iz_ = instanceMatrix[2].xyz, c_ = cameraPosition - o_; vec3 l_ = vec3(dot(c_, ix_) / dot(ix_, ix_), dot(c_, iy_) / dot(iy_, iy_), dot(c_, iz_) / dot(iz_, iz_)); vec2 d_ = normalize(l_.xz + 1e-5); vAz = atan(d_.x, d_.y) / 6.2831853 * ${VIEWS}.0; vIx = normalize(ix_); vIz = normalize(iz_); vIu = vec2(position.x * 0.5 + 0.5, position.y);
      vec3 p_ = vec3(d_.y * position.x * uR, uY.x + position.y * uY.y, -d_.x * position.x * uR); transformed = l_ + (p_ - l_) * (1.0 - min(0.5, uR * 0.85 / length(l_))); }`, // 目のほうへ寄せて、うしろの壁や地面にめりこませない
    head: IGN + 'uniform sampler2D tI; uniform vec4 uBand; varying float vFd; varying vec2 vIu; flat varying float vAz; flat varying vec3 vIx, vIz; vec3 iN;\n',
    color: `{ float t_ = clamp((vFd - uBand.x) / (uBand.y - uBand.x) * 2.0, 0.0, 1.0), f_ = smoothstep(0.3, 0.7, fract(vAz)), k_ = mod(floor(vAz) + ${VIEWS}.0, ${VIEWS}.0), j_ = mod(k_ + 1.0, ${VIEWS}.0); vec2 w_ = vec2(clamp(vIu.x, 0.01, 0.99), vIu.y * 0.5), u_ = vec2((k_ + w_.x) / ${VIEWS}.0, w_.y), v_ = vec2((j_ + w_.x) / ${VIEWS}.0, w_.y), dx_ = dFdx(vIu) * vec2(1.0 / ${VIEWS}.0, 0.5), dy_ = dFdy(vIu) * vec2(1.0 / ${VIEWS}.0, 0.5);
      vec4 a_ = mix(textureGrad(tI, u_, dx_ * 0.6, dy_ * 0.6), textureGrad(tI, v_, dx_ * 0.6, dy_ * 0.6), f_); if (t_ <= 0.0 || a_.a < mix(1.0, ${leaf ? 0.36 : 0.5}, t_)) discard; vec4 n_ = mix(textureGrad(tI, u_ + vec2(0.0, 0.5), dx_, dy_), textureGrad(tI, v_ + vec2(0.0, 0.5), dx_, dy_), f_); vec3 c_ = a_.rgb / a_.a; diffuseColor.rgb *= c_ * c_; vec3 e_ = n_.rgb / max(n_.a, 0.01) * 2.0 - 1.0; iN = normalize(vIx * e_.x + vec3(0.0, e_.y, 0.0) + vIz * e_.z + 1e-4);
      ${leaf ? 'float gr_ = step(diffuseColor.r, diffuseColor.g); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 1.0, 0.83), gr_) * 0.92;' : ''} }`,
    normal: `normal = normalize(mat3(viewMatrix) * ${leaf ? '(iN + vec3(0.0, 0.25, 0.0))' : 'iN'});`,
    final: leaf ? 'outgoingLight -= reflectedLight.indirectSpecular * 0.8;' : '',
    emissive: leaf ? '{ vec3 V_ = normalize(vWP - cameraPosition); float th_ = max(dot(-iN, uSun), 0.0) * 0.22 + pow(max(dot(V_, uSun), 0.0), 4.0) * 0.4; vec3 c_ = diffuseColor.rgb; totalEmissiveRadiance += c_ * mix(vec3(1.0), vec3(1.15, 1.2, 0.35), step(c_.r, c_.g)) * uSunC * th_ * uDay * (1.0 - 0.8 * uWet) + c_ * 0.05 * uDay; }' : '',
  }, 'card' + (leaf ? 'L' : ''));
  const b = m.onBeforeCompile; m.onBeforeCompile = sh => { b(sh); sh.vertexShader = 'uniform vec3 uSun;\n' + sh.vertexShader.replace('#include <shadowmap_vertex>', '#ifdef USE_SHADOWMAP\n worldPosition.xyz += uSun * uR * 2.2;\n#endif\n#include <shadowmap_vertex>'); }; // 自分の影を自分に落とさない
  return m;
}
/** 1 種類の物の、絵のすがた */
export class Card {
  constructor(parts, o) { this.parts = parts; this.o = o; this.S = null; this.band = o.band; }
  /** まだなら、いま撮る。[[形, 材質]] を返す */
  make(renderer) { this.S = shoot(renderer, this.parts, this.o.res || 64); return [[quad, cardMaterial(this.S, this.band, this.o.leaf)]]; }
}
/** mat と同じ見た目で、目から u.x〜u.y の間で消えていく材質（近くだけに出す部材用。mat は patched で作った物） */
export function nearOnly(mat, u) {
  const a = mat.onBeforeCompile, k = mat.customProgramCacheKey();
  mat.onBeforeCompile = sh => { a(sh); sh.uniforms.uNr = u; sh.fragmentShader = IGN + 'uniform vec2 uNr;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (ign_(gl_FragCoord.xy) < clamp((length(vWP - cameraPosition) - uNr.x) / (uNr.y - uNr.x), 0.0, 1.0)) discard;'); };
  mat.customProgramCacheKey = () => k + '-near'; return mat;
}
