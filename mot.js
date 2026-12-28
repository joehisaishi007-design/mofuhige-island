"use strict";
/* うごきを なめらかに つなぐ: すわる・立つ・とびのる・むきを かえる */
const Mot = {
  tw: [],
  wrap(a) { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; },
  ease(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); },
  // すわる/立つ の すすみぐあい。もどりちは 腰の下がり (0..1)
  sit(st, on, dt) {
    if (st.sk === undefined) st.sk = on ? 1 : 0;
    const rate = (on ? 1 / 0.95 : 1 / 0.72) * ((st.speed || 0) > 0.05 ? 1.8 : 1);
    st.sk = on ? Math.min(1, st.sk + dt * rate) : Math.max(0, st.sk - dt * rate);
    return this.ease((st.sk - 0.2) / 0.6);
  },
  // しぐさ → べつの しぐさ の つなぎめ
  mix(st, l) {
    const p = st.fo;
    if (st.mn !== st.pn) { st.mn = st.pn; st.mt = st.t; st.ms = p ? { ...p } : null; }
    const k = (st.t - st.mt) / 0.26;
    if (!st.ms || k >= 1 || k < 0) return l;
    const w = this.ease(k), o = { ...l };
    for (const n of ["up", "hy", "hx", "hr", "hz", "nx", "ny", "nz"]) o[n] = lerp(st.ms[n] || 0, l[n] || 0, w);
    return o;
  },
  // よこになる・おきあがる
  lay(st, on, dt) {
    st.lk = clamp((st.lk || 0) + (on ? dt / 0.85 : -dt / 0.7), 0, 1);
    return this.ease(st.lk);
  },
  // うごき出しを 待つ (立ちあがる とちゅうで すべらない ように)
  busy(st) { return (st.sk || 0) > 0.42 || !!(st.mo && st.mo.g && st.mo.g.k < 0.72); },
  tween(sec, f, end) { this.tw.push({ t: 0, sec, f, end }); },
  tick(dt) {
    for (const w of [...this.tw]) {
      w.t += dt;
      const k = Math.min(1, w.t / w.sec);
      try { w.f(this.ease(k)); } catch (e) { w.t = 9; }
      if (w.t >= w.sec) { this.tw.splice(this.tw.indexOf(w), 1); w.end && w.end(); }
    }
  },
  popIn(o, sec = 0.24) { if (!o) return; const s = o.scale.clone(); o.scale.multiplyScalar(0.01); this.tween(sec, k => o.scale.copy(s).multiplyScalar(Math.max(0.01, k + Math.sin(k * Math.PI) * 0.15))); },
  // けす前に、小さくなる かげむしゃを のこす
  ghostOut(o, parent) {
    if (!o || !parent) return;
    const g = o.clone(true); g.traverse(m => { if (m.isMesh && m.material && !Array.isArray(m.material)) m.material = m.material.clone(); });
    parent.add(g); const s = g.scale.clone();
    this.tween(0.22, k => g.scale.copy(s).multiplyScalar(Math.max(0.01, 1 - k)), () => { parent.remove(g); g.traverse(m => m.isMesh && m.material.dispose && m.material.dispose()); });
  },
  cut() { return Game.mode === "cut" && Game.busy || $("fade").classList.contains("on"); },
};
