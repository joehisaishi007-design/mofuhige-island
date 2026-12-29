"use strict";
/* のりもの・温泉・お店などを、島に ついた 暗転の あいだか、すこしずつ つくる (ひっかかりを へらす) */
const Prep = window.Prep = {
  q: [], isle: null, w: 0,
  list(i) { const L = [], R = Object.keys(Rd.L).filter(k => Rd.L[k].isle === i), o = { air: 0, bath: 1 }; R.sort((a, b) => (o[Rd.L[a].k] ?? (Rd.L[a].k === "play" ? 3 : 2)) - (o[Rd.L[b].k] ?? (Rd.L[b].k === "play" ? 3 : 2))); const gate = [() => Eni.IS[i] && Eni.gate(i)]; let g = 0; for (const k of R) { if (Rd.L[k].k === "play" && !g) { g = 1; L.push(...gate); } L.push(() => Rd.A[k] || Rd.obj(k)); } if (!g) L.push(...gate); if (Bowl.IS[i]) L.push(() => Bowl.at(i)); for (const q of Fuku.isle(i)) L.push(() => Fuku.geo(q[0])); L.push(() => Fuku.at(i)); return L; },
  tick() { const g = Game, p = g.player; if (!p) return; const I = g.isle, near = I && (I.home || World.lands[I.id] && World.lands[I.id].done) && Math.hypot(p.x - I.x, p.z - I.z) < 80 ? I.id : null; if (near !== this.isle) { this.isle = near; this.q = near ? this.list(near) : []; this.w = 0; } if (!this.q.length) return; const cut = g.busy || g.mode === "cut"; if (!cut && ++this.w % 4) return; const t = performance.now(); do { const f = this.q.shift(); try { f(); } catch (e) { console.warn("prep", e); } } while (this.q.length && cut && performance.now() - t < 45); },
};
wrapFn(Night, "tick", function (f) { f(); Prep.tick(); });
