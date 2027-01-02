// 起動: 実際の東京のデータ（地形・道・水・建物）を先に読み、それからゲーム本体を始める。
import { assetBytes, gunzip } from './asset.js';
import { readStatues } from './statues.js';
import { loadFaces } from './signs.js';
const say = t => { const e = document.getElementById('load'); if (e) e.textContent = t; };
(async () => {
  const get = async p => gunzip(await assetBytes(p));
  try {
    say('東京の地図をひろげています…');
    const [geo, bld, town, tw, twin] = await Promise.all([get('geo.bin'), get('bld.bin'), get('town.bin'), get('tower.bin').catch(() => null), /[?&]twin=1/.test(location.search) ? get('twin.bin').catch(() => null) : null, loadFaces(assetBytes).catch(e => console.warn(e)), assetBytes('statues.bin').then(readStatues).catch(e => console.warn('像', e))]);
    globalThis.KUMA_CITY = { geo, bld, town, tw, twin };
    await import('./main.js');
  } catch (e) { console.error(e); say('地図のデータを読めませんでした。ページを開きなおしてください。'); }
})();
