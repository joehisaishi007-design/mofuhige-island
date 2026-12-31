"use strict";
/* 島の人の ひとこと: 天気・時間・おとも・ともだち・お正月に あわせて 話してくれる */
const Chat = {
  last: [],
  pool(t) {
    const g = Game, S = g.S, h0 = g.hour, L = [], m = Mate.me && Mate.me.root.visible && Mate.st().on, nm = m && Mate.name(m), sp = ISLE_LIFE[t.isle] && ISLE_LIFE[t.isle].spec, fr = Net.list().find(o => !o.bot && o.near < 9);
    if (Wx.ty === 2) L.push("よく ふるねえ。傘、かわいいね!", "雨の日は 魚が 元気なんだ。つりを するなら いまだよ。", "雨の 音って、きいていると ねむくなるなあ。", "水たまりに うつる 空も、なかなか いいものだよ。");
    if (Wx.ty === 3) L.push("雪だ、雪だ! ゆきだるま、もう つくった?", "ふう、息が まっしろ。あったかい ものが 食べたいね。", "雪の つぶって、ひとつずつ かたちが ちがうんだって。");
    if (Wx.ty === 1) L.push("くもの かたちが、ちょっと おだんごに 見えない?", "すずしくて、あるくのに ちょうどいいね。"); if (Wx.bt > 5) L.push("見て、にじ! きょうは いいことが あるよ。");
    if (h0 < 8) L.push("おはよう! 早起きだね。", "朝の 空気は おいしいなあ。"); else if (h0 >= 17 && h0 < 19) L.push("夕やけが きれいな 時間だね。", "そろそろ ばんごはんの においが してきたよ。", "海辺の ベンチは もう 行った? 夕日が とっても きれいなんだ。"); else if (h0 >= 20 || h0 < 4) L.push("こんばんは。夜の 島も すてきでしょう。", "夜に しか 会えない 虫や 魚も いるんだよ。", "ねむくなったら、むりしないで ねてね。");
    if (m) { const b = Mate.bond(m); L.push(`わあ、${nm}を つれているんだね! なでても いい?`, `${nm}と {p}、とっても なかよしに 見えるよ。`); if (b > 2) L.push(`${nm}の 目、キラキラしてる。{p}が だいすきなんだね。`); if (Mate.st().set[m]) L.push(`その かがやき… もしかして ${nm}シリーズを ぜんぶ そろえたの!? すごい!`); }
    if (fr) L.push(`${fr.name}と いっしょなんだね。ふたりの 笑い声、むこうまで きこえたよ。`, "ともだちと 歩く 島は、いつもの ばい たのしいよね。"); if (NewYear.on()) L.push("あけまして おめでとう! ことしも よろしくね。", "おみくじは もう 引いた? わたしは 小吉だったよ。"); if (g.S.acc && /^ma_/.test(S.acc.wear || "")) L.push("その かぶりもの、にあってる! どこで 手に入れたの?");
    if (sp && ITEMS[sp[0]]) L.push(`この島に 来たら「${ITEMS[sp[0]].name}」は わすれずにね。`); if (Race.st().n && Race.st().c > 0) L.push(`うんどう会で「${Race.C[Race.st().c][0]}」に 出ているって、きいたよ!`); return L;
  },
};
{
  wrapFn(Game, "talkFolk", async function (f, [t]) { if (!t || !Array.isArray(t.say) || Math.random() > 0.6) return f(); const L = Chat.pool(t).filter(x => !Chat.last.includes(x)); if (!L.length) return f(); const s = L[Math.floor(Math.random() * L.length)], s0 = t.say, l0 = t.ln; Chat.last = [s, ...Chat.last].slice(0, 7); t.say = [s]; t.ln = -1; if (/なでて|おとも|目、|かがやき/.test(s) && Mate.me) setTimeout(() => Mate.me && Mate.love(Mate.me, 1.6), 900); try { return await f(); } finally { t.say = s0; t.ln = l0; } });
}
