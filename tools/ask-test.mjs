// 自由入力の拾い方を、言いかえの一覧で確かめる（docs/js/ask.js ＋ docs/js/ask-sample.js）
//   node tools/ask-test.mjs        … 当たった割合と、外れたものを出す
// 1行が1回の会話。[前の質問, 次の質問] のように並べると、話の流れ（直前の話題）も試せる
import fs from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({});
for (const f of ["docs/js/ask.js", "docs/js/ask-sample.js"]) vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
const { ASK, ASK_SAMPLE } = ctx;

// [期待する質問の id（"maybe" はもしかして、"none" は受け流し）, 入力 or [入力, 入力…]（最後の入力で判定）]
const CASES = {
  winClose: [
    "窓を閉めたのは誰？", "窓、閉めた？", "窓閉めました？", "窓は閉めたの？", "誰が窓を閉めたんですか",
    "あなたが窓を閉めたの？", "窓をしめたのはだれ", "まど閉めた?", "窓は閉まってた？", "帰るとき窓は閉めた？",
    "窓を閉め忘れたんじゃない？", "窓、閉じましたか", "最後に窓を閉めたのは？", "ウィンドウ閉めた？", "窓を閉めなかったの？",
    "マドしめた？", "窓 閉めた", "窓を締めた？", "窓をしめましたか？", "窓閉めてないでしょ",
    ["窓は開いてた？", "誰が閉めたの？"], ["窓は開いてた？", "閉めた？"], ["窓のこと教えて", "閉めたのはあなた？"],
    ["雨は降ってた？", "窓は閉めた？"],
    "窓って閉めた？", "窓閉めずに帰った？", "窓、しめわすれた？", "窓が閉まってなかったのはなぜ？", "窓を閉めた人は？", "閉めたの、窓", "まどをしめたのわだれ",
  ],
  winOpen: ["窓は開いてた？", "窓、開いてました？", "窓が開いていたのは本当？", "まどあいてた？", "窓は開けっぱなしだった？", "窓が開いてたよね"],
  winWho: ["誰が窓を開けたの？", "窓を開けたのは誰ですか", "窓を開けたのはあなた？", "あなたが窓あけた？", ["窓は開いてた？", "誰が開けたの？"]],
  where: ["あの夜どこにいた？", "どこにいたの", "居場所は？", "昨日の夜はどちらに？", "何階にいましたか"],
  what: ["何してたの？", "何をしていましたか", "なにやってたの", "何の作業をしてた？"],
  leave: ["何時に帰った？", "いつ帰ったの", "帰ったのは何時ですか", "退社した時間は？", "何時ごろ会社を出た？"],
  stay: ["なんで残ってたの？", "なぜ遅くまでいた？", "どうして残業してたの", "残ってた理由は？"],
  saw: ["誰か見た？", "ほかに誰かいた？", "誰かと会った？", "人の気配はあった？", "誰かとすれ違った？"],
  rain: ["雨は降ってた？", "雨のこと知ってる？", "書類が濡れてたけど", "雨に気づいた？"],
  room: ["資料室に入った？", "資料室には行きましたか", "部屋には入った？"],
  maybe: ["窓のこと教えて", "窓について", "窓は？", "窓どうした？"],
  none: ["好きな食べ物は？", "あいうえお", "趣味は？"],
};
// 決め手に当たってはいけない入力（予測の内の質問なのに、決め手が出ると台無し）
const NOT_WINCLOSE = ["窓は開いてた？", "締め切りは？", "しめきりが近かったの？", "初めて会ったよね", "閉店後？", "窓を開けたのは誰"];

let pass = 0, total = 0;
const fails = [];
const run = input => {
  const m = ASK.create(ASK_SAMPLE);
  const seq = Array.isArray(input) ? input : [input];
  let r;
  for (const s of seq) r = m.ask(s);
  return r;
};
for (const [want, list] of Object.entries(CASES)) {
  for (const input of list) {
    total++;
    const r = run(input);
    const got = r.type === "hit" ? r.intent.id : r.type;
    if (got === want) pass++;
    else fails.push(`  期待 ${want} ← ${JSON.stringify(input)}  … 結果 ${got}${r.options ? "（" + r.options.map(o => o.id).join(",") + "）" : ""}  [${r.hits.join(",")}]`);
  }
}
for (const input of NOT_WINCLOSE) {
  total++;
  const r = run(input);
  if (r.type === "hit" && r.intent.id === "winClose") fails.push(`  決め手に当たってしまった ← ${JSON.stringify(input)}`);
  else pass++;
}
// 決め手（hidden）は、もしかしてに出ない
for (const input of ["窓", "閉める", "誰が"]) {
  total++;
  const r = run(input);
  if (r.options?.some(o => o.hidden)) fails.push(`  もしかしてに決め手が出た ← ${input}`);
  else pass++;
}
console.log(`拾えた：${pass} / ${total}（${Math.round((pass / total) * 100)}%）`);
if (fails.length) console.log("外れ：\n" + fails.join("\n"));
process.exitCode = fails.length ? 1 : 0;
