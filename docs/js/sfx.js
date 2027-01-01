// =========================================================
//  三部の効果音：どの候補を鳴らすか
//    候補は本物の楽器の録音を組み合わせて作った音（docs/sfx/*.mp3。一覧は js/sfx-list.js）
//      作り方：tools/beat/sfx_studio.py（Studio One の効果音の素材を芯に、ローズ＝jRhodes3c・ほか＝VCSL の楽器の録音を重ねる）
//    聞きくらべは docs/sfx-test.html。「これにする」で選んだ候補が、trial-test.html でも鳴る
//    "synth" を選ぶと、前の合成の音（trial.js の SND.fx）を鳴らす
//    まだ選んでいない効果音は、候補 1
// =========================================================
window.SFX = (() => {
  const KEY = "trial-sfx2"; // 3 回目（Studio One の素材）で音が全部入れかわったので、前の選択は使わない
  const LIST = window.SFX_LIST || {};
  // 効果音の名前と、鳴る場面（聞きくらべのページに出す）
  const NAMES = {
    press: ["潜る", "DIVE で一文に潜ったとき"],
    show: ["重ねる", "OVERLAY で記録を重ねたとき（カットイン）・解析開始（ANALYZE）"],
    add: ["記録が増えた", "聞きこみで証言に一文ふえたとき・記録を手に入れたとき"],
    break: ["崩した", "うそを崩したとき（BREAK）"],
    blind: ["予測の外", "BLIND//SPOT（予測の外の質問が通ったとき）"],
    miss: ["外れ", "重ねたものが合わなかったとき"],
    okiru: ["案内が起きる", "最後の章で、案内のドットが集まって、目がひらくとき"],
    suberu: ["右へすべる", "はじまりで、左に並んでいた名前が、右へすべるとき（パソコンだけ）"],
    kazu: ["件数の字になる", "はじまりで、終わらない名前の集まりが、件数の字になるとき"],
    toujou: ["案内の登場", "はじまりで、一粒の光がきょろきょろして、板が開いて、目をさますとき"],
    hiroga: ["1億2千万人が広がる", "はじまりで、わっと広がって、一人ずつの人になるとき"],
    annai: ["みんなの一言", "1億2千万人の「次の一言」が加速して、案内に吸いこまれるとき"],
    shiro: ["シロ", "章の終わりで、光の線が下から走って、画面が白い紙になるとき"],
    kuro: ["クロ", "最後の章の終わりで、上から黒が落ちて、シロがクロに変わるとき"],
    sen: ["線を引く", "シロ・クロの画面で、崩した言い分に線が引かれるとき"],
    human: ["人に近づいた", "写しの姿が一段、人に近づいたとき"],
    extract: ["写しを取り出す", "写しを呼び出すとき・出力開始（OUTPUT）"],
  };
  // 全体の大きさ（曲とのつり合い）。候補ごとの大きさは sfx_studio.py でそろえてある
  const GAIN = 1;
  const read = () => {
    try {
      const p = JSON.parse(localStorage.getItem(KEY) || "{}");
      if (!p.extract2) delete p.extract; // 写しを取り出す音は、作り直した（2026/12/31 nitoka「効果音込みで変える？」）。それより前に選んだものは使わない（聞きくらべで選び直せば、5 も鳴る）
      return p;
    } catch {
      return {};
    }
  };
  // nitoka が聞きくらべで選んだ候補（2026/12/24）。だれの画面でも、はじめからこれが鳴る
  const CHOSEN = { shiro: "1", kuro: "1", sen: "1", toujou: "1", suberu: "1", kazu: "1", hiroga: "1", okiru: "1", annai: "1", press: "2", show: "2", add: "1", break: "1", blind: "2", miss: "1", human: "2", extract: "6" };
  function pick(k) {
    const p = read()[k];
    if (p === "synth") return "synth";
    const c = LIST[k] || [];
    return c.find(x => x.n === p)?.n || c.find(x => x.n === CHOSEN[k])?.n || c[0]?.n || "synth";
  }
  function set(k, n) {
    const p = read();
    p[k] = n;
    if (k === "extract") p.extract2 = 1;
    localStorage.setItem(KEY, JSON.stringify(p));
  }
  const fileOf = k => {
    const n = pick(k);
    return n === "synth" ? null : (LIST[k] || []).find(x => x.n === n)?.file || null;
  };

  // 鳴らす係：ac（AudioContext）と出口（GainNode）を渡して作る。読みこみは最初に全部すませる
  //   読みこんだ音は、音の仕組み（ac）を作り直しても使い回す
  const cache = new Map(), ready = new Map(), tbufs = new Map();
  function player(ac, out) {
    const load = url => {
      if (!cache.has(url)) {
        cache.set(
          url,
          fetch(url)
            .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
            .then(b => new Promise((res, rej) => ac.decodeAudioData(b, res, rej)))
            .then(buf => (ready.set(url, buf), buf))
            .catch(() => (cache.delete(url), null)),
        );
      }
      return cache.get(url);
    };
    let cur = [];
    return {
      // all：候補を全部（聞きくらべ）。なし：選んでいる候補だけ（試作）
      preload(all) {
        for (const [k, c] of Object.entries(LIST)) for (const x of c) if (all || x.file === fileOf(k)) load(x.file);
      },
      // 鳴らせたら true。まだ読みこめていない・合成を選んでいるときは false（呼んだ側が合成を鳴らす）
      //   from：音の途中（秒）から鳴らす
      play(url, gain = 1, from = 0) {
        const buf = url && ready.get(url);
        if (!buf) {
          if (url) load(url);
          return false;
        }
        const s = ac.createBufferSource(), g = ac.createGain();
        s.buffer = buf;
        g.gain.value = GAIN * gain;
        if (from) { g.gain.value = 0; g.gain.setTargetAtTime(GAIN * gain, ac.currentTime, 0.04); }
        s.connect(g).connect(out);
        s.start(0, from);
        s.g = g;
        s.tail = /extract-[678]/.test(url); // 写しを取り出す音の余韻は、切らずに、声のうしろへ引かせる
        if (s.tail && !from) g.gain.setTargetAtTime(GAIN * gain * 0.45, ac.currentTime + 2.85, 0.2); // 声の頭にかからないように、話し始める少し前から
        cur.push(s);
        s.onended = () => (cur = cur.filter(x => x !== s));
        return true;
      },
      stop() {
        for (const s of cur) {
          try {
            s.stop();
          } catch {}
        }
        cur = [];
      },
      // 鳴っている音の残りを、なめらかに消す（声が始まるとき）
      fade(sec) {
        for (const s of cur) {
          s.g.gain.cancelScheduledValues(ac.currentTime);
          if (s.tail) { s.g.gain.setTargetAtTime(GAIN * 0.13, ac.currentTime, sec / 2.4); continue; }
          s.g.gain.setTargetAtTime(0, ac.currentTime, sec / 3);
          try { s.stop(ac.currentTime + sec * 2); } catch {}
        }
        cur = [];
      },
      load,
      now: url => ready.get(url), // 読みこみずみなら、その音
      get busy() { return cur.length > 0; },
    };
  }

  // 師匠と自分の吹き出しの音（送られたときに1回）。tools/beat/text_sfx.py。聞きくらべは docs/text-test.html
  //   音程のある音は使わない（2026/12/27 nitoka「なんか、曲聞いてる感じ。…音の高さは止めた方がいいかもね」）
  //   「封筒」に決まり（「８で！！！」）、「もっとクリアに、そして、綺麗な音に」「気にならないぐらいの音量がいい」で仕上げを作り直した
  const TEXT = {
    "11": ["便せん", "薄い紙が、なめらかにすべってくる", "紙にふれて、すっと送る"],
    "12": ["厚い封筒", "机に置いた、手ごたえがある", "指で押して、軽く送る"],
    "13": ["すべるだけ", "当たる音なし。すっと来て消える", "当たる音なし。すっと離れる"],
    "14": ["ひとふれ", "紙の角が、机にふれるだけ", "紙の角を、指ではじく"],
    "08": ["前の封筒", "くらべる用。作り直す前の音", "くらべる用。作り直す前の音"],
  };
  const TKEY = "trial-text5"; // 作り直したので、前の選択は使わない
  // 選んだ音：{ s：師匠, m：自分 }。どちらも番号か "off"
  function textPick() {
    let v = {};
    try { v = JSON.parse(localStorage.getItem(TKEY) || "{}"); } catch {}
    const ok = x => (x === "off" || TEXT[x] ? x : "14"); // 2026/12/27 nitoka「４ひとふれにする！」
    return { s: ok(v.s), m: ok(v.m) };
  }
  const textSet = v => localStorage.setItem(TKEY, JSON.stringify({ ...textPick(), ...v }));
  function text(ac, out) {
    const bufs = tbufs;
    const load = k => {
      if (!bufs.has(k)) bufs.set(k, fetch(`sfx/text/${k}.wav?v=5`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then(b => new Promise((ok, ng) => ac.decodeAudioData(b, ok, ng))).catch(() => (bufs.delete(k), null)));
      return bufs.get(k);
    };
    return {
      preload(all) {
        const p = textPick();
        for (const w of ["s", "m"]) for (const n of all ? Object.keys(TEXT) : [p[w]]) if (n !== "off") load(`${n}-${w}`);
      },
      // who：s（師匠から届く）・m（自分が送る）。quiet：「……」だけの行は小さく
      async send(who, quiet, n = textPick()[who]) {
        if (n === "off") return;
        const b = await load(`${n}-${who}`);
        if (!b) return;
        const s = ac.createBufferSource(), g = ac.createGain();
        s.buffer = b;
        // 本物の物音は毎回少し違う。同じ音の繰り返しに聞こえないよう、ほんの少しだけ揺らす
        s.playbackRate.value = 0.965 + Math.random() * 0.07;
        // 0.5：2026/12/27 nitoka「後、小さめでいい！！」で半分（-6dB）にした
        g.gain.value = 0.5 * (quiet ? 0.5 : 1) * (0.88 + Math.random() * 0.12);
        s.connect(g).connect(out);
        s.start();
      },
    };
  }

  // 前の合成の音（WebAudio でその場で鳴らす。候補の音が読みこめないときと、「合成」を選んだとき）
  function synth(ac, out) {
    const now = () => ac.currentTime;
    function env(node, peak, a, d, t0 = now()) {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
      node.connect(g);
      g.connect(out);
      return g;
    }
    function noise(sec) {
      const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource();
      s.buffer = b;
      return s;
    }
    function lp(freq, q = 0.7) {
      const f = ac.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    }
    return {
      // 差しこむ：柔らかい風
      show() {
        const n = noise(0.9), f = ac.createBiquadFilter();
        f.type = "bandpass";
        f.Q.value = 0.8;
        f.frequency.setValueAtTime(260, now());
        f.frequency.exponentialRampToValueAtTime(900, now() + 0.5);
        n.connect(f);
        env(f, 0.12, 0.18, 0.6);
        n.start();
      },
      // 探る：低く、短く、とん
      press() {
        const o = ac.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(160, now());
        o.frequency.exponentialRampToValueAtTime(70, now() + 0.18);
        env(o, 0.22, 0.005, 0.25);
        o.start();
        o.stop(now() + 0.35);
      },
      // 崩れる：低い、どん
      break() {
        const o = ac.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(110, now());
        o.frequency.exponentialRampToValueAtTime(38, now() + 0.9);
        env(o, 0.42, 0.01, 1.2);
        o.start();
        o.stop(now() + 1.4);
        const n = noise(1.2), f = lp(180);
        n.connect(f);
        env(f, 0.18, 0.01, 0.9);
        n.start();
      },
      // 予測の外：音が吸いこまれて、止まる
      blind() {
        const o = ac.createOscillator(), f = lp(600);
        o.type = "triangle";
        o.frequency.setValueAtTime(196, now());
        o.frequency.exponentialRampToValueAtTime(98, now() + 1.2);
        o.connect(f);
        env(f, 0.09, 0.5, 0.9);
        o.start();
        o.stop(now() + 1.6);
        const s = ac.createOscillator();
        s.type = "sine";
        s.frequency.value = 49;
        env(s, 0.2, 0.05, 1.6);
        s.start();
        s.stop(now() + 1.8);
      },
      // 外れ：低いうなり
      miss() {
        const f = lp(320, 2);
        for (const d of [-14, 14]) {
          const o = ac.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = 73;
          o.detune.value = d;
          o.connect(f);
          o.start();
          o.stop(now() + 0.5);
        }
        env(f, 0.07, 0.02, 0.42);
      },
      // 記録が増えた：低めの、やわらかい二音
      add() {
        for (const [fr, t] of [[262, 0], [392, 0.09]]) {
          const o = ac.createOscillator();
          o.type = "sine";
          o.frequency.value = fr;
          env(o, 0.045, 0.04, 0.9, now() + t);
          o.start(now() + t);
          o.stop(now() + t + 1.1);
        }
      },
      // 人の形に近づいた：ゆっくり上がる和音
      human() {
        for (const [fr, t] of [[131, 0], [196, 0.12], [262, 0.24]]) {
          const o = ac.createOscillator(), f = lp(900);
          o.type = "triangle";
          o.frequency.value = fr;
          o.connect(f);
          env(f, 0.06, 0.5, 1.6, now() + t);
          o.start(now() + t);
          o.stop(now() + t + 2.4);
        }
      },
      // 写しを取り出す：さらさら上がる
      extract() {
        const n = noise(1.6), f = ac.createBiquadFilter();
        f.type = "bandpass";
        f.Q.value = 1.2;
        f.frequency.setValueAtTime(140, now());
        f.frequency.exponentialRampToValueAtTime(700, now() + 1.4);
        n.connect(f);
        env(f, 0.08, 0.6, 0.9);
        n.start();
      },
    };
  }
  return { KEY, LIST, NAMES, GAIN, pick, set, fileOf, player, synth, text, TEXT, textPick, textSet };
})();
