// 町の小さな店。名前はすべて作り話。同じ業種が並んでも、同じ看板ばかりにならないように、業種ごとに何軒か用意する。
// 業種|名前|店先の形|地の色|字の色|のれん・帯の色|看板の作り|書体|添え書き|しるし
import { BRANDS, brandOf } from './brands.js';
const T = `
ramen|麺処 くま松|noren|#23211f|#f2e6c8|#23211f|dark|boku|煮干しそば|bowl
ramen|らーめん 子熊亭|noren|#c22f22|#fff3d0|#b3261e|paint|dela|みそ ・ しょうゆ|bowl
ramen|塩そば つきのわ|noren|#f2efe6|#1f3a5a|#dfe8ee|wood|ship|淡麗 塩そば|bowl
ramen|背脂中華 熊八|noren|#f0c419|#1c1a17|#c22f22|lamp|regg|大盛 無料|bowl
izakaya|酒と肴 くまがい|noren|#e6dcc4|#2a2119|#2f4a3a|wood|syuku|旬の魚 ・ 地酒|lantern
izakaya|居酒屋 森のくま|noren|#2d3a2a|#f0e2b6|#4a5a3a|dark|pott|炉ばた焼|lantern
izakaya|立ち飲み こぐまや|open|#b3261e|#fff0cc||paint|regg|一杯 三百円から|lantern
izakaya|おでん 熊福|noren|#f1ead6|#6a2a1a|#6a2a1a|wood|boku|おでん ・ 燗酒|lantern
izakaya|海鮮酒場 くま丸|noren|#1b4a7a|#ffffff|#1b4a7a|lamp|dela|毎日 市場直送|fish
izakaya|炭火 くま蔵|noren|#1c1916|#e8b860|#5a1f18|dark|syuku|個室 ・ 宴会承ります|lantern
izakaya|小料理 はつ熊|noren|#efe8da|#4a2a4a|#5b2a5a|wood|ship|おばんざい|seal
yakitori|串やき くまきち|noren|#7a1f18|#ffe6a8|#7a1f18|paint|dela|もつ焼 ・ 煮込み|bird
yakitori|鳥料理 熊の巣|noren|#e9dfc8|#3a2616|#3b4a7a|wood|syuku|水炊き ・ 焼鳥|bird
soba|そば処 くま庵|noren|#f0ead8|#23201c|#2c3b5a|wood|syuku|出前 迅速|leaf
soba|生そば 熊見屋|noren|#4a3524|#f3e4bc|#e8dfc8|dark|boku|天せいろ ・ 鴨南蛮|leaf
udon|うどん くまひこ|noren|#f4eee0|#1f3f6a|#1f3f6a|wood|boku|手打ち 釜あげ|bowl
sushi|鮨 くまもと亭|noren|#1f1c1a|#eadfc0|#eee6d2|dark|ship||seal
sushi|寿司処 熊しげ|noren|#f3ecdc|#8a1c1c|#24406a|wood|boku|にぎり ・ ちらし|seal
sushi|立喰い鮨 くまの手|noren|#1f4f8a|#ffffff|#1f4f8a|lamp|regg|一貫から|fish
unagi|鰻 くま川|noren|#efe6cc|#3a2412|#4a2f1c|wood|boku|江戸焼 創業百年|seal
tempura|天婦羅 小熊|noren|#2a2a30|#f0e0b0|#2f3f5a|dark|syuku|揚げたて 天丼|seal
monja|鉄板焼 くまジュウ|noren|#23211f|#ffb040|#b3261e|lamp|dela|お好み ・ もんじゃ|paw
korean|焼肉・韓国 ソウルくま|bright|#1c6a4a|#fff2b0|#e03a3a|lamp|rock|サムギョプサル|meat
korean|チゲの店 くまモニ|bright|#f2a03a|#5a1a10|#c8302a|lamp|pott|家庭の味|bowl
curry|インド料理 ガネくま|glass|#e07a1c|#fff6d8||lamp|kais|INDIAN CURRY & NAAN|bowl
curry|アジア食堂 くまトラ|glass|#1f7a6a|#ffe9a0||paint|rock|タイ ・ ベトナム|leaf
curry|カレーの くまボナ|glass|#7a4a1c|#ffe2a0||wood|pott|二日目のカレー|bowl
chuka|中国料理 熊来軒|bright|#c0201c|#ffe24a|#ffe24a|lamp|dela|麺 ・ 飯 ・ 点心|bowl
chuka|町中華 くま龍|noren|#f0d040|#c0201c|#c0201c|paint|regg|出前いたします|bowl
chuka|台湾小館 くま包|glass|#7a1f2a|#f4dca0||lamp|kais|小籠包 ・ 魯肉飯|bowl
kissaten|喫茶 くまノア|glass|#5a3420|#f6e3b8||metal|kais|珈琲とトースト|cup
kissaten|珈琲館 森熊|glass|#24382c|#e8d8a8||dark|antq|自家焙煎|cup
kissaten|喫茶室 ルくま|glass|#6a1f2a|#f3dcae||neon|playf|SINCE 1964|cup
cafe|くまの木 COFFEE|glass|#efeae0|#33281e||wood|bebas|COFFEE & BAKE|cup
cafe|cafe 小さなくま|glass|#c8d8d0|#24443a||metal|playf|lunch & cake|cup
cafe|Honey Bear Stand|glass|#f2c640|#2c2418||lamp|bebas|LATTE ・ HONEY|honey
bakery|ブーランジェリー ウルス|glass|#1f3f6a|#ffffff||metal|playf|BOULANGERIE|bread
bakery|くまパン|glass|#fbf3dc|#a8582a||paint|pott|食パン ・ あんぱん|bread
wagashi|和菓子 くま寅|noren|#3a4a34|#f0e6c8|#3a4a34|dark|ship|どら焼 ・ 羊羹|seal
barber|ヘアサロン ベアリー|glass|#f6f2ea|#2a2a2a||metal|playf|hair salon|sciss
barber|美容室 くまげ|glass|#e8c8c8|#5a2a3a||lamp|kais|カット ・ カラー|sciss
barber|HAIR  KUMA|glass|#1c1c1e|#ffffff||metal|bebas|CUT & SPA|sciss
barber|まつげ・ネイル こぐま|glass|#f8dce4|#8a3a5a||lamp|zen|完全予約制|star
clinic|くま内科 クリニック|glass|#f4f8fa|#1f5f9a||lamp|zen|内科 ・ 小児科|tooth
clinic|くまの子 歯科|glass|#eef6f0|#2a8a6a||lamp|mplus|歯科 ・ 矯正|tooth
clinic|接骨院 くまのて|glass|#2a7a4a|#ffffff||lamp|dela|交通事故 ・ 腰痛|paw
clinic|はり・きゅう 熊仙|glass|#f0ead8|#4a3a2a||wood|syuku|鍼灸院|seal
bar|BAR  くまの隠れ家|door|#2a1a14|#e8b868||dark|playf|WHISKY|moon
bar|酒場 ムーンベア|door|#141c30|#ffe08a||neon|rock|BEER & MUSIC|moon
bar|ワイン食堂 ウルソ|glass|#5a1626|#f6e6c4||metal|playf|VINO|moon
bar|JAZZ  くまと夜|door|#101014|#7ac8ff||neon|bebas|LIVE EVERY NIGHT|note
bar|クラフトビール 熊工房|glass|#c8801c|#231a10||paint|bebas|TAP ROOM|star
snack|スナック くま美|door|#6a1f4a|#ffd0e8||neon|kais|カラオケ|moon
snack|クラブ 花熊|door|#24143a|#e8c0ff||neon|ship|会員制|moon
fashion|洋服の くまだ|bright|#c03a3a|#ffffff|#ffffff|lamp|mplus|婦人服 ・ 紳士服|star
fashion|boutique ourson|glass|#f0e6ea|#3a2a34||lux|playf||
fashion|KUMA  TAILOR|glass|#1f2a3a|#e6d6a8||metal|playf|ORDER SUITS|star
fashion|靴とかばん 熊革堂|glass|#5a3a22|#f2deb0||wood|antq|LEATHER|seal
fashion|くまスポット|glass|#f7f7f2|#e0482a||lamp|bebas|SELECT SHOP|paw
fashion|めがねの くまだ|glass|#ffffff|#1a4fa0||lamp|zen|メガネ ・ 補聴器|star
luxury|宝石・時計 熊光|glass|#2a2a34|#e6d090||lux|ship|JEWELRY|star
yaoya|くまスーパー|bright|#e8412a|#ffffff|#2f8a3a|lamp|dela|毎日 特売|leaf
yaoya|食品館 ベアフーズ|bright|#2f8a3a|#ffffff|#f2c640|lamp|mplus|新鮮 ・ 安心|leaf
rice|酒のくまや|open|#24406a|#ffffff||paint|dela|ビール ・ 日本酒 ・ ワイン|seal
variety|暮らしの くま堂|glass|#efe8da|#4a4a3a||wood|zen|うつわ ・ 雑貨|leaf
variety|金物・日用品 熊金|open|#f0d85a|#1f3f7a||paint|regg|合カギ ・ 工具|bolt
flower|花屋 ミモザとくま|open|#f7f0d8|#6a7a2a||metal|kais|bouquet|flower
hobby|おもちゃの くまランド|bright|#2a8ad0|#ffe24a|#e8412a|lamp|pott|ゲーム ・ カード|star
fudosan|くま住宅販売|glass|#1f5fae|#ffffff||lamp|dela|売買 ・ 仲介|house
teishoku|めし処 くまだ|noren|#2a241e|#f2e2b8|#f2ead6|dark|boku|まんぷく 日替り|bowl
teishoku|キッチン くまさん|glass|#f2c23a|#6a2a14||paint|pott|フライ ・ カレー|bowl
teishoku|おかずや 熊子|noren|#e8efe0|#2f5a34|#2f5a34|wood|ship|おそうざい ・ 弁当|leaf
teishoku|大盛食堂 ひぐま軒|bright|#1f5fa8|#ffe24a|#ffffff|lamp|regg|肉 ・ 魚 ・ めし|bowl
yoshoku|ビストロ グリズリー|glass|#24303c|#f0dcae||metal|playf|BISTRO|leaf
yoshoku|グリル 熊や|glass|#5a1f1a|#f6e2b0||dark|kais|ビーフシチュー|meat
yoshoku|スペイン バル オソ|glass|#c8501c|#fff0c8||paint|rock|TAPAS|star
yoshoku|スパゲッティ くまトーネ|glass|#f6efe0|#a8281c||lamp|kais|PASTA ・ PIZZA|bowl
yakiniku|炭火焼肉 熊牛|noren|#7a1814|#ffd878|#7a1814|paint|dela|和牛 一頭買い|meat
yakiniku|ホルモン くま坊|bright|#f0b01c|#1c1814|#c8201c|lamp|regg|七輪|meat
yakiniku|焼肉ダイニング 熊苑|glass|#17171a|#e8c890||lux|ship|個室|meat
hotel|旅の宿 くまステイ|glass|#e8eef0|#2a4a5a||lamp|zen|HOTEL & HOSTEL|bed
hotel|ホテル 月のくま|glass|#3a2a4a|#ffe0a0||neon|kais|休憩 ・ 宿泊|moon
hotel|グランド くまホテル|glass|#efe6d2|#5a4020||metal|ship|GRAND HOTEL|bed
hotel|ホテル ウルス|glass|#23303a|#e8d8a8||metal|playf|HOTEL URS|bed
laundry|クリーニング くま舎|bright|#f7fbfd|#1f6ab0|#1f6ab0|lamp|mplus|ワイシャツ 即日|drop`;
export const LOCALS = T.trim().split('\n').map(l => { const [cat, name, type, bg, fg, band, mk, face, sub, icon] = l.split('|'); return { cat, name, type, bg, fg, ...(band ? type === 'noren' ? { noren: band } : { stripe: band } : {}), ...(name.includes('住宅') ? { flyers: true } : {}), sign: [mk, face, sub, icon] }; });

/** 定食・洋食・焼肉の店は、同じ業種の食堂の品書きを使う */
for (const l of LOCALS) { const o = BRANDS.filter(b => b.own && b.cat === l.cat); if (o.length) brandOf[l.name] = o[l.name.length % o.length]; }
