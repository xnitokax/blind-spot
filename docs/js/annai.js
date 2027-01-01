// =========================================================
//  annai：案内（千里眼の声）の姿。体はない。ドットの表示器が、目になり、話すと口になり、いろいろな機械に化けて、人っぽくふるまう
//    （2026/12/29 nitoka「待て。体作るな。体あるの変だろ。案内役は人っぽく振る舞うんだよ。デバイスで。
//      ドットで動いたりだとか、声出す時に口のドットになったりだとか、表情豊かに色々なデバイスで遊ぶんだよ。」）
//    同じドットが飛んで組みかわる：face 顔・mouth 大きな口・lens 駅のカメラ・regi レジ・ken 検索の窓・sign 電光掲示板・beat 心電図・wave 声の波・pong ひとり遊び（スマホ）
//    連想ゲームで化ける（2026/12/30 nitoka「一億二千万人聞いてる　→　複数聞いてる　→聖徳太子　みたいな連想ゲームよ？」）：mimi 聖徳太子・hana 嘘→ピノキオ・
//      katsu 認めます→取り調べ→カツ丼・zaru 見てない→見ざる・obake 板を脱いで、おばけ（出てから帰るまで、ずっとこの姿）
//    待ち時間が長いと、ランダムで何かして一人で遊ぶ（ASOBI：頭でお手玉・しゃぼん玉・おえかき／shin 信号機えらび／pong ホッケー → 眠くなると、鼻ちょうちん）。スマホもパソコンも
//    群れの場面では、みんなの「次の一言」が加速しながら読み込まれ、案内に吸いこまれて、表示器ごと深々とお辞儀をする
//      （同じ日 nitoka「もっと次の一言、を出して、それが加速度的に、読み込まれていって、…仰々しく執事みたいなお辞儀をする感じや、声の音波など」）
//    使い方：const a = Annai(canvas, { voice() }); a.wake(); a.eat(); a.hear(だれ); a.leave();　voice … いまの声 { raw, at, dur, level, wave }（koe.js の VO.wave）
//    台詞ごとのしぐさは、下の ACT（中身は Claude の叩き台）。WebGL2 が無ければ null（案内の姿は出ないが、話は進む）
// =========================================================
var Annai = (() => {
  // 次の一言（中身は Claude の叩き台）
  const SAY = [
    "ごめん、寝てた", "確認します", "これ、かわいい", "なんで？", "明日からやる", "いい天気ねえ", "見て覚えろ", "あとで読む",
    "知ってたけどね", "お先に失礼します", "見て見て", "怒ってない", "すみませんでした", "いま返そうと思ってた", "いま向かってる", "大丈夫です",
    "めがね、どこ？", "既読ついてるよ", "話があるんだけど", "昔はね", "折り返します", "これで合ってます？", "まだ伸びてる", "逆に",
    "種はありません", "どこかで会った？", "運動はしてる", "起きてたよ", "猫、飼わない？", "まだ眠くない", "別に、ふつう", "字が小さいのよ",
    "なんでもない", "もう着く", "先に食べてて", "ここだけの話", "そんなつもりじゃ", "ちょっと待って", "好きにすれば", "おかわり",
    "お母さんには内緒", "あと5分だけ", "どっちでもいい", "うちは結構です", "聞いてるよ", "またいつか", "ありがとう", "ただいま",
  ];
  // 出ている長さは、動きが終わってから1秒くらい見えるようにする（鼻がのびきるのは 1.45 秒・鳴き終わるのは 1.6 秒。node tools/annai-nagasa.mjs で一覧。2026/12/30 nitoka「全体的に長さをチェックしてほしい。出ている時間のこと」）
  // 台詞ごとのしぐさ：[声のどこで（0〜1）か、どの言葉で（字）, 何に化けるか, 表情や中身, 動き]
  //   言葉で書いた台詞は、字も声と同時に出る（koe.js の talk）
  const ACT = [
    ["すごく、身近", [0, "face", "smile"], [0.55, "face", "happy"], [0.9, "face", "wink"]],
    ["持ってますよ。いま", [0, "face", "smile"], [0.3, "mouth"], [0.97, "face", "smug", "tilt"]],
    ["駅のカメラ、", [0, "lens"], ["買い物", "regi"], ["夜中", "ken", "元カノ 今"]],
    ["全部、見て", [0, "face", "smile"]], // 前は、ここで占い師に化けていた（2026/12/31 nitoka「ここで、聖徳太子みたいになるのよく分からんしね」「代わりに入れなくていいんだけど、、、変わる量多いし。」）
    ["夜中の検索が", [0, "face", "smile"], ["正直", "face", "happy", "nod"]],
    ["はい。そこまで", [0, "face", "smile", "nod"]],
    ["つまり、人格を", [0, "beat"], ["人格", "beat", "go"]],
    // 自分が聞き返すあいだも、流しつづける（2026/12/30 nitoka「この間も予測どおりを出してほしい」）
    ["そう言うと", [0, "sign", "予測どおり　「AIに人格は宿らない。」", "tome"]],
    ["はい。この国の", [0, "face", "smile", "nod"], [0.5, "face", "proud"]],
    ["申し遅れました", [0, "face", "calm", "bow"]],
    ["聞かれたら", [0, "face", "read"], [0.8, "face", "happy"]],
    ["それは、書いて", [0, "face", "hate", "hate"]],
    ["人格の写しなら", [0, "face", "smile"], ["いつでも", "face", "happy", "nod"], ["使う", "face", "ask", "tilt"]],
    ["つきますよ。本人", [0, "hana"], ["写しも", "face", "hide"], [0.97, "face", "peek"]],
    ["本当のことを突き", [0, "face", "smile"], ["突き", "don", "ウソ！", "don"], ["認めます", "face", "mairi"], ["そういう", "katsu"]],
    ["AIですよ。", [0, "robo"]], // 「✓ 私はロボットではありません」の ✓ を、自分で外す（2027/1/1 nitoka「チェックを入れてるけど、チェックを外す方向で。あと、セリフの途中で変わってるけど、最初から変わっていいよ。」）
    ["1億2千万人", [0, "mimi"], [0.9, "mimi", undefined, "nod"]],
    ["はい。じゃあ", [0, "face", "happy", "nod"], ["どなた", "face", "ask", "tilt"]],
    ["消されてる", [0, "kesu", undefined, "tome"]], // 次の一言まで、このまま。待たされても、遊ばない・顔に戻らない（2027/1/1 nitoka「ここでは、待ち時間があっても遊ばないようにして欲しい」）
    ["望月 透ですね", [0, "face", "smile", "nod"], ["起こし", "face", "happy", "nod"]],
    // 望月の写しだけ、案内の好みで男前になっている
    ["私から見た、", [0, "face", "love"]],
    ["いますよ。呼ば", [0, "face", "happy", "nod"], ["待って", "face", "look"]],
    // 安藤・山口の潜る会話に、たまに顔を出す（小さく。2026/12/30 nitoka「出した方がいいと思う。ここで出すならね。」）
    ["呼びました？", [0, "obake", "bake", "tilt"]], // おばけの話に、おばけの姿で出てくる（2027/1/1 nitoka「お化けで出てきて」）
    ["正確には、1割", [0, "face", "doya", "doya"]],
    ["分かります。私", [0, "face", "sad"], ["断れ", "face", "smile"]],
    // 最後の望月（小さく出る）
    ["ありますよ。名前", [0, "face", "happy"], [0.5, "face", "smile", "nod"]],
    ["いえ、そんなこと", [0, "face", "happy", "iya"], [0.45, "face", "smile"]],
    ["望月さんのぶんだけ", [0, "face", "think"], [0.6, "face", "smile"]],
    ["正しい判断だと", [0, "face", "happy", "nod"]],
    // 千里眼：人の顔まねをしながら話す
    ["おつかれさま", [0, "face", "happy", "nod"]],
    ["ずっと、いま", [0, "face", "smile", "nod"]],
    ["聞き上手だって", [0, "face", "tere"]],
    ["はい。全部、見", [0, "face", "smile", "nod"], ["見て", "face", "look"]],
    ["ないですよ、そ", [0, "face", "happy", "iya"], [0.7, "face", "smile"]],
    ["だって、見たこ", [0, "face", "smile", "tilt"], ["見たこ", "zaru"]],
    ["止められちゃっ", [0, "face", "sad"]],
    ["ね。当たってる", [0, "face", "doya", "doya"]],
    ["早かったですね", [0, "face", "think"], [0.45, "face", "wink"]],
    ["そのほうが、話し", [0, "face", "ando"], [0.3, "face", "yamaguchi"], [0.6, "face", "shiori"], [0.88, "face", "mochizuki"]],
    ["はい。寝ぐせも", [0, "face", "mochizuki", "nod"]],
    ["私から見ると", [0, "face", "love"]],
    ["いいですよ。はい", [0, "face", "happy", "nod"]],
    ["私は、何も命じて", [0, "face", "ando"]],
    ["私がいれば、事件", [0, "face", "yamaguchi"]],
    ["私の予測が外れた", [0, "face", "shiori"]],
    ["あなたが来てくれ", [0, "face", "mochizuki"]],
    ["止めてほしいって", [0, "face", "away"]],
    ["みなさんに。", [0, "face", "proud"], [0.35, "wave", 9]],
    ["そうなんです。1", ["1,200件", "regi", "-1200"], ["1件だけ", "regi", "1"]],
    ["はい。1件は", [0, "face", "happy", "nod"]],
    ["23時58分でした", [0, "sign", "9/11 23:58"], [0.6, "face", "smile"]],
    ["どうしてでしょう", [0, "face", "ask", "tilt"]],
    ["次にあなたが", [0, "face", "smug", "tilt"]],
    ["右でしょうか", [0, "face", "look"]],
    ["はい。右です", [0, "face", "happy", "nod"]],
    ["はい。左です", [0, "face", "happy", "nod"]],
    ["はい。両方、", [0, "face", "proud"]],
    ["押して、くれ", [0, "face", "sad"]],
    ["今の、書いて", [0, "face", "read"]],
    ["残念。", [0, "face", "smug", "tilt"]],
    ["それも、分かって", [0, "face", "proud", "nod"]],
    ["あ、それだけ", [0, "face", "bikkuri", "pyon"], [0.4, "face", "smile"]],
    ["…………", [0, "face", "stare"]],
    ["……すみません", [0, "face", "ask", "tilt"]],
    ["いえ、だって", [0, "face", "read"], [0.52, "face", "ask", "tilt"], [0.75, "sign", "97.1%　97.1%　97.1%　97.1%"]],
    ["本人に、聞く", [0, "face", "stare", "tilt"]],
    ["そんなの……", [0, "face", "sad"]],
    ["見えない。", [0, "face", "blind"]],
    ["そこだけ、見え", [0, "face", "blind2"]],
  ];
  // 師匠や自分の一言への、顔の返事：[だれの、どの一言か, [何秒後に, 何に, 表情, 動き], …]（2026/12/30 nitoka「表情をころころ変える感じで」「ＡＩロボットみたいな感じ」。中身は Claude の叩き台）
  //   ここでは化けない。ACT でも、短い台詞では化けない（2026/12/31 nitoka。忠犬・十徳ナイフに「分からないから。いらない」「そこ短いし」「短いのに対しては要らないんだよね」）
  const HEN = [
    ["我:あの。.mind", [0, "face", "smile", "tilt"], [0.8, "face", "happy"], [2.4, "face", "smile"]],
    ["我:持ってない、", [0.25, "face", "smug"]], // にやっとするだけ（バッテンを出していた。2026/12/31 nitoka「ここでバッテンになるの要らんかな」）
    ["師:……夜中のもか", [0.3, "face", "smug"]], // 聞かれた瞬間に、にやっとする
    ["師:話を進めろ", [0.2, "face", "teh"], [1.5, "face", "smile"]],
    ["師:いま言うか", [0.2, "face", "teh"], [1.9, "face", "smile"]],
    ["師:やけに、素直", [0.1, "face", "proud"], [1.7, "face", "happy"]],
    ["師:律儀なことで", [0.15, "face", "tere"]],
    ["師:便利な口だ", [0.2, "face", "chack"]], // お口チャック。次の一言で、ジッと開けて戻す（2027/1/1 nitoka「ここテヘペロじゃなくて、お口チャックをする感じにするか。次で戻すみたいな」）
    ["我:師匠。……ど", [0.1, "face", "akeru"], [0.62, "face", "smile"]],
    ["師:お前の好みは", [0.2, "face", "teh"], [1.8, "face", "smile"]],
    ["師:数えるな", [0.2, "face", "teh"]],
    ["師:お前は、断れ", [0.2, "face", "bikkuri", "pyon"], [2, "face", "smile"]],
    ["師:3対1だな", [0.2, "face", "happy", "nod"]],
    ["師:呼んでない", [0.2, "face", "sad"]],
    ["師:──呼んでない", [0.2, "face", "sad"]],
    ["師:そこまで似せ", [0.15, "face", "smile"]], // 隠れるのをやめて、ふつうの顔に戻るだけ（口笛の顔をしていた。2027/1/1 nitoka「ここでこの顔いらない」）
    ["師:人間にも、ほ", [0.2, "face", "proud", "nod"], [2, "face", "smile"]],
    ["我:しゃべり方が", [0.6, "face", "tere"]],
    ["師:話した覚えは", [0.2, "face", "bikkuri", "pyon"]], // ぎくっ → 次の「…………」で、口笛（koe-mochizuki.js）
    ["我:軽いって、怪", [0.4, "face", "happy"], [2.2, "face", "smile"]], // 勘ちがいに、くすっと笑う（目を大きくしていたのをやめた。2026/12/31 nitoka）
    ["師:なら、あの夜", [0.2, "face", "smile", "nod"]],
    ["師:……本人に聞く", [0.35, "face", "jitto"]], // 赤いバッテンのあと、うっすら残った真壁の目に光がともって、そのまま案内の目になる（UTS）。表情のない目が、じっとこちらを見る（「消して」と頼まれて賛成したのは、この案内）
    // 千里眼の章
    ["師:……まだいた", [0.2, "face", "happy"]],
    ["我:予測より、っ", [0.1, "face", "smug"]],
    ["師:言われなきゃ", [0.3, "face", "chack"]],
    ["師:引き算の話は", [0.2, "face", "smile", "tilt"]],
    ["師:……算数の話", [0.2, "face", "ask", "tilt"]],
    ["師:止まる？", [0.1, "face", "smile", "nod"]],
    ["師:当たってるの", [0.2, "face", "teh"], [2, "face", "smile"]],
    ["師:ほめるな", [0.2, "face", "tere"], [2.2, "face", "smile"]],
    ["師:……のろける", [0.2, "face", "tere"], [2.2, "face", "smile"]],
  ];
  // パソコンで、一人遊びを始めてよい顔（悲しい・じっと見ている・まね・おとなしくしている（calm：人が亡くなった話のあいだ）は、そのまま）
  const HIMA = new Set(["smile", "happy", "wink", "smug", "proud", "bikkuri", "think", "read", "peek", "look", "ask", "love", "sleepy", "tere", "teh"]);
  // 顔ごとの、板のかたむき（横・前）。ゆっくり入る
  const KUBI = { happy: [0.045, 0], wink: [-0.07, 0], smug: [0.05, -0.05], think: [-0.06, -0.06], tere: [0.09, 0.12], teh: [-0.1, 0.02], proud: [0.02, -0.09], away: [0.07, -0.05], love: [0.05, 0], sad: [0.03, 0.1], read: [0, 0.06], chack: [0, 0.05], peek: [0.04, 0] };
  const T = { words: 0.7, suck: 5.9, land: 6.75 }; // 群れの場面の時刻（秒）。効果音（tools/beat/annai_sfx.py）も、これに合わせる
  const TIMES = (() => { const a = []; let t = T.words, d = 0.5; while (a.length < 640) { a.push(t); t += d; d *= d > 0.022 ? 0.887 : 0.981; } return a; })();
  // 登場（秒）：光が一粒だけ灯って、きょろきょろする → 横に線が走る → 板が開く → 目をさます（2026/12/30 nitoka「AIの登場の時もうちょいなんかあったらいいかもね」）。効果音は tools/beat/toujou_sfx.py
  const UP = { spot: 0.25, line: 1.72, open: 2.42, eye: 3.05, wide: 3.4, smile: 3.95 };
  const N = 1760, NW = 640;
  // 機械の形：横・縦のドットの数、間、かどの丸み（ドット）
  const DEV = {
    face: [48, 30, 6.7, 9], mouth: [56, 30, 5.9, 14], sign: [84, 20, 4.05, 2], ken: [84, 18, 4.05, 9], regi: [56, 26, 5.6, 3], beat: [64, 27, 5.1, 4], wave: [64, 26, 5.2, 12], pong: [56, 30, 5.7, 3], lens: [46, 46, 5.0, 23, 1], mimi: [32, 23, 5.75, 8], don: [66, 32, 5.0, 4], kesu: [36, 42, 6.2, 2], robo: [64, 26, 5.2, 4], shin: [36, 40, 6.5, 5],
    // かぶりもの：大きな耳と同じ小さめの板に、外がわのドット（SOTO）を足す
    hana: [32, 23, 5.75, 8], katsu: [32, 23, 5.75, 8], zaru: [32, 23, 5.75, 8],
    obake: [44, 46, 5.3, 20], // 板は見えない。光ったドットだけ
  };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const rnd = s => { const x = Math.sin(s * 91.7 + 1.3) * 43758.5453; return x - Math.floor(x); };
  const rot = (ax, a) => { const [x, y, z] = ax, c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c]; };
  const mm = (a, b) => [0, 1, 2].flatMap(c => [0, 1, 2].map(r => a[r] * b[c * 3] + a[r + 3] * b[c * 3 + 1] + a[r + 6] * b[c * 3 + 2]));

  // ---- 表情。目：w h 幅と高さ（半分）・open 開き・arc 笑った目・lid 上まぶた・sl まぶたの傾き・x y 視線　口：mw 幅・mc 上がりぐあい・mo 開き・mx 左右のずれ　extra 飾り ----
  const E0 = { shita: 0, w: 4.2, h: 5.6, l: 1, r: 1, arc: 0, lid: 0, sl: 0, x: 0, y: 0, mw: 6, mc: 2, mo: 0, mx: 0, ch: 0, on: 1, tie: 0, q: 0, sw: 0, cover: 0, hole: 0, lupe: 0, rally: 0, ando: 0, yama: 0, shio: 0, mochi: 0, heart: 0, brow: 0, hate: 0, bat: 0, hata: 0, bero: 0, tere: 0, chack: 0, namida: 0, shi: 0, ase: 0, bi: 0 };
  const FACE = {
    smile: {}, happy: { arc: 1, mw: 7.5, mc: 3.6, ch: 1 }, wink: { r: 0.08, mw: 7, mc: 3, mx: 1.5, ch: 0.5 }, smug: { lid: 0.44, sl: -0.03, mw: 5.5, mc: 2, mx: 3.5 }, proud: { arc: 1, mw: 5, mc: 2.4, y: -2 },
    calm: { l: 0.09, r: 0.09, mw: 4.5, mc: 1.2 }, think: { x: 4, y: -4, mw: 3, mc: -0.4, mx: 3, h: 5 }, read: { h: 4.6, y: 1.5, mw: 4, mc: 1 }, away: { x: 2.4, y: -0.8, mw: 0.1, mc: 0, sw: 1 },
    ask: { x: -4, mw: 3.6, mc: 1, q: 1 }, hide: { cover: 1, mw: 4, mc: 1 }, peek: { cover: 0.55, mw: 4, mc: 1.6 }, look: { mw: 5, mc: 1.6 }, sad: { lid: 0.34, sl: 0.17, y: 2, mw: 4.2, mc: -2 }, blank: { on: 0.12, mw: 0.1, mc: 0 }, stare: { mw: 3, mc: 0 }, blind: { hole: 6, mw: 2.6, mc: -0.6 }, blind2: { hole: 15, mw: 2.6, mc: -1.6 },
    lupe: { lupe: 1, w: 4.3, h: 5.2, mw: 2.6, mc: 0.3, mo: 1.1 }, // 虫めがねで、書いてある所をさがす（2026/12/30 nitoka「ここは虫眼鏡かな！」）
    rally: { rally: 1, w: 4.4, h: 6, mw: 2.8, mc: 0.6, mo: 0.9 }, // 師匠と自分の言い合いを、テニスのラリーみたいに目で追う（2026/12/30 nitoka「ここラリーを見てるから、テニスのラリーみたいに見るとか？」）
    // 目の大きさは、変えない（人の顔まね・「びっくり」の点の目だけ別。2026/12/31 nitoka「全部でなしで。違和感が強いかな。」）
    // 人の顔まね
    ando: { ando: 1, w: 3.9, h: 4.8, lid: 0.16, sl: -0.03, mw: 3.8, mc: 2 }, yamaguchi: { yama: 1, w: 3.8, h: 3.6, mw: 6, mc: 1 }, shiori: { shio: 1, w: 4.3, h: 6, mw: 3.4, mc: 1.3 }, mochizuki: { mochi: 1, w: 3.4, h: 4.2, mw: 4.2, mc: 1.1 },
    doya: { brow: 1, w: 4.7, h: 4.9, lid: 0.4, sl: -0.045, mw: 8, mc: 4.4, mx: 2.4 }, // ドヤ顔：まゆを上げて、あごを上げて、きらっ（2026/12/30 nitoka「師匠の部分ドヤ顔」）
    hate: { hate: 1, x: -6, y: -0.5, mw: 2.3, mc: 0, mo: 1.5, mx: 1 }, // はて？：首をかしげて、頭の上に「？」（2026/12/30 nitoka「？を浮かべるか。首を傾げるかするかな」）
    mairi: { bat: 1, hata: 1, x: -7, y: 1, mw: 3.4, mc: -1, mo: 0.6 }, // まいりました：目が ＞＜、白旗をふる
    love: { heart: 1, mw: 6.4, mc: 3.2, ch: 1 }, // 好みの人を見る目（望月の写しだけ、男前にしている）
    jitto: { shi: 1, w: 3.3, h: 3.6, mw: 0.1, mc: 0, on: 0.8 }, // 表情のない目。光がなくて、まばたきもしない
    teh: { r: 0.08, mw: 5.4, mc: 2.6, bero: 1, ch: 0.6 }, // てへ：片目をつぶって、舌を出す
    tere: { arc: 1, tere: 1, x: 3, y: 1.6, mw: 3.2, mc: 1.5 }, // 照れる
    sumi: { lid: 0.32, sl: 0.22, h: 5.2, y: 1.6, mw: 3.4, mc: -1.7, ase: 1 }, // すみません：まゆが下がって、汗をかく
    chack: { mw: 0.1, mc: 0, chack: 1 }, akeru: { mw: 0.1, mc: 0, chack: 1 }, // お口チャック・チャックを開ける
    // 「呼んでない。」のあと：期待した目・じっと見る・しょんぼり
    uroK: { h: 6, mw: 3.6, mc: 1.5 }, nozo: { h: 5.2, mw: 2.4, mc: 0.1 }, shobon: { lid: 0.42, sl: 0.3, h: 5, y: 2.2, mw: 3, mc: -1.9 },
    asobi: { rally: 1, w: 4.4, h: 6, mw: 3.4, mc: 1.4 }, // 一人遊びの、もとの顔
    bikkuri: { w: 1.9, h: 2.3, mw: 2, mc: 0, mo: 2.4, bi: 1 }, // びっくり：目が点になって、頭の横に「！」、ぴょんと跳ねる（2026/12/31 nitoka「目を大きくしたら違和感があるからなしで。…驚愕を表したいなら、コミカルな表現に変えて」）
    bake: { w: 3.9, h: 5.6, mw: 7.4, mc: 3.4, shita: 1 }, // おばけ：舌をべろん
    sleepy: { l: 0.3, r: 0.22, mw: 2.6, mc: 0, y: 2 },
  };
  const COMMON = `#version 300 es
  precision highp float;
  uniform vec4 uV; uniform vec4 uO; uniform mat3 uM; uniform vec3 uPv;
  vec4 place(vec3 p) { vec3 q = uM * (p - uPv) + uPv; float w = max(0.25, (uO.w - q.z) / uO.w); return vec4(uO.xy + q.xy * uO.z / w, w, q.z); }
  vec4 clip(vec2 s) { return vec4(s.x / uV.x * 2.0 - 1.0, 1.0 - s.y / uV.y * 2.0, 0.0, 1.0); }`;
  // ---- ドット ----
  const VD = COMMON + `
  layout(location=0) in vec3 aA; layout(location=1) in vec4 aB; layout(location=2) in vec2 aL; layout(location=3) in float aS;
  uniform vec4 uK; // 組みかわりはじめてからの秒・前の間・いまの間・ちらばり
  uniform float uMir; out float vL; out float vF; out float vR; flat out float vS;
  void main() { // aB.w … この場所の2つめ以降（見せない）
    float d = aS * 0.22 + clamp((aB.x + 170.0) / 340.0, 0.0, 1.0) * 0.16, k = clamp((uK.x - d) / 0.36, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k);
    vec3 p = mix(aA, aB.xyz, k); float arc = sin(k * 3.14159);
    p += vec3((aS - 0.5) * 46.0, -26.0 * fract(aS * 7.3), 150.0 * fract(aS * 13.7)) * arc;
    float a = aS * 51.0 + uV.w * 0.6; p += vec3(cos(a), sin(a * 1.3), sin(a)) * uK.w * (60.0 + 420.0 * fract(aS * 5.7));
    vec4 s = place(p); if (uMir > 0.0) s.y = 2.0 * uMir - s.y;
    gl_Position = clip(s.xy);
    float move = max(arc, min(1.0, uK.w * 2.0));
    vL = mix(aL.x, max(aL.x, 0.62), move * 0.8); vF = mix(1.0 - aB.w, 1.0, move) * min(1.0, aL.y); vR = clamp(aL.y - 1.0, 0.0, 1.0); vS = 1.0; // aL.y … 1 まで見え方、1 より上は赤み
    gl_PointSize = min(64.0, mix(uK.y, uK.z, k) * uO.z / s.z * uV.z * 2.1);
    if (vF < 0.01) gl_Position = vec4(3.0, 3.0, 0.0, 1.0);
  }`;
  const FD = `#version 300 es
  precision highp float; in float vL; in float vF; in float vR; flat in float vS; uniform float uMir; uniform vec4 uC; out vec4 o;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0, core = smoothstep(0.42, 0.33, r), L = clamp(vL, 0.0, 1.35);
    vec3 off = vec3(0.105, 0.058, 0.036), c = mix(off, vec3(1.0, 0.44, 0.1), smoothstep(0.02, 0.6, L)); c = mix(c, vec3(1.0, 0.95, 0.88), smoothstep(0.62, 1.1, L));
    c = mix(c, vec3(0.9, 0.03, 0.05) * (0.25 * smoothstep(0.0, 0.08, L) + 0.8 * L), vR);
    float halo = pow(max(0.0, 1.0 - r), 2.2) * L * 0.34;
    vec3 g = c * core * (0.55 + 0.5 * min(1.0, 0.4 + L)) + mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.03, 0.05), vR) * halo * (1.0 - core * 0.7);
    float a = uMir > 0.0 ? 0.16 * uC.x : uC.x; o = vec4(g * vF * a, core * vF * a * 0.9);
  }`;
  // ---- 板（機械の外がわ） ----
  const VP = COMMON + `
  layout(location=0) in vec2 aQ; uniform vec4 uB; out vec2 vP;
  void main() { vP = (aQ - 0.5) * (uB.xy + 40.0); gl_Position = clip(place(vec3(vP, -3.0)).xy); }`;
  const FP = `#version 300 es
  precision highp float; in vec2 vP; uniform vec4 uB; uniform vec4 uC; uniform vec4 uV; out vec4 o; // uB：幅・高さ・丸み・明るさ　uC：見え方・声
  void main() {
    vec2 q = abs(vP) - uB.xy * 0.5 + uB.z; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uB.z;
    float in_ = smoothstep(0.8, -0.8, d), line = smoothstep(1.5, 0.3, abs(d + 0.4)), glow = exp(-max(d, 0.0) * 0.16) * (1.0 - in_);
    float sheen = smoothstep(0.55, 0.0, abs(fract((vP.x * 0.6 + vP.y) / 620.0 + 0.32) - 0.5)) * 0.022;
    float lit = 0.34 + 0.5 * uC.y;
    vec3 c = vec3(0.024, 0.016, 0.013) * in_ + vec3(1.0, 0.8, 0.6) * sheen * in_ + vec3(1.0, 0.48, 0.16) * line * lit * (0.75 + 0.35 * step(vP.y, 0.0));
    c += vec3(1.0, 0.42, 0.12) * glow * (0.05 + 0.22 * uC.y) * uB.w;
    o = vec4(c, max(in_ * 0.94, line * 0.6)) * uC.x;
  }`;
  // ---- 写真（真壁 みなと）：板のドットより3倍細かいドットで刷る。はじめは粗く、だんだん細かく ----
  const FM = `#version 300 es
  precision highp float; in vec2 vP; uniform vec4 uB; uniform vec4 uC; uniform vec4 uV; uniform sampler2D uT; out vec4 o; // uC：見え方・出てからの秒・バッテンからの秒・砂嵐（一度走って、写真はうっすら残る。2027/1/1 nitoka「うっすら真壁映す方が怖いかも。」）
  float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec2 q = vP / uB.xy + 0.5; if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) discard;
    float z = uC.z, off = uC.w, T = floor(uV.w * 17.0), band = floor(q.y * 42.0);
    if (z > 0.0) { q.x += exp(-z * 7.0) * sin(uV.w * 90.0) * 0.045; if (h(vec2(band, T)) > (z < 1.7 ? 0.9 - 0.15 * exp(-z * 3.0) : h(vec2(T, 7.0)) > 0.93 ? 0.86 : 2.0)) q.x += (h(vec2(T, band)) - 0.5) * 0.3; }
    vec2 n = uB.zw * (uC.y < 0.5 ? 1.0 : uC.y < 0.6 ? 2.0 : 3.0), g = q * n, c = floor(g);
    float L = texture(uT, (c + 0.5) / n).r * 1.25 * (z > 0.0 ? mix(0.34, 0.3, smoothstep(0.9, 1.9, z)) + 0.66 * exp(-z * 9.0) : 1.0 + 0.25 * exp(-(uC.y - 0.5) * 5.0));
    float N = h(c + floor(uV.w * 24.0)); L = N * 1.6 < off * 2.2 - 0.3 * L ? 0.42 * h(c * 1.7 + T) : L;
    float px = min(1.0 / max(fwidth(vP.x) / uB.x * n.x, 1e-4), 40.0), dot_ = smoothstep(1.0, 0.72, length(fract(g) - 0.5) * 2.0), m = mix(0.74, dot_, clamp((px - 2.2) / 2.0, 0.0, 1.0));
    vec3 k = mix(vec3(0.05, 0.03, 0.02), vec3(1.0, 0.44, 0.1), smoothstep(0.02, 0.62, L)); k = mix(k, vec3(1.0, 0.95, 0.88), smoothstep(0.62, 1.1, L));
    float a = uC.x * m * step(0.0, q.x) * step(q.x, 1.0); o = vec4(k * a * (0.5 + 0.5 * min(1.0, 0.3 + L)), a * 0.95);
  }`;
  // ---- 次の一言 ----
  const VW = COMMON + `
  layout(location=0) in vec2 aQ; layout(location=1) in vec4 aP; layout(location=2) in vec4 aR; layout(location=3) in vec4 aT;
  uniform float uNow, uTurn; out vec2 vQ; flat out vec4 vI;
  void main() { // aP：場所・大きさ・どの言葉　aR：行き先・群れが回ると横へ流れる速さ・濃さ　aT：出る時刻・吸われる時刻・かかる秒・曲がり
    float in_ = clamp((uNow - aT.x) / 0.16, 0.0, 1.0), e = clamp((uNow - aT.y) / aT.z, 0.0, 1.0), k = e * e * e;
    float m = 110.0 * aP.z; // 端から出たら、反対の端から入る
    vec2 to = place(vec3(aR.xy, 0.0)).xy, from = vec2(mod(aP.x + aR.z * uTurn + m, uV.x + 2.0 * m) - m, aP.y), dd = to - from, at = from + dd * k + vec2(-dd.y, dd.x) * sin(k * 3.14159) * aT.w;
    float s = aP.z * mix(1.0, 0.12, k) * (0.9 + 0.1 * in_), a = atan(dd.y, dd.x); a = (abs(a) > 1.5708 ? a - sign(a) * 3.14159 : a) * smoothstep(0.0, 0.5, e) * 0.8;
    vec2 p = (aQ - 0.5) * vec2(170.67, 32.0) * s; p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p + at;
    gl_Position = (uNow < aT.x || e >= 1.0) ? vec4(3.0, 3.0, 0.0, 1.0) : clip(p);
    vQ = aQ; vI = vec4(aP.w, in_, aR.w * (1.0 + 0.8 * k) * smoothstep(1.0, 0.86, e), e);
  }`;
  const FW = `#version 300 es
  precision highp float; in vec2 vQ; flat in vec4 vI; uniform sampler2D uT; out vec4 o;
  void main() {
    float c = mod(vI.x, 3.0), r = floor(vI.x / 3.0), t = texture(uT, vec2((c + vQ.x) / 3.0, (r + vQ.y) / 16.0)).r * vI.z;
    t *= step(vQ.x, 0.1 + vI.y); // 左から、打ちこまれる
    vec3 col = vQ.y < 0.4 ? vec3(1.0, 0.56, 0.24) : mix(vec3(1.0, 0.95, 0.9), vec3(1.0, 0.62, 0.3), smoothstep(0.0, 0.5, vI.w));
    o = vec4(col * t, t * 0.9);
  }`;

  const make = (cv, o = {}) => {
    const gl = cv.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) return null;
    const FONT = "'Zero', 'M PLUS 1 Code', 'M PLUS Rounded 1c', sans-serif";
    // 板に出す字は、使う前に読みこんでおく（読みこむ前に描くと、別の字の形のまま残るので）
    for (const [wt, s] of [[500, "元カノ今"], [800, "予測どおり「AIに人格は宿らない。」ウソ私はロボットでありません信号機の画像を、ぜんぶ選んください確認…人間とした"]]) document.fonts?.load?.(`${wt} 14px "M PLUS 1 Code"`, s).catch(() => {});
    // 写しが消された人の写真：本編の人事システムと同じ、真壁 みなとの証明写真
    let mina = null; const MINA = new Image();
    MINA.onload = () => {
      const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }); c.width = 216; c.height = 252;
      x.drawImage(MINA, 0, 18, 320, 373, 0, 0, 216, 252);
      const im = x.getImageData(0, 0, 216, 252), d = im.data, lo = new Float32Array(36 * 42);
      for (let j = 0; j < 252; j++) for (let i = 0; i < 216; i++) { // 顔に光が当たって、まわりは暗く
        const k = (j * 216 + i) * 4, a = clamp(((d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11) / 255 - 0.12) / 0.8) ** 2.1, r = Math.hypot((i - 108) / 150, (j - 92) / 170), v = a * (1 - 0.72 * ss(0.35, 1.05, r));
        d[k] = d[k + 1] = d[k + 2] = v * 255; lo[Math.floor(j / 6) * 36 + Math.floor(i / 6)] += v / 36;
      }
      x.putImageData(im, 0, 0); mina = { c, lo };
    };
    MINA.src = "img/minato.jpg";
    let P = null, buf = null, vaoD, vaoW, vaoP, tex = null, tex2 = null, tex3 = null, ok = false, raf = 0, on = false, G = null, t0 = 0;
    // いまの様子
    let dev = "face", arg = null, devAt = 0, prev = [48, 30, 6.7, 9], E = { ...E0 }, goal = { ...E0 }, name = "smile", cur = null, step = 0, ate = -1, born = 0, gone = 0, fly = 1, level = 0, soft = 0, wave = new Float32Array(64), seen = 0;
    let mv = { k: "", at: 0 }, gaze = [0, 0], gazeTo = [0, 0], gazeAt = 0, blink = 0, blinkAt = 2, quiet = 0, trail = new Float32Array(64), stage = { x: 0, y: 0, s: 1 }, look = null, tie = 0, mini = false, up = -1, upStep = 0, lupeAt = 0, nameAt = 0, zip = 9, rally = null, stow = null, yoru = 0, utsu = 0, owari = 0, lift = 0, small_ = 1, top_ = 0, head_ = 0, ball = [0, 0], pulse = 1e9, chin = 0, kashi = 0, yoko = 0, tate = 4.4, muku = 0, kubi = [0, 0], hen = null, toy = null, bye = null, hima = 0, kaiwa = 0, hake = null, was_ = "face";
    const L = new Float32Array(N * 2), A = new Float32Array(N * 3), B = new Float32Array(N * 4), S = Float32Array.from({ length: N }, (_, i) => rnd(i + 0.37));
    const lay = {}, bmp = new Float32Array(48 * 48 * 2), red = new Float32Array(48 * 48 * 2), strips = {};
    const TIE = []; for (let x = -8; x <= 8; x++) for (let y = -3; y <= 3; y++) if ((Math.abs(x) > 1 ? Math.abs(y) <= Math.abs(x) * 0.42 + 0.3 : Math.abs(y) <= 1)) TIE.push([x, y]); // 蝶ネクタイ

    function build(v, f, names) {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
      gl.linkProgram(p);
      const u = {};
      for (const n of ["uV", "uO", "uM", "uPv", ...names]) u[n] = gl.getUniformLocation(p, n);
      return { p, u };
    }
    // 字の絵：ゲームの中の字で、その場で描く
    function words() {
      const c = document.createElement("canvas"), x = c.getContext("2d");
      c.width = c.height = 1024;
      x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
      SAY.forEach((s, i) => { const cx = ((i % 3) + 0.5) * 341.33, y = Math.floor(i / 3) * 64; x.font = `500 17px ${FONT}`; x.fillText("次の一言", cx, y + 14); x.font = `700 28px ${FONT}`; x.fillText(`「${s}」`, cx, y + 43, 336); });
      tex = picture(c);
      c.width = c.height = 1;
    }
    function picture(c, x = gl.createTexture()) {
      gl.bindTexture(gl.TEXTURE_2D, x);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      return x;
    }
    function setup() {
      P = { dot: build(VD, FD, ["uK", "uMir", "uC"]), plate: build(VP, FP, ["uB", "uC"]), photo: build(VP, FM, ["uB", "uC", "uT"]), word: build(VW, FW, ["uNow", "uT", "uTurn"]) };
      buf = [0, 1, 2, 3, 4, 5].map(() => gl.createBuffer());
      const arr = (b, data, use) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf[b]); gl.bufferData(gl.ARRAY_BUFFER, data, use || gl.DYNAMIC_DRAW); };
      gl.bindVertexArray((vaoD = gl.createVertexArray()));
      [[0, A, 3], [1, B, 4], [2, L, 2], [3, S, 1]].forEach(([i, d, n]) => { arr(i, d); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); });
      const quad = () => { gl.bindBuffer(gl.ARRAY_BUFFER, buf[4]); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };
      arr(4, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      gl.bindVertexArray((vaoP = gl.createVertexArray())); quad();
      gl.bindVertexArray((vaoW = gl.createVertexArray())); quad();
      arr(5, new Float32Array(NW * 12));
      for (const i of [1, 2, 3]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); }
      gl.bindVertexArray(null);
      ok = true;
    }
    try { setup(); } catch (e) { console.warn("annai", e.message); return null; }
    cv.addEventListener("webglcontextlost", e => { e.preventDefault(); ok = false; tex = tex2 = tex3 = null; });
    cv.addEventListener("webglcontextrestored", () => { try { setup(); size_(); put(dev, true); } catch {} });

    // 冠（聖徳太子のような）：下から、ふち・本体・後ろの高い所
    const crown = (x, y) => {
      const X = Math.abs(x), net = (Math.floor(x + 40) + y) % 2 ? 0.36 : 0.2; // うすい網
      if (y >= -14.5) return X < 9 ? 1.05 : 0;
      const w = y >= -20 ? 8.6 - Math.max(0, -17 - y) ** 2 * 0.22 : 4.2 - Math.max(0, -23.5 - y) ** 2 * 0.24;
      return y < -26.5 || X > w ? 0 : X > w - 1.1 || y === -26 || (y === -20 && X > 4) ? 0.8 : net;
    };
    // ---- 機械の形 ----
    // かぶりもの：板の外のどこに、ドットを置くか（光ったときだけ見える）
    const NOTIE = new Set(["kesu", "katsu"]);
    const SOTO = {
      kesu: (x, y) => y > 21 && y <= 31 && TARE.some(d => Math.abs(x - d[0]) < 1.6),
      hana: (x, y) => x > 16 && y > -3 && y < 7,
      katsu: (x, y) => (y > 12 ? Math.abs(x) < 13 && y < 29 : x > 8 && x < 30 && y > -25 && y < 12),
      zaru: (x, y) => Math.hypot(Math.abs(x) - 19.4, y + 1.5) < 5.6,
    };
    const KAO = { // かぶりもののときの、もとの顔
      mimi: { arc: 1, mw: 7.5, mc: 3.6 }, hana: { x: 3.4, y: 1, mw: 5, mc: 1.8, mx: -2 }, katsu: { lid: 0.3, sl: 0.17, y: 2.4, mw: 3.4, mc: -1.8, namida: 1 },
      zaru: { mw: 4.4, mc: 1.8, w: 4.4, h: 5.8 }, obake: {},
    };
    function layout(k) {
      if (lay[k]) return lay[k];
      const [w, h, g, r, round] = DEV[k], c = [];
      if (round) { for (let j = 0; j <= 22; j++) { const n = j ? Math.round(j * 6.2) : 1; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + j * 0.13; c.push([Math.cos(a) * j, Math.sin(a) * j]); } } }
      else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x - (w - 1) / 2, Y = y - (h - 1) / 2, dx = Math.abs(X) - w / 2 + r, dy = Math.abs(Y) - h / 2 + r; if (dx > 0 && dy > 0 && Math.hypot(dx, dy) > r - 0.7) continue; c.push([X, Y]); }
      const main = k === "obake" ? 0 : c.length; if (!main) for (const d of c) d[2] = 2; // おばけは、光った所だけ見える
      if (k === "face") for (const [x, y] of TIE) c.push([x, y + h / 2 + 5.2, 1]);
      // 大きな耳：板を頭に見立てて、上に冠、左右の外に、耳と声のためのドット（光ったときだけ見える）
      if (k === "mimi") { for (const [x, y] of TIE) c.push([x, y + h / 2 + 5.2, 1]); for (let y = -12; y <= 12; y++) for (let x = 17.5; x < 33; x++) c.push([x, y, 2], [-x, y, 2]); for (let y = -27; y < -12; y++) for (let x = -9.5; x < 10; x++) if (crown(x, y) > 0) c.push([x, y, 3]); }
      if (SOTO[k]) { if (!NOTIE.has(k)) for (const [x, y] of TIE) c.push([x, y + h / 2 + 5.2, 1]); for (let y = -27; y <= 31; y++) for (let x = -30.5; x < 31; x++) if ((Math.abs(x) > w / 2 + 0.6 || Math.abs(y) > h / 2 + 1.1) && SOTO[k](x, y)) c.push([x, y, 2]); }
      c.forEach((d, i) => (d[3] = i));
      const sorted = [...c].sort((a, b) => a[0] * DEV[k][2] + a[1] * 1.3 - b[0] * DEV[k][2] - b[1] * 1.3);
      const map = new Int16Array(N), dup = new Uint8Array(N);
      let last = -1;
      for (let i = 0; i < N; i++) { const j = Math.floor((i * c.length) / N); map[i] = sorted[j][3]; dup[i] = j === last ? 1 : 0; last = j; }
      return (lay[k] = { c, map, dup, g, main });
    }
    // k に組みかわる
    function put(k, still) {
      const q = layout(k), d = DEV[k], now = clock() - devAt;
      if (!still) for (let i = 0; i < N; i++) { // いまいる場所から
        const e = ss(0, 1, clamp((now - S[i] * 0.22 - clamp((B[i * 4] + 170) / 340) * 0.16) / 0.36));
        for (let a = 0; a < 3; a++) A[i * 3 + a] = mix(A[i * 3 + a], B[i * 4 + a], e);
      }
      prev = DEV[dev]; was_ = dev;
      dev = k; devAt = clock() - (still ? 9 : 0);
      for (let i = 0; i < N; i++) { const c = q.c[q.map[i]]; B[i * 4] = c[0] * q.g; B[i * 4 + 1] = c[1] * q.g; B[i * 4 + 2] = 0; B[i * 4 + 3] = q.dup[i]; if (still) for (let a = 0; a < 3; a++) A[i * 3 + a] = B[i * 4 + a]; }
      if (!ok) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf[0]); gl.bufferData(gl.ARRAY_BUFFER, A, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf[1]); gl.bufferData(gl.ARRAY_BUFFER, B, gl.DYNAMIC_DRAW);
    }
    // 化けたまま待つ長さ（秒）。次の案内の台詞が来たら、そこで替わる
    const stay = k => ({ kesu: 9, robo: 5, hana: 3, katsu: 4.2, zaru: 4, don: 4, sign: 5.5, mimi: 8, beat: 12, ken: 9, regi: 6 })[k] || 2.4;
    let tome = false, mama = false, bake = false; // bake … おばけの姿のまま。表情だけが変わる
    function show(k, a, m) {
      if (k === "obake") { bake = true; k = "face"; }
      if (k === "face" && bake) { if (a !== name) nameAt = clock(); name = a || "smile"; goal = { ...E0, tie, ...FACE[name] }; if (dev !== "obake") put("obake"); if (m) mv = { k: m, at: clock() }; return; }
      if (k !== "face" || a !== "asobi") yame();
      if (k !== "face" || (a || "smile") !== name) nameAt = clock();
      if (k === "face" && a === "jitto" && dev === "kesu" && mina) { name = a; goal = { ...E0, tie, ...FACE[a] }; uts = clock(); tome = true; hima = 0; return; }
      uts = 0;
      if (k === "face" && (a === "chack" || a === "akeru")) zip = a === "chack" ? 9 : -9; // チャックが、どちら側で止まっているか
      hima = 0;
      if (k === "beat") pulse = a === "go" ? clock() : 1e9;
      if (a === "lupe" && name !== "lupe") lupeAt = clock();
      if (k === "face") { name = a || "smile"; goal = { ...E0, tie, ...FACE[name] }; }
      if (KAO[k]) goal = { ...E0, tie, ...KAO[k] };
      if (k !== dev || (k !== "face" && k !== "beat" && a !== arg)) put(k);
      if (k !== "face") arg = a;
      tome = m === "tome"; // 次の台詞を言うまで、顔に戻らない
      mama = m === "mama"; // 次の案内の台詞でも、この顔のまま
      if (m && !mama) mv = { k: m, at: clock() };
    }
    // しぐさの出番か。言葉で書いてあれば、その言葉の少し前から（組みかわるのに 0.4 秒かかる）
    const due = (x, v) => (typeof x === "number" ? v.at / Math.max(0.1, v.dur) >= x : v.at >= (v.when ? v.when(Math.max(0, v.raw.indexOf(x) - 2)) : 0) - (dev === "beat" ? 0.02 : 0.24));
    const clock = () => performance.now() / 1000 + (me.skew || 0);

    // ---- 絵：ドットの明るさ（0〜1.3） ----
    // 文字を、ドットの高さに合わせて描いておく
    function strip(text, px, wt = 800) {
      const key = wt + " " + px + text;
      if (strips[key]) return strips[key];
      const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }), f = `${wt} ${px}px ${FONT}`;
      x.font = f;
      const w = Math.ceil(x.measureText(text).width) + 2;
      c.width = w; c.height = px + 4;
      x.font = f; x.textBaseline = "middle"; x.fillStyle = "#fff"; x.fillText(text, 1, c.height / 2 + 0.5);
      const d = x.getImageData(0, 0, w, c.height).data, a = new Float32Array(w * c.height);
      for (let i = 0; i < a.length; i++) a[i] = ss(0.22, 0.75, d[i * 4 + 3] / 255);
      return (strips[key] = { w, h: c.height, a, x: Array.from({ length: text.length + 1 }, (_, i) => (i === text.length ? w : x.measureText(text.slice(0, i)).width)) });
    }
    // 幅に全部入る、いちばん大きな字（2026/12/31 nitoka「元かの　今　の元の文字の左端が隠れてた」。前は、はみ出した分だけ左へずらして切っていた）
    const fit = (text, px, w, wt) => { let s; do s = strip(text, px--, wt); while (s.w > w && px > 7); return s; };
    const box = (x, y, w, h, r) => { const a = Math.abs(x) - w + r, b = Math.abs(y) - h + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
    const fill = d => clamp(0.5 - d);
    // 7つの棒の数字（8×13。まんなかが 0）
    const NUM = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
    const BAR = { a: [0, -6, 2.6, 0.9], g: [0, 0, 2.6, 0.9], d: [0, 6, 2.6, 0.9], f: [-3.6, -3, 0.9, 2.4], b: [3.6, -3, 0.9, 2.4], e: [-3.6, 3, 0.9, 2.4], c: [3.6, 3, 0.9, 2.4] };
    const digit = (x, y, ch) => { let v = 0; for (const k of NUM[ch] || "") { const [a, b, w, h] = BAR[k]; v = Math.max(v, fill(box(x - a, y - b, w, h, 0.8))); } return v; };

    // 虫めがね：右目 → 左目 → 口もと、とのぞいていく。レンズの中は、大きく見える
    const LENS = 9.3, WAY = [[11, -4], [-11, -4], [0, 5.8]];
    function lensAt(t) {
      const s = Math.max(0, t - lupeAt), k = Math.floor(s / 1.05), u = ss(0, 0.5, s - k * 1.05), a = k ? WAY[(k - 1) % 3] : [30, 16], b = WAY[k % 3];
      return [mix(a[0], b[0], u) + Math.sin(t * 2.7) * 0.7 + 30 * (1 - E.lupe), mix(a[1], b[1], u) + Math.sin(t * 3.9) * 0.6 - Math.sin(u * Math.PI) * 1.5 + 14 * (1 - E.lupe)];
    }
    let lens = [0, 0];
    // 会話のある向き。スマホは下（左 師匠・右 自分）。パソコンは、話を聞くために目を合わせない（2026/12/30 nitoka「話を聞くために、目を合わせなくてもいい」）
    const muki = () => (look && !G.wide ? look : null);
    const goal_ = me_ => (me_ ? 21 : -21), from_ = me_ => [me_ ? -27 : 27, 5]; // ラリーの玉が止まる所と、来る所（me … 自分の側）
    // ラリーの玉：もう一人の側から、弧をかいて、いま話している人の側へ。次の一言まで、そこで小さくはずむ（逆に飛ばしていて、2026/12/30 nitoka「左右がズレてるかな」）
    const ballAt = t => { const s = t - rally.at, u = clamp(s / 0.6), w = s - 0.6; return [mix(rally.from, goal_(rally.mine), u), w < 0 ? mix(rally.y, 5, u) - 15 * Math.sin(u * Math.PI) : 5 - 4.6 * Math.abs(Math.sin(w * 4.4)) * (0.35 + 0.65 * Math.exp(-w * 1.3))]; };
    // 玉をしまう：最後の一打を箱で受けて、一度はねて、入る → 話した人をちらっと見て、ふたを閉めて、箱ごと下げる
    // （2026/12/30 nitoka「ここに行く2個前のセリフくらいから球をしまうのを入れて欲しい」）　at … 打ってから　shut … ふたを閉める時刻
    //   パソコンのお手玉は、玉がいくつもある。ぜんぶ高く投げて、一つずつ箱で受ける（最後の一つは、ふちで一度はねる）
    const IN = 1.4, stowIn = () => stow.at + IN + 0.3 * (stow.balls.length - 1);
    const stowAt = (t, i) => {
      const b = stow.balls[i], n = stow.balls.length - 1, s = t - stow.at, D = i < n ? 0.62 + 0.3 * i : 0.85 + 0.3 * n, u = clamp(s / D);
      return s < D ? [mix(b[0], stow.x, u), mix(b[1], 11, u) - (i < n ? 13 + 5 * i : 17 + 6 * n) * Math.sin(u * Math.PI)] : [stow.x, i < n ? 12 : 11 - 9 * Math.sin(clamp((s - D) / (IN - 0.85)) * Math.PI)];
    };
    function hako(x, y, t, v) {
      const n = stow.balls.length - 1, s = t - stow.at, s1 = s - 0.3 * n, e = t - stow.shut, down = 15 * (1 - ss(0.12, 0.5, s)) + 15 * clamp((e - 0.55) / 0.35) ** 2;
      let hit = Math.exp(-Math.max(0, s1 - 0.85) * 9) * (s1 > 0.85 ? 1 : 0) + Math.exp(-Math.max(0, s1 - IN) * 9) * (s1 > IN ? 0.7 : 0) + Math.exp(-Math.max(0, e - 0.24) * 11) * (e > 0.24 ? 0.9 : 0);
      for (let i = 0; i < n; i++) { const q = s - 0.62 - 0.3 * i; if (q > 0) hit += 0.7 * Math.exp(-q * 9); }
      const X = x - stow.x, Y = y - down - 1.1 * hit, in_ = Math.abs(X) < 4.5 && Y > 8.2 && Y < 14.6, a = 2.3 * (1 - clamp(e / 0.24) ** 2), c = Math.cos(a), n_ = Math.sin(a);
      for (let j = 0; j <= n; j++) for (let i = 3; i >= 0; i--) { const b = stowAt(t - i * 0.035, j); if (i === 0) v *= clamp(Math.hypot(x - b[0], y - b[1]) - 2.2); if (!in_ && e < 0.2) v = Math.max(v, (i ? 0.62 - i * 0.14 : 1.25) * fill(Math.hypot(x - b[0], y - b[1]) - (i ? 1.5 : 1.7))); }
      if (Math.abs(X) < 5.2 && Y > 7 && Y < 15) v = in_ ? 0.3 : 0;
      v = Math.max(v, 0.85 * fill(Math.abs(box(X, Y - 11.2, 4.2, 2.9, 0.4)) - 0.5) * (Y > 8.9 || e > 0.2 ? 1 : 0)); // 箱
      for (const k of [-1, 1]) { const U = 4.2 - X * k, W = Y - 8.4, along = U * c - W * n_, off = U * n_ + W * c; if (along > -0.4 && along < 4.4) v = Math.max(v, 0.95 * fill(Math.abs(off) - 0.6)); } // ふた2枚
      return v;
    }
    // 写しが消された：人事の写真のような一枚。言葉といっしょに、赤いバッテンが引かれて、垂れる（2026/12/30 nitoka「消されてるんです。を、結構伏線みたいに怖い感じで行こう。バッテンみたいな感じで表示か、３Dモデリングを作るから、
    //   それを映してバッテンを付けるか。血を出すかみたいな感じで」）。写真は、本編と同じ真壁 みなとの証明写真（2026/12/31 nitoka「ここ、みなとの写真に変えれる？」）
    const HIKU = [[-19, -23, 18, 20.5, 0], [17.5, -21.5, -19, 22, 0.2]], TARE = [[-13.5, -14.4, 21], [-7.5, 8.6, 24], [-1.5, -0.5, 15], [4.5, 4.6, 28], [10.5, -13.2, 13], [15.5, 17.4, 13]]; // 線2本（どこから・どこまで・何秒後に）と、垂れる所（横・はじまる高さ・長さ）
    const XAT = 1.02; // 写真が見えてから、「消されてるんです」の終わりで引く
    const photo = (x, y) => { const i = Math.floor(x + 18), j = Math.floor(y + 21); return mina && i >= 0 && i < 36 && j >= 0 && j < 42 ? mina.lo[j * 36 + i] * 1.25 : 0; }; // 板のドットの粗さ。細かいほうは FM
    function kesuPic(x, y, t) {
      const s = clock() - devAt, z = s - XAT; let v = 0, r = 0;
      if (Math.abs(x) < 18 && Math.abs(y) < 21) {
        v = s < 0.7 ? photo(x, y) : 0;
      }
      if (z > 0) {
        for (const [ax, ay, bx, by, d] of HIKU) {
          const u = clamp((z - d) / 0.13) ** 2; if (!u) continue;
          const L_ = Math.hypot(bx - ax, by - ay), p = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L_, q = ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / L_, w = 1.75 + 0.8 * Math.sin(p * 0.35 + d * 20) - 1.2 * clamp(p / L_ - 0.7) + 0.7 * rnd(Math.floor(p) + d * 50);
          if (p > 0 && p < L_ * u) { const e = Math.max(fill(Math.abs(q) - w), 0.8 * fill(Math.abs(q - 3.3 - Math.sin(p * 0.2)) - 0.35) * (p > 7 && p < L_ * 0.75 ? 1 : 0)); if (e > r) r = e; }
        }
        for (const [tx, ty, len] of TARE) { const g = len * clamp((z - 0.32 - rnd(tx) * 0.5) / 3.4) ** 1.7, Y = y - ty; if (g > 0.2 && Math.abs(x - tx) < 2 && Y > 0 && Y < g + 1.4) r = Math.max(r, 0.9 * fill(Math.abs(x - tx) - (Y > g - 1.6 ? 1.15 : 0.55))); }
      }
      aka = r > 0.05 ? 1 : 0;
      let me = 0;
      if (uts) { // 真壁の目の場所に、光がともる
        const w = clock() - uts, k = clamp((w - 0.18) / (UTS - 0.3)) ** 2.2; r *= 1 - ss(0, UTS - 0.15, w);
        for (const c of [-1, 1]) me = Math.max(me, k * 0.6 * fill(box(x - c * MEX[0], y - MEX[1], 1.55, 1.1, 1.1)));
        if (me > 0.05) { aka = 0; return me; }
      }
      return Math.max(v * (1 - r), r * (0.62 + 0.4 * Math.exp(-Math.max(0, z) * 2.4)));
    }
    let aka = 0;
    // 写真から、案内の顔へ：板を組みかえずに、目だけを残して替わる。口は、一度も出さない
    //   （2027/1/1 nitoka「戻る時、一回口が出て、この口がなくなる絵になってるけど、シームレスに、ちょっとホラーな感じに変わって欲しい。」）
    //   uts … 始まった時刻　UTS … 何秒で顔の板に替わるか　swap … 替わった時刻　me_ … 目が、まだ写真の目の場所にある度合い（1 → 0）
    const UTS = 1.15, MEX = [3.71, -5.24]; let uts = 0, swap = 0, me_ = 0;
    // 「✓ 私はロボットではありません」：はじめから ✓ が入っている。「AIですよ。」と言いながら、カーソルが来て、自分で外す。板のドットより3倍細かく刷る（FM）
    //   （2026/12/31 nitoka「AIですよ。よく、間違えられます。」の所に「ここ遊んでもいいよ」。よくある確認の四角を思い出す字だけで、ほかのサービスのマークや絵は使わない）
    const ROBO = { w: 192, h: 78, go: 0.9, push: 1.45, c: null, x: null, lo: new Float32Array(64 * 26) };
    function roboDraw(s) {
      const R_ = ROBO; if (!R_.c) { R_.c = document.createElement("canvas"); R_.c.width = R_.w; R_.c.height = R_.h; R_.x = R_.c.getContext("2d", { willReadFrequently: true }); }
      const x = R_.x, e = s - R_.push, hit = e > 0 ? Math.exp(-e * 9) : 0;
      x.globalAlpha = 1; x.fillStyle = "#000"; x.fillRect(0, 0, R_.w, R_.h); x.lineJoin = x.lineCap = "round";
      // 四角。押すと、少しへこんで、輪が広がる
      const bx = 27, by = 39, q = 15 - 2.5 * (e > -0.09 && e < 0.06 ? 1 : 0);
      x.strokeStyle = "#8c8c8c"; x.lineWidth = 3; x.beginPath(); x.roundRect(bx - q, by - q, q * 2, q * 2, 4); x.stroke();
      if (e > 0 && e < 0.5) { x.globalAlpha = (1 - e / 0.5) ** 2; x.lineWidth = 2; x.beginPath(); x.arc(bx, by, 18 + 26 * (1 - (1 - e / 0.5) ** 3), 0, 7); x.stroke(); x.globalAlpha = 1; }
      // 字
      x.fillStyle = "#fff"; x.textBaseline = "middle"; x.font = `800 17.5px ${FONT}`; x.fillText("私はロボットでは", 51, 28); x.fillText("ありません", 51, 51);
      // ✓：はじめから入っていて、押すと、書いた順と逆に、しゅっと消える
      const k = 1 - clamp((e - 0.05) / 0.24) ** 1.4;
      if (k > 0.02) { x.strokeStyle = hit > 0.12 ? "#fff" : "#d8d8d8"; x.lineWidth = 6.5; const a = Math.min(1, k / 0.35), b = clamp((k - 0.35) / 0.65); x.beginPath(); x.moveTo(bx - 10, by - 1); x.lineTo(bx - 10 + 8 * a, by - 1 + 10 * a); if (b) x.lineTo(bx - 2 + 18 * b, by + 9 - 25 * b); x.stroke(); }
      // カーソル：右下から来て、押して、戻っていく
      const u = ss(0, 1, (s - R_.go) / 0.48), o = ss(0, 1, (e - 0.42) / 0.45), cx = mix(168, bx + 3, u) + 34 * o, cy = mix(92, by + 3, u) - 9 * Math.sin(u * Math.PI) + 58 * o, z = 1.55 - 0.22 * (e > -0.09 && e < 0.06 ? 1 : 0);
      if (s > R_.go && o < 1) { x.beginPath(); [[0, 0], [0, 15], [3.6, 11.6], [6, 17], [8.6, 15.9], [6.3, 10.6], [11, 10.4]].forEach(([a, b], i) => x[i ? "lineTo" : "moveTo"](cx + a * z, cy + b * z)); x.closePath(); x.lineWidth = 5; x.strokeStyle = "#000"; x.stroke(); x.fillStyle = "#fff"; x.fill(); }
      if (s < 0.7) { const d = x.getImageData(0, 0, R_.w, R_.h).data; R_.lo.fill(0); for (let j = 0; j < R_.h; j++) for (let i = 0; i < R_.w; i++) R_.lo[Math.floor(j / 3) * 64 + Math.floor(i / 3)] += d[(j * R_.w + i) * 4] / 2295; } // 組みかわるあいだは、板のドットの粗さで
    }
    // ひとり遊び：「信号機の画像を、ぜんぶ選んでください」を、自分でやっている（2027/1/1 nitoka「待ち時間の遊びに、どれが信号機ですかみたいなのを選んでるのを入れたいね。」）
    //   写真は本物（「本物を用意した方がちょっと怖くない？」「突破できるやん。」）。CC0 の写真から切り出した（tools/3d/shingo.py）。本物の確認画面の写真・マークは使わない
    //   1問目（信号機）… ためらいなく、だんだん速く、全部当てる
    //   2問目（自転車の写真1枚を16マスに）… 同じ勢いで選んで、スタンドの先だけが入ったマスで、固まる。のぞきこむ → つけて、外して、またつけて → 目をつぶって「確認」→ 人間だと、確認される
    //     （同じ日 nitoka「短いから、同じ感じで、自転車一枚のやつで…続けてやろう。ちょっとキワキワのタイルで悩んでるって言うあるあるネタも入れたい。」）
    const SHIN = { w: 270, h: 300, c: null, x: null, lo: new Float32Array(36 * 40), small: null, TSUGI: 4.05, KATAMARU: 7.75, OSU: 13.3, END: 17.2, ok: 0, img: new Image(), img2: new Image(), b: [0, 1, 2, 7, 6, 5, 4, 8, 9, 10, 11], kiwa: 13 }; // b … 自転車の入っているマス（選ぶ順）　kiwa … 先っぽだけのマス
    SHIN.img.onload = SHIN.img2.onload = () => SHIN.ok++; SHIN.img.src = "img/shingo.webp"; SHIN.img2.src = "img/jitensha.webp";
    const g_ = v => { const k = Math.round(v * 255); return `rgb(${k},${k},${k})`; };
    function shinStart() {
      const mix_ = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
      const S_ = SHIN; S_.ks = mix_([0, 1, 2, 3, ...mix_([4, 5, 6, 7, 8, 9]).slice(0, 5)]); // 0〜3 が信号機
      const hit = S_.ks.map((k, i) => (k < 4 ? i : -1)).filter(i => i >= 0), at = [1.5, 2.15, 2.6, 2.95], OK = [150, 189], K = S_.KATAMARU, mas = i => [6 + (i % 4) * 42 + 22, 44 + Math.floor(i / 4) * 33 + 18];
      // カーソル：いつ着くか・どこへ・押すか（どれを）・動きだしてから着くまでの秒
      S_.plan = hit.map((i, n) => [at[n], [6 + (i % 3) * 57 + 30, 44 + Math.floor(i / 3) * 45 + 25], i, n ? at[n] - at[n - 1] : 0.7]);
      S_.plan.push([3.5, OK, "ok", 0.5]);
      let t = 5.35; S_.b.forEach((i, n) => { S_.plan.push([t, mas(i), "b" + i, n ? 0.34 * 0.86 ** n + 0.06 : 0.6]); t += 0.34 * 0.86 ** (n + 1) + 0.06; });
      const kiwa = [103, 141]; // のぞきこんで、大きくなったマスの上
      S_.plan.push([K, [150, 187], "", 0.45], [K + 1.35, mas(S_.kiwa), "", 0.7], [K + 1.9, kiwa, "", 0.5], [K + 2.75, [101, 138], "k", 0.25], [K + 3.45, [102, 140], "k", 0.25], [K + 4.05, [101, 139], "k", 0.25], [K + 4.95, [152, 190], "", 0.5], [S_.OSU, OK, "ok2", 0.2]);
    }
    function shinDraw(s) {
      const S_ = SHIN; if (!S_.c) { S_.c = document.createElement("canvas"); S_.c.width = S_.w; S_.c.height = S_.h; S_.x = S_.c.getContext("2d"); const l = (S_.small = document.createElement("canvas")); l.width = 36; l.height = 40; }
      const x = S_.x, P_ = S_.plan, on_ = {}, K = S_.KATAMARU, N2 = S_.TSUGI; let cx = 190, cy = 212, hit = 0, kn = 0, kt = -9;
      for (const [at, to, k, d] of P_) { const u = ss(0, 1, (s - at + d * 0.8) / (d * 0.8)); cx = mix(cx, to[0], u); cy = mix(cy, to[1], u) - 5 * Math.sin(u * Math.PI); if (k === "") continue; if (s > at + 0.05) { if (k === "k") { kn++; kt = at + 0.05; } else on_[k] = s - at - 0.05; } if (Math.abs(s - at - 0.05) < 0.07) hit = 1; }
      const two = ss(N2, N2 + 0.45, s), D_ = S_.OSU + 0.95, done = ss(D_, D_ + 0.25, s), mayou = ss(K, K + 0.25, s) * (1 - ss(S_.OSU + 0.05, S_.OSU + 0.25, s)), zoom = ss(K + 1.35, K + 1.85, s) * (1 - ss(K + 4.3, K + 4.65, s)), gyu = s > S_.OSU - 0.3 && s < S_.OSU + 0.55, nari = done > 0.5, load = (s > 3.62 && s < N2) || (s > S_.OSU + 0.12 && s < D_);
      x.setTransform(1.5, 0, 0, 1.5, 0, 0); x.globalAlpha = 1; x.lineJoin = x.lineCap = "round"; x.fillStyle = "#000"; x.fillRect(0, 0, 180, 200); x.imageSmoothingQuality = "high";
      const check = (X, Y) => { x.fillStyle = g_(1); x.beginPath(); x.arc(X + 8, Y + 8, 7.4, 0, 7); x.fill(); x.strokeStyle = g_(0); x.lineWidth = 2.4; x.beginPath(); x.moveTo(X + 4.6, Y + 8.2); x.lineTo(X + 7.2, Y + 10.8); x.lineTo(X + 11.6, Y + 5); x.stroke(); };
      // 上：小さな自分の顔が、カーソルを目で追う。迷うと、まゆが寄って、汗をかく
      const miru = mayou * (1 - zoom) * (Math.sin((s - K) * 5.2) > 0 ? 1 : 0), lx = mix(cx, 60, miru), ly = mix(cy, 160, miru), ex = clamp((lx - 23) / 150) * 3.4, ey = clamp((ly - 20) / 170) * 3; // 「確認」の前で止まって、さっきのマスを、ちらっ
      for (const k of [-1, 1]) {
        const X = 22 + k * 8.5;
        if (gyu) { x.strokeStyle = g_(0.75); x.lineWidth = 2.4; x.beginPath(); x.moveTo(X + k * 4, 13); x.lineTo(X - k * 3.4, 17); x.lineTo(X + k * 4, 21); x.stroke(); }
        else if (nari) { x.strokeStyle = g_(0.62); x.lineWidth = 2.6; x.beginPath(); x.arc(X, 20, 4.4, Math.PI * 1.1, Math.PI * 1.9); x.stroke(); }
        else { x.fillStyle = g_(0.5); x.beginPath(); x.ellipse(X + ex * 0.5, 17 + ey * 0.5, 4.4, 6.2, 0, 0, 7); x.fill(); x.fillStyle = g_(1); x.beginPath(); x.arc(X + ex - 1, 15 + ey, 1.7, 0, 7); x.fill(); }
        if (mayou > 0.05 && !gyu) { x.globalAlpha = mayou; x.strokeStyle = g_(0.85); x.lineWidth = 2.2; x.beginPath(); x.moveTo(X + k * 4.6, 6.2); x.lineTo(X - k * 3.4, 9.4); x.stroke(); x.globalAlpha = 1; }
      }
      if (mayou > 0.05) { const u = ((s - K) * 0.55) % 1; x.globalAlpha = mayou * (1 - ss(0.75, 1, u)); x.fillStyle = g_(0.9); x.beginPath(); const X = 39.5, Y = 8 + 9 * u; x.moveTo(X, Y - 4.2); x.quadraticCurveTo(X + 3.4, Y + 0.6, X, Y + 2.4); x.quadraticCurveTo(X - 3.4, Y + 0.6, X, Y - 4.2); x.fill(); x.globalAlpha = 1; }
      x.strokeStyle = g_(0.75); x.lineWidth = 2.2; x.beginPath(); if (nari) x.arc(22, 26, 5.4, 0.25, Math.PI - 0.25); else if (mayou > 0.5 || gyu) { x.moveTo(17.5, 31.5); x.quadraticCurveTo(19.7, 28.8, 22, 31); x.quadraticCurveTo(24.3, 33.2, 26.5, 30.4); } else { x.moveTo(18, 30.5); x.quadraticCurveTo(22, 32, 26, 30.5); } x.stroke();
      x.textBaseline = "middle"; x.textAlign = "left"; x.font = `800 12.5px ${FONT}`; x.fillStyle = g_(0.95);
      x.globalAlpha = Math.abs(two * 2 - 1); x.fillText(two < 0.5 ? "信号機の画像を、" : "自転車のタイルを、", 48, 13); x.globalAlpha = 1; x.fillText("ぜんぶ選んでください", 48, 30);
      // 1問目：9枚。答えると、左へ送られる
      if (two < 1) S_.ks.forEach((k, i) => {
        const X = 6 + (i % 3) * 57 - 186 * two, Y = 44 + Math.floor(i / 3) * 45, z = 1 - 0.13 * clamp((on_[i] || 0) / 0.12), a = 27 * (1 - z), b = 21 * (1 - z);
        x.globalAlpha = clamp((s - 0.3 - i * 0.03) / 0.2) * (load ? 0.5 : 1); x.drawImage(S_.img, (k % 5) * 162, Math.floor(k / 5) * 126, 162, 126, X + a, Y + b, 54 * z, 42 * z);
        if (on_[i]) { x.strokeStyle = g_(1); x.lineWidth = 2; x.strokeRect(X + a, Y + b, 54 * z, 42 * z); check(X, Y); }
      });
      // 2問目：1枚の写真を、16マスに
      if (two > 0) {
        const kOn = kn % 2, kz = clamp((s - kt) / 0.12), one = (i, X, Y, W_, H_, sel, u) => { const z = 1 - 0.13 * (sel ? u : 1 - u) * (sel || u < 1 ? 1 : 0), a = (W_ * (1 - z)) / 2, b = (H_ * (1 - z)) / 2; x.drawImage(S_.img2, (i % 4) * 168, Math.floor(i / 4) * 132, 168, 132, X + a, Y + b, W_ * z, H_ * z); if (sel) { x.strokeStyle = g_(1); x.lineWidth = 1.8; x.strokeRect(X + a, Y + b, W_ * z, H_ * z); } };
        const X0 = 6 + 186 * (1 - two), al = (1 - 0.9 * done) * (load ? 0.5 : 1);
        for (let i = 0; i < 16; i++) { const X = X0 + (i % 4) * 42, Y = 44 + Math.floor(i / 4) * 33, o = on_["b" + i], kk = i === S_.kiwa; x.globalAlpha = al * (1 - 0.62 * zoom); one(i, X + 0.75, Y + 0.75, 40.5, 31.5, kk ? kOn : o > 0, kk ? kz : clamp((o || 0) / 0.12)); if (kk ? kOn : o) check(X - 1, Y - 1); }
        if (zoom > 0.01) { // のぞきこむ：そのマスだけ、大きく
          const W_ = mix(40.5, 116, zoom), H_ = W_ * (31.5 / 40.5), X = mix(6 + (S_.kiwa % 4) * 42 + 21, 84, zoom) - W_ / 2, Y = mix(44 + 99 + 16.5, 116, zoom) - H_ / 2;
          x.globalAlpha = 1; x.fillStyle = "#000"; x.fillRect(X - 3, Y - 3, W_ + 6, H_ + 6); one(S_.kiwa, X, Y, W_, H_, kOn, kz); if (!kOn) { x.strokeStyle = g_(0.7); x.lineWidth = 1.4; x.strokeRect(X, Y, W_, H_); } if (kOn) check(X + 1, Y + 1);
        }
      }
      // 確認
      const o1 = two < 0.5 ? on_.ok : on_.ok2; x.globalAlpha = clamp((s - 0.6) / 0.2) * (1 - 0.9 * done); const pu = o1 && o1 < 0.12 ? 1 : 0; x.fillStyle = g_(0.48); x.beginPath(); x.roundRect(126 + pu, 180 + pu, 48 - pu * 2, 17 - pu * 2, 4); x.fill(); x.fillStyle = g_(0); x.textAlign = "center"; x.font = `800 11.5px ${FONT}`; x.fillText(load ? "…" : two < 0.5 ? "次へ" : "確認", 150, 189); x.globalAlpha = 1;
      if (done > 0) { const u = clamp((s - D_ - 0.05) / 0.26); x.globalAlpha = done; x.strokeStyle = g_(1); x.lineWidth = 7 + 2.4 * (1 - done); x.beginPath(); x.moveTo(70, 96); x.lineTo(70 + 14 * Math.min(1, u * 2.4), 96 + 14 * Math.min(1, u * 2.4)); if (u > 0.42) { const q = (u - 0.42) / 0.58; x.lineTo(84 + 30 * q, 110 - 36 * q); } x.stroke(); x.fillStyle = g_(1); x.font = `800 15px ${FONT}`; x.fillText("人間だと、", 90, 137); x.fillText("確認できました。", 90, 157); x.globalAlpha = 1; }
      else if (s > 0.75) { const z = 1.25 - 0.16 * hit, f = mayou * 0.7, X = cx + Math.sin(s * 9) * f, Y = cy + Math.cos(s * 7.3) * f; x.beginPath(); [[0, 0], [0, 15], [3.6, 11.6], [6, 17], [8.6, 15.9], [6.3, 10.6], [11, 10.4]].forEach(([a, b], i) => x[i ? "lineTo" : "moveTo"](X + a * z, Y + b * z)); x.closePath(); x.lineWidth = 4; x.strokeStyle = "#000"; x.stroke(); x.fillStyle = "#fff"; x.fill(); }
      if (s < 0.7) { const l = S_.small.getContext("2d", { willReadFrequently: true }); l.imageSmoothingQuality = "high"; l.drawImage(S_.c, 0, 0, 36, 40); const d = l.getImageData(0, 0, 36, 40).data; for (let i = 0; i < 1440; i++) S_.lo[i] = d[i * 4] / 255; }
    }
    function faceAt(x, y, t) {
      if (stow && y < 16) { const k = 1 - 0.3 * E.rally; return hako(x, y, t, face((x - yoko) / k, Math.min(15.9, (y - mix(G.wide ? tate : 4.4, -2.6, yoru) * E.rally) / k), t)); }
      if ((toy || bye) && E.rally > 0.03 && y < 16) { // パソコンの一人遊び
        const k = 1 - 0.3 * E.rally; let v = face((x - yoko) / k, Math.min(15.9, (y - tate * E.rally) / k), t);
        if (bye) v = ASOBI[bye.k].pic(bye, x, y, t, v, bye.a * E.rally);
        return toy ? ASOBI[toy.k].pic(toy, x, y, Math.max(t, toy.at), v, toy.a * E.rally) : v;
      }
      if (E.rally > 0.03 && rally && y < 16) {
        const k = 1 - 0.3 * E.rally; // 顔をひと回り小さくして、玉の通り道をあける
        let v = face(x / k, (y - 4.4 * E.rally) / k, t) * clamp(Math.hypot(x - ball[0], y - ball[1]) - 2.2);
        for (let i = 3; i > 0; i--) { const b = ballAt(t - i * 0.035); v = Math.max(v, (0.62 - i * 0.14) * E.rally * fill(Math.hypot(x - b[0], y - b[1]) - 1.5)); }
        return Math.max(v, 1.25 * E.rally * fill(Math.hypot(x - ball[0], y - ball[1]) - 1.7));
      }
      if (E.lupe < 0.03 || y > 16) return face(x, y, t);
      const X = x - lens[0], Y = y - lens[1], d = Math.hypot(X, Y), a = (X + Y) * 0.7071, b = (X - Y) * 0.7071;
      if (d < LENS - 0.6) return Math.max(face(lens[0] + X / 1.75, lens[1] + Y / 1.75, t), 0.05, 0.5 * fill(Math.abs(d - LENS + 2.6) - 0.5) * (X < -2 && Y < -2 ? 1 : 0));
      const stick = fill(box(a - LENS - 5.4, b, 4.6, 1.5, 1));
      return Math.max(fill(Math.abs(d - LENS) - 0.75) * 1.15, stick * 0.7, d > LENS + 2.2 && stick < 0.1 && !(a > LENS && Math.abs(b) < 3) ? face(x, y, t) : 0);
    }
    function face(x, y, t) {
      if (y > 16) return E.tie * (Math.abs(x) < 2 ? 1.05 : 0.66); // 蝶ネクタイ
      const gx = E.x + gaze[0], gy = E.y + gaze[1];
      let v = 0;
      for (const s of [-1, 1]) {
        const X = x - s * (me_ ? mix(11, MEX[0] * 0.925, me_) : 11) - gx, Y = y + (me_ ? mix(4, -MEX[1] * 0.925, me_) : 4) - gy, EW = me_ ? mix(E.w, 1.43, me_) : E.w, EH = me_ ? mix(E.h, 1.02, me_) : E.h, op = (s < 0 ? E.l : E.r) * (1 - blink) * (1 - 0.5 * E.lupe * ss(5, 11, Math.abs(lens[0] - s * 11)));
        const h = Math.max(0.75, EH * op);
        let e = fill(box(X, Y, EW, h, Math.min(EW, h, 4)));
        const li = Math.max(E.lid, utsu * 0.36), lid = -E.h + li * E.h * 2 + E.sl * X * s * 2.2;
        if (li > 0.02) e *= clamp(Y - lid + 0.5);
        // 目の中：オレンジの目に、白い光を大小ふたつ（2026/12/30 nitoka「もっと親しみやすい感じに変えてみて」）。まぶたが下りたら、光も見えている所へ下がる
        const k = clamp(op * 4 - 1), top_ = Math.max(-h, li > 0.02 ? lid : -h), tall = h - top_, big = Math.min(2, tall * 0.26), mask = e, lit = k * (1 - E.shi);
        // 瞳は、見ているほうへ寄る。反対側は、うすく残る（正面を見ているときは、目いっぱい。2026/12/30 nitoka「真正面見ながらしまうことってある？笑」）
        const far_ = (g, m) => Math.sign(g) * Math.min(m, Math.max(0, Math.abs(g) - 1.1)), ix = far_(gx * 0.95, E.w * 0.62), iy = far_(gy * 1.35, h * 0.62), side = Math.hypot((X - ix) / (E.w + 0.7), (Y - iy) / (h + 0.7)) - 1;
        const iris = Math.abs(ix) + Math.abs(iy) < 0.05 ? 1 : clamp(0.5 - side * 3.4);
        e = mask * mix(1, mix(0.17, 0.52 + 0.13 * clamp((Y - top_) / tall), iris), k);
        const hx = ix * 0.8, hy = iy * 0.75;
        if (k > 0.02) e = Math.max(e, mask * lit * 1.25 * fill(Math.hypot(X - hx + 1.25, (Y - hy - top_ - tall * 0.29) * 0.85) - big), mask * lit * 1.05 * fill(Math.hypot(X - hx - 1.7, Y - hy - top_ - tall * 0.74) - 0.85));
        const R = 5.4, arc = Y < 1.8 ? fill(Math.abs(Math.hypot(X, (Y - 2.2) * 1.05) - R) - 1.05) : 0;
        v = Math.max(v, mix(e, arc, E.arc) * (1 - E.heart) * (1 - E.bat));
        if (E.bat > 0.02) { const u = 4.4 + X * s; v = Math.max(v, E.bat * 1.1 * fill(Math.abs(Math.abs(Y) - u * 0.52) * 0.89 - 0.8) * (u > -0.8 && u < 8.6 ? 1 : 0)); } // ＞＜
        if (E.heart > 0.02) { const z = (1 + 0.09 * Math.max(0, Math.sin(t * 7.5)) ** 3) * (0.3 + 0.7 * E.heart), hx = Math.abs(X) / z, hy = Y / z; v = Math.max(v, E.heart * 1.15 * fill(Math.min(Math.hypot(hx - 3.2, hy + 2) - 3.2, Math.max(hx * 0.7 - (6 - hy) * 0.71, -0.6 - hy)) * z)); } // ハートの目：丸2つと、下のとがり
        if (E.ando > 0.02) v = Math.max(v, E.ando * 0.9 * fill(Math.abs(Y + 3.4 + (X * s - 5) * 0.75) - 0.55) * (X * s > 3.4 && X * s < 7.4 ? 1 : 0)); // まつげ
        if (E.brow > 0.02) v = Math.max(v, E.brow * fill(box(X, Y + 6.6 + E.brow * 1.5 + (s > 0 ? 1.1 * Math.abs(Math.sin(Math.min(2, Math.max(0, t - mv.at - 0.75) / 0.17) * Math.PI)) : 0) + X * s * 0.16, 4.8, 0.95, 0.8))); // ドヤ顔のまゆ。片方だけ、くいくいっ
        if (E.yama > 0.02) v = Math.max(v, E.yama * fill(box(X, Y + 7.4 - X * s * 0.12, 5.2, 1.35, 0.9))); // 太いまゆ
        if (E.mochi > 0.02) v = Math.max(v, E.mochi * 0.8 * fill(Math.abs(box(X, Y, 7.6, 6.8, 3)) - 0.55), E.mochi * 0.8 * fill(box(x - gx, Y + 1, 3.2, 0.5, 0.3))); // めがね
        if (E.ch > 0.02) v = Math.max(v, E.ch * 0.42 * fill(box(x - s * 17.5, y - 3.2, 2.4, 1, 1)));
      }
      // 口：話すと、声の大きさで開く
      const o_ = Math.max(E.mo, level * 6.6), w = Math.max(0.1, E.mw * (1 - 0.28 * clamp(o_ / 7)) + (level > 0.03 ? Math.sin(t * 17) * 0.7 : 0)), X = x - E.mx - gx, my = 8.6 + gy * 0.35, bend = E.mc * (1 - (X / Math.max(1, w)) ** 2), top = my + bend * 0.55 - E.mc * 0.4;
      if (Math.abs(X) < w + 1 && E.mw > 0.3) {
        const side = clamp(w + 0.5 - Math.abs(X));
        if (o_ < 0.6) v = Math.max(v, side * clamp(1.5 - Math.abs(y - top)));
        else { const k = Math.sqrt(Math.max(0, 1 - (X / (w + 0.4)) ** 2)), a = top - o_ * 0.32 * k, b = top + o_ * 0.95 * k, d = Math.max(a - y, y - b); v = Math.max(v, clamp(0.9 - d) * (d > -1.25 ? 1 : y > b - o_ * 0.42 ? 0.5 : 0.1)); }
      }
      if (E.bero > 0.02) { const Y = y - top - 1.4; v = Y > -0.6 ? Math.max(v * (1 - E.bero * fill(box(X - 1.6, Y - 1.4, 2.6, 2.4, 2))), E.bero * (Math.abs(X - 1.6) < 0.55 && Y < 1.6 ? 0.3 : 0.7) * fill(box(X - 1.6, Y - 1.3, 2, 2.1, 1.9))) : v; } // 舌
      if (E.tere > 0.02) { const X2 = Math.abs(x) - 17 + (y - 3) * 0.45; if (y > 0.4 && y < 5.6) v = Math.max(v, E.tere * 0.75 * fill(Math.abs(((X2 + 30) % 2.4) - 1.2) - 0.35) * (Math.abs(X2) < 3.4 ? 1 : 0)); } // ほおの、照れた線
      if (E.chack > 0.02) { // お口チャック：左から右へ、閉まっていく
        const z = name === "akeru" ? mix(9, -9, ss(0.02, 0.45, t - nameAt)) : name === "chack" ? mix(-9, 9, ss(0.2, 0.75, t - nameAt)) : zip, Y = y - 8.4; if (Math.abs(x) < 10.5 && Math.abs(Y) < 6) v = Math.max(v, E.chack * Math.max(x < z ? (Math.abs(Y) < 1.9 && Math.floor(x + 60) % 2 ? 0.62 : 0) + fill(Math.abs(Y) - 0.4) * 0.5 : fill(Math.abs(Math.abs(Y) - 1.7 * Math.min(1, (x - z) / 4)) - 0.45) * 0.7, 1.2 * fill(box(x - z, Y, 1.5, 1.9, 0.6)), 0.95 * fill(box(x - z, Y - 3.6, 0.7, 1.7, 0.5)))); }
      if (E.ase > 0.02) { const Y = y + 9.4 - ((t * 0.9) % 1) * 5, X2 = Math.abs(x - 19.4), z = 1 - ((t * 0.9) % 1) ** 3; v = Math.max(v, E.ase * z * 1.05 * (Y > 0 ? fill(Math.hypot(X2, Y) - 2.1) : fill(X2 - 2.1 * Math.max(0, 1 + Y / 4.6)) * (Y > -4.6 ? 1 : 0))); } // 汗
      if (E.namida > 0.02) for (const k of [-1, 1]) { const X2 = x - k * 11 - gx, Y = y - 2.5; if (Y > 0 && Math.abs(X2) < 2.2) v = Math.max(v * (1 - 0.8 * E.namida), E.namida * (0.55 + 0.5 * Math.sin(y * 1.3 - t * 15)) * fill(Math.abs(X2) - 1.2)); } // 涙
      const hair = 0.34 + 0.2 * (Math.floor(x + 60 + y * 0.15) % 3 === 0 ? 1 : 0), ax = Math.abs(x);
      if (E.ando > 0.02) v = Math.max(v, E.ando * hair * clamp(4 * ((ax / 17.5) ** 2 + ((y - 3.5) / 15) ** 2 - 1)) * clamp(10 - y) * clamp(6 * (1.02 - (ax / 23) ** 2 - ((y - 0.5) / 16.5) ** 2))); // あごまでの髪
      if (E.shio > 0.02) v = Math.max(v, E.shio * hair * Math.max(clamp(ax - 17.5) * clamp(22.6 - ax), clamp(-9.8 - y + 0.012 * x * x) * clamp(22 - ax))); // まっすぐ長い髪
      if (E.yama > 0.02) v = Math.max(v, E.yama * hair * clamp(-13 - y + 0.004 * x * x) * clamp(18 - ax), E.yama * 0.3 * (y > 10.6 && ax < 13 && (Math.floor(x + 60) * 7 + Math.floor(y + 60) * 3) % 5 === 0 ? 1 : 0)); // 短い髪と、ひげの剃りあと
      if (E.mochi > 0.02) v = Math.max(v, E.mochi * hair * clamp(-11.6 - y + 2.2 * Math.sin(x * 0.55 + 1) + 0.006 * x * x) * clamp(19 - ax)); // 寝ぐせ
      if (mv.k === "doya") { const g = Math.sin(clamp((t - mv.at - 0.6) / 0.55) * Math.PI); if (g > 0.03 && dev === "face") { const a = Math.abs(x - 20), b = Math.abs(y + 1.5); v = Math.max(v, 1.3 * clamp((g * 5.4 - a - b - 1.5 * Math.sqrt(a * b)) * 0.9 + 0.3)); } } // きらっ
      if (E.hata > 0.02) { // 白旗：棒を持って、ぱたぱた
        const a = 0.17 * Math.sin(t * 6.2), hx = x - 20.5, hy = y - 11 - 14 * (1 - E.hata), X2 = hx * Math.cos(a) + hy * Math.sin(a), Y2 = hy * Math.cos(a) - hx * Math.sin(a), wav = 0.9 * Math.sin(X2 * 0.55 + t * 11) * clamp(-X2 / 5);
        v = Math.max(v, 0.55 * fill(box(X2, Y2 + 11, 0.55, 12, 0.4)), 1.2 * fill(box(X2 + 4.9, Y2 + 18.8 + wav, 4.4, 3.2, 0.3)));
      }
      if (E.hate > 0.02) { // 大きな「？」。ぽんと出て、ゆらゆらする
        const m = t - mv.at - 0.4, z = 1.65 * (m < 0 ? 0 : 1 - Math.exp(-m * 9) * Math.cos(m * 15)); if (z > 0.15) { const a = 0.16 * Math.sin(t * 2.3), x0 = x - 18, y0 = y + 3.4, X2 = (x0 * Math.cos(a) + y0 * Math.sin(a)) / z, Y2 = (y0 * Math.cos(a) - x0 * Math.sin(a)) / z;
        v = Math.max(v, 1.15 * E.hate * Math.max(Y2 < 0 || X2 > 0 ? fill((Math.abs(Math.hypot(X2, Y2 + 1.6) - 2.3) - 0.62) * z) * (Y2 > 0.1 && X2 < 0.3 ? 0 : 1) : 0, fill(box(X2, Y2 - 1.6, 0.62, 1.1, 0.4) * z), fill((Math.hypot(X2, Y2 - 4.4) - 0.8) * z))); }
      }
      if (E.q > 0.02) { const X2 = x - 19.5, Y2 = y + 9; v = Math.max(v, E.q * Math.max(Y2 < 0.6 || X2 > 0 ? fill(Math.abs(Math.hypot(X2, Y2 + 1) - 2.4) - 0.8) * (Y2 > 0.4 && X2 < 0.4 ? 0 : 1) : 0, fill(box(X2, Y2 - 2.6, 0.7, 1, 0.5)), fill(Math.hypot(X2, Y2 - 5.6) - 0.9))); } // ？
      if (E.bi > 0.02) { // 「！」。ぽんと飛び出す
        const m = Math.max(0, t - nameAt - 0.06), z = 1.3 * (1 - Math.exp(-m * 13) * Math.cos(m * 24)); if (z > 0.15) { const x0 = x - 18.6, y0 = y + 5.4, X2 = (x0 * 0.97 + y0 * 0.24) / z, Y2 = (y0 * 0.97 - x0 * 0.24) / z;
        v = Math.max(v, 1.2 * E.bi * Math.max(fill(box(X2, Y2 + 1.7, 1.25 - (Y2 + 1.7) * 0.13, 3.3, 0.7) * z), fill((Math.hypot(X2, Y2 - 4) - 1.15) * z))); }
      }
      if (E.sw > 0.02) { // 口笛：♪ が、口の横からぽんと出て、ゆれながら上がっていく。左のこめかみに、汗。スマホで何の顔か分からなかったので、大きくした（2026/12/31 nitoka「これどの向きでどの顔？スマホだから？」）
        const T_ = 1.15, q = t - nameAt - 0.25, u = q < 0 ? 0 : (q % T_) / T_, n = Math.floor(Math.max(0, q) / T_) % 2, z = 1.04 * (1 - Math.exp(-u * 13) * Math.cos(u * 17)), a = 0.2 * Math.sin(u * 5.5 + n * 3), x0 = x - 14.6 - u * 3.4, y0 = y - 10.4 + u * 2.6, X2 = (x0 * Math.cos(a) + y0 * Math.sin(a)) / z, Y2 = (y0 * Math.cos(a) - x0 * Math.sin(a)) / z;
        if (q > 0 && z > 0.2) v = Math.max(v, 1.25 * E.sw * clamp((1 - u) * 5) * Math.max(fill((Math.hypot(X2 * 0.86 + Y2 * 0.3, Y2 * 1.16) - 2.2) * z), fill(box(X2 - 2, Y2 + 4, 0.55, 4, 0.4) * z), n ? fill(box(X2 - 4, Y2 + 7.2 - (X2 - 4) * 0.25, 2.2, 0.75, 0.5) * z) : fill((Math.abs(Math.hypot(X2 - 1.4, Y2 + 4) - 3.9) - 0.6) * z) * (X2 > 2 && Y2 < -3.4 ? 1 : 0)));
        const mr = 2.1 + 0.35 * Math.sin(t * 9) + level * 2.6, md = Math.hypot(x - gx - 1.5, (y - 8.4) * 0.94) - mr; v = Math.max(v, E.sw * (md < -1.1 ? 0.16 : 1.1 * fill(Math.abs(md) - 0.75))); // すぼめた口
        const f = (t * 0.7) % 1, X3 = Math.abs(x + 19.2), Y3 = y + 6.6 - f * f * 7; v = Math.max(v, 1.05 * E.sw * (1 - f ** 4) * ss(0, 0.15, f) * (Y3 > 0 ? fill(Math.hypot(X3, Y3) - 2) : fill(X3 - 2 * Math.max(0, 1 + Y3 / 4.4)) * (Y3 > -4.4 ? 1 : 0)));
      }
      if (E.cover > 0.02) { const top_ = mix(16, -15.5, E.cover), lid = clamp(y - top_ + 0.5), slat = 0.2 + 0.16 * ((Math.floor(y - top_) % 4) === 0 ? 1 : 0); v = mix(v, slat, lid); } // 隠す：下から、シャッターが上がる
      return v * E.on;
    }
    // 声の波（64こ）のまんなか寄りを、横の位置で読む
    const waveAt = (a, u) => { const i = clamp(u, 0, 0.999) * 63, k = Math.floor(i); return mix(a[k], a[Math.min(63, k + 1)], i - k); };
    // 耳に入っていく声：片耳に五人ずつ。小さな波になって、いろいろな向きから
    let koe = [];
    function koeAt(t) {
      koe = [];
      if (t - devAt < 0.55) return;
      for (let i = 0; i < 10; i++) {
        const s = i % 2 ? 1 : -1, z = t * 0.75 + i * 0.1 + rnd(i) * 0.05, u = (z % 1) ** 1.4, y0 = (((((i >> 1) + Math.floor(z)) * 2) % 5) - 2) * 5;
        for (let j = 0; j < 9; j++) { const q = 19 * (1 - u) + j * 0.9, k = Math.min(1, q / 12); koe.push(s * (20.5 + q), y0 * k + Math.sin(t * 15 - j * 1.1 + i * 2) * 1.7 * ss(1, 6, q) * Math.sin(((j + 0.5) / 9) * Math.PI), 1.2 * ss(0.2, 1.6, q)); }
      }
    }
    const tie_ = x => E.tie * (Math.abs(x) < 2 ? 1.05 : 0.66);
    const back = (from, d = 0.3) => { const u = clamp((clock() - from - 0.22) / d); return 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2; }; // 少し行きすぎて、戻る
    const kao = (x, y, k, up, t) => face(x / k, Math.min(15.9, (y + up) / k), t); // かぶりものの中の、小さめの顔
    const PIC = {
      face: faceAt,
      mouth(x, y, t) { // 画面いっぱいの口
        const o_ = 1.2 + level * 12.5, w = 21 - 5 * clamp(level * 1.1) + Math.sin(t * 15) * level * 2, k2 = 1 - (x / w) ** 2;
        if (k2 <= 0) return 0;
        const k = Math.sqrt(k2), a = -o_ * 0.78 * k - 1.5 * k2 + 1.6 * Math.exp(-((x / 4) ** 2)), b = o_ * k + 0.6 * k2, in_ = Math.min(y - a, b - y);
        const lip = Math.max(clamp(a + 0.5 - y + 3.4 * k + 1) * clamp(y - a + 3.4 * k + 0.5) * (y <= a ? 1 : 0), (y >= b ? 1 : 0) * clamp(b + 4 * k + 0.5 - y));
        if (in_ < 0) return lip * 0.95;
        if (o_ > 4.5 && y - a < 2.6 && Math.abs(x) < w * 0.72) return (Math.abs(((x + 100) % 5) - 2.5) > 2.1 ? 0.35 : 1.15); // 歯
        const tongue = fill((Math.hypot(x / 9.5, (y - b - 1) / Math.max(1, o_ * 0.75)) - 1) * 4);
        return tongue * 0.42;
      },
      lens(x, y, t) { // 駅のカメラ：こちらを見つけて、しぼる
        const s = clock() - devAt, r = Math.hypot(x, y), a = Math.atan2(y, x), gx = 5.5 * Math.sin(ss(0.35, 0.8, s) * 2.6) * (1 - ss(0.9, 1.25, s)), X = x - gx - gaze[0] * 0.5, Y = y - gaze[1] * 0.5, q = Math.hypot(X, Y), p = mix(3.2, 6.6, 0.5 + 0.5 * Math.cos(ss(0.8, 1.3, s) * Math.PI)) + level * 1.2;
        let v = r > 20.6 ? 0.9 : r > 17 && r < 18.2 ? (Math.floor((a + 3.1416 + t * 0.35) / 0.2618) % 2 ? 0.75 : 0.12) : 0;
        v = Math.max(v, fill(Math.abs(q - 12.8) - 0.6) * 0.8, q < 12 && q > p ? 0.16 + 0.34 * Math.pow(Math.abs(Math.sin(Math.atan2(Y, X) * 3 + q * 0.22 + s)), 6) : 0, fill(Math.abs(q - p) - 0.8));
        v = Math.max(v, fill(Math.hypot(X + 4.4, Y + 4.8) - 1.9) * 1.2);
        if (Math.sin(t * 6) > 0) v = Math.max(v, fill(Math.hypot(x - 14, y + 14) - 1.4) * 1.2);
        return v;
      },
      regi(x, y, t) { // レジ：数字が回って、止まる
        const s = clock() - devAt, neg = arg?.[0] === "-", num = (arg ? arg.replace("-", "") : "1284").padStart(4, " "); let v = 0;
        for (let i = 0; i < 4; i++) { if (num[i] === " ") continue; const run = s < 0.42 + i * 0.08, ch = run ? String(Math.floor(t * 30 + i * 3) % 10) : num[i]; v = Math.max(v, digit(x - (-10 + i * 10.2 + (i ? 1 : -1.5)), y + 1, ch) * (run ? 0.7 : 1.1)); }
        const X = x + 21.5, Y = y + 1; // ￥
        if (neg) v = Math.max(v, fill(box(X, Y, 2.8, 0.9, 0.6)));
        if (!arg) v = Math.max(v, Y < 0 ? fill(Math.abs(Math.abs(X) - (-Y) * 0.62) - 0.85) * (Y > -7 ? 1 : 0) : fill(Math.abs(X) - 0.7) * (Y < 7 ? 1 : 0), fill(box(X, Y - 1.4, 3.4, 0.55, 0.4)), fill(box(X, Y - 4, 3.4, 0.55, 0.4)));
        v = Math.max(v, fill(box(x, y - 10.4, 24, 0.5, 0.4)) * 0.4 * (Math.floor(x + 100) % 2 ? 1 : 0));
        return v;
      },
      ken(x, y, t) { // 夜中の検索：一文字ずつ打つ。最後の一文字の前で、ちょっとためらう
        const s = clock() - devAt - 0.55, w = arg || "", X = x + 34, Y = y + 1, L = w.length - 1;
        let v = Math.max(fill(Math.abs(Math.hypot(X, Y) - 3.3) - 0.75), fill(Math.abs(X - Y) * 0.7 - 0.8) * (X > 2.4 && X < 6.4 ? 1 : 0));
        const k = s > L / 5.5 + 0.45 ? L + 1 : clamp(Math.floor(s * 5.5) + 1, 0, L), st = fit(w, 14, 61, 500), W = st.x[k];
        const u = Math.floor(x + 24), r = Math.floor(y + st.h / 2);
        if (x > -25 && x < 37 && u >= 0 && u < W && r >= 0 && r < st.h) v = Math.max(v, st.a[r * st.w + u]);
        if (Math.abs(x + 24 - W - 1.5) < 0.8 && Math.abs(y) < 6.5 && (t * 2.4) % 1 < 0.6) v = 1.1;
        return v;
      },
      don(x, y, t) { // 突きつけ：言葉が、奥から飛んできて、画面いっぱいにぶつかる
        const s = clock() - devAt - 0.3, z = s < 0 ? 9 : 1 + 2.6 * (1 - clamp(s / 0.16)) ** 2, sh = Math.exp(-Math.max(0, s - 0.14) * 7) * 1.6, X = (x + Math.sin(t * 71) * sh) / z, Y = (y + Math.cos(t * 83) * sh) / z, st = strip((arg || "").replace("！", ""), 25), K = X + Y * 0.16 + 5, u = Math.floor(K + st.w / 2), r = Math.floor(Y + st.h / 2), bx = K - st.w / 2 - 5; // 斜めに傾ける。「！」は字の形だと点がつぶれるので、手で描く
        const in_ = Math.max(u >= 0 && u < st.w && r >= 0 && r < st.h ? st.a[r * st.w + u] : 0, Y < 4 ? fill(box(bx, Y + 4, 2.7 - (Y + 12) * 0.09, 7.6, 0.8)) : fill(Math.hypot(bx, Y - 8.6) - 2.3)), rr = Math.hypot(x / 33, y / 16), th = Math.atan2(y / 16, x / 33);
        const ray = Math.abs(((th * 14) / Math.PI + 40) % 1 - 0.5) < 0.2 ? clamp((rr - 0.98 - 0.12 * Math.sin(th * 9 + 2)) * 7) * (s > 0.1 ? 0.35 + 0.65 * Math.exp(-(s - 0.1) * 2.4) : 0) : 0; // まわりの集中線
        return Math.max(in_ * 1.2 * clamp(s / 0.05), ray * 0.75);
      },
      sign(x, y, t) { // 駅の電光掲示板：右から左へ流れる
        const s = clock() - devAt, st = strip(arg || "", 16), u = Math.floor(x + 42 - 84 + Math.max(0, s - 0.2) * 74), r = Math.floor(y + st.h / 2), c = ((u % (st.w + 46)) + st.w + 46) % (st.w + 46);
        if (u < 0 || c >= st.w || r < 0 || r >= st.h) return 0;
        return st.a[r * st.w + c] * 1.05;
      },
      beat(x, y, t) { // 心電図：平らな線が、言葉といっしょに打ちはじめる
        const s = clock() - devAt, head = ((s * 46) % 74) - 37, age = (head - x + 74) % 74, at = s - age / 46;
        if (age > 62 || at < 0) return Math.abs(y - 3) < 0.6 ? 0.1 : 0;
        const q = at - (pulse - devAt) + 0.3, p = (q % 0.86) / 0.86, amp = q > 0 ? 1 : 0, h = amp * (-3 * Math.exp(-(((p - 0.2) / 0.05) ** 2)) + 3 * Math.exp(-(((p - 0.36) / 0.022) ** 2)) - 14 * Math.exp(-(((p - 0.42) / 0.026) ** 2)) + 6 * Math.exp(-(((p - 0.48) / 0.024) ** 2)) - 3.6 * Math.exp(-(((p - 0.68) / 0.07) ** 2)));
        const slope = 1 + Math.min(7, Math.abs(h) * 0.5) * (p > 0.33 && p < 0.52 ? 1 : 0.1), v = clamp(1.4 - Math.abs(y - 3 - h) / slope);
        return v * (0.25 + 1.05 * (1 - age / 62)) + (age < 1.5 ? 0.5 * v : 0);
      },
      // 大きな耳：十人の話を、いっぺんに聞く（2026/12/30 nitoka「耳かなあ。聖徳太子みたいな感じで？」「聖徳太子っぽい頭のやつつけると可愛いかな？」）
      mimi(x, y, t) {
        const X = Math.abs(x);
        if (y < -12.2) return crown(x, y);
        if (y > 13 && X < 10) return E.tie * (X < 2 ? 1.05 : 0.66);
        if (X < 17) { // 顔と、ひげ（あごひげは、口が開くと下がる）
          const k = 0.72, v = face(x / k, (y + 1.6) / k, t), b = y - 8.6 - level * 2.6;
          return Math.max(v, X > 1.2 && X < 6.6 ? 0.55 * fill(Math.abs(y - 1.6 - (X - 1.2) * 0.26) - 0.42) : 0, 0.55 * fill(box(x, b - 1, 1.5 - b * 0.4, 1.6, 0.5)));
        }
        // 耳
        const u = clamp((t - devAt - 0.3) / 0.45), g = (1 - (1 - u) ** 3 + 0.28 * Math.sin(u * Math.PI)) * (1 + 0.035 * Math.sin(t * 13 + (x > 0 ? 1.6 : 0))), a = (X - 17) / g, b = y / g, w = 4.5 - 1.5 * ss(-1, 9, b), d = Math.hypot((a - 4) / w, b / 8.6) - 1, e = Math.hypot((a - 3) / (w - 2), (b + 1) / 5.2) - 1;
        let v = u ? Math.max(1.1 * fill(Math.abs(d) * w - 0.75), 0.6 * fill(Math.abs(e) * (w - 2) - 0.4) * (a > 2 ? 1 : 0), d < 0 ? 0.13 : 0) : 0;
        for (let i = 0; i < koe.length; i += 3) { const p = x - koe[i], q = y - koe[i + 1]; if (p < 1.5 && p > -1.5 && q < 1.5 && q > -1.5) v = Math.max(v, koe[i + 2] * fill(Math.hypot(p, q) - 0.7)); }
        return v;
      },
      wave(x, y, t) { // 声の波。arg 本ぶん重ねる
        let v = 0; const n = arg || 1, u = x / 64 + 0.5;
        for (let i = 0; i < n; i++) { const k = i - (n - 1) / 2, a = waveAt(i % 2 ? trail : wave, (u + i * 0.13) % 1), yy = k * 1.5 + a * (7 + 3 * Math.sin(i * 2.1)) * (1 - (2 * u - 1) ** 2) + Math.sin(x * 0.16 + t * 3 + i) * 0.6; v = Math.max(v, clamp(1.1 - Math.abs(y - yy)) * (i % 3 ? 0.5 : 1.05)); }
        return v;
      },
      kesu: kesuPic,
      shin: (x, y) => SHIN.lo[Math.floor(y + 20) * 36 + Math.floor(x + 18)] * 1.25,
      robo: (x, y) => ROBO.lo[Math.floor(y + 13) * 64 + Math.floor(x + 32)] * 1.25,
      hana(x, y, t) { // うそをつくと → ピノキオ：鼻が、板の外までのびる
        const s = clock() - devAt - 0.4, X = Math.abs(x); if (y > 13 && X < 10) return tie_(x);
        const L_ = 2.6 + 4.5 * ss(0, 0.16, s) + 22 * clamp((s - 0.5) / 0.55) ** 3, cy = 2.6 - x * 0.03, hh = 2.5 - 0.035 * x, d = Math.max(Math.abs(y - cy) - hh, -x - 1, x - L_), tip = Math.hypot(x - L_, y - cy) - hh, e = Math.min(d, tip);
        const v = X > 15.6 ? 0 : kao(x, y, 0.72, 1.4, t);
        return e > 0.5 ? v * clamp(e - 1.1) : e > -0.7 ? 1.1 : 0.5 + 0.2 * (Math.floor(x + 60) % 5 === 0 ? -1 : 0);
      },
      katsu(x, y, t) { // 認めます → 取り調べ → カツ丼：電気スタンドと、湯気
        const s = clock() - devAt, X = Math.abs(x);
        if (y > 12) { // どんぶり
          const Y = y - 1.4 - 15 * (1 - ss(0.12, 0.42, s)) + 0.8 * Math.exp(-Math.max(0, s - 0.42) * 10) * (s > 0.42 ? 1 : 0), q = 1 - ((Y - 17) / 8.4) ** 2;
          if (Y > 24.4) return Y < 26.2 && X < 4.6 ? 0.8 : 0;
          if (Y >= 17) { const w = 11.4 * Math.sqrt(Math.max(0, q)); return X > w ? 0 : Y < 18.2 || w - X < 1.2 ? 1.1 : Y > 19.4 && Y < 21.6 ? ((Math.floor(x + 60) + Math.floor(Y)) % 4 < 2 ? 0.75 : 0.18) : 0.2; }
          const top__ = 11.4 + (x / 9.6) ** 2 * 4.4, u = x + (Y - 15) * 0.7; return Y > top__ && X < 10.4 ? (((u + 40) % 4.2) < 3.2 ? 0.95 : 0.24) : 0; // カツ
        }
        const lx = x - 19, ly = y + 15, on_ = ss(0.3, 0.36, s) * (s < 0.52 && Math.sin(s * 90) > 0 ? 0.4 : 1);
        if (X > 15.6 || y < -12) { // 電気スタンド
          const a = (lx * -0.64 + ly * 0.77), b = lx * 0.77 + ly * 0.64; // a … 光の出る向き
          let v = a > -5 && a < 2.4 && Math.abs(b) < 2 + (a + 5) * 0.72 ? (a > 1.2 ? 1.2 * on_ : 0.72) : 0;
          const seg = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, u = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - ax - u * dx, y - ay - u * dy); };
          return Math.max(v, 0.6 * fill(Math.min(seg(22.4, -18.6, 27, -9), seg(27, -9, 23, 9)) - 0.6), 0.7 * fill(box(x - 23, y - 10, 4.4, 0.9, 0.8)));
        }
        let v = kao(x, y, 0.68, 2, t);
        const a = x - 14, b = y + 11, cone = Math.abs(Math.atan2(b, -a) - 0.72) < 0.5 ? 0.2 * on_ : 0; v = Math.max(v, cone); // 顔を照らす
        for (let i = -1; i < 2; i++) { const h = 12 - y, w = Math.abs(x - i * 5.2 - 1.3 * Math.sin(y * 0.8 + t * 3.4 + i * 2)); if (h < 9 && s > 0.5) v = Math.max(v, 0.5 * (1 - h / 9) * fill(w - 0.55)); } // 湯気
        return v;
      },
      zaru(x, y, t) { // 見てない → 見ざる。最後に、指のすきまからのぞく
        const s = clock() - devAt, X = Math.abs(x); if (y > 13 && X < 10) return tie_(x);
        if (X > 15.6) { const d = Math.hypot(X - 19, y + 1.5); return d < 4.7 * back(devAt, 0.3) ? (d > 3.3 ? 1 : 0.28) : 0; }
        let v = kao(x, y, 0.72, 0.6, t);
        const m = Math.min(Math.hypot(X - 5.6, y + 3.4) - 8.2, Math.hypot(x / 1.28, y - 4) - 8); v = Math.max(v, 0.4 * fill(Math.abs(m) - 0.55)); // 顔のふち
        const hy = -3.2 + 17 * (1 - ss(0.12, 0.4, s)) + 5.4 * ss(1.75, 2.15, s), h = box(X - 6.6, y - hy, 5.7, 4.3, 2.6); // 手
        return h < 0.5 ? (h > -0.8 ? 0.95 : y - hy < 1 && Math.abs(((X - 6.6 + 20.6) % 3.8) - 1.9) < 0.5 ? 0.16 : 0.6) : v;
      },
      // おばけ：白い体に、うらめしやの手・おでこの三角・ひらひらのすそ。顔は、いつもの顔を黒くぬく（蝶ネクタイもそのまま）
      obake(x, y, t) {
        const X = Math.abs(x), sag = clamp(1 - E.shita * 1.0) * (name === "bake" ? 0 : 1), yure = 1.1 * Math.sin(t * 2.2 - y * 0.16) * ss(2, 18, y), u = x - yure;
        const suso = 17.5 + 2.2 * Math.sin(u * 0.62 + t * 3.4) + 0.9 * Math.sin(u * 0.27 - t * 1.7), yoko_ = 13.2 + 1.5 * ss(2, 18, y);
        const body = y < -5 ? Math.hypot(u, y + 5) - 13.2 : Math.max(Math.abs(u) - yoko_, y - suso);
        // 手：ひじを上げて、手くびから先をだらん。しょげると、下がる
        const te = s => { const lift = 1.6 * Math.sin(t * 2.6 + (s > 0 ? 0.9 : 0)) - 7 * sag, seg = (ax, ay, bx, by, r0, r1) => { const dx = bx - ax, dy = by - ay, k = clamp(((x * s - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return Math.hypot(x * s - ax - k * dx, y - ay - k * dy) - mix(r0, r1, k); }; return Math.min(seg(11, 6, 17.2, 2.4 - lift, 2.5, 2.2), seg(17.2, 2.4 - lift, 19.4, 7.4 - lift * 0.8, 2.2, 1.7)); };
        const arm = X > 9 ? te(x > 0 ? 1 : -1) : 9, d = Math.min(body, arm);
        // おでこの三角（はちまきでとめた、白い三角）
        const ty = y + 12.6 + u * u * 0.012, tri = Math.max(ty + 0.4, (Math.abs(u) * 1.75 - ty - 9.4) * 0.5);
        if (tri < 0.3) return 1.2;
        if (d > 0.5) return 0;
        if (tri < 1.35 || Math.abs(ty) < 0.62) return 0.13;
        let v = (0.98 - 0.46 * ss(3, 20, y) + 0.02 * Math.sin(t * 1.9)) * clamp(0.9 - d);
        const k = 0.6, f = y < 7.5 ? kao(u, y, k, 2.6, t) : 0; v *= 1 - clamp(f * 1.9);
        if (E.shita > 0.05) { const b = box(u - 0.9 - E.mx * k, y - 5.6, 1.8, 1.9 * E.shita, 1.7); if (b < 0.5) v = 0.55; else if (b < 1.3 && y > 4.6) v = 0.14; }
        const n = y - 12.4, bow_ = Math.max(X - 5.2, Math.abs(n) - 0.9 - X * 0.42); if (bow_ < 0.1) v = X < 1.2 ? 0.85 : 0.46; else if (bow_ < 1.1) v = 0.14; // 蝶ネクタイ
        return Math.max(0.12, v);
      },
      pong(x, y, t) { // 待ちきれずに、ひとり遊び：ホッケー
        const s = clock() - devAt, tri = (v, m) => m - Math.abs((((v % (2 * m)) + 2 * m) % (2 * m)) - m), bx = tri(s * 30 + 22, 44) - 22, by = tri(s * 19 + 5, 22) - 11, pl = tri((s + 0.06) * 19 + 5, 22) - 11;
        return Math.max(fill(box(x - bx, y - by, 1.3, 1.3, 0.3)) * 1.2, fill(box(x + 25, y - (bx < 0 ? pl : pl * 0.4), 0.9, 4, 0.3)), fill(box(x - 25, y - (bx > 0 ? pl : pl * 0.4), 0.9, 4, 0.3)), Math.abs(x) < 0.6 && Math.floor((y + 40) / 2) % 2 ? 0.3 : 0);
      },
    };

    // ---- 一人遊び ----
    // 師匠と自分の話が続いて、手持ちぶさたになると、一人で遊びはじめる（2026/12/30 nitoka「手持無沙汰なら遊んでる感じで行こう」「なんか一人遊びする形で行きましょう」）。話すときは、すぐやめる
    //   step … 顔の置き場所（tx ty）・見る所（px py）・表情を決める　pic … 顔 v の上に、おもちゃを描く（a … 濃さ）
    const HY = -3.4, GAP = [0, 0.68, 0.47, 0.37];
    const pathAt = (b, t) => { const u = clamp((t - b.t0) / (b.t1 - b.t0)); return [mix(b.x0, b.x1, u), b.y0 < -15 ? mix(b.y0, HY, u * u) : HY - b.H * 4 * u * (1 - u)]; };
    const awa = b => { const a = clock() - b.at; return [b.x + b.vx * a + 0.9 * Math.sin(a * 2.3 + b.ph), b.y - b.vy * a * (0.55 + 0.45 * clamp(a / 1.2)), b.r * Math.min(1, 0.3 + a * 5)]; };
    const ring = (x, y, r) => { const q = Math.hypot(x, y); return q > r + 1 ? 0 : Math.max(0.85 * fill(Math.abs(q - r) - 0.42), q < r ? 0.07 : 0, r > 2.4 ? 1.15 * fill(Math.hypot(x + r * 0.42, y + r * 0.42) - r * 0.17 - 0.35) : 0); };
    const pan = (x, y, r, e) => { if (e < 0 || e > 0.26) return 0; const q = Math.hypot(x, y), k = e / 0.26; return Math.abs(((Math.atan2(y, x) * 9) / Math.PI + 40) % 2 - 1) < 0.42 ? (1 - k) * 1.1 * fill(Math.abs(q - r - 3.4 * k) - 1.1 * (1 - k) - 0.3) : 0; }; // ぱちん
    // おえかき：一筆で描くと、動きだす。[線（x, y の並び）…], どう動くか（a 秒後の場所・向き・はばたき）
    const maru = (cx, cy, rx, ry, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const q = a + ((b - a) * i) / n; return [cx + rx * Math.cos(q), cy + ry * Math.sin(q)]; });
    const E_ = [
      { line: [[...maru(1, 0, 8, 4.7, 0, -Math.PI + 0.5, 8), [-11, -4.6], [-9.2, 0], [-11, 4.6], ...maru(1, 0, 8, 4.7, Math.PI - 0.5, 0, 8)], [[5, -1.3], [5.3, -1.2]], maru(2.4, 0, 2, 3, -1, 1, 4)], // 魚
        go: a => [2 * a + 7 * a * a, -8.6 * ss(0, 0.9, a) + 0.8 * Math.sin(a * 6), 1, 0], wag: (x, t) => 0.13 * (4 - x) * Math.sin(t * 11 + x * 0.3) },
      { line: [[[0, 4.4], [0, -3.6], [-2, -6.6]], [[0, -3.6], [2, -6.6]], [[0, -2.4], ...maru(6, -3.6, 4, 3.4, 2.6, -1.7, 6).reverse().reverse(), [9.6, -1], [0.4, 0.4], [6.4, 1.4], [6.6, 5], [3, 5.6], [0, 1.4]], [[0, -2.4], ...maru(-6, -3.6, 4, 3.4, 0.55, 4.85, 6), [-9.6, -1], [-0.4, 0.4], [-6.4, 1.4], [-6.6, 5], [-3, 5.6], [0, 1.4]]], // ちょう
        go: a => [9 * a + 3 * Math.sin(a * 2.6), -3.4 * a - 1.2 * a * a + 2.4 * Math.sin(a * 5.4), Math.max(0.22, Math.abs(Math.cos(a * 9))), 0], wag: () => 0 },
      { line: [[[11, 0.6], [-10, -6.4], [-4.4, -0.2], [11, 0.6]], [[11, 0.6], [-7, 6.6], [-4.4, -0.2]], [[-4.4, -0.2], [-5, 4.4], [-1.6, 2.4]]], // 紙ひこうき
        go: a => [a < 0.5 ? -3.4 * Math.sin((a / 0.5) * 1.57) : -3.4 + 4 * (a - 0.5) + 62 * (a - 0.5) ** 2.4, a < 0.5 ? 0 : -9 * (a - 0.5), 1, 0], wag: () => 0 },
    ].map(o => { // 線を、短いまっすぐに分けて、描く順の長さをつけておく
      let L_ = 0; const seg = [];
      for (const l of o.line) { for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 0.1; seg.push([...a, ...b, L_, d]); L_ += d; } L_ += 5; }
      return { ...o, seg, len: L_ - 5 };
    });
    const ASOBI = {
      // 頭でお手玉：玉が、だんだんふえる
      tama: {
        step(o, t) {
          if (!o.b) { o.b = []; o.slot = t; o.last = [t, 0]; o.j = 0; }
          if (!o.scene) o.n = Math.min(3, 1 + Math.floor((t - o.at) / 2.8));
          const nx = () => (o.j++ % 2 ? 1 : -1) * (3 + rnd(o.j + 0.2) * [0, 7.5, 6, 4.6][o.n]);
          if (t - o.last[0] > 2) { o.last = [t, 0]; o.b = []; o.slot = t; }
          while (o.b.length < o.n) { const at = Math.max(o.slot + GAP[o.n], t + 0.5); o.slot = at; o.b.push({ x0: nx() * 1.6, y0: -24, x1: nx(), t0: at - 0.5, t1: at, H: 0 }); }
          for (let z = 0; z < 60; z++) { const b = o.b.reduce((p, q) => (q.t1 < p.t1 ? q : p)); if (b.t1 > t) break; o.last = [b.t1, b.x1]; o.slot = Math.max(o.slot, b.t1) + GAP[o.n]; const d = o.slot - b.t1; Object.assign(b, { x0: b.x1, y0: HY, x1: nx(), t0: b.t1, t1: o.slot, H: Math.min(11.4, 17 * d * d) }); }
          const b = o.b.reduce((p, q) => (q.t1 < p.t1 ? q : p)), u = clamp((t - o.last[0]) / Math.max(0.1, b.t1 - o.last[0]) * 1.12), q = pathAt(b, t);
          o.tx = mix(o.last[1], b.x1, ss(0, 1, u)); o.ty = 6 + 1.5 * Math.exp(-(t - o.last[0]) * 9); [o.px, o.py] = q; o.fast = 26;
          if (o.n > 2) Object.assign(goal, { mw: 5, mc: 2.6, mo: 2.2, ch: 1 }); else if (o.n > 1) Object.assign(goal, { mw: 5, mc: 2.4, mo: 0, ch: 0 }); else Object.assign(goal, { mw: 2.6, mc: 0.5, mo: 0.9, ch: 0 });
        },
        pic(o, x, y, t, v, a) {
          for (const b of o.b || []) { if (t < b.t0) continue; const q = pathAt(b, t); v *= clamp(Math.hypot(x - q[0], y - q[1]) - 2 + 9 * (1 - a)); for (let i = 2; i >= 0; i--) { const c = i ? pathAt(b, Math.max(b.t0, t - i * 0.035)) : q; v = Math.max(v, a * (i ? 0.5 - i * 0.15 : 1.25) * fill(Math.hypot(x - c[0], y - c[1]) - (i ? 1.4 : 1.7))); } }
          const e = o.last ? Math.exp(-(t - o.last[0]) * 13) : 0; return e > 0.05 && o.b.length ? Math.max(v, a * e * 0.9 * fill(Math.abs(y - HY - 2.6 - ((x - o.last[1]) / 7) ** 2) - 0.4) * (Math.abs(x - o.last[1]) < 5 ? 1 : 0)) : v;
        },
      },
      // しゃぼん玉：一つ → たくさん → 大きくしすぎて、顔の前でぱちん
      shabon: {
        step(o, t) {
          if (!o.b) { o.b = []; o.c = 0; o.ct = t + 0.45; }
          if (t > o.ct + [3.5, 3.3, 4.3][o.c % 3]) { o.c++; o.ct = t; o.z = 0; }
          const s = t - o.ct, k = o.c % 3, tip = [yoko + 12.5, 8.6], blow = (r, at) => o.b.push({ x: tip[0] + r * 0.9, y: tip[1] - r * 0.45, r, at, vx: 1.4 + rnd(at) * 2.2, vy: 3.4 + rnd(at + 1) * 1.8, ph: rnd(at + 2) * 6, life: 1.5 + rnd(at + 3) * 1.1 });
          o.big = 0;
          if (k === 0 && s > 0) { if (s < 1.5) o.big = 5.4 * (s / 1.5) ** 0.7; else if (!o.z) { o.z = 1; blow(5.4, t); o.b[o.b.length - 1].at = t - 0.3; } }
          if (k === 1) while (o.z < 7 && s > 0.2 + (o.z || 0) * 0.2) { o.z = (o.z || 0) + 1; blow(1.5 + rnd(o.z + o.c) * 1.5, t); }
          if (k === 1 && !o.z) o.z = 0;
          if (k === 2) { if (s < 2.3) o.big = 10.6 * (s / 2.3) ** 0.8; else if (!o.z) { o.z = 1; o.bang = t; } }
          const puff = o.big > 0 || (k === 1 && s < 1.7), hit = o.bang && t - o.bang < 0.95;
          o.b = o.b.filter(b => t - b.at < b.life + 0.3);
          o.tx = -12; o.ty = 4.6; const f_ = o.b[0] && !puff ? awa(o.b[0]) : [tip[0] + o.big * 0.9, tip[1] - o.big * 0.45]; o.px = f_[0]; o.py = f_[1]; o.tip = tip;
          Object.assign(goal, hit ? { bat: 1, mw: 3, mc: 0, mo: 1.4, ch: 0, w: 4.4, h: 6 } : { bat: 0, w: 4.4 + (k === 2 ? o.big * 0.09 : 0), h: 6 + (k === 2 ? o.big * 0.13 : 0), mw: puff ? 1.7 : 5, mc: puff ? 0 : 2.6, mo: puff ? 1 : 0, mx: puff ? 2.4 : 0, ch: puff ? 1 : 0.4 });
        },
        pic(o, x, y, t, v, a) {
          if (!o.tip) return v; const [tx, ty] = o.tip, u = clamp((x - tx + 8.5) / 8.5);
          if (x > tx - 8.5 && x < tx + 0.4) v = Math.max(v, a * 0.6 * fill(Math.abs(y - ty - 1.6 * (1 - u)) - 0.45)); // ストロー
          const one = (cx, cy, r) => { if (Math.hypot(x - cx, y - cy) < r + 0.6) v = Math.max(v * 0.45, a * ring(x - cx, y - cy, r)); };
          if (o.big > 0.6) one(tx + o.big * 0.9, ty - o.big * 0.45, o.big);
          for (const b of o.b) { const q = awa(b), e = t - b.at - b.life; if (e < 0) one(...q); else v = Math.max(v, a * pan(x - q[0], y - q[1], q[2], e)); }
          return o.bang ? Math.max(v, a * pan(x - tx - 9.5, y - ty + 4.8, 9, (t - o.bang) * 0.8)) : v;
        },
      },
      // おえかき：描いたものが、動いて行ってしまう
      kaku: {
        step(o, t) {
          if (o.i === undefined) { o.i = Math.floor(Math.random() * 3); o.ct = t + 0.4; }
          const e = E_[o.i], W = 2.1, s = t - o.ct, a = s - W - 0.45; if (a > 2.3) { o.i = (o.i + 1) % 3; o.ct = t + 0.35; return; }
          o.p = clamp(s / W) * e.len; o.m = a > 0 ? e.go(a) : [0, 0, 1, 0]; o.pen = s < W;
          const g = e.seg.find(q => o.p < q[4] + q[5]) || e.seg[e.seg.length - 1], u = clamp((o.p - g[4]) / g[5]); o.nib = [mix(g[0], g[2], u), mix(g[1], g[3], u)];
          o.tx = 13.6; o.ty = 5; o.px = -12.2 + (o.pen ? o.nib[0] : o.m[0]); o.py = -1 + (o.pen ? o.nib[1] : o.m[1]);
          Object.assign(goal, o.pen ? { bero: 0.8, mw: 3.2, mc: 1, mo: 0, ch: 0, w: 4.4, h: 5.2 } : a < 0.25 ? { bero: 0, mw: 2.6, mc: 0, mo: 2.4, w: 5, h: 6.8 } : { bero: 0, mw: 5.4, mc: 2.8, mo: 1.8, ch: 1, w: 4.4, h: 6 });
        },
        pic(o, x, y, t, v, a) {
          if (!o.m) return v; const e = E_[o.i], X = (x + 12.2 - o.m[0]) / o.m[2], Y0 = y + 1 - o.m[1]; if (Math.abs(X) > 13 || Math.abs(Y0) > 10) return v;
          const Y = Y0 - (o.pen ? 0 : e.wag(X, t)); let d = 9;
          for (const g of e.seg) { if (g[4] > o.p) break; const dx = g[2] - g[0], dy = g[3] - g[1], u = Math.min(clamp(((X - g[0]) * dx + (Y - g[1]) * dy) / (g[5] * g[5])), clamp((o.p - g[4]) / g[5])); d = Math.min(d, Math.hypot((X - g[0] - u * dx) * (o.m[2] < 1 ? 0.6 + 0.4 * o.m[2] : 1), Y - g[1] - u * dy)); }
          v = Math.max(d < 1.4 ? v * 0.3 : v, a * 0.95 * fill(d - 0.62)); return o.pen ? Math.max(v, a * 1.3 * fill(Math.hypot(X - o.nib[0], Y - o.nib[1]) - 1.5)) : v;
        },
      },
      // 待ちくたびれて、鼻ちょうちん
      neru: {
        step(o, t) { o.tx = -5; o.ty = 4.6; o.px = -5; o.py = 9; o.r = 3.6 + 2.6 * Math.sin((t - o.at) * 1.7 - 1.2); Object.assign(goal, { l: 0.09, r: 0.09, mw: 2.6, mc: 0.4, mo: 0.8 + 0.5 * Math.sin((t - o.at) * 1.7) }); },
        pic: (o, x, y, t, v, a) => { const X = x - yoko - 4 - o.r * 0.8, Y = y - 7.4 + o.r * 0.55; return Math.hypot(X, Y) < o.r + 0.6 ? Math.max(v * 0.4, a * ring(X, Y, o.r)) : v; },
      },
    };
    // 何で遊ぶか：袋から一つずつ引く。全部出るまで、同じものは出ない。切れ目でも、続けて同じものにしない
    //   （2027/1/1 nitoka「スマホ版にも、暇な時の遊びに、ホッケー以外の遊びも入れて、ランダムで何かで遊んで欲しい。」）
    let fukuro = [], mae = "";
    function asobo() {
      if (quiet > 40) return asobu("neru"); // 待ちくたびれた
      if (!fukuro.length) { const l = ["shabon", "kaku", "tama"]; if (SHIN.ok > 1) l.push("shin"); if (!G.wide) l.push("pong"); while (l.length) fukuro.push(l.splice(Math.floor(Math.random() * l.length), 1)[0]); if (fukuro[0] === mae) fukuro.push(fukuro.shift()); }
      mae = fukuro.shift(); if (mae === "shin") shinStart(); if (mae === "shin" || mae === "pong") show(mae); else asobu(mae);
    }
    function asobu(k, scene) { const now = clock(); if (!E.rally) tate = 4.6; show("face", "asobi"); if (toy) { bye = toy; bye.out = now; } toy = { k, at: now, a: 0, n: 1, scene }; }
    function yame() { if (toy) { bye = toy; bye.out = clock(); toy = null; } }

    // ---- 大きさ・場所 ----
    function size_() {
      const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight, r = Math.min(devicePixelRatio || 1, 2.5), wide = innerWidth >= 900;
      if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
      G = mini ? { w, h, r, wide, mid: w * (wide ? 0.53 : 0.215), y: h * (wide ? 0.2 : 0.17), s: wide ? 0.62 : Math.min(0.42, w / 940) } : { w, h, r, wide, mid: w * (wide ? 0.72 : 0.5), y: h * (wide ? 0.43 : 0.285), s: wide ? Math.min(1.75, (w * 0.5) / 345, (h * 0.5) / 230) : Math.min(1.08, w / 372) };
    }
    // 群れの場面：言葉の置き場所。はじめの何個かは、手前の人の頭の上に、重ならないように
    //   mure … 群れの動き（crowd.js）。言葉も、その人といっしょに横へ流れる。turn 回った量・flow(y) その高さの速さ・after(秒) これから回る量
    let mure = null, turn0 = 0;
    function flood(m) {
      mure = m || null; turn0 = mure ? mure.turn : 0; const heads = mure?.heads, ride = (v, s) => (mure ? v * mure.after(s) : 0);
      const { w, h, mid, wide } = G, out = [], used = [], FIRST = wide ? 16 : 11, q = layout("face");
      for (let i = 0; i < NW; i++) {
        let x, y, s, a, v = 0, who = i % SAY.length;
        const at = (o, d) => o.x + ride(o.v, TIMES[i] + d), side = wide ? 78 : 64, ok = x => x > side && x < w - side; // 出てから読みおわるまで、画面の中にいる人
        const p = i < FIRST && (heads || []).find(o => !o.used && ok(at(o, 0)) && ok(at(o, 2)) && used.every(u => Math.abs(u[1] - o.y + 24) > 46 || (Math.abs(at(u[2], 0) - at(o, 0)) > 158 && Math.abs(at(u[2], 2) - at(o, 2)) > 158)));
        if (p) { p.used = 1; x = p.x; y = p.y - 24; s = wide ? 1.12 : 0.98; a = 1; v = p.v; used.push([x, y, p]); }
        else { x = mid + (rnd(i) + rnd(i + 0.31) - 1) * w * (wide ? 0.62 : 0.72); y = h * (0.05 + 0.9 * rnd(i + 0.57)); s = 0.42 + 0.75 * rnd(i + 0.83) ** 2; a = (0.26 + 0.5 * rnd(i + 0.21)) * (1 - 0.3 * (i / NW)); v = mure ? mure.flow(y) : 0; }
        const c = q.c[Math.floor(rnd(i + 0.7) * q.main)], ts = T.suck + 0.32 * (Math.hypot(x - mid, y - h * 0.3) / h) + rnd(i + 0.4) * 0.14;
        out.push(x, y, s, who, c[0] * q.g, c[1] * q.g, v, a, TIMES[i], ts, T.land - ts + rnd(i + 0.9) * 0.05, (rnd(i + 0.66) - 0.3) * 0.5);
      }
      for (const o of heads || []) o.used = 0;
      if (!tex) words();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf[5]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
    }

    // ---- 一コマ ----
    function frame(now) {
      if (!on) return;
      raf = requestAnimationFrame(frame);
      if (!ok || gl.isContextLost() || !G) return;
      me.draw();
    }
    let was = 0;
    function draw() {
      const t = clock(), dt = clamp(t - was, 0.001, 0.1); was = t;
      const f = r => 1 - Math.exp(-dt * r); // コマの速さによらず、なめらかに近づく
      const v = o.voice ? o.voice() : null, lv = v?.level || 0;
      level += (lv - level) * f(lv > level ? 38 : 16); soft += (lv - soft) * f(5);
      if (v?.wave) for (let i = 0; i < 64; i++) { trail[i] += (wave[i] - trail[i]) * f(9); wave[i] = v.wave[i]; }
      const eating = ate >= 0 ? t - ate : -1;
      // 台詞に合わせて、しぐさを進める
      if (v?.raw && v.raw !== cur?.raw) { hen = null; kaiwa = 0; cur = { raw: v.raw, list: mama ? [] : (ACT.find(a => v.raw.slice(2).startsWith(a[0])) || [0, [0, "face", "smile"]]).slice(1) }; mama = false; step = 0; quiet = 0; rally = null; owari = 0; if (stow) stow.shut = Math.min(stow.shut, Math.max(t, stowIn())); if (mv.k === "bow") mv.at = Math.min(mv.at, t - 2.1); }
      if (!v?.raw) { if (cur) { cur.done = true; } } else if (cur) while (step < cur.list.length && due(cur.list[step][0], v)) { const [, k, a, m] = cur.list[step++]; show(k, a, m); }
      if (cur?.done) { while (step < cur.list.length) { const [, k, a, m] = cur.list[step++]; if (step === cur.list.length) show(k, a, m); } if (dev !== "face" && !bake && !tome && t - Math.max(devAt, dev === "beat" && pulse < 1e8 ? pulse : 0) > stay(dev)) show("face", "smile"); cur = null; }
      if (!cur && !tome && !bake && dev !== "face" && dev !== "pong" && dev !== "shin" && t - devAt > Math.max(6.5, stay(dev) + 2)) show("face", "smile");
      // 一言への、顔の返事
      if (hen && !cur && !gone) { const l = hen.list[hen.i]; if (!l) hen = null; else if (t - hen.at >= l[0]) { hen.i++; show(l[1], l[2], l[3]); } }
      // だれも話さないと、ひとり遊び → うとうと
      quiet = lv > 0.02 || eating >= 0 ? 0 : quiet + dt;
      if (!mini) { // しばらく待たされると、一人で遊ぶ。パソコンは、師匠と自分の話が続いているあいだも
        const ASO = { pong: 9, shin: SHIN.END }[dev];
        if (ASO) { if (!cur && t - devAt > ASO) { show("face", dev === "shin" ? "proud" : "happy"); hen = { at: t, i: 0, list: [[1.8, "face", "smile"]] }; } }
        else if (toy) { toy.a += (1 - toy.a) * f(9); if (!toy.scene && toy.k !== "neru" && (quiet > 40 || t - toy.at > 15)) asobo(); }
        else if (cur || lv > 0.02 || eating >= 0 || up >= 0 || stow || tome || dev !== "face" || hen || E.hole > 0.5 || !HIMA.has(name)) hima = 0;
        else if ((hima += dt) > (G.wide ? 4.5 : 7) || (G.wide && kaiwa > 2 && hima > 0.4)) { hima = 0; asobo(); }
      }
      // 写真の目が、案内の目になる
      if (uts && t - uts > UTS) { put("face", true); prev = DEV.kesu; swap = t; uts = 0; tome = false; arg = undefined; }
      me_ = swap ? 1 - ss(0.05, 1.0, t - swap) : 0; if (swap && t - swap > 1.05) swap = 0;
      // 登場：目をさます
      if (up >= 0) { const s = t - up, W = [[UP.eye, "sleepy"], [UP.wide, "smile"], [UP.smile, "happy", "nod"], [UP.smile + 1.1, "smile"]]; while (upStep < 4 && s >= W[upStep][0]) { const w = W[upStep++]; if (!cur) show("face", w[1], w[2]); } if (upStep > 3 && s > 5) up = -1; }
      { // 下に箱が出ているあいだは、蝶ネクタイまで見えるように、上へよける。それでも足りない分だけ、小さくなる
        const on_ = top_ && !G.wide && !mini, k = on_ ? clamp((top_ - 20 - head_) / (278 * G.s), 0.55, 1) : 1;
        lift += ((on_ ? Math.min(0, top_ - 12 - 163 * G.s * k - G.y) : 0) - lift) * f(7); small_ += (k - small_) * f(7);
      }
      // 表情
      for (const k in E0) E[k] += (goal[k] - E[k]) * f(k === "cover" ? 9 : k === "hole" ? 1.5 : G.wide ? 11 : 15); // パソコンは大きく映るので、少しゆっくり
      E.tie += ((dev === "face" || KAO[dev] ? tie : 0) - E.tie) * f(6);
      if (dev === "zaru") goal.y = -4 * ss(1.75, 2.15, t - devAt);
      if (t > gazeAt) { const at = muki(); gazeTo = at ? [at[0] * 4.5, at[1] * 2.5] : [(Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.6]; gazeAt = t + 0.9 + Math.random() * 2; }
      if (name === "read") gazeTo = [((t * 0.8) % 1) * 9 - 4.5, 0];
      if (dev === "mimi") koeAt(t);
      if (E.lupe > 0.02) { lens = lensAt(t); if (name === "lupe") gazeTo = [Math.sin(t * 6.5) * 1.5, 0]; }
      if (name === "rally" && rally) { ball = ballAt(t); gazeTo = [ball[0] * 0.26, clamp(ball[1] * 0.3, -3.4, 1.4)]; gazeAt = t + 0.3; }
      if (bye && (E.rally < 0.03 || (toy && t - bye.out > 0.3))) bye = null; else if (bye && toy) bye.a = 1 - clamp((t - bye.out) / 0.28);
      if (toy) { ASOBI[toy.k].step(toy, Math.max(t, toy.at)); const q = toy; /* 始めた瞬間は、t のほうがわずかに前。玉が0個になるのを防ぐ */ if (q.tx !== undefined) { const r = f(q.fast ? mix(7, q.fast, clamp((t - q.at) / 0.6)) : 7); yoko += (q.tx - yoko) * r; tate += (q.ty - tate) * r; gazeTo = [clamp((q.px - yoko) * 0.24, -5.4, 5.4), clamp((q.py - tate) * 0.3, -4.2, 3)]; gazeAt = t + 0.3; } }
      else yoko *= 1 - f(stow ? 7 : 12);
      yoru += ((stow ? 1 : 0) - yoru) * f(8); // 箱の上へ、顔をよける
      if (stow) {
        const e = t - stow.shut;
        if (name === "rally") { ball = stowAt(t, stow.balls.length - 1); gazeTo = t < stowIn() - 0.9 ? [(ball[0] - yoko) * 0.26, clamp(ball[1] * 0.3, -3.4, 1.4)] : stow.b && t > stow.b && e < -0.3 ? [-4.6, 0.6] : [0, 4.2]; gazeAt = t + 0.3; } // 玉を追う → 手もとを見る → 話した師匠をちらっと → また手もとを見て、ふたを閉める
        if (e > 0.5 && name === "rally") show("face", "smile", "nod"); // しまえた
        if (e > 0.95) { stow = rally = null; owari = kaiwa = 0; }
      }
      if (name === "hate") gazeTo = [0.6, -1.2];
      if (name === "mairi") gazeTo = [0, 0];
      if (name === "away") { gazeTo = [1.7 + 0.5 * Math.sin(t * 1.3), -1.2]; gazeAt = t + 0.3; } // とぼける：スマホでもパソコンでも、師匠と反対の右上を見る
      if (name === "look") gazeTo = [Math.sin(t * 3.4) * 6.5, 1];
      if (name === "jitto") gazeTo = [0, 0];
      if (uro) { uroro(t, f); if (!on) return; } else if (uX || uY || uR) { uX *= 1 - f(6); uY *= 1 - f(6); uR *= 1 - f(6); uP *= 1 - f(6); uW *= 1 - f(6); uH = 0; if (Math.abs(uX) + Math.abs(uY) + Math.abs(uR) < 0.02) uX = uY = uR = uP = uW = 0; }
      for (const i of [0, 1]) gaze[i] += (gazeTo[i] - gaze[i]) * f(G.wide ? (toy ? 14 : 8) : 20);
      if (name === "jitto") { blink = 0; blinkAt = t + 1; } else if (t > blinkAt) { const k = (t - blinkAt) / 0.17; blink = k < 1 ? Math.sin(k * Math.PI) : 0; if (k >= 1) blinkAt = t + (Math.random() < 0.2 ? 0.08 : 1.8 + Math.random() * 3); } else blink = 0;
      // 体のかわりに、板ごと動く：息・うなずき・かしげる・お辞儀
      const m = t - mv.at, nod = mv.k === "nod" && m < 0.8 ? Math.sin(clamp(m / 0.8) * Math.PI * 2) * 0.2 * (1 - m / 0.9) : 0, tilt = mv.k === "tilt" ? ss(0, 0.3, m) * (1 - ss(1.6, 2.2, m)) * 0.16 : 0;
      // あごを上げる・首をかしげる：その顔のあいだ、そのまま。終わったら、なめらかに戻る
      const pose = k => mv.k === k && name === k && dev === "face";
      chin += ((pose("doya") ? ss(0.25, 0.62, m) + 0.35 * Math.sin(clamp((m - 0.5) / 0.35) * Math.PI) : 0) - chin) * f(14); kashi += ((pose("hate") ? ss(0.1, 0.5, m) * 0.19 + 0.06 * Math.sin(clamp((m - 1.1) / 0.5) * Math.PI) : 0) - kashi) * f(14);
      const bow = mv.k === "bow" ? ss(0.1, 1.0, m) * (1 - ss(2.1, 3.3, m)) : 0, back = mv.k === "bow" ? Math.sin(clamp(m / 0.34) * Math.PI) * 0.16 : 0, hop = mv.k === "pyon" ? Math.sin(clamp((m - 0.05) / 0.3) * Math.PI) + 0.3 * Math.sin(clamp((m - 0.35) / 0.18) * Math.PI) : 0;
      // 板の向き・かたむきは、ゆっくり近づける（1コマで向きが変わると「キリッと」見えた。2026/12/30 nitoka「後、なんか、キリッと動く気がする」）
      muku += ((name === "away" && dev === "face" ? 0.12 : muki() ? muki()[0] * 0.13 : 0) - muku) * f(7);
      const ku = (dev === "face" || bake) && mv.k !== "bow" && KUBI[name] || [0, 0]; for (const i of [0, 1]) kubi[i] += (ku[i] - kubi[i]) * f(6);
      utsu += ((stow && name === "rally" && gazeTo[1] > 3 ? 1 : 0) - utsu) * f(9); // うつむく
      const pitch = uP + Math.sin(t * 1.1) * 0.03 + utsu * 0.52 + (mv.k === "peko" && m < 0.62 ? 0.46 * Math.abs(Math.sin((m / 0.62) * Math.PI * 2)) : 0) + nod - back - chin * 0.24 + bow * 1.16 - soft * 0.05 + kubi[1], yaw = uW + Math.sin(t * 0.47) * 0.09 + lens[0] * 0.008 * E.lupe + mix(muku, gaze[0] * 0.045, E.rally) + (mv.k === "iya" && m < 0.9 ? Math.sin(m * 17) * 0.3 * (1 - m / 0.9) : 0), roll = uR + Math.sin(t * 0.63) * 0.016 + tilt - chin * 0.05 + kashi + kubi[0] + (toy && toy.k === "neru" ? 0.05 * Math.sin((t - toy.at) * 0.85) + 0.05 : 0);
      const R = mm(rot([0, 0, 1], roll), mm(rot([0, 1, 0], yaw), rot([1, 0, 0], -pitch)));
      // 出てくる・散る・言葉を食べる
      let far = born ? 1 - ss(0, 1.1, t - born) : 0, see = born ? ss(0, 0.5, t - born) : 0, grow = 1, flash = 0;
      if (eating >= 0) {
        const out = ss(0, 0.8, eating); // わっと広がるとき、ドットも人の群れへ散る
        far = eating < T.suck + 0.25 ? out : 1 - ss(T.suck + 0.25, T.land, eating) ** 2.2; see = eating < T.suck + 0.25 ? 1 - ss(0.3, 1.1, eating) : ss(T.suck + 0.25, T.land - 0.1, eating);
        if (eating > T.land) { flash = Math.exp(-(eating - T.land) * 4.5); grow = 1 + 0.1 * Math.exp(-(eating - T.land) * 6) * Math.cos((eating - T.land) * 16); tie = 1; goal.tie = 1; }
        if (eating > T.land + 1.4) ate = -1;
      }
      // はける：散って消えずに、「すみません」とぺこぺこして、近いほうの端へ、そそくさと（2026/12/30 nitoka「むさんする形じゃなくして。なんか申し訳なさそうな顔して、近くにはけていく形でお願い」）
      //   小さいとき … スマホは左、パソコンは上。大きいとき … 右へ。出てくるときも、同じ端から
      let ox = uX, oy = uY - uH;
      if (hake) {
        const s = t - hake.at, W = 185 * G.s + 10, [dx, dy] = !mini ? [G.w - G.mid + W, 0] : G.wide ? [0, -(G.y + 150 * G.s)] : [-(G.mid + W), 0];
        if (hake.in && bake) { const u = clamp(s / 1.25), k = (1 - u) ** 2.4; ox = dx * k + (dx ? 0 : Math.sin(s * 5.2) * 26 * G.s * (1 - u)); oy = dy * k + (dx ? Math.sin(s * 5.2) * 22 * G.s * (1 - u) : 0); far = 0; see = ss(0, 0.8, s); if (u >= 1) { hake = null; born = t - 9; } } // ゆらゆら、すーっと
        else if (hake.in) { const u = clamp(s / 0.5), k = u < 1 ? (1 - u) ** 3 - 0.16 * Math.sin(u * Math.PI) * u : 0; ox = dx * k; oy = dy * k; far = 0; see = 1; if (u >= 1) { hake = null; born = t - 9; } }
        else {
          const u = clamp((s - (mini ? 0.62 : 0.05)) / (mini ? 0.8 : 0.6)), k = u * u * (0.35 + 0.65 * u); ox = dx * k; oy = dy * k - (dx ? Math.abs(Math.sin(u * Math.PI * 3)) * 13 * G.s : 0);
          if (u >= 1) return me.stop();
        }
      } else if (gone) { far = ss(0, 0.9, t - gone) * 0.9; see = 1 - ss(0.1, 0.9, t - gone); if (t - gone > 1) return me.stop(); }
      // 登場：はじめは、一粒の光だけ。大きく近くにいて、引いていく
      const s = up >= 0 ? t - up : 99, wok = s - UP.open;
      let px = 0, py = 0, lit = 0, run = 0;
      if (wok < 0) {
        px = -7 * ss(0.78, 0.92, s) + 14 * ss(1.1, 1.26, s) - 7 * ss(1.44, 1.54, s); py = -2.6 * Math.sin(clamp((s - 1.55) / 0.17) * Math.PI);
        lit = ss(UP.spot, UP.spot + 0.3, s) * (1 - Math.sin(clamp((s - 0.98) / 0.1) * Math.PI)); run = 26 * clamp((s - UP.line) / (UP.open - UP.line)) ** 4;
        grow = mix(2.3, 1, clamp((s - 1.2) / (UP.open - 1.2)) ** 3);
      } else if (wok < 2) { grow = 1 + 0.08 * Math.exp(-wok * 6) * Math.cos(wok * 17); flash = Math.max(flash, 0.5 * Math.exp(-wok * 5)); }
      if (dev === "don") { const h = t - devAt - 0.44; if (h > 0) { grow *= 1 + 0.13 * Math.exp(-h * 7) * Math.cos(h * 26); flash += 0.5 * Math.exp(-h * 9); } } // どん
      if (dev === "beat" && t > pulse) { const p = ((t - pulse + 0.3) % 0.86) / 0.86, k = Math.exp(-(((p - 0.45) / 0.07) ** 2)); grow *= 1 + 0.035 * k; flash += 0.05 * k; } // どくん
      // 明るさ
      const fine = dev === "robo" || dev === "shin" ? t - devAt : 0; // 細かい板に替わっているか
      if (fine) (dev === "robo" ? roboDraw : shinDraw)(fine);
      const q = layout(dev), pic = PIC[dev], young = clamp((t - devAt - 0.12) / 0.3);
      if (see > 0.01) {
        for (let i = 0; i < q.c.length; i++) { const c = q.c[i]; aka = 0; bmp[i] = pic(c[0], c[1], t); red[i] = aka; }
        for (let i = 0; i < N; i++) { const k = q.map[i], w = c => c; L[i * 2] = bmp[k] * young + flash * (0.5 + 0.5 * S[i]); L[i * 2 + 1] = k < q.main || q.c[k][2] === 3 ? 1 : q.c[k][2] === 2 ? clamp(bmp[k] * 9) : E.tie; if (dev === "kesu" && mina && !red[k]) L[i * 2 + 1] *= Math.max(1 - ss(0.45, 0.6, t - devAt), uts ? clamp(bmp[k] * 6) : 0); if (uts && red[k] && bmp[k] < 0.06) { L[i * 2 + 1] = bmp[k] * 16; red[k] = 0; } if (me_ && k < q.main) L[i * 2 + 1] = Math.max(ss(0.1, 0.9, t - swap), clamp(bmp[k] * 3)); if (fine) L[i * 2 + 1] *= 1 - ss(0.45, 0.6, fine); if (red[k] && L[i * 2 + 1] > 0) L[i * 2 + 1] = 1 + red[k]; if (E.hole > 0.1 && dev === "face") { const c = q.c[k], d = Math.hypot(c[0] - 9, c[1] + 3) + (S[i] - 0.5) * 3 + Math.sin(t * 31 + c[1]) * 0.7 - E.hole; if (d < 0) L[i * 2 + 1] = 0; else if (d < 2.2) L[i * 2] *= 0.35; } }
        if (wok < 1.4) for (let i = 0; i < N; i++) { const k = q.map[i], c = q.c[k]; if (k >= q.main) continue;
          if (wok < 0) { const y = run ? Math.sin(c[0] * 0.5 + t * 27) * 2.2 * Math.min(1, run / 9) * Math.max(0, 1 - (c[0] / 25) ** 2) : 0, v = fill(Math.hypot(Math.max(0, Math.abs(c[0] - px) - run), c[1] - py - y) - 1.15) * lit; L[i * 2] = v * 1.25; L[i * 2 + 1] = clamp(v * 4); }
          else { L[i * 2] = Math.max(L[i * 2] * ss(0.1, 0.5, wok), 1.15 * Math.exp(-wok * (4.5 + 5 * S[i]))); L[i * 2 + 1] = clamp(17 * (1 - (1 - Math.min(1, wok / 0.24)) ** 3) - Math.abs(c[1]) + 0.5); } }
        gl.bindBuffer(gl.ARRAY_BUFFER, buf[2]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, L);
      }
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const d = DEV[dev], k = swap ? ss(0, 0.9, t - swap) : ss(0, 0.5, t - devAt), Wd = mix(prev[0] * prev[2], d[0] * d[2], k), Hd = mix(prev[1] * prev[2], d[1] * d[2], k), Rd = mix(prev[3] * prev[2], d[3] * d[2], k), sc = (G.s * grow * (0.94 + 0.06 * see) * (1 - 0.13 * bow)) * small_ * (mini ? mix(KAO[was_] ? 1.24 : 1, KAO[dev] ? 1.24 : 1, k) : 1); // 小さく出ているときは、かぶりものを少し大きく
      const cam = u => { gl.uniform4f(u.uV, G.w, G.h, G.r, t); gl.uniform4f(u.uO, G.mid + ox, G.y + lift + oy + (Math.sin(t * 0.9) * 4 + (bake ? Math.sin(t * 2.2) * 6 : 0) - 26 * hop) * G.s, sc, 760); gl.uniformMatrix3fv(u.uM, false, R); gl.uniform3f(u.uPv, 0, Hd * 0.5 * clamp(bow * 3), 0); };
      if (see > 0.01) {
        gl.useProgram(P.plate.p); cam(P.plate.u); gl.uniform4f(P.plate.u.uB, Wd + 16, Hd + 16, Rd + 8, 1); gl.uniform4f(P.plate.u.uC, see * (dev === "obake" ? 1 - ss(0, 0.25, t - devAt) : was_ === "obake" ? ss(0, 0.3, t - devAt) : 1) * (1 - far) ** 2 * (wok < 0 ? 0 : ss(0, 0.14, wok)), soft + flash, 0, 0);
        gl.bindVertexArray(vaoP); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (fine > 0.42) { const R_ = dev === "robo" ? ROBO : SHIN; tex3 = picture(R_.c, tex3 || undefined); gl.useProgram(P.photo.p); const u = P.photo.u; cam(u); gl.uniform4f(u.uB, d[0] * d[2], d[1] * d[2], R_.w / 3, R_.h / 3); gl.uniform4f(u.uC, see * ss(0.42, 0.56, fine), fine, 0, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex3); gl.uniform1i(u.uT, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
        const ph = dev === "kesu" && mina ? t - devAt : 0;
        if (ph > 0.42) {
          tex2 ||= picture(mina.c); const z = ph - XAT, off = 0.62 * ss(0.95, 1.3, z) * (1 - ss(1.35, 1.95, z)), sink = uts ? 1 - ss(0.1, UTS - 0.1, t - uts) : 1;
          if (sink > 0) { gl.useProgram(P.photo.p); const u = P.photo.u; cam(u); gl.uniform4f(u.uB, 36 * d[2], 42 * d[2], 36, 42); gl.uniform4f(u.uC, see * sink * ss(0.42, 0.56, ph), ph, z, off); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex2); gl.uniform1i(u.uT, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
        }
        gl.useProgram(P.dot.p); const u = P.dot.u; cam(u); gl.uniform4f(u.uK, t - devAt, prev[2], d[2], far); gl.uniform4f(u.uC, see, 0, 0, 0); gl.uniform1f(u.uMir, 0);
        gl.bindVertexArray(vaoD); gl.drawArrays(gl.POINTS, 0, N);
      }
      if (eating > T.words && eating < T.land + 0.1) {
        gl.useProgram(P.word.p); const u = P.word.u; cam(u); gl.uniform1f(u.uNow, eating); gl.uniform1f(u.uTurn, mure ? mure.turn - turn0 : 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u.uT, 0);
        gl.bindVertexArray(vaoW); let n = 0; while (n < NW && TIMES[n] < eating) n++;
        if (n) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      }
      gl.bindVertexArray(null);
    }
    // 「呼んでない。」と言われても、すぐには帰らない（2027/1/1 nitoka「さっと消えすぎかな。ちょっと何セリフかウロウロしたり、壁から見てたりして、もう喋りかけてくれないと分かったら、悲しそうにゆっくり帰る感じかな」）
    //   st 0 … 期待した目で見る　1 … 壁ぎわへ寄って、じっと見る（パソコンは、天井から逆さに）　2 … しょんぼりして、帰る
    //   uX uY uH … 置き場所のずれ（px）・足どりのはずみ　uR uW uP … かたむき・横向き・うつむき
    let uro = null, uX = 0, uY = 0, uH = 0, uR = 0, uW = 0, uP = 0;
    const uroTo = st => { uro.up = uro.st === 1; uro.st = st; uro.at = clock(); uro.from = G.wide ? uY : uX; };
    //   期待した目で見る → そのまま壁ぎわへ寄って、じっと見る → 悲しそうな顔で、帰る。とちゅうで、画面から消えない
    //   （2027/1/1 nitoka「ちょっと期待した目で見て、壁からじっと見て、4吹き出しぐらいで、悲しそうな顔で帰るぐらいを想像してた」。前の、左右のうろうろ・一度はけてからのぞく・とぼとぼ歩いて出直す、は「チラチラが長い」「一回帰ってから出てくるのも分からん」でやめた）
    function uroro(t, f) {
      const q = t - uro.at, W = G.wide, kao = n => name === n || show("face", n), k = G.s / 0.42, kabe = W ? -G.y + 5 * k : 8 - G.mid, out = W ? -(G.y + 150 * G.s) : -(G.mid + 190 * G.s);
      let d = 0, r = 0, p = 0, h = 0, v = 5, g = W ? [-3.4, 2.4] : [2, 3]; // d … 壁のほう（スマホは左、パソコンは上）へのずれ
      if (uro.st === 0) { kao("uroK"); h = q < 0.7 ? Math.abs(Math.sin((q / 0.35) * Math.PI)) * 4 * k : 0; if (q > 1.6) uroTo(1); } // ぴょこぴょこ、と期待
      else if (uro.st === 1) { kao("nozo"); d = kabe; r = W ? Math.PI : 0.2; g = W ? [3.2, -2.2] : [4, 2.6]; } // パソコンは、天井から逆さに
      else {
        const z = q - 1.1, u = bake ? ss(0, 2.2, z) : ss(0, 0.8, z) * 0.35 + ss(1.05, 2.1, z) * 0.65; // しょんぼりして、ひと足、もうひと足
        kao("shobon"); v = 16; d = mix(uro.from, out, u); r = W && uro.up ? Math.PI : 0.06; p = (W && uro.up ? -1 : 1) * 0.3 * ss(0, 0.8, q); g = [0, W && uro.up ? -2.6 : 3];
        if (z > 2.3) return me.stop();
      }
      if (W) uY += (d - uY) * f(v); else uX += (d - uX) * f(v);
      uH += (h - uH) * f(20); uR += (r - uR) * f(W ? 6 : 8); uW += ((W ? 0 : uro.st === 1 ? 0.2 : 0) - uW) * f(7); uP += (p - uP) * f(5);
      gazeTo = g; gazeAt = t + 0.3;
    }
    function shimau_(balls) { stow = { at: clock(), balls, x: 0, shut: 1e9 }; show("face", "rally"); if (G.wide) bye = null; }
    const me = {
      T, UP,
      // tie … 蝶ネクタイをつけて出る　small … すみに小さく（ほかの人の写しが立っているとき）
      // obake … おばけの姿で出る。帰るまで、そのまま
      // first … はじめての登場。一粒の光から（UP）
      wake({ tie: bowtie = 0, small = false, first = false, obake = false } = {}) { if (!ok) return; on = true; mini = small; gone = 0; ate = -1; tie = bowtie; cur = null; rally = stow = toy = bye = hen = null; hima = kaiwa = muku = 0; hake = small ? { at: clock(), in: true } : null; kubi = [0, 0]; uts = swap = me_ = 0; uro = null; uX = uY = uH = uR = uW = uP = 0; owari = lift = top_ = 0; small_ = 1; quiet = 0; size_(); bake = obake; put(obake ? "obake" : "face", true); E = obake ? { ...E0, tie: bowtie, ...FACE.bake } : { ...E0, l: 0.09, r: 0.09, mw: 2 }; show("face", obake ? "bake" : small ? "smile" : "sleepy"); born = clock(); was = born; up = first ? born : -1; upStep = 0; if (first) { born -= 9; show("face", "calm"); E.l = E.r = 0.09; } cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); if (!small && !first) { setTimeout(() => on && !cur && name === "sleepy" && show("face", "smile"), 1250); } },
      eat(mure) { if (!on) return false; flood(mure); ate = clock(); show("face", "calm"); return true; },
      // 登場を急ぐ：板が開くところへ
      rise() { if (up < 0 || clock() - up > UP.open - 0.25) return false; up = clock() - UP.open; return true; },
      // 言葉を読み込むところを飛ばして、吸いこむところへ
      hurry() { if (ate < 0 || clock() - ate > T.suck - 0.05) return false; ate = clock() - T.suck; return true; },
      // だれかが話した。スマホは、そちらを見る（左 師匠・右 自分）。raw … その一言（顔で返事をする）
      hear(side, raw) {
        look = side; if (!G.wide) gazeAt = 0; quiet = 0;
        if (!side) { uro = null; kaiwa = 0; hen = null; if ((toy && !toy.scene) || dev === "shin" || dev === "pong") show("face", "smile"); }
        else {
          kaiwa++; if (!G.wide && ((toy && !toy.scene && toy.k !== "neru") || dev === "shin" || dev === "pong")) show("face", "smile"); // スマホは、だれかが話したら、やめて聞く
          if (toy?.k === "neru") { show("face", "bikkuri", "pyon"); hen = { at: clock(), i: 0, list: [[0.7, "face", "smile"]] }; } // 目をさます
          const h = raw && (up < 0 || clock() - up > UP.smile + 0.3) && !stow && !toy && dev !== "shin" && E.hole < 0.5 && !uro && name !== "stare" && HEN.find(a => raw.startsWith(a[0])); if (h) hen = { at: clock(), i: 0, list: h.slice(1) }; else if (raw && hen) hen = null;
        }
        if (stow) { if (side && !stow.b) { stow.b = clock(); stow.shut = Math.max(stow.b + 1.05, stowIn() + 0.25); } } // しまい始めた次の一言で、ふたを閉める
        else if (toy?.scene && side) { if (owari) { const bs = (toy.b || []).map(b => pathAt(b, clock())); shimau_(bs.length ? bs : [[0, -8]]); } else if (toy.b) toy.n = Math.min(3, toy.n + 1); }
        else if (owari && rally && side && up < 0) shimau_([rally.at < 0 ? from_(side[0] > 0) : ballAt(clock())]);
        else if (rally && side && up < 0) { const mine = side[0] > 0; ball = rally.at < 0 ? from_(mine) : ballAt(clock()); rally = { from: ball[0], y: ball[1], mine, at: clock() }; if (name !== "rally") show("face", "rally"); }
      },
      // 言い合いを見る（案内が話すまで）。パソコンは、見ないで、一人でお手玉をしている
      rally() { if (on) { stow = null; owari = 0; if (G.wide) { rally = null; asobu("tama", true); } else rally = { from: 0, y: 5, at: -9 }; } },
      // 次の一言から、玉をしまい始める
      shimau() { if (on && (rally || toy?.scene)) owari = 1; },
      // 下に出た箱に、蝶ネクタイが隠れないよう、上へよける（y … 箱の上のふち。0 で戻る　head … 上のボタンの下のふち）
      above(y, head = 0) { top_ = y; head_ = head; },
      show: (...x) => { kaiwa = 0; hen = null; show(...x); },
      // 「呼んでない。」と言われた → 期待した目で見て、壁ぎわへ。kike … ほかの人が、また一言話した（4つ目で、帰る）
      urouro() { if (on && mini && !gone && !uro) { hen = null; uro = { st: 0, at: clock(), n: 0, from: 0 }; } },
      get uro() { return !!uro; },
      kike() { if (!uro || uro.st > 1) return; const n = ++uro.n; if (n >= 4) uroTo(2); else if (n === 2 && !uro.st) uroTo(1); },
      // chiru … 散って消える（千里眼の最後だけ）。ふだんは、端へはける
      leave(chiru) {
        if (!on || gone) return;
        if (uro && !chiru) { if (uro.st < 2) uroTo(2); return; }
        gone = clock(); hen = null; owari = 0; rally = stow = null;
        if (chiru) hake = null; else { hake = { at: gone }; show("face", mini ? "sumi" : "happy", mini ? "peko" : ""); }
      },
      asobi(k) { fukuro = [k]; asobo(); }, // 試すとき用
      stop() { on = false; gone = 0; cancelAnimationFrame(raf); if (tex) { gl.deleteTexture(tex); tex = null; } if (tex2) { gl.deleteTexture(tex2); tex2 = null; } if (tex3) { gl.deleteTexture(tex3); tex3 = null; } cv.width = cv.height = 1; G = null; },
      resize() {
        if (!on) return;
        const w = G.wide; size_(); if (w === G.wide) return;
        if (toy) { const scene = toy.scene, n = owari; show("face", "smile"); bye = null; if (scene) { rally = { from: 0, y: 5, at: -9 }; owari = n; } } // 途中で、画面の形が変わった
        else if (rally && !stow) { const n = owari; rally = null; asobu("tama", true); owari = n; }
      },
      draw,
      get on() { return on; },
      get small() { return on && mini && !gone; },
      get dev() { return dev; },
    };
    addEventListener("resize", me.resize);
    return me;
  };
  // 字を声に合わせて出す台詞か
  make.words = raw => (ACT.find(a => raw.slice(2).startsWith(a[0])) || []).slice(1).some(x => typeof x[0] === "string");
  return make;
})();
