// =========================================================
//  koe-story：三部の章の並びと、出てくる人（声と、画面での出し方）
//    2026/12/22 nitoka「最初、３人選んで、小休憩で妹登場。そのままラスボスに行くって感じ。」
//    声は VOICEVOX（仮。まだ nitoka が選んでいない）。styles … calm・angry・nervous・sad の話し方の番号　read … 声にするときだけ読みを直す字
//    cls … real 本物（写しではない人）／なし＝回線の向こうの写し　human … 声のこもり方（0 こもる〜1 そのまま）
// =========================================================
var KOE_STORY = {
  cast: {
    望: { name: "望月 透", cls: "guest", vv: { name: "玄野武宏", styles: { calm: 11, happy: 39, angry: 40, sad: 41, nervous: 41 } } },
    安: { name: "安藤 樹里", cls: "guest", vv: { name: "中部つるぎ", styles: { calm: 94, angry: 95, nervous: 97, sad: 98 }, read: { "後ろの方は": "後ろのかたは", "15:10": "じゅうごじじゅっぷん", "何でも": "なんでも" } } },
    山: { name: "山口 史郎", cls: "guest", vv: { name: "麒ヶ島宗麟", styles: { calm: 53, angry: 53, nervous: 53, sad: 53 } } },
    し: { name: "真壁 しおり", cls: "guest", vv: { name: "WhiteCUL", styles: { calm: 23, happy: 24, sad: 25, angry: 23, nervous: 26 } } },
    依: { name: "しおり", cls: "real", human: 1, vv: { name: "WhiteCUL", styles: { calm: 23, happy: 24, sad: 25, angry: 23, nervous: 26 } } },
    // 案内（千里眼）は、はじめから終わりまで、いちばん人らしく話す（2026/12/29 nitoka「案内は人間らしくでいいんじゃないの？暗喩的に正しくない？」）
    //   同じ声の望月は、最後に、人から機械へはがれていく。だから、二人を同じ声・同じ吹き出しで並べる　tone … その字が入った台詞の話し方
    千: { name: "案内", cls: "guest", human: 1, vv: { name: "玄野武宏", styles: { calm: 11, happy: 39, angry: 11, nervous: 41, sad: 41 }, tone: { "ね。当たってる": "happy", "ありがとう": "happy", "身近": "happy", "ずっと、います": "happy", "すみません。もう一回": "nervous", "いえ、だって": "nervous", "本人に、聞く": "nervous", "そんなの……": "nervous", "見えない": "nervous" } } },
  },
  // 声にするときだけ、読みを直す字（みんなに）
  read: { "録っ": "とっ", "10時": "じゅうじ", "0時": "れいじ", "何でも": "なんでも", "何ですか": "なんですか", "何の音": "なんの音", "恨んでる人": "うらんでるひと", "警察の方": "警察のかた", "人がいなくなったら": "ひとがいなくなったら", "人が亡くなって": "ひとが亡くなって", "高層雲": "こうそううん", "万件": "まんけん", "開いてたので": "あいてたので", "入れなく": "はいれなく", "呼び出したのは": "よびだしたのは", "ただの紺な": "ただの紺色な", "してたせい": "していたせい" },
  relink: ["師:……つなぎ直した。"],
  miss: [["師:……今のは、聞かなかったことにする。"]],
  chapters: [KOE_HAJIMARI, KOE_MOCHI, KOE_ANDO, KOE_YAMA, KOE_KYUKEI, KOE_SHIORI, KOE_SAIGO, KOE_SENRI],
};
