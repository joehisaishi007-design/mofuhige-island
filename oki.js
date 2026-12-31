"use strict";
/* 沖の漁: したく → 何日か 船旅 → 漁場 (探知機・時間まち・ひとり用/ふたり用の えもの・おいこみ漁) */
const OKI_G = [
  { id: "kin", name: "きんかいの 海", sub: "日がえり", days: 0, hrs: 2, fuel: 1, ship: 0, tint: 0x9ad8e0 },
  { id: "kuro", name: "くろしおの 海", sub: "片道 1日", days: 1, hrs: 0, fuel: 3, ship: 1, tint: 0x3f7fb8 },
  { id: "taiyo", name: "とおい 大海原", sub: "片道 3日", days: 3, hrs: 0, fuel: 7, ship: 2, tint: 0x2f5f9a },
  { id: "kori", name: "こおりの 海", sub: "片道 5日", days: 5, hrs: 0, fuel: 10, ship: 2, gear: 1, tint: 0xb8dce8 },
  { id: "sango", name: "さんごの 海", sub: "片道 2日", days: 2, hrs: 0, fuel: 5, ship: 1, tint: 0x5fd8d0 },
];
const OKI_SHIP = [{ name: "くまの小舟", cap: 40, cost: 0, desc: "きんかい だけ。" }, { name: "漁船 くま丸", cap: 120, cost: 8000, desc: "くろしおの海まで 行ける。あみも 大きい。" }, { name: "遠洋まぐろ漁船 大くま丸", cap: 400, cost: 45000, desc: "どんな 遠い海へも。" }];
// id, 名前, 漁場, とりかた(line=つり net=ひとりあみ herd=むれ), 時間[から,まで], ねだん, 長さ, 色1, 色2, 強さ/数, ついか, せつめい
const OKI_F = [
  ["o_iwashi", "マイワシ", ["kin", "kuro"], "herd", [4, 11], 22, 0.3, 0x4f7fa0, 0xe4eef2, 60, {}, "きらきら 大きな むれ。朝が ねらいめ。"],
  ["o_saba", "マサバ", ["kin"], "net", [0, 24], 60, 0.46, 0x3f7f8a, 0xeef2ee, 14, {}, "せなかの もようが 波みたい。"],
  ["o_surume", "スルメイカ", ["kin", "kuro"], "net", [19, 5], 90, 0.5, 0xb8584a, 0xf0d0c4, 14, { squid: 1 }, "夜、船の あかりに あつまる。"],
  ["o_tachiuo", "ドラゴン タチウオ", ["kin"], "line", [17, 6], 420, 1.1, 0xd8e4ec, 0xffffff, 2, { eel: 1 }, "立って およぐ 銀の 刀。夕方から 夜。"],
  ["o_buri", "ブリ", ["kin", "kuro"], "line", [5, 12], 680, 0.95, 0x4f7f7a, 0xf2f0dc, 3, {}, "出世する 魚。朝の 海で。"],
  ["o_sanma", "大漁 サンマ", ["kuro"], "herd", [18, 5], 48, 0.42, 0x3f6f9a, 0xeef4f6, 50, {}, "秋の夜、あかりに むらがる。"],
  ["o_binnaga", "ビンナガ", ["kuro", "taiyo"], "line", [5, 17], 900, 0.95, 0x3f5f86, 0xe4eaee, 3, {}, "長い むなびれの まぐろ。"],
  ["o_kihada", "キハダマグロ", ["kuro", "taiyo"], "line", [9, 17], 1500, 1.2, 0x4f6f7a, 0xf2e29a, 4, {}, "黄色い ひれ。昼に うかんでくる。"],
  ["o_honmaguro", "大ものの ホンマグロ", ["taiyo"], "line", [3, 9], 5200, 1.7, 0x25344f, 0xdde4ea, 6, {}, "夜あけの 海の「黒い ダイヤ」。"],
  ["o_mekajiki", "メカジキ", ["taiyo"], "line", [19, 5], 3600, 1.6, 0x4a5568, 0xd4dae0, 5, { sail: 0, hump: 1 }, "夜に あさい ところへ 上がる 剣士。"],
  ["o_itomaki", "イトマキエイ", ["taiyo"], "line", [10, 16], 1900, 1.2, 0x3a4a6a, 0xf2f4f4, 4, { ray: 1 }, "昼の 海を とぶ。"],
  ["o_akaika", "アカイカ", ["taiyo"], "net", [20, 5], 260, 0.8, 0xa83a3a, 0xe8b0a0, 16, { squid: 1 }, "遠い海の 夜の イカ。"],
  ["o_okiami", "ナンキョクオキアミ", ["kori"], "herd", [5, 20], 26, 0.2, 0xf08a6a, 0xf6c0a8, 120, { shrimp: 1 }, "海を ピンクに そめる 小さな 命。クジラの ごはん。"],
  ["o_mero", "マジェランアイナメ", ["kori"], "line", [18, 7], 4200, 1.3, 0x5a5a5e, 0xa8a8a8, 5, {}, "深い海から 夜に。とろける 白身。"],
  ["o_oodai", "大マダイ", ["kin"], "line", [6, 18], 820, 0.85, 0xe8707a, 0xfae0dc, 3, {}, "おめでたい 日の 主役。明るい 時間に。"],
  ["o_shirasu", "シラス", ["kin"], "herd", [4, 14], 9, 0.12, 0xf0f4f4, 0xffffff, 150, {}, "すきとおった 小さな 魚の 大ぐんだん。"],
  ["o_katsuo", "一本づり カツオ", ["kuro"], "line", [5, 11], 560, 0.8, 0x2f4a78, 0xe4eaee, 2, {}, "朝の 海で、つぎつぎ 食いつく。"],
  ["o_kinme", "キンメダイ", ["kuro"], "line", [18, 6], 1250, 0.55, 0xe83a34, 0xf08a70, 3, {}, "深い海の 金色の 目。夜に 上がってくる。"],
  ["o_akaman", "アカマンボウ", ["taiyo"], "line", [8, 18], 2100, 1.1, 0xd86a78, 0x8a9ac8, 4, {}, "まんまるで 水玉。じつは からだが あたたかい 魚。"],
  ["o_zuwai", "大きな ズワイガニ", ["kori"], "net", [0, 24], 680, 0.6, 0xd8743a, 0xf0b890, 9, { kani: 1 }, "ながい 足に みっしり。"],
  ["o_gt", "ロウニンアジ", ["sango"], "line", [5, 10], 1900, 1.2, 0x8a9aa4, 0xe8ecee, 5, {}, "さんごの 海の 力じまん。朝が しょうぶ。"],
  ["o_isomaguro", "イソマグロ", ["sango"], "line", [15, 20], 1700, 1.2, 0x5a7a9a, 0xdfe6ea, 4, {}, "夕方、さんごの ふちを ぐるぐる。"],
  ["o_kue", "クエ", ["sango", "kuro"], "line", [18, 5], 2900, 1.1, 0x7a6248, 0xc8b08a, 5, {}, "夜の 岩あなの ぬし。まぼろしの 高級魚。"],
  ["o_gurukun", "グルクンの 大ぐんだん", ["sango"], "herd", [6, 17], 42, 0.35, 0x3a9ad8, 0xf08a90, 70, {}, "青と 赤の 川が ながれるみたい。"],
  ["o_kobu", "コブシメ", ["sango"], "net", [17, 6], 340, 0.6, 0xc8956a, 0xf0dcc0, 10, { squid: 1 }, "からだの もようを つぎつぎ かえる 海の えかき。"],
  ["o_koori", "コオリウオ", ["kori"], "net", [0, 24], 520, 0.6, 0xc8dce8, 0xf4faff, 10, {}, "血が とうめい! つめたい海の ふしぎな魚。"],
];
const OKI_BIG = { sango: [["g_jugon", [8, 17]], ["g_manta", [6, 18]], ["g_umigame", [0, 24]], ["g_iruka", [5, 19]]], kin: [["g_iruka", [6, 18]], ["g_mambo", [10, 16]], ["g_umigame", [0, 24]]], kuro: [["g_jinbei", [9, 17]], ["g_manta", [6, 18]], ["g_shachi", [0, 24]], ["g_shumoku", [18, 6]]], taiyo: [["g_makko", [18, 7]], ["g_zatou", [5, 12]], ["g_daiou", [21, 4]], ["g_ryugu", [0, 5]]], kori: [["g_shironaga", [6, 18]], ["g_shiroiruka", [8, 18]], ["g_shachi", [0, 24]], ["g_todo", [5, 20]]] };
KEEP.g_shironaga = { id: "g_shironaga", name: "シロナガスクジラ", kind: "zatou", len: 8, c1: 0x5f86a8, c2: 0xa8c4d4, need: 3, desc: "地球で いちばん 大きな いきもの。オキアミを 1日に 何トンも 食べる。", co: "sea" };
ITEMS.g_shironaga = { name: "シロナガスクジラ", cat: "keep", price: 0, desc: KEEP.g_shironaga.desc };
const OKI_PAT = [
  { id: "hasami", name: "はさみうち", desc: "まっすぐな あみを はる。左右から はさんで、あみへ おいこむ。きほんの かたち。", mul: 1 },
  { id: "vji", name: "V字の ふくろあみ", desc: "入口の 広い ふくろあみ。うしろから そっと。近づきすぎると にげて へる。", mul: 1.35 },
  { id: "makiami", name: "ぐるり まきあみ", desc: "ふたりで 反対まわりに ぐるりと かこむ。むずかしいけれど いちばん とれる。", mul: 1.8 },
];
const Oki = {
  F: {}, on: null, CX: 470, CZ: 250, R: 40, wait: 0,
  st() { const S = Game.S; if (!S.oki || typeof S.oki !== "object") S.oki = {}; const o = S.oki; for (const k of ["ship", "gear", "food", "water", "fuel", "ice", "trips"]) o[k] = Math.max(0, Math.floor(+o[k] || 0)); o.ship = Math.min(2, o.ship); if (!o.hold || typeof o.hold !== "object") o.hold = {}; for (const k in o.hold) if (!ITEMS[k] || !(o.hold[k] > 0)) delete o.hold[k]; return o; },
  need(g, n = 1) { const d = Math.max(1, g.days * 2 + 1) * n; return { food: d, water: d, fuel: g.fuel, ice: g.days ? g.days + 1 : 1 }; },
  P: { food: [40, "食料 (1人1日ぶん)"], water: [10, "のみ水 (1人1日ぶん)"], fuel: [60, "ねんりょう"], ice: [30, "氷 (20ぴきぶん ひやせる)"] },
  held() { return Object.values(this.st().hold).reduce((a, b) => a + b, 0); },
  cap() { const o = this.st(); return Math.min(OKI_SHIP[o.ship].cap, (this.on ? this.on.ice : o.ice) * 20); },
  hourOk(h) { const x = Game.hour, [a, b] = h; return a < b ? x >= a && x < b : x >= a || x < b; },
  hTxt([a, b]) { return a === 0 && b === 24 ? "いつでも" : `${a}〜${b}時`; },
  /* ---- したく ---- */
  panel(tab0) {
    let g = this.pick || 0, duo = Net.count > 0;
    UI.openPanel("沖の漁の したく", [{ id: "go", label: "出港" }, { id: "hold", label: "水あげ" }, { id: "ship", label: "船" }, { id: "list", label: "えものの 本" }], (tab, b) => {
      const o = this.st(), S = Game.S, re = () => UI.refresh(), rows = h("div", { class: "rows" }), btn = (t, f, dis, pri) => h("button", { type: "button", class: "btn" + (pri ? " primary" : ""), disabled: !!dis, on: { click: f } }, t), pay = (c, f) => { if (S.honey < c) { Sound.no(); return; } Game.addHoney(-c); Sound.coin(); f(); Game.save(); re(); };
      if (tab === "go") {
        const seg = h("div", { class: "seg", style: "flex-wrap:wrap" });
        OKI_G.forEach((q, i) => seg.append(h("button", { type: "button", "aria-pressed": i === g ? "true" : "false", on: { click: () => { this.pick = g = i; Sound.ui(); re(); } } }, q.name)));
        const q = OKI_G[g], n = duo && Net.count ? 2 : 1, N = this.need(q, n);
        b.append(seg, h("p", { class: "note" }, `${q.sub}。${q.days ? `行きと 帰りで ${q.days * 2}日 かかります (すぐ 着きます)。` : "2時間ほどで 着きます。"}ひつような 船: ${OKI_SHIP[q.ship].name}${q.gear ? "・ぼうかん具" : ""}`));
        if (Net.count) b.append(h("div", { class: "toggle-row" }, h("span", null, "ともだちを さそう", h("small", null, "食料と 水が 2人ぶん。大きな えものや おいこみ漁が できる")), h("div", { class: "seg" }, h("button", { type: "button", "aria-pressed": duo ? "true" : "false", on: { click: () => { duo = !0; re(); } } }, "さそう"), h("button", { type: "button", "aria-pressed": duo ? "false" : "true", on: { click: () => { duo = !1; re(); } } }, "ひとりで"))));
        let short = 0, all = !0;
        for (const k in this.P) {
          const [c, t] = this.P[k], ok = o[k] >= N[k]; if (!ok) { all = !1; short += (N[k] - o[k]) * c; }
          rows.append(h("div", { class: "row" + (ok ? " done" : "") }, h("span", { class: "check" }), h("div", { class: "r-main" }, h("h3", null, t), h("p", null, `つんだ数 ${o[k]} / ひつよう ${N[k]} ・ 1つ ${c}`)), h("div", { style: "display:flex;gap:5px" }, btn("+1", () => pay(c, () => { o[k]++; }), S.honey < c), btn("+5", () => pay(c * 5, () => { o[k] += 5; }), S.honey < c * 5))));
        }
        const fd = S.inv.filter(i => ITEMS[i.id].cat === "food");
        b.append(rows, h("div", { class: "center" }, btn(short ? `たりない ぶんを まとめて つむ (${nf(short)})` : "したく かんりょう!", () => pay(short, () => { for (const k in N) o[k] = Math.max(o[k], N[k]); }), !short || S.honey < short), fd.length ? btn(`もちものの「${ITEMS[fd[0].id].name}」を 食料に`, () => { Game.removeItem(fd[0].id, 1); o.food++; Sound.pick(); Game.save(); re(); }) : null));
        const why = !S.proj.boat ? "まず 桟橋で「くまの小舟」を 作ろう。" : o.ship < q.ship ? `「船」で ${OKI_SHIP[q.ship].name}を 手に入れよう。` : q.gear && !o.gear ? "「船」で ぼうかん具を 用意しよう。" : !all ? "したくが たりないと 出港できない。" : this.held() >= this.cap() ? "船倉が いっぱい。「水あげ」を しよう。" : "";
        b.append(h("p", { class: "note" }, why || `よぶんに つんだ 食料と 水が あるだけ、長く いられます。船倉 ${this.held()} / ${this.cap()}`), h("div", { class: "center" }, btn("出港!", () => { UI.closePanel(); this.depart(g, duo && Net.count > 0); }, !!why, 1)));
      } else if (tab === "ship") {
        OKI_SHIP.forEach((s, i) => rows.append(h("div", { class: "row" + (o.ship >= i ? " done" : "") }, h("span", { class: "check" }), h("div", { class: "r-main" }, h("h3", null, s.name), h("p", null, `${s.desc} 船倉 ${s.cap}`)), o.ship >= i ? null : h("div", { style: "display:flex;flex-direction:column;gap:5px;align-items:flex-end" }, priceEl(s.cost), btn("買う", () => pay(s.cost, () => { o.ship = i; Sound.fanfare(); UI.toast(`${s.name}を 手に入れた!`, null, "goal"); this.moor(); }), S.honey < s.cost || o.ship < i - 1, 1)))));
        rows.append(h("div", { class: "row" + (o.gear ? " done" : "") }, h("span", { class: "check" }), h("div", { class: "r-main" }, h("h3", null, "ぼうかん具"), h("p", null, "こおりの海に ひつよう。もこもこ。")), o.gear ? null : h("div", { style: "display:flex;flex-direction:column;gap:5px;align-items:flex-end" }, priceEl(3000), btn("買う", () => pay(3000, () => { o.gear = 1; }), S.honey < 3000, 1)))); b.append(rows);
      } else if (tab === "hold") {
        const L = Object.entries(o.hold); let sum = 0;
        for (const [id, n] of L) { const p = Game.sellPrice(id); sum += p * n; rows.append(h("div", { class: "row" }, icon(id), h("div", { class: "r-main" }, h("h3", null, `${ITEMS[id].name} ×${n}`), h("p", null, `1ぴき ${p}`)), h("div", { style: "display:flex;gap:5px" }, btn("もちものへ", () => { if (!Game.hasRoom(id)) { UI.toast("もちものが いっぱい!"); return; } Game.addItem(id, 1, !0); if (!--o.hold[id]) delete o.hold[id]; Sound.pick(); Game.save(); re(); }), btn("売る", () => { this.sell([[id, n]]); re(); }, 0, 1)))); }
        if (L.length) b.append(h("div", { class: "center", style: "margin:0 0 10px" }, btn(`ぜんぶ 市場で 売る (${nf(sum)})`, () => { this.sell(L); re(); }, 0, 1))); else b.append(h("p", { class: "empty" }, "船倉は からっぽです。")); b.append(rows);
      } else {
        b.append(h("p", { class: "note" }, "時間によって あえる えものが ちがいます。いないときは「まつ」で 時間を すすめよう。"));
        for (const q of OKI_G) {
          rows.append(h("p", { class: "h3" }, q.name));
          for (const f of Object.values(this.F)) if (f.at.includes(q.id)) { const k = S.dex[f.id]; rows.append(h("div", { class: "row" }, icon(f.id), h("div", { class: "r-main" }, h("h3", null, k ? ITEMS[f.id].name : "？？？"), h("p", null, `${this.hTxt(f.hrs)}・${f.kind === "line" ? "ひとりで つる" : f.kind === "net" ? "ひとりで あみ" : "大きな むれ (ひとりでも とれる。ふたりで おいこむと 大漁)"}`)))); }
          for (const [id, hr] of OKI_BIG[q.id]) rows.append(h("div", { class: "row" }, icon(id), h("div", { class: "r-main" }, h("h3", null, (S.keep || {})[id] ? ITEMS[id].name : "？？？", h("span", { class: "tagc" }, "ふたり用")), h("p", null, `${this.hTxt(hr)}・ふたりで ロープを 引いて、水族館へ むかえる`))));
        }
        b.append(rows);
      }
    }, () => Game.save(), tab0);
  },
  sell(L) { const o = this.st(); let s = 0, n = 0; for (const [id, k] of L) { s += Game.sellPrice(id) * k; n += k; delete o.hold[id]; } if (!n) return; Game.addHoney(s); Game.S.cnt.sold += n; Game.trade(s); Game.bump("sellv", s); Sound.coin(); Sound.fanfare(); UI.toast(`水あげ! ハチミツ +${nf(s)}`, null, "goal"); Game.checkTasks(); Game.save(); },
  /* ---- 船旅 ---- */
  async card(days, name, back) {
    const c = h("div", { id: "oki-card" }, h("div", { class: "ok-ship" }, "🚢"), h("b", null, ""), h("span", null, "")); $("app").append(c); const [, b, s] = c.children;
    if (days) for (let i = 1; i <= days; i++) { b.textContent = `${i}日目`; s.textContent = back ? "港へ むかって…" : "沖へ むかって…"; c.style.setProperty("--k", i / days); Sound.puff && Sound.ctx && Sound.puff(Sound.now(), { f: 400, f2: 200, a: 0.2, d: 0.5, v: 0.05 }); await wait(days > 3 ? 420 : 560); } else await wait(500);
    b.textContent = days ? `${days}日後` : back ? "港に もどった" : "2時間後"; s.textContent = name; await wait(1000); c.classList.add("out"); setTimeout(() => c.remove(), 500);
  },
  async depart(gi, duo, guest) {
    const g = OKI_G[gi], o = this.st(), S = Game.S; if (this.on || Game.busy) return;
    const n = duo ? 2 : 1, N = this.need(g, n), trip = guest ? guest.n : 1 + Math.floor(Math.random() * 1e8);
    Game.busy = !0; Game.mode = "cut"; Game.sit && (Game.sit = null, Game.player.st.pose = "stand"); Game.eye && Game.setEye(!1); Sound.welcome();
    const T0 = { gi, g, n, trip, host: !guest, by: guest ? guest.by : null, duo: !!duo, food: guest ? 9999 : Math.min(o.food, o.water) - N.food, ice: guest ? 20 : o.ice, sch: [], t: 0, got: {}, day: 0, big: null, tug: null, net: null, herd: null, sonar: 0 };
    if (!guest) { o.fuel -= g.fuel; o.food -= N.food; o.water -= N.water; o.trips++; if (duo) Net.emit("oki", null, gi, trip, Math.round(S.clock % 1440)); Game.save(); }
    await UI.fade(!0); await this.card(g.days, `${g.name}に ついた`);
    if (guest) { const m = S.clock % 1440; S.clock += (guest.m - m + 1440) % 1440; } S.clock += g.days * 1440 + g.hrs * 60;
    T0.day = Game.day; this.on = T0; Game.busy = !1; this.build(); this.scene(g);
    await Place.go(this.place(gi), 0, 0); if (!this.on) return;
    const p = Game.player; this.sh = { x: this.CX + (guest ? 4 : 0), z: this.CZ, d: Math.PI, v: 0, t: 0, wk: 0 }; Game.ride = { x: this.sh.x, z: this.sh.z, d: Math.PI, v: 0, from: Place.back, t: 0, wk: 0 }; p.x = this.sh.x; p.z = this.sh.z; p.st.pose = "sit"; Game.mode = "oki"; this.hud(!0); this.fill(); Game.snapCamera();
    UI.toast(`${g.name}に ついた!「探知機」で むれを さがそう`, null, "goal"); if (!S.flags.okiTip) { S.flags.okiTip = 1; setTimeout(() => UI.toast("えものが いないときは「まつ」で 時間を すすめよう"), 2200); }
  },
  async home(msg) {
    const o = this.on; if (!o || Game.busy) return; if (o.duo && o.host) Net.emit("okiend", null, o.trip); this.stopAll(); Game.busy = !0; Game.mode = "cut"; msg && UI.toast(msg); await UI.fade(!0); const st = this.st(); st.ice = Math.max(0, (o.host ? o.ice : st.ice) - (o.host ? Math.ceil(this.held() / 20) : 0)); if (o.host && o.food > 0) { st.food += 0; }
    Game.S.clock += o.g.days * 1440 + o.g.hrs * 60; await this.card(o.g.days, "もふひげ島の 港", !0); this.on = null; Game.ride = null; Place.drop(); for (const f of Game.S.flowers) World.syncFlower(f, Game.S.clock); Game.refreshTrees(); Game.checkDay();
    const p = Game.player; p.st.pose = "stand"; Game.snapCamera(); Game.busy = !1; Game.mode = "play"; await UI.fade(!1); Game.save(); Game.checkTasks(); const k = Object.keys(o.got).length; UI.toast(k ? `大漁! ${Object.entries(o.got).map(([i, n]) => `${ITEMS[i].name}×${n}`).slice(0, 3).join("・")}` : "おかえり! つぎこそ 大漁だ", null, "goal"); if (this.held()) { this.panel("hold"); }
  },
  place(gi) { const me = this; return { d: { hall: 0 }, x: this.CX, z: this.CZ, y: WATER_Y + 0.42, r: this.R + 8, space: 5 + gi, blocked: () => !1, target: () => null, show() {}, hide() { me.close(); } }; },
  close() { this.stopAll(); this.roboOn(0); this.hud(!1); if (this.grp) this.grp.visible = !1; if (this.boat) this.boat.visible = !1; for (const s of this.on ? this.on.sch : []) this.kill(s); this.on = null; Game.ride = null; Net.co && Net.co.k === "oki" && (Net.co = null); if (Game.player) Game.player.st.pose = "stand"; },
  /* ---- 見ため ---- */
  shipM(k) {
    if (!k) return MODEL.skiff(); const g = [], c = k === 2 ? 0x2f5f8a : 0xd8503a, W = 0xfbf6ee, L = k === 2 ? 1.25 : 1;
    g.push(P(turnGeo(profile([[0, -0.3], [0.5, -0.28], [0.84, 0], [1, 0.42], [0.98, 0.47], [0.88, 0.45], [0.8, 0.2], [0, 0.16]]), { nu: 32, nv: 22, sx: 0.98 * L, sz: 2.35 * L }), c, { ao: 0.12 }), P(RING, W, { p: [0, 0.46, 0], s: [0.93 * L, 2.25 * L, 0.34], r: [Math.PI / 2, 0, 0], ao: 0 }), P("cyl", 0xc79a5e, { p: [0, 0.16, 0], s: [0.74 * L, 0.06, 1.8 * L], ao: 0 }));
    g.push(box(W, 0, 0.72, -1.15 * L, 0.95, 1.1, 0.85), box(c, 0, 1.33, -1.15 * L, 1.15, 0.12, 1.05), box(0x9ad0e0, 0, 0.95, -0.71 * L, 0.7, 0.36, 0.04, 0), box(0x9ad0e0, 0.49, 0.95, -1.15 * L, 0.03, 0.34, 0.5, 0), box(0x9ad0e0, -0.49, 0.95, -1.15 * L, 0.03, 0.34, 0.5, 0), stick(TUBE, 0x8a9aa4, [0, 1.35, -1.3 * L], [0, 2.5, -1.3 * L], 0.035), stick(TUBE, 0x8a9aa4, [0, 2.1, -1.3 * L], [0, 1.5, 0.9 * L], 0.02), P("sphere", 0xfff0a0, { p: [0, 2.55, -1.3 * L], s: 0.08, ao: 0 }), box(0xe8b23c, 0, 0.27, -0.1, 0.6, 0.12, 0.3));
    for (const s of [-1, 1]) g.push(P(RING, 0xf08a3c, { p: [s * 0.5, 0.62, -1.15 * L], s: [0.17, 0.17, 0.2], r: [0, Math.PI / 2, 0], ao: 0 }), P("sphere", 0xf0b83c, { p: [s * 0.75 * L, 0.5, 1.1 * L], s: 0.11, ao: 0 }), P("sphere", 0xf0b83c, { p: [s * 0.85 * L, 0.5, 0.3], s: 0.11, ao: 0 }));
    if (k === 2) g.push(stick(TUBE, 0x8a9aa4, [-0.5, 0.4, 1.4], [0.5, 1.5, 1.6], 0.04), box(0xb0b8bc, 0, 0.34, 1.35, 0.7, 0.3, 0.5));
    const o = new T.Group(); o.add(bake(G(g), MAT.flat, { receive: !0 }), label(k === 2 ? "大くま丸" : "くま丸", 0.8, 0.2, k === 2 ? "#2f5f8a" : "#d8503a", "#fff6e2", { p: [0, 1.36, -0.6 * L] })); return o;
  },
  build() {
    const k = this.st().ship; if (this.boat && this.bk !== k) { Game.scene.remove(this.boat); this.boat = null; } if (!this.boat) { this.boat = this.shipM(this.on.g.ship ? Math.max(k, 1) : k); this.bk = k; Game.scene.add(this.boat); } this.boat.visible = !0;
  },
  scene(g) {
    if (this.grp) { Game.scene.remove(this.grp); } const G1 = this.grp = new T.Group(); G1.position.set(this.CX, 0, this.CZ); const r = seeded(g.fuel * 77), q = [];
    if (g.id === "kori") for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + r() * 0.3, d = 40 + r() * 16, s = 1.5 + r() * 3.4; q.push(P("sphere", 0xeaf6fb, { p: [Math.sin(a) * d, -0.2, Math.cos(a) * d], s: [s * 1.4, s * 0.5, s * 1.1], ao: 0.1 }), P("cone", 0xf6fcff, { p: [Math.sin(a) * d + r(), s * 0.75, Math.cos(a) * d], s: [s * 0.7, s * 1.5, s * 0.6], r: [0, r() * 3, 0.1], ao: 0.1 }), P("cone", 0xc8e6f2, { p: [Math.sin(a) * d - s * 0.6, s * 0.4, Math.cos(a) * d + 0.5], s: [s * 0.5, s * 0.9, s * 0.5], r: [0, r() * 3, -0.12], ao: 0.1 })); }
    if (g.id === "kori") for (let i = 0; i < 9; i++) { const a = r() * TAU, d = 9 + r() * 26; q.push(P("cyl", 0xf0f9fc, { p: [Math.sin(a) * d, WATER_Y + 0.03, Math.cos(a) * d], s: [0.7 + r(), 0.12, 0.6 + r()], ao: 0 })); }
    if (g.id === "kin") for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, d = 43 + r() * 6; q.push(P("sphere", 0x9a9a92, { p: [Math.sin(a) * d, 0, Math.cos(a) * d], s: [2 + r() * 2, 1.6 + r() * 2, 2], ao: 0.2 }), P("sphere", 0x5f9a4a, { p: [Math.sin(a) * d, 1.9 + r(), Math.cos(a) * d], s: [1.4, 0.7, 1.3], ao: 0.1 })); }
    if (g.id === "sango") { // さんごしょう と ヤシの 小島
      const reef = Array.from({ length: 13 }, (_, i) => { const a = i / 13 * TAU + r() * 0.35, d = 11 + (i % 3) * 9 + r() * 4; return [Math.sin(a) * d, Math.cos(a) * d, 2.6 + r() * 2.6]; });
      for (const [k, c, op] of [[1.55, 0x7fe8e0, 0.3], [1.12, 0xa8f4e4, 0.4], [0.62, 0xf6f0cc, 0.42]]) for (const [x, z, s] of reef) { const m = new T.Mesh(new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({ color: c, transparent: !0, opacity: op, depthWrite: !1 })); m.rotation.x = -Math.PI / 2; m.position.set(x, WATER_Y + 0.012 + k * 0.002, z); m.scale.set(s * k * 1.25, s * k * 0.85, 1); m.renderOrder = 2; G1.add(m); }
      for (const [x0, z0, s] of reef) for (let i = 0; i < 9; i++) { const a = r() * TAU, d = Math.sqrt(r()) * s * 0.95, x = x0 + Math.cos(a) * d * 1.2, z = z0 + Math.sin(a) * d * 0.8, c = [0xf47a8a, 0xf6b04a, 0xb07ae0, 0xf49ac8, 0x5ac8b0, 0xf4e08a][i % 6]; if (i % 3 === 0) q.push(P("sphere", c, { p: [x, WATER_Y - 0.03, z], s: [0.42, 0.2, 0.36], ao: 0.12 }), P("sphere", mulHex(c, 1.15), { p: [x + 0.2, WATER_Y, z + 0.18], s: [0.24, 0.17, 0.22], ao: 0.1 })); else if (i % 3 === 1) for (let k = 0; k < 6; k++) { const b = k / 6 * TAU; q.push(stick("sphereLo", c, [x, WATER_Y - 0.15, z], [x + Math.cos(b) * 0.3, WATER_Y + 0.14 + (k % 2) * 0.09, z + Math.sin(b) * 0.26], 0.07, 0.05, 0)); } else q.push(P("cyl", c, { p: [x, WATER_Y + 0.05, z], s: [0.44, 0.05, 0.36], ao: 0.1 }), P("cyl", mulHex(c, 0.85), { p: [x + 0.16, WATER_Y + 0.13, z + 0.08], s: [0.3, 0.045, 0.25], ao: 0 })); }
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, d = 44 + r() * 6, x = Math.sin(a) * d, z = Math.cos(a) * d; q.push(P("sphere", 0xf8ecc8, { p: [x, -0.25, z], s: [4 + r() * 2, 0.9, 3.2 + r()], ao: 0.1 }), P("sphere", 0x7ac05a, { p: [x, 0.35, z], s: [2.2, 0.5, 1.8], ao: 0.1 })); for (let k = 0; k < 2; k++) { const px = x + k * 1.6 - 0.8, l = 0.5 - k; q.push(stick(TUBE, 0xa8845a, [px, 0.4, z], [px + l * 0.8, 3.4 + k * 0.5, z], 0.16, 0.1)); for (let j = 0; j < 7; j++) { const b = j / 7 * TAU; q.push(stick(BLADE, 0x4fa04a, [px + l * 0.8, 3.45 + k * 0.5, z], [px + l * 0.8 + Math.cos(b) * 1.5, 3 + k * 0.5, z + Math.sin(b) * 1.5], 0.24, 0.05, 0)); } } }
    }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, d = this.R + 1.5; q.push(P("sphere", i % 2 ? 0xf07030 : 0xfaf6ee, { p: [Math.sin(a) * d, WATER_Y + 0.14, Math.cos(a) * d], s: 0.3, ao: 0 })); }
    G1.add(bake(G(q), MAT.flat)); Game.scene.add(G1);
    this.birds || (this.birds = [0, 1, 2, 3, 4].map(() => { const b = new T.Group(), m = bake(G([P("sphere", 0xffffff, { s: [0.07, 0.06, 0.2], ao: 0 }), P("sphere", 0xf0a83c, { p: [0, 0, 0.21], s: [0.02, 0.02, 0.05], ao: 0 })]), MAT.flat); b.add(m); b.w = [-1, 1].map(s => { const w = bake(G([P("sphere", 0xf4f8fa, { p: [s * 0.2, 0, 0], s: [0.22, 0.02, 0.08], ao: 0 })]), MAT.flat); b.add(w); return w; }); Game.scene.add(b); b.visible = !1; return b; }));
  },
  moor() {
    const S = Game.S; if (!S) return; const I = ISLE.home, k = this.st().ship, show = !!S.proj.boat && Game.isle && Game.isle.home && !Room.on;
    if (!this.board) { const a = [I.dock.i0 - 1.4, I.dock.j0 - 1.2]; const g = [stick(TUBE, 0x8a5a34, [-0.55, 0, 0], [-0.55, 1.5, 0], 0.05), stick(TUBE, 0x8a5a34, [0.55, 0, 0], [0.55, 1.5, 0], 0.05), box(0xc79a5e, 0, 1.1, 0, 1.5, 0.8, 0.08), P("sphere", 0xf07030, { p: [0.85, 0.16, 0.25], s: 0.17 }), P("torus", 0xf6e6c0, { p: [-0.8, 0.12, 0.3], s: [0.2, 0.2, 0.5], r: [Math.PI / 2, 0, 0], ao: 0.1 })]; const o = this.board = new T.Group(); o.add(bake(G(g), MAT.flat), label("沖の漁", 1.2, 0.4, "#fff6e2", "#2f5f9a", { p: [0, 1.22, 0.06], line: "#9ad0e0" }), label("したくじょ", 0.9, 0.2, "#fff6e2", "#6a5a4a", { p: [0, 0.87, 0.06] })); o.position.set(a[0], World.heightAt(a[0], a[1]), a[1]); World.group.add(o); this.bp = a; }
    this.board.visible = show;
    if (this.mk !== k) { this.mk = k; if (this.mo) World.group.remove(this.mo); this.mo = k ? this.shipM(k) : null; if (this.mo) { let q = null; for (let r = 4.5; r < 11 && !q; r += 0.7) for (const s of [-1, 1]) { const x = I.dock.i0 + 1 + s * r, z = I.dock.j1 - 0.5; if ([[0, 0], [1.4, 0], [-1.4, 0], [0, 2.8], [0, -2.8]].every(([a, b]) => World.sailable(x + a, z + b))) { q = [x, z]; break; } } q ? this.mo.position.set(q[0], WATER_Y + 0.1, q[1]) : (this.mo = null); this.mo && World.group.add(this.mo); } }
    if (this.mo) { this.mo.visible = show && !this.on; this.mo.rotation.z = Math.sin(Game.t * 0.9) * 0.03; }
  },
  /* ---- むれ ---- */
  mk1(id, big, x, z, n) {
    const f = this.F[id], s = { id, big, x, z, n, a: Math.random() * TAU, t: Math.random() * 9, vx: 0, vz: 0, tx: x, tz: z, al: 0, kind: big ? "big" : f.kind, o: new T.Group(), num: 0 };
    if (big) { s.m = giantMesh(id); s.m.rotation.y = -Math.PI / 2; s.o.add(s.m); }
    else { const c = f.kind === "herd" ? 34 : f.kind === "net" ? 14 : 1, L = f.kind === "line" ? f.len * 0.75 : clamp(f.len * 0.5, 0.12, 0.3); s.m = new T.InstancedMesh(new T.SphereGeometry(1, 8, 5), new T.MeshBasicMaterial({ color: f.kind === "herd" && id === "o_okiami" ? 0xd8684a : 0x0e3a4a, transparent: !0, opacity: 0, depthWrite: !1 }), c); s.m.frustumCulled = !1; s.m.renderOrder = 3; s.num = c; s.L = L; s.sp = f.kind === "herd" ? 2.3 : f.kind === "net" ? 1.2 : 0; s.o.add(s.m); }
    Game.scene.add(s.o); return s;
  },
  kill(s) { if (!s || !s.o) return; Game.scene.remove(s.o); s.m && s.m.isInstancedMesh && (s.m.geometry.dispose(), s.m.material.dispose()); s.o = null; if (s.jf) { Game.scene.remove(s.jf); s.jf = null; } },
  table() { const g = this.on.g; const L = Object.values(this.F).filter(f => f.at.includes(g.id) && this.hourOk(f.hrs)); return { L, B: OKI_BIG[g.id].filter(([, hr]) => this.hourOk(hr)).map(b => b[0]) }; },
  spot() { for (let i = 0; i < 30; i++) { const a = Math.random() * TAU, d = 9 + Math.random() * (this.R - 13), x = this.CX + Math.sin(a) * d, z = this.CZ + Math.cos(a) * d; if (Math.hypot(x - this.sh.x, z - this.sh.z) > 11 && this.on.sch.every(s => Math.hypot(s.x - x, s.z - z) > 7)) return [x, z]; } return [this.CX + 15, this.CZ - 15]; },
  fill() {
    const o = this.on; if (!o || !o.host) return; const { L, B } = this.table();
    for (const s of [...o.sch]) if (!(s.big ? B.includes(s.id) : L.some(f => f.id === s.id)) && o.busyS !== s) { this.kill(s); o.sch.splice(o.sch.indexOf(s), 1); }
    while (o.sch.filter(s => !s.big).length < 5 && L.length) { const have = o.sch.map(s => s.id), miss = L.filter(f => !have.includes(f.id)), f = pick(miss.length ? miss : L), [x, z] = this.spot(); o.sch.push(this.mk1(f.id, 0, x, z, f.kind === "line" ? 1 : Math.round(f.pow * (0.7 + Math.random() * 0.6)))); }
    if (!o.sch.some(s => s.big) && B.length && !(o.bigCd > 0)) { const [x, z] = this.spot(); o.sch.push(this.mk1(pick(B), 1, x, z, 1)); }
  },
  mates() { if (this.robo) return [this.robo]; return Net.list().filter(f => this.on && f.room === 5 + this.on.gi); },
  mate() { return this.mates()[0] || null; },
  /* ---- 毎フレーム ---- */
  move(dt) {
    const s = this.sh, p = Game.player, st = p.st; st.t += dt; s.t += dt; let n = 0, r = s.d; const lock = this.on.net || Game.mode === "dialog" || Game.mode === "cut";
    const x = lock || UI.panelOpen ? { x: 0, z: 0, l: 0 } : Input.axis(); const slow = this.on.tug || this.on.big ? 0.12 : 1; if (x.l > 0.05) { r = Math.atan2(x.x, x.z); n = x.l * (6.2 + this.st().ship * 0.5) * slow; }
    const i = Mot.wrap(r - s.d); s.d += clamp(i, -2.4 * dt, 2.4 * dt) * (slow < 1 ? 0.1 : 1); s.v = lerp(s.v, n * clamp(Math.cos(i), 0.15, 1), 1 - Math.exp(-dt * (n ? 1.6 : 1.1)));
    let nx = s.x + Math.sin(s.d) * s.v * dt, nz = s.z + Math.cos(s.d) * s.v * dt; const D = Math.hypot(nx - this.CX, nz - this.CZ); if (D > this.R) { nx = this.CX + (nx - this.CX) * this.R / D; nz = this.CZ + (nz - this.CZ) * this.R / D; }
    s.x = nx; s.z = nz; s.lean = lerp(s.lean || 0, -clamp(i, -1, 1) * s.v * 0.02, 1 - Math.exp(-dt * 4)); const y = WATER_Y + 0.12 + Math.sin(s.t * 1.4) * 0.05;
    this.boat.position.set(s.x, y, s.z); this.boat.rotation.set(-s.v * 0.01 + Math.sin(s.t * 1.1) * 0.02, s.d, s.lean, "YXZ"); if (s.v > 1.4 && (s.wk -= dt * s.v) <= 0) { s.wk = 1; for (const k of [-1, 1]) FX.burst(s.x - Math.sin(s.d) * 1.7 + Math.cos(s.d) * k * 0.7, 0, s.z - Math.cos(s.d) * 1.7 - Math.sin(s.d) * k * 0.7, 0xf0f8fa, 2, 0.8, 0.8, 1.6); }
    p.x = s.x - Math.sin(s.d) * 0.12; p.z = s.z - Math.cos(s.d) * 0.12; p.y = y + 0.3; if (!st.act) st.pose = "sit"; p.dir = this.face !== undefined && (this.on.tug || this.on.net || this.on.big) ? this.face : s.d; st.speed = 0; Object.assign(Game.ride, { x: s.x, z: s.z, d: s.d, v: s.v });
    p.rig.root.position.set(p.x, p.y, p.z); p.rig.root.rotation.set(0, p.dir, 0); animateRig(p.rig, st, dt);
  },
  tick(dt) {
    const o = this.on; if (!o) return; o.t += dt; const S = Game.S;
    if (["oki", "okitug"].includes(Game.mode) && !UI.panelOpen) { const h0 = Math.floor(S.clock / 60); S.clock += dt * MIN_PER_SEC; if (Math.floor(S.clock / 60) !== h0) { this.fill(); this.meal(); } }
    this.net1(dt); if (!this.on) return; this.roboTick(dt);
    if (o.bigCd > 0) o.bigCd -= dt; const boats = [[this.sh.x, this.sh.z], ...this.mates().map(f => [f.x, f.z])];
    for (const s of o.sch) {
      s.t += dt;
      if (o.host) this.swim(s, dt, boats); else if (s.gx !== undefined) { const k = 1 - Math.exp(-dt * 5); const dx = s.gx - s.x, dz = s.gz - s.z; if (Math.hypot(dx, dz) > 0.05) s.a = angLerp(s.a, Math.atan2(dx, dz), k); s.x += dx * k; s.z += dz * k; }
      this.draw(s, dt);
    }
    o.herd && this.herdTick(dt, boats); this.flock(dt);
    if ((o.ht = (o.ht || 0) - dt) < 0) { o.ht = 0.12; this.hudTick(); }
  },
  swim(s, dt, boats) {
    const o = this.on, H = o.herd && o.herd.s === s ? o.herd : null, held = o.tug && o.tug.s === s || o.net && o.net.s === s || o.big && o.big.s === s || s.held > 0; if (s.held > 0) s.held -= dt; if (held) { s.vx = s.vz = 0; return; }
    if ((s.wt = (s.wt || 0) - dt) < 0) { s.wt = 3 + Math.random() * 5; const a = Math.random() * TAU, d = Math.random() * (this.R - 8); s.tx = this.CX + Math.sin(a) * d; s.tz = this.CZ + Math.cos(a) * d; }
    let ax = s.tx - s.x, az = s.tz - s.z, l = Math.hypot(ax, az) || 1, sp = H ? 0.5 : s.big ? 1.1 : s.kind === "line" ? 1.3 : 0.7; ax = ax / l * sp; az = az / l * sp;
    for (const [bx, bz] of boats) { const dx = s.x - bx, dz = s.z - bz, d = Math.hypot(dx, dz) || 1, R = H ? 8.5 : 0; if (d < R) { const k = (1 - d / R) * 5.2; ax += dx / d * k; az += dz / d * k; if (H && H.pat === 1 && d < 2.6) { s.n = Math.max(6, s.n - dt * 9); H.scare = 0.4; } } }
    if (H) H.force && ([ax, az] = H.force(ax, az, s, boats));
    const D = Math.hypot(s.x - this.CX, s.z - this.CZ); if (D > this.R - 2) { ax -= (s.x - this.CX) / D * 4; az -= (s.z - this.CZ) / D * 4; }
    const m = H ? 3.3 : 1.6; l = Math.hypot(ax, az); if (l > m) { ax *= m / l; az *= m / l; } const k = 1 - Math.exp(-dt * 2.2); s.vx = lerp(s.vx, ax, k); s.vz = lerp(s.vz, az, k); s.x += s.vx * dt; s.z += s.vz * dt; if (Math.hypot(s.vx, s.vz) > 0.1) s.a = angLerp(s.a, Math.atan2(s.vx, s.vz), 1 - Math.exp(-dt * 3));
  },
  draw(s, dt) {
    if (!s.o) return; const d = Math.hypot(s.x - this.sh.x, s.z - this.sh.z), vis = d < 15 || (this.on.herd && this.on.herd.s === s); s.al = lerp(s.al, vis ? 1 : 0, 1 - Math.exp(-dt * 3)); s.d = d; s.o.visible = s.al > 0.02; if (!s.o.visible) return;
    if (s.big) { const b = Math.sin(s.t * 0.55), up = this.on.big && this.on.big.s === s ? 0.6 : b * 0.45 + 0.05; s.o.position.set(s.x, WATER_Y - 0.3 + up, s.z); s.o.rotation.set(Math.cos(s.t * 0.55) * 0.12, s.a, 0); s.o.scale.setScalar(0.4 + s.al * 0.6); if (b > 0.97 && !(s.sp0 > 0)) { s.sp0 = 5; FX.burst(s.x, 0.8, s.z, 0xe8f8ff, 30, 2.6, 0.9, 5); Sound.plop(); } s.sp0 = (s.sp0 || 0) - dt; return; }
    const m = this._m || (this._m = new T.Matrix4()), q = this._q || (this._q = new T.Quaternion()), e = this._e || (this._e = new T.Euler()), v = this._v || (this._v = new T.Vector3()), c = this._c || (this._c = new T.Vector3()); s.m.material.opacity = s.al * (s.id === "o_okiami" ? 0.55 : 0.42);
    const f = this.F[s.id], den = s.kind === "herd" ? clamp(s.n / f.pow, 0.3, 1.3) : 1;
    for (let i = 0; i < s.num; i++) { const u = i * 2.399, r = s.sp * Math.sqrt((i + 0.5) / s.num) * den, w = u + s.t * (0.5 + 0.25 * (i % 3)), x = Math.sin(w) * r, z = Math.cos(w) * r * 0.75, wob = Math.sin(s.t * 6 + i) * 0.14; v.set(s.x + x, WATER_Y + 0.02, s.z + z); e.set(0, (s.num === 1 ? s.a : s.a * 0.3 + w + Math.PI / 2) + wob, 0); q.setFromEuler(e); c.set(s.L * 0.3, 0.012, s.L); m.compose(v, q, c); s.m.setMatrixAt(i, m); } s.m.instanceMatrix.needsUpdate = !0;
    s.jt = (s.jt === undefined ? 1 + Math.random() * 4 : s.jt) - dt; if (s.jt < 0 && s.al > 0.5) { s.jt = s.kind === "herd" ? 0.7 : 3 + Math.random() * 4; const a = Math.random() * TAU, R = s.sp * 0.8, x = s.x + Math.sin(a) * R, z = s.z + Math.cos(a) * R; FX.burst(x, WATER_Y + 0.05, z, 0xeaf6fa, 5, 1.1, 0.5, 5); if (!s.jf && s.id !== "o_okiami") { const o = s.jf = makeFish(f); o.scale.setScalar(clamp(0.5 / f.len, 0.55, 1.3)); Game.scene.add(o); const dd = Math.random() * TAU; Mot.tween(0.75, k => { o.position.set(x + Math.sin(dd) * k * 1.1, WATER_Y + Math.sin(k * Math.PI) * 0.75, z + Math.cos(dd) * k * 1.1); o.rotation.set(0, dd - Math.PI / 2, lerp(1, -1, k)); }, () => { Game.scene.remove(o); s.jf = null; }); } }
  },
  flock(dt) { const h0 = this.on.sch.find(s => s.kind === "herd"), day = Game.hour > 5 && Game.hour < 19; this.birds.forEach((b, i) => { b.visible = !!h0 && day; if (!b.visible) return; const t = this.on.t * 0.8 + i * 1.3, r = 1.8 + (i % 3) * 0.6; b.position.set(h0.x + Math.sin(t) * r, 2.7 + Math.sin(t * 1.7) * 0.4, h0.z + Math.cos(t) * r); b.rotation.set(0, t + Math.PI / 2, 0.25); b.w[0].rotation.z = Math.sin(t * 9) * 0.6; b.w[1].rotation.z = -Math.sin(t * 9) * 0.6; b.scale.setScalar(1.3); }); },
  near() { const o = this.on; let b = null, bd = 1e9; for (const s of o.sch) { const d = Math.hypot(s.x - this.sh.x, s.z - this.sh.z), r = s.big ? 6.5 : s.kind === "herd" ? 4.6 : 3.8; if (d < r && d < bd) { bd = d; b = s; } } return b; },
  nameOf(s) { const S = Game.S; return s.big ? ((S.keep || {})[s.id] ? KEEP[s.id].name : "大きな かげ") : S.dex[s.id] ? ITEMS[s.id].name : "なぞの むれ"; },
  label() { const o = this.on; if (!o) return ""; if (o.herd) return null; const s = this.near(); return s ? s.big ? "ロープ" : s.kind === "line" ? "つりあげる" : "あみを いれる" : null; },
  /* ---- とる ---- */
  room(n = 1) { if (this.held() + n > this.cap()) { UI.toast(this.cap() < OKI_SHIP[this.st().ship].cap ? "氷が たりない! これいじょう ひやせない" : "船倉が いっぱい!"); Sound.no(); return !1; } return !0; },
  act() {
    const o = this.on; if (o.herd) return; const s = this.near(); if (!s) return;
    if (this.sh.v > 3.4) { UI.toast("もうすこし ゆっくり 近づこう"); return; } this.face = Math.atan2(s.x - this.sh.x, s.z - this.sh.z);
    if (s.big) return this.bigGo(s); if (!this.room()) return; if (s.kind === "line") return this.tugGo(s); const mt = this.mate(); if (s.kind === "herd" && mt) return this.askHerd(s); this.netGo(s);
  },
  tugGo(s) {
    const f = this.F[s.id], pw = f.pow; Net.count && Net.emit("okihold", null, this.on.trip, s.id, 1); s.held = 99; const t = this.on.tug = { s, dx: 1, tug: null }; t.tug = new Tug({ gr: HD(0.16, 0.3), prog: HD(34, 28), gain: [0, 17, 14, 11, 9, 7.5, 6][pw], fall: 2.4 + pw * 0.35, bad: 26 + pw * 3, calm: [1.2, 2.1], wild: [0.6 + pw * 0.08, 1 + pw * 0.12], on: m => { if (m) { t.dx = Math.random() < 0.5 ? -1 : 1; Sound.bite(); Input.rumble(300, 0.8); t.lp = 0; } else Sound.nibble(); } }); Game.mode = "okitug"; doAct(Game.player.st, "pull", 0); Sound.swing();
  },
  netGo(s) { this.on.net = { s, i: 0, t: 0, sc: [], per: s.kind === "herd" ? 1.35 : 1.15, k: 2.4 }; Game.mode = "okitug"; doAct(Game.player.st, "net", 0); s.held = 99; Net.count && Net.emit("okihold", null, this.on.trip, s.id, 1); },
  bigGo(s) {
    const m = this.mate(); if (!m) { UI.toast("これは ふたり いないと むり! ともだちと いっしょに 来よう", null, "goal"); Sound.no(); return; }
    if (Math.hypot(m.x - s.x, m.z - s.z) > 11) { UI.toast(`${m.name}にも 近くへ 来て もらおう`); Net.emit("okicall", m, this.on.trip); return; }
    const n = 1 + Math.floor(Math.random() * 1e8); Net.emit("okibig", m, this.on.trip, s.id, n); this.bigOn(s, n);
  },
  bigOn(s, n) {
    const a = KEEP[s.id], r = seeded(n % 999983), b = this.on.big = { s, n, t: 0, ot: 0, r }; s.held = 99; this.face = Math.atan2(s.x - this.sh.x, s.z - this.sh.z);
    const nx = () => b.tug.mad ? 0.7 + r() * 0.7 : 1.2 + r() * 1.1; b.tug = new Tug({ prog: 20, gain: [9, 7, 5.6][a.need - 1], fall: 1.4, bad: 32, next: 1.7, on: m => { b.tug.next = nx(); if (m) { Sound.bite(); Input.rumble(300, 0.9); FX.burst(s.x, 0.4, s.z, 0xeaf6fa, 24, 2.8, 0.6, 5); } else Sound.nibble(); } }); Game.mode = "okitug"; doAct(Game.player.st, "pull", 0); Sound.welcome(); UI.toast(`${a.name}だ! ふたりで れんだ!`, null, "goal"); this.rope(!0);
  },
  rope(on) { if (on && !this.rp) { this.rp = [0, 1].map(() => { const l = new T.Line(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(new Float32Array(6), 3)), new T.LineBasicMaterial({ color: 0xf6e6c0 })); l.frustumCulled = !1; Game.scene.add(l); return l; }); } if (this.rp) this.rp.forEach(l => { l.visible = !!on; }); },
  ropeTo(i, a, b) { const l = this.rp && this.rp[i]; if (!l) return; l.geometry.attributes.position.array.set([...a, ...b]); l.geometry.attributes.position.needsUpdate = !0; },
  tugTick(hit, back, dt) {
    const o = this.on; if (!o) { Game.mode = "play"; return; } const p = Game.player, ax = Input.axis();
    if (o.tug) {
      const t = o.tug, g = t.tug, s = t.s; if (!Game.soft() && g.mad && g.t > 0.3 && !(ax.l > 0.4 && ax.x * -t.dx > 0.35)) g.ten += dt * 26; g.tick(dt); for (let i = 0; i < (hit ? Math.max(1, Math.min(4, Input.acts)) : 0); i++) { const r = g.tap(); r > 0 ? Sound.pat(Sound.now(), 300 + g.prog * 3, 0.16, 0.07) : r < 0 && (Sound.hit(), Input.buzz(40)); if (g.mad) break; }
      const st = g.mad && ax.l > 0.4 && ax.x * -t.dx > 0.35; if (st) { g.prog = Math.min(99, g.prog + dt * 12); g.ten = Math.max(0, g.ten - dt * 26); } const a = g.mad ? "drag" : "pull"; (!p.st.act || p.st.act.pose !== a) && doAct(p.st, a, 0);
      const f = 3.6 - g.prog / 100 * 2, w = this.face + Math.sin(this.on.t * (g.mad ? 8 : 2)) * (g.mad ? 0.35 : 0.12) + (g.mad ? t.dx * 0.25 : 0); s.x = lerp(s.x, this.sh.x + Math.sin(w) * f, 1 - Math.exp(-dt * 6)); s.z = lerp(s.z, this.sh.z + Math.cos(w) * f, 1 - Math.exp(-dt * 6)); s.a = w; this.rope(!0); this.rp[1].visible = !1; this.ropeTo(0, [p.x + Math.sin(this.face) * 0.5, p.y + 1, p.z + Math.cos(this.face) * 0.5], [s.x, WATER_Y, s.z]); if (Math.random() < dt * (g.mad ? 12 : 3)) FX.burst(s.x, WATER_Y + 0.05, s.z, 0xeaf6fa, 4, 1.5, 0.45, 5);
      Mini.show(g.mad ? st ? "いいぞ! そのまま…" : `あばれてる! ${t.dx < 0 ? "→" : "←"} へ いなせ` : g.ten > 60 ? "糸が きれそう!" : "いまだ! れんだ!", g.prog, g.ten, g.mad); Game.fishMad = g.mad;
      if (g.ten >= 100 || g.prog <= 0 || back) { this.lose(s, back ? "あきらめた" : g.ten >= 100 ? "糸が プツン! …きれちゃった" : "するりと にげられた…"); } else if (g.won) { this.stopTug(); this.gain(s, 1); }
      return;
    }
    if (o.net) {
      const n = o.net, s = n.s; n.t += dt; n.k = lerp(2.4, 0.45, n.t / n.per); const c = Game.toScreen(s.x, WATER_Y, s.z), gd = Math.abs(n.k - 1) < HD(0.21, 0.15); Mini.show(`あみを なげる! ${n.i + 1} / 3`, n.sc.reduce((a, b) => a + b, 0) / 3 * 100, 0, !1); Mini.circle(c[0], c[1], n.k, gd);
      const next = v => { n.sc.push(v); n.i++; n.t = 0; n.per *= 0.88; Game.pop(v > 0.9 ? "かんぺき!" : v > 0.5 ? "いいね!" : "おしい!", s.x, 1.2, s.z); v ? (Sound.swing(), doAct(p.st, "netswing", 0.4), FX.burst(s.x, 0.1, s.z, 0xeaf6fa, 14, 2, 0.5, 5)) : Sound.drop(); if (n.i >= 3) { const q = n.sc.reduce((a, b) => a + b, 0) / 3; o.net = null; Mini.hide(); stopAct(p.st); Game.mode = "oki"; s.held = 0; if (q < 0.2) return this.lose(s, "むれに にげられた…"); this.gain(s, Math.max(1, Math.round(s.n * q * (s.kind === "herd" ? 0.35 : 0.8)))); } };
      if (back) { this.lose(s, "あみを ひきあげた"); return; } if (hit && n.t > 0.15) next(gd ? Math.abs(n.k - 1) < HD(0.08, 0.065) ? 1 : 0.7 : 0.15); else if (n.t >= n.per) next(0); return;
    }
    if (o.big) {
      const b = o.big, g = b.tug, s = b.s, m = this.mate(), c = m && m.co && m.co.k === "oki" && m.co.b && m.co.b[0] === b.n ? m.co.b : null; b.t += dt; if (b.over) return; g.tick(dt); for (let i = 0; i < (hit ? Math.max(1, Math.min(4, Input.acts)) : 0); i++) { const r = g.tap(); r > 0 ? Sound.pat(Sound.now(), 260 + g.prog * 3, 0.18, 0.08) : r < 0 && (Sound.hit(), Input.buzz(40)); if (g.mad) break; }
      const a = g.mad ? "drag" : "pull"; (!p.st.act || p.st.act.pose !== a) && doAct(p.st, a, 0); const his = c ? Net.num(c[1], 0, 100) : 0, sum = Math.min(78, g.prog) + Math.min(78, his); this.ropeTo(0, [p.x, p.y + 1, p.z], [s.x, 0.2, s.z]); m && this.ropeTo(1, [m.x, m.y + 1, m.z], [s.x, 0.2, s.z]); s.a += Math.sin(b.t * (g.mad ? 7 : 2)) * dt * (g.mad ? 1.2 : 0.3);
      Mini.show(!m ? "ともだちが いない…" : g.mad ? "あばれてる! まって…" : g.ten > 60 ? "ロープが きれそう!" : `${m.name}と いっしょに れんだ!`, sum / 1.3, g.ten, g.mad); if (!m) b.ot += dt; else b.ot = 0;
      const win = sum >= 130 || (c && c[2] === 1), bad = g.ten >= 100 || (c && c[2] === 2) || b.ot > 4 || (b.t > 7 && sum <= 1) || back; if (win || bad) { b.over = 1; b.w = win ? 1 : 2; this.send(!0); const n = b.n; setTimeout(() => { if (this.on && this.on.big && this.on.big.n === n) { this.on.big = null; win ? this.bigWin(s) : this.lose(s, "ロープが はずれて にげられた…"); } }, 700); }
      return;
    }
    Game.mode = "oki";
  },
  stopTug() { const o = this.on; Mini.hide(); this.rope(!1); if (o) { o.tug = o.net = o.big = null; } stopAct(Game.player.st); if (Game.mode === "okitug") Game.mode = "oki"; },
  stopAll() { this.stopTug(); this.on && this.on.herd && this.herdEnd(); },
  lose(s, t) { this.stopTug(); UI.toast(t); Sound.cancel(); mood(Game.player.st, "sad", 2); this.gone(s); },
  gone(s) { const o = this.on; if (!o) return; s.held = 0; FX.burst(s.x, 0.1, s.z, 0xeaf6fa, 10, 1.6, 0.5, 5); if (o.host) { const i = o.sch.indexOf(s); if (i >= 0) o.sch.splice(i, 1); if (s.big) o.bigCd = 25; this.kill(s); setTimeout(() => this.on === o && this.fill(), 3500); } else { Net.emit("okigone", null, o.trip, s.id); s.dead = performance.now() + 2500; } },
  gain(s, n) {
    const o = this.on, f = this.F[s.id], S = Game.S; n = Math.max(1, Math.min(n, this.cap() - this.held())); const nw = !S.dex[s.id], H = this.st().hold; H[s.id] = (H[s.id] || 0) + n; S.dex[s.id] = 1; o.got[s.id] = (o.got[s.id] || 0) + n; S.cnt.fish += n; Game.bump("fish");
    const p = Game.player, k = Math.min(7, n); for (let i = 0; i < k; i++) { const m = makeFish(f), sx = s.x + rand(-1, 1), sz = s.z + rand(-1, 1), sc = clamp(0.7 / f.len, 0.5, 1.2); m.scale.setScalar(sc); Game.scene.add(m); setTimeout(() => Mot.tween(0.7, q => { m.position.set(lerp(sx, p.x, q), lerp(0, p.y + 0.4, q) + Math.sin(q * Math.PI) * 2, lerp(sz, p.z, q)); m.rotation.set(0, q * 7, q * 3); }, () => Game.scene.remove(m)), i * 90); }
    Sound.fanfare(); doAct(p.st, "cheer", 2); CFX && CFX.splash && CFX.splash(s.x, s.z, 1); UI.catchCard(s.id, f.kind === "line" ? fishCm({ id: s.id, len: f.len }) * (0.85 + Math.random() * 0.3) : f.len * 100 * 0.6, n >= f.pow ? 3 : 2, !1, nw, 0); UI.toast(`${ITEMS[s.id].name} ×${n}! ${nw ? "はじめて!" : ""} (船倉 ${this.held()}/${this.cap()})`, s.id, "goal"); this.gone(s); Game.save();
  },
  bigWin(s) {
    this.stopTug(); const S = Game.S, a = KEEP[s.id], f = !(S.keep = S.keep || {})[a.id]; S.keep[a.id] = (S.keep[a.id] || 0) + 1; const pay = (f ? 1200 : 500) * a.need; Game.addHoney(pay); Sound.fanfare(); doAct(Game.player.st, "jaan", 2.6); for (let i = 0; i < 5; i++) setTimeout(() => FX.burst(s.x + rand(-2, 2), 2 + rand(0, 2), s.z + rand(-2, 2), pick([0xffd24a, 0x9ad0f2, 0xff9ab0]), 30, 2.8, 1.2, 1.5), i * 200);
    this.on.got[a.id] = 1; UI.toast(`${a.name}を むかえた! ハチミツ +${nf(pay)}`, null, "goal"); setTimeout(() => UI.toast("みらい島の 水族館で 会えるよ"), 1600); this.gone(s); Game.checkTasks(); Game.save();
  },
  /* ---- おいこみ漁 ---- */
  askHerd(s) {
    UI.openPanel(`${this.nameOf(s)}の 大きな むれ!`, null, (t, b) => { const r = h("div", { class: "rows" }); OKI_PAT.forEach((p, i) => r.append(h("div", { class: "row" }, h("div", { class: "r-main" }, h("h3", null, p.name, h("span", { class: "tagc" }, `ふたり・${p.mul}ばい`)), h("p", null, p.desc)), h("button", { type: "button", class: "btn primary", on: { click: () => { UI.closePanel(); this.herdAsk(s, i); } } }, "これで!")))); r.append(h("div", { class: "row" }, h("div", { class: "r-main" }, h("h3", null, "ひとりで あみを いれる"), h("p", null, "とれるのは むれの 3分の1 くらい。")), h("button", { type: "button", class: "btn", on: { click: () => { UI.closePanel(); this.netGo(s); } } }, "ひとりで"))); b.append(h("p", { class: "note" }, `${this.mate() ? this.mate().name : "ともだち"}と 船で わかれて おいこもう。かたちを えらんでね。`), r); });
  },
  herdAsk(s, pat) { const o = this.on; if (o.host) this.herdGo(s, pat); else Net.emit("okiherd", null, o.trip, s.id, pat); },
  herdGo(s, pat, g) {
    const o = this.on; if (!o || o.herd) return; const a = g ? g[2] : Math.atan2(this.CX - s.x, this.CZ - s.z) + rand(-0.5, 0.5), gx = g ? g[0] : clamp(s.x + Math.sin(a) * 15, this.CX - 30, this.CX + 30), gz = g ? g[1] : clamp(s.z + Math.cos(a) * 15, this.CZ - 30, this.CZ + 30);
    const H = o.herd = { s, pat, gx, gz, a: Math.atan2(gx - s.x, gz - s.z), t: 0, lim: pat === 2 ? 60 : 75, cov: new Uint8Array(36), age: new Float32Array(36), by: [0, 1, 2, 3, 4].map(() => new Set()), cnt: 0, n0: s.n }; if (g) H.a = a; const sa = Math.sin(H.a), ca = Math.cos(H.a);
    // 進む向き=(sa,ca)、よこ=(ca,-sa)
    H.rel = (x, z) => [(x - gx) * ca - (z - gz) * sa, (x - gx) * sa + (z - gz) * ca];
    H.force = (ax, az, q, boats) => {
      const [u, w] = H.rel(q.x, q.z);
      // かたがわしか 船が いないと、むれは あいている ほうへ にげる
      if (pat < 2) { const nr = boats.filter(b => Math.hypot(b[0] - q.x, b[1] - q.z) < 11).map(b => H.rel(b[0], b[1])[0] - u), L = nr.some(v => v < 0.6), R = nr.some(v => v > -0.6); if (nr.length && (nr.length < 2 || !(L && R))) { const m = nr.reduce((a, b) => a + b, 0), k = (m > 0 ? -1 : 1) * 2.6; ax += ca * k; az -= sa * k; } }
      if (pat === 0 && w > -9 && w < 0.5) { const k = (u > 0 ? 1 : -1) * 1.05 * (1 + w / 9); ax += ca * k; az += -sa * k; }
      if (pat === 1) { const wd = 1 + clamp(-w / 9, 0, 1) * 6; if (w > -9 && w < 1 && Math.abs(u) > wd - 0.8 && Math.abs(u) < wd + 1.2) { const k = (Math.abs(u) < wd ? -1 : 1) * Math.sign(u) * 4; ax += ca * k; az += -sa * k; } if (w > -10 && w < 0) { const k = 0.7 * (u > 0 ? 1 : -1); ax += ca * k; az -= sa * k; } }
      if (pat === 2) { let bi = -1, bl = 0; for (let i = 0; i < 36; i++) { let l = 0; while (l < 36 && !H.cov[(i + l) % 36]) l++; if (l > bl) { bl = l; bi = i + l / 2; } } const t = bi / 36 * TAU; ax = Math.sin(t) * 0.9; az = Math.cos(t) * 0.9; for (const [bx, bz] of boats) { const dx = q.x - bx, dz = q.z - bz, d = Math.hypot(dx, dz) || 1; if (d < 6) { ax += dx / d * (1 - d / 6) * 2.6; az += dz / d * (1 - d / 6) * 2.6; } } }
      return [ax, az];
    };
    this.gear(H); this.el && (this.el.classList.add("herd"), document.getElementById("app").classList.add("herd")); Sound.welcome(); UI.toast(`おいこみ漁「${OKI_PAT[pat].name}」スタート!`, null, "goal"); this.send(!0);
  },
  gear(H) {
    const g = [], r = 0xf07030, w = 0xfaf6ee, bu = (x, z, i) => P("sphere", i % 2 ? r : w, { p: [x, 0.05, z], s: 0.2, ao: 0 }), rp = (a, b) => stick(TUBE, 0xf6e6c0, [a[0], 0, a[1]], [b[0], 0, b[1]], 0.03);
    if (H.pat === 0) { for (let i = -5; i <= 5; i++) g.push(bu(i, 0, i + 5)); g.push(rp([-5, 0], [5, 0])); for (const s of [-1, 1]) g.push(stick(TUBE, r, [s * 5, -0.1, 0], [s * 5, 1.5, 0], 0.05), P("cone", s > 0 ? 0x3f8fd0 : 0xf0c03c, { p: [s * 5 + 0.25, 1.35, 0], s: [0.16, 0.5, 0.05], r: [0, 0, -Math.PI / 2], ao: 0 })); }
    if (H.pat === 1) for (const s of [-1, 1]) { let l = null; for (let i = 0; i <= 9; i++) { const c = [s * (1 + i / 9 * 6), -i]; g.push(bu(c[0], c[1], i)); l && g.push(rp(l, c)); l = c; } g.push(stick(TUBE, r, [s * 7, -0.1, -9], [s * 7, 1.5, -9], 0.05)); } if (H.pat === 1) g.push(P("sphere", 0x3f7f8a, { p: [0, -0.02, 1.2], s: [1.4, 0.1, 1.6], ao: 0 }));
    const o = H.o = new T.Group(); if (g.length) o.add(bake(G(g), MAT.flat)); o.position.set(H.gx, WATER_Y + 0.05, H.gz); o.rotation.y = H.a; Game.scene.add(o);
    if (H.pat === 2) { o.position.set(0, WATER_Y + 0.06, 0); o.rotation.y = 0; H.b = []; const m = [r, w].map(c => bake(G([P("sphere", c, { s: 0.2, ao: 0 })]), MAT.flat)); for (let i = 0; i < 36; i++) { const b = m[i % 2].clone(); b.visible = !1; o.add(b); H.b.push(b); } }
  },
  herdTick(dt, boats) {
    const o = this.on, H = o.herd, s = H.s; H.t += dt; H.scare = Math.max(0, (H.scare || 0) - dt); let prog = 0, txt = "";
    if (H.pat === 2) { if (o.host) for (let i = 0; i < 36; i++) if (H.cov[i] && (H.age[i] -= dt) < 0) H.cov[i] = 0; boats.forEach(([bx, bz], n) => { const dx = bx - s.x, dz = bz - s.z, d = Math.hypot(dx, dz); if (o.host && d > 2 && d < 11) { const i = Math.floor(((Math.atan2(dx, dz) / TAU + 1) % 1) * 36); H.by[n] && H.by[n].add(i); for (const k of [i, (i + 1) % 36]) { H.cov[k] = 1; H.age[k] = 6.5; } } }); H.cnt = H.cov.reduce((a, b) => a + b, 0); prog = H.cnt / 34 * 100; H.b.forEach((b, i) => { b.visible = !!H.cov[i]; const a = (i + 0.5) / 36 * TAU; b.position.set(s.x + Math.sin(a) * 5, Math.sin(H.t * 3 + i) * 0.05, s.z + Math.cos(a) * 5); }); txt = "ふたりで 反対まわりに! あみは だんだん しずむ"; if (o.host && H.cnt >= 34 && H.by.filter(v => v.size >= 7).length >= 2) return this.herdWin(); }
    else { const [u, w] = H.rel(s.x, s.z), d = Math.hypot(u, w); prog = clamp(1 - d / 16, 0, 1) * 100; txt = H.scare > 0 ? "近すぎる! むれが ちっていく…" : H.pat === 1 ? "ふくろの おくまで そっと…" : "左右から はさんで あみへ!"; if (o.host && (H.pat === 0 ? Math.abs(u) < 4.8 && Math.abs(w) < 1.1 : Math.abs(u) < 2 && w > -1.6 && w < 2.5)) { if (boats.filter(b => Math.hypot(b[0] - s.x, b[1] - s.z) < 13).length >= 2) return this.herdWin(); H.scare = 1; const sa = Math.sin(H.a), ca = Math.cos(H.a), k = Math.random() < 0.5 ? 6 : -6; Mot.tween(0.8, () => { s.x += (ca * k - sa * 5) * 0.03; s.z += (-sa * k - ca * 5) * 0.03; }); if (!H.sl) { H.sl = 1; UI.toast("かたがわが あいていて すりぬけた! ふたりで はさもう"); } } }
    Mini.show(`${txt} のこり ${Math.max(0, Math.ceil(H.lim - H.t))}秒`, prog, clamp(H.t / H.lim * 100, 0, 100), H.scare > 0);
    if (o.host && H.t > H.lim) { Net.emit("okihend", null, o.trip, 0, s.n); const q = H.s; this.herdEnd(); this.lose(q, "むれは 沖へ にげてしまった…"); }
    if (o.host && !this.mate() && (H.al = (H.al || 0) + dt) > 5) { const q = H.s; this.herdEnd(); this.lose(q, "ともだちが いなくなってしまった"); }
  },
  herdWin() { const o = this.on, H = o.herd, s = H.s, n = Math.round(s.n * OKI_PAT[H.pat].mul * 0.6); Net.emit("okihend", null, o.trip, n, s.id); FX.burst(s.x, 0.3, s.z, 0xeaf6fa, 60, 3.2, 0.9, 5); this.herdEnd(); this.gain(s, n); },
  herdEnd() { const H = this.on && this.on.herd; if (!H) return; H.o && Game.scene.remove(H.o); this.on.herd = null; Mini.hide(); document.getElementById("app").classList.remove("herd"); this.el && this.el.classList.remove("herd"); },
  /* ---- つうしん ---- */
  send(now) {
    const o = this.on; if (!o || !o.duo && !Net.count) return; const c = { k: "oki", n: o.trip, h: o.host ? 1 : 0 }, q = v => Math.round(v * 10) / 10; if (o.big) c.b = [o.big.n, Math.round(o.big.tug.prog), o.big.w || 0];
    if (o.host) { c.s = o.sch.map(s => [s.id, q(s.x - this.CX), q(s.z - this.CZ), Math.round(s.n)]); if (o.herd) { const H = o.herd; let bits = ""; if (H.pat === 2) bits = H.cov.join(""); c.d = [H.s.id, H.pat, q(H.gx - this.CX), q(H.gz - this.CZ), Math.round(H.a * 100) / 100, bits, Math.round(H.t)]; } } Net.co = c;
  },
  net1(dt) {
    const o = this.on; if ((o.nt = (o.nt || 0) - dt) < 0) { o.nt = o.herd || o.big ? 0.16 : 0.4; this.send(); }
    if (o.host) return; const f = this.mates().find(m => m.co && m.co.k === "oki" && m.co.h === 1 && m.co.n === o.trip);
    if (!f) { o.lost = (o.lost || 0) + dt; if (o.lost > 9) { o.host = !0; o.food = 0; UI.toast("船長と はぐれた。ひとりで つづけよう"); this.fill(); } return; } o.lost = 0;
    const L = Array.isArray(f.co.s) ? f.co.s.slice(0, 9) : [], seen = new Set(), num = Net.num;
    for (const e of L) { if (!Array.isArray(e) || typeof e[0] !== "string" || !(this.F[e[0]] || KEEP[e[0]])) continue; let s = o.sch.find(q => q.id === e[0] && !seen.has(q)); const x = this.CX + num(e[1], -60, 60), z = this.CZ + num(e[2], -60, 60); if (s && s.dead > performance.now()) { seen.add(s); continue; } if (!s) { s = this.mk1(e[0], KEEP[e[0]] ? 1 : 0, x, z, 1); o.sch.push(s); } s.gx = x; s.gz = z; s.n = num(e[3], 0, 400, 1); seen.add(s); }
    for (const s of [...o.sch]) if (!seen.has(s) && !(o.tug && o.tug.s === s) && !(o.net && o.net.s === s) && !(o.big && o.big.s === s)) { if (o.herd && o.herd.s === s) this.herdEnd(); this.kill(s); o.sch.splice(o.sch.indexOf(s), 1); }
    const d = f.co.d; if (Array.isArray(d)) { const s = o.sch.find(q => q.id === d[0]); if (s && !o.herd) this.herdGo(s, num(d[1], 0, 2) | 0, [this.CX + num(d[2], -60, 60), this.CZ + num(d[3], -60, 60), num(d[4], -7, 7)]); if (o.herd) { o.herd.t = Math.max(o.herd.t, num(d[6], 0, 99)); if (typeof d[5] === "string") for (let i = 0; i < 36; i++) o.herd.cov[i] = d[5][i] === "1" ? 1 : 0; } } else if (o.herd && o.herd.t > 1.5) this.herdEnd();
  },
  /* おてつだいロボ (開発者モード): ひとりで ふたり用を ためす */
  roboOn(on) { if (this.robo) { Game.scene.remove(this.robo.bt); disposeRig(this.robo.rig); this.robo = null; } if (!on || !this.on) return; const rig = makeBear({ type: "yozora", scale: 0.62, seed: 21, patch: !1, cls: "npc" }), bt = this.shipM(1); Game.scene.add(rig.root, bt); this.robo = { id: "robo", name: "おてつだいロボ", bot: 1, x: this.sh.x + 5, z: this.sh.z, y: WATER_Y + 0.42, d: 0, rig, bt, st: { t: 0, speed: 0, pose: "sit" }, co: { k: "oki" }, p: 0 }; },
  roboTick(dt) {
    const r = this.robo, o = this.on; if (!r) return; if (!o) { this.roboOn(0); return; } let tx = this.sh.x + 4.5, tz = this.sh.z + 1; const b = o.big, H = o.herd;
    if (b) { const a = Math.atan2(this.sh.x - b.s.x, this.sh.z - b.s.z) + 2.4; tx = b.s.x + Math.sin(a) * 3.6; tz = b.s.z + Math.cos(a) * 3.6; if (!b.tug.mad) r.p = Math.min(78, r.p + dt * 9); r.co.b = [b.n, r.p, 0]; } else { r.p = 0; r.co.b = null; const g = o.sch.find(s => s.big && Math.hypot(s.x - this.sh.x, s.z - this.sh.z) < 14); if (g) { tx = g.x + 4; tz = g.z + 3; } }
    if (H) { const s = H.s; if (H.pat === 2) { const a = Math.atan2(r.x - s.x, r.z - s.z) + 0.5; tx = s.x + Math.sin(a) * 6; tz = s.z + Math.cos(a) * 6; } else { const [u0] = H.rel(s.x, s.z), [mu] = H.rel(this.sh.x, this.sh.z), sd = mu > u0 ? -1 : 1, sa = Math.sin(H.a), ca = Math.cos(H.a), off = sd * 3.3 + u0 * 0.8; tx = s.x - sa * 5 + ca * off; tz = s.z - ca * 5 - sa * off; } }
    const dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz), v = Math.min(6.4, d * 2); if (d > 0.3) { r.x += dx / d * v * dt; r.z += dz / d * v * dt; r.d = angLerp(r.d, Math.atan2(dx, dz), 1 - Math.exp(-dt * 4)); }
    r.st.t += dt; r.bt.position.set(r.x, WATER_Y + 0.12, r.z); r.bt.rotation.y = r.d; r.rig.root.position.set(r.x - Math.sin(r.d) * 0.12, r.y, r.z - Math.cos(r.d) * 0.12); r.rig.root.rotation.y = r.d; animateRig(r.rig, r.st, dt);
  },
  /* ---- 画面 ---- */
  hud(on) {
    if (!this.el) {
      const b = (t, s, f) => h("button", { type: "button", class: "sbtn", on: { click: () => { if (["oki"].includes(Game.mode) && !UI.panelOpen && !this.on.herd) { Sound.ui(); f(); } } } }, h("span", null, s + " "), t);
      this.el = h("div", { id: "oki-hud" }, this.info = h("div", { id: "oki-info", class: "patch" }), h("div", { id: "oki-btns" }, b("探知機", "📡", () => { this.on.sonar = this.on.sonar ? 0 : 1; this.el.classList.toggle("rad", !!this.on.sonar); }), b("まつ", "⏳", () => this.waitUI()), b("えもの", "📖", () => this.book()), b("かえる", "⚓", () => this.askHome())), this.rad = h("canvas", { id: "oki-rad", width: 260, height: 260 })); $("hud").append(this.el);
    }
    this.el.hidden = !on; $("app").classList.toggle("oki", on); this.el.classList.toggle("rad", on); if (on) this.on.sonar = 1;
  },
  hudTick() {
    const o = this.on, L = `${o.g.name}`, f = o.host ? `食料・水 あと ${Math.max(0, Math.floor(o.food / o.n))}日` : "食料は 船長もち"; const t = `${L}｜${f}｜船倉 ${this.held()}/${this.cap()}`; if (this.info._t !== t) { this.info._t = t; this.info.textContent = ""; this.info.append(h("b", null, L), h("span", null, f), h("span", null, `船倉 ${this.held()}/${this.cap()}`)); }
    if (!o.sonar) return; const c = this.rad.getContext("2d"), R = 124, C = 130, k = R / 42, sw = (o.t * 1.6) % TAU; c.clearRect(0, 0, 260, 260); c.fillStyle = "rgba(12,46,52,.88)"; c.beginPath(); c.arc(C, C, R + 4, 0, TAU); c.fill(); c.strokeStyle = "rgba(120,240,190,.35)"; c.lineWidth = 2; for (const r of [0.33, 0.66, 1]) { c.beginPath(); c.arc(C, C, R * r, 0, TAU); c.stroke(); } c.beginPath(); c.moveTo(C - R, C); c.lineTo(C + R, C); c.moveTo(C, C - R); c.lineTo(C, C + R); c.stroke();
    c.fillStyle = "rgba(120,240,190,.16)"; c.beginPath(); c.moveTo(C, C); c.arc(C, C, R, sw - 0.6, sw); c.fill(); const at = (x, z) => { let dx = (x - this.sh.x) * k, dz = (z - this.sh.z) * k; const d = Math.hypot(dx, dz); if (d > R - 8) { dx *= (R - 8) / d; dz *= (R - 8) / d; } return [C + dx, C + dz]; };
    for (const s of o.sch) { const [x, y] = at(s.x, s.z), r = s.big ? 15 : s.kind === "herd" ? 11 : s.kind === "net" ? 7 : 5.5; c.fillStyle = s.big ? "#ff8a7a" : s.kind === "herd" ? "#ffd86a" : "#8af0c0"; c.globalAlpha = 0.6 + 0.4 * Math.sin(o.t * 4 + s.t); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.globalAlpha = 1; if (s.big) { c.fillStyle = "#4a1a14"; c.font = "900 18px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("2人", x, y); } }
    for (const m of this.mates()) { const [x, y] = at(m.x, m.z); c.fillStyle = "#f3a3c2"; c.beginPath(); c.arc(x, y, 8, 0, TAU); c.fill(); } if (o.herd && o.herd.pat < 2) { const [x, y] = at(o.herd.gx, o.herd.gz); c.strokeStyle = "#ff9a4a"; c.lineWidth = 5; c.strokeRect(x - 9, y - 9, 18, 18); }
    c.save(); c.translate(C, C); c.rotate(Math.PI - this.sh.d); c.fillStyle = "#fff"; c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 9); c.lineTo(-8, 9); c.fill(); c.restore();
  },
  book() { const { L, B } = this.table(), g = this.on.g, S = Game.S; UI.openPanel(`${g.name}の えもの`, null, (t, b) => { const r = h("div", { class: "rows" }); b.append(h("p", { class: "note" }, "いま 会えるものに しるしが つきます。探知機: みどり=ひとりで / きいろ=大きな むれ / あか=ふたり用")); for (const f of Object.values(this.F)) if (f.at.includes(g.id)) r.append(h("div", { class: "row" }, icon(f.id), h("div", { class: "r-main" }, h("h3", null, S.dex[f.id] ? ITEMS[f.id].name : "？？？", L.includes(f) ? h("span", { class: "tagc" }, "いま 会える") : null), h("p", null, this.hTxt(f.hrs))))); for (const [id, hr] of OKI_BIG[g.id]) r.append(h("div", { class: "row" }, icon(id), h("div", { class: "r-main" }, h("h3", null, (S.keep || {})[id] ? ITEMS[id].name : "大きな かげ", B.includes(id) ? h("span", { class: "tagc" }, "いま 会える") : null), h("p", null, this.hTxt(hr) + "・ふたり用")))); b.append(r); }); },
  waitUI() {
    UI.openPanel("時間を すすめる", null, (t, b) => { const H0 = Game.hour, c = h("div", { class: "center" }), to = x => { let d = x - H0; if (d <= 0.3) d += 24; return d; }; b.append(h("p", { class: "note" }, `いま ${Math.floor(H0)}時ごろ。日づけを またぐと 食料と 水が へります。`)); for (const [n, d] of [["1時間 まつ", 1], ["夜あけ前 (4時) まで", to(4)], ["朝 (8時) まで", to(8)], ["昼 (12時) まで", to(12)], ["夕方 (17時) まで", to(17)], ["夜 (21時) まで", to(21)]]) c.append(h("button", { type: "button", class: "btn", on: { click: () => { UI.closePanel(); Net.count && this.mate() && Net.emit("okiwait", null, this.on.trip, Math.round(d * 60)); this.skip(d * 60); } } }, n)); b.append(c); });
  },
  async skip(m) { const o = this.on; if (!o || o.sk) return; o.sk = 1; this.stopAll(); Game.mode = "cut"; Game.busy = !0; await UI.fade(!0); Game.S.clock += m; Game.busy = !1; if (this.on !== o) return; for (const s of o.sch) this.kill(s); o.sch = []; o.bigCd = 0; this.fill(); await wait(250); Game.mode = "oki"; o.sk = 0; await UI.fade(!1); this.meal(); },
  meal() { const o = this.on; if (!o || !o.host) return; const d = Game.day - o.day; if (d <= 0) return; o.day = Game.day; o.food -= d * o.n; if (o.food < 0) { UI.toast("食料と 水が なくなった! 港へ もどろう", null, "goal"); setTimeout(() => this.on === o && this.home(), 1200); } else UI.toast(`${Game.day}日目の 朝ごはん。食料 あと ${Math.floor(o.food / o.n)}日ぶん`); },
  async askHome() { Game.mode = "dialog"; const n = await UI.ask(null, `港へ もどる?${this.on.g.days ? ` (${this.on.g.days}日 かかる)` : ""} 船倉には ${this.held()}ひき。`, ["もどる", "まだ いる"]); if (!this.on) return; Game.mode = "oki"; n === 0 && this.home(); },
};
{
  for (const [id, name, at, kind, hrs, price, len, c1, c2, pow, ex, desc] of OKI_F) { const f = { id, name, zone: "oki", time: "all", w: 0, price, c1, c2, len, desc, ...ex }; Oki.F[id] = { ...f, at, kind, hrs, pow }; FISH.push(f); ITEMS[id] = { name, cat: "fish", price, desc: `${desc} (沖の漁)` }; }
  DEX_TOTAL += OKI_F.length;
  const T1 = Net.on, ok = n => Oki.on && Oki.on.trip === n;
  T1.oki = async (f, [gi, n, m]) => { gi = Net.num(gi, 0, 4) | 0; const g = OKI_G[gi]; if (!["play", "sit"].includes(Game.mode) || Game.busy || UI.panelOpen || UI.talking || Room.on || Place.on) { UI.toast(`${f.name}が 沖の漁に さそっている (いまは 行けない)`); return; } Game.sit && Game.standUp(); Game.mode = "dialog"; const a = await UI.ask(f.name, `${g.name}へ 漁に 行こう! 食料は まかせて。(${g.sub})`, ["いっしょに 行く!", "こんどね"], { voice: 1.8 }); Game.mode = "play"; if (a === 0) { if (Game.ride) { Game.ride = null; Game.S.proj.boat && Game.moorAt("home"); } await Oki.depart(gi, !0, { n, m: Net.num(m, 0, 1440), by: f.id }); } };
  T1.okiend = (f, [n]) => { if (ok(n) && !Oki.on.host) Oki.home("船長と いっしょに 港へ もどろう"); };
  T1.okiwait = (f, [n, m]) => { if (ok(n) && Game.mode !== "cut") { UI.panelOpen && UI.closePanel(); Oki.skip(Net.num(m, 0, 1500)); } };
  T1.okihold = (f, [n, id]) => { if (ok(n) && Oki.on.host) { const s = Oki.on.sch.find(s => s.id === id); if (s) s.held = 14; } };
  T1.okigone = (f, [n, id]) => { if (ok(n) && Oki.on.host) { const s = Oki.on.sch.find(s => s.id === id); if (s && !(Oki.on.tug && Oki.on.tug.s === s)) Oki.gone(s); } };
  T1.okicall = f => { if (Oki.on) UI.toast(`${f.name}が 大きな えものの そばで よんでいる!`, null, "goal"); };
  T1.okibig = (f, [n, id, k]) => { if (!ok(n) || Oki.on.big || Oki.on.tug || Oki.on.net) return; const s = Oki.on.sch.find(s => s.id === id); if (s) { UI.panelOpen && UI.closePanel(); Oki.bigOn(s, Net.num(k, 1, 1e9, 1)); } };
  T1.okiherd = (f, [n, id, p]) => { if (ok(n) && Oki.on.host && !Oki.on.herd) { const s = Oki.on.sch.find(s => s.id === id); if (s) Oki.herdGo(s, Net.num(p, 0, 2) | 0); } };
  T1.okihend = (f, [n, k, id]) => { if (!ok(n) || Oki.on.host) return; const s = Oki.on.sch.find(s => s.id === id) || (Oki.on.herd && Oki.on.herd.s); Oki.herdEnd(); if (k > 0 && s) { const g = Oki.gone; Oki.gone = q => { q.dead = performance.now() + 2500; }; try { Oki.gain(s, Net.num(k, 1, 400, 1)); } finally { Oki.gone = g; } } else UI.toast("むれは 沖へ にげてしまった…"); };
  Game.modes.oki = function (n, r) { if (!Oki.on) { this.mode = "play"; return; } n ? Oki.act() : r && !Oki.on.herd && Oki.askHome(); };
  Game.modeName.oki = () => Oki.label();
  Game.modes.okitug = function (n, r, dt) { Oki.tugTick(n, r, dt); };
  Game.modeName.okitug = () => { const o = Oki.on; if (!o) return ""; const t = o.tug || o.big; return t ? t.tug.mad ? "まって…" : "ひっぱる! (れんだ)" : "なげる!"; };
  // 海の上は 広く 見せる。おいこみ漁では むれと あみが 入るまで 引く
  wrapFn(Game, "camGoal", function (f, [t, a]) { const v = f(), o = Oki.on; if (!o || !Oki.sh || !Place.on || this.eye) return v; const H = o.herd, z = H ? (this.vw < this.vh ? 2.05 : 2.2) : o.big ? 1.45 : o.tug || o.net ? 1.05 : 1.3; Oki.zm = lerp(Oki.zm || 1.3, z, 1 - Math.exp(-(this.sdt || 0.016) * 2.5)); let mx = 0, mz = 0; const s = H ? H.s : o.big ? o.big.s : null; if (s) { mx = clamp((s.x - Oki.sh.x) * 0.5, -5, 5); mz = clamp((s.z - Oki.sh.z) * 0.5, -5, 5); } if (H) { const m = Oki.mate(), q = m ? [m.x, m.z] : [Oki.sh.x, Oki.sh.z], cl = (v, l) => clamp(v, -l, l); mx = cl((s.x + (q[0] + Oki.sh.x) / 2) / 2 - Oki.sh.x, 7); mz = cl((s.z + (q[1] + Oki.sh.z) / 2) / 2 - Oki.sh.z - (this.vw > this.vh ? 1.6 : 0), 7); } Oki.mx = lerp(Oki.mx || 0, mx, 0.06); Oki.mz = lerp(Oki.mz || 0, mz, 0.06); const dx = t.x - a.x, dy = t.y - a.y, dz = t.z - a.z; a.x += Oki.mx; a.z += Oki.mz; t.set(a.x + dx * Oki.zm, a.y + dy * Oki.zm * (H ? 1.25 : 1.08), a.z + dz * Oki.zm); return v; });
  wrapFn(Game, "tickPlayer", function (f, [dt]) { if (!Oki.on || !Oki.sh || !this.ride) return f(); Oki.move(dt); });
  wrapFn(Game, "tickFx", function (f, [dt]) { f(); if (this.mode === "title" || !this.S) return; if (Oki.on && Oki.sh && this.ride && Place.on) { UI.panelOpen && Oki.move(dt); Oki.tick(dt); const s = Oki.on && this.mode === "oki" && !Oki.on.herd && Oki.near(); if (s) { const q = this.toScreen(s.x, s.big ? 1.6 : 0.7, s.z); UI.setTag(Oki.nameOf(s), q[0], q[1]); Oki.tg = 1; } } if ((Oki.mt = (Oki.mt || 0) - dt) < 0) { Oki.mt = 0.4; Oki.on || Oki.moor(); } });
  wrapFn(UI, "setTag", function (f, a) { if (Oki.tg && !a[0]) { Oki.tg = 0; return; } return f(); });
  wrapFn(Game, "save", function (f) { const r = this.ride; if (Oki.on) this.ride = null; try { f(); } finally { if (Oki.on) this.ride = r; } });
  wrapFn(Game, "moreTargets", function (f, [t]) { f(); if (this.ride || Room.on || !this.S.proj.boat || !Oki.bp || !this.isle || !this.isle.home) return; t(Oki.bp[0], Oki.bp[1], 1.7, -0.25, () => ({ type: "oki", k: "b", label: "沖の漁", tag: "したくじょ", x: Oki.bp[0], y: 1.8, z: Oki.bp[1] })); });
  wrapFn(Game, "actMore", function (f, [t]) { if (t.type === "oki") { Sound.ui(); return Oki.panel(); } return f(); });
  wrapFn(Net, "tick", function (f) { for (const o of this.list()) { const big = o.room >= 5 && o.ride; if (o.boat && !!o.bigB !== big) { Game.scene.remove(o.boat); o.boat = null; } if (big && !o.boat) { o.boat = Oki.shipM(1); o.bigB = 1; Game.scene.add(o.boat); } else if (!big) o.bigB = 0; } f(); });
  wrapFn(UI, "isleRows", function (f, [e]) { e.append(h("div", { class: "center", style: "margin:0 0 10px" }, h("button", { type: "button", class: "btn primary", on: { click: () => { Sound.ui(); if (!Game.isle || !Game.isle.home || Room.on || Game.ride) { UI.toast("もふひげ島の 桟橋から 出港できる"); } Oki.panel(); } } }, "沖の漁の したく"))); f(); });
  const dep = Oki.depart; Oki.depart = function (...a) { if (!a[2] && (!Game.isle || !Game.isle.home || Room.on || Game.ride || Place.on)) { UI.toast("もふひげ島に もどってから 出港しよう"); Sound.no(); return; } return dep.apply(this, a); };
  TASKS.push({ id: "oki1", name: "沖の漁に 出て もどる", honey: 1000, test: a => !!(a.oki && a.oki.trips > 0) && !Oki.on }, { id: "oki2", name: "オキアミを 100ぴき とる", honey: 5000, test: a => !!(a.oki && (a.oki.hold.o_okiami >= 100 || a.flags.okiami)) }, { id: "oki3", name: "大ものの ホンマグロを つる", honey: 6000, test: a => !!a.dex.o_honmaguro }, { id: "oki4", name: "シロナガスクジラを むかえる", honey: 15000, test: a => !!(a.keep && a.keep.g_shironaga) });
}
