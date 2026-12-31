"use strict";
/* むずかしさ: ふつうは タイミングも きびしめ。設定の「ゲームの むずかしさ」ひとつで、ぜんぶ やさしくできる */
Game.soft = function () { const m = this.S && this.S.set.mini; return m === 0 || m === 2; };
const HD = (soft, hard) => Game.soft() ? soft : hard;
{
  const g0 = Game, near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  /* 虫とり: そっと ちかづく → 輪を あわせる → うごいたら じぶんで おいかける */
  wrapFn(Game, "startNet", function (f, [b]) { f(); const s = this.netg; if (!s || s.b !== b || this.soft() || s.hd) return; s.hd = 1; s.tol *= 0.64; s.per *= 0.88; s.tt = 0; s.th = Math.random() * TAU; if (!this.S.flags.netTip2) { this.S.flags.netTip2 = 1; setTimeout(() => UI.toast("虫は じっとしていないよ。スティックで じぶんで おいかけて、そばで 輪が かさなったら ボタン!"), 1400); } });
  const still = { l: 0, x: 0, z: 0 };
  Game.modes.net = function (t, a, dt) {
    const s = this.netg, p = this.player; if (this.soft() || !s || !s.hd || s.swing >= 0) return this.tickNet(t, a, dt); const n = s.b, d = near(n, p), w = n.def.w; s.tt += dt;
    if (n.kind !== "still" && this.bugs.includes(n)) { s.th += (Math.random() - 0.5) * dt * 7; const go = d < 2.4 ? 1 : 0.25, v = (n.kind === "crawl" ? 0.65 : w <= 8 ? 1.45 : w <= 16 ? 1.15 : 0.85) * go, u = Math.atan2(n.x - p.x, n.z - p.z) + Math.sin(s.th) * 1.1, x = n.x + Math.sin(u) * v * dt, z = n.z + Math.cos(u) * v * dt; if (n.kind === "crawl" ? !blockedAt(x, z, 0.2) && shoreAt(x, z) > 0.8 : n.kind !== "skate" || World.isWater(Math.floor(x), Math.floor(z))) { n.x = n.ax = n.gx = x; n.z = n.az = n.gz = z; } }
    const far = d > 1.75; if ((d > 7 || s.tt > 16) && !a) { stopAct(p.st); this.endNet(); if (this.bugs.includes(n)) this.bugFlee(n, s, !0); return; }
    if (far && !a) { s.t = 0; s.g = !1; Mini.init(); Mini.ring.hidden = !0; if (!s.fr) { s.fr = 1; this.pop("おいかけて!", n.x, n.y + 0.6, n.z); } p.st.act || doAct(p.st, "net", 0); return; } s.fr = 0;
    const ax = Input.axis; Input.axis = () => still; try { this.tickNet(t, a, dt); } finally { Input.axis = ax; }
  };
  const chasing = g => !g.soft() && (g.mode === "net" && g.netg && g.netg.hd && g.netg.swing < 0 || g.mode === "coop" && Co.s && Co.s.k === "catch" && Co.s.dash && !Co.s.over);
  wrapFn(Game, "tickPlayer", function (f, [dt]) { if (this.ride || !chasing(this)) return f(); const m = this.mode; this.mode = "play"; try { f(); } finally { if (this.mode === "play") this.mode = m; } });
  /* はしって ちかづくと、にげる ことがある */
  wrapFn(Game, "tickBugs", function (f, [dt]) { f(); const p = this.player; if (!p || this.soft() || this.mode !== "play" || (p.st.speed || 0) < 0.7) return; for (const b of this.bugs) { if (b.sc || b.away || b.kind === "still" || near(b, p) > 1.9) continue; b.sc = 1; if (Math.random() > (b.def.w <= 8 ? 0.85 : 0.5)) continue; const a = Math.atan2(b.x - p.x, b.z - p.z) + rand(-0.5, 0.5); for (const r of [3, 2.2]) { const x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r; if (b.kind === "crawl" && (blockedAt(x, z, 0.2) || shoreAt(x, z) < 0.8) || b.kind === "skate" && !World.isWater(Math.floor(x), Math.floor(z))) continue; b.ax = b.gx = x; b.az = b.gz = z; b.nt = 2; b.dash = 1; FX.burst(b.x, b.y, b.z, 0xffffff, 5, 1, 0.4, 2); if (!this.S.flags.bugTip) { this.S.flags.bugTip = 1; UI.toast("あしおとに おどろいて にげちゃった。そっと ちかづこう"); } break; } } });
  /* つり: まちぶせの あたりを 見きわめて、ひっぱりあいは スティックで いなす */
  wrapFn(Game, "startFishing", function (f) { const b = this.fish; f(); const o = this.fish; if (!o || o === b || this.soft()) return; o.win = o.def.w <= 10 ? 0.42 : 0.54; o.hd = 1; o.nib = []; for (let i = randi(1, 4); i > 0; i--) o.nib.push(rand(0.8, Math.max(1, o.wait - 0.55))); });
  wrapFn(Game, "startTug", function (f) { const o = this.fish, t0 = o.t; f(); if (!o.hd || !o.tug) return; if (t0 > 0.24) o.nice = !1; Object.assign(o.tug, { prog: o.nice ? 40 : 26, gain: o.tug.gain * (o.def.price < 600 ? 0.75 : 0.9), fall: 4.2, bad: o.tug.bad + 6, gr: 0.28 }); });
  wrapFn(Game, "tickTug", function (f, [dt]) { const o = this.fish, e = o && o.tug; if (o && o.hd && e.mad && e.t > 0.3) { const n = Input.axis(); if (!(n.l > 0.4 && n.x * -(o.dx || 1) > 0.35)) e.ten += dt * (o.def.price < 600 ? 26 : 34); } return f(); });
  /* ふたりで つかまえる: にげたら、じぶんの 足で おいかける */
  const far = s => { const p = Game.player; return Math.hypot(p.x - s.x, p.z - s.z) > 1.9 + (s.a && s.a.size > 1.7 ? 0.7 : 0); };
  wrapFn(Co, "walk", function (f, [s]) { if (!Game.soft() && s.k === "catch" && s.dash) { s.to = null; return; } return f(); });
  wrapFn(Co, "catchTick", function (f, [t]) { const s = this.s, c = !Game.soft() && s.dash && far(s); if (c) s.did = s.r = Math.floor(s.t / s.per); f(); if (c && this.s === s && !s.over) Mini.show("おいかけて! スティックで そばへ", (this.bits(s.h) / 8) * 100, 0, !0); });
  wrapFn(Co, "act", function (f, [t, a]) { const s = this.s; if (t && !a && s && s.k === "catch" && !Game.soft() && s.dash && far(s)) return; return f(); });
}
