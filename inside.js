"use strict";
/* 建物の 中: へやの 骨ぐみ・階段・エレベーター・しぐさ */
Object.assign(POSES, {
  gassho: { face: "calm", f: (t, a, e) => { const k = smooth(clamp(e * 3, 0, 1)), b = 0.5 + 0.5 * Math.sin(a * 1.1); t.aL = [-1.35 * k, 0, 0.5 * k]; t.aR = [-1.35 * k, 0, -0.5 * k]; t.hx = (0.14 + b * 0.1) * k; t.nx = (0.22 + b * 0.08) * k; } },
  push: { face: "focus", f: (t, a, e) => { const k = Math.sin(clamp(e * 1.6, 0, 1) * Math.PI); t.aR = [-1.7 * k, 0, 0.1]; t.hx = 0.1 * k; } },
  tomosu: { face: "calm", f: (t, a, e) => { const k = smooth(clamp(e * 2, 0, 1)); t.aR = [-1.25 * k, 0, -0.18]; t.aL = [-0.9 * k, 0, 0.35 * k]; t.hx = 0.16 * k; t.nx = 0.1 * k; } },
  hiku: { face: "focus", f: (t, a) => { const k = Math.sin(a * 3.4); t.aL = [-2.2 + k * 0.8, 0, 0.2]; t.aR = [-2.2 + k * 0.8, 0, -0.2]; t.hx = 0.12 + k * 0.16; t.hy = -Math.max(0, k) * 0.06; } },
  mawasu: { face: "focus", f: (t, a) => { const k = a * 4; t.aL = [-1.3 + Math.sin(k) * 0.35, 0, 0.2 + Math.cos(k) * 0.2]; t.aR = [-1.3 + Math.sin(k) * 0.35, 0, -0.2 + Math.cos(k) * 0.2]; t.hx = 0.16 + Math.sin(k) * 0.08; t.hz = Math.cos(k) * 0.05; } },
});
const Inn = {
  R: {}, sl: 0, ppl: [], mv: null, dy: 0,
  st() { const S = Game.S; if (!S.inn || typeof S.inn !== "object") S.inn = { v: {}, d: 0, n: {} }; const q = S.inn; if (q.d !== Game.day) { q.d = Game.day; q.n = {}; } return q; },
  /* s: {name, w, d(半分の ひろさ), h, fl:[もよう,色,色2], wl:[もよう,色,色2,ふち], make(o), block, acts:[[x,z,ラベル,名札,関数,高さ,とどく]], folk, up, down, say, first} */
  def(id, s) {
    const n = this.sl++, me = this, P0 = { id, d: {}, inn: s, name: s.name, x: 620 + (n % 9) * 46, z: -230 + Math.floor(n / 9) * 46, y: s.y0 || 0.5, r: Math.max(s.w, s.d) + 1, space: 4, body: null,
      blocked(x, z, q) { if (me.mv) return !1; if (Math.abs(x) > s.w - 0.3 || z > s.d - 0.15 || z < -s.d + 0.35) return !0; for (const b of P0.bk) if (Math.abs(x - b[0]) < b[2] + q * 0.7 && Math.abs(z - b[1]) < b[3] + q * 0.7) return !0; return !1; },
      target(p) {
        const x = p.x - P0.x, z = p.z - P0.z; let b = null, bd = 9; const hit = (X, Z, r, t) => { const q = Math.hypot(x - X, z - Z) + (Math.hypot(x + Math.sin(p.dir) * 0.6 - X, z + Math.cos(p.dir) * 0.6 - Z)) * 0.5; if (Math.hypot(x - X, z - Z) < r && q < bd) { bd = q; b = t; } }, tg = (k, X, Z, label, tag, run, y = 1.7) => ({ type: "innact", k, label, tag, run, x: P0.x + X, y: P0.y + y, z: P0.z + Z });
        P0.ac.forEach((a, i) => { const lb = typeof a[2] === "function" ? a[2]() : a[2]; lb && hit(a[0], a[1], a[6] || 1.25, tg("a" + i, a[0], a[1], lb, a[3], a[4], a[5])); });
        for (const f of me.ppl) if (f.say) hit(f.x - P0.x, f.z - P0.z, 1.25, tg("f" + f.i, f.x - P0.x, f.z - P0.z, "話す", f.name, () => me.talk(f), 1.45));
        if (s.exit !== 0) hit(0, s.d - 0.2, 1.1, tg("exit", 0, s.d + 0.1, s.down && !s.door ? "おりる" : "外に 出る", "出口", () => me.out(P0), 1.5));
        return b;
      },
      show() { if (!this.g) me.build(this); this.g.visible = !0; this.used = performance.now(); me.folk(this); if (!this.gw) this.gw = (s.li || [[0, 0], [-s.w * 0.55, -s.d * 0.3], [s.w * 0.55, -s.d * 0.3], [0, s.d * 0.6]]).map(([x, z]) => { const g = World.addGlow(this.g, { p: [x, s.h - 0.7, z], color: s.lc || 0xffe2b8, size: 0.01 }, !0, P0.x + x, P0.y + Math.min(3, s.h - 0.6), P0.z + z); g.nd = !0; return g; }); World.nearT = 0; me.air(this); s.enter && s.enter(this); },
      hide() { this.g && (this.g.visible = !1); me.clear(); for (const g of this.gw || []) this.g.remove(g.sprite); const w = this.gw || []; World.glows = World.glows.filter(g => !w.includes(g)); this.gw = null; World.nearT = 0; me.mv = null; me.dy = 0; s.leave && s.leave(this); me.trim(); } };
    P0.bk = [...(s.block || [])]; P0.ac = [...(s.acts || [])]; return this.R[id] = P0;
  },
  trim() { const L = Object.values(this.R).filter(p => p.g && !p.g.visible).sort((a, b) => a.used - b.used); while (L.length > 5) { const p = L.shift(), sh = new Set(Object.values(GEO)); p.g.traverse(o => { if (o.isMesh && !sh.has(o.geometry)) o.geometry.dispose(); }); Game.scene.remove(p.g); p.g = p.eg = null; p.tk = null; } },
  mat() { return Night.mat("inn", 0xfff2e0, 0.5, 1, 1, 4); },
  build(p) {
    const s = p.inn, g = new T.Group(), q = [], eg = new T.Group(), { w, d, h: H } = s, [fp, fc, f2 = fc] = s.fl, [wp, wc, w2 = mulHex(wc, 0.9), wt = 0xd8c09a] = s.wl; p.g = g; p.tk = []; p.bk = [...(s.block || [])]; p.ac = [...(s.acts || [])];
    const B = (c, x, y, z, a, b, e, ao = 0) => q.push(P("box", c, { p: [x, y, z], s: [a, b, e], ao }));
    // ゆか
    B(mulHex(fc, 0.8), 0, -0.16, 0, w * 2 + 0.5, 0.3, d * 2 + 0.5);
    const tile = (n, z0, f) => { const a = w * 2 / n, m = Math.max(1, Math.round(d * 2 / z0)), b = d * 2 / m; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) f(-w + (i + 0.5) * a, -d + (j + 0.5) * b, a, b, i, j); };
    if (fp === "wood") { const n = Math.round(d * 2 / 0.42); for (let i = 0; i < n; i++) B(i % 3 ? fc : f2, 0, 0, -d + (i + 0.5) * d * 2 / n, w * 2, 0.03, d * 2 / n - 0.025); }
    else if (fp === "tatami") tile(Math.max(2, Math.round(w)), 1, (x, z, a, b, i, j) => { B((i + j) % 2 ? fc : f2, x, 0, z, a - 0.02, 0.03, b - 0.02); B(0x4a6a48, x, 0.012, z + ((i + j) % 2 ? b / 2 - 0.03 : 0), (i + j) % 2 ? a : 0.05, 0.016, (i + j) % 2 ? 0.05 : b); });
    else if (fp === "plain") B(fc, 0, 0, 0, w * 2, 0.03, d * 2);
    else tile(Math.round(w * 2 / (fp === "big" ? 1.5 : 0.95)), fp === "big" ? 1.5 : 0.95, (x, z, a, b, i, j) => B((i + j) % 2 ? fc : f2, x, 0, z, a - (fp === "stone" ? 0.05 : 0.012), 0.03, b - (fp === "stone" ? 0.05 : 0.012)));
    // かべ (手前は ひくい ふち)
    const wall = (W, x, z, r) => {
      const a = [], b = (c, X, y, Z, e, f, k, ao = 0) => a.push(P("box", c, { p: [X, y, Z], s: [e, f, k], ao })); b(wc, 0, H / 2, -0.13, W + 0.5, H, 0.26, 0.12);
      if (wp === "panel") { const n = Math.max(2, Math.round(W / 1.1)); b(w2, 0, 0.5, 0.01, W, 1, 0.03); for (let i = 0; i < n; i++) b(mulHex(w2, 1.08), (i + 0.5) / n * W - W / 2, 0.5, 0.03, W / n - 0.14, 0.76, 0.03); b(wt, 0, 1.02, 0.02, W, 0.07, 0.08); }
      else if (wp === "stone" || wp === "brick") { const k = wp === "brick" ? 0.24 : 0.52, m = Math.round(H / k), cw = wp === "brick" ? 0.62 : 1.15; for (let j = 0; j < m; j++) { const n = Math.ceil(W / cw) + 1; for (let i = 0; i < n; i++) { let X = -W / 2 + (i + (j % 2) * 0.5) * cw - cw * 0.25, e = cw - 0.03; const l = Math.max(-W / 2, X - e / 2), u = Math.min(W / 2, X + e / 2); if (u - l < 0.08) continue; if (wp === "brick" && (i * 7 + j * 3) % 3) continue; b((i * 5 + j * 3) % 4 ? wc : w2, (l + u) / 2, (j + 0.5) * H / m, 0.012, u - l, H / m - 0.03, 0.05); } } }
      else if (wp === "shoji") { const n = Math.round(W / 1.05); for (let i = 0; i < n; i++) { const X = (i + 0.5) / n * W - W / 2, e = W / n; b(0xfdf6e4, X, 1.15, 0.02, e - 0.08, 1.9, 0.03); for (let k = -1; k <= 1; k++) b(w2, X + k * e * 0.25, 1.15, 0.045, 0.024, 1.9, 0.02); for (let k = 0; k < 5; k++) b(w2, X, 0.35 + k * 0.4, 0.045, e - 0.08, 0.024, 0.02); b(w2, X - e / 2, H / 2, 0.05, 0.1, H, 0.09); } b(w2, 0, 2.18, 0.06, W, 0.12, 0.1); }
      else if (wp === "gold") { const n = Math.round(W / 0.85), m = Math.round(H / 0.85); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b((i + j) % 2 ? wc : w2, (i + 0.5) / n * W - W / 2, (j + 0.5) / m * H, 0.01, W / n - 0.014, H / m - 0.014, 0.035); }
      else if (wp === "stripe") { const n = Math.round(W / 0.44); for (let i = 0; i < n; i += 2) b(w2, (i + 0.5) / n * W - W / 2, H / 2 + 0.3, 0.01, W / n, H - 0.6, 0.02); b(wt, 0, 0.32, 0.02, W, 0.64, 0.05); }
      else if (wp === "tile") { const n = Math.round(W / 0.5), m = 3; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b((i + j) % 2 ? w2 : wt, (i + 0.5) / n * W - W / 2, (j + 0.5) * 0.45, 0.01, W / n - 0.02, 0.43, 0.03); b(wt, 0, 1.4, 0.02, W, 0.07, 0.07); }
      b(wt, 0, 0.08, 0.03, W, 0.16, 0.08); b(wt, 0, H - 0.06, 0.05, W + 0.4, 0.14, 0.16); return G(a, { p: [x, 0, z], r: [0, r, 0] });
    };
    if (!s.nw) q.push(wall(w * 2, 0, -d, 0), wall(d * 2, -w, 0, HP), wall(d * 2, w, 0, -HP)); if (!s.nw) for (const k of [-1, 1]) B(wc, k * (w / 2 + 0.5), 0.2, d + 0.12, w - 1 + 0.24, 0.4, 0.24, 0.1); if (s.exit !== 0) { B(s.mat || 0xb8543c, 0, 0.022, d - 0.42, 1.5, 0.03, 0.72); B(0xf6e2b0, 0, 0.034, d - 0.42, 1.3, 0.02, 0.54); B(s.mat || 0xb8543c, 0, 0.042, d - 0.42, 1.16, 0.02, 0.4); }
    const shell = bake(G(q), MAT.flat, { receive: !0, cast: !1 }); g.add(shell);
    // くま目線の ときだけ 見える 天井と 手前の かべ
    const c = [P("box", s.cc || mulHex(wc, 1.06), { p: [0, H + 0.08, 0], s: [w * 2 + 0.5, 0.16, d * 2 + 0.5], ao: 0 })]; for (let i = 1; i < Math.round(d); i++) c.push(P("box", wt, { p: [0, H - 0.07, -d + i * d * 2 / Math.round(d)], s: [w * 2, 0.16, 0.18], ao: 0 })); for (const k of [-1, 1]) c.push(P("box", wc, { p: [k * (w / 2 + 0.45), H / 2, d + 0.12], s: [w - 0.9, H, 0.24], ao: 0.1 })); c.push(P("box", wc, { p: [0, (H + 2.3) / 2, d + 0.12], s: [1.9, H - 2.3, 0.24], ao: 0 }), P("box", 0x7a5238, { p: [0, 1.15, d + 0.14], s: [1.8, 2.3, 0.12] }), P("sphere", 0xe8b83c, { p: [0.6, 1.1, d + 0.06], s: 0.07, ao: 0 })); if (!s.nw) eg.add(bake(G(c), MAT.flat, { cast: !1 })); g.add(eg); p.eg = eg;
    const o = { p, g, q: [], w, d, H, add(...a) { for (const x of a.flat(3)) x && this.q.push(x); return this; }, at(x, z, r, a, k = 1, y = 0) { this.q.push(G([a].flat(4).filter(Boolean), { p: [x, y, z], r: [0, r, 0], s: k })); return this; }, blk(...b) { p.bk.push(...b); return this; },
      fu(id, x, z, r = 0, k = 1, y = 0, solid = 1) { if (!FURN[id]) return null; const f = buildFurniture(id), e = f.obj; e.position.set(x, y, z); e.rotation.y = r; e.scale.multiplyScalar(k); g.add(e); if (f.anim) p.tk.push(f.anim); if (solid) { const z0 = FURN[id].size || [1, 1], t = Math.abs(Math.sin(r)) > 0.7; p.bk.push([x, z, z0[t ? 1 : 0] * 0.42 * k, z0[t ? 0 : 1] * 0.42 * k]); } return e; },
      mesh(a, dyn) { const m = bake(G([a].flat(4).filter(Boolean)), MAT.flat); m.material = Inn.mat(); g.add(m); return m; }, obj(m) { g.add(m); return m; }, tx(...a) { const l = label(...a); g.add(l); return l; }, glow(x, y, z, c = 0xffd9a0, z0 = 0.8, op = 0.7) { const e = glowSprite(c, z0, op); e.position.set(x, y, z); g.add(e); return e; }, tick(f) { p.tk.push(f); }, act(...a) { p.ac.push(a); return this; } };
    if (s.down) { const [x, z] = s.dn || [w - 0.95, d - 1.1]; o.add(Pr.hatch(x, z, s.sc)); p.dn = [x, z]; }
    if (s.up) { const [x, z0, z1] = s.us || [-w + 0.75, d * 0.45, -d + 1.0]; o.add(Pr.stairs(x, z0, z1, H, s.sc, s.sr)); p.us = [x, z0, z1]; p.bk.push([x, (z0 + z1) / 2 - 0.35, 0.62, Math.abs(z0 - z1) / 2 - 0.1]); p.ac.push([x, z0 + 0.55, s.upl || "のぼる", s.upt || "階段", () => Inn.up(p), 1.6, 1.15]); }
    if (s.down) p.ac.push([p.dn[0], p.dn[1], "おりる", "下への 階段", () => Inn.down(p), 1.3, 1.1]);
    s.make && s.make(o); if (o.q.length) { const m = bake(G(o.q), MAT.flat, { receive: !0 }); g.add(m); } const im = this.mat(); g.traverse(m => { if (m.isMesh && m.material === MAT.flat) m.material = im; });
    if (s.tx) g.add(label(s.tx, Math.min(w * 1.1, s.tx.length * 0.36 + 0.5), 0.46, s.tc || "#fff6e2", s.tb || "#6a3a2a", { p: [0, H - 0.5, -d + 0.09], line: "#d9b25a" }));
    const dk = new T.Mesh(new T.PlaneGeometry(170, 170), new T.MeshBasicMaterial({ color: s.bg || 0x2a1f1c })); dk.rotation.x = -HP; dk.position.y = -0.34; if (!s.nw) g.add(dk); g.position.set(p.x, p.y, p.z); Game.scene.add(g); p.body = shell; p.o = o;
  },
  air(p) { if (p.eg) p.eg.visible = !!Game.eye; },
  folk(p) { this.clear(); const s = p.inn; (s.folk || []).forEach((f, i) => { const [x, z, dir, n, pose, name, say, o = {}] = f, G0 = JD.GUEST[n]; let rig; try { rig = o.rig ? o.rig() : makeAnimal(G0[0], G0[1]); } catch (e) { return; } rig.root.scale.multiplyScalar(o.s || 0.86); if (o.acc) setAccessory(rig, o.acc); Game.scene.add(rig.root); this.ppl.push({ rig, i, n, x: p.x + x, y: p.y + (o.y || 0), z: p.z + z, d: dir, st: { t: Math.random() * 9, speed: 0, pose: o.sit ? "sit" : "stand" }, pose, name: name || G0[2], say, run: o.run, k: 0, fix: o.fix }); }); },
  clear() { for (const a of this.ppl) disposeRig(a.rig); this.ppl = []; },
  async talk(f) { if (f.run) return f.run(f); Game.mode = "dialog"; doAct(f.st, "wave", 1.2); const L = f.say; await UI.say(f.name, L[f.k++ % L.length], { voice: 1.1 + (f.n % 6) * 0.12, color: "#8a5a3a" }); if (Game.mode === "dialog") Game.mode = "play"; },
  tick(dt) {
    const p = Place.on; if (!p || !p.inn) return; this.air(p); const t = Night.t.value; for (const f of p.tk || []) f(t, dt);
    for (const a of this.ppl) { a.st.t += dt; if (a.pose && a.st.pose !== "sit" && !(a.st.act && a.st.act.end > a.st.t)) { a.nx = (a.nx === undefined ? 1 + Math.random() * 3 : a.nx) - dt; if (a.nx < 0) { a.nx = 5 + Math.random() * 5; doAct(a.st, a.pose, 2); } } const c = Game.player, near = !a.fix && Math.hypot(c.x - a.x, c.z - a.z) < 1.9; a.fd = angLerp(a.fd === undefined ? a.d : a.fd, near ? Math.atan2(c.x - a.x, c.z - a.z) : a.d, 1 - Math.exp(-dt * 5)); a.rig.root.position.set(a.x, a.y, a.z); a.rig.root.rotation.y = a.fd; animateRig(a.rig, a.st, dt); }
  },
  /* 道すじに そって 歩く: [[x,y,z],...] (へやの 中の 位置) */
  walk(pts, v = 1.5) { const p = Place.on; return new Promise(r => { this.mv = { p, pts: pts.map(a => [p.x + a[0], a[1], p.z + a[2]]), i: 0, v, r }; }); },
  step(dt) {
    const m = this.mv, c = Game.player; if (!m) return !1; if (Place.on !== m.p || !c) { this.mv = null; m.r(); return !1; } let l = m.v * dt; c.st.t += dt;
    while (l > 0 && m.i < m.pts.length) { const [x, y, z] = m.pts[m.i], dx = x - c.x, dy = y - this.dy, dz = z - c.z, D = Math.hypot(dx, dy, dz); if (Math.hypot(dx, dz) > 0.02) c.dir = angLerp(c.dir, Math.atan2(dx, dz), 1 - Math.exp(-dt * 12)); if (D <= l) { c.x = x; c.z = z; this.dy = y; l -= D; m.i++; } else { c.x += dx / D * l; c.z += dz / D * l; this.dy += dy / D * l; l = 0; } }
    c.st.speed = m.v / 3.3 + 0.12; c.y = m.p.y + this.dy; Game.footfall(c, dt); c.rig.root.position.set(c.x, c.y, c.z); c.rig.root.rotation.y = c.dir; animateRig(c.rig, c.st, dt); if (m.i >= m.pts.length) { this.mv = null; m.r(); } return !0;
  },
  async go(p, via, say) {
    const s = p.inn, d0 = s.d - 1.0; if (via === "below" || via === "above") { p.g || this.build(p); const [x, z0, z1] = p.us || [0, 0, 0], dn = p.dn || [0, 0]; await this.cut(p, via === "below" ? [dn[0], -1.1, dn[1] - 0.35] : [x, s.h * 0.72, lerp(z0, z1, 0.72)], () => this.walk(via === "below" ? [[dn[0], 0, dn[1] + 0.35], [dn[0] - 0.9, 0, dn[1] + 0.2]] : [[x, 0, z0 + 0.1], [x, 0, z0 + 0.7]], 1.3), say); }
    else await Place.go(p, 0, d0, say); this.see(p);
  },
  /* 暗転 → その場所へ → 歩いて あらわれる */
  async cut(p, [x, y, z], f, say) { const g = Game, c = g.player; g.busy = !0; g.mode = "cut"; g.eye && g.setEye(!1); await UI.fade(!0); if (!Place.on) { Place.back = { x: c.x, z: c.z }; Place.fol = g.S.follow; g.S.follow = !1; } else Place.on.hide(); p.show(); Place.on = p; c.x = p.x + x; c.z = p.z + z; this.dy = y; c.y = p.y + y; c.dir = 0; stopAct(c.st); c.st.pose = "stand"; g.vista = 0; g.target = null; g.snapCamera(); World.dirtyShadow(!0); await wait(160); const w = f(); await UI.fade(!1); await w; this.dy = 0; g.mode = "play"; g.busy = !1; say && UI.toast(say, null, "goal"); Net.sent = {}; },
  see(p) { const q = this.st(), s = p.inn; if (s.nov || q.v[p.id]) return; q.v[p.id] = Game.day; const n = Object.keys(q.v).length; Game.addHoney(300); setTimeout(() => { Sound.get(); UI.toast(`はじめて 入った! けんがく スタンプ ${n}こめ・ハチミツ +300`, null, "goal"); }, 900); Game.checkTasks(); Game.save(); },
  out(p) { const s = p.inn; return s.out ? s.out(p) : s.down && !s.door ? this.down(p) : Place.leave(); },
  async up(p) { const s = p.inn, [x, z0, z1] = p.us, g = Game; if (g.busy) return; g.busy = !0; g.mode = "cut"; const h = s.h * 0.86; await this.walk([[x, 0, z0 + 0.35], [x, h, z1 + 0.1]], 1.7); g.busy = !1; const u = typeof s.up === "function" ? s.up() : s.up; if (typeof u === "string") return this.go(this.R[u], "below", this.R[u].inn.say || this.R[u].name); return this.deck(u[0], u[1], 1); },
  async down(p) { const s = p.inn, g = Game; if (g.busy) return; g.busy = !0; g.mode = "cut"; const [x, z] = p.dn; await this.walk([[x, 0, z + 0.4], [x, -1.0, z - 0.4]], 1.3); g.busy = !1; return this.go(this.R[s.down], "above", this.R[s.down].name); },
  /* 展望台へ: 階段なら 床から、エレベーターなら とびらから あらわれる */
  async deck(d, i, st) {
    const f = d.F[i]; Object.defineProperty(f, "g0", { value: 1, configurable: !0 }); const S = Game.S, s = Fund.st(d.id); s.up = 1; await this.cut(f, st ? [0, -1.1, -0.2] : [0, 0, 0.05], async () => { if (!st && f.dr) { await wait(250); this.ding(); await this.door(f, 1); } await this.walk([[0, 0, st ? 0.45 : 0.7], [0, 0, 1.35]], 1.25); if (!st && f.dr) this.door(f, 0); }, `${f.name} (${f.m}m) に ついた!`);
    S.flags.towerTip || (S.flags.towerTip = 1, setTimeout(() => UI.toast("ぼうえんきょうや「くま目線」で 遠くの島まで 見わたせる"), 1500)); Game.checkTasks();
  },
  async door(f, on, ms = 520) { const D = f.dr; if (!D) return; const a = D.k || 0, b = on ? 1 : 0, t0 = performance.now(); Sound.puff && Sound.ctx && Sound.tone(on ? 180 : 150, Sound.ctx.currentTime, 0.35, "sine", 0.05, Sound.sfxGain, { slide: on ? 260 : 100 }); for (;;) { const k = clamp((performance.now() - t0) / ms, 0, 1); D.k = lerp(a, b, smooth(k)); D.L.position.x = D.x0 - D.w * D.k; D.R.position.x = D.x1 + D.w * D.k; if (k >= 1) break; await wait(16); } },
  ding() { const c = Sound.ctx; if (!c) return; Sound.tone(1318, c.currentTime, 0.9, "sine", 0.12, Sound.sfxGain, { attack: 0.004 }); Sound.tone(1046, c.currentTime + 0.22, 1.2, "sine", 0.12, Sound.sfxGain, { attack: 0.004 }); },
  gong(f = 160, v = 0.2) { const c = Sound.ctx; if (!c) return; for (const [k, a, l] of [[1, 1, 3.6], [2.01, 0.5, 2.6], [2.76, 0.35, 1.8], [4.1, 0.16, 1]]) Sound.tone(f * k, c.currentTime, l, "sine", v * a, Sound.sfxGain, { attack: 0.004 }); },
  /* エレベーターに のる */
  async ride(d, to, from) {
    const g = Game, L = this.R["lift"], F = d.F, m = i => i < 0 ? 0 : F[i].m, nm = i => i < 0 ? "1階 ロビー" : F[i].name, here = Place.on, up = m(to) > m(from); if (g.busy) return; g.busy = !0; g.mode = "cut"; Sound.ui(); doAct(g.player.st, "push", 0.7); await wait(450); this.ding(); await this.door(here, 1);
    if (from < 0) { const e = here.lift; await this.walk([[e[0], 0, e[1] + 0.9], [e[0], 0, e[1] - 0.35]], 1.5); } else await this.walk([[0, 0, 0.9], [0, 0, 0.15]], 1.3); this.door(here, 0); await wait(300);
    L.d = d; L.rd = { a: m(from), b: m(to), k: 0, up }; await this.cut(L, [0, 0, -0.75], async () => { await wait(200); g.player.dir = 0; await this.walk([[this.sd || 0, 0, 0.35]], 1.1); }); g.busy = !0; g.mode = "cut"; this.door(L, 0); const w = this.ppl[0]; if (w) doAct(w.st, "bow", 1.4); UI.toast(up ? `上へ まいります。つぎは ${nm(to)}、${m(to)}メートルです` : `下へ まいります。${nm(to)}です`);
    const T0 = 4200 + Math.min(1800, Math.abs(m(to) - m(from)) * 6), t0 = performance.now(); let r = 0; while ((r = (performance.now() - t0) / T0) < 1 && Place.on === L) { L.rd.k = smooth(r); await wait(30); } L.rd.k = 1; if (Place.on !== L) { g.busy = !1; return; } this.ding(); if (w) doAct(w.st, "bow", 1.6); await wait(350); await this.door(L, 1); await this.walk([[0, 0, -0.95]], 1.3); g.busy = !1; g.mode = "play";
    if (to >= 0) return this.deck(d, to, 0); const lb = this.R["lob_" + d.id]; await this.cut(lb, [lb.lift ? lb.lift[0] : 0, 0, lb.lift ? lb.lift[1] - 0.3 : 0], async () => { lb.dr && (lb.dr.k = 1); this.door(lb, 1, 10); await this.walk([[lb.lift[0], 0, lb.lift[1] + 1.1]], 1.4); this.door(lb, 0); }, `${lb.name}`);
  },
  /* 建物の 前に「はいる」を つける */
  D: [],
  /* 入り口の 前で、歩けて だれも 立っていない 所 */
  spot(d) { if (d.ok) return d.sp; const z0 = d.Z + d.d / 2 + 0.9, L = []; for (let z = 0; z < 8; z += 0.4) for (const x of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.6, -2.6, 3.4, -3.4, 4.4, -4.4]) L.push([d.X + x, z0 + z, Math.abs(x) * 1.1 + z]); for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; for (const e of [0.9, 1.7, 2.6]) L.push([d.X + Math.sin(a) * (d.w / 2 + e), d.Z + Math.cos(a) * (d.d / 2 + e), 5 + e + (1 - Math.cos(a)) * 3]); } L.sort((a, b) => a[2] - b[2]); const F = Game.folk.filter(f => f.isle === d.isle), free = q => !blockedAt(q[0], q[1], 0.32) && !World.isWater(Math.floor(q[0]), Math.floor(q[1])) && World.walkable(Math.floor(q[0]), Math.floor(q[1])); const q = L.find(q => free(q) && !F.some(f => Math.hypot(f.x - q[0], f.z - q[1]) < 1.15)) || L.find(free) || L[0]; d.sp = [q[0], q[1]]; d.ok = F.length ? 1 : 0; return d.sp; },
  link(isle, m, run, name, label = "はいる", pick) { const I = ISLE[isle]; if (!I) return; LAND[isle].b.forEach((b, i) => { if (b[0] !== m || (pick && !pick(b, i))) return; const nm = typeof name === "function" ? name(b, i) : name, go = typeof run === "function" ? () => run(b, i) : () => this.go(this.R[run], "door", this.R[run].name); this.D.push({ id: `${isle}_${m}_${i}`, isle, name: nm, X: I.x + b[1], Z: I.z + b[2], w: b[5] || 3, d: b[6] || 2.4, go, label, rm: typeof run === "string" ? run : null }); }); },
};
const HP = Math.PI / 2;
const Grp = (t, a) => G([t].flat(5).filter(Boolean), a);
{
  wrapFn(World, "heightAt", (f, [x, z]) => { const r = f(); return !Place.gen && Place.in(x, z) ? r + Inn.dy : r; });
  wrapFn(Game, "camGoal", function (f, [t, a]) {
    const p = Place.on, s = p && p.inn, c = this.player; if (!s || this.eye || this.camMode !== "follow" || !c) return f(); const e = this.camera.aspect, v = e < 1 ? 40 : 30, l = Math.tan(v * Math.PI / 360) * e, D = clamp((Math.min(s.w, 3.9) + 0.3) / l, 10, e < 1 ? 27 : 19) * this.zoom, vis = D * l, k = clamp((s.w + 0.5 - vis) / 1.2, 0, 1), u = s.pitch || 0.56;
    a.set(lerp(p.x, clamp(c.x, p.x - Math.max(0, s.w - vis + 0.6), p.x + Math.max(0, s.w - vis + 0.6)), k), p.y + 0.95 + Inn.dy * 0.5, lerp(p.z - 0.5, c.z, s.d > 4.6 ? 0.6 : 0.35)); t.set(a.x, a.y + Math.sin(u) * D, a.z + Math.cos(u) * D); return v;
  });
  wrapFn(Game, "tickPlayer", function (f, [dt]) { if (Inn.mv && Inn.step(dt)) return; return f(); });
  wrapFn(Game, "moreTargets", function (f, [t]) { f(); if (this.ride || Room.on || Place.on || !this.isle) return; const p = this.player, L = World.lands[this.isle.id]; if (!this.isle.home && !(L && L.done)) return; for (const d of Inn.D) if (d.isle === this.isle.id && Math.abs(d.X - p.x) < 9 && Math.abs(d.Z - p.z) < 10) { const q = Inn.spot(d); t(q[0], q[1], 1.55, -0.12, () => ({ type: "innact", k: d.id, label: d.label, tag: d.name, run: d.go, x: q[0], y: 2, z: q[1] - 0.6 })); } });
  /* 店の人と 入り口が 近い とき: 入り口の まん前なら「はいる」、店の人の 近くなら「お店・話す」 */
  wrapFn(Game, "findTarget", function (f) { const r = f(); if (!r || r.type !== "folk" || Place.on || !this.isle) return r; const p = this.player; for (const d of Inn.D) if (d.isle === this.isle.id && d.sp && Math.hypot(d.sp[0] - p.x, d.sp[1] - p.z) < 0.7) return { type: "innact", k: d.id, label: d.label, tag: d.name, run: d.go, x: d.sp[0], y: 2, z: d.sp[1] - 0.6 }; return r; });
  wrapFn(Game, "actMore", function (f, [t]) { return t.type === "innact" ? t.run(t) : f(); });
  wrapFn(Night, "tick", function (f, [dt]) { f(); Inn.tick(dt); });
  wrapFn(World, "updateLight", function (f, [t, ...r]) { return Place.on && Place.on.inn && Place.on.id !== "lift" ? f(Place.on.inn.hr || 11, ...r) : f(); });
  wrapFn(Place, "drop", function (f) { Inn.mv = null; Inn.dy = 0; return f(); });
}
