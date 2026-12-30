// 話しているあいだ、画面のどこを（本物のタップで）さわっても、次へ進むか。ほかの道具は台詞を直接進めるので、さわれない場所は見つけられない
//   node tools/koe-tap.mjs 章 幕 幅 高さ
import { open } from "./koe-bot.mjs";
const [, , C, A, W, H] = process.argv, { b, p, errs } = await open(+W, +H, 1); await p.goto("http://localhost:8766/docs/trial-test.html"); await p.waitForFunction(() => document.querySelector("#stage canvas")); await p.mouse.click(100, 200);
await p.evaluate(([c, a]) => { SLICE.off = true; KOE.go(+c, +a); }, [C, A]);
const st = () => p.evaluate(() => { const d = document.querySelector("#deck").classList; return { m: d.contains("tell") ? "tell" : d.contains("wait") ? "wait" : [...d].join("."), t: d.contains("tell") ? document.querySelector("#line").textContent : document.querySelector("#talk").children.length + (document.querySelector("#talk").lastElementChild?.textContent || "") }; });
const wide = +W > 900, X = wide ? [0.1, 0.25, 0.4] : [0.1, 0.5, 0.92], Y = [0.3, 0.5, 0.62, 0.68, 0.74, 0.8, 0.86, 0.92, 0.985], P = Y.flatMap(y => X.map(x => [x * W, y * H]));
const n = { tell: 0, wait: 0 }, ng = []; let i = { tell: 0, wait: 0 }; const T0 = Date.now();
while (Date.now() - T0 < 46000) {
  const s = await st(); if (await p.evaluate(() => document.querySelector("#term").classList.contains("on") || document.querySelector("#deck").classList.contains("hide"))) { await p.mouse.click(+W / 2, +H / 2); await p.waitForTimeout(150); continue; } // 端末の文字・演出のあいだ
  if ((s.m !== "tell" && s.m !== "wait") || s.t === "0") { if (n.tell) break; await p.waitForTimeout(80); continue; }
  const [x, y] = P[(i[s.m] * 7 + (s.m === "tell" ? 0 : 3)) % P.length]; i[s.m]++;
  let ok = false; for (let k = 0; k < 7 && !ok; k++) { await p.mouse.click(x, y); await p.waitForTimeout(k ? 330 : 120); const q = await st(); ok = q.t !== s.t || q.m !== s.m; }
  n[s.m]++; if (!ok) ng.push(`${s.m} (${Math.round(x)},${Math.round(y)}) ${s.t.slice(0, 14)}`);
}
console.log(C, A, W + "x" + H, JSON.stringify(n), "進まない:", ng.length ? ng.join(" / ") : "なし", errs); await b.close();
