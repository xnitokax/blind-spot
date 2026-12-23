// 三部の試作（安藤の一話）の自由入力のテスト：node tools/trial-ask-test.mjs
//   当たってほしい言いかえと、当たってはいけない入力（変な入力は「分からない」になるのが正しい）
import fs from "node:fs";
const load = f => fs.readFileSync(new URL(`../docs/js/${f}`, import.meta.url), "utf8");
const ASK = new Function(load("ask.js") + ";return ASK")();
const D = new Function(load("trial-ando.js") + ";return TRIAL_ANDO")();
const asker = (mind, tid) => {
  const A = D.minds[mind].ask;
  return ASK.create({ ...A, intents: A.intents.filter(it => !it.at || it.at.includes(tid)) });
};
// [写し, 証言, 入力, 当たるはずの質問（null は「分からない」が正しい）]
const cases = [
  // 安藤 A1
  ["ando", "A1", "何時に会社を出たの？", "exit"], ["ando", "A1", "退社したのはいつ", "exit"], ["ando", "A1", "6時に出た？", "exit"],
  ["ando", "A1", "家に着いたのは何時？", "home"], ["ando", "A1", "何時に帰宅した", "home"], ["ando", "A1", "マンションに入ったのは？", "home"], ["ando", "A1", "いつ帰ったの", "home"], ["ando", "A1", "何時に着いた？", "home"], ["ando", "A1", "到着は何時", "home"], ["ando", "A1", "帰った時間は？", "home"],
  ["ando", "A1", "電車は遅れてた？", "train"], ["ando", "A1", "何線に乗ったの", null], ["ando", "A1", "駅の改札は？", "train"],
  ["ando", "A1", "あの夜何してた？", "doing"], ["ando", "A1", "どこにいたの", "doing"], ["ando", "A1", "6時間何をしていたんですか", "doing"], ["ando", "A1", "どう過ごしてた？", "doing"],
  ["ando", "A1", "本当に？", "doubt"], ["ando", "A1", "嘘ついてない？", "doubt"], ["ando", "A1", "こんばんは", "greet"],
  ["ando", "A1", "石田くんって知ってる？", "wataru"], ["ando", "A1", "取締役のこと", "boss"], ["ando", "A1", "一人だった？", "alone"], ["ando", "A1", "誰と一緒だった", "alone"],
  // 安藤 A2
  ["ando", "A2", "映画の結末は？", "ending"], ["ando", "A2", "ラストどうなった", "ending"], ["ando", "A2", "映画どうだった？", "ending"], ["ando", "A2", "どんな話だった", "ending"], ["ando", "A2", "感想を聞かせて", "ending"], ["ando", "A2", "面白かった？", "ending"],
  ["ando", "A2", "チケットいくら？", "price"], ["ando", "A2", "料金は", "price"], ["ando", "A2", "値段はいくらでした", "price"], ["ando", "A2", "安いっていくら？", "price"], ["ando", "A2", "チケット代は", "price"], ["ando", "A2", "何円だった", "price"],
  ["ando", "A2", "何の映画？", "movie"], ["ando", "A2", "映画館はどこ", "movie"], ["ando", "A2", "なんで映画なの", "movie"],
  ["ando", "A2", "一人で観たの？", "alone"], ["ando", "A2", "誰と観た？", "alone"],
  // 安藤 A3
  ["ando", "A3", "誘ったのは誰？", "invite"], ["ando", "A3", "誘われたの？", "invite"], ["ando", "A3", "航は会社に戻ったの？", "back"], ["ando", "A3", "忘れ物って何", "back"], ["ando", "A3", "なんで隠すの", "why"], ["ando", "A3", "どうして黙ってたの", "why"],
  // 航 K1
  ["wataru", "K1", "どこにいた？", "home"], ["wataru", "K1", "何してたの", "home"], ["wataru", "K1", "家で飲んでた？", "home"],
  ["wataru", "K1", "ビールは何本？", "brand"], ["wataru", "K1", "ビールの銘柄は", "brand"], ["wataru", "K1", "どのビール？", "brand"], ["wataru", "K1", "なんの酒？", "brand"], ["wataru", "K1", "ビールどこで買った", "beer"],
  ["wataru", "K1", "どこに座った？", "seat"], ["wataru", "K1", "席はどこ", "seat"], ["wataru", "K1", "映画どこで観たの", "seat"], ["wataru", "K1", "前の方だった？", "seat"], ["wataru", "K1", "首は大丈夫？", "seat"],
  ["wataru", "K1", "映画観た？", "movie"], ["wataru", "K1", "安藤さん知ってる？", "ando"], ["wataru", "K1", "樹里さんのこと", "ando"], ["wataru", "K1", "一人だった？", "alone"], ["wataru", "K1", "お父さんは", "father"], ["wataru", "K1", "コネで入ったの？", "father"],
  ["wataru", "K1", "日記見たよ", "aaa"],
  ["wataru", "K2", "会社に戻った？", "back"], ["wataru", "K2", "財布取りに戻ったの？", "back"], ["wataru", "K2", "忘れ物した？", "back"], ["wataru", "K2", "誘ったのは？", "invite"], ["wataru", "K2", "予約したの誰", "invite"],
  // 当たってはいけない（事件と関係ない・意味のない入力）
  ["ando", "A1", "ちゃんとして？", null], ["ando", "A2", "ちゃんとして？", null], ["ando", "A1", "はい", null], ["ando", "A1", "なるほど", null], ["ando", "A1", "うーん", null],
  ["ando", "A1", "ばか", null], ["ando", "A1", "好きな食べ物は？", null], ["ando", "A1", "天気いいね", null], ["ando", "A1", "疲れた", null], ["ando", "A1", "おなかすいた", null],
  ["ando", "A1", "趣味は？", null], ["ando", "A1", "あなたはAIですか", null], ["ando", "A1", "ありがとう", null], ["ando", "A1", "ごめんなさい", null], ["ando", "A1", "w", null],
  ["ando", "A1", "aaaa", null], ["ando", "A1", "？", null], ["ando", "A1", "もう一回", null], ["ando", "A1", "ちゃん", null], ["ando", "A1", "坊やだからさ", null],
  ["ando", "A2", "犬派？猫派？", null], ["ando", "A2", "結婚してる？", null], ["ando", "A2", "しっかりして", null], ["ando", "A2", "ねえ", null],
  ["wataru", "K1", "ちゃんとして？", null], ["wataru", "K1", "がんばれ", null], ["wataru", "K1", "趣味は？", null], ["wataru", "K1", "好きな色は", null], ["wataru", "K1", "あ", null],
];
let ok = 0;
const bad = [];
for (const [m, t, q, want] of cases) {
  const r = asker(m, t).ask(q);
  const got = r.type === "hit" ? r.intent.id : null;
  if (got === want) ok++;
  else bad.push(`${m}/${t}「${q}」→ ${got ?? `(${r.type})`}　（ほしい：${want ?? "分からない"}）`);
}
console.log(bad.join("\n"));
console.log(`合った：${ok} / ${cases.length}`);
process.exitCode = bad.length ? 1 : 0;
