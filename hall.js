"use strict";
/* コンサートホール: 改装の ききん → 中で 演奏会 (リズムあそび) */
const CON_SONGS = (() => {
  const n = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  // "E4:1" = 音・長さ(拍)。"-" は お休み。すべて 著作権の 切れた 曲・民謡
  const p = s => s.trim().split(/\s+/).map(x => { const [a, l] = x.split(":"), m = /^([A-G])([#b]?)(\d)$/.exec(a); return [m ? n[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (m[3] - 4) * 12 : null, +l || 1]; });
  const r2 = s => s + " " + s;
  return [
    { id: "ode", name: "よろこびの歌", by: "ベートーヴェン", bpm: 116, beat: 4, need: 0, ch: [0, 7, 0, 7, 0, 7, 0, 0, 7, 0, 7, 7, 0, 7, 0, 0], mel: p("E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:.5 D4:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:.5 C4:2 D4 D4 E4 C4 D4 E4:.5 F4:.5 E4 C4 D4 E4:.5 F4:.5 E4 D4 C4 D4 G3:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:.5 C4:2") },
    { id: "kira", name: "きらきら星", by: "フランス民謡", bpm: 108, beat: 4, need: 0, ch: [0, 5, 5, 7, 0, 5, 0, 5, 0, 5, 5, 0], mel: p("C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2 G4 G4 F4 F4 E4 E4 D4:2 G4 G4 F4 F4 E4 E4 D4:2 C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2") },
    { id: "sakura", name: "さくらさくら", by: "日本古謡", bpm: 84, beat: 4, need: 1, month: [3, 4], ch: [9, 9, 9, 5, 9, 5, 9, 5, 9, 9, 5, 4, 9, 4], mel: p("A4 A4 B4:2 A4 A4 B4:2 A4 B4 C5 B4 A4 B4:.5 A4:.5 F4:2 E4 C4 E4 F4 E4 E4:.5 C4:.5 B3:2 A4 B4 C5 B4 A4 B4:.5 A4:.5 F4:2 E4 C4 E4 F4 E4 E4:.5 C4:.5 B3:2 A4 A4 B4:2 A4 A4 B4:2 E4 F4 B4:.5 A4:.5 F4 E4:4") },
    { id: "jingle", name: "ジングルベル", by: "ピアポント", bpm: 138, beat: 4, need: 1, month: [12], ch: [0, 0, 0, 0, 5, 0, 7, 7, 0, 0, 0, 0, 5, 0, 7, 0], mel: p("E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:.5 E4:4 F4 F4 F4:1.5 F4:.5 F4 E4 E4 E4:.5 E4:.5 E4 D4 D4 E4 D4:2 G4:2 E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:.5 E4:4 F4 F4 F4:1.5 F4:.5 F4 E4 E4 E4:.5 E4:.5 G4 G4 F4 D4 C4:4") },
    { id: "nacht", name: "アイネ・クライネ", by: "モーツァルト", bpm: 132, beat: 4, need: 2, ch: [7, 7, 2, 7, 7, 7, 2, 7], mel: p("G4 -:.5 D4:.5 G4 -:.5 D4:.5 G4:.5 D4:.5 G4:.5 B4:.5 D5:2 C5 -:.5 A4:.5 C5 -:.5 A4:.5 C5:.5 A4:.5 F#4:.5 A4:.5 D4:2 G4 G4:1.5 B4:.5 A4:.5 G4:.5 G4 F#4 F#4:1 A4:.5 C5:.5 F#4 A4 G4 G4:1.5 B4:.5 A4:.5 G4:.5 G4 F#4 F#4:1 A4:.5 C5:.5 F#4 G4:1") },
    { id: "elise", name: "エリーゼのために", by: "ベートーヴェン", bpm: 132, beat: 3, need: 2, ch: [9, 9, 9, 4, 9, 9, 9, 4, 9], mel: p(r2("E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 A4:1.5 -:.5 C4:.5 E4:.5 A4:.5 B4:1.5 -:.5 E4:.5 G#4:.5 B4:.5 C5:1.5 -:.5 E4:.5") + " E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 A4:1.5 -:.5 C4:.5 E4:.5 A4:.5 B4:1.5 -:.5 E4:.5 C5:.5 B4:.5 A4:3") },
    { id: "canon", name: "カノン", by: "パッヘルベル", bpm: 96, beat: 4, need: 3, ch: [2, 9, 11, 6, 7, 2, 7, 9, 2, 9, 11, 6, 7, 2, 7, 9, 2], half: 1, mel: p("F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2 D5 F#5 A5 G5 F#5 D5 F#5 E5 D5 B4 D5 A4 G4 B4 A4 G4 F#4 D4 E4 C#5 D5 F#5 A5 A4 B4 G4 A4 F#4 D4 D5 D5:1.5 C#5:.5 D5:4") },
    { id: "auld", name: "ほたるの光", by: "スコットランド民謡", bpm: 100, beat: 4, need: 1, month: [12, 1, 3], ch: [0, 7, 0, 5, 0, 7, 5, 0], mel: p("G3 C4:1.5 C4:.5 C4 E4 D4:1.5 C4:.5 D4 E4 C4:1.5 C4:.5 E4 G4 A4:3 A4 G4:1.5 E4:.5 E4 C4 D4:1.5 C4:.5 D4 E4 C4:1.5 A3:.5 A3 G3 C4:3") },
    { id: "mary", name: "メリーさんの ひつじ", by: "アメリカの 童謡", bpm: 120, beat: 4, need: 0, ch: [0, 0, 7, 0, 0, 0, 7, 0, 0, 0, 7, 0, 0, 0, 7, 0], mel: p(r2("E4:1.5 D4:.5 C4 D4 E4 E4 E4:2 D4 D4 D4:2 E4 G4 G4:2 E4:1.5 D4:.5 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4:4")) },
    { id: "chocho", name: "ちょうちょう", by: "ドイツの 童謡", bpm: 116, beat: 4, need: 0, month: [4, 5], ch: [0, 7, 0, 0, 0, 7, 0, 0, 7, 7, 0, 0, 0, 7, 0, 0], mel: p("G4 E4 E4:2 F4 D4 D4:2 C4 D4 E4 F4 G4 G4 G4:2 G4 E4 E4 E4 F4 D4 D4 D4 C4 E4 G4 G4 E4 E4 E4:2 D4 D4 D4 D4 D4 E4 F4:2 E4 E4 E4 E4 E4 F4 G4:2 G4 E4 E4:2 F4 D4 D4:2 C4 E4 G4 G4 C4:4") },
    { id: "kaeru", name: "かえるの 合唱", by: "ドイツ民謡", bpm: 112, beat: 4, need: 0, month: [6], ch: Array(16).fill(0), mel: p(r2("C4 D4 E4 F4 E4 D4 C4:2 E4 F4 G4 A4 G4 F4 E4:2 C4:2 C4:2 C4:2 C4:2 C4:.5 C4:.5 D4:.5 D4:.5 E4:.5 E4:.5 F4:.5 F4:.5 E4 D4 C4:2")) },
    { id: "london", name: "ロンドン橋", by: "イギリスの 童謡", bpm: 120, beat: 4, need: 1, ch: [0, 0, 7, 0, 0, 0, 7, 0, 0, 0, 7, 0, 0, 0, 7, 0], mel: p(r2("G4:1.5 A4:.5 G4 F4 E4 F4 G4:2 D4 E4 F4:2 E4 F4 G4:2 G4:1.5 A4:.5 G4 F4 E4 F4 G4:2 D4:2 G4:2 E4 C4:3")) },
    { id: "susanna", name: "おお スザンナ", by: "フォスター", bpm: 126, beat: 4, need: 2, ch: [0, 0, 0, 0, 7, 0, 0, 7, 0, 5, 5, 0, 7, 0, 0, 7, 0], mel: p("-:3 C4:.5 D4:.5 E4 G4 G4:1.5 A4:.5 G4 E4 C4:1.5 D4:.5 E4 E4 D4 C4 D4:3 C4:.5 D4:.5 E4 G4 G4:1.5 A4:.5 G4 E4 C4:1.5 D4:.5 E4 E4 D4 D4 C4:4 F4:2 F4:2 A4 A4:2 A4 G4 G4 E4 C4 D4:3 C4:.5 D4:.5 E4 G4 G4:1.5 A4:.5 G4 E4 C4:1.5 D4:.5 E4 E4 D4 D4 C4:4") },
    { id: "amazing", name: "アメイジング・グレイス", by: "賛美歌", bpm: 88, beat: 3, need: 3, ch: [0, 0, 0, 5, 0, 0, 0, 7, 7, 0, 0, 5, 0, 0, 7, 0], mel: p("-:2 G3 C4:2 E4:.5 C4:.5 E4:2 D4 C4:2 A3 G3:2 G3 C4:2 E4:.5 C4:.5 E4:2 D4 G4:3 G4:2 E4 G4:2 E4:.5 C4:.5 E4:2 D4 C4:2 A3 G3:2 G3 C4:2 E4:.5 C4:.5 E4:2 D4 C4:3") },
    { id: "silent", name: "きよし この夜", by: "グルーバー", bpm: 96, beat: 3, need: 2, month: [12], ch: [0, 0, 0, 0, 7, 7, 0, 0, 5, 5, 0, 0, 5, 5, 0, 0, 7, 7, 0, 0, 0, 7, 0], mel: p("G4:1.5 A4:.5 G4 E4:3 G4:1.5 A4:.5 G4 E4:3 D5:2 D5 B4:3 C5:2 C5 G4:3 A4:2 A4 C5:1.5 B4:.5 A4 G4:1.5 A4:.5 G4 E4:3 A4:2 A4 C5:1.5 B4:.5 A4 G4:1.5 A4:.5 G4 E4:3 D5:2 D5 F5:1.5 D5:.5 B4 C5:3 E5:3 C5 G4 E4 G4:1.5 F4:.5 D4 C4:3") },
  ];
})();
const Hall = {
  V: [["hogeki", "australia", "白い帆の オペラハウス", 120000, 0x7a3a4a, "支配人の ジョーン"], ["gekijo", "tokyo", "東京の 大劇場", 100000, 0x8a2a2a, "座長の カブ"], ["coloseo", "italy", "円形闘技場の 野外音楽堂", 100000, 0x6a5a3a, "指揮者の ヴェルド"]],
  run: null,
  init() {
    this.V.forEach(([m, isle, name, goal, col, who], i) => {
      const I = ISLE[isle], e = LAND[isle].b.find(b => b[0] === m); if (!e) return; const me = this;
      const d = { hall: 1, i, id: "hall_" + isle, isle, name, goal, who, col, X: I.x + e[1], Z: I.z + e[2], w: e[5], d: e[6], ht: e[7], title: `${name} 改装ききん`, gift: "grandpiano", doneT: "コンサートホールが かんせい! 演奏会を ひらこう",
        steps: ["ぶたいを 作りなおす", "いすを 200こ なおす", "照明と 音の ひびきを ととのえる", "コンサートホール かんせい!"],
        ask: [`${name}を、すてきな コンサートホールに したいんです!`, `でも 改装には ハチミツが ${nf(goal)} ひつよう…。お金を あつめて もらえませんか?`, "かんせいしたら、あなたが さいしょの 演奏会を ひらいてください!"], thanks: "かんせいです! ピアノも、ぴかぴかに しておきました。さあ、演奏会を!" };
      d.open = () => { Game.mode = "play"; return Place.go(d.P, 0, 4.7, `${name}へ ようこそ!`); };
      d.P = { d, x: 420, z: -120 + i * 60, y: 0.5, r: 8.4, space: 4, body: null,
        blocked(x, z, q) { return Math.abs(x) > 7.2 || z > 6.6 || z < -5.6 || (z < -1.7 - 0 && z > -2.2 && Math.abs(x) > 1.2) || (Math.abs(x) > 1.05 && Math.abs(x) < 6.6 && z > -0.2 && z < 4.4 && Math.abs((z + 0.2) % 1.5 - 0.6) < 0.42) || (Math.hypot(x + 2.6, z + 4) < 1.1 + q * 0.5); },
        target(p) { const x = p.x - d.P.x, z = p.z - d.P.z; if (z > 5.6) return { type: "hall", k: "exit", label: "外に 出る", tag: "出口", x: d.P.x, y: 2, z: d.P.z + 6.6 }; if (z < -1.5) return { type: "hall", k: "play", label: "演奏会", tag: "ぶたい", x: d.P.x, y: 2.6, z: d.P.z - 3.2 }; return null; },
        show() { this.g || (this.g = me.build(d)); this.g.visible = !0; me.crowd(d, !1); }, hide() { this.g.visible = !1; me.stop(); me.clear(); } };
      this.byI[i] = d; Land.D.push(d);
    });
  },
  byI: [], aud: [], band: [],
  build(d) {
    const q = [], c = d.col, W = 0xf2e3c4, g = new T.Group();
    q.push(box(0x7a5238, 0, -0.15, 0.4, 17, 0.3, 15, 0), box(c, 0, 0.012, 2.2, 1.9, 0.03, 9.4, 0));
    q.push(box(0xc79a5e, 0, 0.14, -4.1, 14, 0.28, 4, 0.05), box(0xa87a44, 0, 0.13, -2.06, 14, 0.27, 0.1, 0)); for (let i = 0; i < 14; i++) q.push(box(0xb5884e, i - 6.5, 0.285, -4.1, 0.03, 0.01, 3.9, 0));
    q.push(box(0xb08a5a, 0, 0.08, -1.75, 2.2, 0.16, 0.5, 0));
    for (let s = -1; s <= 1; s += 2) { q.push(box(W, s * 7.9, 2.2, -0.6, 0.5, 4.6, 13, 0)); for (let i = 0; i < 4; i++) q.push(box(0xd9b25a, s * 7.6, 2.1, i * 2.6 - 2, 0.12, 3.4, 0.35), P("sphere", 0xfff0b8, { p: [s * 7.45, 2.9, i * 2.6 - 0.7], s: 0.16, ao: 0 })); }
    q.push(box(W, 0, 2.6, -6.4, 16, 5.6, 0.4, 0));
    for (let i = 0; i < 22; i++) q.push(P("cyl", i % 2 ? c : mulHex(c, 1.25), { p: [(i - 10.5) * 0.66, 2.3, -6 + (i % 2) * 0.1], s: [0.36, 4.4, 0.2], ao: 0.1 })); for (let i = 0; i < 11; i++) q.push(P("sphere", c, { p: [(i - 5) * 1.35, 4.5, -5.7], s: [0.75, 0.42, 0.24], ao: 0.1 }));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) q.push(P("cyl", mulHex(c, 1.1), { p: [s * (6.4 + i * 0.28), 2.2, -2.7 - i * 0.2], s: [0.22, 4.2, 0.22], ao: 0.1 }));
    for (let r = 0; r < 3; r++) for (let i = 0; i < 10; i++) { const x = (i < 5 ? -1.6 - (4 - i) * 1.1 : 1.6 + (i - 5) * 1.1), z = 0.4 + r * 1.5; q.push(box(c, x, 0.26, z, 0.8, 0.2, 0.6), box(c, x, 0.62, z + 0.3, 0.8, 0.72, 0.16), box(0x5a3a28, x, 0.1, z, 0.7, 0.2, 0.5)); }
    for (let i = 0; i < 9; i++) q.push(P("sphere", 0xfff0b8, { p: [(i - 4) * 1.5, 0.34, -2.25], s: [0.14, 0.09, 0.1], ao: 0 }));
    q.push(box(0x5a3a28, 0, 0.35, 7.1, 2.2, 0.7, 0.15), box(W, -4.8, 0.55, 7.2, 6.6, 1.1, 0.25, 0), box(W, 4.8, 0.55, 7.2, 6.6, 1.1, 0.25, 0));
    g.add(bake(G(q), MAT.flat, { receive: !0 }), label(d.name, 5, 0.6, "#fff6e2", "#6a3a2a", { p: [0, 4.95, -5.4], line: "#d9b25a" }));
    const dark = new T.Mesh(new T.PlaneGeometry(160, 160), new T.MeshBasicMaterial({ color: 0x2a1c1a })); dark.rotation.x = -Math.PI / 2; dark.position.y = -0.31; g.add(dark);
    const put = (id, x, z, r, s = 1) => { if (!FURN[id]) return null; const o = buildFurniture(id).obj; o.position.set(x, 0.28, z); o.rotation.y = r; o.scale.multiplyScalar(s); g.add(o); return o; };
    put("grandpiano", -2.6, -4, 0.35); put("harp", 4.9, -4.9, -0.3); put("cello", 2.2, -5, 0); put("drums", 3.4, -4.6, 0);
    const sp = new T.Mesh(new T.CylinderGeometry(0.4, 2.6, 6, 24, 1, !0), new T.MeshBasicMaterial({ color: 0xfff2c0, transparent: !0, opacity: 0.1, side: T.DoubleSide, depthWrite: !1, blending: T.AdditiveBlending })); sp.position.set(-1.4, 3.2, -3.6); g.add(sp); d.spot = sp;
    g.position.set(d.P.x, d.P.y, d.P.z); Game.scene.add(g); return g;
  },
  clear() { for (const a of [...this.aud, ...this.band]) disposeRig(a.rig); this.aud = []; this.band = []; },
  crowd(d, on) {
    this.clear(); const S = Game.S, KD = ["fox", "rabbit", "cat", "duck", "frog", "sheep", "penguin", "squirrel"], P0 = d.P, R = seeded(Date.now() % 9999);
    const n = on ? Math.min(12, 5 + Math.floor((S.cnt.con || 0) / 2) + residentsIn(S)) : 2;
    const seats = []; for (let r = 0; r < 3; r++) for (let i = 0; i < 10; i++) seats.push([(i < 5 ? -1.6 - (4 - i) * 1.1 : 1.6 + (i - 5) * 1.1), 0.4 + r * 1.5]);
    for (let i = 0; i < n; i++) { const s = seats.splice(Math.floor(R() * Math.min(seats.length, on ? 16 : 30)), 1)[0]; let rig; try { { const q = JD.GUEST[(Math.floor(R() * 18) + i * 5) % 18]; rig = makeAnimal(q[0], q[1]); } } catch (e) { continue; } rig.root.scale.multiplyScalar(0.8); Game.scene.add(rig.root); this.aud.push({ rig, st: { t: R() * 9, speed: 0, pose: "sit" }, x: P0.x + s[0], y: P0.y + 0.36, z: P0.z + s[1] - 0.05, d: Math.PI }); }
    if (!on) return;
    const pl = [["chibi", -0.4, -3.3, "sing"], ...RES_ORDER.filter(k => k !== "chibi" && S.res[k] && S.res[k].in).slice(0, 4).map((k, i) => [k, [2.2, 3.4, 4.7, 1][i], [-4.3, -3.9, -4.2, -4.7][i], ["strum", "cook", "strum", "sing"][i]])];
    for (const [k, x, z, pose] of pl) { const rig = Game.makeNpcRig(k); Game.scene.add(rig.root); this.band.push({ rig, st: { t: Math.random() * 5, speed: 0, pose: "stand" }, x: P0.x + x, y: P0.y + 0.28, z: P0.z + z, d: 0, pose }); }
  },
  async act(t) {
    if (t.k === "exit") return Place.leave();
    UI.openPanel("演奏会の プログラム", null, (k, b) => {
      const S = Game.S, st = this.st(), rows = h("div", { class: "rows" }), m = Shun.month();
      b.append(h("p", { class: "note" }, "リズムに あわせて ボタンを タップ! じょうずに ひくほど、おきゃくさんと 入場料が ふえます。" + (Net.count ? " おなじ ホールに いる ともだちと 合奏できます。" : "")));
      CON_SONGS.forEach((s, i) => { const best = st.b[s.id] || 0, lock = s.need > Math.floor((S.cnt.con || 0) / 2) && !(s.month && s.month.includes(m)), sea = s.month && s.month.includes(m);
        rows.append(h("div", { class: "row" }, h("div", { class: "r-main" }, h("h3", null, s.name, sea ? h("span", { class: "tagc" }, "いまの 季節・入場料 2ばい") : null), h("p", null, lock ? `演奏会を あと ${s.need * 2 - (S.cnt.con || 0)}回で ひけるように なる` : `${s.by}・さいこう ${best}点${st.d === Game.day && st.n[s.id] ? "・きょうは もう 入場料を もらった" : ""}`)), h("button", { type: "button", class: "btn primary", disabled: lock, on: { click: () => { UI.closePanel(); const f = this.mates(); if (f.length) Net.emit("con", null, i, Place.on.d.i); this.begin(i, f.length > 0); } } }, Net.count && this.mates().length ? "合奏する" : "ひく"))); });
      b.append(rows);
    });
  },
  st() { const S = Game.S; if (!S.con || typeof S.con !== "object") S.con = { b: {}, d: 0, n: {} }; if (S.con.d !== Game.day) { S.con.d = Game.day; S.con.n = {}; } return S.con; },
  mates() { return Net.list().filter(f => f.room === 4 && Place.on && Math.abs(f.tz - Place.on.z) < 15); },
  async begin(i, duo) {
    const s = CON_SONGS[i], g = Game, p = g.player, d = Place.on && Place.on.d; if (!d || !d.hall || this.run) return;
    g.busy = !0; g.mode = "cut"; Sound.init(); await UI.fade(!0); this.crowd(d, !0); const side = duo && (Net.me() || "") > (this.mates()[0] || { id: "" }).id;
    p.x = d.P.x + (side ? 1.2 : -1.5); p.z = d.P.z - 3.55; p.dir = side ? 0 : -0.75; stopAct(p.st); this.dip = d.P.y; await wait(200); g.snapCamera(); g.busy = !1; g.mode = "concert"; await UI.fade(!1); if (Place.on !== d.P) { g.mode = "play"; return; }
    const c = Sound.ctx, sec = 60 / s.bpm, t0 = (c ? c.currentTime : performance.now() / 1000) + 2.2, notes = []; let b = 0;
    for (const [n, l] of s.mel) { if (n !== null) notes.push({ n, at: t0 + b * sec, l: l * sec, b, tap: 0, d: 0 }); b += l; }
    let last = -9; for (const n of notes) { if (n.b - last >= (s.bpm > 125 ? 0.99 : 0.95) && (n.b % 1 === 0 || n.l > sec)) { n.tap = 1; last = n.b; } }
    this.run = { s, i, notes, t0, sec, end: t0 + b * sec, len: b, ptr: 0, bp: 0, sc: 0, max: notes.filter(n => n.tap).length, combo: 0, best: 0, duo, d, fr: 0, perf: 0, miss: 0 };
    Sound.setBgm(!1); this.ui(!0); this.band.forEach(x => doAct(x.st, x.pose, 0)); doAct(p.st, side ? "sing" : "strum", 0);
    this.aud.forEach(a => doAct(a.st, "clap", 1.6)); UI.toast(`♪ ${s.name} (${s.by})`, null, "goal");
  },
  now() { return Sound.ctx && Sound.ctx.state === "running" ? Sound.ctx.currentTime : (this.clk = (this.clk || 0)); },
  ui(on) { if (!this.cv) { this.cv = h("canvas", { id: "lane", width: 640, height: 150, hidden: !0 }); $("hud").append(this.cv); this.cv.addEventListener("pointerdown", e => { e.preventDefault(); Input.q.push({ a: "act", src: "touch" }); }); } this.cv.hidden = !on; $("app").classList.toggle("concert", on); },
  piano(n, at, l, v) { const f = 261.63 * Math.pow(2, n / 12); Sound.tone(f, at, Math.min(2.2, l * 1.5 + 0.35), "triangle", v, Sound.sfxGain, { attack: 0.006 }); Sound.tone(f * 2, at, Math.min(1.1, l + 0.2), "sine", v * 0.3, Sound.sfxGain, { attack: 0.004 }); Sound.tone(f * 3, at, 0.25, "sine", v * 0.1, Sound.sfxGain, { attack: 0.003 }); },
  tick(hit, back, dt) {
    const r = this.run; if (!r) return;
    if (!(Sound.ctx && Sound.ctx.state === "running")) { this.clk = (this.clk || r.t0 - 2.2) + dt; }
    const t = this.now(), s = r.s;
    while (r.ptr < r.notes.length && r.notes[r.ptr].at < t + 0.14) { const n = r.notes[r.ptr++]; this.piano(n.n, Math.max(t, n.at), n.l, n.tap ? 0.13 : 0.15); }
    const st = s.half ? 2 : s.beat; // 伴奏
    while (r.bp < r.len && r.t0 + r.bp * r.sec < t + 0.14) { const bar = Math.floor(r.bp / st), root = s.ch[bar % s.ch.length], k = r.bp % st, at = Math.max(t, r.t0 + r.bp * r.sec), mi = [9, 11, 6, 4].includes(root) && s.id !== "nacht"; if (k === 0) this.piano(root - 24 + (root > 7 ? -12 : 0) + 12, at, r.sec * 1.6, 0.12); else for (const u of [mi ? 3 : 4, 7]) this.piano(root - 12 + u, at, r.sec * 0.5, 0.045); r.bp++; }
    const say = (x, c) => { r.txt = x; r.tc = c; r.tt = 0.5; };
    if (hit) { let b = null, bd = 0.26; for (const n of r.notes) if (n.tap && !n.d) { const q = Math.abs(n.at - t); if (q < bd) { bd = q; b = n; } if (n.at > t + 0.3) break; } if (b) { b.d = 1; const pf = bd < 0.085, gd = bd < 0.17; r.sc += pf ? 1 : gd ? 0.75 : 0.4; pf && r.perf++; r.combo++; r.best = Math.max(r.best, r.combo); say(pf ? "かんぺき!" : gd ? "いいね" : "おしい", pf ? "#ffd24a" : gd ? "#9ae07a" : "#f0b090"); this.piano(b.n + 12, t, 0.2, 0.1); r.fl = 0.25; Input.buzz(8); if (pf && r.combo % 8 === 0) this.aud.forEach(a => doAct(a.st, "clap", 1.2)); } else r.combo = 0; }
    for (const n of r.notes) { if (n.at > t) break; if (n.tap && !n.d && n.at < t - 0.27) { n.d = 2; r.combo = 0; r.miss++; } }
    this.draw(r, t, dt); if (back && !r.duo) { this.stop(); Game.mode = "play"; UI.toast("演奏を とめた"); return; }
    if (t > r.end + 1.2) this.finish(r);
  },
  draw(r, t, dt) {
    const c = this.cv.getContext("2d"), W = 640, H = 150, X = 110, sp = 210; c.clearRect(0, 0, W, H); c.fillStyle = "rgba(48,26,22,.78)"; c.beginPath(); c.roundRect ? c.roundRect(0, 18, W, 114, 40) : c.rect(0, 18, W, 114); c.fill();
    c.strokeStyle = "rgba(255,246,226,.25)"; c.lineWidth = 2; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(20, 43 + i * 16); c.lineTo(W - 20, 43 + i * 16); c.stroke(); }
    r.fl = Math.max(0, (r.fl || 0) - dt); c.lineWidth = 6; c.strokeStyle = r.fl ? "#ffd24a" : "#fff6e2"; c.beginPath(); c.arc(X, 75, 34 + r.fl * 30, 0, TAU); c.stroke();
    for (const n of r.notes) { if (!n.tap || n.d === 1) continue; const x = X + (n.at - t) * sp; if (x < -30) continue; if (x > W + 30) break; c.globalAlpha = n.d === 2 ? 0.3 : 1; c.fillStyle = "#ee7a3f"; c.beginPath(); c.arc(x, 75, 24, 0, TAU); c.fill(); c.fillStyle = "#fff6e2"; c.font = "900 28px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("♪", x, 77); } c.globalAlpha = 1;
    if ((r.tt = Math.max(0, (r.tt || 0) - dt)) > 0) { c.fillStyle = r.tc; c.font = "900 30px 'Mochiy Pop One',sans-serif"; c.textAlign = "center"; c.fillText(r.txt, X + 10, 14); }
    c.fillStyle = "#fff6e2"; c.font = "900 24px 'Zen Maru Gothic',sans-serif"; c.textAlign = "right"; c.fillText(`${Math.round(r.sc / r.max * 100)}点  ${r.combo > 2 ? r.combo + " れんぞく" : ""}`, W - 20, 142); if (t < r.t0) { c.textAlign = "center"; c.fillText(String(Math.ceil((r.t0 - t) / r.sec)), W / 2, 77); }
  },
  stop() { if (!this.run) return; this.run = null; this.ui(!1); this.clk = 0; const S = Game.S; S && Sound.setBgm(S.set.bgm); this.band.forEach(b => stopAct(b.st)); stopAct(Game.player.st); },
  async finish(r) {
    const g = Game, S = g.S, p = g.player, sc = Math.round(r.sc / r.max * 100), st = this.st(), d = r.d; this.last = { i: r.i, sc }; r.duo && Net.emit("conr", null, r.i, sc);
    this.stop(); g.mode = "cut"; g.busy = !0; const good = sc >= 60; Sound.fanfare(); doAct(p.st, good ? "jaan" : "think", 3); this.band.forEach(b => doAct(b.st, "cheer", 3)); this.aud.forEach(a => doAct(a.st, "clap", 5));
    for (let i = 0; i < (good ? 6 : 2); i++) { FX.burst(d.P.x + rand(-5, 5), 5, d.P.z - 2 + rand(0, 4), pick([0xff9ab0, 0xffd24a, 0x9ad0f2, 0xffffff]), 26, 2.2, 1.6, 2.6); Sound.pat && Sound.pat(Sound.now(), 500 + Math.random() * 300, 0.2, 0.06); await wait(240); }
    await wait(r.duo ? 1100 : 300); let mul = 1, mate = null; if (r.duo && this.mate && this.mate.i === r.i) { mate = this.mate; if (mate.sc >= 60 && good) mul = 1.5; } this.mate = null;
    const sea = r.s.month && r.s.month.includes(Shun.month()) ? 2 : 1, first = !st.n[r.s.id], pay = first ? Math.round(this.aud.length * 90 * Math.pow(sc / 100, 1.3) * sea * mul / 10) * 10 : 0;
    st.b[r.s.id] = Math.max(st.b[r.s.id] || 0, sc); if (sc >= 40) { st.n[r.s.id] = 1; S.cnt.con = (S.cnt.con || 0) + 1; g.bump("con"); Wish.ev("con", CON_SONGS[r.i].id); }
    g.busy = !1; g.mode = "dialog"; await UI.say(null, `「${r.s.name}」 ${sc}点! ${sc >= 95 ? "ブラボー! 会場 そう立ち!" : sc >= 80 ? "すばらしい 演奏! 大きな はくしゅ!" : sc >= 60 ? "あたたかい はくしゅが おくられた。" : "つぎは もっと うまく いきそう!"}${mate ? ` ${mate.name}は ${mate.sc}点。${mul > 1 ? "ふたりの 合奏 大成功!" : ""}` : ""}`);
    if (pay && sc >= 40) { g.addHoney(pay); Sound.coin(); UI.toast(`入場料 ハチミツ +${nf(pay)}`, null, "goal"); } else if (!first) UI.toast("おなじ曲の 入場料は 1日 1回"); g.mode = "play"; p.z = d.P.z - 2.9; g.checkTasks(); g.save();
  },
};
Hall.init();
Net.on.con = (f, [i, v]) => { const d = Place.on && Place.on.d; if (!d || !d.hall || d.i !== v || !CON_SONGS[i] || Hall.run || Game.mode !== "play") return; UI.closePanel && UI.panelOpen && UI.closePanel(); UI.toast(`${f.name}と 合奏!`, null, "goal"); Hall.begin(i, !0); };
Net.on.conr = (f, [i, sc]) => { Hall.mate = { i, sc: Net.num(sc, 0, 100), name: f.name }; };
{
  Game.modes.concert = function (n, r, dt) { Hall.tick(n, r, dt); };
  Game.modeName.concert = () => "♪ いま!";
  // 広い 部屋なので、ぶたいと 客席が 見える カメラに する
  wrapFn(Game, "camGoal", function (f, [t, a]) { const o = Place.on; if (!o || !o.d.hall || this.eye) return f(); const w = this.vw / this.vh, c = w < 1 ? 46 : 32, run = !!Hall.run || this.mode === "cut" || this.mode === "dialog", dst = run ? (w < 1 ? 19 : 17) : (w < 1 ? 17 : 15), cx = clamp(this.player.x - o.x, -3, 3) * (w < 1 ? 1 : 0.3), cz = run ? -2.2 : clamp(this.player.z - o.z, -3, 5); a.set(o.x + (run ? 0 : cx), 1.3, o.z + cz); t.set(a.x, 1.3 + dst * 0.62, a.z + dst * 0.8); return c; });
  wrapFn(Game, "tickFx", function (f, [dt]) { f(); if (!Place.on || !Place.on.d.hall) return; for (const a of [...Hall.aud, ...Hall.band]) { a.st.t += dt; a.rig.root.position.set(a.x, a.y, a.z); a.rig.root.rotation.y = a.d; animateRig(a.rig, a.st, dt); } const p = this.player; if (p.z - Place.on.z < -2 && this.mode !== "title") { /* ぶたいの 段 */ } if (Place.on.d.spot) Place.on.d.spot.visible = !!Hall.run; });
  wrapFn(World, "heightAt", (f, [x, z]) => { const y = f(); return Place.in(x, z) && Place.on.d.hall ? y + (z - Place.on.z < -2.05 ? 0.28 : z - Place.on.z < -1.5 && Math.abs(x - Place.on.x) < 1.1 ? 0.16 : 0) : y; });
  TASKS.push({ id: "concert", name: "コンサートホールで 演奏会を ひらく", honey: 5000, test: a => !!(a.cnt && a.cnt.con) }, { id: "concert9", name: "演奏会で 90点いじょう とる", honey: 4000, test: a => !!(a.con && Object.values(a.con.b || {}).some(x => x >= 90)) });
}
