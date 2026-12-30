// 案内が化けたもの・顔が、何秒ずつ出ているかを、声の長さから出す：node tools/annai-nagasa.mjs [短いと見なす秒 = 1.0]
//   2026/12/30 nitoka「全体的に長さをチェックしてほしい。出ている時間のこと」
//   いちばん最後のものは、声が終わってからも、次の台詞まで（長くても stay の秒まで）出ている → 「〜」をつけて出す
import fs from "fs"; import { execFileSync } from "child_process";
const AN = fs.readFileSync("docs/js/annai.js", "utf8"), KO = fs.readFileSync("docs/js/koe.js", "utf8"), min = +(process.argv[2] || 1);
const cut = (s, a, b) => { const i = s.indexOf(a); return s.slice(i, s.indexOf(b, i) + b.length); };
const ACT = eval(cut(AN, "const ACT = [", "\n  ];").replace("const ACT = ", "").replace(/;$/, "")), stay = eval(cut(AN, "const stay = ", ";\n").replace("const stay = ", "").replace(/;\n$/, ""));
const beats = new Function(cut(KO, "const HALT = ", "maps = new WeakMap();") + cut(KO, "const beats = ", "\n    };").replace("const beats", "var beats") + "return beats;")();
const hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
const src = fs.readdirSync("docs/js").filter(f => /^koe-.*\.js$/.test(f)).map(f => fs.readFileSync("docs/js/" + f, "utf8")).join("\n"), lines = [...new Set([...src.matchAll(/"(千:[^"]+)"/g)].map(m => m[1]))];
const used = new Set(), VOX = fs.readdirSync("docs/voice/koe");
for (const raw of lines) {
  const a = ACT.find(a => raw.slice(2).startsWith(a[0])), f = "docs/voice/koe/" + (VOX.find(v => v.startsWith(hash(raw) + "_")) || "-"); if (a) used.add(a[0]);
  if (!fs.existsSync(f)) { console.log("声なし", raw); continue; }
  const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", f, "-f", "f32le", "-ac", "1", "-ar", "24000", "-"], { maxBuffer: 1e9 }), d = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length)), dur = d.length / 24000, when = beats(raw, { sampleRate: 24000, getChannelData: () => d });
  if (!a) { console.log(`${dur.toFixed(1)}秒 ${raw}\n      （しぐさなし：笑顔）`); continue; }
  const st = a.slice(1).map(([x, k, v, m]) => ({ t: typeof x === "string" ? when(raw.slice(2).indexOf(x)) : x * dur, k, v, m }));
  console.log(`${dur.toFixed(1)}秒 ${raw}\n      ` + st.map((s, i) => { const last = i === st.length - 1, e = last ? Math.max(dur, s.k === "face" ? dur : s.t + stay(s.k)) : st[i + 1].t, n = e - s.t; return `${s.k === "face" ? "顔:" + s.v : s.k}${n < min && !last ? "【短】" : ""} ${n.toFixed(1)}${last ? "〜" : ""}`; }).join(" → "));
}
const dead = ACT.filter(a => !used.has(a[0])).map(a => a[0]); if (dead.length) console.log("台詞がもう無いしぐさ：" + dead.join("／"));
