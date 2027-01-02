// ゲームの状態と保存
export const G = {
  v: 1, time: 8.2, day: 1, weather: 'clear', wT: 240, flow: 1, wLock: false,
  coins: 2000, energy: 80, nuis: 0,
  codex: {}, metro: {}, roads: {}, dist: {}, stamps: {}, foods: {}, gacha: {}, pins: [], cars: null, car: 0, gifts: [], view: 0, shops: {}, tastes: {}, goshuin: {}, bag: [],
  story: 0, cases: {}, people: {}, cur: null, back: null, active: 0, dev: true, names: ['くまきち', 'こぐま'],
  pos: null, stats: { walk: 0, broken: 0, ride: 0, talk: 0 },
  quality: 'mid', lite: false, smooth: true, vol: 0.8, lum: 0.5, grade: 1, blur: 1, started: false, play: 0, inn: 0,
};
/** 通信の間だけ名前とくまが変わる。もとの値をここに置き、記録にはこちらを書く */
export const KEEP = { names: null, active: null };
/** 文章の中の {KeyE} などを、いま使っている機器の呼び名に置きかえる（main.js で差しこむ） */
/** 記録にそえるもの（いまの場所、昔の町にいるか、など）。main.js で差しこむ */
export const EXTRA = { f: () => ({}) };
const FRESH = JSON.stringify(G);
/** 遊びの中身だけを、はじめの状態にもどす。画質・音量・明るさはそのまま */
export function freshGame() { const d = JSON.parse(FRESH); G.pins = []; for (const k of ['quality', 'lite', 'smooth', 'vol', 'lum', 'grade', 'blur', 'names']) delete d[k]; Object.assign(G, d); }
export const KT = { f: s => String(s) };
const KEY = 'kuma-tokyo-save-1';
export function saveData() {
  const x = EXTRA.f();
  const b = G.back || G; // 昔の町にいるあいだは、もとの時刻と場所を残す
  return { v: 1, geo: 2, time: b.time, day: G.day, weather: b.weather, flow: b.flow, wLock: b.wLock, cases: G.cases, people: G.people, cur: G.cur, coins: G.coins, energy: G.energy, codex: G.codex, metro: G.metro, roads: G.roads, dist: G.dist, stamps: G.stamps, foods: G.foods, gacha: G.gacha, shops: G.shops, tastes: G.tastes, goshuin: G.goshuin, bag: G.bag, story: G.story, active: KEEP.active ?? G.active, dev: G.dev, names: KEEP.names || G.names, pos: b.pos, stats: G.stats, quality: G.quality, lite: G.lite, smooth: G.smooth, lum: G.lum, grade: G.grade, blur: G.blur, nav: G.nav, map: G.map, pins: G.pins, cars: G.cars, car: G.car, gifts: G.gifts, view: G.view, vol: G.vol, started: G.started, play: G.play, ...x };
}
export function applyData(d) {
  if (!d || d.v !== 1) return false;
  G.cars = null; G.gifts = []; G.car = 0; for (const k of Object.keys(d)) if (k in G && d[k] !== undefined && d[k] !== null) G[k] = d[k];
  if (d.geo !== 2) { G.pos = null; } // 町を実寸にする前の記録は、場所だけ引きつがない
  return true;
}
// 手動の 3 つの枠。0 は自動の記録
export const SLOTS = 3;
const slotKey = i => i ? 'kuma-tokyo-slot-' + i : KEY;
export function readSlot(i) { try { const d = JSON.parse(localStorage.getItem(slotKey(i))); return d && d.v === 1 ? d : null; } catch (e) { return null; } }
export function writeSlot(i, d) { try { localStorage.setItem(slotKey(i), JSON.stringify(d)); return true; } catch (e) { return false; } }
export function delSlot(i) { try { localStorage.removeItem(slotKey(i)); } catch (e) { /* 無視 */ } }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(saveData())); } catch (e) { /* 保存できなくても遊べる */ } }
export function load() { try { const s = localStorage.getItem(KEY); return s ? applyData(JSON.parse(s)) : false; } catch (e) { return false; } }
export function wipe() { try { localStorage.removeItem(KEY); } catch (e) { /* 無視 */ } }
