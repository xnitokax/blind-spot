// =========================================================
//  BGM：三部の試作の曲（WebAudio でその場で鳴らす。曲のファイルは使わない）
//    2026/12/22 nitoka「Sky lady って曲のビートみたいな感じ」「謎解きっぽく」
//    2026/12/23 nitoka「音楽は雰囲気に合わせてもっと早いほうがいいかもね。Sky ladyみたいなオシャレさも欲しい」
//    2026/12/23 nitoka「音楽後ろのざらざら要らないと思う。後、Sky ladyがいいの！！！聞いた？ラップのビートだよ？」
//      → Sweet William「Sky Lady」（2016『Arte Frasco』。96BPM・A♯マイナー。Jeff Lorber Fusion「Magic Lady」のローズをループした、ラップのビート）
//        に寄せて作り直した。曲そのもの・ネタの音は使わない。同じ作り方（ローズのループ＋ブームバップの太い太鼓）のオリジナル
//      → レコードのちりちり（ざらざら）はやめた
//      nitoka が送ってくれた動画は「Sky Lady by da dee mix」（DA-Dee-MiX：インストのヒップホップのバンド。生演奏の Sky Lady）
//        → 打ちこみっぽさを減らし、生のバンドらしく：太鼓の時間と強さを少しずつ揺らす、スネアは少し後ろ、ゴーストノート、
//          16分のハイハットに開いた音、ギターの短いカッティング（こもらせる）
//    2026/12/23 nitoka「Sweet Williamの方も好き。こっちはなんかおしゃれ感強いよね。…バンド？だっけ？バージョンで、ピアノとトラン？とかでおしゃれに感じる」
//      → バンドの版（生ピアノの刻み＋やわらかいトランペット。フリューゲルホルンのように丸く、低め）を足して、いちばん上に。
//        Sweet William 寄り（ローズのループ）は、打ちこみのビートのまま残す。夜の街はやめた
//    2026/12/23 nitoka「いや、違う。。。スカイレディの楽譜持ってきてよ。…あの目が覚める感じ」
//      → 楽譜・Tab 譜は見つからなかった。ネタの「Magic Lady」のコードは Chordify（みんなで作るコード譜）に Bm7・C♯7・F♯m7・Dmaj7 とあった。
//        Sky Lady は A♯マイナーなので、4つ上げると D♯m7・F7・A♯m7・F♯maj7（iv → V → i → VI）。
//        短調なのに2つ目で長調の V7 に上がるところが「目が覚める」ところだと読んで、和音をこの並びに変えた（B♭マイナーで書いている）。
//        曲の節（メロディ）はまねしていない。和音の並びだけ
//    2026/12/23 nitoka「メロディーが、これより早い感じで、。。音楽ファイル渡しても、音の波形とかで分からん？」→ DA-Dee-MiX の Sky Lady の音を波形で読んだ
//      （ファイルはリポジトリに入れていない。読んだのは数だけ）：
//        テンポ 99 前後。A♯マイナー。2小節のループで、和音は2拍ずつ変わる：Bmaj9 → A♯m7/F → D♯m9 → F7sus(♭9)（ベースは D・E・A♯ から半音で次へ入る）
//        節は C5〜D♯5 のせまい中を、16分で同じ音を連打したり、C・C♯・D と半音で揺れたりする（1拍に音の立ち上がりが 2.5 回くらい）
//        スネアは 2・4 拍。低い音（キック・ベース）が全体の半分くらいの量
//      → 曲の流れ（和音の並び・速さ・節の動き方）を、この形に寄せた。節そのものは写していない（形の似た、自分の節）
//    2026/12/23 nitoka「んー、気持ち悪いかも。違うね。」
//      → どこが気持ち悪いか切り分けるため、聞きくらべでパート（太鼓・ベース・和音・節）を消せるようにした。
//        音がぶつからない版（d）も足した：♭9 や半音の揺れをやめ、和音は Bmaj7 → A♯m7 → D♯m7 → F7 の素直な形、節も和音の音だけ
//    2026/12/23 nitoka「メロディラインが違いすぎて気持ち悪い」
//      → 節は Sky Lady の節を写すわけにいかない（曲の節は、その曲そのもの）。なので a・b は節をなくし、和音とビートだけにした。
//        自分の節を乗せた版は d（ぶつからない版）だけ残す
//    2026/12/23 nitoka「おしゃれじゃない！あのビートを聞いた感動がない！」「俺、stdio one 5買ってるけど、使ってみたい？笑」
//      → その場の合成では限界。本物の Rhodes を録った音（jRhodes3c）で鳴らした曲を、前もって書き出して流す版（r）を足した。
//        作り方は tools/beat/skylady_flow.py（同じ MIDI を 素材/曲/skylady-flow/ に書き出す。nitoka の Studio One で鳴らし直せる）
//        file の曲は、mp3 をそのまま輪にして鳴らす
//    聞きくらべは docs/bgm-test.html（選んだ曲は trial-test.html でも鳴る）
//  使い方：const p = BGM.create(AudioContext, 出口のノード, 曲の名前); p.duck(ms, 量); p.stop();
// =========================================================
var BGM = (() => {
  const BASE = (typeof document !== "undefined" && document.currentScript?.src || "").replace(/js\/bgm\.js.*$/, "");
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // 曲。chords：bass（ベースの根音）・keys（ローズの和音）。2小節ずつ同じ和音のループ
  //   pat：16分の何番目で何を鳴らすか
  //     kick・snare・clap・ghost：[何番目, 強さ]
  //     bass：[何番目, 音, 長さ（16分いくつ）, 強さ]。音は r 根音・5 五度・8 一つ上・7 七度・a 次の和音へ半音でつなぐ
  //     keys：[何番目, 長さ, 強さ]（和音をつまむ。ネタを切り貼りしたような刻み）
  //     lead：小節ごとの [何番目, 音, 長さ]（ローズの単音。ループの歌）
  // 2026/12/24 仕上げ版（Studio One のステム → tools/beat/finish.mjs）。節 A2 の音色ちがい
  //   nitoka「もっと音きれいになったりするんかな？」「音声の入れ替えとかやってみて」
  //   「わーんとかのゆがみも入ってるんだよね。最初の部分が明けたらクリアになるとか？」
  const SONGS = {
    // 2026/12/24 崩すたびに豪華になる版（完成版を4つの層に分けた。tools/beat/finish.mjs --layers）
    //   nitoka「これさ、一つずつ、Breakしていくごとに、音楽が豪華になっていく仕様にしない？正直、この音楽、勝ってるときな感じなんだよね。」
    //   一話ぜんぶの BREAK で積み上がる（証言が変わっても戻らない）。最後の BREAK で、完成版がそろって鳴る（勝ってるとき）
    layers: {
      name: "崩すたびに豪華になる版（完成版を層に分けた）",
      desc: "一話を通して、崩すたびに積み上がる。はじめはローズ・ベースと、かんかんかんだけ → 太鼓 → ビブラフォンとローズの合いの手 → トランペットのキラーフレーズ。どれも、うっすら → しっかりの2回に分けて入り、最後の BREAK で完成版がそろう。層は次の小節の頭から、ふわっと入る",
      bpm: 99,
      level: 0.62,
      layers: ["bgm/skylady-long-base.mp3?v=5", "bgm/skylady-long-drums.mp3?v=5", "bgm/skylady-long-color.mp3?v=5", "bgm/skylady-long-lead.mp3?v=5"],
      // いつも同じ大きさで鳴る層（かん）
      always: ["bgm/skylady-long-kan.mp3?v=5"],
      // 段ごとの、いちばん下の層（ローズ・ベース）の大きさ。段が低いうちは大きめに（全部そろうと完成版と同じ）
      //   2026/12/24 nitoka「なんか、小さいんじゃないかな。ベース。」「大きくしてほしいな」
      baseGain: [1.25, 1.15, 1.05, 1],
      // 聞きくらべ用：試作の一話（BREAK 6回）での増え方
      stageNames: ["ローズ・ベース", "＋太鼓（うっすら）", "太鼓（しっかり）", "＋ビブラフォン・合いの手（うっすら）", "ビブラフォン・合いの手（しっかり）", "＋トランペット（うっすら）", "トランペット（しっかり。完成版がそろう）"],
      introSec: 9.69696,
      loopSec: 159.99986,
      leadSec: 0.01812,
    },
    // 2026/12/27 安藤 樹里の曲（tools/beat/ando.py。オリジナル）。Sky Lady の曲は、チュートリアルの人の話で使う
    //   nitoka「ピンクの裏に力強さ、出世欲と、お母さんみたいな愛がある感じかな？」「このきゃらを君がどう思うのか、それに合うように作って」
    //   言い分が消えるたびに、甘くて余裕 → 強がって進む太鼓 → 駆け上がるピアノ → サックス。最後は bare（ピアノ一本の子守唄）だけになる
    ando: {
      name: "安藤 樹里の曲",
      desc: "甘くて余裕のあるローズとビブラフォン → 強がるビート → 駆け上がるピアノ → テナーサックス。全部同じ節からできていて、最後は飾りが取れて、ピアノ一本の子守唄になる",
      bpm: 92,
      level: 0.62,
      layers: ["bgm/ando-base.mp3?v=1", "bgm/ando-drums.mp3?v=1", "bgm/ando-climb.mp3?v=1", "bgm/ando-lead.mp3?v=1"],
      baseGain: [1.2, 1.12, 1.05, 1],
      stageNames: ["甘くて余裕", "＋太鼓（うっすら）", "太鼓（しっかり）", "＋駆け上がるピアノ（うっすら）", "駆け上がるピアノ（しっかり）", "＋サックス（うっすら）", "サックス（しっかり。全部そろう）"],
      introSec: 13.04348,
      loopSec: 146.08696,
      leadSec: 0.00048,
      credit: "ローズの音：jRhodes3c（Jeffrey Learman）",
    },
    // 2026/12/28 ほかの人の曲（tools/beat/hito.py。オリジナル。中身は Claude の叩き台）
    //   山口：8分の6の、遅い仕事歌（ギターのように弾いたハープ → 木の太鼓 → ローズと木琴 → 古いピアノ）
    yama: {
      name: "山口 史郎の曲",
      desc: "遅い仕事歌。ギターのように短く弾いたハープ → 木をたたく音とこする音 → ローズと木琴 → 古いピアノが歌う。最後は、ギターだけになる",
      bpm: 57,
      level: 0.62,
      layers: ["bgm/yama-base.mp3?v=1", "bgm/yama-drums.mp3?v=1", "bgm/yama-climb.mp3?v=1", "bgm/yama-lead.mp3?v=1"],
      baseGain: [1.2, 1.12, 1.05, 1],
      introSec: 12.63158,
      loopSec: 134.73684,
      leadSec: 0.00188,
      credit: "ローズの音：jRhodes3c（Jeffrey Learman）",
    },
    //   四人目：同じ節が、少し遅れて、もう一度鳴る（時刻がずれている、の形）
    shiori: {
      name: "しおりの曲",
      desc: "指ピアノとローズ → 心臓の音 → 時計の音と、三こま遅れてついてくる同じ節 → ピアノ。時刻がずれている、という話の形をそのまま曲にした",
      bpm: 84,
      level: 0.62,
      layers: ["bgm/shiori-base.mp3?v=1", "bgm/shiori-drums.mp3?v=1", "bgm/shiori-climb.mp3?v=1", "bgm/shiori-lead.mp3?v=1"],
      baseGain: [1.2, 1.12, 1.05, 1],
      introSec: 14.28571,
      loopSec: 114.28571,
      leadSec: 0.00166,
      credit: "ローズの音：jRhodes3c（Jeffrey Learman）",
    },
    //   最後：32こまで一回りするはずの拍子から、1こまだけ抜けている（31）
    saigo: {
      name: "最後の曲（31）",
      desc: "一回りが、32こまではなく31こま。いつも1こまぶん早く、次が来る（あの夜、31分が抜けていたように）。冷たいエレピと低音 → 太鼓 → 木琴とピアノ → 鉄琴・サックス・鐘",
      bpm: 99,
      level: 0.62,
      layers: ["bgm/saigo-base.mp3?v=1", "bgm/saigo-drums.mp3?v=1", "bgm/saigo-climb.mp3?v=1", "bgm/saigo-lead.mp3?v=1"],
      baseGain: [1.2, 1.12, 1.05, 1],
      introSec: 14.09091,
      loopSec: 150.30303,
      leadSec: 0.0005,
    },
    // 二部の試作（docs/part2-test.html）で鳴る曲
    shinobi: {
      name: "二部の試作：しのび足",
      desc: "低い弦が、ずっと小さく歩いている。進むほど、太鼓 → ローズ → 鉄琴が増える",
      bpm: 104,
      level: 0.62,
      layers: ["bgm/shinobi-base.mp3?v=1", "bgm/shinobi-drums.mp3?v=1", "bgm/shinobi-climb.mp3?v=1", "bgm/shinobi-lead.mp3?v=1"],
      baseGain: [1.15, 1.1, 1.05, 1],
      introSec: 11.53846,
      loopSec: 92.30769,
      leadSec: 0.0005,
      credit: "ローズの音：jRhodes3c（Jeffrey Learman）",
    },
    // 2026/12/24 完成版（長い版。tools/beat/skylady_long.py → Studio One → tools/beat/finish.mjs --loop 66 --straight）
    //   nitoka「いいね！！！！！完成！！！めちゃいい！！ありがとう。」
    // 2026/12/25 nitoka の歌から読んだ節を入れた（かんの後＝ローズ、キラーフレーズの終わり＝ド・ド♯・ド。tools/beat/hum_after_kan.py）
    // 2026/12/26 終わり方：キラーフレーズの独唱で終わる（tools/beat/long_ending.py）。ベースを 3dB 下げた
    long: {
      name: "完成版：Sky Lady の流れ（長い版）",
      desc: "約2分55秒。入りの8小節は、遠くのローズ → ベース → 太鼓と増えていって、最後の1拍だけ空けて、ラッパが入る。キラーフレーズ → こたえ → 問いと答え → 「かん、かん、かん」→ nitoka が歌った節をローズで（和音の変わる B） … と進む64小節を回す。最後の1小節はトランペットの独唱で、そのまま頭へ戻る。ローズ・ベース・ジャズの太鼓・ミュートトランペット・ビブラフォン、ブレイクの Steel Pans",
      bpm: 99,
      level: 0.62,
      file: "bgm/skylady-long.mp3?v=6",
      // ラッパを抜いた伴奏（2026/12/30 nitoka「ここ、悲しい感じだから、ラッパ（リード）の音消せる？」。作り方は tools/beat/long_ending.py --bed）
      bed: "bgm/skylady-long-bed.mp3?v=2",
      introSec: 19.39392, // 入り8小節（tools/beat/long_intro.py。2026/12/31 nitoka「BGMの入りの部分を作った方がいいかな。最初の8小説リードなしだったり？だんだん大きくしたり？」）
      loopSec: 155.15138,
      leadSec: 0.00027,
    },
    t_mute: {
      name: "仕上げ版：ミュートトランペット",
      desc: "節 A2（「てっ、てれって…」）をミュートトランペットで。前奏はこもった音から晴れていき、本編はテープの揺れ（わーん）・部屋の響き・やわらかい頭で仕上げた。nitoka が「いいじゃん」と言った音。息の混じった細い金管",
      bpm: 99,
      level: 0.62,
      file: "bgm/skylady-mute.mp3",
      introSec: 9.69696,
      loopSec: 38.78785,
      leadSec: 0.008,
    },
    t_vib: {
      name: "仕上げ版：ビブラフォン",
      desc: "節 A2（「てっ、てれって…」）をビブラフォンで。前奏はこもった音から晴れていき、本編はテープの揺れ（わーん）・部屋の響き・やわらかい頭で仕上げた。やわらかい鉄琴。ころんと丸い",
      bpm: 99,
      level: 0.62,
      file: "bgm/skylady-vib.mp3",
      introSec: 9.69696,
      loopSec: 38.78785,
      leadSec: 0.008,
    },
    t_gtr: {
      name: "仕上げ版：ジャズギター（1つ下）",
      desc: "節 A2（「てっ、てれって…」）をジャズギター（1つ下）で。前奏はこもった音から晴れていき、本編はテープの揺れ（わーん）・部屋の響き・やわらかい頭で仕上げた。太いギターで、1オクターブ下を弾く。低くてあたたかい",
      bpm: 99,
      level: 0.62,
      file: "bgm/skylady-gtr.mp3",
      introSec: 9.69696,
      loopSec: 38.78785,
      leadSec: 0.008,
    },
    t_sax: {
      name: "仕上げ版：テナーサックス（1つ下）",
      desc: "節 A2（「てっ、てれって…」）をテナーサックス（1つ下）で。前奏はこもった音から晴れていき、本編はテープの揺れ（わーん）・部屋の響き・やわらかい頭で仕上げた。低いサックス。夜っぽい",
      bpm: 99,
      level: 0.62,
      file: "bgm/skylady-sax.mp3",
      introSec: 9.69696,
      loopSec: 38.78785,
      leadSec: 0.008,
    },
    t_flute: {
      name: "仕上げ版：フルート",
      desc: "節 A2（「てっ、てれって…」）をフルートで。前奏はこもった音から晴れていき、本編はテープの揺れ（わーん）・部屋の響き・やわらかい頭で仕上げた。息の多い、ふわっとした笛",
      bpm: 99,
      level: 0.62,
      file: "bgm/skylady-flute.mp3",
      introSec: 9.69696,
      loopSec: 38.78785,
      leadSec: 0.008,
    },
    t_ep: {
      name: "仕上げ版：エレピ",
      desc: "節 A2（「てっ、てれって…」）をエレピで。前奏はこもった音から晴れていき、本編はテープの揺れ（わーん）・部屋の響き・やわらかい頭で仕上げた。ローズと同じ仲間の音で、節も弾く。いちばん溶けこむ",
      bpm: 99,
      level: 0.62,
      file: "bgm/skylady-ep.mp3",
      introSec: 9.69696,
      loopSec: 38.78785,
      leadSec: 0.008,
    },
    r: {
      name: "Sky Lady の流れ（本物のローズ）",
      desc: "「節なし・ビート」と同じ形を、1977年の本物の Rhodes の音で鳴らして書き出した版。ローズが左右にゆれて、上の音が少しずつ動く。太鼓とベースはまだ仮",
      bpm: 99,
      level: 0.55,
      file: "bgm/skylady-flow-preview.mp3",
    },
    // 2小節ループの曲（groove）：32こま（16分×2小節）で、和音・ベース・節を直接書く
    a: {
      name: "Sky Lady の流れ（節なし・バンド）",
      bright: true,
      desc: "波形から読んだ形：99BPM・2拍ずつ変わる和音（Bmaj9 → A♯m7/F → D♯m9 → F7sus♭9）。節はなし。ピアノが和音を刺し、ベースと太鼓が回る",
      bpm: 99,
      swing: 0.12,
      level: 0.44,
      room: 0.24,
      groove: {
        lead: "horn",
        comp: "piano",
        // 和音：[何こま目, 長さ, 音]
        chords: [
          [0, 3, [58, 61, 63, 66]], [3, 4, [58, 61, 63, 66]],   // Bmaj9（ベース B）
          [8, 3, [56, 58, 61, 65]], [11, 4, [56, 58, 61, 65]],  // A♯m7/F
          [16, 3, [54, 58, 61, 65]], [19, 4, [54, 58, 61, 65]], // D♯m9
          [24, 3, [58, 60, 63, 66]], [27, 4, [58, 60, 63, 66]], // F7sus(♭9)
        ],
        // ベース：[何こま目, 音, 長さ, 強さ]
        bass: [
          [0, 35, 3, 0.34], [6, 35, 1.5, 0.2], [8, 41, 3, 0.3], [12, 41, 1.5, 0.18], [14, 38, 2, 0.22],
          [16, 39, 3, 0.34], [20, 39, 1, 0.18], [22, 39, 1.5, 0.2], [24, 41, 1.5, 0.28], [26, 40, 1, 0.18], [28, 41, 1.5, 0.24], [30, 34, 2, 0.24],
        ],
        kick: [[0, 0.6], [3, 0.32], [9, 0.45], [16, 0.6], [19, 0.32], [23, 0.28], [25, 0.45], [26, 0.3]],
        snare: [[4, 0.13], [12, 0.13], [20, 0.13], [28, 0.13]],
        ghost: [[7, 0.022], [15, 0.026], [23, 0.022], [31, 0.03]],
        hat: [0.05, 0.024, 0.11],
        open: [14, 30],
        // 節：2小節ぶん。せまい中を16分で刻み、C・C♯・D と半音で揺れる
        mel: [
          [[0, 74, 2], [2, 74, 1], [3, 73, 2], [6, 74, 1], [7, 72, 2], [10, 73, 1], [11, 73, 1], [12, 73, 2], [14, 72, 2],
           [16, 73, 1], [17, 73, 1], [18, 75, 2], [20, 73, 1], [22, 70, 2], [24, 72, 1], [25, 72, 1], [26, 73, 2], [28, 72, 1], [29, 70, 3]],
          [[2, 70, 1], [3, 72, 1], [4, 73, 3], [8, 73, 1], [9, 74, 1], [10, 73, 2], [12, 72, 2],
           [16, 75, 3], [20, 74, 1], [21, 73, 1], [22, 72, 2], [26, 70, 2], [28, 68, 3]],
        ],
        // 8小節（2小節×4）のうち、どの節を吹くか（null は休み）。0 回目は前奏で吹かない
        order: [null, null, null, null],
      },
    },
    b: {
      name: "Sky Lady の流れ（節なし・ビート）",
      bright: true,
      desc: "同じ形を、Sweet William の版のように打ちこみのビートで。和音はローズ。節はなし",
      bpm: 99,
      swing: 0.14,
      level: 0.48,
      groove: {
        lead: "rhodes",
        comp: "rhodes",
        chords: [
          [0, 3, [58, 61, 63, 66]], [3, 4, [58, 61, 63, 66]],
          [8, 3, [56, 58, 61, 65]], [11, 4, [56, 58, 61, 65]],
          [16, 3, [54, 58, 61, 65]], [19, 4, [54, 58, 61, 65]],
          [24, 3, [58, 60, 63, 66]], [27, 4, [58, 60, 63, 66]],
        ],
        bass: [
          [0, 35, 3, 0.34], [6, 35, 1.5, 0.2], [8, 41, 3, 0.3], [12, 41, 1.5, 0.18], [14, 38, 2, 0.22],
          [16, 39, 3, 0.34], [20, 39, 1, 0.18], [22, 39, 1.5, 0.2], [24, 41, 1.5, 0.28], [26, 40, 1, 0.18], [28, 41, 1.5, 0.24], [30, 34, 2, 0.24],
        ],
        kick: [[0, 0.62], [3, 0.34], [9, 0.48], [16, 0.62], [19, 0.34], [25, 0.48], [26, 0.32]],
        snare: [[4, 0.15], [12, 0.15], [20, 0.15], [28, 0.15]],
        clap: [[4, 0.05], [12, 0.05], [20, 0.05], [28, 0.05]],
        ghost: [[15, 0.03], [31, 0.03]],
        hat: [0.05, 0.024, 0.1],
        open: [],
        mel: [
          [[0, 74, 2], [2, 74, 1], [3, 73, 2], [6, 74, 1], [7, 72, 2], [10, 73, 1], [11, 73, 1], [12, 73, 2], [14, 72, 2],
           [16, 73, 1], [17, 73, 1], [18, 75, 2], [20, 73, 1], [22, 70, 2], [24, 72, 1], [25, 72, 1], [26, 73, 2], [28, 72, 1], [29, 70, 3]],
          [[2, 70, 1], [3, 72, 1], [4, 73, 3], [8, 73, 1], [9, 74, 1], [10, 73, 2], [12, 72, 2],
           [16, 75, 3], [20, 74, 1], [21, 73, 1], [22, 72, 2], [26, 70, 2], [28, 68, 3]],
        ],
        order: [null, null, null, null],
      },
    },
    d: {
      name: "Sky Lady の流れ（ぶつからない版）",
      desc: "a と同じ速さ・同じ2小節のループで、音がぶつかるところをなくした版。和音は Bmaj7 → A♯m7 → D♯m7 → F7、節は和音の音だけ",
      bright: true,
      bpm: 99,
      swing: 0.12,
      level: 0.44,
      room: 0.24,
      groove: {
        lead: "horn",
        comp: "piano",
        chords: [
          [0, 3, [59, 63, 66, 70]], [3, 4, [59, 63, 66, 70]],   // Bmaj7
          [8, 3, [56, 61, 65, 70]], [11, 4, [56, 61, 65, 70]],  // A♯m7
          [16, 3, [54, 58, 61, 63]], [19, 4, [54, 58, 61, 63]], // D♯m7
          [24, 3, [57, 60, 63, 65]], [27, 4, [57, 60, 63, 65]], // F7
        ],
        bass: [
          [0, 35, 3, 0.34], [6, 35, 1.5, 0.2], [8, 41, 3, 0.3], [12, 41, 1.5, 0.18], [14, 38, 2, 0.22],
          [16, 39, 3, 0.34], [20, 39, 1, 0.18], [22, 39, 1.5, 0.2], [24, 41, 3, 0.28], [28, 41, 1.5, 0.24], [30, 34, 2, 0.24],
        ],
        kick: [[0, 0.6], [3, 0.32], [9, 0.45], [16, 0.6], [19, 0.32], [23, 0.28], [25, 0.45], [26, 0.3]],
        snare: [[4, 0.13], [12, 0.13], [20, 0.13], [28, 0.13]],
        ghost: [[7, 0.022], [15, 0.026], [23, 0.022], [31, 0.03]],
        hat: [0.05, 0.024, 0.11],
        open: [14, 30],
        mel: [
          [[0, 73, 2], [2, 70, 1], [3, 73, 2], [6, 75, 2], [8, 73, 2], [10, 72, 1], [11, 70, 2], [14, 68, 2],
           [16, 70, 2], [18, 73, 1], [19, 72, 2], [22, 70, 2], [24, 72, 2], [26, 69, 2], [28, 72, 3]],
          [[2, 66, 1], [3, 68, 1], [4, 70, 3], [8, 73, 2], [10, 72, 2], [12, 70, 3],
           [16, 73, 3], [20, 72, 1], [21, 70, 1], [22, 68, 2], [24, 69, 3], [28, 65, 3]],
        ],
        order: [0, 1, 0, null],
      },
    },
    c: {
      name: "前の版（Magic Lady のコード・1小節ずつ）",
      desc: "ひとつ前の版。くらべる用",
      bpm: 96,
      per: 1,
      swing: 0.22,
      level: 0.5,
      room: 0.26,
      chords: [
        { bass: 39, keys: [54, 58, 61, 65], pn: [54, 58, 61, 65] }, // E♭m9（iv）
        { bass: 41, keys: [57, 62, 63, 67], pn: [57, 62, 63, 67] }, // F13（V。短調の中で長調に上がる、目が覚めるところ）
        { bass: 46, keys: [53, 56, 60, 61], pn: [56, 60, 61, 65] }, // B♭m9（i）
        { bass: 42, keys: [58, 61, 65, 68], pn: [58, 61, 65, 68] }, // G♭maj9（VI）
      ],
      pat: {
        kick: [[0, 0.55], [7, 0.32], [10, 0.45]],
        snare: [[4, 0.13], [12, 0.13]],
        clap: [],
        ghost: [[3, 0.022], [9, 0.02], [15, 0.03]],
        hat: [0.014, 0.007],
        open: [14],
        live: true,
        gtr: [[4, 0.6, 0.012], [12, 0.6, 0.012]],
        bass: [[0, "r", 3.5, 0.3], [7, "r", 1, 0.17], [10, "5", 2, 0.2], [14, "a", 1.6, 0.17]],
        keys: [],
        lead: {},
        piano: [[[0, 3, 0.07], [6, 2, 0.05], [11, 1.5, 0.045]], [[2, 2, 0.05], [6, 3, 0.06], [14, 1.5, 0.04]]],
        pfill: {
          1: [[8, 69, 1], [9, 70, 1], [10, 72, 2], [12, 69, 3]],
          5: [[8, 72, 1], [9, 70, 1], [10, 69, 2], [12, 67, 3]],
          7: [[6, 65, 1], [7, 66, 1], [8, 68, 2], [10, 70, 2], [12, 72, 3]],
        },
        horn: {
          0: [[4, 65, 2], [6, 66, 2], [8, 68, 7]],
          1: [[2, 69, 2], [4, 72, 3], [8, 69, 3], [12, 67, 4]],
          2: [[0, 68, 3], [4, 65, 2], [6, 61, 8]],
          3: [[2, 70, 2], [4, 72, 2], [6, 70, 2], [8, 65, 7]],
          4: [[4, 70, 2], [6, 68, 2], [8, 66, 7]],
          5: [[0, 69, 2], [2, 72, 2], [4, 69, 2], [6, 67, 8]],
          6: [[2, 65, 2], [4, 68, 2], [6, 70, 8]],
          7: [[4, 73, 2], [6, 72, 2], [8, 70, 7]],
        },
        hornLoops: [1, 2],
      },
    },
  };

  // opts.mute：{ drums, bass, chords, mel } を true にすると、そのパートを鳴らさない（2小節ループの曲だけ）
  function create(ac, out, name, opts = {}) {
    const mute = Object.assign({}, opts.mute);
    const S = SONGS[name] || SONGS.a;
    if (S.layers) return createLayers(ac, out, S, opts.stage || 0, opts.at || 0);
    if (S.file) return createFile(ac, out, S, opts.at || 0, opts.lead !== false);
    const SPB = 60 / S.bpm / 4;
    const now = () => ac.currentTime;
    const lp = (freq, q = 0.7) => {
      const f = ac.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    };
    // 全体：こもらせて、出口へ
    const bus = ac.createGain();
    bus.gain.value = 0.0001;
    const warm = lp(5200, 0.5);
    bus.connect(warm);
    warm.connect(out);
    bus.gain.setTargetAtTime(S.level, now() + 0.3, 1.2);
    // ローズ（ネタ）の道：やわらかく歪ませ、帯を狭め、キックのたびに少し沈む（ビートらしい揺れ）
    const kbus = ac.createGain();
    const sat = ac.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 1.6) / Math.tanh(1.6); }
    sat.curve = curve;
    const khp = ac.createBiquadFilter();
    khp.type = "highpass";
    khp.frequency.value = 150;
    const klp = lp(S.bright ? 3800 : 2600, 0.6);
    kbus.connect(sat);
    sat.connect(khp);
    khp.connect(klp);
    klp.connect(bus);
    // テープのゆれ（ローズの高さが、ほんの少し波打つ）
    const wob = ac.createOscillator(), wobG = ac.createGain();
    wob.frequency.value = 0.45;
    wobG.gain.value = 5;
    wob.connect(wobG);
    wob.start();
    // 部屋の響き（ピアノとトランペットだけ。こもらせた短めの残響）
    const room = ac.createGain();
    room.gain.value = S.room || 0;
    if (S.room) {
      const len = Math.floor(ac.sampleRate * 2.0), ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        let lpv = 0;
        for (let i = 0; i < len; i++) {
          lpv += ((Math.random() * 2 - 1) - lpv) * 0.25; // 高いところを落とす
          d[i] = lpv * Math.pow(1 - i / len, 2.6);
        }
      }
      const cv = ac.createConvolver();
      cv.buffer = ir;
      room.connect(cv);
      cv.connect(warm);
    }

    function noise(sec) {
      const b = ac.createBuffer(1, Math.max(1, ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource();
      s.buffer = b;
      return s;
    }
    const V = (node, peak, a, d, t0, to = bus) => {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
      node.connect(g);
      g.connect(to);
      return g;
    };
    // キック：太く、低く（とがった頭は丸める）
    function kick(t, v) {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = lp(900);
      o.type = "sine";
      o.frequency.setValueAtTime(115, t);
      o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
      o2.type = "triangle";
      o2.frequency.setValueAtTime(70, t);
      o2.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      o.connect(f);
      const g2 = ac.createGain();
      g2.gain.value = 0.35;
      o2.connect(g2);
      g2.connect(f);
      V(f, v, 0.005, 0.42, t);
      o.start(t);
      o2.start(t);
      o.stop(t + 0.5);
      o2.stop(t + 0.5);
      // ローズを少し沈める
      kbus.gain.cancelScheduledValues(t);
      kbus.gain.setValueAtTime(1, t);
      kbus.gain.linearRampToValueAtTime(0.62, t + 0.02);
      kbus.gain.setTargetAtTime(1, t + 0.04, 0.09);
    }
    // スネア：乾いた胴鳴り＋ざっくりした響き（高いところは落とす）
    function snare(t, v) {
      const n = noise(0.3), f = ac.createBiquadFilter(), f2 = lp(4200);
      f.type = "bandpass";
      f.frequency.value = 1800;
      f.Q.value = 0.7;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.004, 0.16, t);
      n.start(t);
      const o = ac.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(210, t);
      o.frequency.exponentialRampToValueAtTime(160, t + 0.06);
      V(o, v * 0.8, 0.003, 0.1, t);
      o.start(t);
      o.stop(t + 0.16);
    }
    // クラップ（スネアに重ねる。3回ばらけて鳴る）
    function clap(t, v) {
      for (const [d, k] of [[0, 1], [0.011, 0.8], [0.024, 1]]) {
        const n = noise(0.12), f = ac.createBiquadFilter(), f2 = lp(3800);
        f.type = "bandpass";
        f.frequency.value = 1300;
        f.Q.value = 1.4;
        n.connect(f);
        f.connect(f2);
        V(f2, v * k, 0.002, d === 0.024 ? 0.12 : 0.02, t + d);
        n.start(t + d);
      }
    }
    // スネアの皮の明るい鳴り（波形の中音〜中高の量を原曲に寄せる）
    function snareTop(t, v) {
      const n = noise(0.2), f = ac.createBiquadFilter(), f2 = lp(5500);
      f.type = "bandpass";
      f.frequency.value = 2600;
      f.Q.value = 0.8;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.003, 0.12, t);
      n.start(t);
    }
    function hat(t, v) {
      if (v <= 0) return;
      const n = noise(0.05), f = ac.createBiquadFilter(), f2 = lp(7000);
      f.type = "highpass";
      f.frequency.value = 5200;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.002, 0.028, t);
      n.start(t);
    }
    // ベース：サイン＋三角。指で弾いたように、頭だけ少し明るい
    function bass(m, t, dur, v) {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = lp(520, 1.0), g2 = ac.createGain();
      o.type = "sine";
      o2.type = "triangle";
      o.frequency.value = o2.frequency.value = hz(m);
      o2.detune.value = 3;
      g2.gain.value = 0.4;
      f.frequency.setValueAtTime(900, t);
      f.frequency.exponentialRampToValueAtTime(380, t + 0.12);
      o.connect(f);
      o2.connect(g2);
      g2.connect(f);
      V(f, v, 0.012, dur, t);
      o.start(t);
      o2.start(t);
      o.stop(t + dur + 0.1);
      o2.stop(t + dur + 0.1);
    }
    // ローズ：基音＋すぐ消える明るい倍音（つめで弾いた音）＋ゆれ
    function rhodes(m, t, dur, v, i = 0) {
      const t0 = t + i * 0.008;
      const o = ac.createOscillator(), h = ac.createOscillator(), hg = ac.createGain(), g = ac.createGain();
      o.type = "sine";
      o.frequency.value = hz(m);
      wobG.connect(o.detune);
      h.type = "sine";
      h.frequency.value = hz(m) * 3;
      hg.gain.setValueAtTime(0.22, t0);
      hg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      h.connect(hg);
      hg.connect(g);
      o.connect(g);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + 0.006);
      g.gain.setTargetAtTime(v * 0.55, t0 + 0.05, 0.25);
      g.gain.setTargetAtTime(0.0001, t0 + dur, 0.08);
      g.connect(kbus);
      o.start(t0);
      h.start(t0);
      o.stop(t0 + dur + 0.5);
      h.stop(t0 + 0.22);
    }
    // 開いたハイハット（こもらせて、短めに）
    function openHat(t, v) {
      const n = noise(0.3), f = ac.createBiquadFilter(), f2 = lp(6500);
      f.type = "highpass";
      f.frequency.value = 4200;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.004, 0.2, t);
      n.start(t);
    }
    // ギターの短いカッティング（ミュートぎみ。高いところは落とす）
    function guitar(notes, t, dur, v) {
      const f = ac.createBiquadFilter(), f2 = lp(2200, 0.8);
      f.type = "bandpass";
      f.frequency.value = 900;
      f.Q.value = 0.9;
      f.connect(f2);
      V(f2, v, 0.003, dur, t, kbus);
      notes.forEach((m, i) => {
        const o = ac.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz(m + 12);
        o.detune.value = (i - 1.5) * 4;
        o.connect(f);
        o.start(t + i * 0.006);
        o.stop(t + dur + 0.1);
      });
    }
    // 生ピアノ：倍音を重ねて、上の倍音ほど早く消える。ハンマーは丸く。離すとダンパーで止まる
    function piano(m, t, dur, v, i = 0) {
      const t0 = t + i * 0.011, f0 = hz(m);
      const g = ac.createGain(), f = lp(Math.min(S.bright ? 4600 : 3000, (S.bright ? 1800 : 1200) + v * (S.bright ? 42000 : 22000)), 0.5);
      g.gain.value = 1;
      g.connect(f);
      f.connect(bus);
      const send = ac.createGain();
      send.gain.value = 1;
      f.connect(send);
      send.connect(room);
      [[1, 1], [2, 0.42], [3, 0.2], [4, 0.1], [5, 0.05]].forEach(([n, a]) => {
        const o = ac.createOscillator(), e = ac.createGain();
        o.type = "sine";
        o.frequency.value = f0 * n * Math.sqrt(1 + 0.0004 * n * n);
        o.detune.value = (Math.random() - 0.5) * 3;
        e.gain.setValueAtTime(0.0001, t0);
        e.gain.exponentialRampToValueAtTime(v * a, t0 + 0.005);
        e.gain.setTargetAtTime(v * a * 0.0001, t0 + 0.01, 1.4 / n);
        e.gain.setTargetAtTime(0.0001, t0 + dur, 0.07);
        o.connect(e);
        e.connect(g);
        o.start(t0);
        o.stop(t0 + dur + 0.5);
      });
    }
    // トランペット：フリューゲルホルンのように丸く。ふわっと入り、少ししゃくり上げ、のばすと揺れる
    function horn(m, t, dur, v) {
      const f0 = hz(m), end = t + dur;
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = lp(400, 1.1), hp = ac.createBiquadFilter(), g = ac.createGain();
      o.type = o2.type = "sawtooth";
      o.frequency.value = o2.frequency.value = f0;
      o2.detune.value = 7;
      for (const x of [o, o2]) {
        if (dur < 0.3) break; // 短い音はしゃくらない
        x.detune.setValueAtTime(x === o2 ? -28 : -35, t);
        x.detune.linearRampToValueAtTime(x === o2 ? 7 : 0, t + 0.07);
      }
      // のばした音にだけ、遅れてビブラート
      if (dur > 0.45) {
        const lfo = ac.createOscillator(), lg = ac.createGain();
        lfo.frequency.value = 5.2;
        lg.gain.setValueAtTime(0, t);
        lg.gain.linearRampToValueAtTime(0, t + 0.3);
        lg.gain.linearRampToValueAtTime(9, t + 0.6);
        lfo.connect(lg);
        lg.connect(o.detune);
        lg.connect(o2.detune);
        lfo.start(t);
        lfo.stop(end + 0.3);
      }
      hp.type = "highpass";
      hp.frequency.value = 180;
      // 息の強さで明るさが変わる（いちばん明るくても 1,700Hz まで）
      f.frequency.setValueAtTime(380, t);
      f.frequency.linearRampToValueAtTime(S.bright ? 2800 : 1700, t + Math.min(0.09, dur * 0.4));
      f.frequency.setTargetAtTime(S.bright ? 1900 : 1150, t + 0.12, 0.2);
      f.frequency.setTargetAtTime(500, end, 0.06);
      const atk = Math.min(0.06, dur * 0.3);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + atk);
      g.gain.setTargetAtTime(v * 0.82, t + 0.08, 0.15);
      g.gain.setTargetAtTime(0.0001, end, 0.07);
      const og = ac.createGain();
      og.gain.value = 0.5;
      o.connect(f);
      o2.connect(og);
      og.connect(f);
      f.connect(hp);
      hp.connect(g);
      g.connect(bus);
      const send = ac.createGain();
      send.gain.value = 1.4;
      g.connect(send);
      send.connect(room);
      // 息の音（ごく小さく）
      const n = noise(0.15), nb = ac.createBiquadFilter();
      nb.type = "bandpass";
      nb.frequency.value = 1100;
      nb.Q.value = 1.5;
      n.connect(nb);
      V(nb, v * 0.08, 0.02, 0.1, t);
      n.start(t);
      o.start(t);
      o2.start(t);
      o.stop(end + 0.5);
      o2.stop(end + 0.5);
    }
    const noteOf = (spec, C, next) =>
      ({ r: C.bass, 5: C.bass + 7, 8: C.bass + 12, 7: C.bass + 10, a: next.bass + (next.bass > C.bass ? -1 : 1) })[spec] ?? C.bass;

    // 生演奏らしい揺れ：時間（秒）と強さ
    const hum = (t, ms) => t + (Math.random() * 2 - 1) * (ms / 1000);
    const vel = v => v * (0.88 + Math.random() * 0.22);
    function grooveStep(s, bar, t, loop) {
      const G = S.groove, k = (bar % 2) * 16 + s, pair = Math.floor(bar / 2) % 4;
      const H = ms => hum(t, ms), Vv = vel;
      if (!mute.drums) {
      for (const [x, v] of G.kick) if (x === k) kick(H(4), Vv(v));
      for (const [x, v] of G.snare) if (x === k) snare(H(4) + 0.01, Vv(v));
      for (const [x, v] of G.clap || []) if (x === k) clap(t + 0.01, Vv(v));
      for (const [x, v] of G.ghost) if (x === k) snare(H(6), Vv(v));
      hat(H(5), Vv(s % 2 ? G.hat[1] : s % 4 === 0 ? G.hat[0] * 0.7 : G.hat[0]));
      if (G.hat[2]) for (const x of [4, 12, 20, 28]) if (x === k) snareTop(H(4) + 0.01, G.hat[2]);
      for (const x of G.open) if (x === k) openHat(H(4), 0.012);
      }
      if (!mute.bass) for (const [x, m, len, v] of G.bass) if (x === k) bass(m, H(3), SPB * len, Vv(v));
      for (const [x, len, notes] of G.chords) {
        if (x !== k || mute.chords) continue;
        if (G.comp === "piano") notes.forEach((m, i) => piano(m + (i >= 2 ? 12 : 0), H(5), SPB * len, Vv(x % 8 === 0 ? 0.055 : 0.044), i));
        else notes.forEach((m, i) => rhodes(m, t, SPB * len, x % 8 === 0 ? 0.05 : 0.038, i));
      }
      // はじめの2小節だけは前奏で、節なし
      const which = loop === 0 && pair === 0 ? null : G.order[pair];
      if (which != null && !mute.mel) for (const [x, m, len] of G.mel[which]) {
        if (x !== k) continue;
        if (G.lead === "horn") horn(m, H(6) + 0.008, SPB * len * 0.92, 0.055);
        else rhodes(m, t, SPB * len, 0.055);
      }
    }
    function step(s, bar, t0, loop = 0) {
      if (S.groove) return grooveStep(s, bar, t0, loop);
      const t = t0;
      const per = S.per || 2; // 1つの和音が何小節か
      const P = S.pat, ci = Math.floor(bar / per) % S.chords.length, C = S.chords[ci], next = S.chords[(ci + 1) % S.chords.length];
      const half = bar % 2; // 奇数小節は、つなぎを入れる
      const chordStart = bar % per === 0, chordEnd = bar % per === per - 1;
      const live = !!P.live;
      const H = ms => (live ? hum(t, ms) : t), Vv = v => (live ? vel(v) : v);
      for (const [k, v] of P.kick) if (k === s) kick(H(4), Vv(v));
      if (half && s === 13) kick(H(4), Vv(0.32));
      // スネアは少しだけ後ろ（生のドラムのもたれ）
      for (const [k, v] of P.snare) if (k === s) snare(H(4) + (live ? 0.012 : 0), Vv(v));
      for (const [k, v] of P.clap) if (k === s) clap(t + (live ? 0.012 : 0), Vv(v));
      for (const [k, v] of P.ghost) if (k === s) snare(H(6), Vv(v));
      if (s % 2 === 0) hat(H(5), Vv(s % 4 === 0 ? P.hat[0] * 0.7 : P.hat[0]));
      else hat(H(5), Vv(P.hat[1]));
      for (const k of P.open || []) if (k === s) openHat(H(4), 0.012);
      for (const [k, len, v] of P.gtr || []) if (k === s) guitar(C.keys, H(5), SPB * len, Vv(v));
      for (const [k, spec, len, v] of P.bass) {
        if (k !== s) continue;
        const sp = !chordEnd && spec === "a" ? "8" : spec; // つなぎは、和音が変わる直前だけ
        bass(noteOf(sp, C, next), t, SPB * len, v);
      }
      for (const [k, len, v] of P.keys) if (k === s) C.keys.forEach((m, i) => rhodes(m, t, SPB * len, v, i));
      if (half) for (const [k, m, len] of P.lead[ci] || []) if (k === s) rhodes(m, t, SPB * len, 0.06);
      // バンドの版：ピアノの刻み・トランペット・ピアノの合いの手
      if (P.piano) {
        for (const [k, len, v] of P.piano[half]) if (k === s) (C.pn || C.keys).forEach((m, i) => piano(m, H(6), SPB * len, Vv(v), i));
        const blow = P.hornLoops.includes(loop % 4);
        if (blow) for (const [k, m, len] of P.horn[bar] || []) { if (k === s) horn(m, H(8) + 0.01, SPB * len, 0.05); }
        else if (loop % 4 !== 0) for (const [k, m, len] of P.pfill[bar] || []) { if (k === s) piano(m, H(6), SPB * len, 0.06); }
        // 前奏（0 回目）以外は、ピアノの低い左手も
        if (loop % 4 !== 0 && chordStart && s === 0) piano((C.pn || C.keys)[0] - 12, H(4), SPB * 6, 0.05);
      }
    }

    let n = 0, t = now() + 0.15;
    const timer = setInterval(() => {
      while (t < now() + 0.12) {
        const s = n % 16, bar = Math.floor(n / 16) % 8, loop = Math.floor(n / 16 / 8); // 8小節でひと回り
        step(s, bar, t + (s % 2 === 1 ? SPB * S.swing : 0), loop);
        n++;
        t += SPB;
      }
    }, 25);

    return {
      name: S.name,
      groove: !!S.groove,
      setMute(part, on) { mute[part] = !!on; },
      duck(ms, to = 0.03) {
        const t0 = now();
        bus.gain.cancelScheduledValues(t0);
        bus.gain.setTargetAtTime(to, t0, 0.04);
        bus.gain.setTargetAtTime(S.level, t0 + ms / 1000, 0.6);
      },
      stop() {
        clearInterval(timer);
        const t0 = now();
        bus.gain.cancelScheduledValues(t0);
        bus.gain.setTargetAtTime(0.0001, t0, 0.15);
        setTimeout(() => { try { wob.stop(); } catch {} bus.disconnect(); }, 900);
      },
    };
  }

  // 書き出した曲を輪にして鳴らす
  const bufCache = {};
  //   lead：節（ラッパ）を鳴らすか。S.bed（節を抜いた伴奏）のある曲だけ、同じ位置のまま入れかえられる
  function createFile(ac, out, S, at = 0, lead = true) {
    const bus = ac.createGain();
    bus.gain.value = 0.0001;
    bus.connect(out);
    const top = ac.createGain(), low = ac.createGain(); // 節あり・節なし
    top.connect(bus);
    low.connect(bus);
    low.gain.value = 0;
    let src = null, bed = null, stopped = false, t0 = 0;
    const pos = () => { const p = ac.currentTime - t0, len = src.loopEnd - src.loopStart; return p < src.loopEnd ? p : src.loopStart + ((p - src.loopStart) % len); };
    // 消すときは、すぐ、なめらかに。戻すときは、節の途中から入らないよう、次の小節の頭から
    const swap = sec => {
      if (!bed) return;
      const bar = 240 / S.bpm, p = pos() - (src.loopStart - S.introSec), t = ac.currentTime + (lead && sec ? Math.ceil(p / bar) * bar - p : 0);
      for (const [g, v] of [[top.gain, lead ? 1 : 0], [low.gain, lead ? 0 : 1]]) {
        const now = g.value;
        g.cancelScheduledValues(ac.currentTime);
        g.setValueAtTime(now, ac.currentTime);
        g.setValueAtTime(now, t);
        g.linearRampToValueAtTime(v, t + sec);
      }
    };
    const url = new URL(S.file, BASE || location.href).href;
    (bufCache[url + "@" + ac.sampleRate] ||= fetch(url).then(r => r.arrayBuffer()).then(b => new Promise((ok, ng) => ac.decodeAudioData(b, ok, ng))))
      .then(buf => {
        if (stopped) return;
        src = ac.createBufferSource();
        src.loop = true;
        // 前奏つきの曲：前奏は1回だけ、そのあと本編だけを回す。
        //   mp3 は頭に数十ミリ秒の無音が入る（ブラウザで長さがちがう）ので、最初に音が出たところを手がかりにする。
        //   前奏がこもった小さい音で始まるので、最初に音が出たところは曲の頭より少しあと（leadSec。仕上げのときに測った）
        if (S.loopSec) {
          const d = buf.getChannelData(0), lim = Math.min(d.length, Math.round(buf.sampleRate * 0.12));
          let off = 0;
          while (off < lim && Math.abs(d[off]) < 0.002) off++;
          if (off >= lim) off = 0;
          src.loopStart = Math.max(0, off / buf.sampleRate - (S.leadSec || 0)) + (S.introSec || 0);
          src.loopEnd = src.loopStart + S.loopSec;
          seam(buf, src.loopStart, src.loopEnd);
        }
        src.buffer = buf; // 中身を直し終えてから渡す
        src.connect(top);
        const end = src.loopEnd || buf.duration, len = S.loopSec || buf.duration;
        t0 = ac.currentTime - at;
        src.start(0, at < end ? at : end - len + ((at - end) % len));
        bus.gain.setTargetAtTime(S.level, ac.currentTime, 0.4);
        // 伴奏だけの版は、曲が鳴り始めてから読む（はじまりを待たせない）。同じ道具で書き出したので、位置はぴったり重なる
        if (S.bed) return load(ac, S.bed).then(b => {
          if (stopped) return;
          const s = ac.createBufferSource();
          seam(b, src.loopStart, src.loopEnd);
          s.buffer = b;
          s.loop = true;
          s.loopStart = src.loopStart;
          s.loopEnd = src.loopEnd;
          s.connect(low);
          s.start(0, pos());
          bed = s;
          if (!lead) swap(0.05);
        });
      })
      .catch(() => {});
    return {
      name: S.name,
      groove: false,
      setLead(v, sec = 1.2) { if (v !== lead) { lead = v; swap(sec); } },
      get lead() { return bed ? [+top.gain.value.toFixed(2), +low.gain.value.toFixed(2)] : null; }, // 確かめ用：節あり・節なしの今の大きさ
      get at() { return src ? Math.max(0, ac.currentTime - t0) : at; }, // 今、曲のどこ（秒）
      setMute() {},
      duck(ms, to = 0.03) {
        const t0 = ac.currentTime;
        bus.gain.cancelScheduledValues(t0);
        bus.gain.setTargetAtTime(to, t0, 0.04);
        bus.gain.setTargetAtTime(S.level, t0 + ms / 1000, 0.6);
      },
      stop() {
        stopped = true;
        const t0 = ac.currentTime;
        bus.gain.cancelScheduledValues(t0);
        bus.gain.setTargetAtTime(0.0001, t0, 0.15);
        setTimeout(() => { for (const s of [src, bed]) try { s?.stop(); } catch {} bus.disconnect(); }, 900);
      },
    };
  }

  // 層に分けた曲を、全部同時に鳴らす。setStage(n) で、0〜n 番目の層を鳴らす（次の小節の頭から、ふわっと上げ下げ）
  // ひと回りする所の「プチッ」をなくす：輪の終わりの 30 ミリ秒を、輪の頭のすぐ前の音へ、少しずつ入れかえておく（2027/1/1 tools/beat/hakaru.py で見つけた。山口としおりの曲）
  const seamed = new WeakSet();
  function seam(buf, from, to) {
    if (seamed.has(buf)) return;
    seamed.add(buf);
    const sr = buf.sampleRate, n = Math.round(sr * 0.03), a = Math.floor(from * sr), b = Math.floor(to * sr);
    if (a < n || b + 4 > buf.length || b - n < a) return;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < n; i++) { const w = ((i + 1) / n) * (Math.PI / 2); d[b - n + i] = d[b - n + i] * Math.cos(w) + d[a - n + i] * Math.sin(w); }
      for (let i = 0; i < 4; i++) d[b + i] = d[a + i]; // 輪の長さはコマの途中で終わるので、あと1コマ鳴る。そこも頭の音に
    }
  }
  const load = (ac, file) => {
    const url = new URL(file, BASE || location.href).href + "@" + ac.sampleRate; // iPhone は、戻ったときに細かさが変わることがある
    return (bufCache[url] ||= fetch(url.replace(/@\d+$/, "")).then(r => r.arrayBuffer()).then(b => new Promise((ok, ng) => ac.decodeAudioData(b, ok, ng))).catch(e => { delete bufCache[url]; throw e; }));
  };
  //   at：曲のどこ（秒）から始めるか。音の仕組みを作り直したとき、続きから鳴らす
  function createLayers(ac, out, S, stage0 = 0, at = 0) {
    const bus = ac.createGain();
    bus.gain.value = 0.0001;
    bus.connect(out);
    const BAR = (4 * 60) / S.bpm;
    // n は 0〜3 の段。0.5 のような途中の段もある（その層が、うっすら入る）
    //   一話を通して積み上げる（2026/12/26 nitoka「1話を通じて積み上がった方がいいね」）
    const HALF = 1.2; // 途中の段の聞こえ方（半分で約 -7dB）
    const want = (i, n) => {
      if (i > 0) return Math.pow(Math.max(0, Math.min(1, n - (i - 1))), HALF);
      const b = S.baseGain, lo = Math.floor(n), hi = Math.ceil(n);
      return b ? b[lo] + (b[hi] - b[lo]) * (n - lo) : 1;
    };
    const files = [...S.layers, ...(S.always || [])];
    const gains = files.map((_, i) => {
      const g = ac.createGain();
      g.gain.value = i < S.layers.length ? want(i, stage0) : 1;
      g.connect(bus);
      return g;
    });
    let srcs = [], stopped = false, stage = stage0, t0 = 0, songStart = 0, loopStart = 0, loopEnd = 0;
    Promise.all(files.map(f => load(ac, f)))
      .then(bufs => {
        if (stopped) return;
        // 頭の無音（mp3 の遅れ）は、いちばん下の層で測る。どの層も同じ道具で書き出したので、遅れは同じ
        const d = bufs[0].getChannelData(0), sr = bufs[0].sampleRate, lim = Math.min(d.length, Math.round(sr * 0.12));
        let off = 0;
        while (off < lim && Math.abs(d[off]) < 0.002) off++;
        if (off >= lim) off = 0;
        songStart = Math.max(0, off / sr - (S.leadSec || 0));
        loopStart = songStart + S.introSec;
        loopEnd = loopStart + S.loopSec;
        const from = at < loopEnd ? at : loopStart + ((at - loopStart) % S.loopSec);
        t0 = ac.currentTime + 0.08;
        srcs = bufs.map((buf, i) => {
          const src = ac.createBufferSource();
          seam(buf, loopStart, loopEnd);
          src.buffer = buf;
          src.loop = true;
          src.loopStart = loopStart;
          src.loopEnd = loopEnd;
          src.connect(gains[i]);
          src.start(t0, from);
          return src;
        });
        bus.gain.setTargetAtTime(S.level, t0, 0.4);
        t0 -= from;
      })
      .catch(() => {});
    // 今、曲のどこを鳴らしているか（曲の頭からの秒）→ 次の小節の頭の時刻
    const nextBar = () => {
      const now = ac.currentTime;
      if (!srcs.length) return now;
      let p = songStart + (now - t0);
      if (p >= loopEnd) p = loopStart + ((p - loopStart) % S.loopSec);
      const pos = p - songStart;
      const wait = Math.ceil(pos / BAR - 1e-6) * BAR - pos;
      return now + (wait < 0.12 ? wait + BAR : wait);
    };
    return {
      name: S.name,
      groove: false,
      layered: true,
      get stage() { return stage; },
      get at() { return srcs.length ? Math.max(0, ac.currentTime - t0) : at; }, // 今、曲のどこ（秒）
      get levels() { return gains.map(g => +g.gain.value.toFixed(2)); }, // 確かめ用：層ごとの今の大きさ
      setStage(n) {
        n = Math.max(0, Math.min(S.layers.length - 1, n));
        if (n === stage) return;
        stage = n;
        const at = nextBar();
        gains.slice(0, S.layers.length).forEach((g, i) => {
          const w = want(i, n), up = w >= g.gain.value;
          g.gain.cancelScheduledValues(at);
          // 上げるときは 1 小節の半分くらいで、下げるときは少しゆっくり
          g.gain.setTargetAtTime(w, at, up ? 0.35 : 0.8);
        });
      },
      setMute() {},
      duck(ms, to = 0.03) {
        const t = ac.currentTime;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setTargetAtTime(to, t, 0.04);
        bus.gain.setTargetAtTime(S.level, t + ms / 1000, 0.6);
      },
      stop() {
        stopped = true;
        const t = ac.currentTime;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setTargetAtTime(0.0001, t, 0.15);
        setTimeout(() => { srcs.forEach(s => { try { s.stop(); } catch {} }); bus.disconnect(); }, 900);
      },
    };
  }

  // 選んだ曲（2026/12/23 作り直しで、保存の名前を変えた。前に選んだ曲は引きつがない）
  // 書き出した曲に使った音のクレジット
  const CREDIT = "ローズの音：jRhodes3c（Jeffrey Learman）";
  // 選んだ曲を覚えておく場所。完成版を入れたので新しくした（前に選んだ曲より完成版を先に鳴らす）
  //   2026/12/24 崩すたびに豪華になる版を入れて、trial-bgm5 にした（前に選んだ曲より、この版を先に鳴らす）
  const PICK_KEY = "trial-bgm5";
  const creditOf = k => (SONGS[k]?.file || SONGS[k]?.layers ? SONGS[k].credit ?? CREDIT : "");
  // もう鳴らさない曲のデータを捨てる（何曲も続けて鳴らす画面で、iPhone のメモリがいっぱいにならないように）
  const forget = k => { for (const f of [SONGS[k]?.file, SONGS[k]?.bed, ...(SONGS[k]?.layers || []), ...(SONGS[k]?.always || [])]) if (f) for (const k2 of Object.keys(bufCache)) if (k2.startsWith(new URL(f, BASE || location.href).href + "@")) delete bufCache[k2]; };
  return { SONGS, create, forget, CREDIT, creditOf, pick: () => localStorage.getItem(PICK_KEY) || "layers", PICK_KEY };
})();
