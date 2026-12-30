// 三部を、はじめから結末まで続けて遊び、場面ごとに画面を写す（出す前のチェック用）。台詞の切れ・はみ出し・重なりも数える
//   先に node tools/serve.mjs。使い方：node tools/koe-pass.mjs 遊び方 幅 高さ 何行ごとに写すか（0 なら写さない） [章から]
//   遊び方：dive 全部潜る・plain 潜らない・wrong 外しまくる・hint 相談しまくる・rand 適当。写した画面は、一時フォルダの koe-pass に
import fs from "node:fs";
import { tmpdir } from "node:os";
import { open, play } from "./koe-bot.mjs";
const OUT = tmpdir() + "/koe-pass", [STYLE, W, H, N, C = 0] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const { b, p, errs } = await open(+W, +H);
let shots = 0;
await p.exposeFunction("snapN", async tag => { await p.screenshot({ path: `${OUT}/${STYLE}_${W}_${String(shots++).padStart(3, "0")}${tag ? "_" + tag : ""}.png` }); });
await p.goto("http://localhost:8766/docs/trial-test.html?fast");
await p.waitForFunction(() => document.querySelector("#stage canvas"));
// 写さないときは、3D を描かない（大きい画面は、描くだけで何分も余計にかかる。台詞・しくみの確かめには関係ない）
if (!+N) await p.evaluate(() => Object.defineProperty(SLICE, "off", { get: () => true, set() {} }));
const { log, bad, ...r } = await play(p, { c: +C, style: STYLE, every: +N, ends: STYLE === "plain" ? 1 : 4, limit: 1500 });
console.log(STYLE, W + "x" + H, JSON.stringify(r, null, 1), [...new Set(bad || [])].join("\n"), errs.length ? errs : "エラーなし", `写した ${shots}`);
fs.writeFileSync(`${OUT}/${STYLE}_${W}.txt`, log.join("\n")); // 画面に出た順の会話。何も知らない人のつもりで、頭から読む
await b.close();
process.exit(r.fail || errs.length ? 1 : 0);
