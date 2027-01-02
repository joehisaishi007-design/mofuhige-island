// 実測の区画の絵。壁・窓・扉・手すりは、測られた面そのもの。写真からは色だけを使い、目地・木目のない素材の細部は、ここで実寸の計算で描く
import * as THREE from 'three';
import { TWIN, twinMix, twinBase, inTwin } from './twindata.js';
import { baseHeight0, addCollider } from './field.js';
import { patched, PAVE_GLSL } from './surface.js';
import { ROOM } from './room.js';
const VH = 'attribute vec4 aK; attribute vec4 aW; flat varying vec4 vK; varying vec4 vW;\n';
const AX = `vec3 wn = normalize(vWN); vec3 tu = abs(wn.y) > 0.9 ? vec3(0.924, 0.0, 0.383) : normalize(vec3(wn.z, 0.0, -wn.x)); vec3 tv = cross(wn, tu); tv *= tv.y < 0.0 ? -1.0 : 1.0; pU = tu; pV = tv; float cd_ = length(vWP - cameraPosition);`;
/** 建物。vK=種類,棟,種 vW=面の上の位置(m)と面の大きさ(m) */
function buildingMaterial(D, TB) {
  return patched({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }, { tC: D.u.concrete, tM: D.u.macro, uTB: { value: TB } }, {
    vhead: VH, vertex: 'vK = aK; vW = aW / 256.0;',
    head: `uniform sampler2D tC, tM; uniform vec4 uTB[${TB.length}]; flat varying vec4 vK; varying vec4 vW; vec3 pU, pV, tN, tRm; float tG, tR, tMt, tLit, tCur, tFr;
/** 目地の濃さ。1 画素より細いときは薄くする */
float ln1(float d, float w, float a) { return (1.0 - smoothstep(w, w + a, d)) * (w / (w + a * 0.5)); }
float gd(float x, float j) { float f = fract(x / j); return min(f, 1.0 - f) * j; }
` + ROOM(1, 0, 1),
    color: AX + `
      float kd = floor(vK.x + 0.5), sd = vK.z; vec4 tb = uTB[int(vK.y + 0.5)]; vec2 q = vW.xy, sz = vW.zw, a_ = max(fwidth(q), vec2(1e-4)); float am = max(a_.x, a_.y); vec3 b_ = diffuseColor.rgb; vec3 mac = texture2D(tM, vec2(dot(vWP, tu), vWP.y) / 11.0).rgb, mc2 = texture2D(tM, vec2(dot(vWP, tu) / 1.9, vWP.y / 31.0)).rgb; vec4 cD = texture2D(tC, q / 1.7);
      tN = vec3(0.0); tRm = vec3(0.0); tG = 0.0; tR = 0.8; tMt = 0.0; tLit = 0.0; tCur = 0.0; tFr = 0.0; float j_ = 0.0;
      if (kd < 9.5) {
        vec2 J = tb.xy; float jw = 0.007, v_ = 0.0; vec2 g = q; vec3 mort = b_ * 0.72; float fine = cD.b * 2.0; float amp = 0.35;
        if (kd < 0.5) { tR = 0.86; amp = 0.30; jw = 0.006; vec2 s_ = q / 0.004; float w_ = smoothstep(1.4, 0.4, am / 0.004); b_ *= 1.0 + (h21(floor(s_)) - 0.5) * 0.12 * w_; tN.xy += (vec2(h21(floor(s_) + 3.0), h21(floor(s_) + 7.0)) - 0.5) * 0.35 * w_; }
        else if (kd < 1.5) { // 二丁掛タイル 227×60 mm、目地 6 mm。階ごとに太い打ち継ぎ目地
          vec2 T = vec2(0.233, 0.066), i = floor(q / T), d = vec2(gd(q.x, T.x), gd(q.y, T.y)); float vis = smoothstep(0.6, 0.18, a_.y / T.y), h = h21(i + sd); j_ = max(ln1(d.x, 0.003, a_.x), ln1(d.y, 0.003, a_.y)); b_ *= 1.0 + (h - 0.5) * 0.17 * vis; b_ *= mix(vec3(1.0), vec3(1.03, 0.99, 0.95), (h21(i + 9.0) - 0.5) * 2.0 * vis); mort = b_ * 0.62 + 0.05; vec2 e = sign(fract(q / T) - 0.5) * smoothstep(vec2(0.011), vec2(0.003), d) * vis; tN.xy += e * 0.55 + (vec2(h, h21(i + 4.0)) - 0.5) * 0.05 * vis; tR = 0.36 + 0.14 * h; amp = 0.10; jw = 0.008; J.x = max(J.x, 3.0); }
        else if (kd < 2.5) { vec2 i = floor(q / J); b_ *= 1.0 + (h21(i + sd) - 0.5) * 0.055 * smoothstep(0.5, 0.1, am / J.y); tR = 0.62; amp = 0.16; jw = 0.008; mort = b_ * 0.42; tN.xy += (vec2(h21(i + 2.0), h21(i + 5.0)) - 0.5) * 0.012; }
        else if (kd < 3.5) { // 打放し: 型枠 1.8×0.9 m の継ぎ目と、締め金具の穴
          vec2 i = floor(q / J); b_ *= 1.0 + (h21(i + sd) - 0.5) * 0.09 * smoothstep(0.5, 0.1, am / J.y); vec2 c = abs(fract(q / vec2(0.6, 0.45)) - 0.5) * vec2(0.6, 0.45); float l = length(c), n_ = smoothstep(0.02, 0.004, am), ho = 1.0 - smoothstep(0.011, 0.013 + am, l); b_ *= 1.0 - 0.5 * ho * n_; tN.xy += normalize(fract(q / vec2(0.6, 0.45)) - 0.5 + 1e-4) * smoothstep(0.004, 0.0, abs(l - 0.0125)) * n_ * -0.8; b_ *= 0.88 + 0.26 * mac.g; tR = 0.80; amp = 0.55; jw = 0.003; mort = b_ * 0.72; }
        else if (kd < 4.5) { vec2 T = vec2(0.220, 0.071); g = q; float r = floor(q.y / T.y); g.x += 0.5 * T.x * mod(r, 2.0); vec2 i = vec2(floor(g.x / T.x), r), d = vec2(gd(g.x, T.x), gd(g.y, T.y)); float vis = smoothstep(0.6, 0.18, a_.y / T.y), h = h21(i + sd), h2 = h21(i * 1.3 + 7.0); j_ = max(ln1(d.x, 0.0055, a_.x), ln1(d.y, 0.0055, a_.y)); b_ *= mix(vec3(1.0), mix(vec3(0.70, 0.66, 0.66), vec3(1.26, 1.14, 1.04), h), vis * 0.85); mort = vec3(dot(b_, vec3(0.333))) * 0.95 + 0.03; vec2 e = sign(fract(g / T) - 0.5) * smoothstep(vec2(0.015), vec2(0.0055), d) * vis; tN.xy += e * 0.75 + (vec2(h, h2) - 0.5) * 0.10 * vis; tR = 0.74; amp = 0.55; jw = 0.008; }
        else if (kd < 5.5) { // つた: 重なる葉（種類と茂り方は推定）
          vec3 c = vec3(0.0); float best = 9.0; vec2 nn = vec2(0.0); for (int L = 0; L < 2; L++) { vec2 p = q / (L == 0 ? 0.105 : 0.082) + float(L) * 3.7, i0 = floor(p); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 i = i0 + vec2(float(x), float(y)), o = i + 0.2 + 0.6 * vec2(h21(i), h21(i + 4.0)) - p; float r = length(o * vec2(1.0, 0.85 + 0.3 * h21(i + 2.0))) + 0.16 * abs(sin(atan(o.y, o.x) * 1.5 + 0.8)) + (L == 0 ? 0.0 : 0.25); if (r < best) { best = r; nn = -o; c = mix(vec3(0.035, 0.085, 0.018), vec3(0.13, 0.21, 0.045), h21(i + 8.0)) * (1.15 - r * 0.7); } } } float w_ = smoothstep(0.12, 0.03, am); b_ = mix(vec3(0.075, 0.135, 0.03), c * step(best, 1.0), w_); tN.xy += nn * 0.9 * w_; tR = 0.55; J = vec2(1e4); amp = 0.0; }
        else if (kd < 6.5) { vec2 i = floor(q / J); tR = 0.38; tMt = 0.35; amp = 0.05; jw = 0.007; mort = b_ * 0.35; tN.xy += (vec2(h21(i + 2.0), h21(i + 5.0)) - 0.5) * 0.02; }
        else if (kd < 7.5) { tR = 0.48; tMt = 0.15; amp = 0.10; J = vec2(1e4); }
        else if (kd < 8.5) { tR = 0.9; amp = 0.5; J = vec2(1.0, 8.0); jw = 0.012; mort = b_ * 0.8; b_ *= 0.86 + 0.28 * mac.r; b_ *= 1.0 - 0.22 * smoothstep(0.55, 0.7, mac.g); }
        else { tR = 0.88; amp = 0.45; J = vec2(1e4); b_ *= 0.92; }
        vec2 jd = vec2(gd(q.x, J.x), gd(q.y, J.y)); if (J.x < 1e3) { float s = max(ln1(jd.x, jw * 0.5, a_.x), ln1(jd.y, jw * 0.5, a_.y)); if (kd > 0.5 && kd < 1.5 || kd > 3.5 && kd < 4.5) s = ln1(jd.y, jw, a_.y); vec2 e = sign(fract(q / J) - 0.5) * smoothstep(vec2(jw * 1.8), vec2(jw * 0.5), jd) * jw / (jw + am); tN.xy += e * 0.7; b_ = mix(b_, mort * 0.8, s * 0.8); }
        b_ = mix(b_, mort, j_ * 0.85); b_ *= mix(1.0, fine, amp); tN.xy += (cD.rg - 0.5) * amp * smoothstep(40.0, 8.0, cd_);
        if (kd < 6.5 && abs(wn.y) < 0.5) { // 年月: 上の端と窓の下からの雨だれ、足もとの泥はね、大きな色むら
          float top = sz.y - (q.y - (sz.y > q.y ? 0.0 : 0.0)); b_ *= 0.94 + 0.12 * mac.r; float st = smoothstep(0.50, 0.74, mc2.g) * (0.35 + 0.65 * smoothstep(6.0, 0.0, max(top, 0.0))); b_ *= 1.0 - (kd > 2.5 && kd < 3.5 ? 0.26 : 0.10) * st; b_ *= 1.0 - 0.20 * smoothstep(0.7, 0.0, q.y) * (0.4 + 0.6 * mac.g); }
        if (vK.w > 0.5) b_ *= 1.0;
      } else if (kd < 10.5) { // 窓: 枠・方立・奥のガラス・部屋
        vec3 V = normalize(vWP - cameraPosition), d = vec3(dot(V, tu), dot(V, tv), -dot(V, wn)); if (d.z < 0.0) d.z = -d.z; d.z = max(d.z, 0.03); vec2 e_ = min(q, sz - q); float n = max(1.0, floor(sz.x / tb.z + 0.5)), pw = sz.x / n, fw = min(0.045, sz.x * 0.12), nr = smoothstep(0.05, 0.012, am);
        float mx = abs(fract(q.x / pw + 0.5) - 0.5) * pw; if (n < 1.5) mx = 9.0; float tr = sz.y > 2.3 ? abs(q.y - sz.y * 0.74) : 9.0; float ed = min(min(e_.x, e_.y), min(mx + fw * 0.45, tr + fw * 0.45)); float F = 1.0 - smoothstep(fw - am * 0.5, fw + am * 0.5, ed); F = mix(F, clamp(2.0 * fw * (n + 1.0) / sz.x * 0.5 + fw / sz.y, 0.0, 0.6), smoothstep(0.6, 1.6, am / fw));
        vec2 g = q + d.xy / d.z * 0.045 * nr; vec2 ge = min(g, sz - g); float gmx = n < 1.5 ? 9.0 : abs(fract(g.x / pw + 0.5) - 0.5) * pw, S = (1.0 - F) * (1.0 - smoothstep(fw - 0.012, fw + 0.004, min(min(ge.x, ge.y), gmx + fw * 0.45))) * nr; // 枠の内側の面
        tFr = max(F, S); tG = 1.0 - tFr; vec2 id = vec2(floor(g.x / pw) + sd, floor(vWP.y / 3.4) + vK.y * 7.0); float hc = h21(id + 0.7), room_ = h21(vec2(floor(sd / 3.0), id.y) + 5.0);
        tLit = step(room_, 0.45 * uLate); rS = vec3(dot(uSun, tu), dot(uSun, tv), -dot(uSun, wn)); rmT = 5.0; float sill = sz.y > 2.0 ? 0.05 : 0.85, dw = max(sz.x, 3.4);
        float cv = hc < 0.30 ? 1.0 : hc < 0.62 ? 0.25 + 0.6 * h21(id + 3.0) : 0.10; vec2 c = q + d.xy / d.z * 0.16; float yy = (c.y / sz.y); tCur = step(1.0 - cv, yy) * step(0.35, sz.y); // ブラインド（下ろし方は推定）
        if (am < 0.25 && tG > 0.01 && tCur < 0.5) tRm = room(vec2(clamp(q.x, 0.0, dw), q.y + sill), d, vec3(dw, 3.0, 5.2), vec2(sd, id.y), max(tLit * uNight, 0.0)); else tRm = vec3(0.16);
        float sl = 0.5 + 0.5 * cos(6.2832 * c.y / 0.025); sl = mix(sl, 0.5, smoothstep(0.006, 0.016, am)); if (tCur > 0.5) tRm = vec3(0.50, 0.49, 0.46) * (0.66 + 0.34 * sl);
        vec3 fc = mix(vec3(0.045, 0.045, 0.048), vec3(0.52, 0.53, 0.53), tb.w); b_ = mix(vec3(0.018, 0.024, 0.025), fc * (S > F ? 0.62 : 1.0), tFr); tR = mix(0.03, 0.42, tFr); tMt = mix(0.0, 0.35, tFr); vec2 wv = (texture2D(tM, id / 32.0 + q * 0.03).rg - 0.5); tN.xy += wv * 0.018 * tG; if (S < 0.5) { float bv = smoothstep(fw * 0.5, fw, ed) * F * nr; tN.xy += vec2(e_.x < e_.y ? sign(q.x - sz.x * 0.5) : 0.0, e_.x < e_.y ? 0.0 : sign(q.y - sz.y * 0.5)) * -0.4 * bv; }
      } else if (kd < 11.5) { vec2 e_ = min(q, sz - q); float ed = min(e_.x, e_.y), n = max(1.0, floor(sz.x / 0.95 + 0.5)), mx = abs(fract(q.x / sz.x * n + 0.5) - 0.5) * sz.x / n; float sh = step(2.6, sz.x); // 広いものはシャッター、ほかは鉄の扉
          if (sh > 0.5) { float f = fract(q.y / 0.075), w_ = smoothstep(0.5, 0.15, a_.y / 0.075); tN.y += (f - 0.5) * 1.1 * w_; b_ *= 1.0 - 0.35 * smoothstep(0.12, 0.0, f) * w_; tR = 0.5; tMt = 0.3; } else { float l = max(ln1(ed, 0.004, am), n > 1.5 ? ln1(mx, 0.003, am) : 0.0); l = max(l, ln1(abs(ed - 0.05), 0.003, am)); b_ *= 1.0 - 0.6 * l; vec2 h = abs(vec2(mx - 0.09, q.y - 1.0)); float kn = step(h.x, 0.012) * step(h.y, 0.14) * step(1.7, sz.y); b_ = mix(b_, vec3(0.6), kn); tMt = 0.9 * kn; tR = mix(0.42, 0.22, kn); }
      } else { vec2 T = vec2(0.20), i = floor(q / T), f = fract(q / T) - 0.5, d = vec2(gd(q.x, 0.2), gd(q.y, 0.2)); float vis = smoothstep(0.6, 0.2, am / 0.2), j = max(ln1(d.x, 0.005, a_.x), ln1(d.y, 0.005, a_.y)); tG = (1.0 - j) * 0.55; vec2 P = vec2(gd(q.x, tb.z), gd(q.y, 2.0)); float fr = max(ln1(P.x, 0.05, a_.x), ln1(P.y, 0.05, a_.y)); b_ = mix(mix(vec3(0.42, 0.50, 0.48), vec3(0.62), j), vec3(0.5), fr); tG *= 1.0 - fr; b_ *= 0.9 + 0.2 * h21(i + sd) * vis; tN.xy += f * 0.55 * vis; tR = 0.12; tRm = vec3(0.35, 0.42, 0.40); tLit = 0.6 * uLate; }
      diffuseColor.rgb = b_ * (1.0 - uWet * 0.22 * step(0.5, wn.y) * (1.0 - tG));`,
    rough: 'roughnessFactor = mix(tR, max(tR * 0.45, 0.04), uWet * 0.5 * step(0.5, vWN.y) * (1.0 - tG)); if (vK.x < 9.5) roughnessFactor = clamp(roughnessFactor + (texture2D(tC, vW.xy / 1.7).a - 0.7) * 0.25, 0.08, 1.0);',
    metal: 'metalnessFactor = tMt;',
    normal: 'normal = normalize(normal + mat3(viewMatrix) * (pU * tN.x + pV * tN.y) * (gl_FrontFacing ? 1.0 : -1.0));',
    emissive: '{ float fr_ = 0.04 + 0.96 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 5.0); totalEmissiveRadiance += tG * (1.0 - fr_) * tRm * (0.17 * uDay + uNight * (0.035 + tLit * 1.05) * mix(vec3(1.0, 0.80, 0.54), vec3(0.90, 0.95, 1.0), step(0.35, h21(vec2(vK.y, floor(vWP.y / 3.4)))))); }',
    mirror: 'tG * (0.10 + 0.75 * pow(1.0 - abs(dot(normalize(vWP - cameraPosition), normalize(vWN))), 4.0))',
  }, 'twinB');
}
/** 路面・区画線・ます・柵・標識 */
function streetMaterial(D, map, part) {
  return patched({ vertexColors: true, roughness: 0.85, map, side: part === 2 ? THREE.DoubleSide : THREE.FrontSide, ...(part === 1 ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 } : {}) }, { tC: D.u.concrete, tM: D.u.macro, tA: D.u.asphalt }, {
    vhead: VH.replace('attribute vec4 aW;', '').replace('varying vec4 vW;', ''), vertex: 'vK = aK;',
    head: 'uniform sampler2D tC, tM, tA; flat varying vec4 vK; vec3 pU, pV; vec3 sN; float sR, sM, sP; vec3 pvC; vec2 pvN;\n' + PAVE_GLSL,
    color: `vec3 tex_ = diffuseColor.rgb; diffuseColor.rgb = vColor; ` + AX + `
      float kd = floor(vK.x + 0.5); vec2 p = vWP.xz, dx = dFdx(p), dy = dFdy(p); float am = max(max(abs(dx.x), abs(dy.x)), max(abs(dx.y), abs(dy.y))); vec3 mac = texture2D(tM, p / 23.0).rgb, mc2 = texture2D(tM, p / 71.0 + 0.37).rgb, b_ = vColor; sN = vec3(0.0); sR = 0.85; sM = 0.0; sP = 0.0; vec2 uv_ = vMapUv;
      if (kd < 20.5 || (kd > 23.5 && kd < 24.5)) { vec4 a = texture2D(tA, p / 2.0), c = texture2D(tA, mat2(0.8, -0.6, 0.6, 0.8) * p / 1.37 + 0.31); a = mix(a, c, 0.55); float ag = a.b; vec2 st = vec2(0.0);
        if (cd_ < 16.0) { vec2 g = p / 0.0115, c0 = floor(g), be = vec2(0.0); float md = 9.0, id = 0.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = c0 + vec2(float(i), float(j)), r = o + 0.15 + 0.7 * vec2(h21(o + 0.7), h21(o + 5.1)) - g; float l = dot(r, r) * (0.7 + 0.9 * h21(o + 2.2)); if (l < md) { md = l; be = r; id = h21(o + 8.8); } } float w = smoothstep(16.0, 5.0, cd_) * smoothstep(0.9, 0.35, am / 0.0115), s = smoothstep(0.42, 0.12, md); st = -be * 1.2 * s * w; ag *= mix(1.0, 0.64 + 0.62 * s * (0.5 + id), w); }
        vec3 rd = vec3(0.118, 0.118, 0.120) * (0.55 + 0.9 * ag) * (0.80 + 0.40 * mac.r) * (0.88 + 0.24 * mc2.g); // 色は写真と見くらべて決めた推定
        if (kd > 23.5) { float hole = smoothstep(0.30, 0.52, a.b * 0.7 + mac.g * 0.5), sc = smoothstep(0.62, 0.80, mc2.b * 0.6 + mac.b * 0.5); rd = mix(rd, vec3(0.63, 0.63, 0.60) * (0.80 + 0.3 * ag), clamp(1.0 - 0.55 * (1.0 - hole) - 0.35 * sc, 0.25, 1.0)); }
        b_ = rd; sN.xy = (a.rg - 0.5) * 0.9 + st; sR = mix(0.92, 0.72, a.a * 0.4); }
      else if (kd < 21.5) { vec4 v = PAVE(p, -0.3927, 1.0, dx, dy); b_ = vec3(0.36, 0.352, 0.335) * pvC * (v.z * 2.4) * (0.82 + 0.36 * mac.r) * (0.90 + 0.2 * mc2.g); sN.xy = (v.xy - 0.5) * 1.6; sR = v.w; vec2 s = p * 1.7, i = floor(s); float gum = step(0.90, h21(i)) * (1.0 - smoothstep(0.012, 0.018, length((fract(s) - 0.2 - 0.6 * vec2(h21(i + 1.0), h21(i + 2.0))) / 1.7))); b_ *= 1.0 - 0.30 * gum * smoothstep(18.0, 6.0, cd_); }
      else if (kd < 23.5) { vec4 c = texture2D(tC, p / 1.1); float u = dot(p, vec2(0.924, 0.383)), w = dot(p, vec2(-0.383, 0.924)), j = min(abs(fract(u / 0.6) - 0.5), abs(fract(w / 0.6) - 0.5)) * 0.6; b_ *= c.b * 2.0 * (0.85 + 0.3 * mac.r); b_ *= 1.0 - 0.55 * (1.0 - smoothstep(0.003, 0.003 + am, j)) * (0.003 / (0.003 + am * 0.5)); if (abs(wn.y) < 0.5) b_ *= 0.78; sN.xy = (c.rg - 0.5) * 0.6; sR = 0.86; }
      else if (kd < 25.5) { vec2 c = uv_ * 2.0 - 1.0; float r = length(c), n = smoothstep(0.02, 0.004, am), rg = smoothstep(0.03, 0.0, abs(r - 0.86)), pt = step(0.45, fract(c.x * 6.0)) * step(0.45, fract(c.y * 6.0)) * step(r, 0.80); if (vK.w > 0.5) { pt = step(0.3, fract(uv_.x * 5.0)) * step(0.3, fract(uv_.y * 5.0)); rg = 0.0; } b_ *= mix(0.72, 0.55 + 0.45 * pt, n) * (0.8 + 0.4 * mac.g); b_ *= 1.0 - 0.6 * rg; b_ = mix(b_, b_ * vec3(1.15, 0.95, 0.78), 0.4 * mc2.r); sR = mix(0.62, 0.42, pt); sM = 0.55; sN.xy = vec2(0.0); }
      else if (kd < 26.5) { float s = fract(dot(p, vec2(0.924, 0.383)) / 0.032), n = smoothstep(0.02, 0.006, am); b_ *= mix(0.55, 0.12 + 0.95 * step(0.42, s), n); sR = 0.5; sM = 0.5; }
      else if (kd < 27.5) { vec2 r = vec2(dot(p, vec2(0.924, 0.383)), dot(p, vec2(-0.383, 0.924))), f = fract(r / vec2(0.30, 0.075)) - 0.5, d = abs(f) * vec2(0.30, 0.075); float ba = (1.0 - smoothstep(0.011, 0.018, d.y)) * (1.0 - smoothstep(0.128, 0.136, d.x)), n = smoothstep(0.03, 0.008, am), jt = 1.0 - smoothstep(0.0015, 0.003 + am, 0.15 - d.x); b_ *= (0.80 + 0.3 * mac.r) * mix(0.95, 0.80 + 0.28 * ba, n) * (1.0 - 0.35 * jt * n); float s_ = sign(f.y) * smoothstep(0.009, 0.013, d.y) * smoothstep(0.020, 0.016, d.y) * step(d.x, 0.13) * n; sN.xy = vec2(-0.383, 0.924) * s_ * 0.9; sR = 0.66; }
      else { if (kd > 28.5) b_ = tex_; b_ *= 0.86 + 0.24 * texture2D(tM, vec2(p.x + p.y, vWP.y) / 3.1).g; sR = kd > 28.5 ? 0.42 : 0.40; sM = kd > 28.5 ? 0.0 : 0.25; }
      if (kd < 27.5 && wn.y > 0.7) { b_ *= 1.0 - uWet * 0.42; sP = uWet * smoothstep(0.52, 0.60, mac.r * 0.6 + mc2.g * 0.45) * (kd < 20.5 || kd > 23.5 ? 1.0 : 0.5); }
      diffuseColor.rgb = b_;`,
    rough: 'roughnessFactor = mix(mix(sR, 0.42, uWet * 0.7 * step(0.6, vWN.y)), 0.04, sP); roughnessFactor = max(roughnessFactor, 0.5 * smoothstep(8.0, 45.0, length(vWP - cameraPosition)) * (1.0 - uWet) * step(0.6, vWN.y));', metal: 'metalnessFactor = sM * (1.0 - 0.5 * uWet);',
    normal: 'if (vWN.y > 0.6) normal = normalize(normal + mat3(viewMatrix) * vec3(sN.x, 0.0, sN.y) * (1.0 - sP) * smoothstep(60.0, 12.0, length(vWP - cameraPosition)));',
    mirror: 'sP * 0.55 + uWet * 0.06 * step(0.6, vWN.y)',
  }, 'twinS' + part);
}
/** 実測の区画を作る。返り値は、街路樹と街灯の置き場所 */
export function buildTwin(world, map) {
  if (!TWIN) return null; const { H, un, il, ix } = TWIN, Q = H.q, [ox, oz] = H.o, G = new THREE.Group(); G.name = 'twin';
  const geo = (p, n, c, k, I, w, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); g.setAttribute('aK', new THREE.BufferAttribute(k, 4)); if (w) g.setAttribute('aW', new THREE.BufferAttribute(w, 4)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); return g; };
  const lin = c => { const o = new Float32Array(c.length); for (let i = 0; i < c.length; i++) { const v = c[i] / 255; o[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; } return o; };
  { const n = H.n, p = un('pos', Int16Array, n, 3), w = un('uv', Int16Array, n, 4); for (let i = 0; i < n; i++) { p[i * 3] = p[i * 3] / Q + ox; p[i * 3 + 1] /= Q; p[i * 3 + 2] = p[i * 3 + 2] / Q + oz; }
    const k = il('kin', Uint8Array, n, 4), TB = H.tb.map(t => new THREE.Vector4(...t)), m = new THREE.Mesh(geo(p, il('nor', Int8Array, n, 3), lin(il('col', Uint8Array, n, 3)), Float32Array.from(k), ix('idx'), Int16Array.from(w)), buildingMaterial(world.D, TB)); m.castShadow = m.receiveShadow = true; m.name = 'twinB'; G.add(m); }
  const M = H.sec.meta, n = M.n, p = un('gpos', Int16Array, n, 3), kin = il('gkin', Uint8Array, n, 2), lift = (x, y, z) => { const k = twinMix(x, z); return k >= 1 ? y : baseHeight0(x, z) + 0.05 + (y - baseHeight0(x, z) - 0.05) * k; };
  { const k = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const x = p[i * 3] / Q + ox, z = p[i * 3 + 2] / Q + oz; p[i * 3] = x; p[i * 3 + 1] = lift(x, p[i * 3 + 1] / Q, z); p[i * 3 + 2] = z; k[i * 4] = kin[i * 2]; k[i * 4 + 3] = kin[i * 2 + 1]; }
    const nor = il('gnor', Int8Array, n, 3), col = lin(il('gcol', Uint8Array, n, 3)), uv = il('guv', Uint16Array, n, 2), I = ix('gidx'), P = [[], [], []]; for (let i = 0; i < I.length; i += 3) { const q = kin[I[i] * 2]; P[q < 24 ? 0 : q < 28 ? 1 : 2].push(I[i], I[i + 1], I[i + 2]); }
    P.forEach((l, i) => { const m = new THREE.Mesh(geo(p, nor, col, k, new Uint32Array(l), null, uv), streetMaterial(world.D, map, i)); m.receiveShadow = true; m.castShadow = i === 2; if (i === 1) m.renderOrder = 1; m.name = 'twin' + i; G.add(m); }); }
  for (const [x, z, a, b, h] of H.sec.cols) if (inTwin(x, z, -2)) { const y = lift(x, twinBase(x, z, 0), z); addCollider({ x, z, hw: a, hd: b, rot: 0, y0: y - 1, y1: y + Math.min(h, 8), mat: 'metal', thin: true }); }
  world.group.add(G); return G;
}
export const twinTrees = () => TWIN ? TWIN.H.sec.trees : [], twinHedges = () => TWIN ? TWIN.H.sec.hedge : [], twinLamps = () => TWIN ? TWIN.H.sec.lamps : [];
