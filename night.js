"use strict";
/* 夜の あかり: 建物の 窓・名所の ライトアップ・灯台の 光・航空灯 */
const Night = {
  u: { value: 0 }, off: { value: 0.3 }, t: { value: 0 }, mats: {}, bl: [], beams: [], pts: [],
  // 建物: [あかりの 色, つよさ, 足もと, てっぺん, きらきら [数, 色…], 赤い 航空灯]
  F: {
    tokyotower: [0xff8a3c, 1.5, 0.75, 1.25, [150, 0xffd08a, 0xfff0d0], 1], skytree: [0x8fc4ff, 1.15, 0.55, 1.3, [130, 0xbfe4ff, 0xffffff, 0xa8b8ff], 1], tsuten: [0xffd27a, 0.95, 0.7, 1.15, [90, 0xffe07a, 0xff8a6a, 0x8ae0ff], 1],
    pagoda: [0xffb060, 0.95, 1.15, 0.8, 0, 0], eiffel: [0xffb84e, 1.5, 0.95, 1.15, [260, 0xfff2c8, 0xffffff], 1], windmill: [0xffc88a, 0.75, 1.1, 0.6, 0, 0], tokeidai: [0xffe0b0, 0.8, 1, 0.85, 0, 0],
    shinjutou: [0xff8ad0, 1.15, 0.8, 1.2, [150, 0xff9ae0, 0x9ad8ff, 0xd8a8ff], 1], akatou: [0xffa070, 0.9, 1.05, 0.95, 0, 0], jiyuu: [0xb8ffe0, 1, 1.1, 0.95, 0, 0], kukul: [0xffb060, 0.85, 1.15, 0.7, 0, 0], pisa: [0xffe2b0, 0.85, 1.05, 0.85, 0, 0],
    indomon: [0xffb84a, 1, 1.1, 0.85, 0, 0], shimatou: [0xffe6c8, 0.75, 0.9, 0.85, 0, 0], koelndom: [0xffd9a0, 0.95, 1.2, 0.65, 0, 0], sorafune: [0x9ad0ff, 0.42, 0.4, 1.5, [120, 0xffffff, 0x9ad8ff, 0xffd8a8], 1],
  },
  mat(k, col, s = 0, a = 1, b = 1, H = 8) {
    if (this.mats[k]) return this.mats[k]; const m = clayify(new T.MeshLambertMaterial({ vertexColors: !0 })), f = m.onBeforeCompile, c = new T.Color(col || 0).multiplyScalar(s), u = { uN: this.u, uOff: this.off, uF: { value: c }, uG: { value: new T.Vector3(a, b, H) } };
    m.onBeforeCompile = i => {
      f(i); Object.assign(i.uniforms, u);
      i.fragmentShader = i.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uN, uOff; uniform vec3 uF, uG;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  if (uN > 0.001) { float wl = length(vClayN);
    if (wl > 1.6) { float wr = clamp((wl - 2.0) * 1.02, 0.0, 1.0), wq = fract(wr * 13.7); if (wr > uOff) totalEmissiveRadiance += uN * mix(vec3(1.0, 0.58, 0.2), vec3(1.0, 0.8, 0.5), wq) * (0.75 + 0.35 * wq); }
    totalEmissiveRadiance += diffuseColor.rgb * uF * uN * mix(uG.x, uG.y, clamp(vClayP.y / uG.z, 0.0, 1.0)); }`);
    };
    m.customProgramCacheKey = () => "night1"; m.userData.u = u; return this.mats[k] = m;
  },
  put(o, m) { o.traverse(q => { if (q.isMesh && !q.isInstancedMesh && (q.material === MAT.flat || q.material === MAT.see || q.userData.lit)) { q.userData.lit = m; if (q.material !== MAT.see) q.material = m; } }); },
  /* 足もとの 光・ちらちら光る 電球 */
  sparkle(o, n, cols, sp = 1) {
    const me = o.isMesh ? o : o.userData.body, g = me.geometry, P0 = g.attributes.position, N0 = g.attributes.normal, r = seeded(n + P0.count), p = [], c = [], h0 = [], q = new T.Color(); let y0 = 1e9, y1 = -1e9; for (let i = 0; i < P0.count; i += 7) { const y = P0.getY(i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let i = 0, k = 0; i < n && k < n * 20; k++) { const v = Math.floor(r() * P0.count), y = P0.getY(v); if (y < y0 + (y1 - y0) * (0.06 + 0.94 * i / n * 0.9) - 0.6) continue; const l = Math.hypot(N0.getX(v), N0.getY(v), N0.getZ(v)) || 1; p.push(P0.getX(v) + N0.getX(v) / l * 0.06, y + N0.getY(v) / l * 0.06, P0.getZ(v) + N0.getZ(v) / l * 0.06); q.set(cols[i % cols.length]); c.push(q.r, q.g, q.b); h0.push(r()); i++; }
    const e = new T.BufferGeometry(); e.setAttribute("position", new T.Float32BufferAttribute(p, 3)); e.setAttribute("color", new T.Float32BufferAttribute(c, 3)); e.setAttribute("ph", new T.Float32BufferAttribute(h0, 1));
    const m = this.pm || (this.pm = new T.ShaderMaterial({ transparent: !0, depthWrite: !1, blending: T.AdditiveBlending, uniforms: { uN: this.u, uT: this.t, uS: { value: 1 }, map: { value: glowTex } }, vertexShader: "attribute vec3 color; attribute float ph; uniform float uT, uS, uN; varying vec4 vC; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.0); float w = pow(0.5 + 0.5 * sin(uT * (1.4 + ph * 3.0) + ph * 40.0), 3.0); vC = vec4(color, uN * (0.35 + 0.65 * w)); gl_Position = projectionMatrix * m; gl_PointSize = clamp(uS * (0.16 + 0.24 * w) * projectionMatrix[1][1] / -m.z, 1.5, 60.0); }", fragmentShader: "uniform sampler2D map; varying vec4 vC; void main(){ float a = texture2D(map, gl_PointCoord).a * vC.a; gl_FragColor = vec4(vC.rgb * a * 1.3, a); }" }));
    const x = new T.Points(e, m); x.userData.night = 1; me.add(x); this.pts.push(x); return x;
  },
  beacon(o, x, y, z, s = 0.9, c = 0xff3a2a) { const q = glowSprite(c, s, 0); q.position.set(x, y, z); o.add(q); this.bl.push({ q, ph: this.bl.length * 0.7 }); return q; },
  beam(o, y, L = 26, tilt = 0.03) {
    const g = new T.Group(); for (const s of [0, 1]) { const e = new T.CylinderGeometry(L * 0.085, 0.16, L, 20, 6, !0), n = e.attributes.position, c = []; for (let i = 0; i < n.count; i++) { const k = 1 - (n.getY(i) / L + 0.5); c.push(Math.pow(k, 1.7), Math.pow(k, 1.7) * 0.93, Math.pow(k, 1.7) * 0.72); } e.setAttribute("color", new T.Float32BufferAttribute(c, 3)); e.translate(0, L / 2, 0); e.rotateX(Math.PI / 2 + tilt); e.rotateY(s * Math.PI); const m = new T.Mesh(e, this.bm || (this.bm = new T.MeshBasicMaterial({ vertexColors: !0, transparent: !0, opacity: 0, depthWrite: !1, side: T.DoubleSide, blending: T.AdditiveBlending, fog: !1 }))); m.frustumCulled = !1; g.add(m); }
    g.position.y = y; o.add(g); this.beams.push(g); const q = glowSprite(0xfff0c0, 3.2, 0); q.position.y = y; o.add(q); this.bl.push({ q, on: 1 }); return g;
  },
  land(k) {
    const L = World.lands[k]; if (!L || !L.done || L.lit) return; L.lit = 1; const tr = new Set(World.trees.map(t => t.body)), base = this.mat("town"), bx = new T.Box3();
    for (const g of [L.far, L.near]) for (const o of g.children) { let q = 0; o.traverse(x => { if (x.isMesh && !x.isInstancedMesh && x.material === MAT.flat && !tr.has(x)) q = 1; }); if (!q) continue; bx.setFromObject(o); const H = bx.max.y, W = Math.max(bx.max.x - bx.min.x, bx.max.z - bx.min.z); this.put(o, H > 4.6 && W < 30 ? this.mat("big" + Math.round(H / 3), 0xffc98a, 0.42, 1.1, 0.75, H) : base); }
    for (const g of L.lamps || []) if (g.color !== undefined && g.sprite.scale.x > 1.9) { g.op *= 0.45; g.z += 0.8; }
    for (const d of Land.D) if (d.isle === k) this.mark(d);
  },
  mark(d) {
    if (d.lit) return; const o = Land.find(d), k = d.id.slice(d.isle.length + 1), f = this.F[k]; if (!o || !f) return; d.lit = 1; const me = o.isMesh ? o : o.userData.body, g = me.geometry; g.computeBoundingBox(); const H = g.boundingBox.max.y;
    this.put(o, this.mat(k, f[0], f[1], f[2], f[3], H)); if (f[4]) this.sparkle(o, f[4][0], f[4].slice(1));
    if (f[5]) { const p = g.attributes.position; let b = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) > p.getY(b)) b = i; this.beacon(me, p.getX(b), H + 0.05, p.getZ(b), 1.1); }
    const h0 = glowSprite(f[0], H * 1.25, 0); h0.position.set(0, H * 0.5, 0); me.add(h0); this.bl.push({ q: h0, on: 0.16 });
    if (k === "shimatou") { d.beamY = H * 0.87; d.bm = this.beam(me, d.beamY); }
  },
  home() { if (this.hd) return; this.hd = 1; const m = this.mat("town"); for (const b of World.blds) this.put(b.o, m); for (const o of [World.house, World.shop, ...Object.values(World.tents || {})]) o && this.put(o, m); },
  tick(dt) {
    const n = World.night, t = this.t.value += dt; this.u.value = n; const h0 = Game.hour; this.off.value = h0 > 23 || h0 < 5 ? 0.62 : h0 > 21.5 ? 0.42 : 0.2;
    if (this.pm) this.pm.uniforms.uS.value = Game.renderer.domElement.height * 0.5; for (const p of this.pts) p.visible = n > 0.02;
    for (const b of this.bl) { b.q.visible = n > 0.02; b.q.material.opacity = n * (b.on || (Math.sin(t * 2.4 + b.ph) > 0 ? 0.95 : 0.12)); }
    if (this.bm) this.bm.opacity = n * 0.3; for (const g of this.beams) { g.visible = n > 0.02; g.rotation.y = t * 0.45; }
    if ((this.nx = (this.nx || 0) - dt) < 0) { this.nx = 1; this.home(); for (const k in World.lands) if (!World.lands[k].lit) this.land(k); }
  },
};
wrapFn(World, "updateLight", function (f, [, , , dt]) { f(); Night.tick(Math.min(0.1, dt || 0.016)); });
for (const d of Land.D) { const I = ISLE[d.isle], L = LAND[d.isle]; if (d.hall) continue; (L.vw = L.vw || []).push([d.X - I.x, d.Z - I.z + d.d / 2 + 1.4, Math.max(5, d.ht * 0.92)]); }
