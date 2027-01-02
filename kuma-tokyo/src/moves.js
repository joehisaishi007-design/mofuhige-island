// 乗り降り・出入り・手をにぎる場面。体を、とつぜん別の場所へうつさず、歩く・とび乗る・手をのばす動きでつなぐ。
// 使い方: moves.start([くまAの動き, くまBの動き], 終わりの処理, [[秒, 効果], …])。動き = {k:'walk'|'hop'|'stay', to, d, yaw, pose, arc}
import * as THREE from 'three';
import { groundY, floorAt, waterEdge, collidersNear, pushOut } from './field.js';
import { CARS } from './car.js';
import { Sound } from './audio.js';
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), turn = a => { while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; return a; };
const val = q => typeof q === 'function' ? q() : q, NO = {}, _po = {};

export class Moves {
  /** h: {scene, player, mate, boats, seatOf(v, k), ui, story, npcs, active} */
  constructor(h) { this.h = h; this.q = null; this.st = [{}, {}]; this.doors = {}; this.door = null; this.hd = null; this.C = new THREE.Vector3();
    this.plank = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 1), new THREE.MeshStandardMaterial({ color: 0xa5814f, roughness: 0.85 })); this.plank.castShadow = this.plank.receiveShadow = true; this.plank.visible = false; h.scene.add(this.plank); }
  get on() { return !!this.q; }
  who(i) { return i ? this.h.mate : this.h.player.pos; }
  start(tracks, done, evs = []) {
    const p = this.h.player; p.vel.set(0, 0, 0); p.sit = false; this.q = { t: 0, done, evs: evs.slice().sort((a, b) => a[0] - b[0]), T: tracks.map((L, i) => ({ L, i: 0, t: 0, from: null, yaw: i ? this.h.mate.yaw : p.yaw })) };
  }
  /** とばす: 最後のかたちへ */
  finish() { const q = this.q; if (!q) return; for (const e of q.evs) if (e[2]) e[1](); q.T.forEach((T, i) => { for (let j = T.i; j < T.L.length; j++) if (T.L[j].to) this.set(i, val(T.L[j].to)); }); this.end(); }
  cancel() { this.q = null; this.shut(); this.plank.visible = false; }
  end() { const d = this.q.done; this.q = null; this.shut(); this.plank.visible = false; this.st[0].man = this.st[1].man = null; if (d) d(); }
  set(i, a) { const o = this.who(i); o.x = a[0]; o.y = a[1]; o.z = a[2]; }
  update(dt) {
    const Q = this.q; if (!Q) return; Q.t += dt; while (Q.evs.length && Q.evs[0][0] <= Q.t) Q.evs.shift()[1](); let run = false;
    Q.T.forEach((T, i) => {
      const o = this.who(i), s = this.st[i], S = T.L[T.i]; s.speed = 0; s.moving = false; s.air = false; s.sit = 0; s.man = NO; s.plank = false; if (!S) { const l = T.L[T.L.length - 1]; if (l && l.end) s.man = l.end; if (l && l.sit) s.sit = 1; if (l && l.to) { this.set(i, val(l.to)); s.air = !!l.sit; } return; } run = true;
      if (!T.from) { T.from = [o.x, o.y, o.z]; if (S.k === 'walk') { const a = val(S.to), d = Math.hypot(a[0] - o.x, a[2] - o.z); T.len = d; T.d = S.d || Math.max(0.12, Math.min(S.max || 2.4, d / (S.v || 1.9))); } else T.d = S.d; T.y0 = T.yaw; if (S.f) S.f(); }
      T.t += dt; const k = Math.min(1, T.t / T.d), a = S.to ? val(S.to) : T.from; let yaw = S.yaw === undefined ? null : val(S.yaw);
      if (S.k === 'walk') { const x = T.from[0] + (a[0] - T.from[0]) * k, z = T.from[2] + (a[2] - T.from[2]) * k; let y = T.from[1] + (a[1] - T.from[1]) * k; if (!S.plank) { const f = floorAt(x, z, o.y - (T.h || 0), 0.45); y = f < -1e8 ? o.y - (T.h || 0) : f; // 道の柵は、ぴょんとまたぐ
        let up = 0; for (const c of collidersNear(x, z) || []) if ((c.fence || c.thin && c.hd < 0.2) && c.y1 > y + 0.12 && c.y0 < y + 0.4 && c.y1 - y < 1.5 && pushOut(c, x, z, 0.3, _po)) up = Math.max(up, c.y1 - y + 0.03); T.h = (T.h || 0) + Math.max(-dt * 3.4, Math.min(dt * 4.2, up - (T.h || 0))); y += T.h; if (T.h > 0.04) { s.air = true; s.man = { hop: 0.5 }; } } this.set(i, [x, y, z]); s.speed = T.len / T.d; s.moving = T.len > 0.05 && !s.air; if (T.len > 0.05) yaw = Math.atan2(a[0] - T.from[0], a[2] - T.from[2]); s.plank = !!S.plank; if (!i && s.moving) { this.foot = (this.foot || 0) + s.speed * dt; if (this.foot > 0.4) { this.foot = 0; Sound.step(S.plank ? 'wood' : this.h.player.surface || 'asphalt', 0.25); } } }
      else if (S.k === 'hop') { const u = Math.max(0, (k - 0.18) / 0.82), e = ease(u); this.set(i, [T.from[0] + (a[0] - T.from[0]) * e, T.from[1] + (a[1] - T.from[1]) * e + Math.sin(u * Math.PI) * (S.arc ?? 0.18), T.from[2] + (a[2] - T.from[2]) * e]); s.air = true; s.man = { hop: k }; if (S.sit) s.sit = u > 0.55 ? 1 : 0; }
      else { if (S.to) this.set(i, a); if (S.sit) { s.sit = 1; s.air = !S.flat; } }
      if (S.pose) s.man = { ...s.man, ...S.pose(k) };
      if (yaw !== null) { T.yaw += turn(yaw - T.yaw) * Math.min(1, dt * 12); if (i) this.h.mate.yaw = T.yaw; else this.h.player.yaw = T.yaw; }
      if (k >= 1) { T.i++; T.t = 0; T.from = null; if (S.done) S.done(); }
    });
    this.swing(dt); if (this.plankF) this.plankF(); if (!run) this.end();
  }
  // ───── 車のドア ─────
  /** ドアの板と、開いた口のくらがり。形は車の線（窓の下・屋根・ドアの切れ目）から作る */
  makeDoor(type, col) {
    const P = CARS[type]; let D = this.doors[type]; if (!D) {
      const z0 = Math.max(P.door[1], -9), z1 = P.door[0], hx = P.W / 2, y0 = P.sill + 0.05, yb = P.belt[0] - 0.02, open = P.sg[0] > 8, topY = z => { const T = P.top; let i = 0; while (i < T.length - 2 && z > T[i + 1][0]) i++; const u = (z - T[i][0]) / (T[i + 1][0] - T[i][0]); return T[i][1] + (T[i + 1][1] - T[i][1]) * u - 0.1; }, X = y => y > yb ? hx * 0.972 - (y - yb) * P.lean * 1.12 : hx;
      const lower = [], glass = [], frame = [], trim = [], q = (A, a, b, c, d) => A.push(...a, ...b, ...c, ...a, ...c, ...d), N = 6;
      for (let i = 0; i < N; i++) { const a = z0 + (z1 - z0) * i / N, b = z0 + (z1 - z0) * (i + 1) / N; for (let j = 0; j < 3; j++) { const c = y0 + (yb - y0) * j / 3, d = y0 + (yb - y0) * (j + 1) / 3, bu = v => 0.022 * Math.sin((v - y0) / (yb - y0) * Math.PI); q(lower, [bu(c), c, a - z1], [bu(c), c, b - z1], [bu(d), d, b - z1], [bu(d), d, a - z1]); q(trim, [-0.05, c, b - z1], [-0.05, c, a - z1], [-0.05, d, a - z1], [-0.05, d, b - z1]); }
        if (!open) { const ta = Math.max(yb, topY(a)), tb = Math.max(yb, topY(b)), e = y => X(y) - hx; q(glass, [-0.02, yb, a - z1], [-0.02, yb, b - z1], [e(tb) - 0.02, tb, b - z1], [e(ta) - 0.02, ta, a - z1]); q(frame, [e(ta), ta - 0.035, a - z1], [e(tb), tb - 0.035, b - z1], [e(tb), tb + 0.01, b - z1], [e(ta), ta + 0.01, a - z1]); } }
      for (const z of [z0, z1]) { q(lower, [-0.05, y0, z - z1], [0.005, y0, z - z1], [0.005, yb, z - z1], [-0.05, yb, z - z1]); if (!open) { const t = Math.max(yb, topY(z)), e = X(t) - hx; q(frame, [0, yb, z - z1 - 0.02], [0, yb, z - z1 + 0.02], [e, t, z - z1 + 0.02], [e, t, z - z1 - 0.02]); } }
      const G = A => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); g.computeVertexNormals(); return g; }; D = this.doors[type] = { lower: G(lower), glass: G(glass), frame: G(frame), trim: G(trim), arm: (() => { const a = new THREE.BoxGeometry(0.06, 0.045, (z1 - z0) * 0.5); a.translate(-0.075, yb - 0.16, (z0 - z1) * 0.52); return a; })(), mir: P.sg[1] < 9 ? (() => { const a = new THREE.SphereGeometry(1, 14, 10), k = P.bus ? 1.8 : P.cab ? 1.4 : 1; a.scale(0.115 * Math.min(k, 1.2), 0.062 * k, 0.065); a.translate(0.12, P.belt[1] + (P.bus ? 1.1 : 0.1) + 0.02 * k, (P.cab ? P.cab[1] - 0.42 : P.sg[1] - 0.06) - z1); return a; })() : null, z1, hx, bus: P.bus };
    }
    const g = new THREE.Group(), M = this.mats || (this.mats = { paint: new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.25, side: THREE.DoubleSide }), glass: new THREE.MeshStandardMaterial({ color: 0x1a2226, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.5, side: THREE.DoubleSide }), frame: new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.6, side: THREE.DoubleSide }), trim: new THREE.MeshStandardMaterial({ color: 0x8d877c, roughness: 0.85, side: THREE.DoubleSide }) });
    M.paint.color.copy(col); const sides = []; for (const s of [1, -1]) { const side = new THREE.Group(); side.scale.x = s; const leaf = new THREE.Group(); leaf.position.set(D.hx + 0.006, 0, D.z1); leaf.add(new THREE.Mesh(D.lower, M.paint), new THREE.Mesh(D.glass, M.glass), new THREE.Mesh(D.frame, M.frame), new THREE.Mesh(D.trim, M.trim), new THREE.Mesh(D.arm, M.frame)); if (D.mir) leaf.add(new THREE.Mesh(D.mir, M.paint)); side.add(leaf); g.add(side); sides.push({ side, leaf, a: 0, want: 0 }); }
    g.traverse(o => { if (o.isMesh && o.material === M.paint) o.castShadow = true; }); return { g, sides, bus: D.bus };
  }
  openDoors(v, on, which = [1, 1]) { if (v.T.kind !== 'car') return; if (!this.door || this.door.v !== v) { this.shut(); this.door = { v, ...this.makeDoor(v.type, v.col3) }; this.h.scene.add(this.door.g); } this.door.sides.forEach((s, i) => { if (which[i]) s.want = on ? 1 : 0; }); Sound.impact('metal', on ? 0.16 : 0.34, v.x, v.y + 0.7, v.z, 1.3); }
  swing(dt) { const D = this.door; if (!D) return; const v = D.v; D.g.position.set(v.x, v.y, v.z); D.g.rotation.set(v.pitch || 0, v.yaw, v.roll || 0, 'YXZ'); for (const s of D.sides) { s.a += Math.max(-dt * 3.6, Math.min(dt * 3, s.want - s.a)); const e = ease(s.a); s.leaf.rotation.y = -e * (D.bus ? 1.35 : 1.08); s.side.visible = s.a > 0.004; } const T = this.h.traffic; if (T) { const p = T.peek = this.pk || (this.pk = {}); p.v = v; p.l = D.sides[0].a > 0.004; p.r = D.sides[1].a > 0.004; } }
  shut() { if (this.door) { this.door.g.removeFromParent(); this.door = null; } if (this.h.traffic) this.h.traffic.peek = null; }
  /** 車のまわりを回って、ドアの前まで歩く道すじ（車の向きの座標で、車体をよける） */
  around(v, from, to) {
    const W = v.T.W / 2 + 0.34, L = v.T.L / 2 + 0.36, s = Math.sin(v.yaw), c = Math.cos(v.yaw), loc = p => { const x = p[0] - v.x, z = p[2] - v.z; return [x * c - z * s, x * s + z * c]; }, wld = q => [v.x + q[0] * c + q[1] * s, 0, v.z - q[0] * s + q[1] * c], a = loc(from), b = to; let P = [];
    const cross = (p, q) => { for (let i = 1; i < 24; i++) { const t = i / 24, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; if (Math.abs(x) < W - 0.05 && Math.abs(z) < L - 0.05) return true; } return false; };
    if (cross(a, b)) { const cand = [1, -1].map(e => { const sa = a[0] >= 0 ? 1 : -1, sb = b[0] >= 0 ? 1 : -1, R = [[sa * W, e * L], [sb * W, e * L]].filter((q, i, A) => !i || q[0] !== A[0][0]); if (Math.abs(a[0]) < W && Math.abs(a[1]) > L - 0.05 && Math.sign(a[1]) === e) R.shift(); let d = 0, p = a; for (const q of [...R, b]) { d += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return [d, R]; }).sort((x, y) => x[0] - y[0]); P = cand[0][1]; }
    return [...P, b].map(wld);
  }
  /** 外に立つ場所: ドアの横。壁や柱があれば、前後にずらす */
  beside(v, sd) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), P = v.T, z = P.door ? (P.door[0] + Math.max(P.door[1], -9)) / 2 - 0.1 : -0.1; let best = null; for (const w of [0.38, 0.3, 0.55]) for (const o of [0, -0.6, 0.6, -1.4, 1.4, -2.2]) { const l = [sd * (P.W / 2 + w), z + o], x = v.x + l[0] * c + l[1] * s, zz = v.z - l[0] * s + l[1] * c, y = groundY(x, zz); const hit = waterEdge(x, zz) > -0.2 || (collidersNear(x, zz) || []).some(k => k.veh !== v && k.y1 > y + 0.4 && k.y0 < y + 0.5 && pushOut(k, x, zz, 0.18, _po)); if (!hit) return { l, ok: true, p: [x, y, zz] }; best = best || { l, ok: false, p: [x, y, zz] }; } return best; }
  /** ドアを開け閉めするとき立つ所: 取っ手のそば、ドアの振れる外 */
  grab(v, sd) { const P = v.T, z = Math.max(P.door[1], -9) - 0.2; return [sd * (P.W / 2 + 0.3), z]; }
  /** 車・バイクに乗る */
  board(v, done) {
    const h = this.h, bike = v.T.kind === 'bike', yaw = () => v.yaw, D = bike ? 1 : -1, A = this.beside(v, D), B = this.beside(v, bike || !A.ok ? D : -D), T = []; if (Math.hypot(h.player.pos.x - v.x, h.player.pos.z - v.z) > 9) { done(); return; }
    const mk = (i, S) => { const o = this.who(i), gr = bike ? S.l : this.grab(v, Math.sign(S.l[0])), out = this.around(v, [o.x, o.y, o.z], gr).map(to => ({ k: 'walk', to, v: 2.5, max: 1.5 })), sd = Math.sign(S.l[0]), face = () => v.yaw - sd * Math.PI / 2, seat = () => { const q = h.seatOf(v, i); return [q.x, q.y, q.z]; };
      if (i && (bike || !A.ok)) out.push({ k: 'stay', d: 0.65, yaw: face });
      if (!bike) out.push({ k: 'stay', d: 0.5, yaw: face, pose: t => ({ reach: Math.sin(Math.min(1, t * 1.3) * Math.PI) }), f: () => this.openDoors(v, true, sd > 0 ? [1, 0] : [0, 1]) }, { k: 'walk', to: this.around(v, [v.x, 0, v.z], S.l).pop(), v: 2, max: 0.7 });
      const y = seat()[1] - o.y; out.push({ k: 'hop', d: 0.62 + Math.min(0.4, Math.max(0, y) * 0.25), to: seat, yaw: bike ? yaw : face, arc: bike ? 0.28 : 0.16, sit: 1, done: () => Sound.impact('plush', 0.2, v.x, v.y + 0.6, v.z, 0.4) });
      out.push({ k: 'stay', d: bike ? 0.35 : 0.62, to: seat, yaw, sit: 1, f: bike ? null : () => this.openDoors(v, false, sd > 0 ? [1, 0] : [0, 1]) }); return out; };
    T.push(mk(0, A), mk(1, B)); this.start(T, done);
  }
  /** おりる。place: おりたあとに立つ所（もう操作は、歩きにもどっている） */
  off(v, seats, spots, done) {
    const bike = v.T.kind === 'bike', mk = i => { const S = spots[i], sd = Math.sign(S.l[0]), out = () => v.yaw + sd * Math.PI / 2, L = []; this.set(i, seats[i]);
      L.push({ k: 'stay', d: bike ? 0.2 : 0.42, to: seats[i], sit: 1, yaw: out, f: bike ? null : () => this.openDoors(v, true, sd > 0 ? [1, 0] : [0, 1]) }); if (i && (bike || spots[0].l[0] * S.l[0] > 0)) L.push({ k: 'stay', d: 0.55, to: seats[i], sit: 1, yaw: out });
      const e = i && spots[0].l[0] * S.l[0] > 0 ? [S.p[0] - Math.sin(v.yaw) * 0.5, S.p[1], S.p[2] - Math.cos(v.yaw) * 0.5] : S.p; L.push({ k: 'hop', d: 0.62, to: e, yaw: out, arc: 0.2, done: () => Sound.step('asphalt', 0.4) }); const gq = bike ? null : this.around(v, e, this.grab(v, sd)).pop(); if (!bike) L.push({ k: 'walk', to: gq, v: 2, max: 0.8 }, { k: 'stay', d: 0.5, to: () => { const o = this.who(i); return [o.x, o.y, o.z]; }, yaw: () => v.yaw - sd * Math.PI / 2, pose: t => ({ reach: Math.sin(Math.min(1, t * 1.2) * Math.PI) }), f: () => this.openDoors(v, false, sd > 0 ? [1, 0] : [0, 1]) }); return L; };
    this.start([mk(0), mk(1)], done);
  }
  // ───── 船: 岸から歩み板をわたる ─────
  gang(v, from) {
    const h = this.h, big = v.type === 'yakata', s = Math.sin(v.yaw), c = Math.cos(v.yaw), dx = from.x - v.x, dz = from.z - v.z, sd = dx * c - dz * s > 0 ? 1 : -1, at = (x, y, z) => () => { const q = this.C.set(x, y, z).applyEuler(v.g.rotation).add(v.g.position); return [q.x, q.y, q.z]; }, E = at(sd * (big ? 1.62 : 0.6), big ? 0.94 : 0.42, big ? -5.5 : -0.35), D = at(sd * (big ? 0.95 : 0.2), big ? 0.84 : 0.08, big ? -5.6 : -0.4), e = E();
    const l = Math.hypot(e[0] - from.x, e[2] - from.z); if (l > 26) { this.why = '遠い' + l.toFixed(0); return null; } let k = 0; for (; k < 1; k += 0.02) if (waterEdge(from.x + (e[0] - from.x) * k, from.z + (e[2] - from.z) * k) > -0.35) break; k = Math.max(0, k - 0.02); const x = from.x + (e[0] - from.x) * k, z = from.z + (e[2] - from.z) * k, b = [x, groundY(x, z), z], q = E(), w = Math.hypot(q[0] - x, q[2] - z); if (w > 14 || Math.abs(q[1] - b[1]) > Math.max(1.2, w * 1.1)) { this.why = '渡れない ' + w.toFixed(1) + ' 高さ' + (q[1] - b[1]).toFixed(1); return null; }
    this.plankF = () => { const q = E(), P = this.plank, y = b[1] + 0.0, L = Math.hypot(q[0] - x, q[1] - y, q[2] - z); P.visible = !!this.q; P.position.set((x + q[0]) / 2, (y + q[1]) / 2, (z + q[2]) / 2); P.scale.z = L + 0.5; P.rotation.set(-Math.atan2(q[1] - y, Math.hypot(q[0] - x, q[2] - z)), Math.atan2(q[0] - x, q[2] - z), 0, 'YXZ'); };
    const lift = f => () => { const a = f(); return [a[0], a[1] + 0.06, a[2]]; }, B = [b[0], b[1] + 0.06, b[2]]; return { B, b, E: lift(E), D, w, seat: i => () => { const q = h.boats.seat(v, i, this.C); return [q.x, q.y, q.z]; } };
  }
  boardBoat(v, from, done) {
    const h = this.h, g = this.gang(v, from); if (!g) { h.ui.fade(true); h.story.busy = true; setTimeout(() => { h.story.busy = false; h.ui.fade(false); done(); }, 380); return; } this.plankF(); const mk = i => [...(i ? [{ k: 'stay', d: 0.7 }] : []), { k: 'walk', to: g.b, v: 2.3, max: 2.6 }, { k: 'walk', to: g.E, plank: 1, v: 1.7, max: 3.2, pose: t => ({ balance: Math.sin(t * Math.PI) }) }, { k: 'hop', d: 0.5, to: g.D, arc: 0.16, done: () => { Sound.impact('wood', 0.2, v.x, v.y + 1, v.z, 1); v.roll += 0.02; } }, { k: 'hop', d: 0.62, to: g.seat(i), yaw: () => v.yaw, arc: 0.2, sit: 1 }, { k: 'stay', d: 0.3, to: g.seat(i), yaw: () => v.yaw, sit: 1 }];
    this.start([mk(0), mk(1)], () => { this.plankF = null; done(); });
  }
  offBoat(v, q, m, done) {
    const g = this.gang(v, q); if (!g) return false; this.plankF(); const mk = (i, e) => { this.set(i, g.seat(i)()); return [...(i ? [{ k: 'stay', d: 0.6, to: g.seat(i), sit: 1 }] : []), { k: 'hop', d: 0.55, to: g.D, arc: 0.16 }, { k: 'hop', d: 0.45, to: g.E, arc: 0.14 }, { k: 'walk', to: g.B, plank: 1, v: 1.7, max: 3.2, pose: t => ({ balance: Math.sin(t * Math.PI) }) }, { k: 'walk', to: [e.x, e.y, e.z], v: 2.2, max: 2.4 }]; };
    this.start([mk(0, q), mk(1, m)], () => { this.plankF = null; done && done(); }); return true;
  }
  // ───── 建物・駅の出入り ─────
  /** 戸口へ歩き、手をのばして（のれん・戸・改札）、中へ */
  door_(x, z, yaw, done, snd = 'wood') {
    const p = this.h.player.pos, sx = Math.cos(yaw) * 0.42, sz = -Math.sin(yaw) * 0.42, f = 0.32, a = [x, p.y, z], b = [x - sx, p.y, z - sz], fw = q => [q[0] + Math.sin(yaw) * f, q[1], q[2] + Math.cos(yaw) * f], reach = t => ({ reach: Math.sin(Math.min(1, t * 1.15) * Math.PI) });
    this.start([[{ k: 'walk', to: a, max: 1.2 }, { k: 'stay', d: 0.55, yaw, pose: reach, f: () => snd === 'beep' ? Sound.ui('select') : Sound.impact(snd, 0.2, x, p.y + 0.5, z, 1.2) }, { k: 'walk', to: fw(a), d: 0.35 }], [{ k: 'walk', to: b, max: 1.3 }, { k: 'stay', d: 0.5, yaw }, { k: 'walk', to: fw(b), d: 0.35 }]], done);
  }
  /** 外へ出てきたところ: 二歩進んで、ふり返って、おじぎ */
  out(yaw, thanks) { const p = this.h.player.pos, m = this.h.mate, sx = Math.cos(yaw) * 0.42, sz = -Math.sin(yaw) * 0.42, dx = Math.sin(yaw) * 0.8, dz = Math.cos(yaw) * 0.8; Object.assign(m, { x: p.x - sx, z: p.z - sz, y: p.y, yaw }); const bow = t => ({ bow: 0.6 * Math.sin(Math.min(1, t) * Math.PI) }), T = i => { const o = this.who(i), L = [{ k: 'walk', to: [o.x + dx, o.y, o.z + dz], d: 0.6 }]; if (thanks) L.push({ k: 'stay', d: 0.35, yaw: yaw + Math.PI }, { k: 'stay', d: 1.1, yaw: yaw + Math.PI, pose: bow }); return L; }; this.start([T(0), T(1)], null); }
  // ───── 手をにぎる ─────
  /** 相手はひざをついて手をさし出し、くまは両手でそっとはさむ。相手のもう片方の手が、その上に重なる */
  hold(n) {
    const p = this.h.player.pos, m = this.h.mate, a = Math.atan2(p.x - n.x, p.z - n.z); this.hd = { n, a, t: 0, out: 0, p0: [p.x, p.z], m0: [m.x, m.z], side: this.freeSide(n, a) }; Sound.impact('cloth', 0.1, p.x, p.y + 0.3, p.z, 0.4);
  }
  freeSide(n, a) { let b = 1, bd = -1; for (const s of [1, -1]) { let d = 0; for (; d < 1.6; d += 0.2) { const x = n.x + Math.sin(a) * 0.4 + Math.cos(a) * s * d, z = n.z + Math.cos(a) * 0.4 - Math.sin(a) * s * d; if ((collidersNear(x, z) || []).some(k => !k.thin && k.y1 > n.y + 0.6 && k.y0 < n.y + 1 && pushOut(k, x, z, 0.1, _po))) break; } if (d > bd) { bd = d; b = s; } } return b; }
  release() { if (this.hd) this.hd.end = 1; }
  holding(dt) {
    const H = this.hd; if (!H) return; const n = H.n, p = this.h.player.pos, m = this.h.mate; H.t += dt; if (H.end) H.out += dt * 1.6; const k = Math.max(0, ease(H.t / 0.9) - ease(H.out)), g = Math.max(0, ease((H.t - 0.5) / 0.9) - ease(H.out)), s = Math.sin(H.a), c = Math.cos(H.a);
    const R = n.sit ? 0.62 : 0.56, w = ease(H.t / 0.8); p.x = H.p0[0] + (n.x + s * R - H.p0[0]) * w; p.z = H.p0[1] + (n.z + c * R - H.p0[1]) * w; const q = R - 0.02; m.x = H.m0[0] + (n.x + s * q + c * 0.3 * H.side * -1 - H.m0[0]) * w; m.z = H.m0[1] + (n.z + c * q + s * 0.3 * H.side - H.m0[1]) * w; this.h.player.yaw = H.a + Math.PI; m.yaw = Math.atan2(n.x - m.x, n.z - m.z); const y = floorAt(p.x, p.z, p.y, 0.4); if (y > -1e8) p.y = y;
    const sq = Math.sin(Math.max(0, H.t - 1.6) * 2.2) * 0.006, X = p.x - s * 0.17, Y = p.y + 0.265 + sq, Z = p.z - c * 0.17; this.at = [X, Y, Z];
    n.hands = [[X - s * 0.02 + c * 0.005, Y + 0.062, Z - c * 0.02, g], [X - s * 0.035, Y - 0.012, Z - c * 0.035, g]]; n.over = g * 0.9;
    const st = { speed: w < 1 ? 0.5 : 0, hold: g, happy: g }; this.hold0 = st; this.hold1 = { ...st, pat: 1 };
    if (H.t > 1.1 && !H.s1) { H.s1 = 1; Sound.impact('plush', 0.16, X, Y, Z, 0.4); } if (H.t > 1.7 && !H.s2) { H.s2 = 1; [60, 64, 67, 71].forEach((q, i) => Sound.play1('ep', q, 0.09, i * 0.16)); }
    // カメラ: はじめは手もと、それから、顔と顔
    const u = ease((H.t - 2.6) / 1.1), e = H.side, d = 0.62 + u * 0.55, hy = (n.b && n.b.hy || 1) * 0.5 + 0.24, L = (a, b) => a + (b - a) * u; this.h.story.cam = { bear: 1, live: 1, x: L(X + c * e * d - s * 0.12, X + c * e * d + s * 0.12), y: L(Y + 0.2, p.y + hy + 0.12), z: L(Z - s * e * d - c * 0.12, Z - s * e * d + c * 0.12), tx: L(X, X - s * 0.08), ty: L(Y + 0.12, p.y + hy + 0.06), tz: L(Z, Z - c * 0.08) };
    if (H.end && H.out >= 1) { n.hands = null; n.over = 0; this.hd = null; this.hold0 = this.hold1 = null; }
  }
}
