"use strict";
/* ともだちの おうちに おじゃま: 家具や かべがみを、見ている あいだだけ じぶんの 画面に ならべる (じぶんの セーブは そのまま) */
const House = {
  guest: null, L: [], wait: null, id() { return this.guest ? this.guest.id : Net.me(); },
  snap() { const r = Game.S.room; return JSON.stringify([r.wall, r.floor, r.size || 0, r.placed.slice(0, 70).map(t => [t.id, t.i - ROOM.x0, t.j - ROOM.z0, t.rot | 0])]); },
  read(s) { if (typeof s !== "string" || s.length > 6000) return null; try { const a = JSON.parse(s); if (!Array.isArray(a) || !Array.isArray(a[3])) return null; return { wall: Object.hasOwn(WALLS, a[0]) ? a[0] : "cream", floor: Object.hasOwn(FLOORS, a[1]) ? a[1] : "wood", size: clamp(Net.num(a[2], 0, 2) | 0, 0, 2), placed: a[3].slice(0, 70).filter(q => Array.isArray(q) && typeof q[0] === "string" && Object.hasOwn(FURN, q[0])).map(q => ({ id: q[0], i: ROOM.x0 + (Net.num(q[1], -1, 24) | 0), j: ROOM.z0 + (Net.num(q[2], -1, 12) | 0), rot: Net.num(q[3], 0, 3) | 0 })) }; } catch (e) { return null; } },
  clear() { for (const t of this.L) World.removeFurniture(furnKey(t)); this.L = []; },
  show(d) { Room.resize(d.size); for (const t of d.placed) { try { if (Room.fits(t)) { World.addFurniture(t); this.L.push(t); } } catch (e) { console.warn("house", t.id); } } Room.style({ room: d }); World.dirtyShadow(!0); },
  open(g) { for (const t of Game.S.room.placed) World.removeFurniture(furnKey(t)); this.guest = g; this.show(g.d); },
  back() { if (!this.guest) return; this.clear(); this.guest = null; const r = Game.S.room; Room.resize(r.size || 0); for (const t of r.placed) if (!World.furn.has(furnKey(t))) World.addFurniture(t); Room.style(Game.S); World.dirtyShadow(!0); },
  ask(f) { return new Promise(res => { const tm = setTimeout(() => { this.wait = null; res(null); }, 5000); this.wait = { id: f.id, res: s => { clearTimeout(tm); this.wait = null; res(this.read(s)); } }; Net.emit("house", f, ["req"]); }); },
};
{
  wrapFn(Game, "enterRoom", async function (f) {
    if (this.busy || this.mode !== "play" || !Net.count || House.guest) return f(); const L = Net.list().filter(o => !o.bot).slice(0, 3); if (!L.length) return f(); this.mode = "dialog"; Sound.ui(); const n = await UI.ask(null, "だれの おうちに 入る?", ["じぶんの おうち", ...L.map(o => `${o.name}の おうち${o.room === 1 && (Tg.w0(o) || {}).ho === o.id ? " (いま いるよ)" : ""}`), "やめる"]); this.mode = "play"; if (n === 0) return f(); const o = L[n - 1]; if (!o || !Net.friends.has(o.id)) return; UI.toast(`${o.name}の おうちを ノック… トントン`); const d = await House.ask(o); if (!d) { UI.toast("いまは 入れないみたい。もういちど ためしてね"); return; } if (this.busy || this.mode !== "play" || Room.on || Place.on) return;
    House.pend = { id: o.id, name: o.name, d }; try { const r = await f(); UI.toast(`${o.name}の おうちに おじゃまします!`, null, "goal"); this.S.cnt.houseduo = (this.S.cnt.houseduo || 0) + 1; this.checkTasks(); Net.emit("house", o, ["hi"]); return r; } finally { House.pend = null; }
  });
  /* 暗転の あいだに いれかえる */
  wrapFn(Game, "setRoom", function (f, [t]) { if (t && House.pend && !Room.tun) { House.open(House.pend); House.pend = null; } const r = f(); if (!t && House.guest) House.back(); return r; });
  const no = function (f) { if (House.guest) { UI.toast(`ここは ${House.guest.name}の おうち。もようがえは じぶんの おうちで しよう`); Sound.no(); return; } return f(); }; wrapFn(Game, "startDeco", no); wrapFn(Game, "putRoom", no);
  wrapFn(Game, "endDeco", function (f) { const on = !!this.deco, r = f(); if (on && Net.count && !House.guest && Net.list().some(o => (Tg.w0(o) || {}).ho === Net.me())) Net.emit("house", null, ["upd", House.snap()]); return r; });
  wrapFn(Tg, "pack", function (f) { const o = f(); if (Room.on && !Room.tun && Net.count) o.ho = House.id(); return o; });
  /* ちがう おうちに いる ともだちは 見えない */
  wrapFn(Tg, "fix", function (f, [o]) { f(); if (!Room.on || Room.tun || Place.on) { if (o.hx) { o.hx = 0; const m = o.pr && o.pr.m; o.out || (o.room = Array.isArray(m) ? Net.num(m[5], 0, 9) | 0 : 0); } return; } const w = Tg.w0(o), m = o.pr && o.pr.m, q = Array.isArray(m) ? Net.num(m[5], 0, 9) | 0 : 0; if (o.out) return; if (q === 1 && w && w.ho && w.ho !== House.id()) { o.room = 91; o.hx = 1; } else if (o.hx) { o.hx = 0; o.room = q; } });
  Net.on.house = (f, [a]) => { if (!Array.isArray(a)) return; if (a[0] === "req") { if (Game.S && Game.S.room) Net.emit("house", f, ["res", House.snap()]); } else if (a[0] === "res") { if (House.wait && House.wait.id === f.id) House.wait.res(a[1]); } else if (a[0] === "upd") { const g = House.guest; if (g && g.id === f.id && Room.on) { const d = House.read(a[1]); if (d) { g.d = d; House.clear(); House.show(d); UI.toast(`${f.name}が もようがえ したよ`); } } } else if (a[0] === "hi") { UI.toast(`${f.name}が おうちに あそびに きた!`, null, "goal"); Sound.door(); } };
  TASKS.push({ id: "houseduo", name: "ともだちの おうちに おじゃまする", honey: 1200, test: a => !!(a.cnt || {}).houseduo });
}
