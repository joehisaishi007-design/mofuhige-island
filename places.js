"use strict";
/* 名所の ほしゅう ききん → のぼれる 展望台 / コンサートホール */
const nf = n => Math.round(n).toLocaleString("ja-JP");
const wrapFn = (o, n, f) => { const g = o[n]; if (!g) return; o[n] = function (...a) { return f.call(this, (...b) => g.apply(this, b.length ? b : a), a); }; };
const Place = {
  on: null, back: null, fol: !1,
  // p: {x,z,y,r, inside(dx,dz,rad)→はいれない?, target(player)→target, show(), hide(), space}
  async go(p, sx = 0, sz = 1.3, say) {
    const g = Game, c = g.player; g.busy = !0; g.mode = "cut"; g.eye && g.setEye(!1); Sound.ui(); await UI.fade(!0);
    if (!this.on) { this.back = { x: c.x, z: c.z }; this.fol = g.S.follow; g.S.follow = !1; } else this.on.hide();
    p.show(); this.on = p; c.x = p.x + sx; c.z = p.z + sz; c.dir = sz > 2 ? Math.PI : 0; c.y = p.y; stopAct(c.st); c.st.pose = "stand"; g.vista = 0; g.target = null;
    g.snapCamera(); World.dirtyShadow(!0); await wait(260); g.mode = "play"; g.busy = !1; await UI.fade(!1); say && UI.toast(say, null, "goal"); Net.sent = {};
  },
  drop() { if (!this.on) return; const p = Game.player; this.on.hide(); this.on = null; if (p && this.back) { p.x = this.back.x; p.z = this.back.z; p.dir = 0; p.y = World.heightAt(p.x, p.z); } if (Game.S) Game.S.follow = this.fol; World.dirtyShadow(!0); },
  async leave() { const g = Game; g.eye && g.setEye(!1); g.busy = !0; g.mode = "cut"; Sound.ui(); await UI.fade(!0); this.drop(); g.snapCamera(); g.mode = "play"; g.busy = !1; await UI.fade(!1); g.save(); },
  in(x, z) { const o = this.on; return !!o && Math.abs(x - o.x) < o.r + 3 && Math.abs(z - o.z) < o.r + 3; },
};
/* ---- ききん ---- */
const Fund = {
  st(id) { const S = Game.S; if (!S.fund || typeof S.fund !== "object") S.fund = {}; const f = S.fund[id] || (S.fund[id] = { p: 0, done: 0, step: 0 }); f.p = Math.max(0, +f.p || 0); return f; },
  panel(d) {
    UI.openPanel(d.title, null, (t, b) => {
      const s = this.st(d.id), S = Game.S, left = d.goal - s.p;
      b.append(h("p", { class: "note" }, `あつまった ハチミツ ${nf(s.p)} / ${nf(d.goal)}`), h("div", { class: "bar", style: "height:16px" }, h("i", { style: `width:${s.p / d.goal * 100}%` })), h("p", { class: "note" }, `もっている ハチミツ ${nf(S.honey)}。何回に 分けても だいじょうぶ。季節の ものを よその島で 売ると よく かせげる。`));
      const c = h("div", { class: "center" });
      for (const n of [500, 1000, 5000, 20000]) c.append(h("button", { type: "button", class: "btn", disabled: S.honey < n || left < n, on: { click: () => this.give(d, n) } }, nf(n)));
      c.append(h("button", { type: "button", class: "btn primary", disabled: !S.honey, on: { click: () => this.give(d, Math.min(S.honey, left)) } }, "ぜんぶ きふする"));
      b.append(c, h("div", { class: "rows", style: "margin-top:12px" }, d.steps.map((x, i) => h("div", { class: "row" + (s.p >= d.goal * (i + 1) / 4 ? " done" : "") }, h("span", { class: "check" }), h("div", { class: "r-main" }, h("h3", null, x), h("p", null, `${nf(d.goal * (i + 1) / 4)} で`))))));
    });
  },
  give(d, n) {
    const s = this.st(d.id); n = Math.min(n, Game.S.honey, d.goal - s.p); if (n <= 0) return;
    Game.addHoney(-n); s.p += n; Sound.coin(); const k = Math.floor(s.p / d.goal * 4 + 1e-9);
    if (k > (s.step || 0)) { s.step = k; if (k < 4) { Sound.fanfare(); UI.toast(`${d.steps[k - 1]} … できた!`, null, "goal"); } }
    Game.save(); if (s.p >= d.goal) { UI.closePanel(); this.done(d); } else UI.refresh();
  },
  async done(d) {
    const g = Game, s = this.st(d.id), p = g.player; g.busy = !0; g.mode = "cut"; Sound.build && Sound.build(); await UI.fade(!0);
    s.done = 1; Land.tick(!0); World.dirtyShadow(!0); await wait(500); g.snapCamera(); await UI.fade(!1); Sound.fanfare(); doAct(p.st, "cheer", 3);
    for (let i = 0; i < 9; i++) { FX.burst(d.X + rand(-4, 4), rand(5, 11), d.Z + rand(-1, 3), pick([0xff6a4a, 0xffd24a, 0x7ad0f2, 0xffffff]), 50, 3.6, 1.4, 1.3); Sound.firework && Sound.firework(); await wait(240); }
    g.busy = !1; g.mode = "dialog"; await UI.say(d.who, d.thanks, { voice: d.voice || 1.1, color: "#c0402a" });
    g.mode = "play"; if (d.gift && ITEMS[d.gift]) await g.give({ items: [[d.gift, 1]] }); UI.toast(d.doneT, null, "goal"); g.checkTasks(); g.save();
  },
  async talk(d) {
    const s = this.st(d.id), g = Game, who = { voice: d.voice || 1.1, color: "#c0402a" }; g.mode = "dialog";
    if (s.done) return d.open();
    if (!s.seen) { s.seen = 1; for (const x of d.ask) await UI.say(d.who, x, who); }
    g.mode = "play"; this.panel(d);
  },
};
/* ---- のぼれる 名所 ---- */
const Land = {
  // id, 建物, 名前, もくひょう, 階 [高さm, 名前, y?], 色1, 色2, 係, 脚つき?
  LIST: [
    ["tokyotower", "tokyo", "東京タワー", 100000, [[150, "メインデッキ", 9], [250, "トップデッキ", 15.5]], 0xe5502f, 0xfbf6ee, "タワーの 係の ポン", 1],
    ["skytree", "tokyo", "スカイツリー", 150000, [[350, "天望デッキ", 12], [450, "天望回廊", 19]], 0x7fb0c8, 0xf2f6f8, "ツリーの 係の ソラ", 1],
    ["tsuten", "osaka", "通天閣", 80000, [[87, "黄金の 展望台", 8.5], [94, "屋外 展望台", 13]], 0xb8c4cc, 0xf6d25a, "ビリケンばんの トラ", 1],
    ["pagoda", "kyoto", "五重塔", 70000, [[55, "最上層"]], 0x8a3f2a, 0xf2e3c4, "お寺の ぼんさん"],
    ["eiffel", "paris", "エッフェル塔", 150000, [[116, "2階 展望台", 9], [276, "最上階", 17]], 0x9a7048, 0xe8d8b8, "塔ばんの ギュスターヴ", 1],
    ["windmill", "dutch", "大きな風車", 60000, [[30, "風車の てっぺん"]], 0x8a5a34, 0xf6efe2, "粉ひきの ヤン", 0, 0, -15],
    ["tokeidai", "hokkaido", "白い とけい台", 60000, [[20, "とけい台の 屋上"]], 0xc0392b, 0xfbf9f4, "とけい係の トキ"],
    ["shinjutou", "china", "真珠の塔", 130000, [[263, "真珠の 展望室", 10], [350, "宇宙の カプセル", 16.5]], 0xc84a7a, 0xe8d8e0, "塔の 係の リン", 1],
    ["akatou", "russia", "赤い 城壁の塔", 80000, [[71, "鐘つき台"]], 0xb03a2a, 0xe8dcc8, "衛兵の ミハイル"],
    ["jiyuu", "usa", "自由の くまの像", 120000, [[93, "王かんの 展望台"]], 0x6fb09a, 0xe8f2ec, "公園レンジャーの サム"],
    ["kukul", "mexico", "太陽の 階段ピラミッド", 70000, [[30, "頂上の 神殿"]], 0xc79a5e, 0xf2e3c4, "案内人の ソル"],
    ["pisa", "italy", "かたむいた塔", 90000, [[56, "塔の てっぺん"]], 0xe8dcc4, 0xfaf4e6, "修理師の ピエロ"],
    ["indomon", "india", "大きな門", 70000, [[42, "門の 屋上"]], 0xd9a066, 0xf6e6c4, "門ばんの ラジ"],
    ["shimatou", "australia", "赤白 灯台", 60000, [[38, "灯台の 上"]], 0xd84a3a, 0xfbf6ee, "灯台もりの マット"],
    ["koelndom", "germany", "二本塔の 大聖堂", 120000, [[97, "南塔の 展望台"]], 0x8f8b86, 0xf0ece4, "塔もりの マルタ", 0],
    ["sorafune", "singapore", "空の舟", 140000, [[200, "空中庭園"]], 0x5f9ab8, 0xf2f6f8, "支配人の メイ"],
    ["shimatou", "gala", "岩の とうだい", 60000, [[38, "灯台の 上"]], 0xd84a3a, 0xfbf6ee, "研究員の ダーウィ"],
  ],
  D: [], scope: 0,
  init() {
    for (const [m, isle, name, goal, fl, R, W, who, legs, bx, bz] of this.LIST) {
      const I = ISLE[isle], e = I && LAND[isle].b.find(b => b[0] === m && (bz === undefined || (b[1] === bx && b[2] === bz))); if (!e) continue;
      const w = e[5] || 4.6, dp = e[6] || 4.6, ht = e[7] || 6;
      const d = { id: isle + "_" + m, isle, name, goal, R, W, who, legs, X: I.x + e[1], Z: I.z + e[2], w, d: dp, ht, title: `${name} ほしゅう ききん`, gift: "m_" + isle, doneT: `${name}に のぼれるように なった!`,
        steps: ["土台を なおす", "階段と エレベーターを なおす", "てすりと まどを なおす", "きれいに ぬりなおして かんせい!"],
        ask: [`たいへんなんです…。${name}が 古くなって、あちこち こわれて きちゃって。`, `なおすには ハチミツが ${nf(goal)} ひつよう。どうか、ほしゅうの お金を あつめて もらえませんか?`, "なおったら、いちばんに 上まで ごあんないします!"], thanks: `なおりました! ほんとうに ありがとう! ${name}に、いつでも のぼって ください!` };
      d.F = fl.map(([mm, n, y], i) => this.floor(d, i, mm, n, y || ht + 0.35));
      d.open = async () => { const o = d.F.map(f => `${f.name}へ (${f.m}m)`), n = await UI.ask(who, `ようこそ! ${name}に のぼりますか?`, [...o, "やめる"], { voice: 1.1, color: "#c0402a" }); Game.mode = "play"; if (n < o.length) await this.enter(d, n); };
      this.D.push(d);
    }
  },
  floor(d, i, m, name, y) {
    const r = d.legs ? (i ? 2.9 : 3.7) : clamp(Math.max(d.w, d.d) * 0.55, 2.8, 3.8), me = this;
    return { d, i, m, name, x: d.X, z: d.Z, y, r, space: 3, floor: 1, cover: d.legs,
      blocked(dx, dz, q) { return Math.hypot(dx, dz) > r - 0.05 || (Math.abs(dx) < 0.62 + q && Math.abs(dz) < 0.62 + q); },
      target(p) {
        const dx = p.x - d.X, dz = p.z - d.Z; if (Math.abs(dx) < 1.1 && dz > 0 && dz < 2) return { type: "lift", label: "のりば", tag: "エレベーター", x: d.X, y: y + 1.9, z: d.Z + 0.6 };
        for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + Math.PI / 4, q = r - 0.35, x = d.X + Math.sin(a) * q, z = d.Z + Math.cos(a) * q; if (Math.hypot(p.x - x, p.z - z) < 1) return { type: "scope", k: "s" + k, a, label: "のぞく", tag: "ぼうえんきょう", x, y: y + 1.2, z }; } return null;
      },
      show() { if (!this.g) this.g = me.deck(this); this.g.visible = !0; me.look(d); }, hide() { this.g && (this.g.visible = !1); me.scope = 0; const o = this; setTimeout(() => me.look(o.d), 0); } };
  },
  async enter(d, i) { const f = d.F[i]; await Place.go(f, 0, 1.3, `${f.name} (${f.m}m) に ついた!`); const S = Game.S, s = Fund.st(d.id); s.up = 1; S.flags.towerTip || (S.flags.towerTip = 1, setTimeout(() => UI.toast("ぼうえんきょうや「くま目線」で 遠くの島まで 見わたせる"), 1500)); Game.checkTasks(); },
  find(d) {
    if (d.obj) return d.obj; const L = World.lands[d.isle]; if (!L || !L.done) return null; let b = null, bd = 1.6; const v = new T.Vector3();
    for (const g of [L.far, L.near]) g && g.traverse(o => { if (!o.userData || !o.userData.body) return; o.getWorldPosition(v); const q = Math.hypot(v.x - d.X, v.z - d.Z); if (q < bd) { bd = q; b = o; } });
    if (b) { d.rx = b.rotation.x; d.rz = b.rotation.z; } return d.obj = b;
  },
  fence(d) {
    if (d.fx) return d.fx; const g = [], X = d.w / 2 + 0.45, Z = d.d / 2 + 0.45, H = Math.min(6.4, d.ht * 0.6), n = Math.max(2, Math.round(H / 1.2));
    for (const x of [-X, X]) for (const z of [-Z, Z]) g.push(stick(TUBE, 0xb0b8bc, [x, 0, z], [x, H, z], 0.05));
    for (let i = 1; i <= n; i++) { const y = i * H / n; for (const s of [-1, 1]) { g.push(stick(TUBE, 0xb0b8bc, [-X, y, s * Z], [X, y, s * Z], 0.035), stick(TUBE, 0xb0b8bc, [s * X, y, -Z], [s * X, y, Z], 0.035)); if (i % 2) g.push(P("box", 0xc79a5e, { p: [0, y, s * Z], s: [X * 2, 0.06, 0.4], ao: 0 })); } }
    for (let i = -2; i <= 2; i++) g.push(P("cone", 0xf07030, { p: [i * 1.1, 0.25, Z + 0.6], s: [0.17, 0.5, 0.17] }), P("cyl", 0xfaf6ee, { p: [i * 1.1, 0.25, Z + 0.6], s: [0.11, 0.09, 0.11], ao: 0 }));
    for (let i = 0; i < 8; i++) g.push(box(i % 2 ? 0xf0b83c : 0x4a3a34, (i - 3.5) * 0.5, 0.75, Z + 0.35, 0.5, 0.2, 0.06, 0));
    const o = new T.Group(); o.add(bake(G(g), MAT.flat), label("ほしゅう中", 1.5, 0.42, "#fff6e2", "#c0402a", { p: [0, 1.25, Z + 0.41], line: "#f0b83c" })); o.position.set(d.X, 0.1, d.Z); World.group.add(o); return d.fx = o;
  },
  look(d) {
    const S = Game.S; if (!S) return; const near = Game.isle && Game.isle.id === d.isle && !Room.on, dn = Fund.st(d.id).done, on = Place.on && Place.on.d === d, o = this.find(d);
    if (o) { if (d.legs) o.visible = !on; const k = dn || d.hall ? 0 : 0.18 / Math.max(3, d.w); o.rotation.z = d.rz + k; o.rotation.x = d.rx - k * 0.5; }
    if (near && !dn) this.fence(d); if (d.fx) d.fx.visible = near && !dn;
  },
  tick(all) { for (const d of this.D) if (all || (Game.isle && Game.isle.id === d.isle) || (d.fx && d.fx.visible)) this.look(d); },
  deck(f) {
    const d = f.d, R = d.R, W = d.W, q = [], n = 16, r = f.r + 0.35, all = new T.Group();
    q.push(P("cyl", 0xd8c4a4, { p: [0, -0.12, 0], s: [r, 0.24, r], ao: 0.1 }), P("cyl", 0x9c7a58, { p: [0, 0.005, 0], s: [r - 0.5, 0.03, r - 0.5], ao: 0 }), P("cyl", 0xe8d8b8, { p: [0, 0.015, 0], s: [1.45, 0.03, 1.45], ao: 0 }));
    for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU, p = (t, y, e = r - 0.1) => [Math.sin(t) * e, y, Math.cos(t) * e]; q.push(stick(TUBE, W, p(a, 0), p(a, 1.72), 0.045), stick(TUBE, R, p(a, 0.62), p(b, 0.62), 0.05), stick(TUBE, W, p(a, 1.72), p(b, 1.72), 0.055), stick(BAR, 0xf4ead8, p(a, 0.2), p(b, 0.2), 0.05, 0.36)); }
    q.push(box(0xf6efe2, 0, 0.95, 0, 1.15, 1.9, 1.15), box(0xb8c4cc, 0, 0.72, 0.58, 0.72, 1.4, 0.05), box(0x7f8f9a, 0, 0.72, 0.61, 0.03, 1.4, 0.03, 0), box(R, 0, 1.95, 0, 1.3, 0.12, 1.3));
    if (f.i === 0) { const x = -f.r * 0.47, z = -f.r * 0.4; q.push(P("cyl", 0x6a4a34, { p: [x, 0.4, z], s: [0.3, 0.06, 0.3], ao: 0 }), stick(TUBE, 0x6a4a34, [x, 0, z], [x, 0.4, z], 0.05), P("cyl", 0xfaf6ee, { p: [x, 0.48, z], s: [0.07, 0.1, 0.07], ao: 0 })); for (const s of [-1, 1]) q.push(P("cyl", 0xd86a4a, { p: [x + s * 0.5, 0.16, z + s * 0.1], s: [0.18, 0.32, 0.18] })); }
    const t = []; for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + Math.PI / 4, x = Math.sin(a) * (f.r - 0.35), z = Math.cos(a) * (f.r - 0.35); t.push(stick(TUBE, 0x5a6a7a, [x, 0, z], [x, 0.78, z], 0.06), stick(TUBE, 0x3f7fb0, [x - Math.sin(a) * 0.2, 0.9, z - Math.cos(a) * 0.2], [x + Math.sin(a) * 0.26, 0.96, z + Math.cos(a) * 0.26], 0.12), P("sphere", 0xf6d25a, { p: [x, 0.8, z], s: 0.1, ao: 0 })); }
    const g = new T.Group(); g.add(bake(G(q), MAT.flat, { receive: !0 }), bake(G(t), MAT.flat), label(`${f.name} ${f.m}m`, 1.1, 0.24, "#" + R.toString(16).padStart(6, "0"), "#fff6e2", { p: [0, 1.66, 0.6], line: "#fbf6ee" }));
    const gl = new T.Mesh(new T.CylinderGeometry(r - 0.1, r - 0.1, 1.05, n, 1, !0), new T.MeshBasicMaterial({ color: 0xbfe6f2, transparent: !0, opacity: 0.13, side: T.DoubleSide, depthWrite: !1 })); gl.position.y = 1.18; g.add(gl); g.position.set(d.X, f.y, d.Z); all.add(g); f.body = g;
    if (d.legs) {
      const L = [], yb = f.y - 0.2, w = y => 0.5 + 3.4 * Math.pow(1 - y / (f.y + 5), 2.2);
      for (let k = 0; k < 4; k++) { const sx = k & 1 ? 1 : -1, sz = k & 2 ? 1 : -1; let l = null; for (let j = 0; j <= 9; j++) { const y = yb * j / 9, c = [sx * w(y), y, sz * w(y)]; if (l) L.push(stick(TUBE, j % 4 > 1 ? W : R, l, c, 0.13)); l = c; } }
      for (let j = 1; j <= 8; j++) { const y = yb * j / 9, e = w(y), y2 = yb * (j - 1) / 9, e2 = w(y2); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), m = (u, v, hh) => [u * c - v * s, hh, u * s + v * c]; L.push(stick(TUBE, R, m(-e, e, y), m(e, e, y), 0.06), stick(TUBE, j % 4 > 1 ? W : R, m(-e2, e2, y2), m(e, e, y), 0.045)); } }
      const lg = bake(G(L), MAT.flat); lg.position.set(d.X, 0, d.Z); all.add(lg);
    }
    World.group.add(all); return all;
  },
};
Land.init();
{
  wrapFn(World, "heightAt", (f, [x, z]) => !Place.gen && Place.in(x, z) ? Place.on.y : f());
  for (const n of ["growLands", "finishLand"]) wrapFn(World, n, f => { const g = Place.gen; Place.gen = 1; try { return f(); } finally { Place.gen = g; } });
  const b0 = blockedAt; blockedAt = function (x, z, r) { return Place.in(x, z) ? !!Place.on.blocked(x - Place.on.x, z - Place.on.z, r) : b0(x, z, r); };
  wrapFn(Game, "findTarget", function (f) { return Place.on ? Place.on.target(this.player) : f(); });
  const spot = d => { if (d.sp) return d.sp; const z0 = d.Z + d.d / 2 + 0.9; let q = [d.X, z0 + 0.6]; for (let r = 0; r < 6; r += 0.4) { let ok = 0; for (const s of [0, 1, -1, 2, -2]) if (!b0(d.X + s, z0 + r, 0.3)) { q = [d.X + s, z0 + r]; ok = 1; break; } if (ok) break; } return d.sp = q; };
  Land.spot = spot;
  wrapFn(Game, "moreTargets", function (f, [t]) {
    f(); if (this.ride || Room.on || !this.isle) return;
    for (const d of Land.D) if (d.isle === this.isle.id && World.lands[d.isle] && World.lands[d.isle].done) { const q = spot(d), dn = Fund.st(d.id).done; t(q[0], q[1], 2.2, -0.3, () => ({ type: "fund", k: d.id, d, label: dn ? (d.hall ? "はいる" : "のぼる") : "話す", tag: dn ? d.name : `こわれた ${d.name}`, x: q[0], y: 2.2, z: q[1] - 0.6 })); }
  });
  wrapFn(Game, "actMore", async function (f, [t]) {
    if (t.type === "fund") return Fund.talk(t.d);
    if (t.type === "scope") { this.player.dir = t.a; this.setEye(!0); if (this.eye) { this.eye.yaw = t.a; this.eye.pitch = -0.07; Land.scope = 1; Place.on.body.visible = !1; UI.toast("なぞって 見わたそう"); } return; }
    if (t.type === "lift") { this.mode = "dialog"; const p = Place.on, o = p.d.F.filter(x => x !== p), n = await UI.ask(null, "どこへ 行く?", [...o.map(x => x.name + "へ"), "下に おりる", "やめる"]); this.mode = "play"; n < o.length ? await Land.enter(p.d, o[n].i) : n === o.length && await Place.leave(); return; }
    if (t.type === "hall") return Hall.act(t);
    return f();
  });
  wrapFn(Game, "setEye", function (f) { f(); if (!this.eye) { Land.scope = 0; Place.on && Place.on.body && (Place.on.body.visible = !0); } });
  wrapFn(Game, "camGoal", function (f) { const v = f(); return this.eye && Land.scope && Place.on ? v * 0.36 : v; });
  wrapFn(Game, "vistaCam", function (f, [, , e]) { if (!Place.on) return f(); this.vista = 0; return e; });
  wrapFn(Game, "upCam", function (f) { if (!Place.on) return f(); const h = World.heightAt, y = this.player.y; World.heightAt = () => y; try { return f(); } finally { World.heightAt = h; } });
  wrapFn(Game, "space", function (f) { return Place.on ? Place.on.space : f(); });
  wrapFn(Game, "save", function (f) { if (!Place.on) return f(); const p = this.player, x = p.x, z = p.z, s = this.sit, fo = this.S.follow; p.x = Place.back.x; p.z = Place.back.z; this.sit = null; this.S.follow = Place.fol; try { f(); } finally { p.x = x; p.z = z; this.sit = s; this.S.follow = fo; } });
  for (const n of ["hop", "sailTo", "warpTo", "applyState", "sleep"]) wrapFn(Game, n, function (f) { Place.on && Place.drop(); return f(); });
  let t = 0; wrapFn(Game, "tickFx", function (f, [dt]) { f(); if (this.mode === "title" || !this.S) return; if (Place.on && Place.on.floor) World.growLands(3, Place.on.x, Place.on.z); if ((t -= dt) < 0) { t = 0.5; Land.tick(); } });
  TASKS.push({ id: "tower", name: "名所を 1つ なおして のぼる", honey: 3000, test: a => !!(a.fund && Object.values(a.fund).some(x => x.up)) },
    { id: "tower5", name: "名所を 5つ なおす", honey: 20000, test: a => Object.values(a.fund || {}).filter(x => x.done).length >= 5, prog: a => [Math.min(5, Object.values(a.fund || {}).filter(x => x.done).length), 5] });
  UI.fundList = function () {
    this.openPanel("名所の ほしゅう", null, (t, b) => {
      b.append(h("p", { class: "note" }, "こわれた 名所の 前で「話す」と、ほしゅうの お金を きふできます。なおすと 上に のぼったり、中に 入ったり できます。"));
      const rows = h("div", { class: "rows" });
      for (const d of Land.D) { const s = Fund.st(d.id), kn = (Game.S.isle[d.isle] || {}).v; rows.append(h("div", { class: "row" + (s.done ? " done" : "") }, h("span", { class: "check" }), h("div", { class: "r-main" }, h("h3", null, kn ? d.name : "？？？", h("span", { class: "tagc" }, kn ? ISLE[d.isle].name : "まだ 行っていない島")), h("p", null, s.done ? (d.hall ? "演奏会を ひらける" : "のぼれる") : `${nf(s.p)} / ${nf(d.goal)}`), s.done ? null : h("div", { class: "bar" }, h("i", { style: `width:${s.p / d.goal * 100}%` }))))); }
      b.append(rows);
    });
  };
  wrapFn(UI, "isleRows", function (f, [e]) { e.append(h("div", { class: "center", style: "margin:0 0 10px" }, h("button", { type: "button", class: "btn", on: { click: () => { Sound.ui(); this.fundList(); } } }, "名所の ほしゅうを 見る"))); f(); });
}
