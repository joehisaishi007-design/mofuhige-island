// claude.ai の外（GitHub Pages など）での通信。2 台を WebRTC で直接つなぎ、net.js からは claude.ai の「room」と同じ形に見せる。
// 仲介は PeerJS の無料サーバー。そこへ送るのは、つなぐための番号と接続の情報だけで、ゲームの中身は 2 台の間だけを流れる。
import { Peer } from '../lib/peerjs.js';
const NAME = 'kuma-sanpo-v1-', MAX = 4096, BEAT = 2000, DEAD = 9000;
const fail = (code, e) => Object.assign(new Error(code), { code, cause: e });
const options = () => ({ debug: 0, ...(globalThis.KUMA_PEER || {}) });
/** 相手から来た文字。大きさと形だけをここで見て、中の値は net.js がたしかめる */
const parse = s => { if (typeof s !== 'string' || s.length > MAX) return null; try { const v = JSON.parse(s); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch (e) { return null; } };

class Room {
  constructor(name, host) { this.name = name; this.host = host; this.pres = {}; this.other = null; this.link = null; this.L = new Set(); this.E = new Set(); this.closed = false; this.me = (host ? 'a' : 'b') + Math.random().toString(36).slice(2, 12); }
  peers() { const a = [{ peer: this.me, isMe: true, sameTab: true, presence: this.pres }]; if (this.other) a.push({ peer: this.other.id, isMe: false, sameTab: false, presence: this.other.p }); return a; }
  onPeers(f, err) { this.L.add(f); if (err) this.E.add(err); return () => { this.L.delete(f); this.E.delete(err); }; }
  connected() { return !this.closed; }
  fire() { for (const f of [...this.L]) f({ peers: this.peers() }); }
  async presence(o) { const n = { ...this.pres, ...o }; for (const k in n) if (n[k] === null) delete n[k]; this.pres = n; this.flush(); }
  /** いちばん新しい状態だけを送る。回線がつまっている間は、ためずに待つ */
  flush() {
    const c = this.link; if (!c || !c.open) return; const d = c.dataChannel; if (d && d.bufferedAmount > 16384) { if (!this.wait) this.wait = setTimeout(() => { this.wait = 0; this.flush(); }, 60); return; }
    try { c.send(JSON.stringify({ id: this.me, p: this.pres })); this.sent = performance.now(); } catch (e) { /* 切れたときは close が知らせる */ }
  }
  use(c) {
    const old = this.link; this.link = c; if (old && old !== c) old.close(); this.heard = performance.now();
    c.on('data', s => { if (this.link !== c) return; const v = parse(s); if (!v) return; this.heard = performance.now(); if (v.full) { this.full = true; return; } if (typeof v.id !== 'string' || v.id.length > 40 || !v.p || typeof v.p !== 'object' || v.id === this.me) return; this.other = { id: v.id, p: v.p }; this.fire(); });
    const gone = () => { if (this.link !== c) return; this.link = null; if (this.other) { this.other = null; this.fire(); } if (!this.host) this.again(); };
    c.on('close', gone); c.on('error', gone); if (c.open) this.flush(); else c.on('open', () => this.flush());
  }
  dial() { return this.P.connect(NAME + this.name, { reliable: true, serialization: 'raw' }); }
  /** 入った側は、切れたらつなぎ直す */
  again() { if (this.closed || this.host || this.re) return; this.re = setTimeout(() => { this.re = 0; if (this.closed || this.link) return; if (this.P.disconnected) { this.again(); return; } const c = this.dial(); if (!c) { this.again(); return; } this.use(c); setTimeout(() => { if (this.link === c && !c.open) { this.link = null; c.close(); this.again(); } }, 5000); }, 1200); }
  start() {
    return new Promise((ok, ng) => {
      let done = false; const P = this.P = this.host ? new Peer(NAME + this.name, options()) : new Peer(options()), stop = (code, e) => { if (done) return; done = true; clearTimeout(t); this.leave(); ng(fail(code, e)); }, t = setTimeout(() => stop(this.up ? 'no_room' : 'offline'), 22000), yes = () => { if (done) return; done = true; clearTimeout(t); ok(this); };
      P.on('open', () => { this.up = true; if (this.host) { yes(); return; } if (done) return; const c = this.dial(); this.use(c); const off = this.onPeers(() => { off(); yes(); }); const w = setInterval(() => { if (done) clearInterval(w); else if (this.full) { clearInterval(w); stop('full'); } }, 100); });
      P.on('connection', c => {
        if (!this.host) { c.close(); return; }
        if (this.link && this.link.open && this.other && performance.now() - this.heard < 5000) { c.on('open', () => { try { c.send('{"full":1}'); } catch (e) { /* */ } setTimeout(() => c.close(), 1500); }); return; } // 3 人目は入れない
        this.use(c);
      });
      P.on('disconnected', () => { if (!this.closed) setTimeout(() => { if (!this.closed && !P.destroyed && P.disconnected) P.reconnect(); }, 3000); }); // 仲介だけが切れても、2 台の間はつながったまま
      P.on('error', e => { const k = e && e.type; if (k === 'unavailable-id') { if (!done) stop('taken', e); } else if (k === 'peer-unavailable') { if (!done) stop('no_room', e); else { const c = this.link; if (c && !c.open) { this.link = null; c.close(); } this.again(); } } else if (!done) stop(k === 'browser-incompatible' ? 'unsupported' : 'offline', e); });
      this.beat = setInterval(() => { const now = performance.now(), c = this.link; if (!c || !c.open) return; if (now - (this.sent || 0) > BEAT) this.flush(); if (now - this.heard > DEAD) c.close(); }, 1000);
      this.bye = () => this.leave(); addEventListener('pagehide', this.bye);
    });
  }
  async leave() { if (this.closed) return; this.closed = true; clearInterval(this.beat); clearTimeout(this.re); clearTimeout(this.wait); removeEventListener('pagehide', this.bye); this.link = this.other = null; this.L.clear(); this.E.clear(); try { this.P.destroy(); } catch (e) { /* */ } }
}
/** claude.use('room') の代わり。部屋の一覧は出さない（番号を知っている人だけが入れる） */
export const p2p = { direct: true, peers: () => [], onPeers: () => () => { }, presence: async () => { }, connected: () => true, join: (name, host) => { if (typeof RTCPeerConnection === 'undefined') return Promise.reject(fail('unsupported')); return new Room(name, host).start(); } };
