// 地下鉄。地上の入口、地下のホーム、走る車内。昔の町と同じように上空に舞台を作り、そのあいだ地上の町は隠す
import * as THREE from 'three';
import { exits, streetNear } from './real.js';
import { GeoBuilder, textCanvas, canvasTex, FONT } from './gfx.js';
import { METRO, LINES, ROADS, pathAt, joined } from './geo.js';
import { districtAt, groundY, roadNear, addCollider, removeCollider, moveCircle, isWater, hash2 } from './field.js';
import { STAGE_Y as Y } from './past.js';
import { TrainSet, trainMats, seatZ } from './train.js';
import { planOf, buildStation, setTiles, tunnel, Signs, CY, CZ1, GZ } from './subway.js';
import { Sound } from './audio.js';

const OPEN = 14;
const KINDS = ['office', 'office', 'casual', 'casual', 'student', 'elder', 'casual', 'fancy', 'tourist', 'office', 'otaku'];
const ease = t => t * t * (3 - 2 * t), hex = c => '#' + c.toString(16).padStart(6, '0');

const _w = {};
export class Metro {
  constructor(scene, world, h) {
    this.h = h; this.scene = scene; this.world = world; this.stage = null; this.entrances = []; this.t = 0; this.buildEntrances(scene);
  }
  // ───── 地上の入口 ─────
  buildEntrances(scene) {
    const b = new GeoBuilder(), lit = new GeoBuilder(), sg = new GeoBuilder(true), all = METRO.flatMap(l => l.stations.map(st => ({ line: l, st }))), cols = 8, rows = Math.ceil(all.length / cols), cw = 384, ch = 72, r = {}, res = {};
    const cv = textCanvas(cols * cw, rows * ch, g => all.forEach((e, i) => { g.setTransform(0.75, 0, 0, 0.75, i % cols * 384, Math.floor(i / cols) * 72); const x = 0, y = 0, cw = 512, ch = 96; g.fillStyle = '#f7f7f4'; g.fillRect(x, y, cw, ch); g.fillStyle = hex(e.line.color); g.fillRect(x, y + ch - 14, cw, 14); g.beginPath(); g.arc(x + 48, y + 41, 32, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 48, y + 41, 22, 0, 7); g.fill(); g.fillStyle = '#15181c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold 32px ${FONT}`; g.fillText(e.line.mark, x + 48, y + 43); g.textAlign = 'left'; g.font = `bold 46px ${FONT}`; g.fillText(e.st.name + '駅', x + 98, y + 43, cw - 110); }));
    all.forEach((e, i) => {
      const { st } = e; let best = null; const segs = []; for (const o of ROADS) { const q = o.path.p; for (let k = 1; k < q.length; k++) if (Math.min(q[k - 1][0], q[k][0]) < st.x + 130 && Math.max(q[k - 1][0], q[k][0]) > st.x - 130 && Math.min(q[k - 1][1], q[k][1]) < st.z + 130 && Math.max(q[k - 1][1], q[k][1]) > st.z - 130) segs.push([q[k - 1], q[k], o.half]); }
      const onRoad = (x, z, pad) => segs.some(([a, b, h]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < h + pad; }); roadNear(st.x, st.z, r); const cand = [];
      if (r.o && r.d < 90) for (let k = -5; k <= 5; k++) for (const s of [1, -1]) { const q = pathAt(r.o.path, Math.max(4, Math.min(r.o.path.len - 4, r.s + k * 9)), {}), lat = r.o.half + Math.max(1.3, r.o.walk * 0.55); cand.push({ x: q.x - q.dz * lat * s, z: q.z + q.dx * lat * s, yaw: Math.atan2(q.dx, q.dz) }); }
      for (const X of exits) { const d = Math.hypot(X[0] - st.x, X[1] - st.z); if (d < 260 && !X.used) cand.push({ x: X[0] + Math.sin(X[2]) * 2.1, z: X[1] + Math.cos(X[2]) * 2.1, yaw: X[2] + Math.PI, X }); } // 本物の出入口。地上がわの端から、下りる向きへ
      cand.push({ x: st.x, z: st.z, yaw: 0 });
      const weigh = c => { if (isWater(c.x, c.z)) return; const p = { x: c.x, y: groundY(c.x, c.z) + 0.5, z: c.z }; moveCircle(p, 1.3, 1.5, res); const rd = onRoad(c.x, c.z, 0.9) || onRoad(c.x + Math.sin(c.yaw) * 2.8, c.z + Math.cos(c.yaw) * 2.8, 0.5) || onRoad(c.x - Math.sin(c.yaw) * 2.2, c.z - Math.cos(c.yaw) * 2.2, 0.5), near = this.entrances.some(o => Math.hypot(o.x - c.x, o.z - c.z) < 7), wy = !c.X && [-2, -1, 0, 1, 2].some(k => { const wx = c.x + Math.sin(c.yaw) * k, wz = c.z + Math.cos(c.yaw) * k; streetNear(wx, wz, _w, 4); return _w.i >= 0 && _w.e < 0.9 || this.world.way(wx, wz, 1.0); }), sc = (c.X ? -70 : 0) + (res.hit ? 60 : 0) + (wy ? 110 : 0) + (rd ? 150 : 0) + (near ? 90 : 0) + Math.hypot(c.x - st.x, c.z - st.z); if (!best || sc < best.sc) best = { ...c, sc }; }; cand.forEach(weigh);
      if (!best || best.sc > 60) for (let R = 8; R <= 130 && (!best || best.sc > 60 + R); R += 7) for (let k = 0, n = Math.round(R * 0.8); k < n; k++) { const a = k / n * 6.2832, X = st.x + Math.sin(a) * R, Z = st.z + Math.cos(a) * R; streetNear(X, Z, _w, 12); if (_w.i >= 0) weigh({ x: X, z: Z, yaw: Math.atan2(_w.dx, _w.dz) }); } // 道のわきで、空いている所をさがす
      e.sc = best.sc; if (best.X) best.X.used = true; const { x, z, yaw } = best, y = groundY(x, z), sy = Math.sin(yaw), cy = Math.cos(yaw), P = (lx, lz) => [x + cy * lx + sy * lz, z - sy * lx + cy * lz], box = (B, w, h, d, lx, ly, lz, c, rx = 0) => { const [px, pz] = P(lx, lz); B.box(w, h, d, px, y + ly, pz, c, yaw, rx); };
      // 階段のかこい・屋根・手すり。前（+z 側）から下りる
      for (const s of [-1, 1]) { box(b, 0.14, 1.0, 4.2, s * 1.0, 0.5, 0, 0x8f8b84); box(b, 0.06, 1.5, 0.06, s * 1.0, 1.75, 1.9, 0x5a5e60); box(b, 0.06, 1.5, 0.06, s * 1.0, 1.75, -1.9, 0x5a5e60); box(b, 0.05, 0.05, 4.2, s * 0.9, 1.08, 0, 0xc9cdd0); }
      box(b, 2.14, 1.0, 0.14, 0, 0.5, -2.05, 0x8f8b84); box(b, 2.5, 0.1, 4.7, 0, 2.55, 0, 0x54585b); box(b, 1.86, 0.02, 3.9, 0, 0.03, -0.05, 0x0c0d0e); for (let k = 0; k < 5; k++) box(b, 1.86, 0.03, 0.27, 0, 0.05 - k * 0.004, 1.8 - k * 0.34, [0xa5a198, 0x86827a, 0x65625c, 0x45433f, 0x2a2927][k]);
      box(lit, 1.5, 0.04, 0.1, 0, 2.48, 0.8, 0xffffff); for (const f of [1, -1]) { const [ax, az] = P(-1.15 * f, 2.38 * f), [bx, bz] = P(1.15 * f, 2.38 * f), u = i % cols / cols, v = 1 - (Math.floor(i / cols) + 1) / rows; if (f > 0) sg.quad([ax, y + 2.5, az], [bx, y + 2.5, bz], [bx, y + 2.93, bz], [ax, y + 2.93, az], 0xffffff, [u, v, u + 1 / cols, v + 1 / rows]); else sg.quad([ax, y + 2.5, az], [bx, y + 2.5, bz], [bx, y + 2.93, bz], [ax, y + 2.93, az], 0xffffff, [u, v, u + 1 / cols, v + 1 / rows]); } box(b, 2.36, 0.48, 4.72, 0, 2.715, 0, 0x3c4043);
      const [px, pz] = P(1.35, 2.2); b.cyl(0.05, 0.05, 3.6, px, y + 1.8, pz, 0x5a5e60, 10); b.cyl(0.36, 0.36, 0.1, px, y + 3.7, pz, e.line.color, 24, Math.PI / 2, 0); lit.cyl(0.22, 0.22, 0.12, px, y + 3.7, pz, 0xffffff, 20, Math.PI / 2, 0);
      addCollider({ x, z, hw: 1.08, hd: 2.12, rot: -yaw, y0: y - 1, y1: y + 1.1, mat: 'stone', thin: true }); const [ex, ez] = P(0, 3.0); this.entrances.push({ ...e, X: !!best.X, x: ex, z: ez, cx: x, cz: z, y, yaw, i });
    });
    const add = (g, m) => { const q = new THREE.Mesh(g.build(), m); q.castShadow = true; q.receiveShadow = true; q.name = 'metroIn'; scene.add(q); return q; }; add(b, this.world.mat.plain); add(lit, new THREE.MeshBasicMaterial({ color: 0xfff6e0 })); this.sign = add(sg, new THREE.MeshStandardMaterial({ map: canvasTex(cv, false, 8), roughness: 0.4, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 })); this.sign.material.emissiveMap = this.sign.material.map;
  }
  night(k) { this.sign.material.emissiveIntensity = 0.12 + k * 0.26; }
  near(p, r = 2.6) { let best = null, bd = r; for (const e of this.entrances) { const d = Math.min(Math.hypot(e.x - p.x, e.z - p.z), Math.hypot(e.cx - p.x, e.cz - p.z) - 1.2); if (d < bd) { bd = d; best = e; } } return best; }
  /** 同じ駅と、通路でつながっている駅 */
  others(st) { const j = joined(st.name); return this.entrances.filter(e => e.st.id === st.id || j.includes(e.st.name)); }
  order(l) { return l.ord || (l.ord = l.stations.slice().sort((a, b) => a.s - b.s)); }
  nextOf(l, st, dir) { const o = this.order(l), i = o.indexOf(st) + dir; return o[l.loop ? (i + o.length) % o.length : i] || null; }
  /** 行き先。環状の線は、向かう先の大きな駅 */
  dest(l, st, dir) { const o = this.order(l); if (l.loop) { const n = ['都庁前', '飯田橋', '両国', '大門', '六本木', '新宿'].map(k => o.findIndex(q => q.name === k)).filter(k => k >= 0), i = o.indexOf(st); let b = null, bd = 99; for (const k of n) { const d = ((k - i) * dir + o.length) % o.length; if (d > 1 && d < bd) { bd = d; b = k; } } return b === null ? '' : o[b].name; } const e = dir > 0 ? o[o.length - 1] : o[0]; return e === st ? '' : e.name; }
  // ───── 地下の舞台 ─────
  /** いまの駅の形を用意する（同じ形の駅なら、作りおきを使う） */
  station() {
    const P = planOf(this.line, this.st), D = this.world.D; if (!this.signs) this.signs = new Signs(); if (!this.g) { this.g = new THREE.Group(); this.stns = new Map(); }
    const low = this.h.npcs.max < 80; P.key += low ? '|L' : ''; let B = this.stns.get(P.key); if (!B) { if (this.stns.size > 2) { const [k, o] = [...this.stns].find(([, v]) => v !== this.B); this.g.remove(o.group); o.dispose(); this.stns.delete(k); } this.stns.set(P.key, B = buildStation(P, D, this.signs, low)); this.g.add(B.group); }
    for (const o of this.stns.values()) o.group.visible = o === B; B.P = P; this.B = B; this.P = P; this.stn = B.group; setTiles(P, D);
    if (this.lineOf !== this.line.id) { this.lineOf = this.line.id; if (this.set) { this.set.dispose(); for (const t of this.tun) { this.g.remove(t); t.geometry.dispose(); } } this.set = new TrainSet(this.g, this.line, P.R.n * 2, 2); this.set.far = this.h.npcs.max < 80 ? 24 : 46; this.tun = [0, 1].map(() => { const t = tunnel(P, D); this.g.add(t); return t; }); this.seatZ = seatZ(P.R); }
    P.tr.forEach((T, i) => this.tun[i].position.set(T.x, T.y, 0)); return P;
  }
  /** 当たりを置く: 駅と、止まっている車両 */
  place(ox, oz) {
    const S = this.S = { ox, oz }, P = this.P, R = P.R, hw = P.hw, L = [...this.B.cols], C = (x, z, a, b, y0, y1, thin) => L.push({ x, z, hw: a, hd: b, y0, y1, mat: 'metal', thin });
    P.tr.forEach((T, i) => { const { x, y } = T, len = R.len / 2; C(x, 0, hw + 0.12, len + 0.3, y - 1, y); C(x - T.sd * (hw - 0.04), 0, 0.07, len, y - 1, y + 2.6); C(x, 0, hw, len, y + R.H - 0.12, y + R.H + 0.4);
      for (const e of [-1, 1]) C(x, e * (len - 1.35), hw, 0.06, y - 1, y + 2.6);
      P.cars.forEach((c, k) => { if (k) { const z = c - R.PIT / 2; for (const q of [-1, 1]) C(x + q * (0.44 + (hw - 0.44) / 2), z, (hw - 0.44) / 2, 0.36, y - 1, y + 2.6); } for (const q of [-1, 1]) for (const s of R.seats) C(x + q * (hw - 0.27), c + s.z, 0.26, s.l / 2, y - 1, y + 0.45); }); void i; });
    this.g.position.set(ox, Y, oz); this.live = L.map(c => addCollider({ ...c, x: ox + c.x, z: oz + c.z, y0: Y + c.y0, y1: Y + c.y1, rot: 0, stage: true })); this.gate = [null, null]; this.shut(0, true); this.shut(1, true);
  }
  unplace() { this.live.forEach(removeCollider); this.shut(0, false); this.shut(1, false); }
  shut(i, on) { if (on && !this.gate[i]) this.gate[i] = this.B.gates[i].map(c => addCollider({ x: this.S.ox + c.x, z: this.S.oz + c.z, hw: c.hw, hd: c.hd, rot: 0, y0: Y + c.y - 1, y1: Y + c.y + 2.6, mat: 'metal', stage: true })); else if (!on && this.gate[i]) { this.gate[i].forEach(removeCollider); this.gate[i] = null; } }
  title() {
    const { line, st, P } = this, ends = [this.dest(line, st, 1), this.dest(line, st, -1)], seen = new Set([line.id]), xfer = []; for (const e of this.others(st)) if (!seen.has(e.line.id)) { seen.add(e.line.id); xfer.push(e.line); } for (const l of LINES) if (l.stations.some(q => q.name === st.name)) xfer.push(l);
    this.signs.draw(P, { prev: this.nextOf(line, st, 1), next: this.nextOf(line, st, -1), ends, order: this.order(line), xfer }); this.ledS = '';
  }
  /** 車内の画面 */
  ledText(small, nx, dir) { const o = this.order(this.line), l = []; let q = nx; for (let k = 0; k < 6 && q; k++) { l.push(q.name); q = this.nextOf(this.line, q, dir); } this.set.screen(nx ? nx.name : this.st.name, small, this.dest(this.line, this.st, dir), l, o.indexOf(this.st) % 8); }
  // ───── 出入り ─────
  enter(e) {
    const h = this.h; if (h.story.busy || h.story.stage) return; h.story.busy = true; h.ui.fade(true);
    setTimeout(() => {
      const G = h.G, p = h.player.pos; G.back = { time: G.time, weather: G.weather, flow: G.flow, wLock: G.wLock, pos: { x: e.x, z: e.z, yaw: e.yaw } };
      const ox = e.cx, oz = e.cz; this.line = e.line; this.st = e.st; this.at = e; const P = this.station(); this.place(ox, oz); this.init(); trainMats().inside.value = 1;
      const xm = Math.max(P.CX, P.OX) + 0.5, sg = { metro: true, id: 'metro', o: { label: e.st.name + '駅', metro: 1 }, group: this.g, lamps: [], ox, oz, y: Y, tint: 0, fog: [45, 240], crowd: null, bounds: [-xm, xm, -P.HL - 0.2, P.HL + 0.2], update: dt => this.update(dt), dispose: () => this.dispose() };
      this.stage = sg; for (const k of [...h.story.casts.keys()]) h.story.drop(k); h.story.stage = sg; h.enter(sg); this.spot(); h.player.camDist = 2.7; this.people = []; this.walkers = []; this.crowd(); this.title(); this.set8(); h.story.busy = false; h.ui.fade(false); h.ui.toast(e.st.name, e.line.name + '　改札を通って、階段でホームへ。', '', 5200);
      if (!G.metro) G.metro = {}; if (!G.metro[e.line.id]) { G.metro[e.line.id] = 1; setTimeout(() => h.ui.toast(e.line.name, e.line.note, 'get', 9000), 1600); }
    }, 420);
  }
  /** 改札の外に立つ。乗りかえなら、改札の中 */
  spot(inn) { const h = this.h, { ox, oz } = this.S, p = h.player, m = h.mate, z = inn ? GZ - 2.4 : CZ1 - 3.4; p.pos.set(ox, Y + CY, oz + z); p.yaw = p.camYaw = Math.PI; p.snapCam = true; m.x = ox + 0.8; m.z = oz + z + 0.4; m.y = Y + CY; this.gz = z; }
  init() { this.riding = -1; this.shift = 0; this.stn.visible = true; this.done = false; this.carry = 0;
      this.tr = [0, 1].map(i => ({ i, ...this.P.tr[i], dir: i ? -1 : 1, s: i ? 1 : -1, state: 'away', t: 9 + i * 9 + Math.random() * 3, z: 999, open: 0, ppl: [] })); /* i=0: 西側（x<0）は -z へ進む */ }
  reset(e) { const h = this.h; for (const n of [...this.people, ...this.walkers, ...this.tr.flatMap(t => t.ppl)]) h.npcs.kill(n); const { ox, oz } = this.S; this.unplace(); this.line = e.line; this.st = e.st; this.at = e; const P = this.station(), xm = Math.max(P.CX, P.OX) + 0.5; this.place(ox, oz); this.stage.bounds = [-xm, xm, -P.HL - 0.2, P.HL + 0.2]; this.init(); this.people = []; this.walkers = []; this.spot(true); this.crowd(); this.title(); this.set8(); this.stage.o.label = e.st.name + '駅'; if (h.G.back) h.G.back.pos = { x: e.x, z: e.z, yaw: e.yaw }; h.ui.toast(e.st.name, e.line.name, '', 3500); h.G.metro[e.line.id] = 1; }
  leave(e) { const h = this.h; if (h.story.busy || !this.stage) return; h.story.busy = true; h.ui.fade(true); setTimeout(() => { const G = h.G; e = e || this.at; if (G.back) { G.back.time = G.time; G.back.weather = G.weather; G.back.pos = { x: e.x, z: e.z, yaw: e.yaw }; } h.story.clear(); h.leave(); h.player.camDist = 2.2; h.ui.ride(null); h.story.busy = false; h.story.t = 0; h.ui.fade(false); h.save(); }, 420); }
  dispose() { if (this.done) return; this.done = true; trainMats().inside.value = 0; for (const n of [...this.people, ...this.walkers, ...this.tr.flatMap(t => t.ppl)]) this.h.npcs.kill(n); this.people = []; this.walkers = []; this.unplace(); Sound.setTrain(0, 0); this.stage = null; this.h.ui.ride(null); this.h.player.camDist = 2.2; }
  person(x, y, z, seed, yaw, sit) { const k = KINDS[Math.floor(hash2(seed, 3, 8) * KINDS.length)], n = this.h.npcs.cast(k, this.S.ox + x, Y + y, this.S.oz + z, seed); if (!n) return null; n.bx = x; n.bz = z; n.by = y; if (yaw !== undefined) { n.fix = yaw; n.yaw = n.tyaw = yaw; } n.sit = sit ? 1 : 0; n.rider = true; if (sit) n.y = n.fy = Y + y; return n; }
  /** ホームで待つ人、歩く人、改札のまわりの人 */
  crowd(walk = true) {
    const low = this.h.npcs.max < 80, n = low ? 6 : 13, R = Math.random, P = this.P, pz = this.riding >= 0 ? this.h.player.pos.z - this.S.oz : 0, seed = () => Math.floor(R() * 1e6), used = new Set(), near = P.doors.filter(z => Math.abs(z - pz) < 34);
    for (let i = 0; i < n; i++) { const T = P.tr[i % 2], z0 = near[Math.floor(R() * near.length)], q = R() < 0.5 ? -1 : 1, k = i % 2 + ':' + z0 + q; if (used.has(k)) continue; used.add(k); const x = T.x + T.sd * (P.hw + 1.25 + R() * 0.25), z = z0 + q * (0.8 + R() * 0.2); if (this.blocked(x, T.y, z)) continue; const a = this.person(x, T.y, z, seed(), -T.sd * Math.PI / 2 + (R() - 0.5) * 0.4, false); if (a) this.people.push(a); }
    if (!walk) return; for (const [x, z, a] of [[-P.CX + 1.15, 15.4, -Math.PI / 2], [-P.CX + 1.15, 17.3, -Math.PI / 2], [P.CX - 1.5, GZ + 2.6, Math.PI], [P.CX - 0.8, GZ + 0.5, -Math.PI / 2 - 0.3]].slice(0, low ? 2 : 4)) { const n2 = this.person(x, CY, z, seed(), a, false); if (n2) this.people.push(n2); }
    this.stroll();
  }
  blocked(x, y, z) { return this.B.fl.some(q => q.y0 <= y + 0.1 && q.y1 > y && x > q.x0 - 0.3 && x < q.x1 + 0.3 && z > Math.min(q.za, q.zb) - 0.4 && z < Math.max(q.za, q.zb) + 0.4); }
  stroll() { const low = this.h.npcs.max < 80, P = this.P, R = Math.random, N = this.h.npcs, pz = this.h.player.pos.z - this.S.oz; const add = (x, y, z0, z1) => { const z = z0 + R() * (z1 - z0), n = N.extra(KINDS[Math.floor(R() * KINDS.length)], this.S.ox + x, Y + y, this.S.oz + z, Math.floor(R() * 1e6), 1.15, this.S.oz + z0, this.S.oz + z1); if (n) this.walkers.push(n); }; for (let i = 0; i < (low ? 1 : 3); i++) { const T = P.tr[i % 2], x = T.x + T.sd * (P.hw + 1.95); if (P.pw * (P.kind === 'S' ? 1 : 0.5) > 2.2) add(x, T.y, Math.max(-P.HL + 6, pz - 45), Math.min(P.HL - 6, pz + 45)); } for (let i = 0; i < (low ? 1 : 3); i++) add([-1.9, 1.7, -2.8][i] * Math.min(1, P.CX / 8), CY, GZ + 2, CZ1 - 1.5); }
  fill(t) { const P = this.P, R0 = P.R, n = this.h.npcs.max < 80 ? 7 : 16, R = Math.random, used = new Set(), pz = this.h.player.pos.z - this.S.oz, cs = P.cars.slice().sort((a, b) => Math.abs(a - pz) - Math.abs(b - pz)), sz = this.seatZ; for (let i = 0; i < n; i++) { const c = cs[Math.min(cs.length - 1, i % 3 === 2 ? 1 + (i & 1) : 0)], q = R() < 0.5 ? -1 : 1; let a; if (i % 4) { const b = Math.floor(R() * sz.length), key = c + q + ':' + b; if (used.has(key) || Math.abs(c + sz[b]) > P.half - 1.7) continue; used.add(key); a = this.person(t.x + q * (P.hw - 0.4), t.y, c + sz[b], Math.floor(R() * 1e6), -q * Math.PI / 2, true); } else a = this.person(t.x + q * 0.5, t.y, c + R0.seats[1 + i % (R0.seats.length - 2 || 1)].z + (R() - 0.5) * 1.6, Math.floor(R() * 1e6), q * Math.PI / 2, false); if (a) t.ppl.push(a); } }
  // ───── 動かす ─────
  update(dt) {
    const h = this.h, p = h.player.pos, S = this.S, P = this.P, hw = P.hw; if (this.done) return; dt = Math.min(dt, 0.1); this.t += dt; let snd = 0, spd = 0;
    for (const t of this.tr) {
      const s = t.s, nx = this.nextOf(this.line, this.st, t.dir), mine = this.riding === t.i, inn = Math.abs(p.x - S.ox - t.x) < hw + 0.02 && Math.abs(p.y - Y - t.y) < 1.2; if (h.story.talking && (t.state === 'dwell' || t.state === 'close')) t.t = Math.max(t.t, 1.2) + dt; t.t -= dt; // 話しているあいだは、発車を待つ
      if (t.state === 'away') { t.z = 999; if (t.t <= 0) { if (this.riding >= 0 || !nx) t.t = 4; else { t.state = 'in'; t.t = t.T = 9; this.fill(t); Sound.announce(); } } }
      else if (t.state === 'in') { const k = Math.max(0, t.t / t.T); t.z = -s * (P.half * 2 + 60) * k * k; snd = Math.max(snd, 0.8); spd = Math.max(spd, k); if (t.t <= 0) { t.z = 0; this.stop(t); } }
      else if (t.state === 'dwell') { t.open = Math.min(1, t.open + dt * 0.7); t.z = 0; if (t.t <= 0 && (nx || !mine)) { t.state = 'close'; t.t = 1.8; Sound.jingle((this.line.id.length * 0.13 + this.st.no * 0.077 + t.i * 0.4) % 1); this.shut(t.i, true); const xd = (p.x - S.ox - t.x - t.sd * hw) * t.sd; if (Math.abs(p.y - Y - t.y) < 1.2 && Math.abs(p.z - S.oz) < P.half) { if (xd < 0.02) { this.riding = t.i; const mt = h.mate; mt.x = S.ox + t.x + (p.x > S.ox + t.x ? -0.3 : 0.3); mt.z = p.z + 0.6; mt.y = p.y; } else if (this.riding === t.i) this.riding = -1; if (Math.abs(xd) < 0.62) p.x = S.ox + t.x + t.sd * (hw + (this.riding === t.i ? -0.62 : 0.75)); } } }
      else if (t.state === 'close') { t.open = Math.max(0, t.open - dt * 0.7); if (t.t <= 0) { t.open = 0; if (this.riding === t.i) this.go(t); else { t.state = 'out'; t.t = t.T = 9; } } }
      else if (t.state === 'out') { const k = 1 - Math.max(0, t.t / t.T); t.z = s * (P.half * 2 + 60) * k * k; snd = Math.max(snd, 0.7); spd = Math.max(spd, k); if (t.t <= 0) { t.state = 'away'; t.t = 12 + Math.random() * 12; this.clearCar(t); } }
      else if (t.state === 'ride') { this.ride(t, dt, s); snd = 0.8; spd = t.v / 22; }
      if (mine && !inn && t.state === 'dwell') this.riding = -1; else if (!mine && inn && t.state === 'dwell') this.riding = t.i;
      const K = t.state === 'ride' ? this.k || 0 : 0, pz = p.z - S.oz; for (const n of t.ppl) { if (t.state !== 'in' && t.state !== 'out' && Math.abs(n.bz - pz) > P.R.PIT * 1.7 && P.R.n > 3) { const b = n.bz - Math.sign(n.bz - pz) * P.R.PIT * 3; if (Math.abs(b) < P.half - 1.7) { n.bz = b; n.dead || (n.z = S.oz + b + t.z); } } const d = n.bz - pz; n.x = n.hx = S.ox + t.x + (n.bx - t.x) + K * 0.5 * d * d; n.z = n.hz = S.oz + n.bz + t.z; n.hide = Math.abs(t.z) > P.half + 60; }
    }
    this.snd = snd; this.spd = Math.min(1, spd); for (const n of this.people) { n.z = n.hz = S.oz + n.bz + this.shift; n.hide = Math.abs(this.shift) > 90 || !this.stn.visible || n.by > 3 && p.y < Y + 2.2; }
    for (const n of this.walkers) n.hide = !this.stn.visible || n.fy > Y + 3 && p.y < Y + 2.2;
    // 改札を通る音、エスカレーター
    { const z = p.z - S.oz, a = this.gz; if (p.y > Y + CY - 0.6 && a !== undefined && (a - GZ) * (z - GZ) < 0 && Math.abs(z - a) < 1.5) Sound.ui('beep'); this.gz = z; const m = h.mate; for (const e of this.B.esc) for (const o of [p, m]) { const lx = o.x - S.ox - e.x, u = (o.z - S.oz - e.za) * e.dir; if (Math.abs(lx) < 0.5 && u > -0.1 && u < e.len + 0.1 && o.y > Y + e.y0 - 0.4 && this.shift === 0) o.z += e.dir * 0.5 * dt; } }
    const vis = this.stn.visible, HL = P.HL; this.stn.position.z = this.shift; this.B.up.visible = p.y > Y + 0.25 || this.riding < 0 && Math.abs(p.z - S.oz) < 34; for (const t of this.tr) { const U = this.tun[t.i].U; U.uA.value = vis ? -HL + this.shift : 1e4; U.uB.value = vis ? HL + this.shift : 1e4; U.uK.value = this.riding === t.i && t.state === 'ride' ? this.k || 0 : 0; U.uZ0.value = p.z - S.oz; this.tun[t.i].visible = this.riding < 0 || this.riding === t.i || vis; }
    this.lamps(p); this.set8(); this.hud();
  }
  /** 近くの明かりだけを、本物の光にする */
  lamps(p) { const S = this.S, L = this.stage.lamps; L.length = 0; const ride = this.riding >= 0 ? this.tr[this.riding] : null; if (ride) for (let k = -1; k <= 1; k++) L.push([S.ox + ride.x, p.y + 1.95, p.z + k * 4.5, 0xfff4e0, 0.15]); for (const [x, y, z] of this.B.lamps) { const Z = S.oz + z + this.shift; if (Math.abs(Y + y - p.y - 2) < 3 && Math.abs(Z - p.z) < 26 && this.stn.visible) L.push([S.ox + x, Y + y, Z, 0xfff2dc, ride ? 0.2 : 0.5]); } }
  stop(t) { t.state = 'dwell'; t.t = OPEN; t.open = 0; this.shut(t.i, false); Sound.ui('select'); }
  clearCar(t) { for (const n of t.ppl) this.h.npcs.kill(n); t.ppl = []; }
  go(t) { const o = this.tr[1 - t.i]; if (o.state !== 'away') { this.clearCar(o); o.state = 'away'; o.open = 0; this.shut(o.i, true); } o.t = 9; for (const n of this.walkers) this.h.npcs.kill(n); this.walkers = []; for (const n of this.people) if (n.by > 3) { this.h.npcs.kill(n); n.gone = 1; } this.people = this.people.filter(n => !n.gone); const nx = this.nextOf(this.line, this.st, t.dir), g = this.line.loop && Math.abs(nx.s - this.st.s) > this.line.path.len / 2 ? Math.hypot(nx.x - this.st.x, nx.z - this.st.z) : Math.abs(nx.s - this.st.s); t.state = 'ride'; t.nx = nx; t.D = Math.max(this.P.HL * 2 + 240, g); t.d = 0; t.v = 0; t.sw = false; this.k = 0; this.h.G.stats.ride++; }
  /** いまの線路の曲がり（車両は見たとおりに連なって曲がる） */
  bendAt(t) { const a = t.sw ? this.from : this.st, b = t.nx, L = this.line.path, s = a.s + (b.s - a.s) * t.d / t.D, A = pathAt(L, Math.max(0, s - 40), {}), B = pathAt(L, Math.min(L.len, s + 40), {}); let d = Math.atan2(B.dx, B.dz) - Math.atan2(A.dx, A.dz); while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; return Math.max(-0.006, Math.min(0.006, d / 80 * t.dir * t.s)); }
  ride(t, dt, s) {
    const fast = this.h.input.down('ShiftLeft') ? 3 : 1, left = t.D - t.d, far = this.P.HL + 75, tgt = Math.min(22 * fast, Math.sqrt(2 * 1.4 * fast * Math.max(0, left)) + 0.35); t.v += Math.max(-5 * dt * fast, Math.min(1.5 * fast * dt, tgt - t.v)); const dd = Math.min(left, t.v * dt); t.d += dd; const U = this.tun[t.i].U; U.uOff.value = (U.uOff.value + dd * s + 1200) % 1200;
    const kk = this.stn.visible || t.d < far || left < far + 90 ? 0 : this.bendAt(t); this.k = (this.k || 0) + (kk - (this.k || 0)) * Math.min(1, dt * 0.9 * fast); if (Math.abs(this.k) < 2e-5) this.k = 0;
    if (!t.sw) { this.shift = -s * t.d; if (t.d > far) this.stn.visible = false; if (t.d > far && (t.d > t.D / 2 || left < far + 40)) this.swap(t); }
    if (t.sw) { this.shift = s * (t.D - t.d); this.stn.visible = Math.abs(this.shift) < far; if (this.stn.visible) this.k = 0; }
    if (t.D - t.d < 0.05) { this.shift = 0; this.stn.visible = true; t.v = 0; t.z = 0; this.riding = t.i; this.stop(t); this.stroll(); const h = this.h, G = h.G, key = this.line.id + ':' + this.st.id; Sound.announce(); if (!G.stamps[key]) { G.stamps[key] = 1; Sound.ui('stamp'); h.ui.toast('駅のスタンプ: ' + this.st.name, this.line.name + '　' + Object.keys(G.stamps).length + ' 駅目', 'get'); } h.stamp(this.st); }
  }
  /** トンネルの中にいるあいだに、つぎの駅の形へ取りかえる。ホームの形がちがえば、乗っている人ごと線路の場所を移す */
  swap(t) {
    const h = this.h, p = h.player, m = h.mate, ox = this.S.ox, oz = this.S.oz, ux = t.x, uy = t.y; t.sw = true; this.from = this.st; this.st = t.nx; this.at = this.entrances.find(e => e.line === this.line && e.st === this.st); for (const n of this.people) h.npcs.kill(n); this.people = []; this.unplace(); const P = this.station(), xm = Math.max(P.CX, P.OX) + 0.5; this.stn.visible = false; this.place(ox, oz); this.stage.bounds = [-xm, xm, -P.HL - 0.2, P.HL + 0.2]; for (const q of this.tr) { const sd = q.sd; Object.assign(q, P.tr[q.i]); q.flip = sd !== q.sd; }
    const dx = t.x - ux, dy = t.y - uy; p.pos.x += dx; p.pos.y += dy; m.x += dx; m.y += dy; p.snapCam = true; for (const n of t.ppl) { n.bx += dx; n.by += dy; n.x += dx; n.y = n.fy = Y + n.by; } this.crowd(false); this.title(); this.stage.o.label = this.st.name + '駅'; if (h.G.back) h.G.back.pos = { x: this.at.x, z: this.at.z, yaw: this.at.yaw };
  }
  set8() { const T = this.set, P = this.P, S = this.S, pp = this.h.player.pos, pz = pp.z - S.oz; T.eye = { x: pp.x - S.ox, z: pz }; T.begin(); const hidden = pp.y > Y + CY - 0.8; for (const t of this.tr) { if (hidden || Math.abs(t.z) > P.half * 2 + 40) continue; const K = this.riding === t.i && t.state === 'ride' ? this.k || 0 : 0, n = P.R.n, at = c => { const d = c + t.z - pz; return { x: t.x + K * 0.5 * d * d, y: t.y, z: c + t.z, a: Math.atan(K * d) }; }, own = P.cars.reduce((a, c) => Math.abs(c - pz) < Math.abs(a - pz) ? c : a, 1e9); P.cars.forEach((c, k) => { const q = K && c === own ? { x: t.x, y: t.y, z: c, a: 0 } : at(c); T.put(q.x, q.y, q.z, q.a, t.open, t.sd, (k ? 0 : 1) | (k === n - 1 ? 2 : 0), k); }); const a = at(P.cars[t.s > 0 ? n - 1 : 0]), b = at(P.cars[t.s > 0 ? 0 : n - 1]), w = t.s > 0 ? 0 : Math.PI; T.ends(a, b, w + a.a, w + b.a); } T.done(); this.B.move(this.tr.map(t => t.open), this.t); }
  hud() {
    const ui = this.h.ui, r = this.riding, L = this.line, say = t => { const d = this.dest(L, this.st, t.dir); return d ? (t.i ? '2 ' : '1 ') + d + '　' + (t.state === 'dwell' || t.state === 'close' ? '停車中' : t.state === 'in' ? 'まもなく' : '') + '　' + (t.state === 'away' ? 'あと' + Math.ceil((Math.max(0, t.t) + 9) / 10) * 10 + '秒' : '各駅停車') : ''; }; this.signs.led(say(this.tr[1]), say(this.tr[0]));
    if (r >= 0) { const t = this.tr[r], nn = this.nextOf(L, this.st, t.dir), end = !nn && t.state === 'dwell', nx = t.state === 'ride' ? t.nx : nn; this.ledText(t.state === 'ride' ? (t.D - t.d < 320 ? 'まもなく' : 'つぎは') : end ? '終点です' : 'ただいま ' + this.st.name + ' / つぎは', nx, t.dir); ui.ride({ color: L.color, line: L.name, next: t.state === 'ride' ? 'つぎは ' + nx.name : this.st.name, help: t.state === 'ride' ? (t.D - t.d < 320 && t.flip ? '出口は、反対がわ。　' : '') + '{ShiftLeft}: はやおくり' : end ? '終点。ドアから降りよう' : 'ドアから降りられる' }); }
    else { const d = this.tr.map(t => { const n = this.dest(L, this.st, t.dir); return n ? n + '方面 ' + (t.state === 'dwell' || t.state === 'close' ? '停車中' : t.state === 'in' ? 'まもなく' : t.state === 'away' ? 'あと' + Math.ceil(Math.max(0, t.t) + 9) + '秒' : '発車') : ''; }).filter(Boolean).join('　'), w = this.tr.find(t => t.state === 'dwell' || t.state === 'in'); if (w) { const nx = this.nextOf(L, this.st, w.dir); if (nx) this.ledText('つぎは', nx, w.dir); } ui.ride({ color: L.color, line: L.name, next: this.st.name, help: d }); }
  }
  where() { const t = this.riding >= 0 ? this.tr[this.riding] : null; if (t && t.state === 'ride') { const a = t.sw ? this.from : this.st, b = t.nx, k = t.d / t.D; if (this.line.loop && Math.abs(a.s - b.s) > this.line.path.len / 2) return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }; const P = pathAt(this.line.path, a.s + (b.s - a.s) * k, {}); return { x: P.x, z: P.z }; } return { x: this.at.x, z: this.at.z }; }
  district() { const w = this.where(); return districtAt(w.x, w.z); }
  /** 同じ駅の、別の路線へ乗りかえる */
  change(e) { const h = this.h; h.story.busy = true; h.ui.fade(true); setTimeout(() => { this.reset(e); h.story.busy = false; h.ui.fade(false); }, 420); }
  /** 改札の外の、地上への階段 */
  exitNear(p) { return this.stage && this.riding < 0 && p.y > Y + CY - 0.6 && p.z - this.S.oz > CZ1 - 2.6 && Math.abs(p.x - this.S.ox) < 2.4; }
}
