// 案内（annai.js）を、でたらめな順番で動かし続けて、エラーが出ないか。ほかの道具は早回しで、案内が出てこないので、ここでしか見つからない
//   サーバーを立てて node tools/annai-test.mjs 幅 高さ 種 何秒ぶん（例：1280 720 1 900。種を変えて4つ同時でよい）
import { open } from "./koe-bot.mjs"; import fs from "fs";
const [, , W, H, seed, secs] = process.argv, { b, p, errs } = await open(+W, +H, 0.25);
await p.goto("http://localhost:8766/docs/test.html"); await p.setContent('<body style="margin:0;background:#000"><canvas id="an" style="position:fixed;inset:0;width:100vw;height:100vh"></canvas>');
await p.evaluate(s => { let n = 1000; s = +s * 7919 + 1; window.__t = d => (n += d); performance.now = () => (n += 0.03); window.requestAnimationFrame = () => 0; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; const T = []; window.__T = T; window.setTimeout = (f, ms) => T.push([n + (ms || 0), f]); window.__now = () => n; }, seed);
await p.addScriptTag({ content: fs.readFileSync("docs/js/annai.js", "utf8") });
const lines = [...new Set(["mochizuki", "ando", "yamaguchi", "last", "shiori"].flatMap(f => [...fs.readFileSync(`docs/js/koe-${f}.js`, "utf8").matchAll(/"([師我千望安山]:[^"]+)"/g)].map(m => m[1])))];
const T0 = Date.now(); let done = 0, bad = {}; const cnt = {};
while (done < +secs && Date.now() - T0 < 50000) {
  const r = await p.evaluate(([lines, first]) => {
    if (first) { window.a = Annai(document.querySelector("#an"), { voice: () => null }); a.wake({ tie: 1, first: true }); }
    const R = Math.random, pick = l => l[Math.floor(R() * l.length)], bad = [], ran = [];
    const step = k => { for (let i = 0; i < k; i++) { __t(33); for (let j = __T.length; j--;) if (__T[j][0] <= __now()) { const f = __T.splice(j, 1)[0][1]; f(); } try { if (a.on) a.draw(); } catch (e) { bad.push(e.message + " @ " + (e.stack || "").split("\n")[1]?.trim().slice(0, 90)); } } };
    for (let i = 0; i < 12; i++) {
      const q = R(); let k = "";
      try {
        if (q < 0.62) { const l = pick(lines), s = { 師: [-0.8, 0.9], 我: [0.8, 0.9] }[l[0]]; k = "台詞"; a.on && a.hear(s || null, l); if (a.on && a.uro) a.kike(); }
        else if (q < 0.7) { k = "rally"; a.on && a.rally(); } else if (q < 0.78) { k = "shimau"; a.on && a.shimau(); }
        else if (q < 0.84) { k = "small"; a.wake({ tie: 1, small: R() < 0.7 }); if (R() < 0.6) { step(20); k = "urouro"; a.on && a.urouro(); } } else if (q < 0.88) { k = "leave"; a.leave(R() < 0.3); }
        else if (q < 0.92) { k = "wait"; step(120); } else if (q < 0.95) { k = "above"; a.above(300, 200); } else { k = "wake"; a.wake({ tie: 1, first: R() < 0.5 }); }
      } catch (e) { bad.push(k + " " + e.message); }
      ran.push(k); step(8 + Math.floor(R() * 60));
      if (!a.on && R() < 0.5) a.wake({ tie: 1 });
    }
    return { bad, ran, now: __now() / 1000 };
  }, [lines, done === 0]);
  done = r.now; r.ran.forEach(k => (cnt[k] = (cnt[k] || 0) + 1)); r.bad.forEach(m => (bad[m] = (bad[m] || 0) + 1));
  if (Math.random() < 0.25) await p.setViewportSize({ width: Math.random() < 0.5 ? 390 : 1280, height: 780 }), await p.evaluate(() => window.dispatchEvent(new Event("resize")));
}
console.log(W, seed, Math.round(done) + "秒ぶん", JSON.stringify(cnt), "エラー:", Object.keys(bad).length ? JSON.stringify(bad, null, 1) : "なし", errs); await b.close();
