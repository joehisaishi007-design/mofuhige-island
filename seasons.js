"use strict";
/* しゅんの もの: 端末の カレンダーの月で、島ごとの 本物の 旬が かわる */
// [id, 名前, 島, 月, ねだん, かたち, 色1, 色2, せつめい]
const SHUN_CROPS = [
  ["sh_goya", "ゴーヤー", "home", [5, 6, 7, 8, 9], 90, "long", 0x4f9a3f, 0x2f7a2c, "沖縄の 夏の 元気のもと。にがうまい。"],
  ["sh_mozuku", "もずく", "home", [4, 5, 6], 120, "leafy", 0x5a4630, 0x7a6444, "沖縄の 春の 海で とれる。つるつる。"],
  ["sh_dragon", "ドラゴンフルーツ", "home", [7, 8, 9, 10, 11], 160, "round", 0xd8457e, 0x7fb04a, "夏から 秋の 南国フルーツ。"],
  ["sh_shimanin", "島にんじん", "home", [11, 12, 1, 2], 110, "root", 0xf0b83c, 0x5aa04a, "沖縄の 冬の 黄色い にんじん。"],
  ["sh_tankan", "タンカン", "home", [1, 2], 170, "round", 0xf08a24, 0x3f8a3a, "沖縄の 冬の あまい みかん。"],
  ["sh_rakkyo", "島らっきょう", "home", [2, 3, 4, 5], 130, "bunch", 0xf6efe4, 0x6fae52, "ぴりっと からい 春の味。"],
  ["sh_takenoko", "京たけのこ", "kyoto", [3, 4, 5], 220, "shoot", 0xb8874e, 0x7a5230, "京都の 春。朝ほりが いちばん。"],
  ["sh_kamonasu", "賀茂なす", "kyoto", [6, 7, 8, 9], 190, "round", 0x4a2a63, 0x4f7a3a, "まんまるの 京やさい。でんがくで。"],
  ["sh_matsutake", "まつたけ", "kyoto", [9, 10, 11], 1300, "mush", 0x9a6a42, 0xe8d2ae, "秋の 山の 王さま。めったに 見つからない。"],
  ["sh_shogoin", "聖護院かぶ", "kyoto", [11, 12, 1, 2], 170, "round", 0xf8f4ea, 0x5f9c4a, "千枚づけに なる 大きな かぶ。"],
  ["sh_mizunasu", "泉州 水なす", "osaka", [5, 6, 7, 8, 9], 170, "round", 0x5a3a86, 0x5f8a44, "しぼると 水が でる 大阪の なす。"],
  ["sh_wakagobo", "若ごぼう", "osaka", [1, 2, 3], 180, "bunch", 0xc79a63, 0x64a24c, "八尾の 春を つげる 葉ごぼう。"],
  ["sh_kozumi", "木積の たけのこ", "osaka", [3, 4, 5], 230, "shoot", 0xd9b377, 0x9a7040, "貝塚の 白い 朝ほり たけのこ。"],
  ["sh_budo", "デラウェア", "osaka", [6, 7, 8], 210, "cluster", 0x8a3f78, 0x5f8a44, "大阪は ぶどうの 名産地。"],
  ["sh_tennoji", "天王寺かぶら", "osaka", [10, 11, 12, 1], 150, "round", 0xf6f0e4, 0x4f8c42, "なにわの 伝統やさい。"],
  ["sh_udo", "東京うど", "tokyo", [2, 3, 4], 230, "bunch", 0xf4efe2, 0xcfe0b0, "地下の むろで 育つ 白い やさい。"],
  ["sh_ashitaba", "あしたば", "tokyo", [3, 4, 5], 150, "leafy", 0x5a9a3f, 0x7ab850, "伊豆の島の 葉。きょう つんでも あした 芽がでる。"],
  ["sh_yanaka", "谷中しょうが", "tokyo", [6, 7, 8], 160, "bunch", 0xf2d9b6, 0xe0708a, "江戸っ子の 夏の おつまみ。"],
  ["sh_nashi", "多摩の なし", "tokyo", [8, 9, 10], 220, "round", 0xd9b85a, 0x6a4a2a, "みずみずしい 秋の くだもの。"],
  ["sh_senju", "千住ねぎ", "tokyo", [11, 12, 1, 2], 150, "bunch", 0xf8f6ec, 0x3f8a44, "なべに ぴったりの 太い ねぎ。"],
  ["sh_hokuasp", "グリーンアスパラ", "hokkaido", [5, 6], 240, "bunch", 0x6fae4c, 0x4a8a3c, "雪どけの 大地の めぐみ。"],
  ["sh_haskap", "ハスカップ", "hokkaido", [6, 7], 330, "cluster", 0x3f3f86, 0x6a9a54, "すっぱい 北の ベリー。"],
  ["sh_tokibi", "とうきび", "hokkaido", [7, 8, 9], 170, "corn", 0xf6cf45, 0x6fae4c, "北海道では とうもろこしを こう よぶ。"],
  ["sh_shinjaga", "新じゃが", "hokkaido", [8, 9, 10], 120, "round", 0xd9b377, 0xa9824c, "ほくほく ほりたて。"],
  ["sh_yurine", "ゆり根", "hokkaido", [11, 12, 1], 420, "layer", 0xfaf6ea, 0xe8dfc8, "お正月の ごちそう。"],
  ["sh_ettou", "雪の下キャベツ", "hokkaido", [1, 2, 3, 4], 150, "layer", 0x8cc06a, 0xd8ecb8, "雪の下で あまくなる。"],
  ["sh_artich", "アーティチョーク", "paris", [5, 6, 7, 8, 9], 200, "layer", 0x7a9a5e, 0x5a7a4a, "花の つぼみを 食べる。"],
  ["sh_mirabel", "ミラベル", "paris", [8, 9], 360, "cluster", 0xf0c24a, 0x7aa04c, "ロレーヌの 黄色い 小さな プラム。"],
  ["sh_cepe", "セープだけ", "paris", [9, 10, 11], 820, "mush", 0x8a5a34, 0xf2e3c4, "森の かおりの きのこ。"],
  ["sh_truffe", "黒トリュフ", "paris", [12, 1, 2, 3], 2400, "lump", 0x2e2622, 0x5a4a40, "「黒い ダイヤ」。犬が さがす。"],
  ["sh_gariguette", "ガリゲットいちご", "paris", [3, 4, 5, 6], 300, "berry", 0xd8322e, 0x5aa04a, "フランスの 春の 細長い いちご。"],
  ["sh_asperge", "ホワイトアスパラガス", "dutch", [4, 5, 6], 780, "bunch", 0xfaf3e2, 0xeadfc6, "オランダや ドイツの 春の「白い 黄金」。6月24日ごろまで。"],
  ["sh_blauwe", "ブルーベリー", "dutch", [7, 8, 9], 220, "cluster", 0x4a5fa6, 0x6a9a54, "オランダの 夏の ベリー。"],
  ["sh_spruit", "芽キャベツ", "dutch", [10, 11, 12, 1, 2, 3], 160, "cluster", 0x7cb255, 0x5a8a3c, "霜に あたると あまい。"],
  ["sh_boerenkool", "ちりめんケール", "dutch", [11, 12, 1, 2], 140, "leafy", 0x3f7a44, 0x5a9a58, "スタンポットに かかせない。"],
  ["sh_baerlauch", "くまの にらねぎ", "germany", [3, 4, 5], 170, "leafy", 0x4f9a3f, 0x8ac860, "ドイツ語で「くまの ねぎ」。冬ねむから 起きた くまが 食べるんだって。"],
  ["sh_rhabarber", "ルバーブ", "germany", [4, 5, 6], 190, "bunch", 0xd8506a, 0x6fae4c, "すっぱい 赤い くき。ケーキに ぴったり。"],
  ["sh_pfiffer", "アンズだけ", "germany", [6, 7, 8, 9], 620, "mush", 0xf0a830, 0xf6d88a, "もみの森の 黄金の きのこ。"],
  ["sh_zwetsch", "ツヴェチュゲ", "germany", [8, 9, 10], 210, "cluster", 0x5a3a7a, 0x6a9a4a, "秋の 細長い むらさきの プラム。"],
  ["sh_feldsalat", "フェルトザラート", "germany", [10, 11, 12, 1, 2, 3], 150, "leafy", 0x3f8a3a, 0x6fae52, "雪の下でも 育つ 冬の サラダ。"],
  ["sh_molokhia", "モロヘイヤ", "egypt", [5, 6, 7, 8, 9], 140, "leafy", 0x4a8a3a, 0x6aa850, "王さまの やさい。ねばねば。"],
  ["sh_zakuro", "ざくろ", "egypt", [9, 10, 11], 260, "round", 0xc03a34, 0xe8a04a, "つぶつぶ ルビーの 実。"],
  ["sh_egichigo", "ナイルの いちご", "egypt", [12, 1, 2, 3, 4], 230, "berry", 0xd8322e, 0x5aa04a, "エジプトは 冬に いちごが とれる。"],
  ["sh_chanchin", "チャンチンの 新芽", "china", [3, 4], 380, "leafy", 0x8a3f3a, 0x6a9a4a, "春だけの かおりの 芽。"],
  ["sh_biwa", "ビワ", "china", [5, 6], 260, "cluster", 0xf0a83c, 0x5f8a44, "蘇州の 初夏の くだもの。"],
  ["sh_lychee", "ライチ", "china", [6, 7], 340, "cluster", 0xc84a4a, 0x5f8a44, "楊貴妃が あいした くだもの。"],
  ["sh_hasunomi", "ハスの実", "china", [8, 9], 210, "lump", 0x7aa85a, 0xe8e0b0, "ハスの花の あとに できる。"],
  ["sh_shanghai", "上海がに", "china", [10, 11], 1500, "crab", 0xa8562e, 0xe0b070, "「九月は めす、十月は おす」。秋の ごちそう。"],
  ["sh_fuyujun", "冬たけのこ", "china", [12, 1, 2], 320, "shoot", 0xc79a5a, 0x8a6238, "土の中で ほりだす 冬の 味。"],
  ["sh_beriozka", "白樺の 樹液", "russia", [3, 4], 340, "bottle", 0xe8f2ee, 0xc79a63, "雪どけの ころ だけ とれる。"],
  ["sh_ukrop", "ディルの たば", "russia", [5, 6], 130, "leafy", 0x5a9a4a, 0x7ab860, "ダーチャの 庭の かおり。"],
  ["sh_kurosuguri", "くろすぐり", "russia", [7, 8], 260, "cluster", 0x2f2440, 0x5f8a44, "ジャムに すると さいこう。"],
  ["sh_anzutake", "あんずたけ", "russia", [8, 9], 480, "mush", 0xf0a830, 0xf6cf7a, "きのこがりは 国民的 たのしみ。"],
  ["sh_klukva", "クランベリー(北)", "russia", [10, 11], 280, "cluster", 0xb8262e, 0x5f8a44, "初雪の ころの すっぱい 実。"],
  ["sh_kvashen", "冬の ビーツ", "russia", [12, 1, 2], 130, "root", 0x8a1f4a, 0x5a8a44, "ボルシチの 赤。"],
  ["sh_maple", "メープルの しる", "usa", [2, 3, 4], 460, "bottle", 0xb8702a, 0xe8c08a, "雪どけの バーモントで 集める。"],
  ["sh_cherry", "アメリカンチェリー", "usa", [5, 6, 7], 300, "cluster", 0x7a1f2a, 0x5f8a44, "ワシントンの 初夏。"],
  ["sh_wblue", "ワイルドブルーベリー", "usa", [8], 280, "cluster", 0x3f4f8a, 0x6a9a54, "メイン州の 夏。"],
  ["sh_pumpkin", "ハロウィンかぼちゃ", "usa", [9, 10], 260, "round", 0xf07a1e, 0x5f7a34, "ランタンにも パイにも。"],
  ["sh_cranb", "クランベリー", "usa", [10, 11], 260, "cluster", 0xb8262e, 0x5f8a44, "感謝祭の ソースに。"],
  ["sh_grapef", "フロリダの グレープフルーツ", "usa", [12, 1], 190, "round", 0xf6c64a, 0x4f8a44, "冬の 太陽の 味。"],
  ["sh_nopal", "ノパル", "mexico", [3, 4, 5, 6], 160, "layer", 0x5f9a4a, 0x7ab860, "食べられる ウチワサボテン。"],
  ["sh_poblano", "ポブラノ とうがらし", "mexico", [7, 8, 9], 200, "long", 0x2f5f34, 0x4a7a44, "からさ ひかえめ、かおり たっぷり。"],
  ["sh_calabaza", "死者の日の マリーゴールド", "mexico", [10, 11], 260, "layer", 0xf08a1e, 0xf6b03c, "ご先祖さまを むかえる 花。"],
  ["sh_tejocote", "テホコテ", "mexico", [12], 280, "cluster", 0xf0982e, 0x6a8a44, "クリスマスの ポンチェに 入れる。"],
  ["sh_fresa", "イラプアトの いちご", "mexico", [1, 2], 230, "berry", 0xd8322e, 0x5aa04a, "メキシコは 冬が いちごの 旬。"],
  ["sh_carciofo", "ローマの カルチョーフィ", "italy", [2, 3, 4], 240, "layer", 0x7a6a8a, 0x6a8a5a, "丸い ローマの アーティチョーク。"],
  ["sh_fiori", "ズッキーニの花", "italy", [5, 6, 7], 260, "layer", 0xf6b83c, 0x7ab050, "チーズを つめて 揚げる。"],
  ["sh_marzano", "サンマルツァーノ", "italy", [7, 8, 9], 190, "long", 0xd83a2a, 0x4f8a3c, "ナポリの 細長い トマト。"],
  ["sh_tartufo", "白トリュフ", "italy", [10, 11, 12], 3600, "lump", 0xe0cfa8, 0xb89a6a, "アルバの 秋。世界一 高い きのこ。"],
  ["sh_tarocco", "ブラッドオレンジ", "italy", [1, 2, 3], 220, "round", 0xe0601e, 0x4f8a3c, "中が 赤い シチリアの オレンジ。"],
  ["sh_sarson", "からし菜の 花", "india", [12, 1, 2], 150, "leafy", 0x6a9a3a, 0xf0d040, "黄色い 花畑の 冬の やさい。"],
  ["sh_kairi", "青い マンゴー", "india", [3], 170, "round", 0x7ab04a, 0x4f7a34, "すっぱい うちに チャトニに。"],
  ["sh_alphonso", "アルフォンソ マンゴー", "india", [4, 5, 6], 620, "round", 0xf6a820, 0x5f8a3c, "「マンゴーの 王さま」。"],
  ["sh_jamun", "ジャムン", "india", [6, 7], 260, "cluster", 0x4a2a5a, 0x5f8a44, "舌が むらさきに なる 実。"],
  ["sh_guava", "グァバ", "india", [8, 9, 10, 11], 180, "round", 0xb8d06a, 0x5f8a3c, "雨の 季節から 秋の 実。"],
  ["sh_mangokp", "南半球の マンゴー", "australia", [11, 12, 1, 2], 280, "round", 0xf6a83c, 0xe06a3a, "南半球では 冬の クリスマスが 夏!"],
  ["sh_figau", "秋の いちじく", "australia", [3, 4], 260, "round", 0x6a3a5a, 0x8aa85a, "3月は 南半球の 秋。"],
  ["sh_mandarin", "冬の マンダリン", "australia", [5], 180, "round", 0xf0902a, 0x4f8a3c, "5月から 寒くなる。"],
  ["sh_auztruf", "南の 黒トリュフ", "australia", [6, 7, 8], 2300, "lump", 0x2e2622, 0x5a4a40, "北半球の 夏に とれる めずらしい トリュフ。"],
  ["sh_ausasp", "9月の アスパラ", "australia", [9, 10], 230, "bunch", 0x6fae4c, 0x4a8a3c, "南半球の 春の 味。"],
  ["sh_durian", "ドリアン", "singapore", [6, 7, 8, 12, 1], 860, "spiky", 0xa8a03c, 0x6a7a2a, "「くだものの 王さま」。においも 王さま。"],
  ["sh_nangka", "ジャックフルーツ", "singapore", [3, 4, 5], 300, "spiky", 0xb8b04a, 0x7a8a34, "世界一 大きな くだもの。"],
  ["sh_pomelo", "ポメロ", "singapore", [9, 10, 11, 2], 240, "round", 0xc8d86a, 0x5f8a3c, "お月見と お正月の えんぎもの。"],
  ["sh_marula", "マルーラ", "savanna", [1, 2, 3], 280, "cluster", 0xe8d060, 0x6a8a44, "ゾウも 大すきな 実。"],
  ["sh_baobab", "バオバブの実", "savanna", [4, 5, 6, 7, 8, 9], 300, "lump", 0x9a9a6a, 0xf2ead2, "かわいた 季節に 実る、さわやかな 粉の 実。"],
  ["sh_suika", "草原の すいか", "savanna", [10, 11, 12], 170, "round", 0x4a8a3c, 0x2f5f2c, "すいかの ふるさとは アフリカ。"],
];
// 料理: [id, 名前, 材料, ねだん, 色, せつめい] (材料と おなじ 時期だけ)
const SHUN_DISHES = [
  ["sd_goya", "ゴーヤーチャンプルー", "sh_goya", 420, [0x4f9a3f, 0xf6d860, 0xd98a7a], "夏バテ しらず。"],
  ["sd_ninjin", "にんじんしりしり", "sh_shimanin", 430, [0xf0a83c, 0xf6d860, 0x6fae52], "あまい 島の 家庭料理。"],
  ["sd_mozuku", "もずくの てんぷら", "sh_mozuku", 480, [0xe8c070, 0x5a4630, 0xd8a850], "さくさく つるん。"],
  ["sd_takenoko", "たけのこごはん", "sh_takenoko", 760, [0xd9b377, 0xf2e3c4, 0x6fae52], "春の かおりの ごはん。"],
  ["sd_matsutake", "まつたけの どびんむし", "sh_matsutake", 3900, [0x9a6a42, 0xf2e3c4, 0x9ac060], "ふたを あけると 秋。"],
  ["sd_senmai", "千枚づけ", "sh_shogoin", 620, [0xfaf6ea, 0x3f6a3a, 0xc03a34], "うすい うすい かぶの つけもの。"],
  ["sd_negima", "ねぎま なべ", "sh_senju", 560, [0xf8f6ec, 0xc86a5a, 0x3f8a44], "江戸の 冬の おなべ。"],
  ["sd_yurine", "ゆり根の 茶わんむし", "sh_yurine", 1300, [0xf6e0a0, 0xfaf6ea, 0xe07a6a], "ほっくり とろり。"],
  ["sd_tokibi", "とうきびの バターやき", "sh_tokibi", 560, [0xf6cf45, 0xf6e6a0, 0x8a5a34], "おまつりの におい。"],
  ["sd_omelette", "トリュフの オムレツ", "sh_truffe", 7200, [0xf6d860, 0x2e2622, 0xf6e6a0], "けずりたてを たっぷり。"],
  ["sd_asperge", "ホワイトアスパラの オランデーズ", "sh_asperge", 2600, [0xfaf3e2, 0xf6d860, 0xe0a08a], "バターソースと ハムで。春だけの ごちそう。"],
  ["sd_stamppot", "ケールの スタンポット", "sh_boerenkool", 520, [0xe8d8a0, 0x3f7a44, 0xa84a34], "ソーセージを のせて。"],
  ["sd_zwetsch", "プラムの ケーキ", "sh_zwetsch", 740, [0xe8c080, 0x7a4a8a, 0xf6e6c0], "ならべて やいた 秋の おやつ。"],
  ["sd_rhabarber", "ルバーブの メレンゲケーキ", "sh_rhabarber", 700, [0xf0c878, 0xf08aa0, 0xfaf6ea], "あまずっぱくて ふわふわ。"],
  ["sd_molokhia", "モロヘイヤの スープ", "sh_molokhia", 500, [0x3f7a34, 0xf2e3c4, 0x6aa850], "クレオパトラも 食べたかも。"],
  ["sd_shanghai", "上海がにの すがたむし", "sh_shanghai", 4600, [0xd86a2e, 0xf0b060, 0x4a8a3a], "手を つかって たべよう。"],
  ["sd_anzu", "あんずたけの クリームに", "sh_anzutake", 1500, [0xf6ead2, 0xf0a830, 0x5a9a4a], "ディルを そえて。"],
  ["sd_ppie", "パンプキンパイ", "sh_pumpkin", 820, [0xd9822e, 0xe8c08a, 0xfaf6ea], "秋の おやつ。"],
  ["sd_nogada", "チレス エン ノガダ", "sh_poblano", 760, [0x3f6a3a, 0xfaf6ea, 0xc03a34], "国旗の 三色。独立の 月の ごちそう。"],
  ["sd_tajarin", "白トリュフの タヤリン", "sh_tartufo", 10800, [0xf6d880, 0xf2ead2, 0xe0cfa8], "細い 卵めんに、雪のように。"],
  ["sd_fiori", "花ズッキーニの フリット", "sh_fiori", 820, [0xf0c050, 0xf6b83c, 0x7ab050], "中から とろける チーズ。"],
  ["sd_sarson", "サルソン・ダ・サーグ", "sh_sarson", 520, [0x4f7a2c, 0xf6e6a0, 0xd9a850], "とうもろこしパンと いっしょに。"],
  ["sd_mangokhir", "マンゴーの アームラス", "sh_alphonso", 2000, [0xf6a820, 0xf6c860, 0x9ac060], "なめらかな 夏の デザート。"],
  ["sd_auztruf", "南トリュフの ポテトパイ", "sh_auztruf", 6900, [0xe8c080, 0x2e2622, 0xf6e6a0], "南半球の 冬の ぜいたく。"],
  ["sd_durian", "ドリアンの パフ", "sh_durian", 2700, [0xe8c070, 0xf6e6a0, 0xa8a03c], "においは まほう。"],
];
// できあいの 季節・行事の 食べもの: [id, 名前, 島, 月, ねだん, かたち, 色, せつめい]
const SHUN_GOODS = [
  ["sg_mochi", "ムーチー", "home", [12, 1], 260, "wrap", [0x7a5a8a, 0x4f8a44, 0xe8dcc8], "月桃の 葉で つつむ 沖縄の 鬼餅。"],
  ["sg_minazuki", "水無月", "kyoto", [6], 320, "cake", [0xf2f0ea, 0x8a3a34, 0xb85a4a], "6月30日に 食べる 三角の おかし。"],
  ["sg_hanabira", "はなびら餅", "kyoto", [1], 420, "mochi", [0xfaf4f0, 0xf0a0b0, 0xc79a63], "京都の お正月の おかし。"],
  ["sg_ehomaki", "えほうまき", "osaka", [2], 380, "roll", [0x2a3a2a, 0xfaf6ea, 0xd86a5a], "節分に 恵方を むいて まるかぶり。"],
  ["sg_hamo", "はもの おとし", "osaka", [6, 7], 900, "plate", [0xfaf6ee, 0xd8456a, 0x5a9a4a], "天神まつりの 夏の ごちそう。"],
  ["sg_kashiwa", "かしわもち", "tokyo", [5], 240, "wrap", [0xfaf6ea, 0x5f8a44, 0x8a4a3a], "こどもの日の おもち。"],
  ["sg_toshikoshi", "年こしそば", "tokyo", [12], 360, "bowl", [0x8a6a4a, 0xe0c090, 0x5a9a4a], "大みそかに つるつる。"],
  ["sg_hatsugatsuo", "初がつお", "tokyo", [4, 5], 880, "plate", [0xa83a3a, 0xf2e6da, 0x5a9a4a], "「目には青葉…」の 初夏の 味。"],
  ["sg_ishikari", "石狩なべ", "hokkaido", [9, 10, 11, 12], 620, "bowl", [0xf0a070, 0xf6ead2, 0x5a9a4a], "秋さけと みその あったか なべ。"],
  ["sg_galette", "ガレット・デ・ロワ", "paris", [1], 560, "pie", [0xd9a24a, 0xf0c878, 0xf6d25a], "中に 小さな 人形。当たれば 王さま。"],
  ["sg_buche", "ブッシュ・ド・ノエル", "paris", [12], 620, "roll", [0x6a3f28, 0xf2e0c0, 0xc03a34], "まきの かたちの クリスマスケーキ。"],
  ["sg_huitre", "ブルターニュの かき", "paris", [9, 10, 11, 12, 1, 2, 3, 4], 780, "plate", [0xb8b0a0, 0xf2eee4, 0xf6d25a], "名前に「r」の つく月が おいしい。"],
  ["sg_oliebol", "オリボレン", "dutch", [12], 260, "balls", [0xc78a44, 0xa86a30, 0xfaf6ea], "大みそかの まるい ドーナツ。"],
  ["sg_pepernoot", "ペーパーノーテン", "dutch", [11, 12], 200, "balls", [0x9a6030, 0x7a4824, 0xb87a44], "シンタクラースの 日の おかし。"],
  ["sg_mossel", "ゼーラントの ムールがい", "dutch", [7, 8, 9, 10, 11, 12, 1, 2, 3], 640, "bowl", [0x2f3448, 0xf0a04a, 0x5a9a4a], "おなべ いっぱいの むらさき貝。"],
  ["sg_zongzi", "ちまき", "china", [5, 6], 260, "wrap", [0xd9b377, 0x5f8a44, 0xa84a34], "端午の節句の ごちそう。"],
  ["sg_nianggao", "年こう", "china", [1, 2], 340, "cake", [0xc78a44, 0xe0b070, 0xc03a34], "春節の もちケーキ。"],
  ["sg_mooncake", "中秋の 金の月餅", "china", [9, 10], 520, "pie", [0xc78434, 0xe0a850, 0xf6cf45], "まんまるの 月に おいのり。"],
  ["sg_maslen", "マースレニツァの ブリヌイ", "russia", [2, 3], 420, "pie", [0xf0c060, 0xe0a040, 0xd8322e], "冬に さよならする おまつり。"],
  ["sg_kulich", "クリーチ", "russia", [4, 5], 460, "bread", [0xc78a44, 0xfaf6ee, 0xe07a9a], "春の おまつりの 背の高い パン。"],
  ["sg_turkey", "サンクスギビングの ターキー", "usa", [11], 1800, "roast", [0xb86a2e, 0xd99a50, 0x5a9a4a], "みんなで かこむ 大きな まるやき。"],
  ["sg_bbq", "7月4日の バーベキュー", "usa", [7], 720, "sausage", [0xa8502e, 0x8a3a24, 0xf6c040], "どくりつ記念日の けむりの かおり。"],
  ["sg_muerto", "パン・デ・ムエルト", "mexico", [10, 11], 380, "bread", [0xd9984a, 0xf6e6c0, 0xf6cf6a], "死者の日の ほねの かたちの パン。"],
  ["sg_rosca", "ロスカ・デ・レジェス", "mexico", [1], 460, "ring", [0xd9984a, 0xd8322e, 0x5aa04a], "三人の王さまの 日の わっかパン。"],
  ["sg_panettone", "パネットーネ", "italy", [12], 560, "bread", [0xb8743a, 0xe8b860, 0xd8322e], "ミラノの クリスマスの パン。"],
  ["sg_colomba", "コロンバ", "italy", [3, 4], 520, "bread", [0xd9984a, 0xfaf0d8, 0xc79a63], "はとの かたちの 春の パン。"],
  ["sg_gujiya", "ホーリーの グジヤ", "india", [3], 360, "wrap", [0xe0a850, 0xf0c870, 0x7ab050], "色の おまつりの おかし。"],
  ["sg_laddu", "ディワリの ラドゥ", "india", [10, 11], 360, "balls", [0xf0a030, 0xe08a20, 0x7ab050], "光の おまつりの まるい おかし。"],
  ["sg_hotcross", "ホットクロスバン", "australia", [3, 4], 280, "balls", [0xb8743a, 0xa8642e, 0xfaf6ea], "十字の もようの イースターの パン。"],
  ["sg_prawn", "クリスマスの えび", "australia", [12, 1], 900, "plate", [0xf08a5a, 0xfaf0e0, 0xf6d25a], "真夏の クリスマスは 海べで えび!"],
  ["sg_yusheng", "ユーシェン", "singapore", [1, 2], 780, "plate", [0xf08a4a, 0xfaf6ea, 0x5aa04a], "「ローヘイ!」高く まぜて えんぎよく。"],
  ["sg_mooncakes", "ランタンの 雪月餅", "singapore", [9], 460, "mochi", [0xf6e0ea, 0xc8e0b0, 0xe8a0b8], "ひんやり もちもちの 月餅。"],
  // ガーコ船長の 世界市 (島が ない 国の 季節もの)
  ["sw_spargel", "ドイツの シュパーゲル", "germany", [4, 5, 6], 980, "asp", [0xfaf3e2, 0xf6d860, 0xe0a08a], "ホワイトアスパラガス。6月24日の 聖ヨハネの日まで。"],
  ["sw_weisswurst", "白ソーセージ", "germany", [3, 4, 5, 6, 7, 8], 560, "sausage", [0xf2e6da, 0xe8d6c4, 0xf6cf45], "ミュンヘンの 朝ごはん。お昼の かねまでに。"],
  ["sw_nurnberg", "ニュルンベルク ソーセージ", "germany", [9, 10, 11, 12], 520, "sausage", [0xb8683a, 0x9a5028, 0xf6cf45], "ゆびくらいの 小さな やきソーセージ。"],
  ["sw_gruenkohl", "グリュンコールと ピンケル", "germany", [1, 2, 11], 620, "sausage", [0x8a3a2e, 0x3f6f3a, 0xe8d8a0], "北ドイツの 冬。寒さで あまくなる ケール。"],
  ["sw_zwiebel", "たまねぎケーキ", "germany", [9, 10], 420, "pie", [0xe8c070, 0xf6e6b8, 0x8a5a34], "ぶどうの しゅうかく祭の おとも。"],
  ["sw_stollen", "シュトレン", "germany", [11, 12], 640, "roll", [0xfaf6ee, 0xd9a860, 0xa83a3a], "クリスマスを 待ちながら うすく 切って。"],
  ["sw_calsot", "カルソッツ", "w_es", [1, 2, 3], 480, "asp", [0xf6f0e0, 0x6a8a4a, 0xd8703a], "カタルーニャの ねぎやき まつり。"],
  ["sw_jamon", "どんぐり生ハム", "w_es", [1, 2, 3, 10, 11, 12], 1900, "plate", [0xa8343a, 0xe8b0a8, 0xfaf0e0], "どんぐりを 食べた ぶたの ごちそう。"],
  ["sw_semla", "セムラ", "w_se", [1, 2, 3], 380, "balls", [0xc78a4a, 0xfaf6ee, 0xe8c890], "カルダモンの パンに クリーム。"],
  ["sw_crayfish", "ザリガニ パーティー", "w_se", [8, 9], 980, "plate", [0xd8402e, 0xe86a4a, 0x5a9a4a], "北欧の 夏の おわりの おまつり。"],
  ["sw_kimjang", "キムジャンの はくさいキムチ", "w_kr", [11, 12], 480, "bowl", [0xd8432e, 0xf6ead2, 0x5a9a4a], "みんなで つける 冬じたく。"],
  ["sw_bingsu", "すいか ピンス", "w_kr", [6, 7, 8], 420, "bowl", [0xf4f8fa, 0xe8455a, 0x4f8a44], "ふわふわ ミルクの かき氷。"],
  ["sw_songpyeon", "ソンピョン", "w_kr", [9, 10], 360, "mochi", [0xfaf6ee, 0xc8e0b0, 0xf0b0c0], "秋夕の 半月の おもち。"],
  ["sw_banhchung", "バインチュン", "w_vn", [1, 2], 420, "wrap", [0x4f8a3c, 0x3f7030, 0xe8d8a0], "テト(旧正月)の 四角い ちまき。"],
  ["sw_vaithieu", "ヴァイティウ ライチ", "w_vn", [5, 6, 7], 420, "balls", [0xc84a4a, 0xa83a3a, 0x5f8a44], "ハイズオンの 早生の ライチ。"],
  ["sw_mince", "ミンスパイ", "w_uk", [11, 12], 360, "pie", [0xd9a860, 0xe8c890, 0x7a3a2a], "イギリスの クリスマスの 小さな パイ。"],
  ["sw_strawcream", "いちごと クリーム", "w_uk", [6, 7], 520, "bowl", [0xfaf6ee, 0xd8322e, 0xe8455a], "テニスの 大会の おとも。"],
  ["sw_haggis", "ハギス", "w_uk", [1], 680, "roast", [0x7a4a34, 0x9a6a44, 0xf0a83c], "詩人バーンズの 夜の ごちそう。"],
  ["sw_vacherin", "モンドール チーズ", "w_ch", [9, 10, 11, 12, 1, 2, 3, 4], 1100, "pie", [0xe8b878, 0xfaeed0, 0xa8703a], "木の わくの とろとろ チーズ。秋から 春だけ。"],
  ["sw_songkran", "マンゴーと もち米", "w_th", [3, 4, 5, 6], 420, "plate", [0xf6a820, 0xfaf6ee, 0x5a9a4a], "水かけまつりの 季節の おやつ。"],
  ["sw_goldmango", "愛文マンゴーの かき氷", "w_tw", [6, 7, 8], 560, "bowl", [0xf4f8fa, 0xf6a820, 0xf6c840], "台湾の 夏の 山もり。"],
];
const SHUN_REG = { w_es: "スペイン", w_se: "スウェーデン", w_kr: "韓国", w_vn: "ベトナム", w_uk: "イギリス", w_ch: "スイス", w_th: "タイ", w_tw: "台湾" };
const Shun = {
  C: {}, D: {}, E: {}, LIM: 5,
  reg(k) { return ISLE[k] ? ISLE[k].name : SHUN_REG[k] || "よその国"; },
  month() { return Game.monthTest || new Date().getMonth() + 1; },
  on(id) { const c = this.C[id] || this.E[id] || (this.D[id] && this.C[this.D[id].mat]); return !!c && c.months.includes(this.month()); },
  at(isle) { return Object.values(this.C).filter(c => c.isle === isle && this.on(c.id)); },
  dishes(isle) { return Object.values(this.D).filter(d => d.isle === isle && this.on(d.id)); },
  goods(isle) { return Object.values(this.E).filter(e => (isle === "world" ? !ISLE[e.isle] : e.isle === isle) && this.on(e.id)); },
  here() { return Room.on || !Game.isle ? "home" : Game.isle.id; },
  st() { const s = Game.S, d = Game.day; if (!s.shun || typeof s.shun !== "object" || s.shun.d !== d) s.shun = { d, b: {}, s: {}, h: {} }; return s.shun; },
  cost(id) { return Math.round((ITEMS[id].price * 0.7) / 5) * 5; },
  left(id) { return Math.max(0, (this.D[id] ? 2 : this.E[id] ? 3 : this.LIM) - (this.st().b[id] || 0)); },
  // とおくへ 運ぶほど、季節が すぎるほど 高い。おなじ日に おなじ島で たくさん売ると 下がる
  rate(id, isle = this.here(), n = 0) {
    const it = ITEMS[id], sold = (this.st().s[isle + ":" + id] || 0) + n;
    let r = 0.5;
    if (isle !== it.shun) {
      const a = ISLE[it.shun], b = ISLE[isle];
      r = a ? 1.35 + clamp(Math.hypot(a.x - b.x, a.z - b.z) / 260, 0, 1) * 0.95 : isle === "home" ? 1.05 : 1.7;
      if (!this.on(id)) r *= 1.4;
    }
    return r * Math.max(0.35, 1 - Math.floor(sold / 3) * 0.2);
  },
  price(id, isle, n) { return Math.max(1, Math.round(ITEMS[id].price * this.rate(id, isle, n) * (hotCat(Game.day) === ITEMS[id].cat ? 1.2 : 1))); },
  sell(id, n) {
    const isle = this.here(), st = this.st(), k = isle + ":" + id; n = Math.min(n, Game.count(id)); if (!n) return 0;
    let sum = 0; for (let i = 0; i < n; i++) sum += this.price(id, isle, i);
    st.s[k] = (st.s[k] || 0) + n; Game.removeItem(id, n); Game.addHoney(sum); Game.S.cnt.sold += n; Game.trade(sum); Game.bump("sellv", sum); Sound.coin(); UI.toast(`ハチミツ +${sum.toLocaleString("ja-JP")}`); Game.checkTasks(); return sum;
  },
};
{
  const kinds = {
    round: (a, b) => [P("sphere", a, { p: [0, 0.24, 0], s: [0.27, 0.24, 0.27], ao: 0.25 }), stick(TUBE, b, [0, 0.46, 0], [0.03, 0.56, 0], 0.03), P(BLADE, b, { p: [0.09, 0.5, 0], s: [0.1, 0.02, 0.06], ao: 0 })],
    long: (a, b) => [P("sphere", a, { p: [0, 0.16, 0], s: [0.38, 0.13, 0.13], r: [0, 0.3, 0.12], ao: 0.2 }), P("sphere", a, { p: [0.05, 0.13, 0.24], s: [0.34, 0.12, 0.12], r: [0, -0.2, -0.06], ao: 0.2 }), stick(TUBE, b, [0.36, 0.2, -0.1], [0.46, 0.28, -0.12], 0.03)],
    root: (a, b) => [0, 1, 2].flatMap(i => [P("cone", a, { p: [(i - 1) * 0.17, 0.2, i * 0.05], s: [0.09, 0.4, 0.09], r: [Math.PI, 0, (i - 1) * 0.16], ao: 0.2 }), P(BLADE, b, { p: [(i - 1) * 0.2, 0.5, i * 0.05], s: [0.08, 0.16, 0.03], r: [0, 0, (i - 1) * 0.4], ao: 0 })]),
    bunch: (a, b) => [...[0, 1, 2, 3, 4, 5].flatMap(i => { const x = (i % 3 - 1) * 0.11, z = i < 3 ? 0 : 0.1; return [P("cyl", a, { p: [x, 0.26, z], s: [0.052, 0.52, 0.052], r: [0, 0, x * 0.4], ao: 0.15 }), P("cone", b, { p: [x * 0.8, 0.58, z], s: [0.062, 0.17, 0.062], r: [0, 0, x * 0.4], ao: 0 })]; }), P("torus", 0xc8a05a, { p: [0, 0.24, 0.05], s: [0.2, 0.14, 0.2], r: [Math.PI / 2, 0, 0], ao: 0 })],
    mush: (a, b) => [[0, 0, 1], [0.26, 0.1, 0.7]].flatMap(([x, z, k]) => [P("cyl", b, { p: [x, 0.16 * k, z], s: [0.1 * k, 0.32 * k, 0.1 * k], ao: 0.15 }), P("sphere", a, { p: [x, 0.36 * k, z], s: [0.24 * k, 0.13 * k, 0.24 * k], ao: 0.2 })]),
    layer: (a, b) => [P("sphere", b, { p: [0, 0.24, 0], s: [0.2, 0.22, 0.2], ao: 0.2 }), ...[0, 1, 2, 3, 4, 5].map(i => P("sphere", a, { p: [Math.cos(i * 1.05) * 0.15, 0.2, Math.sin(i * 1.05) * 0.15], s: [0.15, 0.2, 0.07], r: [0.2, -i * 1.05 + Math.PI / 2, 0], ao: 0.2 }))],
    leafy: (a, b) => [0, 1, 2, 3, 4, 5, 6].map(i => P("sphere", i % 2 ? a : b, { p: [Math.cos(i * 0.9) * 0.14, 0.2 + (i % 3) * 0.09, Math.sin(i * 0.9) * 0.14], s: [0.17, 0.15, 0.06], r: [0.4, i * 0.9, 0.3], ao: 0.15 })),
    cluster: (a, b) => [...[[0, 0], [1, 0], [-1, 0], [0.5, 1], [-0.5, 1], [0, 2], [0, 0.7], [0.9, 0.9], [-0.9, 0.9]].map(([x, y], i) => P("sphere", a, { p: [x * 0.13, 0.13 + y * 0.15, i > 5 ? 0.12 : 0], s: 0.095, ao: 0.2 })), stick(TUBE, b, [0, 0.45, 0], [0.03, 0.6, 0], 0.025), P(BLADE, b, { p: [0.11, 0.55, 0], s: [0.12, 0.02, 0.08], r: [0, 0, 0.3], ao: 0 })],
    berry: (a, b) => [[0, 0.16, 0], [0.22, 0.13, 0.08], [-0.2, 0.13, 0.1]].flatMap(p => [P("cone", a, { p, s: [0.12, 0.24, 0.12], r: [Math.PI, 0, 0], ao: 0.15 }), P("sphere", b, { p: [p[0], p[1] + 0.13, p[2]], s: [0.1, 0.025, 0.1], ao: 0 })]),
    corn: (a, b) => [P("sphere", a, { p: [0, 0.34, 0], s: [0.13, 0.32, 0.13], ao: 0.15 }), ...[-1, 1].map(i => P("sphere", b, { p: [i * 0.12, 0.22, 0], s: [0.06, 0.27, 0.12], r: [0, 0, -i * 0.25], ao: 0.15 }))],
    shoot: (a, b) => [0, 1, 2].map(i => P("cone", i % 2 ? b : a, { p: [0, 0.14 + i * 0.13, 0], s: [0.22 - i * 0.05, 0.36, 0.22 - i * 0.05], ao: 0.2 })),
    lump: (a, b) => [[0, 0.18, 0, 0.22], [0.16, 0.13, 0.08, 0.14], [-0.15, 0.14, 0.06, 0.15], [0.02, 0.28, 0.05, 0.13]].map(([x, y, z, r], i) => P("sphere", i === 3 ? b : a, { p: [x, y, z], s: r, ao: 0.25 })),
    spiky: (a, b) => [P("sphere", a, { p: [0, 0.28, 0], s: [0.26, 0.28, 0.26], ao: 0.2 }), ...Array.from({ length: 22 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 22, r = Math.sqrt(1 - y * y), t = i * 2.4, x = Math.cos(t) * r, z = Math.sin(t) * r; return stick("cone", b, [x * 0.24, 0.28 + y * 0.26, z * 0.24], [x * 0.33, 0.28 + y * 0.35, z * 0.33], 0.045); })],
    bottle: (a, b) => [P("cyl", a, { p: [0, 0.22, 0], s: [0.15, 0.44, 0.15], ao: 0.1 }), P("cyl", a, { p: [0, 0.5, 0], s: [0.07, 0.16, 0.07], ao: 0 }), P("cyl", b, { p: [0, 0.6, 0], s: [0.08, 0.07, 0.08], ao: 0 }), box(0xfaf6ea, 0, 0.22, 0.14, 0.18, 0.2, 0.04)],
    crab: (a, b) => [P("sphere", a, { p: [0, 0.17, 0], s: [0.26, 0.12, 0.2], ao: 0.15 }), ...[-1, 1].flatMap(i => [P("sphere", b, { p: [i * 0.3, 0.2, 0.2], s: [0.11, 0.08, 0.13], ao: 0.1 }), ...[0, 1, 2].map(k => stick(TUBE, a, [i * 0.2, 0.15, k * 0.1 - 0.12], [i * 0.44, 0.04, k * 0.16 - 0.2], 0.025)), P("sphere", 0x2a1a14, { p: [i * 0.08, 0.3, 0.14], s: 0.03, ao: 0 })])],
  };
  // おさらは すこし こちらへ かたむけて 見せる
  const tilt = l => l; // かたむきは アイコンの ときだけ (more_goods.js の iconTilt)
  const dishM = c => tilt([P("cyl", 0xfaf6ee, { p: [0, 0.05, 0], s: [0.42, 0.07, 0.42], ao: 0.1 }), P("cyl", 0xe8dcc8, { p: [0, 0.09, 0], s: [0.33, 0.03, 0.33], ao: 0 }), P("sphere", c[0], { p: [0, 0.13, 0], s: [0.28, 0.11, 0.26], ao: 0.15 }),
    ...[0, 1, 2, 3, 4, 5, 6].map(i => P("sphere", c[1 + i % 2], { p: [Math.cos(i * 2.2) * 0.15, 0.22 - (i % 3) * 0.02, Math.sin(i * 2.2) * 0.14], s: [0.075, 0.04, 0.06], r: [0, i, 0], ao: 0 })), P(BLADE, 0x5aa04a, { p: [0.02, 0.26, 0], s: [0.07, 0.02, 0.05], r: [0, 0.6, 0.2], ao: 0 })]);
  for (const [id, name, isle, months, price, k, a, b, desc] of SHUN_CROPS) {
    ITEMS[id] = { name, cat: "crop", price, desc: `${desc} (${ISLE[isle].name}の しゅん)`, shun: isle };
    Shun.C[id] = { id, isle, months }; CROP_MODEL[id] = () => bake(G(kinds[k](a, b)), MAT.flat);
  }
  for (const [id, name, mat, price, c, desc] of SHUN_DISHES) {
    const isle = Shun.C[mat].isle; ITEMS[id] = { name, cat: "food", price, desc: `${desc} (${ISLE[isle].name}の 季節の 料理)`, shun: isle };
    Shun.D[id] = { id, mat, isle }; CROP_MODEL[id] = () => bake(G(dishM(c)), MAT.flat);
  }
  const L = P, plate = () => [L("cyl", 0xfaf6ee, { p: [0, 0.05, 0], s: [0.44, 0.07, 0.44], ao: 0.1 }), L("cyl", 0xe8dcc8, { p: [0, 0.09, 0], s: [0.35, 0.03, 0.35], ao: 0 })], leaf = (x, z) => L(BLADE, 0x5aa04a, { p: [x, 0.16, z], s: [0.09, 0.02, 0.06], r: [0, x * 9, 0.2], ao: 0 });
  const gm = {
    sausage: c => [...plate(), ...[-1, 0, 1].flatMap(i => [L("sphere", i % 2 ? c[0] : c[1], { p: [0, 0.18, i * 0.13], s: [0.3, 0.075, 0.075], r: [0, i * 0.12, 0], ao: 0.15 }), ...[-1, 0, 1].map(k => L("sphere", c[1], { p: [k * 0.12, 0.25, i * 0.13], s: [0.018, 0.012, 0.06], r: [0, 0.5, 0], ao: 0 }))]), L("sphere", c[2], { p: [0.27, 0.15, 0.2], s: [0.08, 0.05, 0.07], ao: 0 }), leaf(-0.28, 0.2)],
    asp: c => [...plate(), ...[-2, -1, 0, 1, 2].flatMap(i => [L("cyl", c[0], { p: [0, 0.16 + (i % 2 ? 0.03 : 0), i * 0.075], s: [0.036, 0.56, 0.036], r: [0, 0, Math.PI / 2], ao: 0.1 }), L("cone", c[0], { p: [0.32, 0.16 + (i % 2 ? 0.03 : 0), i * 0.075], s: [0.042, 0.12, 0.042], r: [0, 0, -Math.PI / 2], ao: 0 })]), L("sphere", c[1], { p: [-0.05, 0.22, 0], s: [0.14, 0.045, 0.2], ao: 0 }), L("sphere", c[2], { p: [-0.25, 0.17, 0.22], s: [0.13, 0.03, 0.08], ao: 0 }), leaf(0.2, 0.25)],
    balls: c => [...plate(), ...[[0, 0], [0.17, 0.05], [-0.17, 0.04], [0.06, -0.17], [-0.08, 0.18]].map(([x, z], i) => L("sphere", i % 2 ? c[0] : c[1], { p: [x, 0.18, z], s: [0.11, 0.1, 0.11], ao: 0.2 })), L("sphere", c[0], { p: [0, 0.31, 0.02], s: 0.1, ao: 0.1 }), ...[[0, 0.4, 0.02], [0.17, 0.28, 0.05], [-0.17, 0.28, 0.04]].map(p => L("sphere", c[2], { p, s: [0.06, 0.02, 0.06], ao: 0 }))],
    bread: c => [L("cyl", c[0], { p: [0, 0.2, 0], s: [0.24, 0.38, 0.24], ao: 0.2 }), L("sphere", c[0], { p: [0, 0.4, 0], s: [0.3, 0.17, 0.3], ao: 0.1 }), L("sphere", c[1], { p: [0, 0.48, 0], s: [0.24, 0.1, 0.24], ao: 0 }), ...[0, 1, 2, 3, 4].map(i => L("sphere", c[2], { p: [Math.cos(i * 1.3) * 0.13, 0.57, Math.sin(i * 1.3) * 0.13], s: 0.03, ao: 0 }))],
    ring: c => [L("torus", c[0], { p: [0, 0.15, 0], s: [0.36, 0.36, 0.7], r: [Math.PI / 2, 0, 0], ao: 0.15 }), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => L("sphere", c[1 + i % 2], { p: [Math.cos(i * 0.785) * 0.34, 0.27, Math.sin(i * 0.785) * 0.34], s: [0.06, 0.03, 0.04], r: [0, -i * 0.785, 0], ao: 0 }))],
    pie: c => [L("cyl", c[0], { p: [0, 0.1, 0], s: [0.4, 0.17, 0.4], ao: 0.15 }), L("cyl", c[1], { p: [0, 0.19, 0], s: [0.34, 0.04, 0.34], ao: 0 }), ...[0, 1, 2, 3, 4, 5].map(i => L("sphere", i % 2 ? c[0] : c[2], { p: [Math.cos(i * 1.05) * 0.2, 0.22, Math.sin(i * 1.05) * 0.2], s: [0.12, 0.02, 0.035], r: [0, -i * 1.05, 0], ao: 0 })), L("sphere", c[2], { p: [0, 0.23, 0], s: [0.06, 0.03, 0.06], ao: 0 })],
    roll: c => [...plate(), L("cyl", c[0], { p: [0, 0.24, 0], s: [0.15, 0.56, 0.15], r: [0, 0, Math.PI / 2], ao: 0.15 }), ...[-1, 1].flatMap(i => [L("cyl", c[1], { p: [i * 0.285, 0.24, 0], s: [0.125, 0.02, 0.125], r: [0, 0, Math.PI / 2], ao: 0 }), L("sphere", c[2], { p: [i * 0.3, 0.24, 0], s: [0.015, 0.045, 0.045], ao: 0 })]), leaf(0.1, 0.27)],
    wrap: c => [...plate(), L("cone", c[1], { p: [-0.12, 0.27, 0], s: [0.21, 0.36, 0.21], ao: 0.15 }), L("cone", c[0], { p: [0.15, 0.24, 0.1], s: [0.19, 0.3, 0.19], ao: 0.15 }), L("torus", c[2], { p: [-0.12, 0.24, 0], s: [0.13, 0.13, 0.14], r: [Math.PI / 2, 0, 0], ao: 0 })],
    mochi: c => [...plate(), ...[[-0.14, 0, 0], [0.14, 0.05, 1], [0, -0.16, 2]].map(([x, z, i]) => L("sphere", c[i], { p: [x, 0.17, z], s: [0.15, 0.1, 0.12], ao: 0.15 })), leaf(0, 0.22)],
    cake: c => [...plate(), L("box", c[0], { p: [0, 0.18, 0], s: [0.46, 0.16, 0.34], ao: 0.1 }), L("box", c[1], { p: [0, 0.28, 0], s: [0.46, 0.06, 0.34], ao: 0 }), ...[0, 1, 2, 3, 4].map(i => L("sphere", c[2], { p: [(i - 2) * 0.09, 0.32, (i % 2) * 0.1 - 0.05], s: 0.03, ao: 0 }))],
    bowl: c => [L("cyl", 0x4a6a9a, { p: [0, 0.14, 0], s: [0.36, 0.24, 0.36], ao: 0.15 }), L("cyl", 0x3a5480, { p: [0, 0.02, 0], s: [0.2, 0.05, 0.2], ao: 0 }), L("sphere", c[0], { p: [0, 0.26, 0], s: [0.32, 0.1, 0.32], ao: 0.1 }), ...[0, 1, 2, 3, 4, 5].map(i => L("sphere", c[1 + i % 2], { p: [Math.cos(i * 2.2) * 0.16, 0.34, Math.sin(i * 2.2) * 0.16], s: [0.08, 0.04, 0.07], ao: 0 }))],
    plate: c => [...plate(), ...[0, 1, 2, 3, 4, 5].map(i => L("sphere", i % 2 ? c[0] : c[1], { p: [Math.cos(i * 1.05) * 0.2, 0.14, Math.sin(i * 1.05) * 0.2], s: [0.14, 0.035, 0.09], r: [0, -i * 1.05, 0.15], ao: 0.1 })), L("sphere", c[2], { p: [0, 0.17, 0], s: [0.08, 0.05, 0.08], ao: 0 }), leaf(0.05, 0.03)],
    roast: c => [...plate(), L("sphere", c[0], { p: [0, 0.26, 0], s: [0.29, 0.2, 0.23], ao: 0.2 }), ...[-1, 1].flatMap(i => [L("sphere", c[1], { p: [0.2, 0.2, i * 0.19], s: [0.15, 0.09, 0.08], r: [0, i * 0.4, 0.2], ao: 0.1 }), L("sphere", 0xfaf6ea, { p: [0.36, 0.23, i * 0.25], s: 0.04, ao: 0 })]), leaf(-0.3, 0.12), leaf(-0.24, -0.2)],
  };
  for (const [id, name, isle, months, price, k, c, desc] of SHUN_GOODS) {
    ITEMS[id] = { name, cat: "food", price, desc: `${desc} (${Shun.reg(isle)}の 季節もの)`, shun: isle }; Shun.E[id] = { id, isle, months }; CROP_MODEL[id] = () => bake(G(["bread", "bowl"].includes(k) ? gm[k](c) : tilt(gm[k](c))), MAT.flat);
  }
  const wrap = (o, n, f) => { const g = o[n]; o[n] = function (...a) { return f.call(this, (...b) => g.apply(this, b.length ? b : a), a); }; };
  wrap(Game, "sellPrice", (f, [t]) => ITEMS[t].shun ? Shun.price(t) : f());
  wrap(Game, "sell", (f, [t, n]) => ITEMS[t].shun ? void Shun.sell(t, n) : f());
  const monthsText = m => { const s = new Set(m), a = m.find(x => !s.has(x === 1 ? 12 : x - 1)) || m[0]; let e = a; while (s.has(e % 12 + 1) && e % 12 + 1 !== a) e = e % 12 + 1; return a === e ? `${a}月` : `${a}〜${e}月`; };
  const btn = (t, f, dis, pri) => h("button", { type: "button", class: "btn" + (pri ? " primary" : ""), disabled: !!dis, on: { click: f } }, t);
  const col = (...k) => h("div", { style: "display:flex;flex-direction:column;gap:5px;align-items:flex-end" }, ...k);
  UI.shunTab = function (isle, s) {
    const S = Game.S, now = Shun.at(isle), rows = h("div", { class: "rows" }), re = () => this.refresh();
    s.append(h("p", { class: "note" }, `いまは ${Shun.month()}月。季節で ならぶものが かわります。よその島へ 持っていくほど 高く売れ、季節が すぎると もっと めずらしく なります。`));
    for (const c of now) {
      const l = Shun.left(c.id), p = Shun.cost(c.id);
      rows.append(h("div", { class: "row" }, icon(c.id), h("div", { class: "r-main" }, h("h3", null, ITEMS[c.id].name, h("span", { class: "tagc" }, monthsText(c.months))), h("p", null, `${ITEMS[c.id].desc} (もっている ${Game.count(c.id)}・きょう あと ${l})`)),
        col(priceEl(p), btn(l ? "買う" : "売りきれ", () => { if (Game.buy({ id: c.id, price: p }, !0)) { const b = Shun.st().b; b[c.id] = (b[c.id] || 0) + 1; Game.save(); } re(); }, !l || S.honey < p, 1))));
    }
    for (const d of Shun.dishes(isle)) {
      const l = Shun.left(d.id), fee = 60 + Math.round(ITEMS[d.id].price * 0.05 / 10) * 10, have = Game.count(d.mat);
      rows.append(h("div", { class: "row" }, icon(d.id), h("div", { class: "r-main" }, h("h3", null, ITEMS[d.id].name, h("span", { class: "tagc" }, "料理")), h("p", null, `${ITEMS[d.id].desc} 「${ITEMS[d.mat].name}」2つと 手間ちんで 作ってもらえる。(ざいりょう ${have}/2・きょう あと ${l})`)),
        col(priceEl(fee), btn(l ? "作って!" : "また あした", () => { if (have < 2 || S.honey < fee || !Game.hasRoom(d.id)) { Sound.no(); return; } Game.removeItem(d.mat, 2); Game.addHoney(-fee); Game.addItem(d.id, 1); const b = Shun.st().b; b[d.id] = (b[d.id] || 0) + 1; Sound.craft(); Game.save(); re(); }, !l || have < 2 || S.honey < fee, 1))));
    }
    for (const g of Shun.goods(isle)) {
      const l = Shun.left(g.id), p = Shun.cost(g.id);
      rows.append(h("div", { class: "row" }, icon(g.id), h("div", { class: "r-main" }, h("h3", null, ITEMS[g.id].name, h("span", { class: "tagc" }, monthsText(g.months))), h("p", null, `${ITEMS[g.id].desc} (もっている ${Game.count(g.id)}・きょう あと ${l})`)),
        col(priceEl(p), btn(l ? "買う" : "売りきれ", () => { if (Game.buy({ id: g.id, price: p }, !0)) { const b = Shun.st().b; b[g.id] = (b[g.id] || 0) + 1; Game.save(); } re(); }, !l || S.honey < p, 1))));
    }
    if (isle === "world") isle = "home";
    if (!now.length && !rows.children.length) rows.append(h("p", { class: "empty" }, "いまの 月は、とくべつな ものが ありません。"));
    s.append(rows);
    const mine = S.inv.filter(i => ITEMS[i.id].shun);
    s.append(h("p", { class: "h3" }, "季節の ものを 売る"));
    if (!mine.length) s.append(h("p", { class: "note" }, "よその島で 買った 季節の ものを ここで 売れます。"));
    const r2 = h("div", { class: "rows" });
    for (const i of mine) {
      const it = ITEMS[i.id], p = Shun.price(i.id, isle), k = p / it.price;
      r2.append(h("div", { class: "row" }, icon(i.id), h("div", { class: "r-main" }, h("h3", null, `${it.name} ×${i.n}`, it.shun !== isle && !Shun.on(i.id) ? h("span", { class: "tagc" }, "レア") : null), h("p", null, it.shun === isle ? "ここは 産地なので 安い。よその島へ 運ぼう。" : `${Shun.reg(it.shun)}から。ふつうの ${k.toFixed(1)}ばい`)),
        col(priceEl(p), h("div", { style: "display:flex;gap:5px" }, btn("1つ", () => { Shun.sell(i.id, 1); re(); }), btn("ぜんぶ", () => { Shun.sell(i.id, i.n); re(); }, 0, 1)))));
    }
    s.append(r2, h("p", { class: "note" }, "おなじ日に おなじ島で 3つ以上 売ると、少しずつ 安くなります。"));
  };
  // お店に「しゅん」の たなを たす
  const addTab = (name, isleOf) => wrap(UI, name, function (f, a) {
    const op = this.openPanel, me = this, isle = isleOf(a[0]);
    this.openPanel = function (t, tabs, draw, ...r) { me.openPanel = op; if (!tabs) return op.call(me, t, tabs, draw, ...r); return op.call(me, t, [...tabs, { id: "shun", label: "しゅん" }], (k, b) => k === "shun" ? me.shunTab(isle, b) : draw(k, b), ...r); };
    try { return f(); } finally { this.openPanel = op; }
  });
  addTab("isleShop", t => t); addTab("shop", () => "home");
  wrap(UI, "merchant", function (f) { const op = this.openPanel, me = this; this.openPanel = function (t, tabs, draw, ...r) { me.openPanel = op; return op.call(me, t, [{ id: "std", label: "船の しなもの" }, { id: "shun", label: "世界の しゅん" }], (k, b) => k === "shun" ? me.shunTab("world", b) : draw(k, b), ...r); }; try { return f(); } finally { this.openPanel = op; } });
  UI.shunCal = function () {
    this.openPanel("しゅん カレンダー", null, (t, b) => {
      b.append(h("p", { class: "note" }, `${Shun.month()}月に とれるもの。島の お店の「しゅん」か、港の近くの 小さな畑で 手に入ります。`));
      const rows = h("div", { class: "rows" });
      for (const I of ISLES) {
        const l = [...Shun.at(I.id), ...Shun.goods(I.id)]; if (!l.length) continue; const known = I.home || (Game.S.isle[I.id] || {}).v;
        rows.append(h("div", { class: "row" }, known ? icon(l[0].id) : h("i", { class: "idot", style: "background:#b9cdd0" }), h("div", { class: "r-main" }, h("h3", null, known ? I.name : "？？？"), h("p", null, known ? l.map(c => `${ITEMS[c.id].name} (${monthsText(c.months)})`).join("、") + (Shun.dishes(I.id).length ? "。料理: " + Shun.dishes(I.id).map(d => ITEMS[d.id].name).join("、") : "") : "行ったことのない 島"))));
      }
      const w = Shun.goods("world"); if (w.length) rows.append(h("div", { class: "row" }, icon(w[0].id), h("div", { class: "r-main" }, h("h3", null, "ガーコ船長の 世界市"), h("p", null, "船が 来ている日に、もふひげ島の 桟橋で: " + w.map(c => `${ITEMS[c.id].name} (${Shun.reg(c.isle)})`).join("、")))));
      b.append(rows);
    });
  };
  wrap(UI, "isleRows", function (f, [e]) { e.append(h("div", { class: "center", style: "margin:0 0 10px" }, btn("しゅん カレンダーを 見る", () => { Sound.ui(); this.shunCal(); }))); f(); });
  // 港の 近くの 小さな畑: 1日 1回、季節の ものが とれる
  const beds = Shun.beds = {};
  const bed = isle => {
    if (beds[isle]) return beds[isle];
    const I = ISLE[isle], d = I.dock; if (!d || (isle !== "home" && !(World.lands[isle] && World.lands[isle].done))) return null;
    const cx = d.i0 + 1, cz = d.j0 - 3; let q = null;
    for (let r = 2.5; r < 15 && !q; r += 0.8) for (let i = 0; i < 20 && !q; i++) {
      const a = i / 20 * TAU, x = Math.floor(cx + Math.sin(a) * r) + 0.5, z = Math.floor(cz - Math.abs(Math.cos(a)) * r) + 0.5;
      if (World.type(Math.floor(x), Math.floor(z)) === TT.GRASS && !blockedAt(x, z, 1.1) && !World.noPlace[World.idx(Math.floor(x), Math.floor(z))] && !World.paved[World.idx(Math.floor(x), Math.floor(z))] && World.trees.every(t => Math.hypot(t.x - x, t.z - z) > 2)) q = [x, z];
    }
    if (!q) return beds[isle] = { none: 1 };
    const g = new T.Group(), soil = [P("sphere", 0x8a6040, { p: [0, 0.02, 0], s: [0.95, 0.13, 0.6], ao: 0.2 })];
    for (let i = 0; i < 3; i++) soil.push(P("sphere", 0x74502f, { p: [(i - 1) * 0.55, 0.09, 0], s: [0.22, 0.08, 0.42], ao: 0.15 }));
    soil.push(stick(TUBE, 0xa8763a, [0.98, 0, 0.3], [0.98, 0.7, 0.3], 0.035));
    g.add(bake(G(soil), MAT.flat, { receive: !0 }), label("しゅん", 0.62, 0.26, "#fff6e2", "#4f8a3a", { p: [0.98, 0.72, 0.34], line: "#cfe0b0" }));
    g.position.set(q[0], World.heightAt(q[0], q[1]), q[1]); World.group.add(g);
    return beds[isle] = { x: q[0], z: q[1], g, isle, m: null, key: "" };
  };
  const look = b => {
    const l = Shun.at(b.isle), ready = l.length && !Shun.st().h[b.isle], key = (ready ? "y" : "n") + Shun.month();
    b.ready = ready; if (b.key === key) return; b.key = key;
    if (b.m) { b.g.remove(b.m); b.m = null; }
    if (ready) { b.m = new T.Group(); for (let i = 0; i < 3; i++) { const o = CROP_MODEL[l[i % l.length].id](); o.position.set((i - 1) * 0.55, 0.12, 0); o.rotation.y = i; o.castShadow = !0; b.m.add(o); } b.g.add(b.m); }
  };
  let bt = 0;
  wrap(Game, "tickFx", function (f, [dt]) {
    f(); if (!this.S || this.mode === "title" || (bt -= dt) > 0) return; bt = 0.8;
    if (Room.on || !this.isle) return;
    const b = bed(this.isle.id); if (b && !b.none) look(b);
    for (const k in beds) if (beds[k].g) beds[k].g.visible = k === this.isle.id && !Room.on;
  });
  wrap(Game, "moreTargets", function (f, [t]) {
    f(); if (this.ride || Room.on || !this.isle) return; const b = beds[this.isle.id];
    b && b.ready && t(b.x, b.z, 1.7, -0.1, () => ({ type: "shun", k: b.isle, label: "しゅうかく", tag: "しゅんの 畑", x: b.x, y: 1.3, z: b.z }));
  });
  wrap(Game, "actMore", function (f, [t]) {
    if (t.type !== "shun") return f();
    const l = Shun.at(t.k), c = l[Math.floor(Math.random() * l.length)]; if (!c) return;
    const n = ITEMS[c.id].price > 700 ? 1 : 2; if (!this.hasRoom(c.id)) { UI.toast("もちものが いっぱい!"); Sound.no(); return; }
    doAct(this.player.st, "pick", 0.55); Sound.pick(); this.addItem(c.id, n); Shun.st().h[t.k] = 1; bt = 0; const b = beds[t.k]; if (b.m) { Mot.ghostOut(b.m, b.g); } look(b);
    FX.burst(t.x, 0.7, t.z, 0x9ad06a, 14, 1.8, 0.7, 2); this.S.flags.shun || (this.S.flags.shun = 1, setTimeout(() => UI.toast("季節の ものは、よその島の お店の「しゅん」で 高く売れる!", null, "goal"), 1200)); this.save();
  });
}
