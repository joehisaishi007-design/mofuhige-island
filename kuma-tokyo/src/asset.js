// 画像や形のデータの読みこみ。1 ファイル版では、ページの中に入れたデータ（KUMA_ASSETS）から読む。
const inl = () => globalThis.KUMA_ASSETS;
const b64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
export async function assetBytes(path) {
  const k = inl(); if (k) return b64(k[path]).buffer;
  const r = await fetch('./assets/' + path); if (!r.ok) throw new Error(path + ' ' + r.status); return r.arrayBuffer();
}
export async function assetImage(path) {
  const k = inl(), img = new Image(); img.decoding = 'async';
  img.src = k ? 'data:image/webp;base64,' + k[path] : './assets/' + path; await img.decode(); return img;
}
export async function gunzip(buf) { const h = new Uint8Array(buf, 0, 2); if (h[0] !== 31 || h[1] !== 139) return buf; return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
