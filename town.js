"use strict";
/* 町の くらし: ふたりで しごと・住人の おねがいボード・きょうのミッションの ついか */
/* ---- きょうの ミッション ---- */
DAILY.push(
  { id: "job1d", name: "しごとを 1つ する", n: 1, ev: "job", honey: 250, ok: () => Object.keys(Jobs.st().cert).length > 0 },
  { id: "job3d", name: "しごとを 3つ する", n: 3, ev: "job", honey: 600, ok: () => Object.keys(Jobs.st().cert).length > 1 },
  { id: "job80d", name: "しごとで 80点いじょうを とる", n: 1, ev: "job80", honey: 400, ok: () => Object.keys(Jobs.st().cert).length > 0 },
  { id: "cond", name: "演奏会を ひらく", n: 1, ev: "con", honey: 400, ok: t => Object.keys(t.fund || {}).some(k => k.startsWith("hall_") && t.fund[k].done) },
  { id: "pet3d", name: "どうぶつを 3回 なでる", n: 3, ev: "pet", honey: 180 },
  { id: "pet6d", name: "どうぶつを 6回 なでる", n: 6, ev: "pet", honey: 300, ok: t => t.proj && t.proj.boat },
  { id: "saild", name: "よその島へ 行く", n: 1, ev: "sail", honey: 200, ok: t => t.proj && t.proj.boat },
  { id: "sail3d", name: "3つの 島を めぐる", n: 3, ev: "sail", honey: 450, ok: t => t.proj && t.proj.boat && visitedOf(t) >= 3 },
  { id: "shund", name: "しゅんの ものを 3つ 手に 入れる", n: 3, ev: "shun", honey: 260 },
  { id: "climbd", name: "展望台から けしきを 見る", n: 1, ev: "climb", honey: 300, ok: t => Object.values(t.fund || {}).some(x => x.up) },
  { id: "okid", name: "沖の漁に 出る", n: 1, ev: "oki", honey: 500, ok: t => !!(t.oki && t.oki.trips > 0) },
  { id: "wishd", name: "おねがいボードの おねがいを かなえる", n: 1, ev: "wish", honey: 350, ok: t => t.proj && t.proj.boat },
  { id: "eat3d", name: "たべものを 3つ 食べる", n: 3, ev: "eat", honey: 280 },
);
wrapFn(Game, "petCrit", function (f, [t]) { const r = f(); if (!t.a.co || t.pet) { this.bump("pet"); Wish.ev("pet", t.a.id); } return r; });
wrapFn(Place, "go", async function (f, [p]) { const r = await f(); p && p.floor && Game.bump("climb"); return r; });
wrapFn(Game, "sailTo", async function (f, [k]) { const a = this.isle && this.isle.id, r = await f(); if (this.isle && this.isle.id !== a && !this.isle.home) this.bump("sail"); return r; });
wrapFn(Oki, "depart", async function (f) { const r = await f(); this.on && Game.bump("oki"); return r; });
wrapFn(Game, "addItem", function (f, [id, n = 1]) { const r = f(); if (r && ITEMS[id] && ITEMS[id].shun) this.bump("shun", n); return r; });

/* ---- ふたりで しごと ---- */
const JobDuo = {
  on: null, last: 0,
  ask(id) { UI.closePanel(); if (!Net.count) return; if (!Jobs.can(id)) { UI.toast("この しごとは きょうは もう おしまい。また あした!"); return; } Net.emit("jobinv", null, id); this.begin(id, (Net.list()[0] || {}).name || "ともだち"); UI.toast("ともだちにも 声を かけたよ。ふたりの 点を あわせよう!", null, "goal"); },
  begin(id, name) { this.on = { id, name, me: null, fr: null, live: null, at: performance.now() }; Jobs.start(id); },
  got(sc) { const o = this.on; if (!o || o.me !== null) return; o.me = sc; o.end = performance.now(); Net.emit("jobres", null, o.id, sc); this.check(); if (this.on && o.fr === null) UI.toast(`${o.name}の けっかを まっています…`); },
  check() {
    const o = this.on; if (!o || o.me === null || o.fr === null) return; this.on = null; const t = o.me + o.fr, m = t >= 180 ? 4 : t >= 140 ? 3 : t >= 90 ? 2 : 1, j = Jobs.st(), b = j.duo || (j.duo = {}), rec = t > (b[o.id] || 0); if (rec) b[o.id] = t; j.med += m; Game.S.cnt.jobduo = (Game.S.cnt.jobduo || 0) + 1;
    setTimeout(() => { Sound.fanfare(); UI.toast(`ふたり あわせて ${t}点!${rec ? " 新きろく!" : ""} なかよしボーナス メダル +${m}`, null, "goal"); if (t >= 160 && Game.mode === "play") doAct(Game.player.st, "cheer", 2.4); }, 2600); Game.checkTasks(); Game.save();
  },
};
Net.on.jobinv = (f, [id]) => {
  const o = Jobs.J(id); if (!o || JobDuo.on || Jobs.run) return; const c = Jobs.st().cert[o.cert];
  if (!["play", "sit"].includes(Game.mode) || Game.busy || UI.panelOpen || UI.talking) { UI.toast(`${f.name}が 「${o.name}」に さそっている!`, null, "goal"); return; }
  if (!c) { UI.toast(`${f.name}が 「${o.name}」に さそっている! 先に 講習を うけよう`, null, "goal"); return; }
  if (!Jobs.can(id)) { Net.emit("jobno", null, id); UI.toast(`${f.name}が 「${o.name}」に さそっている! (きょうは もう 3回 はたらいた)`); return; }
  (async () => { const m = Game.mode; Game.mode = "dialog"; Sound.ui(); const n = await UI.ask(f.name, `いっしょに 「${o.name}」の しごとを しよう! ふたりの 点を あわせると メダルが ふえるよ。`, ["やる!", "あとで"], { voice: 1.2, color: "#3f7fc8" }); Game.mode = m; if (n === 0) JobDuo.begin(id, f.name); else Net.emit("jobno", null, id); })();
};
Net.on.jobno = (f, [id]) => { if (JobDuo.on && JobDuo.on.id === id) { JobDuo.on = null; UI.toast(`${f.name}は いま 手が はなせないみたい`); } };
Net.on.jobres = (f, [id, sc]) => { const o = JobDuo.on; if (!o || o.id !== id) return; o.fr = Net.num(sc, 0, 100); o.name = f.name; if (o.me === null && Jobs.run) Jobs.run.say(`${f.name}は ${o.fr}点!`, "#9ad8ff", 1.4); JobDuo.check(); };
Net.on.jobsc = (f, [id, sc]) => { const o = JobDuo.on; if (o && o.id === id && o.fr === null) o.live = Net.num(sc, 0, 100); };
wrapFn(Jobs, "play", async function (f, [id, opt = {}]) { const s = await f(); const o = JobDuo.on; if (o && o.id === id && !opt.easy) { if (s === null) { JobDuo.on = null; Net.emit("jobno", null, id); } else JobDuo.got(s); } if (s !== null && !opt.easy && !opt.title) { Game.bump("job"); s >= 80 && Game.bump("job80"); Wish.ev("job", id, s); } return s; });
wrapFn(Jobs, "tick", function (f, [dt]) {
  f(); const g = this.run, o = JobDuo.on; if (!g || !o || o.id !== g.id) return; const c = this.cv.getContext("2d"), v = o.fr !== null ? o.fr : o.live; c.setTransform(g.r * g.k, 0, 0, g.r * g.k, g.ox * g.r, g.oy * g.r);
  JD.box(c, 3, 3, 100, 19, 9, "#1a2a4ac0", "#9ad8ff", 1.5); JD.t(c, `${String(o.name).slice(0, 5)} ${v === null ? "…" : v + "点"}${o.fr !== null ? "✓" : ""}`, 53, 13, 10.5, "#fff"); if ((JobDuo.last -= dt) < 0 && !g.over) { JobDuo.last = 2.5; Net.emit("jobsc", null, g.id, clamp(Math.round(g.score()), 0, 100)); }
});
// あんないじょに「ふたりで」ボタン
wrapFn(Jobs, "panel", function (f, a) {
  const op = UI.openPanel; UI.openPanel = function (t, tabs, draw, ...r) { UI.openPanel = op; return op.call(this, t, tabs, (k, b) => { draw(k, b); if (k !== "job" || !Net.count) return; const j = Jobs.st(), n = b.querySelector(".note"); n && n.after(h("p", { class: "note", style: "color:#2f5a9a" }, "👫 ともだちと つながっています。「ふたりで」を おすと、おなじ しごとを いっしょに できます。")); [...b.querySelectorAll(".rows>.row")].forEach((e, i) => { const o = JOBS[i]; if (!o || !j.cert[o.cert]) return; const x = e.lastElementChild; x.remove(); e.append(h("div", { style: "display:flex;flex-direction:column;gap:6px;align-items:stretch" }, x, Jobs.btn("ふたりで", () => JobDuo.ask(o.id)))); if (j.duo && j.duo[o.id]) e.querySelector("p").append(`・ふたりで ${j.duo[o.id]}点`); }); }, ...r); };
  try { return f(); } finally { UI.openPanel = op; }
});

/* ---- 住人の おねがいボード ---- */
const Wish = {
  GIFT: [[3, "r_card", "ありがとうの よせがき"], [8, "r_music", "くまの オルゴール"], [15, "r_balloon", "ききゅうの ランプ"], [25, "r_fountain", "しあわせの 噴水"], [40, "r_gold", "黄金の くまの像"]],
  SAY: {
    food: ["「{x}」を 食べてみたいなあ。{y}に 売っているんだって。", "夢に 出てきたの、「{x}」が! {y}の お店で 見かけたら 買ってきて。", "たんじょう日に 「{x}」を プレゼントしたいんです。{y}の 名物だとか。"],
    pet: ["{y}に いる「{x}」に よろしく 伝えて! なでて あげてほしいな。", "「{x}」が さみしがってないか しんぱい。{y}で なでてきて くれる?"],
    job: ["「{x}」さんが 足りなくて こまっています! 70点いじょうで お願いします。", "きょうの「{x}」、だれか かわりに やって くれないかな。70点 とれたら ばんざい!"],
    fish: ["{y}の 川で 釣れる「{x}」を 見てみたい! 1ぴき とどけて。", "絵に かきたいので「{x}」を 1ぴき。{y}に いるそうです。"],
    crop: ["いま しゅんの「{x}」が ほしいです。{y}で とれるんだって。"],
  },
  st() { const S = Game.S; if (!S.wish || typeof S.wish !== "object") S.wish = { d: 0, L: [], n: 0, got: {} }; const w = S.wish; w.n = Math.max(0, Math.floor(+w.n || 0)); if (!w.got || typeof w.got !== "object") w.got = {}; if (!Array.isArray(w.L)) w.L = []; w.L = w.L.filter(q => q && this.ok(q)); if (w.d !== Game.day) { w.d = Game.day; w.L = this.roll(Game.day); } return w; },
  ok(q) { return q.k === "job" ? !!Jobs.J(q.id) : q.k === "pet" ? !!ANIMAL_BY_ID[q.id] : !!ITEMS[q.id]; },
  open() { return Game.S.proj && Game.S.proj.boat; },
  roll(d, salt = 0) {
    const R = seeded(d * 977 + 13 + salt * 71), S = Game.S, isl = ISLES.filter(i => !i.home && !i.special && S.isle[i.id] && S.isle[i.id].v).map(i => i.id), vis = isl.length ? isl : AWAY.slice(0, 3).map(i => i.id), pick = a => a[Math.floor(R() * a.length)], L = [], sold = k => [...((STALL2[k] || {}).goods || []), ...((ISLE_LIFE[k] || {}).goods || [])].map(g => g[0]);
    const mk = { food: () => { const k = pick(vis), a = sold(k).filter(i => ITEMS[i] && ITEMS[i].cat === "food"); return a.length && { id: pick(a), y: k }; }, pet: () => { const k = pick(vis), a = ANIMALS.filter(q => q.isle === k && !q.prop && !q.co); return a.length && { id: pick(a).id, y: k }; }, job: () => { const a = JOBS.filter(o => Jobs.st().cert[o.cert]); return a.length && { id: pick(a).id }; }, fish: () => { if (!S.tools.rod) return null; const k = pick(vis), a = FISH.filter(q => q.isle === k && q.zone === "river" && q.w >= 9); return a.length && { id: pick(a).id, y: k }; }, crop: () => { const k = pick(vis), a = Shun.at(k); return a.length && { id: pick(a).id, y: k }; } };
    const G = [...Array(18).keys()], kinds = ["food", "pet", "job", "fish", "crop", "food", "pet"]; for (let t = 0; t < 60 && L.length < 3; t++) { const k = pick(kinds); if (L.filter(q => q.k === k).length >= (k === "food" ? 2 : 1)) continue; const q = mk[k](); if (!q || L.some(e => e.id === q.id)) continue; const v = k === "job" ? 700 : k === "pet" ? 420 : k === "fish" ? 520 : Math.round((ITEMS[q.id].price || 100) * 2.4 / 10) * 10 + 260; L.push({ k, id: q.id, y: q.y || "", g: G.splice(Math.floor(R() * G.length), 1)[0], s: Math.floor(R() * this.SAY[k].length), v, ok: 0 }); }
    return L;
  },
  name(q) { return q.k === "job" ? Jobs.J(q.id).name : q.k === "pet" ? ANIMAL_BY_ID[q.id].name : ITEMS[q.id].name; },
  text(q) { return this.SAY[q.k][q.s % this.SAY[q.k].length].replace("{x}", this.name(q)).replace("{y}", q.y && ISLE[q.y] ? ISLE[q.y].name : "しま"); },
  ev(k, id, sc) { if (!this.open()) return; for (const q of this.st().L) if (!q.ok && q.k === k && q.id === id && (k !== "job" || sc >= 70)) this.done(q); },
  give(q) { if (q.ok || Game.count(q.id) < 1) return; Game.removeItem(q.id, 1); this.done(q); UI.refresh(); },
  done(q) {
    const w = this.st(); q.ok = 1; w.n++; Game.addHoney(q.v); Game.S.cnt.wish = (Game.S.cnt.wish || 0) + 1; Sound.fanfare(); UI.toast(`${JD.GUEST[q.g][2]}の おねがいを かなえた! ハチミツ +${nf(q.v)}・スタンプ +1`, null, "goal"); Game.bump("wish");
    if (w.L.length && w.L.every(e => e.ok)) { const b = 500 + w.L.length * 200; Game.addHoney(b); setTimeout(() => UI.toast(`きょうの おねがい ぜんぶ達成! ボーナス ハチミツ +${nf(b)}`, null, "goal"), 1500); }
    const g = this.GIFT.find(e => e[0] <= w.n && !w.got[e[1]]); if (g) { w.got[g[1]] = 1; Game.addItem(g[1], 1, !0); setTimeout(() => { Sound.get(); UI.toast(`スタンプ ${g[0]}こ! 「${g[2]}」を もらった!`, g[1], "goal"); }, 2800); } Game.checkTasks(); Game.save();
  },
  face(n, m = "normal") { const g = JD.GUEST[n], im = JD.pic("g" + n, () => makeAnimal(g[0], g[1]), m); return h("img", { src: im.src, alt: "", style: "width:58px;height:58px;flex:none;border-radius:16px;background:#fff" }); },
  panel() {
    UI.openPanel("おねがいボード", null, (t, b) => {
      if (!this.open()) { b.append(h("p", { class: "note" }, "よその島へ 行けるように なると、住人たちの おねがいが とどきます。まずは 桟橋で 「くまの小舟」を 作ろう。")); return; }
      const w = this.st(), rows = h("div", { class: "rows" }), nx = this.GIFT.find(e => !w.got[e[1]]); b.append(h("p", { class: "note" }, "毎日 3つ、あたらしい おねがいが とどきます。とどけものは どこからでも ここで わたせます。"));
      for (const q of w.L) { const it = !["pet", "job"].includes(q.k), n = it ? Game.count(q.id) : 0, ic = q.k === "job" ? h("div", { class: "job-i" }, Jobs.J(q.id).em) : (() => { const e = icon(q.id); e.style.cssText = "width:52px;height:52px;border-radius:12px;background:#fff;flex:none"; return e; })(); rows.append(h("div", { class: "row" + (q.ok ? " done got" : ""), style: "align-items:center" }, this.face(q.g, q.ok ? "joy" : "normal"), h("div", { class: "r-main" }, h("h3", null, JD.GUEST[q.g][2], q.ok ? h("span", { class: "tagc" }, "ありがとう!") : null), h("p", null, q.ok ? "「とっても うれしい! またね」" : this.text(q)), h("p", null, `おれい ハチミツ ${nf(q.v)}・スタンプ 1${it && !q.ok ? `・もっている ${n}` : ""}`)), h("div", { style: "display:flex;flex-direction:column;gap:6px;align-items:center" }, ic, q.ok ? null : it ? Jobs.btn("わたす", () => this.give(q), n < 1, 1) : null))); }
      if (!w.L.length) rows.append(h("p", { class: "note" }, "きょうは おねがいが ないみたい。")); b.append(rows, h("p", { class: "h3" }, `おれいの スタンプ ${w.n}こ`)); const c = h("div", { style: "display:flex;flex-wrap:wrap;gap:6px;padding:4px 2px 10px" }), T0 = nx ? nx[0] : w.n, p0 = nx ? (this.GIFT[this.GIFT.indexOf(nx) - 1] || [0])[0] : 0; for (let i = p0; i < T0 && nx; i++) c.append(h("i", { style: `width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:16px;border:2px dashed #c8a888;${i < w.n ? "background:#f6b0a0;border-style:solid;border-color:#d8604a" : "background:#fff8"}` }, i < w.n ? "🐾" : "")); b.append(c);
      const G = h("div", { class: "rows" }); for (const [n, id, nm] of this.GIFT) G.append(h("div", { class: "row" + (w.got[id] ? " done got" : "") }, icon(id), h("div", { class: "r-main" }, h("h3", null, nm), h("p", null, w.got[id] ? "もらった!" : `スタンプ ${n}こで もらえる`)))); b.append(G);
    });
  },
};
Wish.place = null;
{
  const HP = Math.PI / 2, s = (c, p, z, r, ao = 0.1) => P("sphere", c, { p, s: z, r, ao }), cy = (c, x, y, z, r, H, ao = 0.1) => P("cyl", c, { p: [x, y, z], s: [r, H, r], ao }), bx = (c, x, y, z, w, H, d, r, ao = 0.08) => P("box", c, { p: [x, y, z], s: [w, H, d], r, ao }), GD = 0xe8b83c, ring = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * TAU, i));
  const bear = (c, d, p, k, r = 0, pose = 0) => G([s(c, [0, 0.13, 0], [0.095, 0.115, 0.085]), s(c, [0, 0.31, 0], [0.105, 0.095, 0.09]), s(d, [0, 0.285, 0.075], [0.048, 0.036, 0.03], 0, 0), s(0x2a2024, [0, 0.302, 0.102], [0.015, 0.011, 0.009], 0, 0), ...[-1, 1].flatMap(e => [s(c, [e * 0.082, 0.385, 0], [0.038, 0.038, 0.022], 0, 0), s(0x2a2024, [e * 0.042, 0.325, 0.08], [0.011, 0.014, 0.008], 0, 0), pose ? stick("sphereLo", c, [e * 0.075, 0.2, 0.02], [e * 0.15, 0.36, 0.03], 0.034, 0.03, 0) : s(c, [e * 0.095, 0.15, 0.03], [0.034, 0.065, 0.036], [0, 0, e * 0.35], 0), s(c, [e * 0.052, 0.03, 0.045], [0.046, 0.036, 0.06], 0, 0)])], { p, s: k, r: [0, r, 0] });
  const R = {
    r_card: [() => [bx(0xc89a5c, 0, 0, 0.04, 0.96, 0.7, 0.06), bx(0xfffaf0, 0, 0, 0.075, 0.86, 0.6, 0.02, 0, 0), ...[[-0.28, 0.13, 0xf6c8d0], [0.0, 0.17, 0xc8e4f6], [0.28, 0.12, 0xf8e4a8], [-0.26, -0.14, 0xcfe8c0], [0.27, -0.15, 0xe0d0f0]].flatMap(([x, y, c], i) => [bx(c, x, y, 0.092, 0.22, 0.18, 0.012, [0, 0, (i % 3 - 1) * 0.08], 0), ...[0, 1, 2].map(k => bx(0x8a7060, x, y + 0.045 - k * 0.04, 0.1, 0.14 - k * 0.03, 0.01, 0.004, 0, 0)), s([0xe5503a, 0x3f7fc8, 0x5aa85a][i % 3], [x, y + 0.09, 0.105], 0.017, 0, 0)]), ...[-1, 1].map(k => s(0xe8506a, [k * 0.036, -0.105, 0.1], [0.05, 0.05, 0.012], 0, 0)), P("cone", 0xe8506a, { p: [0, -0.165, 0.1], s: [0.078, 0.1, 0.012], r: [Math.PI, 0, 0], ao: 0 }), ...[-1, 1].map(k => P("cone", 0xf08aa0, { p: [k * 0.09, 0.4, 0.08], s: [0.065, 0.13, 0.025], r: [0, 0, k * HP], ao: 0 })), s(0xf08aa0, [0, 0.4, 0.09], 0.04, 0, 0)], { wall: !0 }],
    r_music: [() => [cy(0x8a4a3a, 0, 0.09, 0, 0.36, 0.18), P("torus", GD, { p: [0, 0.18, 0], s: [0.35, 0.35, 0.07], r: [HP, 0, 0], ao: 0 }), P("torus", GD, { p: [0, 0.02, 0], s: [0.36, 0.36, 0.07], r: [HP, 0, 0], ao: 0 }), ...ring(10, a => s(0xfff6d8, [Math.cos(a) * 0.36, 0.1, Math.sin(a) * 0.36], [0.022, 0.03, 0.022], 0, 0)), cy(0xfaf0e0, 0, 0.2, 0, 0.32, 0.03, 0), stick(TUBE, GD, [0, 0.2, 0], [0, 0.92, 0], 0.02), ...ring(3, (a, i) => [stick(TUBE, GD, [Math.cos(a) * 0.21, 0.2, Math.sin(a) * 0.21], [Math.cos(a) * 0.21, 0.86, Math.sin(a) * 0.21], 0.011), bear([0xc88a50, 0xf4e4cc, 0x8a5a3c][i], [0xf6e2c0, 0xffffff, 0xd8b088][i], [Math.cos(a) * 0.21, 0.34 + (i % 2) * 0.05, Math.sin(a) * 0.21], 0.72, HP - a + 0.6, 1)]).flat(), P(new T.ConeGeometry(1, 1, 24, 1), 0xe86a7a, { p: [0, 1.01, 0], s: [0.38, 0.26, 0.38], ao: 0.05 }), ...ring(12, (a, i) => s(i % 2 ? 0xffffff : 0xf6c84a, [Math.cos(a) * 0.36, 0.87, Math.sin(a) * 0.36], [0.05, 0.04, 0.05], 0, 0)), s(GD, [0, 1.17, 0], 0.045, 0, 0), stick(TUBE, GD, [0.34, 0.1, 0], [0.46, 0.1, 0], 0.016), stick(TUBE, GD, [0.46, 0.1, 0], [0.46, 0.2, 0], 0.013), s(0xe86a7a, [0.46, 0.22, 0], 0.03, 0, 0)]],
    r_balloon: [() => { const q = [], C = [0xe5503a, 0xf6c84a, 0x5ab0d8, 0xfaf4e8]; for (let i = 0; i < 12; i++) q.push(P(new T.SphereGeometry(1, 5, 18, i / 12 * TAU, TAU / 12), C[i % 4], { p: [0, 1.12, 0], s: [0.42, 0.46, 0.42], ao: 0 })); q.push(P(new T.CylinderGeometry(1, 0.42, 1, 24, 1, !0), 0xfaf4e8, { p: [0, 0.76, 0], s: [0.27, 0.2, 0.27], ao: 0 }), P("torus", GD, { p: [0, 0.66, 0], s: [0.115, 0.115, 0.14], r: [HP, 0, 0], ao: 0 }), ...ring(4, a => stick(TUBE, 0xc8a878, [Math.cos(a + 0.78) * 0.115, 0.66, Math.sin(a + 0.78) * 0.115], [Math.cos(a + 0.78) * 0.15, 0.42, Math.sin(a + 0.78) * 0.15], 0.008)), P("box", 0xb8844c, { p: [0, 0.32, 0], s: [0.27, 0.2, 0.27], ao: 0.12 }), ...[0.26, 0.32, 0.38].map(y => P("box", 0x9a6a38, { p: [0, y, 0], s: [0.28, 0.014, 0.28], ao: 0 })), P("box", 0x6a4428, { p: [0, 0.425, 0], s: [0.29, 0.03, 0.29], ao: 0 }), bear(0xc88a50, 0xf6e2c0, [0, 0.36, 0], 0.55, 0.2, 1), ...[-1, 1].map(k => s(0xd8c098, [k * 0.16, 0.3, 0.06], [0.03, 0.05, 0.03], 0, 0)), s(0xffd070, [0, 0.62, 0], [0.04, 0.06, 0.04], 0, 0), cy(0x8a5a34, 0, 0.03, 0, 0.24, 0.06), stick(TUBE, GD, [0, 0.05, 0], [0, 0.24, 0], 0.02), ...ring(6, (a, i) => s(0xffffff, [Math.cos(a) * 0.17, 0.08 + (i % 2) * 0.02, Math.sin(a) * 0.17], [0.08, 0.05, 0.07], 0, 0))); return q; }, { light: { y: 1.1, color: 0xffd080 }, glow: [{ p: [0, 1.1, 0], color: 0xffc870, size: 1.9 }] }],
    r_fountain: [() => { const M = 0xf0ece2, W = 0x8adcf0, q = [cy(0xd8d0c0, 0, 0.06, 0, 0.72, 0.12), P("torus", M, { p: [0, 0.2, 0], s: [0.64, 0.64, 0.42], r: [HP, 0, 0] }), cy(W, 0, 0.22, 0, 0.58, 0.03, 0), cy(M, 0, 0.42, 0, 0.12, 0.5), P(turnGeo(profile([[0, 0.6], [0.1, 0.6], [0.34, 0.74], [0.36, 0.8], [0.3, 0.78], [0, 0.72]]), { nu: 26, nv: 14 }), M, { ao: 0.1 }), cy(W, 0, 0.78, 0, 0.3, 0.02, 0), bear(0xf6f0e4, 0xffffff, [0, 0.76, 0], 1.0, 0, 1), P("torus", GD, { p: [0, 1.2, 0], s: [0.07, 0.07, 0.2], r: [HP, 0, 0], ao: 0 })]; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; let p = null; for (let k = 0; k <= 6; k++) { const u = k / 6, r = 0.33 + u * 0.2, n = [Math.cos(a) * r, 0.8 + Math.sin(u * 2.4) * 0.05 - u * u * 0.56, Math.sin(a) * r]; if (p) q.push(stick("sphereLo", k % 2 ? 0xc8f2fa : W, p, n, 0.024, 0.022, 0)); p = n; } q.push(s(0xffffff, [Math.cos(a) * 0.53, 0.245, Math.sin(a) * 0.53], [0.05, 0.02, 0.05], 0, 0)); } q.push(...ring(16, (a, i) => s([0xf08aa8, 0xf6d060, 0xffffff, 0xb08ae0][i % 4], [Math.cos(a) * 0.74, 0.14, Math.sin(a) * 0.74], [0.05, 0.045, 0.05], 0, 0)), ...ring(16, a => s(0x6ab04a, [Math.cos(a + 0.2) * 0.75, 0.09, Math.sin(a + 0.2) * 0.75], [0.055, 0.04, 0.055], 0, 0)), ...ring(5, (a, i) => cy(GD, Math.cos(a) * 0.4, 0.238, Math.sin(a) * 0.4, 0.028, 0.008, 0))); return q; }],
    r_gold: [() => [cy(0x3a3034, 0, 0.09, 0, 0.36, 0.18), P("torus", GD, { p: [0, 0.18, 0], s: [0.345, 0.345, 0.06], r: [HP, 0, 0], ao: 0 }), bx(GD, 0, 0.09, 0.355, 0.3, 0.09, 0.02, 0, 0), bear(0xf0bc3c, 0xfce08a, [0, 0.19, 0], 2.05, 0, 1), ...[-1, 1].map(k => s(0xfff6d8, [k * 0.09 - 0.03, 0.92, 0.17], [0.026, 0.018, 0.008], 0, 0)), P("cone", 0xf6d870, { p: [0, 1.06, 0], s: [0.11, 0.07, 0.11], ao: 0 }), ...ring(5, (a, i) => [P("cone", 0xf6cc50, { p: [Math.cos(a) * 0.1, 1.1, Math.sin(a) * 0.1], s: [0.036, 0.11, 0.036], ao: 0 }), s([0xe5405a, 0x4a9ae0, 0x5ac07a, 0xe5405a, 0x4a9ae0][i], [Math.cos(a) * 0.1, 1.165, Math.sin(a) * 0.1], 0.02, 0, 0)]).flat(), P("torus", GD, { p: [0, 1.045, 0], s: [0.105, 0.105, 0.17], r: [HP, 0, 0], ao: 0 }), s(0xe5405a, [0, 0.52, 0.18], [0.045, 0.04, 0.02], 0, 0), ...[-1, 1].map(k => P("cone", 0xe5405a, { p: [k * 0.075, 0.52, 0.175], s: [0.042, 0.09, 0.02], r: [0, 0, k * HP], ao: 0 }))]],
  };
  const D0 = { r_card: "みんなの「ありがとう」が ぎっしり。", r_music: "ころんころん。ねむる前に ききたい 音。", r_balloon: "ぽっと ともる 空の たび。", r_fountain: "コインを なげると いいことが あるかも。", r_gold: "町で いちばん やさしい くまに おくられる 像。" };
  for (const [, id, name] of Wish.GIFT) { const [f, o = {}] = R[id]; FURN[id] = { ...(o.wall ? { wall: !0 } : {}), ...(o.light ? { light: o.light } : {}), build: () => { const g = { obj: bake(G(f()), MAT.flat) }; if (o.glow) { const t = new T.Group(); t.add(g.obj); g.obj = t; g.glow = o.glow; } return g; } }; ITEMS[id] = { name, cat: "furn", price: 0, desc: `${D0[id]} (おねがいボードの おれい)` }; }
  /* ボードを 広場の 近くに */
  let sp = null, brd = null, t = 0; const near = () => { const w = Jobs.where(); if (!w) return null; for (let r = 2.4; r < 9; r += 0.6) for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, x = Math.floor(w[0] + Math.sin(a) * r) + 0.5, z = Math.floor(w[1] + Math.cos(a) * r) + 0.5; if (!blockedAt(x, z, 0.7) && World.type(Math.floor(x), Math.floor(z)) !== TT.DOCK && !World.isWater(Math.floor(x), Math.floor(z)) && !(Shun.beds.home && Math.hypot((Shun.beds.home.x || 99) - x, (Shun.beds.home.z || 99) - z) < 2.4)) { const o = Game.findTarget ? null : null; return o || [x, z]; } } return null; };
  const make = () => { sp = near(); if (!sp) return; brd = new T.Group(); brd.add(bake(G([...[-1, 1].map(k => stick(TUBE, 0x8a5a34, [k * 0.7, 0, 0], [k * 0.7, 1.75, 0], 0.055)), bx(0xc89a5c, 0, 1.08, 0, 1.5, 0.92, 0.06), bx(0xf2e0c0, 0, 1.08, 0.035, 1.36, 0.78, 0.02, 0, 0), P("box", 0xe86a5a, { p: [0, 1.72, 0.12], s: [1.8, 0.08, 0.42], r: [0.4, 0, 0] }), P("box", 0xe86a5a, { p: [0, 1.72, -0.12], s: [1.8, 0.08, 0.42], r: [-0.4, 0, 0] }), ...[[-0.45, 1.24, 0xfff6c8, 0.1], [0, 1.28, 0xd8ecfa, -0.06], [0.45, 1.22, 0xfad8dc, 0.08], [-0.24, 0.9, 0xdcf0d0, -0.1], [0.26, 0.88, 0xfff6c8, 0.05]].flatMap(([x, y, c, r]) => [bx(c, x, y, 0.055, 0.3, 0.24, 0.01, [0, 0, r], 0), bx(0x9a8070, x, y + 0.03, 0.063, 0.18, 0.014, 0.004, [0, 0, r], 0), bx(0x9a8070, x - 0.02, y - 0.02, 0.063, 0.13, 0.014, 0.004, [0, 0, r], 0), s(0xe5503a, [x, y + 0.095, 0.07], 0.02, 0, 0)]), ...[-1, 1].map(k => s(0xe8506a, [k * 0.045, 1.94, 0], [0.065, 0.065, 0.03], 0, 0)), P("cone", 0xe8506a, { p: [0, 1.87, 0], s: [0.1, 0.13, 0.03], r: [Math.PI, 0, 0], ao: 0 })]), MAT.flat), label("おねがいボード", 1.1, 0.16, "#e86a5a", "#fff", { p: [0, 1.585, 0.04] })); brd.position.set(sp[0], World.heightAt(sp[0], sp[1]), sp[1]); Game.scene.add(brd); };
  wrapFn(Game, "tickFx", function (f, [dt]) { f(); if (this.mode === "title" || !this.S || (t -= dt) > 0) return; t = 0.7; if (!brd && this.isle && this.isle.home && !Room.on && Jobs.where()) make(); if (brd) brd.visible = !!this.isle && !!this.isle.home && !Room.on && !Place.on; });
  wrapFn(Game, "moreTargets", function (f, [r]) { f(); if (this.ride || Room.on || Place.on || !sp || !this.isle || !this.isle.home) return; r(sp[0], sp[1], 1.6, -0.2, () => ({ type: "wish", k: "w", label: "見る", tag: "おねがいボード", x: sp[0], y: 2.1, z: sp[1] })); });
  wrapFn(Game, "actMore", function (f, [t]) { if (t.type === "wish") { Sound.ui(); return Wish.panel(); } return f(); });
  Wish.where = () => sp;
  wrapFn(Game, "checkDay", function (f, a) { const d = this.S && this.S.wish && this.S.wish.d; f(); if (this.S && Wish.open() && this.S.flags.intro && !a[0] && d !== this.day) setTimeout(() => UI.toast("おねがいボードに あたらしい おねがいが とどいた", null, "goal"), 3200); });
  // 島のノート「きょう」と「しまめぐり」から
  wrapFn(UI, "isleRows", function (f, [e]) { e.append(h("div", { class: "center", style: "margin:0 0 8px" }, h("button", { type: "button", class: "btn primary", on: { click: () => { Sound.ui(); Wish.panel(); } } }, "おねがいボード"))); f(); });
  TASKS.push({ id: "wish1", name: "おねがいボードの おねがいを 1つ かなえる", honey: 500, test: a => !!(a.cnt && a.cnt.wish) }, { id: "wish20", name: "おねがいを 20こ かなえる", honey: 8000, test: a => ((a.cnt || {}).wish || 0) >= 20, prog: a => [Math.min(20, (a.cnt || {}).wish || 0), 20] }, { id: "jobduo", name: "ふたりで しごとを する", honey: 1500, test: a => !!(a.cnt && a.cnt.jobduo) });
}
