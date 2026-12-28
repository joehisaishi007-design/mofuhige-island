"use strict";
{
  const inner = animateRig;
  animateRig = function (rig, st, dt) {
    const r = rig.root, x = r.position.x, y = r.position.y, z = r.position.z, d = r.rotation.y, now = performance.now();
    inner(rig, st, dt);
    if (rig.kind === "turtle") return;
    // すわる/立つ: まえかがみ → 腰をおろす → すとん
    const sk = st.sk || 0;
    if (sk > 0 && sk < 1) {
      const c = Math.sin(sk * Math.PI), dn = sk > 0.8 ? Math.sin((sk - 0.8) / 0.2 * Math.PI) : 0;
      rig.hip.rotation.x += c * 0.4; rig.head.rotation.x += c * 0.16 - dn * 0.12;
      rig.armL.rotation.x -= c * 0.55; rig.armR.rotation.x -= c * 0.55;
      rig.hip.position.y -= dn * 0.03;
    }
    let m = st.mo;
    if (!m || m.rig !== rig || now - m.at > 400) {
      st.mo = { rig, at: now, tx: x, ty: y, tz: z, tr: d, vx: x, vy: y, vz: z, vr: d, step: 0, ao: 0, g: null, dx: 0, dy: 0, dz: 0 };
      if (st._sq) { rig.hip.scale.set(1, 1, 1); st._sq = 0; }
      return;
    }
    m.at = now;
    const step = Math.hypot(x - m.tx, z - m.tz), cut = Mot.cut();
    if (step > 0.3 + m.step * 3 && step < 4.4 && !cut) {
      const seat = sk > 0 && sk < 1 && step < 1.5;
      m.g = { x: m.vx, y: m.vy, z: m.vz, t: 0, k: 0, seat, dur: seat ? (st.pose === "sit" || st.pose === "eat" ? 0.86 : 0.66) : clamp(0.46 + step * 0.09, 0.5, 0.82), h: seat ? 0.05 : clamp(0.22 + step * 0.13, 0.25, 0.7) };
    } else if (step > 4.4 || cut) m.g = null;
    if (step < 0.3 + m.step * 3) m.step = lerp(m.step, step, 0.3);
    const dd = Mot.wrap(d - m.tr);
    if (Math.abs(dd) > 0.4 && (st.speed || 0) < 0.05 && !cut) m.ao = Mot.wrap(m.vr - d);
    else if (cut) m.ao = 0;
    m.ao *= Math.exp(-dt * 8.5);
    if (Math.abs(m.ao) < 0.002) m.ao = 0;
    let vx = x, vy = y, vz = z;
    if (m.g) {
      const g = m.g; g.t += dt; g.k = g.t / g.dur;
      const e = Mot.ease((g.k - 0.16) / (g.seat ? 0.62 : 0.68)), arc = 4 * g.h * e * (1 - e);
      vx = lerp(g.x, x, e); vz = lerp(g.z, z, e); vy = lerp(g.y, y, e) + arc;
      if (!g.seat) {
        const sq = g.k < 0.16 ? -Math.sin(g.k / 0.16 * Math.PI) * 0.14 : g.k > 0.84 ? -Math.sin((g.k - 0.84) / 0.16 * Math.PI) * 0.12 : 0.07 * Math.sin(e * Math.PI);
        rig.hip.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5); st._sq = 1;
        const a = Math.sin(e * Math.PI);
        rig.armL.rotation.x -= a * 1.1; rig.armR.rotation.x -= a * 1.1; rig.legL.rotation.x += a * 0.5; rig.legR.rotation.x -= a * 0.3;
      }
      if (g.k >= 1) { m.g = null; if (st._sq) { rig.hip.scale.set(1, 1, 1); st._sq = 0; } }
    }
    m.dx = vx - x; m.dy = vy - y; m.dz = vz - z;
    r.position.x += m.dx; r.position.y += m.dy; r.position.z += m.dz; r.rotation.y += m.ao;
    m.tx = x; m.ty = y; m.tz = z; m.tr = d; m.vx = vx; m.vy = vy; m.vz = vz; m.vr = d + m.ao;
  };
  const wrap = (o, n, f) => { const g = o[n]; o[n] = function (...a) { return f.call(this, (...b) => g.apply(this, b.length ? b : a), a); }; };
  wrap(Game, "tickFx", function (f, a) { f(); Mot.tick(a[0]); });
  const yo = t => { const p = Game.player; Game.pop(t, p.x, p.y + 1.75, p.z); };
  wrap(Game, "toggleSit", function (f) { const m = this.mode; f(); if (m === "play" && this.mode === "sit") yo("よいしょ"); });
  wrap(Game, "sitOn", function (f) { const m = this.mode; f(); if (m !== "sit") yo("よいしょ"); });
  wrap(Game, "standUp", function (f) { f(); this.busy || yo("よっ"); });
  // 目線カメラも いっしょに なめらかに
  const off = [0, 0, 0], last = [0, 0, 0]; let was = null;
  wrap(Game, "camGoal", function (f, a) {
    const v = f();
    if (!this.eye || Mot.cut()) { was = null; return v; }
    const p = a[0], n = [p.x, p.y, p.z];
    if (was) for (let i = 0; i < 3; i++) if (Math.abs(n[i] - was[i]) > (i === 1 ? 0.12 : 0.3) && Math.abs(n[i] - was[i]) < 4.5) off[i] = last[i] - n[i];
    was = n;
    for (let i = 0; i < 3; i++) { off[i] *= Math.exp(-(this.sdt || 0.016) * 5); last[i] = n[i] + off[i]; }
    a[0].set(last[0], last[1], last[2]); a[1].x += off[0]; a[1].y += off[1]; a[1].z += off[2];
    return v;
  });
  // つりざお・あみは すっと 出て、すっと しまう
  wrap(Game, "startFishing", function (f) { const b = this.fish; f(); if (this.fish && this.fish !== b) Mot.popIn(this.fish.rod); });
  wrap(Game, "endFishing", function (f) { const o = this.fish; if (o) Mot.ghostOut(o.rod, this.player.rig.root); f(); });
}
/* 音量: おんがく と こうかおん を べつべつに */
{
  const vol = (v, base) => v <= 0 ? 0 : base * Math.pow(v / 70, 1.6);
  const get = k => { const s = Game.S && Game.S.set; if (!s) return 70; const v = s[k === "bgm" ? "bv" : "sv"]; return typeof v === "number" && isFinite(v) ? clamp(v, 0, 100) : s[k] === false ? 0 : 70; };
  Sound.applyVol = function () {
    if (!this.bgmGain) return;
    const t = this.ctx.currentTime;
    this.bgmGain.gain.setTargetAtTime(vol(this.bgmOn === false ? 0 : get("bgm"), 0.5), t, 0.12);
    this.sfxGain.gain.setTargetAtTime(vol(this.sfxOn === false ? 0 : get("sfx"), 0.8), t, 0.04);
  };
  const init = Sound.init; Sound.init = function (...a) { const h = !!this.bgmGain, r = init.apply(this, a); h || this.applyVol(); return r; };
  Sound.setBgm = function (on) { this.bgmOn = on; this.applyVol(); };
  Sound.setSfx = function (on) { this.sfxOn = on; this.applyVol(); };
  const last = { bgm: 70, sfx: 70 };
  Game.setVol = function (k, v) { const s = this.S.set; v = clamp(Math.round(v), 0, 100); if (v > 0) last[k] = v; s[k === "bgm" ? "bv" : "sv"] = v; s[k] = v > 0; k === "bgm" ? Sound.setBgm(v > 0) : Sound.setSfx(v > 0); };
  UI.volRow = function (k, name) {
    const v = get(k), out = h("b", { class: "vol-n" }, v ? String(v) : "オフ"), rng = h("input", { type: "range", min: "0", max: "100", step: "5", value: String(v), class: "vol", "aria-label": name + "の 音量" });
    const mute = h("button", { type: "button", class: "btn vol-m", "aria-pressed": v ? "false" : "true" }, v ? "オフにする" : "オンにする");
    const set = (n, snd) => { Game.setVol(k, n); rng.value = String(n); rng.style.setProperty("--v", n + "%"); out.textContent = n ? String(n) : "オフ"; mute.textContent = n ? "オフにする" : "オンにする"; mute.setAttribute("aria-pressed", n ? "false" : "true"); if (snd && k === "sfx" && n) Sound.ui(); };
    rng.style.setProperty("--v", v + "%");
    rng.addEventListener("input", () => set(+rng.value));
    rng.addEventListener("change", () => { set(+rng.value, 1); Game.save(); });
    mute.addEventListener("click", () => { set(get(k) ? 0 : last[k], 1); Game.save(); });
    return h("div", { class: "toggle-row vol-row" }, h("span", null, name), h("div", { class: "vol-c" }, rng, out, mute));
  };
}
/* 手が とどく ところの ものは、直接 タップでも OK */
POSES.pick = { face: "joy", f: (t, a, e) => { const s = Math.sin(clamp(e / 0.55, 0, 1) * Math.PI); t.hx = 0.62 * s; t.hy = -0.07 * s; t.nx = 0.2 * s; t.aL = [-1.15 * s, 0, 0.1]; t.aR = [-1.3 * s, 0, -0.1]; } };
{
  const pick0 = Game.pickUp;
  Game.pickUp = function (g, ...a) {
    const o = g && g.obj, p = this.player, had = World.groundItems.includes(g);
    const c = o && o.clone(true), r = pick0.call(this, g, ...a);
    if (c && had && !World.groundItems.includes(g)) {
      p.dir = Math.atan2(g.x - p.x, g.z - p.z); doAct(p.st, "pick", 0.55);
      this.scene.add(c); const s = c.scale.clone(), q = c.position.clone();
      Mot.tween(0.42, k => { c.position.set(lerp(q.x, p.x, k), lerp(q.y, p.y + 0.8, k) + Math.sin(k * Math.PI) * 0.5, lerp(q.z, p.z, k)); c.scale.copy(s).multiplyScalar(Math.max(0.05, 1 - k * 0.8)); }, () => this.scene.remove(c));
    }
    return r;
  };
  const keyOf = t => t.g || t.n || t.b || t.f || t.tr || t.rk || t.e || t.s || t.c || t.k || t.id || "";
  Game.reach = function (r0) {
    const p = this.player, x = p.x, z = p.z, d = p.dir, out = [];
    const add = () => { const t = this.findTarget(); if (t && t.type !== "water" && !out.some(o => o.type === t.type && keyOf(o) === keyOf(t))) out.push(t); };
    try {
      add();
      if (!this.ride) for (const r of r0) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; p.dir = a; p.x = x + Math.sin(a) * r; p.z = z + Math.cos(a) * r; add(); }
    } finally { p.x = x; p.z = z; p.dir = d; }
    return out;
  };
  Game.tapAt = function (sx, sy) {
    if (this.mode !== "play" || this.busy || UI.panelOpen || UI.talking || this.fly || Mot.cut()) return false;
    const best = list => {
      let b = null, bd = 1e9;
      for (const t of list) {
        const a = this.toScreen(t.x, this.player.y + 0.15, t.z), c = this.toScreen(t.x, Math.max(0.3, (t.y || 1) - 0.2), t.z);
        const ux = c[0] - a[0], uy = c[1] - a[1], k = clamp(((sx - a[0]) * ux + (sy - a[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1);
        const lim = ["tree", "house", "shop", "folk", "merch", "bench"].includes(t.type) ? 74 : 50, q = Math.hypot(sx - a[0] - ux * k, sy - a[1] - uy * k);
        if (q < lim && q < bd) { bd = q; b = t; }
      }
      return b;
    };
    const t = best(this.reach([0.7, 1.5]));
    if (t) { this.target = null; this.tgT = 0; Input.buzz(12); this.act(t); return true; }
    // 水面を タップ → そちらを 向いて つり
    if (!this.ride && !Room.on && this.S.tools.rod) {
      const v = new T.Vector3(sx / this.vw * 2 - 1, 1 - sy / this.vh * 2, 0.5).unproject(this.camera), o = this.camera.position, k = (WATER_Y - o.y) / (v.y - o.y), p = this.player;
      const wx = o.x + (v.x - o.x) * k, wz = o.z + (v.z - o.z) * k, d = Math.hypot(wx - p.x, wz - p.z);
      if (k > 0 && d < 3.4 && World.isWater(Math.floor(wx), Math.floor(wz))) { const b = p.dir; p.dir = Math.atan2(wx - p.x, wz - p.z); const w = this.findTarget(); if (w && w.type === "water") { this.target = null; this.act(w); return true; } p.dir = b; }
    }
    if (best(this.reach([2.6, 3.8, 5]))) { const p = this.player; this.pop("もうすこし 近くへ", p.x, p.y + 1.75, p.z); }
    return false;
  };
  let s = null; const v = $("view");
  v.addEventListener("pointerdown", e => { s = UI.talking || $("app").classList.contains("eye-clean") ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; }, true);
  v.addEventListener("pointermove", e => { if (s && e.pointerId === s.id && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12) s = null; });
  v.addEventListener("pointercancel", () => { s = null; });
  v.addEventListener("pointerup", e => {
    if (!s || e.pointerId !== s.id) return;
    const q = s; s = null; if (e.timeStamp - q.t > 600) return;
    const b = v.getBoundingClientRect(); Game.S && Game.mode === "play" && Game.tapAt(e.clientX - b.left, e.clientY - b.top);
  });
}
