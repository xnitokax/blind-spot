// 三部を、実際の速さで遊びながら（全部潜る）、出ている音を録る。種類ごとに分ける（全体・曲・声・効果音・吹き出し）
//   先に node tools/serve.mjs。使い方：node tools/hear.mjs 章（0〜7） [幕] [秒の上限] … 4つ同時に動かしてよい → python3 tools/hear.py 章-幕 … で測る
import fs from "node:fs";
import { tmpdir } from "node:os";
import { open, play } from "./koe-bot.mjs";
const c = +(process.argv[2] || 0), a = +(process.argv[3] || 0), limit = +(process.argv[4] || 240), OUT = tmpdir() + "/koe-hear";
fs.mkdirSync(OUT, { recursive: true });
const { b, p, errs } = await open(390, 844);
await p.addInitScript(() => {
  let AC; const now = () => (AC ? AC.currentTime : 0);
  window.KOE_LOG = []; window.ST = []; window.REC = { chunks: [], at: [] };
  const push = KOE_LOG.push; KOE_LOG.push = function (x) { x.ac = now(); x[9] = x.ac; return push.call(this, x); };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { ST.push([performance.now(), this.buffer?.duration || 0, this.loop, now()]); return start.apply(this, a); };
  const con = AudioNode.prototype.connect; let mg;
  const tap = (n, ch) => { const m = n.context.createGain(); m.channelCount = 1; m.channelCountMode = "explicit"; con.call(n, m); con.call(m, mg, 0, ch); };
  AudioNode.prototype.connect = function (d, ...a) {
    const ac = this.context;
    if (d instanceof DynamicsCompressorNode && !mg) {
      AC = ac; mg = ac.createChannelMerger(5); const sp = ac.createScriptProcessor(16384, 5, 1); REC.master = this; REC.sr = ac.sampleRate; REC.sp = sp; REC.mg = mg;
      con.call(mg, sp); con.call(sp, ac.destination);
      sp.onaudioprocess = e => { const o = new Int16Array(8192 * 5); for (let c = 0; c < 5; c++) { const x = e.inputBuffer.getChannelData(c); for (let i = 0; i < 8192; i++) o[i * 5 + c] = Math.max(-1, Math.min(1, (x[i * 2] + x[i * 2 + 1]) / 4)) * 32767; } REC.at.push(e.playbackTime); REC.chunks.push(o); };
    }
    if (this instanceof DynamicsCompressorNode && !REC.main) { REC.main = d; tap(d, 0); } // 声・効果音 → 割れ止め → 出口。曲は、出口へ直接
    if (REC.main && d === REC.main && this instanceof GainNode && !REC.bus) { REC.bus = 1; tap(this, 1); }
    if (d instanceof BiquadFilterNode && this instanceof BiquadFilterNode && d.type === "lowpass") {}
    if (this instanceof BiquadFilterNode && d instanceof GainNode) d._voice = 1;
    if (REC.master && d === REC.master) { const st = new Error().stack; tap(this, this._voice ? 2 : /send/.test(st) ? 4 : 3); }
    return con.call(this, d, ...a);
  };
});
await p.goto(`http://localhost:8766/docs/trial-test.html`);
await p.waitForFunction(() => document.querySelector("#stage canvas"));
const res = await play(p, { c, a, only: true, style: "dive", slow: true, limit });
const N = `${OUT}/A_${c}-${a}`;
fs.writeFileSync(N + ".json", JSON.stringify({ res, ...(await p.evaluate(() => ({ log: KOE_LOG, st: ST, sr: REC.sr, at: REC.at }))) }));
const n = await p.evaluate(() => REC.chunks.length), fd = fs.openSync(N + ".pcm", "w");
for (let i = 0; i < n; i += 30) fs.writeSync(fd, Buffer.from(await p.evaluate(i => { const c = REC.chunks.slice(i, i + 30), o = new Uint8Array(c.reduce((k, x) => k + x.byteLength, 0)); let k = 0; for (const x of c) { o.set(new Uint8Array(x.buffer), k); k += x.byteLength; } let s = ""; for (let j = 0; j < o.length; j += 32768) s += String.fromCharCode(...o.subarray(j, j + 32768)); return btoa(s); }, i), "base64"));
console.log(`${c}-${a}`, n, JSON.stringify({ ...res, log: undefined }).slice(0, 300), errs);
await b.close();
