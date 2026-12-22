// =========================================================
//  trial：三部の試作（写しの尋問）を動かす。docs/trial-test.html から TRIAL.boot(台本) で使う
//    上に写し（3D：3d/stage.js の STAGE）、下に証言と会話。会話はタップで一行ずつ進む
//    証言の一文ごとに「探る」（自分が問いつめる）・「差しこむ」（記録を写しに差しこんで、食い違いを見せる）
//    （名前は 2026/12/22 に、ゆさぶる → 探る、つきつける → 差しこむ、証言開始 → 出力開始、尋問開始 → 解析開始 に変えた）
//    下の欄には自由に打てる（js/ask.js で拾う）。打っている途中、予測の内なら写しの頭の上に答えが浮かぶ（先読み）
//    記録は2つ並べると推理が生まれる。ほかの写しの証言も、記録として差しこめる（対質）
//    崩すと写しの全身が切りかわって、鮮明になる（目じるしの点 → 荒い光 → 鮮明な光 → 白い人の形 → 人）
//  台本の書き方は js/trial-ando.js の先頭
// =========================================================

var TRIAL = (() => {
  const $ = id => document.getElementById(id);
  const app = () => $("app");
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // 師匠の台詞は、本編と同じく「、」「。」を「, 」「. 」にする（screen.js の shishou）
  const shishou = s => s.replace(/、/g, ", ").replace(/。/g, ". ").trim();
  const handle = () => (localStorage.getItem("uzu-handle") || "").trim() || "you";
  const flashCls = (el, cls, ms) => {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  };

  let D, S, askers;

  // =========================================================
  //  音（柔らかく、低く。高い音・ピコピコは使わない）
  // =========================================================
  const SND = (() => {
    let ac, master, on = localStorage.getItem("uzu-muted") !== "1";
    function start() {
      if (ac) return;
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        return;
      }
      master = ac.createGain();
      master.gain.value = on ? 1 : 0;
      master.connect(ac.destination);
      bgm();
    }
    const now = () => ac.currentTime;
    function env(node, peak, a, d, t0 = now()) {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
      node.connect(g);
      g.connect(master);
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
    // =========================================================
    //  BGM：ゆったりしたジャズっぽいヒップホップ（2026/12/22 nitoka「Sky lady って曲のビートみたいな感じ」「謎解きっぽく」）
    //    曲そのものは使わない。84BPM・はねる16分・柔らかいキック・ブラシのようなスネア・ローズ風の和音・低いベース・レコードのちりちり
    //    和音は短調（Dm9 → B♭maj9 → Gm9 → A7♭9 / Dm9 → Fmaj9 → Em7♭5 → A7♭9♭13）。4小節目の A7♭9 で、謎が残る感じ
    //    高い音は使わない（ハイハットはごく小さく、こもらせる）
    // =========================================================
    let bus, swingOn = true;
    const BPM = 84, SPB = 60 / BPM / 4, SWING = 0.17, LEVEL = 0.55;
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    const SONG = [
      { bass: 38, keys: [53, 57, 60, 64] }, // Dm9
      { bass: 34, keys: [50, 53, 57, 60] }, // B♭maj9
      { bass: 31, keys: [53, 57, 58, 62] }, // Gm9
      { bass: 33, keys: [55, 58, 61, 64] }, // A7♭9
      { bass: 38, keys: [53, 57, 60, 64] }, // Dm9
      { bass: 41, keys: [52, 57, 60, 64] }, // Fmaj9
      { bass: 40, keys: [50, 55, 58, 62] }, // Em7♭5
      { bass: 33, keys: [55, 58, 61, 65] }, // A7♭9♭13
    ];
    // 2小節ごとに、低い鉄琴のような短い節（4小節目と8小節目の A7 で、下がっていく）
    const MOTIF = { 1: [[2, 62], [5, 65], [8, 69], [13, 67]], 3: [[2, 69], [5, 65], [8, 64], [12, 61]], 5: [[3, 64], [6, 60], [10, 57]], 7: [[2, 70], [5, 69], [8, 65], [12, 61]] };
    function bgm() {
      bus = ac.createGain();
      bus.gain.value = 0.0001;
      const warm = lp(3200, 0.5);
      bus.connect(warm);
      warm.connect(master);
      bus.gain.setTargetAtTime(LEVEL, now() + 0.3, 1.2);
      crackle();
      let stepN = 0, t = now() + 0.15;
      const tick = () => {
        while (t < now() + 0.12) {
          const s = stepN % 16, bar = Math.floor(stepN / 16) % SONG.length;
          const tt = t + (swingOn && s % 2 === 1 ? SPB * SWING : 0);
          beat(s, bar, tt);
          stepN++;
          t += SPB;
        }
      };
      setInterval(tick, 25);
    }
    const V = (node, peak, a, d, t0) => {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
      node.connect(g);
      g.connect(bus);
      return g;
    };
    function beat(s, bar, t) {
      const C = SONG[bar], next = SONG[(bar + 1) % SONG.length];
      // キック（柔らかく、低く）
      if (s === 0 || s === 10 || (s === 7 && bar % 2 === 1)) kick(t, s === 0 ? 0.5 : 0.36);
      // スネア（ブラシのような）
      if (s === 4 || s === 12) snare(t, 0.11);
      if (s === 15 && bar % 4 === 3) snare(t, 0.04);
      // ハイハット（ごく小さく）
      if (s % 2 === 0) hat(t, s % 4 === 0 ? 0.012 : 0.02);
      // ベース
      if (s === 0) bass(C.bass, t, SPB * 5.5, 0.3);
      if (s === 6) bass(C.bass, t, SPB * 1.4, 0.18);
      if (s === 10) bass(C.bass + 7, t, SPB * 2.5, 0.2);
      if (s === 14) bass(next.bass + (next.bass > C.bass ? -1 : 1), t, SPB * 1.6, 0.16);
      // 和音（ローズ風）
      if (s === 0) keys(C.keys, t, SPB * 7, 0.05);
      if (s === 7) keys(C.keys, t, SPB * 2, 0.028);
      if (s === 11 && bar % 2 === 0) keys(C.keys, t, SPB * 4, 0.034);
      // 節
      for (const [st, m] of MOTIF[bar] || []) if (st === s) vibe(m, t);
    }
    function kick(t, v) {
      const o = ac.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(95, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      V(o, v, 0.004, 0.34, t);
      o.start(t);
      o.stop(t + 0.42);
    }
    function snare(t, v) {
      const n = noise(0.3), f = ac.createBiquadFilter(), f2 = lp(3600);
      f.type = "bandpass";
      f.frequency.value = 1500;
      f.Q.value = 0.6;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.008, 0.2, t);
      n.start(t);
      const o = ac.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(190, t);
      o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
      V(o, v * 0.6, 0.003, 0.09, t);
      o.start(t);
      o.stop(t + 0.15);
    }
    function hat(t, v) {
      const n = noise(0.08), f = ac.createBiquadFilter(), f2 = lp(7000);
      f.type = "highpass";
      f.frequency.value = 4800;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.002, 0.035, t);
      n.start(t);
    }
    function bass(m, t, dur, v) {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = lp(380, 1.2);
      o.type = "sine";
      o2.type = "triangle";
      o.frequency.value = o2.frequency.value = hz(m);
      o2.detune.value = 4;
      const g2 = ac.createGain();
      g2.gain.value = 0.35;
      o.connect(f);
      o2.connect(g2);
      g2.connect(f);
      V(f, v, 0.02, dur, t);
      o.start(t);
      o2.start(t);
      o.stop(t + dur + 0.1);
      o2.stop(t + dur + 0.1);
    }
    // ローズ風：基音＋2倍音（すぐ消える）＋ゆれ。こもらせる
    function keys(notes, t, dur, v) {
      const f = lp(1500, 0.4);
      const trem = ac.createGain();
      trem.gain.value = 1;
      const lfo = ac.createOscillator(), lg = ac.createGain();
      lfo.frequency.value = 4.2;
      lg.gain.value = 0.18;
      lfo.connect(lg);
      lg.connect(trem.gain);
      lfo.start(t);
      lfo.stop(t + dur + 0.6);
      f.connect(trem);
      V(trem, v, 0.012, dur, t);
      notes.forEach((m, i) => {
        const t0 = t + i * 0.012; // 少しずらして弾く
        const o = ac.createOscillator();
        o.type = "sine";
        o.frequency.value = hz(m);
        o.detune.value = (i % 2 ? 3 : -3);
        o.connect(f);
        o.start(t0);
        o.stop(t + dur + 0.6);
        const h = ac.createOscillator(), hg = ac.createGain();
        h.type = "sine";
        h.frequency.value = hz(m) * 2;
        hg.gain.setValueAtTime(0.35, t0);
        hg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.25);
        h.connect(hg);
        hg.connect(f);
        h.start(t0);
        h.stop(t0 + 0.3);
      });
    }
    // 低い鉄琴のような音（ゆっくり立ち上がって、長く残る）
    function vibe(m, t) {
      const o = ac.createOscillator(), f = lp(1300, 0.5);
      o.type = "sine";
      o.frequency.value = hz(m);
      const o2 = ac.createOscillator(), g2 = ac.createGain();
      o2.type = "sine";
      o2.frequency.value = hz(m) * 4.0;
      g2.gain.value = 0.08;
      o.connect(f);
      o2.connect(g2);
      g2.connect(f);
      V(f, 0.045, 0.03, 1.4, t);
      o.start(t);
      o2.start(t);
      o.stop(t + 1.6);
      o2.stop(t + 1.6);
    }
    // レコードのちりちり（ごく小さく、ずっと）
    function crackle() {
      const len = ac.sampleRate * 4, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.9 : (Math.random() * 2 - 1) * 0.012;
      const s = ac.createBufferSource(), f = lp(3800), g = ac.createGain();
      s.buffer = b;
      s.loop = true;
      g.gain.value = 0.16;
      s.connect(f);
      f.connect(g);
      g.connect(bus);
      s.start();
    }
    // 予測の外・BREAK：BGM を一瞬しぼって、戻す
    function duck(ms, to = 0.03) {
      if (!bus) return;
      const t = now();
      bus.gain.cancelScheduledValues(t);
      bus.gain.setTargetAtTime(to, t, 0.04);
      bus.gain.setTargetAtTime(LEVEL, t + ms / 1000, 0.6);
    }

    const fx = {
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
    return {
      start,
      ctx: () => ac,
      play: k => ac && on && fx[k] && fx[k](),
      duck: (ms, to) => ac && duck(ms, to),
      toggle() {
        on = !on;
        localStorage.setItem("uzu-muted", on ? "0" : "1");
        if (master) master.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.1);
        return on;
      },
      get on() { return on; },
    };
  })();

  // =========================================================
  //  声：写しの台詞だけを読む
  //    VOICEVOX で前もって作った声（docs/voice/trial。tools/voice/trial.mjs）があれば、それを鳴らす
  //      写しの段ごとに作ってある：0 は抑揚なしの棒読み（AI）→ 4 で感情の型。段が低いほど、声もこもらせる
  //      （2026/12/22 nitoka「声も段階的に人間っぽく抑揚つけたりできる？」）
  //    ない写しは、端末の読み上げ（Web Speech）。写しごとに高さと速さを変える（台本の minds.*.voice）
  // =========================================================
  const fnv = s => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
  };
  const VV = (() => {
    const list = window.TRIAL_VOICE?.lines || {};
    const cache = new Map();
    let src = null, gen = 0;
    // 段が低いほど、こもった機械の声（低い帯だけ通す）。柔らかく、鋭くしない
    const TONE = [
      { lo: 260, hi: 3000 },
      { lo: 200, hi: 4200 },
      { lo: 120, hi: 6500 },
      { lo: 70, hi: 10000 },
      { lo: 50, hi: 14000 },
    ];
    async function buffer(url) {
      if (!cache.has(url)) {
        cache.set(url, fetch(url).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then(b => new Promise((res, rej) => SND.ctx().decodeAudioData(b, res, rej))));
      }
      return cache.get(url);
    }
    // 段 n にいちばん近い（n 以下を優先）作ってある段
    const near = (have, n) => have.filter(x => x <= n).at(-1) ?? have[0];
    return {
      has: mind => !!list[mind],
      credit: window.TRIAL_VOICE?.credit || "",
      async play(mind, text, n, slow) {
        const ac = SND.ctx();
        this.stop();
        const have = list[mind]?.[fnv(text.replace(/[「」]/g, "").trim())];
        // 作っていない台詞・段（確かめ用。tools/voice/trial.mjs で作り直す）
        if (!have || !have.includes(n)) (window.__vvMiss ||= []).push(`${mind} ${n} ${text}${have ? ` (あるのは ${have})` : ""}`);
        if (!ac || !have) return;
        const st = near(have, n), my = ++gen;
        let buf;
        try { buf = await buffer(`voice/trial/${mind}_${fnv(text.replace(/[「」]/g, "").trim())}_${st}.mp3`); } catch { return; }
        if (my !== gen) return;
        const s = ac.createBufferSource();
        s.buffer = buf;
        s.playbackRate.value = slow ? 0.92 : 1;
        const hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), g = ac.createGain();
        hp.type = "highpass"; hp.frequency.value = TONE[n].lo;
        lp.type = "lowpass"; lp.frequency.value = TONE[n].hi;
        g.gain.value = 0.95;
        s.connect(hp).connect(lp).connect(g).connect(ac.destination);
        s.start();
        SND.duck((buf.duration / s.playbackRate.value) * 1000, 0.3);
        src = s;
      },
      preload(mind, text, n) {
        const have = list[mind]?.[fnv(text.replace(/[「」]/g, "").trim())];
        if (have && SND.ctx()) buffer(`voice/trial/${mind}_${fnv(text.replace(/[「」]/g, "").trim())}_${near(have, n)}.mp3`).catch(() => {});
      },
      stop() { gen++; try { src?.stop(); } catch {} src = null; },
    };
  })();
  const VOICE = (() => {
    const synth = window.speechSynthesis;
    let on = localStorage.getItem("uzu-voice") !== "0", voices = [];
    const load = () => (voices = (synth?.getVoices() || []).filter(v => /^ja/i.test(v.lang)));
    if (synth) { load(); synth.addEventListener?.("voiceschanged", load); }
    const pickVoice = sex => {
      const f = /kyoko|haruka|ayumi|nanami|o-ren|sayaka|mizuki|female|女性/i, m = /otoya|ichiro|keita|hattori|daichi|male|男性/i;
      return voices.find(v => (sex === "m" ? m : f).test(v.name) && !(sex === "m" ? f : m).test(v.name)) || voices[0] || null;
    };
    return {
      ok: !!synth || !!window.TRIAL_VOICE,
      get on() { return on && (!!synth || !!window.TRIAL_VOICE); },
      // iPhone は、最初にタップしたときに一度鳴らしておかないと、あとで読めない
      unlock() { if (synth) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synth.speak(u); } },
      speak(text, v = {}, slow, mind) {
        if (!on) return;
        // VOICEVOX の声がある写しは、そちらだけ（ない台詞は、声なし。端末の声と混ぜない）
        if (mind && VV.has(mind.id)) { synth?.cancel(); return VV.play(mind.id, text, S.human[mind.id] || 0, slow); }
        VV.stop();
        if (!synth) return;
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text.replace(/[「」]/g, ""));
        u.lang = "ja-JP";
        const voice = pickVoice(v.sex);
        if (voice) u.voice = voice;
        u.pitch = v.pitch ?? 1;
        u.rate = (v.rate ?? 1) * (slow ? 0.8 : 1);
        u.volume = 0.9;
        synth.speak(u);
      },
      stop() { synth?.cancel(); VV.stop(); },
      toggle() { on = !on; localStorage.setItem("uzu-voice", on ? "1" : "0"); if (!on) { synth?.cancel(); VV.stop(); } return on; },
    };
  })();

  // =========================================================
  //  会話（下の箱に一行ずつ。タップで進む）
  // =========================================================
  let tapWaiter = null, typing = null;
  function tap() {
    if (typing) return typing(); // 打っている途中なら、最後まで出す
    if (tapWaiter) { const t = tapWaiter; tapWaiter = null; t(); }
  }
  function speakerOf(tag) {
    if (tag === "師") return { cls: "shi", who: "師匠 ◉ 通話", text: shishou };
    if (tag === "我") return { cls: "me", who: handle(), text: s => s };
    if (tag === "*") return { cls: "sys", who: "SYSTEM", text: s => s };
    const m = Object.values(D.minds).find(x => x.short === tag);
    return { cls: "it", who: m ? `${m.name}（写し）` : tag, text: s => s, mind: m };
  }
  async function say(lines, opt = {}) {
    for (const raw of lines) {
      const i = raw.indexOf(":");
      const tag = raw.slice(0, i), sp = speakerOf(tag), text = sp.text(raw.slice(i + 1));
      await line(sp, text, { ...opt, auto: tag === "*" });
    }
  }
  async function line(sp, text, opt = {}) {
    const box = $("dialog");
    box.className = `${sp.cls} ${opt.cls || ""}`;
    $("dlWho").textContent = opt.target ? `${sp.who} ── 証言中` : sp.who;
    const el = opt.target || $("dlText");
    if (opt.target) $("dlText").textContent = "";
    el.textContent = "";
    S.backlog.push({ cls: sp.cls, who: sp.who, text });
    // 写しの台詞は、声でも読む（ほかの人の台詞に移ったら止める）
    if (sp.cls === "it") VOICE.speak(text, sp.mind?.voice, opt.cls === "blind", sp.mind);
    else VOICE.stop();
    // 一文字ずつ
    await new Promise(res => {
      let n = 0;
      const step = opt.cls === "blind" ? 70 : opt.target ? 34 : sp.cls === "sys" ? 12 : 26;
      const id = setInterval(() => {
        n++;
        el.textContent = text.slice(0, n);
        if (n >= text.length) finish();
      }, step);
      function finish() {
        clearInterval(id);
        el.textContent = text;
        typing = null;
        res();
      }
      typing = finish;
    });
    if (opt.auto) return void (await wait(700));
    box.classList.add("wait");
    await new Promise(res => (tapWaiter = res));
    box.classList.remove("wait");
  }

  // ---------------- 小さな知らせ（流れを止めない） ----------------
  function toast(kind, label, text) {
    const t = document.createElement("div");
    t.className = `toast ${kind}`;
    t.innerHTML = `<b>${esc(label)}</b>${esc(text)}`;
    $("toasts").appendChild(t);
    setTimeout(() => t.remove(), 3300);
  }
  function stamp(main, sub, kind) {
    const s = $("stamp");
    $("stampMain").textContent = main;
    $("stampSub").textContent = sub || "";
    s.className = kind || "";
    void s.offsetWidth;
    s.classList.add("on");
  }
  const flash = kind => flashCls($("flash"), kind, 1400);

  // =========================================================
  //  動き（台本の act）
  // =========================================================
  async function run(acts = []) {
    for (const a of acts) {
      if (a.say) await say(a.say);
      if (a.add) for (const id of a.add) addRecord(id);
      if (a.unmemo) S.memo = S.memo.filter(m => !a.unmemo.includes(m.text));
      if (a.memo) for (const row of a.memo) addMemo(row);
      if (a.human) await setHuman(...a.human);
      if (a.test) { S.test[a.test[0]] = a.test[1]; S.sel[a.test[0]] = 0; }
      if (a.unlock) { S.unlocked.add(a.unlock); S.fresh = a.unlock; }
      if (a.go) await go(a.go);
      if (a.mood) STAGE.mood(a.mood);
      if (a.scan) await scan(a.scan);
      if (a.end) await ending();
      render();
    }
    await recite();
  }

  // 証言：はじめに写しが頭から読む（出力開始）→ 読み終わったら尋問（探る・差しこむ）
  async function recite(again) {
    if (!S.cur || S.ended || S.reciting) return;
    const tid = curTestId(), k = `${S.cur}:${tid}`;
    if (!again && S.recited.has(k)) return;
    S.recited.add(k);
    const t = curTest(), sp = speakerOf(curMind().short);
    S.reciting = true;
    app().classList.add("reciting");
    SND.play("extract");
    stamp("出力開始", "OUTPUT", "test");
    S.sel[S.cur] = 0;
    render();
    $("tsLine").textContent = "";
    await wait(1500);
    for (let i = 0; i < t.lines.length; i++) {
      S.sel[S.cur] = i;
      render();
      await line(sp, `「${t.lines[i].t}」`, { target: $("tsLine"), cls: "recite" });
    }
    S.sel[S.cur] = 0;
    S.reciting = false;
    app().classList.remove("reciting");
    $("dialog").className = "";
    $("dlWho").textContent = "";
    $("dlText").textContent = "";
    render();
    if (again) return;
    SND.play("show");
    stamp("解析開始", "ANALYZE", "cross");
    await wait(1300);
    if (!S.crossed && D.crossFirst) await say(D.crossFirst);
    S.crossed = true;
  }
  function addRecord(id) {
    if (S.have.has(id)) return;
    S.have.add(id);
    S.freshRec.add(id);
    const r = D.records[id];
    toast(r.kind === "idea" ? "idea" : "", r.kind === "idea" ? "推理" : r.kind === "say" ? "証言" : "記録", r.name);
    flashCls($("aRec"), "ping", 1000);
    SND.play("add");
  }
  function addMemo(row) {
    if (S.memo.some(m => m.text === row.text)) return;
    S.memo.push(row);
    toast("memo", "メモ", (row.t === "?" ? "" : row.t + " ") + row.text);
    flashCls($("aMemo"), "ping", 1000);
  }
  async function scan(what) {
    const sp = speakerOf("*");
    await line(sp, `search subjects.mind --memory "${what}"`, { auto: true });
    await line(sp, `[▮▮▮▮▮▮▮▮] 照合中……`, { auto: true });
  }
  async function setHuman(id, n) {
    if ((S.human[id] || 0) >= n) return;
    S.human[id] = n;
    if (id !== S.cur) return;
    STAGE.human(n);
    SND.play("human");
    render(n);
    toast("idea", "解像度", ["", "荒い光の人形", "鮮明な光", "白い人の形", "人"][n]);
    await wait(900);
  }
  async function go(id, first) {
    if (S.cur === id && !first) return;
    S.cur = id;
    const m = D.minds[id];
    app().classList.toggle("crude", !!m.crude);
    render();
    SND.play("extract");
    const p = STAGE.show(id, { motions: m.motions, crude: m.crude, human: m.figure, fast: S.entered.has(id), n: S.human[id] || 0 });
    await line(speakerOf("*"), `extract subjects.mind --id ${m.code}`, { auto: true });
    await p;
    if (!S.entered.has(id)) {
      S.entered.add(id);
      if (m.enter) await say(m.enter);
    }
  }

  // =========================================================
  //  証言：探る・差しこむ
  // =========================================================
  const curMind = () => D.minds[S.cur];
  const curTestId = () => S.test[S.cur];
  const curTest = () => curMind().tests[curTestId()];
  const curLine = () => curTest().lines[S.sel[S.cur] || 0];
  const key = (tid, i) => `${S.cur}:${tid}:${i}`;
  const lock = on => { S.busy = on; app().classList.toggle("busy", on); if (on) hidePredict(); };

  async function press() {
    if (S.busy) return;
    lock(true);
    clearChips();
    const ln = curLine();
    flash("orange");
    SND.play("press");
    await say([`我:${ln.ask || pick(D.mePress)}`]);
    STAGE.mood("press");
    bumpStress(62);
    S.count.press++;
    await say(ln.press || [`${curMind().short}:……。`]);
    if (ln.pressAct) await run(ln.pressAct);
    lock(false);
    render();
  }
  const pick = arr => arr[(S.count.press + S.count.show + S.count.ask) % arr.length];

  async function present(recId) {
    if (S.busy) return;
    closeSheet();
    lock(true);
    clearChips();
    S.count.show++;
    const tid = curTestId(), idx = S.sel[S.cur] || 0, ln = curLine();
    let res = ln.show?.[recId];
    if (typeof res === "string") res = D.shows[res];
    // カットイン
    $("ciName").textContent = D.records[recId].name;
    $("ciWho").textContent = handle();
    flashCls($("cutin"), "on", 1200);
    SND.play("show");
    STAGE.mood("show");
    await wait(1050);
    await say([`我:${res?.me || pick(D.meShow)}`]);
    if (res) {
      if (res.brk) {
        flash("white");
        SND.play("break");
        STAGE.mood("break");
        SND.duck(1400, 0.06);
        bumpStress(99);
        setTimeout(() => (stressGoal = 8), 1600);
        stamp("BREAK", "", "break");
        flashCls(app(), "tear", 700);
        await wait(1100);
      }
      await run(res.act);
      if (res.brk && !S.broke.has(key(tid, idx))) {
        S.broke.add(key(tid, idx));
        render();
        await checkDone(tid);
      }
    } else { stressGoal = 6; await miss(tid); }
    lock(false);
    render();
  }
  async function miss(tid) {
    S.trace = Math.min(100, S.trace + 10);
    flash("red");
    flashCls(app(), "shake", 420);
    flashCls($("traceBox"), "bump", 520);
    SND.play("miss");
    render();
    const m = curMind();
    S.wrong[tid] = (S.wrong[tid] || 0) + 1;
    const n = S.wrong[tid];
    await say([m.miss[(n - 1) % m.miss.length], D.miss[(n - 1) % D.miss.length]]);
    if (S.trace >= 100) return gameover();
    // 3回目・5回目に、本当のヒント（同じことは二度言わない）
    const hint = curTest().hint, k = { 3: 0, 5: 1 }[n];
    if (hint && k !== undefined && hint[k]) await say([hint[k]]);
  }
  async function checkDone(tid) {
    const t = curMind().tests[tid];
    const need = t.need || [];
    if (!need.length) return;
    const ok = need[0] === "any" ? need.slice(1).some(i => S.broke.has(key(tid, i))) : need.every(i => S.broke.has(key(tid, i)));
    if (ok && !S.doneTests.has(`${S.cur}:${tid}`)) {
      S.doneTests.add(`${S.cur}:${tid}`);
      await run(t.done);
    }
  }

  // =========================================================
  //  自由入力（自分の言葉で聞く）
  // =========================================================
  function asker() {
    const k = `${S.cur}:${curTestId()}`;
    if (!askers[k]) {
      const A = curMind().ask, tid = curTestId();
      askers[k] = ASK.create({ ...A, intents: A.intents.filter(it => !it.at || it.at.includes(tid)) });
    }
    return askers[k];
  }
  const answerOf = it => {
    let a = it.answer;
    if (a && !Array.isArray(a) && typeof a === "object") a = a[curTestId()] ?? a._;
    return Array.isArray(a) ? a : [a];
  };
  async function ask(text) {
    text = text.trim();
    if (S.busy || !text) return;
    lock(true);
    clearChips();
    S.count.ask++;
    await say([`我:${text}`]);
    const r = asker().ask(text);
    const m = curMind();
    if (r.type === "hit") {
      const it = r.intent;
      const miss_ = m.crude && it.ghost && it.ghost !== answerOf(it)[0] && !it.blind;
      if (it.blind) {
        S.count.blind++;
        showPredict("─ NO DATA ─", "none");
        app().classList.add("blindfx");
        flash("inv");
        SND.play("blind");
        STAGE.mood("blind");
        SND.duck(2200, 0.004);
        bumpStress(99);
        stamp("BLIND//SPOT", "予測の外", "blind");
        await wait(1500);
        app().classList.remove("blindfx");
        hidePredict();
      } else if (miss_) {
        // 作りの雑な写し：先読みと、本当の答えがずれる
        showPredict(it.ghost, "crude");
        await wait(900);
        hidePredict();
      }
      if (it.lie) { STAGE.mood("lie"); flashCls(app(), "lie", 700); bumpStress(84); }
      else if (!it.blind) bumpStress(30);
      for (const x of answerOf(it)) await line(speakerOf(m.short), x, { cls: it.blind ? "blind" : it.lie ? "lie" : "" });
      if (miss_) await say(["*:先読み、不一致"]);
      const once = `${S.cur}:${curTestId()}:${it.id}`;
      (S.askedIds ||= new Set()).add(once);
      if (it.act && !S.asked.has(once)) {
        S.asked.add(once);
        await run(it.act);
      }
    } else {
      // 通じなかった：写しは聞き返すだけ（関係ない答えは返さない）。2回続いたら師匠が口を出す
      S.idle[S.cur] = (S.idle[S.cur] || 0) + 1;
      S.lost = (S.lost || 0) + 1;
      const idle = m.ask.idle;
      await say([`${m.short}:${idle[(S.idle[S.cur] - 1) % idle.length]}`]);
      if (S.lost >= 2 && D.askLost) {
        S.lostTalk = (S.lostTalk || 0) + 1;
        await say(D.askLost[(S.lostTalk - 1) % D.askLost.length]);
        S.lost = 0;
      }
      if (r.type === "maybe" && r.options?.length) showChips(r.options, "もしかして");
      else showChips(askable(), "聞けそうなこと");
    }
    if (r.type === "hit") S.lost = 0;
    lock(false);
    render();
  }
  // 今の証言で聞けること（自分で思いつく決め手は出さない。聞いたことは後ろへ）
  function askable() {
    const A = curMind().ask, tid = curTestId();
    const ok = A.intents.filter(it => !it.hidden && it.id !== "greet" && (!it.at || it.at.includes(tid)));
    const asked = it => S.asked.has(`${S.cur}:${tid}:${it.id}`) || S.askedIds?.has(`${S.cur}:${tid}:${it.id}`);
    const order = A.suggest || [];
    return ok.sort((a, b) => asked(a) - asked(b) || (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99)).slice(0, 4);
  }
  function showChips(opts, head) {
    const c = $("chips");
    c.dataset.k = head;
    c.innerHTML = `<span>${head}</span>`;
    for (const it of opts) {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<i>${esc(it.label)}</i>`;
      b.onmousedown = e => e.preventDefault(); // 入力欄のフォーカスを外さない
      b.onclick = () => { $("q").value = ""; ask(it.label); };
      c.appendChild(b);
    }
  }
  const clearChips = () => { $("chips").innerHTML = ""; $("chips").dataset.k = ""; };

  // ---------------- 先読み（打っている途中で、頭の上に浮かぶ） ----------------
  let ghostT, predictOn = false;
  function onType() {
    clearTimeout(ghostT);
    ghostT = setTimeout(() => {
      const v = $("q").value;
      if (!v.trim() || S.busy) return hidePredict();
      const r = asker().peek(v);
      if (r.type !== "hit" || r.intent.blind) return hidePredict();
      const it = r.intent, m = curMind();
      showPredict(m.crude && it.ghost ? it.ghost : answerOf(it)[0], m.crude ? "crude" : "");
    }, 200);
  }
  function showPredict(text, kind) {
    const p = $("predict");
    $("prText").textContent = kind === "none" ? text : `「${text}」`;
    p.className = `on ${kind || ""}`;
    predictOn = true;
  }
  function hidePredict() {
    $("predict").className = "";
    predictOn = false;
  }
  // 緊張：うそ・問いつめで跳ねて、ゆっくり戻る（予測の外では振り切れる）
  let stress = 12, stressGoal = 12, lastT = performance.now();
  const bumpStress = v => (stressGoal = Math.min(99, Math.max(stressGoal, v)));
  // 頭の位置に合わせて動かす
  function follow() {
    const now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    const base = S?.cur && curMind().crude ? 28 : 12;
    stressGoal += (base - stressGoal) * (1 - Math.pow(0.55, dt));
    stress += (stressGoal - stress) * (1 - Math.pow(0.002, dt));
    const shown = Math.round(stress + (stress > 70 ? Math.sin(now / 37) * 4 : 0));
    $("stressBar").style.height = `${Math.max(2, Math.min(100, shown))}%`;
    $("stressN").textContent = Math.max(0, Math.min(99, shown));
    $("stress").classList.toggle("hi", stress > 60);
    if (predictOn && window.STAGE) {
      const h = STAGE.headScreen();
      if (h) {
        const p = $("predict");
        p.style.left = `${Math.max(90, Math.min(app().clientWidth - 90, h.x))}px`;
        p.style.top = `${Math.max(156, h.y - 8)}px`;
      }
    }
    requestAnimationFrame(follow);
  }

  // =========================================================
  //  記録（見る・差しこむ・並べる）とメモ
  // =========================================================
  function openSheet(mode) {
    S.mode = mode;
    S.pick = [];
    S.target = null;
    renderSheet();
    $("sheet").classList.add("on");
    hidePredict();
  }
  function closeSheet() {
    $("sheet").classList.remove("on");
    S.mode = null;
  }
  function renderSheet() {
    const sh = $("sheet");
    sh.className = `on ${S.mode}`;
    $("shTitle").textContent = { show: "差しこむ", rec: "記録", combine: "並べる", memo: "メモ" }[S.mode];
    const tabs = S.mode === "memo" || S.mode === "show" ? [] : [["rec", "一覧"], ["combine", "並べる"]];
    $("shTabs").innerHTML = tabs.map(([k, l]) => `<button type="button" data-k="${k}" class="${S.mode === k ? "on" : ""}">${l}</button>`).join("");
    $("shTabs").querySelectorAll("button").forEach(b => (b.onclick = () => { S.mode = b.dataset.k; S.pick = []; renderSheet(); }));
    const body = $("shBody");
    if (S.mode === "memo") {
      const ord = t => (t === "?" ? 99 : (([h, m]) => (h < 12 ? h + 24 : h) + m / 60)(t.split(":").map(Number)));
      const rows = [...S.memo].sort((a, b) => ord(a.t) - ord(b.t));
      body.innerHTML = `<div class="grp">あの夜の時系列</div><div class="tl">${rows
        .map(r => `<div class="tl-row${r.t === "?" || r.text.includes("？") ? " q" : ""}"><b>${r.t === "?" ? "？" : esc(r.t)}</b>${esc(r.text)}</div>`)
        .join("")}</div>`;
      return;
    }
    const kinds = [["ev", "記録"], ["say", "証言"], ["idea", "推理"]];
    body.innerHTML = kinds
      .map(([k, label]) => {
        const ids = [...S.have].filter(id => D.records[id].kind === k);
        if (!ids.length) return "";
        return (
          `<div class="grp">${label}</div>` +
          ids
            .map(id => {
              const sel = S.mode === "show" ? S.target === id : S.pick.includes(id);
              return `<button type="button" class="card ${k}${sel ? " pick" : ""}${S.mode === "show" ? " show" : ""}${S.freshRec.has(id) ? " fresh" : ""}" data-id="${id}"><b>${esc(D.records[id].name)}</b><span>${esc(D.records[id].text)}</span></button>`;
            })
            .join("")
        );
      })
      .join("");
    S.freshRec.clear();
    body.querySelectorAll(".card").forEach(b => (b.onclick = () => tapCard(b.dataset.id)));
    // 並べる：上の2つの枠
    const slots = $("tray").querySelectorAll(".slot");
    slots.forEach((s, i) => (s.textContent = S.pick[i] ? D.records[S.pick[i]].name : ""));
    $("trayGo").disabled = S.pick.length < 2;
    // 差しこむ：下の決定
    if (S.mode === "show") {
      $("shFoot").innerHTML = `<div class="to">→ 「<b>${esc(curLine().t)}</b>」に</div><button type="button" id="doShow" ${S.target ? "" : "disabled"}>差しこむ</button>`;
      $("doShow").onclick = () => S.target && present(S.target);
    }
  }
  function tapCard(id) {
    if (S.mode === "show") S.target = S.target === id ? null : id;
    else if (S.mode === "combine") {
      if (S.pick.includes(id)) S.pick = S.pick.filter(x => x !== id);
      else S.pick = [...S.pick, id].slice(-2);
    } else return;
    renderSheet();
  }
  async function combine() {
    if (S.pick.length < 2 || S.busy) return;
    const [a, b] = S.pick;
    closeSheet();
    lock(true);
    clearChips();
    await say([`我:${D.records[a].name}と、${D.records[b].name}。……並べると。`]);
    const c = D.combos.find(c => (c.a === a && c.b === b) || (c.a === b && c.b === a));
    if (c && !S.have.has(c.make)) {
      await say(c.say);
      flash("white");
      addRecord(c.make);
      stamp("推理", D.records[c.make].name.replace("推理：", ""), "");
      await wait(1200);
    } else if (c) await say(D.combineDone || ["師:それ、もう並べた。"]);
    else await say(D.combineNo || ["師:……つながらないな。"]);
    lock(false);
    render();
  }

  // =========================================================
  //  おわり
  // =========================================================
  async function ending() {
    S.ended = true;
    STAGE.mood("final");
    await run(D.ending);
    const left = S.memo.filter(m => m.text.includes("？")).map(m => m.text);
    if (!S.have.has("t_stairs")) left.push("航は、会社に戻ったとき何を見た？（まだ聞いていない）");
    const el = document.createElement("div");
    el.id = "end";
    el.innerHTML = `<div class="en-in"><div class="k">EPISODE CLEAR</div><h2>安藤の一話</h2><div class="ok">安藤 樹里の疑いは、晴れた。</div>
      <div class="left">まだ合わないこと</div><ul>${left.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
      <div class="stat"><span>逆探知 <b>${S.trace}%</b></span><span>聞いた数 <b>${S.count.ask}</b></span><span>予測の外 <b>${S.count.blind}</b></span></div>
      <button type="button" id="again">もう一度</button></div>`;
    app().appendChild(el);
    $("again").onclick = () => restart();
  }
  async function gameover() {
    S.ended = true;
    await say(["*:逆探知 100% ── 回線を切断", "師:……ちっ、捕まったか。回線を切るぞ。", "師:欲張りすぎだ。……次は、もう少しうまく逃げろ。"]);
    const el = document.createElement("div");
    el.id = "end";
    el.className = "over";
    el.innerHTML = `<div class="en-in"><div class="k">CONNECTION LOST</div><h2>回線が切れた</h2><button type="button" id="again">最初から</button></div>`;
    app().appendChild(el);
    $("again").onclick = () => restart();
  }

  // =========================================================
  //  画面
  // =========================================================
  function render(justHuman) {
    if (!S || !S.cur) return;
    const m = curMind();
    $("minds").innerHTML = Object.entries(D.minds)
      .filter(([id, x]) => !x.locked || S.unlocked.has(id))
      .map(([id, x]) => `<button type="button" data-id="${id}" class="${id === S.cur ? "on" : ""}${S.fresh === id && id !== S.cur ? " new" : ""}"><i></i>${esc(x.name)}</button>`)
      .join("");
    $("minds").querySelectorAll("button").forEach(b => (b.onclick = () => switchMind(b.dataset.id)));
    $("trace").style.width = `${S.trace}%`;
    $("traceN").textContent = `${S.trace}%`;
    $("traceBox").classList.toggle("hot", S.trace >= 70);
    $("addrCode").textContent = m.code;
    $("frTag").textContent = `SUBJECT ${m.code}`;
    $("plCode").textContent = `${m.code} ／ 人格モデル`;
    $("plName").textContent = m.name;
    $("plSync").textContent = m.sync;
    const n = S.human[S.cur] || 0;
    $("plHuman").querySelectorAll("i").forEach((el, i) => {
      el.classList.toggle("on", i < n);
      if (justHuman && i === justHuman - 1) flashCls(el, "just", 1500);
    });
    const t = curTest(), tid = curTestId(), i = S.sel[S.cur] || 0;
    $("tsTitle").textContent = t.title;
    $("tsCount").textContent = `${i + 1} / ${t.lines.length}`;
    const tl = $("tsLine");
    const txt = `「${t.lines[i].t}」`;
    const unheard = !S.reciting && !S.recited.has(`${S.cur}:${tid}`);
    $("testimony").classList.toggle("unheard", unheard);
    if (unheard) tl.textContent = "── 証言前 ──";
    else if (!S.reciting && tl.textContent !== txt) { tl.textContent = txt; flashCls(tl, "swap", 400); }
    tl.classList.toggle("broke", S.broke.has(key(tid, i)));
    $("testimony").classList.toggle("done", S.doneTests.has(`${S.cur}:${tid}`));
    $("tsDots").innerHTML = t.lines.map((_, j) => `<i class="${j === i ? "on" : ""}${S.broke.has(key(tid, j)) ? " x" : ""}"></i>`).join("");
    $("prev").disabled = $("next").disabled = t.lines.length < 2;
    $("recN").textContent = S.have.size;
    $("memoN").textContent = S.memo.length;
    $("ps1").textContent = `${handle()}>`;
    app().classList.toggle("ended", !!S.ended);
  }
  async function switchMind(id) {
    if (S.busy || id === S.cur) return;
    lock(true);
    S.fresh = null;
    await go(id);
    await recite();
    lock(false);
    render();
  }
  function step(d) {
    const t = curTest();
    S.sel[S.cur] = ((S.sel[S.cur] || 0) + d + t.lines.length) % t.lines.length;
    render();
    // 行を選ぶときは、読み上げない（2026/12/22 nitoka「証言の場所を選ぶ時には読み上げいらないです」）
    VOICE.stop();
  }
  function openLog() {
    $("blBody").innerHTML = S.backlog
      .map(b => `<div class="bl-row ${b.cls}">${b.cls === "sys" ? "" : `<i>${esc(b.who)}</i>`}${esc(b.text)}</div>`)
      .join("");
    $("backlog").classList.add("on");
    $("blBody").scrollTop = $("blBody").scrollHeight;
  }

  function bind() {
    $("tsAgain").onclick = async () => { if (S.busy || S.ended) return; lock(true); await recite(true); lock(false); render(); };
    $("prev").onclick = () => step(-1);
    $("next").onclick = () => step(1);
    $("aPress").onclick = press;
    $("aShow").onclick = () => !S.busy && openSheet("show");
    $("aRec").onclick = () => !S.busy && openSheet("rec");
    $("aMemo").onclick = () => !S.busy && openSheet("memo");
    $("shClose").onclick = closeSheet;
    $("sheet").onclick = e => e.target.id === "sheet" && closeSheet();
    $("trayGo").onclick = combine;
    $("tray").querySelectorAll(".slot").forEach((s, i) => (s.onclick = () => { S.pick.splice(i, 1); renderSheet(); }));
    $("prompt").onsubmit = e => {
      e.preventDefault();
      const v = $("q").value;
      $("q").value = "";
      $("q").blur();
      ask(v);
    };
    $("q").oninput = () => { onType(); if ($("q").value.trim()) clearChips(); else if (!S.busy) showChips(askable(), "聞けそうなこと"); };
    $("q").onfocus = () => { if (!S.busy && !$("q").value.trim()) showChips(askable(), "聞けそうなこと"); };
    $("q").onblur = () => setTimeout(() => { hidePredict(); if (!S.busy && $("chips").dataset.k === "聞けそうなこと") clearChips(); }, 180);
    $("dialog").onclick = tap;
    // 上をスライドすると写しが回る。動かさずに離したら、タップ（会話を進める）
    let sx = null, moved = 0, pid = null;
    const st = $("stage");
    st.addEventListener("pointerdown", e => { sx = e.clientX; moved = 0; pid = e.pointerId; st.setPointerCapture?.(pid); });
    st.addEventListener("pointermove", e => {
      if (sx === null || e.pointerId !== pid) return;
      const dx = e.clientX - sx;
      sx = e.clientX;
      moved += Math.abs(dx);
      if (moved > 6) { STAGE.spin?.(dx); $("swipeHint").classList.add("gone"); }
    });
    const up = e => {
      if (sx === null) return;
      if (moved <= 6) tap();
      else STAGE.spin?.(0, true);
      sx = null;
    };
    st.addEventListener("pointerup", up);
    st.addEventListener("pointercancel", up);
    document.addEventListener("keydown", e => {
      if (document.activeElement === $("q")) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(); }
      if (!S.busy && e.key === "ArrowLeft") step(-1);
      if (!S.busy && e.key === "ArrowRight") step(1);
    });
    $("bLog").onclick = openLog;
    $("blClose").onclick = () => $("backlog").classList.remove("on");
    $("backlog").onclick = e => e.target.id === "backlog" && $("backlog").classList.remove("on");
    $("bVoice").classList.toggle("off", !VOICE.on);
    $("bVoice").hidden = !VOICE.ok;
    $("bVoice").onclick = () => $("bVoice").classList.toggle("off", !VOICE.toggle());
    $("bSound").classList.toggle("off", !SND.on);
    $("bSound").onclick = () => $("bSound").classList.toggle("off", !SND.toggle());
    requestAnimationFrame(follow);
  }

  function fresh() {
    askers = {};
    S = {
      cur: null, test: {}, sel: {}, have: new Set(D.have), freshRec: new Set(), broke: new Set(), doneTests: new Set(), human: {}, trace: 0,
      memo: [...D.memo], wrong: {}, idle: {}, unlocked: new Set(), entered: new Set(), asked: new Set(), mode: null, pick: [], target: null,
      busy: false, ended: false, fresh: null, recited: new Set(), reciting: false, crossed: false, backlog: [], count: { press: 0, show: 0, ask: 0, blind: 0 },
    };
    for (const [id, m] of Object.entries(D.minds)) S.test[id] = m.first;
  }
  async function begin() {
    lock(true);
    await go(D.start, true);
    render();
    await say(D.intro);
    await recite();
    lock(false);
    render();
  }
  async function restart() {
    $("end")?.remove();
    fresh();
    await begin();
  }

  // ---------------- 最初の画面 ----------------
  async function boot(data) {
    D = data;
    for (const [id, m] of Object.entries(D.minds)) m.id = id;
    if (VV.credit) $("btCredit").textContent = `音声：${VV.credit}`;
    fresh();
    bind();
    const log = $("btLog"), btn = $("btGo");
    btn.disabled = true;
    const ready = STAGE.init($("stage"));
    for (const l of ["> tor --circuit 3", "  relay ... ok", "> mount subjects.mind", "  52 bones / 2 skins", "> handshake uzu://mind"]) {
      log.textContent += l + "\n";
      await wait(140);
    }
    await ready.catch(e => (log.textContent += `  error: ${e.message}\n`));
    log.textContent += "  ready.";
    btn.disabled = false;
    btn.onclick = async () => {
      SND.start();
      VOICE.unlock();
      $("boot").classList.add("off");
      await begin();
    };
  }

  return { boot };
})();
