// 三部（docs/trial-test.html）の一つの章を、用意した返事を全部試しながら、頭から終わりまで自動で遊ぶ
//   先に node tools/serve.mjs。使い方：node tools/koe-test.mjs 章（0〜7）[幕から] [幅 高さ] [one … その幕だけ]
//   one のあとの数字 … 崩す道がいくつもあるとき（t.each）、何番目の道で崩すか（0から）
//   IIBUN=番号 … 正しい証拠を、その番号の言い分にぶつける（どの言い分でも通るかを見る）
//   STYLE=plain … 近道で通すだけ（返事を全部は試さない。広げた所を手早く見るとき）
//   SAKI=1 … 潜る前に、証拠を先にぶつける（言い分が、あとから出てくる所）
//   長い章は、幕ごとに分けて4つくらい同時に動かす（例：node tools/koe-test.mjs 2 1 390 844 one）
//   潜る・師匠・外し方（near 全部）・選択肢全部。止まったら失敗。紙の字が画面からはみ出す・ちがう字を拾う、も調べる
import { open, play } from "./koe-bot.mjs";
const [c, a = 0, w = 390, h = 844] = process.argv.slice(2, 6).map(Number), one = process.argv[6] === "one", michi = process.argv[7] == null ? undefined : +process.argv[7];
const { b, p, errs } = await open(w, h);
await p.goto("http://localhost:8766/docs/trial-test.html?fast");
await p.waitForFunction(() => document.querySelector("#stage canvas"));
const { log, bad, ...r } = await play(p, { c, a, only: true, one, style: process.env.STYLE || "all", michi, saki: !!process.env.SAKI, iibun: process.env.IIBUN == null ? undefined : +process.env.IIBUN, ends: 4, limit: 260 });
console.log(`${c}章`, JSON.stringify(r), [...new Set(bad)].join("\n") || "", errs.length ? errs : "エラーなし");
if (process.env.YOMU) console.error(log.join("\n"));
await b.close();
process.exit(r.fail || errs.length ? 1 : 0);
