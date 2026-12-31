"use strict";
/* いっしょに: 時間あわせ・建物の中でも 会える・ならんで / むかいあって 食べる・待ちの とりけし */
const Tg = {
  bd: null, tk: 0, S: null, last: 0, w: "", bk: 0, btn: {},
  me() { return Net.me() || ""; },
  /* ---- どの 建物に いるか ---- */
  key(p) { if (!p) return null; if (p.inn) return p.id === "lift" ? "lift:" + (p.d && p.d.id) : p.id; if (p.floor && p.d) return `f:${p.d.id}:${p.i}`; if (p.d && p.d.hall) return "h:" + p.d.id; return null; },
  name(p) { return p.inn ? p.id === "lift" ? "エレベーター" : p.name : p.floor ? `${p.d.name} ${p.name}` : p.d ? p.d.name : ""; },
  w0(o) { const w = o.pr && o.pr.w; return w && typeof w === "object" ? w : null; },
  pack() {
    const p = Place.on, k = this.key(p), S = Game.S, r = v => Math.round(v * 100) / 100, o = {}; if (k) { o.p = k; o.o = [r(p.x), r(p.y), r(p.z)]; o.n = this.name(p).slice(0, 24); o.b = Place.back ? [r(Place.back.x), r(Place.back.z)] : null; }
    const m = Game.meal; o.q = m ? [m.id, m.n, this.bk] : 0; if (!this.ct || performance.now() - this.ct > 2500 || this.cf) { this.ct = performance.now(); this.cf = 0; this.c = [Math.round(S.clock % 1440 * 10) / 10, this.tk, Oki.on ? 1 : 0]; } o.c = this.c; return o;
  },
  /* 相手の 位置を、じぶんの 画面の 建物に あわせる */
  fix(o) {
    const w = this.w0(o); o.where = null; if (!w || typeof w.p !== "string") { if (o.out) { o.out = 0; const m = o.pr && o.pr.m; o.room = Array.isArray(m) ? Net.num(m[5], 0, 9) | 0 : 0; } return; }
    o.where = Net.str(w.n, 24) || "建物の 中"; const p = Place.on; if (p && this.key(p) === w.p && Array.isArray(w.o) && Array.isArray(o.pr.m)) { const m = o.pr.m, f = (i, a, l) => a + clamp(Net.num(m[i], -1e4, 1e4) - Net.num(w.o[i], -1e4, 1e4), -l, l); o.tx = f(0, p.x, 12); o.ty = f(1, p.y, 5); o.tz = f(2, p.z, 12); o.room = Game.space(); o.out = 1; } else { o.room = 90; o.out = 1; }
  },
  /* ---- 時間 ---- */
  hm(c) { const m = Math.floor(((c % 1440) + 1440) % 1440); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; },
  shift(d, f) { const S = Game.S, d0 = Game.day; if (d < 0 && S.clock % 1440 + d < 0) d += 1440; S.clock += d; this.last = S.clock; if (Math.abs(d) > 15) { for (const q of S.flowers) World.syncFlower(q, S.clock); Game.refreshTrees(); World.dirtyShadow(!0); UI.toast(`${f.name}と 時間を あわせた (いま ${this.hm(S.clock)})`); } if (Game.day !== d0) Game.checkDay(); },
  time(dt) {
    const S = Game.S; if (this.S !== S) { this.S = S; this.last = S.clock; this.tk = 0; return; } const L = Net.list().filter(o => { const w = this.w0(o); return w && Array.isArray(w.c); });
    if (Math.abs(S.clock - this.last) > 6 && L.length) { this.tk = Math.max(this.tk, ...L.map(o => Net.num(this.w0(o).c[1], 0, 1e9))) + 1; this.cf = 1; } this.last = S.clock; if ((this.tt = (this.tt || 0) - dt) > 0) return; this.tt = 0.7; if (Game.mode === "cut" || Game.busy) return;
    const sea = Oki.on ? 1 : 0, now = performance.now(), q = []; for (const o of L) { const c = this.w0(o).c; if (o.cc !== c) { o.cc = c; o.cat = now; } if ((c[2] ? 1 : 0) !== sea || now - o.cat > 9000) continue; const t = Net.num(c[0], 0, 1440) + Math.min(3, (now - o.cat) / 1000) * MIN_PER_SEC; let d = ((t - S.clock % 1440) % 1440 + 2160) % 1440 - 720; q.push({ o, tk: Net.num(c[1], 0, 1e9), d }); }
    if (!q.length) return; const big = q.filter(e => Math.abs(e.d) >= 45); if (big.length) { const b = big.sort((a, b) => b.tk - a.tk || (a.o.id < b.o.id ? -1 : 1))[0]; if (b.tk > this.tk || (b.tk === this.tk && b.o.id < this.me())) { if (sea && Math.abs(b.d) > 180) return; this.shift(b.d, b.o); this.tk = b.tk; this.cf = 1; } return; }
    const a = q.reduce((m, e) => e.d > m.d ? e : m); if (a.d > 2.5) this.shift(a.d, a.o); // 少しの ずれは おくれている ほうが すすむ (あとには もどらない)
  },
  /* ---- 食べる ---- */
  pal(r = 2) { const p = Game.player; let b = null, d = r; for (const o of Net.list()) if (o.sit && o.near < d) { d = o.near; b = o; } return b; },
  taken(x, z, me) { return Net.list().some(o => o.room === Game.space() && Math.hypot(o.tx - x, o.tz - z) < 0.45) || (Place.on && Place.on.inn && Inn.ppl.some(a => Math.hypot(a.x - x, a.z - z) < 0.45)); },
  table(P0, q) {
    if (!P0 || Game.mode === "sit") return; const p = Game.player, T0 = q ? [q] : P0.inn.tb, L = []; for (const [x, z] of T0) { for (const e of [-1, 1]) L.push({ x: x + e * 0.74, z, d: -e * HP, tx: x, tz: z }); if (P0.inn.tb3) L.push({ x, z: z - 0.74, d: 0, tx: x, tz: z, th: 4 }); } const at = e => this.taken(P0.x + e.x, P0.z + e.z), fr = L.filter(e => !at(e)); if (!fr.length) { UI.toast("この テーブルは いっぱい!"); return; }
    const sc = e => (e.th || 0) + Math.hypot(P0.x + e.x - p.x, P0.z + e.z - p.z) - (Net.list().some(o => o.sit && o.room === Game.space() && Math.hypot(o.tx - P0.x - e.tx, o.tz - P0.z - e.tz) < 1) ? 9 : 0) + (Inn.ppl.some(a => Math.hypot(a.x - P0.x - e.tx, a.z - P0.z - e.tz) < 1) && !q ? 3 : 0);
    const s = fr.sort((a, b) => sc(a) - sc(b))[0]; Act.sit(s.x, s.z, 0.32, s.d)(); this.seat = { t: 1, tx: P0.x + s.tx, tz: P0.z + s.tz }; setTimeout(() => Game.mode === "sit" && !Game.meal && !UI.panelOpen && UI.foodPick(), 350);
  },
  /* ともだちの となりに すわる */
  async beside(f) {
    const g = Game, p = g.player; if (g.busy) return; if (g.mode === "sit") g.standUp(); if (g.mode !== "play") return; const P0 = Place.on;
    if (P0 && P0.inn && P0.inn.tb) { const q = P0.inn.tb.find(([x, z]) => Math.hypot(P0.x + x - f.tx, P0.z + z - f.tz) < 1.1); if (q) return this.table(P0, q); }
    let s = null, d = 1.1; const o = n => { const r = Math.hypot(n.x - f.tx, n.z - f.tz); if (r < d) { d = r; s = n; } }; if (!P0) { for (const n of World.furn.values()) FURN[n.id || (n.p && n.p.id)] && FURN[n.id || n.p.id].sit && o(n); if (!Room.on && g.isle) for (const n of World.seats[g.isle.id] || []) o(n); }
    if (s) g.sitOn(s); else { let k = 1, x, z; for (const e of [1, -1]) { x = f.tx + Math.cos(f.td) * 0.72 * e; z = f.tz - Math.sin(f.td) * 0.72 * e; k = e; if (!blockedAt(x, z, 0.2)) break; } g.sit = { back: { x: p.x, z: p.z }, f: null }; if (P0 && P0.inn) Inn.dy = clamp(f.ty - P0.y, 0, 0.9); p.x = x; p.z = z; p.dir = f.td; p.st.pose = "sit"; g.mode = "sit"; Sound.place(); }
    setTimeout(() => g.mode === "sit" && !g.meal && !UI.panelOpen && UI.foodPick(), 450);
  },
  /* 長いすに ふたりなら 左右に よる */
  share(dt) { const g = Game, s = g.sit, p = g.player; if (g.mode === "sit") { if (this.bd === null) this.bd = s && s.f ? s.f.p.rot * HP : p.dir; if (g.eye || this.we) p.dir = g.eye ? this.bd + clamp(Math.atan2(Math.sin(g.eye.yaw - this.bd), Math.cos(g.eye.yaw - this.bd)), -0.6, 0.6) : this.bd; this.we = !!g.eye; } else { this.bd = null; this.we = 0; } if (g.mode !== "sit" || !s || !s.f || this.seat) { this.off = 0; return; } const f = s.f; let o = null; for (const q of Net.list()) if (q.sit && q.room === g.space() && Math.hypot(q.tx - f.x, q.tz - f.z) < 0.85) o = q; const w = o ? (this.me() < o.id ? 0.33 : -0.33) : 0; this.off = lerp(this.off || 0, w, 1 - Math.exp(-dt * 6)); p.x = f.x + Math.cos(this.bd) * this.off; p.z = f.z - Math.sin(this.bd) * this.off; },
  drop(o) { if (o.ml) { Game.scene.remove(o.ml.g); o.ml = null; } o.st.bite = 0; },
  meals(dt) {
    for (const o of Net.list()) {
      const w = this.w0(o), q = w && Array.isArray(w.q) ? w.q : null, id = q && typeof q[0] === "string" && ITEMS[q[0]] && ITEMS[q[0]].cat === "food" ? q[0] : null; if (!id || !o.sit) { this.drop(o); continue; }
      let m = o.ml; if (!m || m.id !== id) { this.drop(o); m = o.ml = { id, n: 0, k: Net.num(q[2], 0, 1e9), bt: 9, g: Meal.mesh(id, !1, 0.34) }; Game.scene.add(m.g); } const n = Net.num(q[1], 0, Meal.N) | 0, k = Net.num(q[2], 0, 1e9);
      if (k !== m.k) { m.k = k; m.bt = 0; m.fx = 0; if (o.near < 3 && Game.meal && performance.now() - (this.bat || 0) < 700) this.sync(o); } m.bt += dt; if (n !== m.n && m.bt > 0.38) { m.n = n; m.g.userData.m.geometry = m.g.userData.S[n]; } const b = m.bt < 0.85 ? Math.sin(clamp(m.bt / 0.85, 0, 1) * Math.PI) ** 0.8 : 0; o.st.bite = b; o.st.nod = b * 0.16 + (m.bt > 0.42 && m.bt < 1.5 ? Math.sin(m.bt * 19) * 0.02 : 0);
      if (!m.fx && m.bt > 0.42) { m.fx = 1; if (o.near < 6) { FX.burst(o.x + Math.sin(o.dir) * 0.3, o.y + 0.5, o.z + Math.cos(o.dir) * 0.3, 0xf6e4b8, 4, 0.5, 0.45, 5); if (Sound.ctx) { const t = Sound.now(); for (let i = 0; i < 3; i++) Sound.puff(t + i * 0.16, { f: 1000 - i * 120, f2: 480, a: 0.012, d: 0.06, v: 0.035 }); } } }
      const vis = o.rig.root.visible, c = lerp(0.31, 0.27, b); m.g.visible = vis; m.g.position.set(o.x + Math.sin(o.dir) * c, o.y + lerp(0.27, 0.4, b) - m.g.userData.h * 0.32, o.z + Math.cos(o.dir) * c); m.g.rotation.set(0, o.dir, 0);
    }
  },
  /* ぱくっ が そろった */
  sync(o) { if ((this.sy || 0) > performance.now()) return; this.sy = performance.now() + 900; this.ns = (this.ns || 0) + 1; Game.emote(o, "♪", 1.1); Game.sayMe("♪", 1.1); Sound.ding || Inn.ding(); const p = Game.player; FX.burst((p.x + o.x) / 2, p.y + 1.2, (p.z + o.z) / 2, 0xffd0dc, 10, 1.2, 0.8, 1); if (this.ns === 1) UI.toast("いっしょに ぱくっ! いき ぴったり", null, "goal"); },
  look(on) { const g = Game, o = this.pal(2.4), p = g.player; if (!g.eye) g.setEye(!0); if (!g.eye) return; const b = this.bd === null ? p.dir : this.bd, a = o ? Math.atan2(o.x - p.x, o.z - p.z) : b, d = Math.atan2(Math.sin(a - b), Math.cos(a - b)); this.side = on; this.yaw = b + (on ? this.seat && Math.abs(d) < 0.7 ? d : clamp(d, -1.38, 1.38) : 0); g.eye.to = undefined; delete g.eye.to; this.pit = on ? this.seat ? -0.3 : -0.3 : -0.08; },
  /* ---- 待ちを やめる ---- */
  waiting() { const g = Game; if (Co.trip) return ["さそうのを やめる", () => g.modes.coop.call(g, !1, !0)]; if (g.mode === "coop" && Co.s && !Co.s.over) return [Co.s.ph === 0 ? "待つのを やめる" : "やめる", () => { Co.close(); Mini.hide(); g.mode === "coop" && (g.mode = "play"); Sound.cancel(); }]; if (g.mode === "coop" && !Co.s) return ["やめる", () => { Mini.hide(); g.mode = "play"; }]; if (g.mode === "okitug" && Oki.on && !(Oki.on.big && Oki.on.big.over)) return ["あきらめる", () => g.modes.okitug.call(g, !1, !0, 0.016)]; const j = JobDuo.on; if (j && j.me !== null && j.fr === null && g.mode === "play") return ["結果を 待つのを やめる", () => { JobDuo.on = null; UI.toast("ひとりの 点で おわりに した"); }]; if (Hall.run && Hall.run.duo && g.mode === "concert") return ["演奏を やめる", () => { Hall.stop(); g.mode = "play"; }]; return null; },
  bar() {
    if (!this.el) { this.el = h("div", { id: "tg-bar" }); $("hud").parentNode.append(this.el); } const g = Game, L = []; if (g.S && g.mode !== "title" && !UI.panelOpen && !UI.talking && !g.busy) {
      const w = this.waiting(); if (w) L.push(["×", ...w, 1]); if (g.mode === "sit") { const o = this.pal(2.4), eat = !!g.meal; { const u = !eat && Umibe.nap(); if (u) L.push(["n", u, () => Umibe.skip()]); } if (!eat) L.push(["m", "たべものを えらぶ", () => UI.foodPick(), 1]); if (o && !g.eye) L.push(["e", "くま目線で いっしょに", () => this.look(!0)]); if (o && g.eye) L.push(["s", this.side ? "前を 見る" : `${o.name}を 見る`, () => this.look(!this.side)]); if (!o && eat && !g.eye) L.push(["e", "手もとを 見る", () => this.look(!1)]); if (eat) L.push(["x", "食べるのを やめる", () => g.dropMeal()]); else L.push(["x", window.Rd && Rd.on ? Rd.w(Rd.on.r)[4] : "立つ", () => g.standUp()]); }
      if (Bag.here() && g.mode === "play") L.push(["v", "そうこ", () => Bag.vault()]);
    }
    const k = L.map(e => e[0] + e[1]).join("|"); if (k === this.bkk) return; this.bkk = k; this.el.textContent = ""; for (const [, t, f, pr] of L) this.el.append(h("button", { type: "button", class: "btn" + (pr ? " primary" : ""), on: { click: e => { e.stopPropagation(); Sound.ui(); f(); } } }, t)); this.el.hidden = !L.length;
  },
  tick(dt) {
    if (!Game.S || !Game.player) return; if (Game.mode !== "sit") { this.seat = null; this.ns = Game.meal ? this.ns : 0; } this.time(dt); this.share(dt); if (this.seat || Net.count || Game.mode) this.bar(); const e = Game.eye; if (e && this.yaw !== undefined) { if (Math.abs(Input.lookX || 0) > 0.2 || Game.mode !== "sit") this.yaw = undefined; else { e.yaw = angLerp(e.yaw, this.yaw, 1 - Math.exp(-dt * 6)); e.pitch = lerp(e.pitch, this.pit, 1 - Math.exp(-dt * 6)); if (Math.abs(Math.sin((e.yaw - this.yaw) / 2)) < 0.004 && Math.abs(e.pitch - this.pit) < 0.004) this.yaw = undefined; } }
    if (Net.room) { const w = this.pack(), j = JSON.stringify(w); if (j !== this.w) { this.w = j; Net.put({ w }); } }
  },
  /* 相手が いる 建物へ */
  async visit(f) {
    const w = this.w0(f); if (!w || typeof w.p !== "string") return !1; const k = w.p, say = f.where; if (k.startsWith("lift:")) { UI.toast(`${f.name}は エレベーターの 中。ついたら 行ける`); return !0; }
    let go = null; if (k.startsWith("f:")) { const [, id, i] = k.split(":"), d = Land.D.find(d => d.id === id); if (d && d.F && d.F[+i]) go = () => Land.enter(d, +i); } else if (k.startsWith("h:")) { const d = Land.D.find(d => d.id === k.slice(2)); if (d) go = () => d.open(); } else { const m = /^shop_([a-z]+)_([a-z]+)$/.exec(k), P0 = Inn.R[k] || (m && Mise.T[m[1]] && ISLE[m[2]] ? Mise.room(m[1], m[2], say) : null); if (P0) go = () => Inn.go(P0, "door", say); }
    if (!go) return !1; if (Place.on && this.key(Place.on) === k) return !0; const b = Array.isArray(w.b) ? w.b : null; if (b) await Game.hop(Net.num(b[0], MAP_X0, 280), Net.num(b[1], MAP_Z0, 280)); if (Game.mode === "play" && !Game.busy) await go(); return !0;
  },
};
{
  wrapFn(Net, "send", function (f) { const r = f(); if (this.room && Game.S && Game.player && Game.mode !== "title" && this.sent && !this.sent.w0) { this.sent.w0 = 1; Tg.w = ""; } return r; });
  wrapFn(Net, "tick", function (f, [dt]) { const L = this.list(); for (const o of L) if (!o.bot) { const a = o.where, n = this.count; Tg.fix(o); if (o.where && a !== o.where && a !== undefined && !Place.on && !Room.on) { const w = Tg.w0(o), b = w && w.b; if (Array.isArray(b) && Math.hypot(Net.num(b[0], -1e4, 1e4) - Game.player.x, Net.num(b[1], -1e4, 1e4) - Game.player.z) < 45) UI.toast(`${o.name}が「${o.where}」に 入った`); } } Tg.meals(dt); f(); });
  wrapFn(Net, "remove", function (f, [t]) { Tg.drop(t); return f(); });
  wrapFn(Game, "tickFx", function (f, [dt]) { f(); if (this.mode !== "title") Tg.tick(dt); });
  wrapFn(Game, "goFriend", async function (f, [t]) { if (t.where && await Tg.visit(t)) return; return f(); });
  /* 食べる */
  wrapFn(Game, "sayMe", function (f) { if (this.eye) return; return f(); });
  wrapFn(Game, "biteMeal", function (f) { const m = this.meal, b = m && m.bt; f(); if (m && m.bt === 0 && b > 0) { Tg.bk++; Tg.bat = performance.now(); } });
  wrapFn(Game, "tickMeal", function (f) { f(); const m = this.meal; if (m && m.q && this.eye && Tg.side && Tg.pal(2.4)) { m.q.position.y -= 0.045; m.q.position.z -= 0.02; } });
  wrapFn(Game, "startMeal", function (f) { f(); const o = this.meal && Tg.pal(2.4); if (o) { doAct(this.player.st, "gassho", 1.3); this.sayMe("♪", 1.2); if (!this.S.flags.duoEat) { this.S.flags.duoEat = 1; UI.toast(`${o.name}と いただきます! ボタンで ぱくっ。同時に 食べると いいことが あるよ`, null, "goal"); } } });
  wrapFn(Game, "endMeal", async function (f) { const o = Tg.pal(2.4), n = Tg.ns || 0; const r = await f(); if (o) { const S = this.S; S.cnt.eatduo = (S.cnt.eatduo || 0) + 1; mood(this.player.st, "joy", 3); this.emote(o, "♥", 1.8); this.sayMe("♥", 1.8); Act.once("eat2_" + S.cnt.eatduo % 1000, () => { const v = 60 + Math.min(5, n) * 20; Game.addHoney(v); UI.toast(`${o.name}と ごちそうさま! なかよし ハチミツ +${v}`, null, "goal"); }); Tg.ns = 0; this.checkTasks(); } return r; });
  wrapFn(Game, "foods", function (f) { const r = f(); return !r.length && this.mode === "sit" && Place.on && Place.on.inn && Place.on.inn.eat ? [{ id: "juice", n: 0, menu: 1 }] : r; });
  UI.foodPick = function () {
    const e = Place.on && Place.on.inn && Place.on.inn.eat, S = Game.S; this.openPanel("なにを 食べる?", e ? [{ id: "shop", label: "お店の メニュー" }, { id: "bag", label: "もってきた もの" }] : null, (t, b) => {
      if (t === "shop") { const r = h("div", { class: "rows" }); for (const [id, p] of Mise.menu(...e).filter(q => ITEMS[q[0]].cat === "food")) r.append(h("div", { class: "row" }, icon(id), h("div", { class: "r-main" }, h("h3", null, ITEMS[id].name), h("p", null, ITEMS[id].desc)), h("div", { style: "display:flex;flex-direction:column;gap:5px;align-items:flex-end" }, priceEl(p), h("button", { type: "button", class: "btn primary", disabled: S.honey < p, on: { click: () => { const c = Game.count(id); if (!Game.buy({ id, price: p }, !0) || Game.count(id) <= c) return; this.closePanel(); Game.startMeal(id); } } }, "食べる")))); b.append(r); return; }
      const L = S.inv.filter(q => ITEMS[q.id].cat === "food"); if (!L.length) { b.append(h("p", { class: "empty" }, "たべものを もっていません。お店で 買ったり、DIYで 作ったり しよう。")); return; } const s = h("div", { class: "grid" }); for (const q of L) s.append(h("button", { type: "button", class: "slot", "aria-label": ITEMS[q.id].name, title: ITEMS[q.id].name, on: { click: () => { this.closePanel(); Game.startMeal(q.id); } } }, icon(q.id), q.n > 1 ? h("span", { class: "n" }, q.n) : null)); b.append(s, h("p", { class: "note" }, "すわって 食べると、ききめが すこし 長くなります。"));
    });
  };
  Mise.eat = async (g, isle) => Tg.table(Inn.R[`shop_${g}_${isle}`] || Place.on);
  /* すわっている ともだち → となりに すわる */
  wrapFn(Game, "findTarget", function (f) { const r = f(); if (r && r.type === "friend" && r.f && r.f.sit) return { ...r, type: "beside", label: Place.on && Place.on.inn && Place.on.inn.tb ? "いっしょの 席へ" : "となりに すわる", tag: r.f.name }; return r; });
  wrapFn(Game, "actMore", function (f, [t]) { return t.type === "beside" ? Tg.beside(t.f) : f(); });
  wrapFn(Game, "touchFriend", async function (f, [t]) { const a = UI.ask; let hit = 0; UI.ask = function (n, x, L, o) { UI.ask = a; const M = [...L.slice(0, -1), "いっしょに 食べる", L[L.length - 1]]; return a.call(UI, n, x, M, o).then(i => { if (i === M.length - 2) { hit = 1; return L.length - 1; } return i >= M.length - 1 ? L.length - 1 : i; }); }; try { await f(); } finally { UI.ask = a; } if (hit && Net.friends.has(t.id)) { const P0 = Place.on; if (P0 && P0.inn && P0.inn.tb) Tg.table(P0); else { const s = P0 ? null : this.seatNear(5); s && !Tg.taken(s.x, s.z) ? this.sitOn(s) : this.toggleSit(); } setTimeout(() => Net.emit("eatinv", t), 500); UI.toast(`${t.name}を さそった。となりに 来てくれるのを 待とう`); } });
  Net.on.eatinv = async f => { if (!["play", "sit"].includes(Game.mode) || Game.busy || UI.panelOpen || UI.talking || Game.meal) { UI.toast(`${f.name}が「いっしょに 食べよう」と さそっている`, null, "goal"); return; } Game.sit && Game.standUp(); Game.mode = "dialog"; Sound.welcome(); const n = await UI.ask(f.name, "いっしょに 食べよう!", ["となりに すわる", "あとで"], { voice: 1.8 }); if (Game.mode === "dialog") Game.mode = "play"; if (n || !Net.friends.has(f.id)) { Net.emit("eatno", f); return; } if (f.near > 14) await Game.goFriend(f); await wait(300); Tg.beside(f); };
  Net.on.eatno = f => UI.toast(`${f.name}は いまは おなか いっぱい みたい`);
  /* ふたりが よく 見える カメラ */
  wrapFn(Game, "camGoal", function (f, [t, a]) {
    const v = f(), p = this.player; if (this.eye && this.mode === "sit" && p) { const o = Tg.side && Tg.pal(2.4), w = o ? clamp((1.75 - Math.hypot(o.x - p.x, o.z - p.z)) * 0.62, 0, 0.62) : 0; Tg.bk2 = lerp(Tg.bk2 || 0, w, 1 - Math.exp(-(this.sdt || 0.016) * 5)); if (Tg.bk2 > 0.005 && o) { const e = Math.atan2(p.x - o.x, p.z - o.z), fw = Tg.seat || Tg.bd === null ? 0 : Tg.bk2 * 0.35, dx = Math.sin(e) * Tg.bk2 + Math.sin(Tg.bd || 0) * fw, dz = Math.cos(e) * Tg.bk2 + Math.cos(Tg.bd || 0) * fw; t.x += dx; a.x += dx; t.z += dz; a.z += dz; t.y += Tg.bk2 * 0.12; a.y += Tg.bk2 * 0.12; } return v; } Tg.bk2 = 0; const k = this.camMode === "follow" && !this.eye && this.mode === "sit" && (this.meal || Tg.seat) ? 1 : 0; Tg.zk = lerp(Tg.zk || 0, k, this.camMode === "follow" && k ? 1 - Math.exp(-(this.sdt || 0.016) * 4) : 0.25); if (!k || !p) { Tg.zk = 0; return v; } const o = Tg.pal(2.4), mx = o ? (p.x + o.x) / 2 : Tg.seat ? Tg.seat.tx : p.x, mz = o ? (p.z + o.z) / 2 : Tg.seat ? Tg.seat.tz : p.z, l = Math.tan(v * Math.PI / 360) * this.camera.aspect, D = clamp((o || Tg.seat ? 1.5 : 1.15) / l, 4.6, 9.5), u = 0.36, z = Tg.zk, X = mx, Y = p.y + 0.62, Z = mz;
    a.set(lerp(a.x, X, z), lerp(a.y, Y, z), lerp(a.z, Z, z)); t.set(lerp(t.x, X, z), lerp(t.y, Y + Math.sin(u) * D, z), lerp(t.z, Z + Math.cos(u) * D, z)); return v;
  });
  /* かたほうが やめたら、もう かたほうも すぐ とまる */
  wrapFn(Co, "close", function (f, [quiet]) { const s = this.s; if (s && !s.over && !quiet && s.ph === 1 && s.f && !s.f.bot && Net.friends.has(s.f.id)) Net.emit("costop", s.f, s.n); return f(); });
  Net.on.costop = (f, [n]) => { const s = Co.s; if (s && !s.over && s.n === n) { Co.close(!0); Net.co = null; Mini.hide(); UI.toast(`${f.name}が やめた`); } };
  /* 同時に さそった とき: まちを ゆずりあわない */
  wrapFn(Co, "tick", function (f, a) { const s = this.s; if (s && s.ph === 0 && Game.mode === "coop") for (const o of Net.list()) { const c = !o.bot && this.read(o); if (!c || c.ph !== 0 || Math.hypot(c.x - s.x, c.z - s.z) > 24) continue; if (Tg.me() > o.id) { const n = s; this.close(!0); Game.mode = "play"; Tg.jn = o.id; this.join(o); if (!this.s) Net.co = null; break; } else if (!s.tie) { s.tie = 1; s.t = 0; } } return f(); });
  wrapFn(Net.on, "trip", function (f, [t, [a]]) { if (Co.trip && ["savanna", "gala", "home"].includes(a)) { if (Tg.me() > t.id) { Co.trip = null; Mini.hide(); Game.mode = "play"; Net.emit("tripok", t, a); Co.depart(a, t, 1); } return; } return f(); });
  wrapFn(Net.on, "tripno", function (f, [t]) { if (!Co.trip) return; (Co.trip.no = Co.trip.no || new Set()).add(t.id); f(); if (Co.trip && Net.list().every(o => Co.trip.no.has(o.id))) { Co.trip = null; Mini.hide(); Game.mode === "coop" && (Game.mode = "play"); } });
  wrapFn(Net.on, "jobinv", function (f, [t, [id]]) { const o = JobDuo.on; if (o && o.id === id) { o.name = t.name; return; } if (o && o.me === null && Tg.me() > t.id) { JobDuo.on = null; UI.toast(`${t.name}は 「${(Jobs.J(id) || {}).name || "べつの しごと"}」を えらんだみたい。ひとりで つづけよう`); return; } return f(); });
  wrapFn(Net.on, "okibig", function (f, [t, [n, id, k]]) { const o = Oki.on, b = o && o.big; if (b && o.trip === n && !b.over && b.t < 5) { if (Tg.me() > t.id) { if (b.s.id === id) { b.n = Net.num(k, 1, 1e9, 1); return; } Oki.stopTug(); return f(); } return; } return f(); });
  let jt = 0; wrapFn(Co, "tripTick", function (f, [dt]) { f(); const j = JobDuo.on; if (j && j.me !== null && j.fr === null) { jt += dt; if (jt > 60) { jt = 0; JobDuo.on = null; UI.toast(`${j.name}の けっかが 来ないので、ひとりの 点で おわりに した`); } } else jt = 0; });
  /* エレベーターに いっしょに のる */
  wrapFn(Inn, "ride", function (f, [d, to, from]) { this.sd = 0; if (Net.count && !Tg.li) { const m = Net.list().find(o => o.room === Game.space() && o.near < 6); if (m) { this.sd = 0.36; Net.emit("lift", null, d.id, to, from); } } else if (Tg.li) this.sd = -0.36; return f(); });
  Net.on.lift = async (f, [id, to, from]) => { const d = Land.D.find(e => e.id === id), p = Place.on, i = Net.num(from, -1, 3) | 0, j = Net.num(to, -1, 3) | 0; if (!d || !d.lob || !p || Game.busy || !["play", "sit"].includes(Game.mode) || UI.panelOpen || f.near > 6 || (i < 0 ? p !== d.lob : p !== d.F[i]) || (j >= 0 && !d.F[j]) || i === j) return; Game.sit && Game.standUp(); UI.toast(`${f.name}と いっしょに のろう!`); Tg.li = 1; try { await Inn.ride(d, j, i); } finally { Tg.li = 0; } };
  TASKS.push({ id: "eat2", name: "ともだちと いっしょに 食べる", honey: 800, test: a => !!(a.cnt && a.cnt.eatduo) });
}
