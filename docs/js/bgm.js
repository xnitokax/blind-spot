// =========================================================
//  BGM：三部の試作の曲（WebAudio でその場で鳴らす。曲のファイルは使わない）
//    2026/12/22 nitoka「Sky lady って曲のビートみたいな感じ」「謎解きっぽく」
//    2026/12/23 nitoka「音楽は雰囲気に合わせてもっと早いほうがいいかもね。Sky ladyみたいなオシャレさも欲しい」
//      → テンポを上げた3曲。聞きくらべは docs/bgm-test.html（選んだ曲は trial-test.html でも鳴る）
//    どれも：はねる16分・柔らかいキック・ローズ風の和音・低いベース・レコードのちりちり。高い音は使わない
//  使い方：const p = BGM.create(AudioContext, 出口のノード, 曲の名前); p.duck(ms, 量); p.stop();
// =========================================================
var BGM = (() => {
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // 曲。chords：bass（ベースの音）・keys（和音）。pat：16分の何番目で何を鳴らすか
  //   bass の音：r 根音・5 五度・8 一つ上の根音・7 七度・a 次の和音へのつなぎ（半音下から）
  const SONGS = {
    a: {
      name: "夜の街",
      desc: "しっとり、短調のネオソウル。いちばん今に近い",
      bpm: 96,
      swing: 0.15,
      level: 0.55,
      chords: [
        { bass: 36, keys: [51, 55, 58, 62] }, // Cm9
        { bass: 44, keys: [48, 51, 55, 58] }, // A♭maj9
        { bass: 41, keys: [51, 55, 56, 60] }, // Fm9
        { bass: 46, keys: [50, 55, 56, 60] }, // B♭13
        { bass: 39, keys: [50, 53, 55, 58] }, // E♭maj9
        { bass: 44, keys: [48, 50, 51, 55] }, // A♭maj7♯11
        { bass: 38, keys: [48, 50, 53, 56] }, // Dm7♭5
        { bass: 43, keys: [47, 51, 53, 56] }, // G7♭9♭13
      ],
      pat: {
        kick: [[0, 0.5], [7, 0.3], [10, 0.4]],
        snare: [[4, 0.11], [12, 0.11]],
        ghost: [[14, 0.03], [9, 0.025]],
        hat: "8",
        shaker: false,
        bass: [[0, "r", 4.5, 0.3], [6, "r", 1.2, 0.17], [8, "5", 1.5, 0.18], [11, "8", 1.5, 0.15], [14, "a", 1.6, 0.16]],
        keys: [[0, 6, 0.05], [10, 3, 0.03]],
        pluck: [],
        vibe: { 1: [[2, 63], [6, 62], [10, 58]], 3: [[3, 60], [7, 62], [11, 63], [14, 65]], 5: [[2, 62], [6, 58], [10, 55]], 7: [[2, 59], [6, 62], [10, 63], [13, 62]] },
      },
    },
    b: {
      name: "軽やか",
      desc: "明るめの和音に、ローズの裏打ちと、つまびく音。オシャレ寄り",
      bpm: 104,
      swing: 0.13,
      level: 0.62,
      chords: [
        { bass: 41, keys: [52, 55, 57, 60] }, // Fmaj9
        { bass: 40, keys: [50, 55, 59, 62] }, // Em7
        { bass: 38, keys: [53, 57, 60, 64] }, // Dm9
        { bass: 43, keys: [53, 57, 59, 64] }, // G13
        { bass: 46, keys: [50, 53, 57, 60] }, // B♭maj9
        { bass: 45, keys: [49, 55, 60, 64] }, // A7♯9
        { bass: 38, keys: [53, 57, 60, 64] }, // Dm9
        { bass: 36, keys: [53, 58, 62, 65] }, // Gm7/C
      ],
      pat: {
        kick: [[0, 0.48], [8, 0.36], [11, 0.32]],
        snare: [[4, 0.1], [12, 0.1]],
        ghost: [[7, 0.025], [15, 0.03]],
        hat: "16",
        shaker: true,
        bass: [[0, "r", 2.5, 0.28], [3, "8", 0.8, 0.14], [6, "5", 1.6, 0.18], [10, "r", 1.2, 0.17], [12, "7", 1.4, 0.14], [14, "a", 1.5, 0.16]],
        keys: [[2, 1.2, 0.034], [6, 1, 0.026], [10, 1.2, 0.034], [14, 1, 0.024]],
        pluck: [[0, 0], [3, 1], [5, 2], [8, 3], [11, 2]],
        vibe: { 3: [[4, 60], [8, 62], [12, 64]], 7: [[4, 65], [8, 64], [11, 62], [14, 60]] },
      },
    },
    c: {
      name: "駆ける",
      desc: "ベースが刻んで前に進む。緊張感寄り",
      bpm: 112,
      swing: 0.1,
      level: 0.5,
      chords: [
        { bass: 45, keys: [55, 59, 60, 64] }, // Am9
        { bass: 45, keys: [55, 59, 60, 64] }, // Am9
        { bass: 41, keys: [52, 57, 59, 60] }, // Fmaj7♯11
        { bass: 40, keys: [50, 55, 56, 59] }, // E7♯9
        { bass: 45, keys: [55, 59, 60, 64] }, // Am9
        { bass: 38, keys: [53, 57, 60, 64] }, // Dm9
        { bass: 46, keys: [50, 53, 57, 62] }, // B♭maj9
        { bass: 40, keys: [50, 55, 56, 60] }, // E7alt
      ],
      pat: {
        kick: [[0, 0.5], [6, 0.32], [8, 0.4], [14, 0.28]],
        snare: [[4, 0.11], [12, 0.11]],
        ghost: [[10, 0.025], [15, 0.03]],
        hat: "16",
        shaker: false,
        bass: [[0, "r", 1.4, 0.26], [2, "r", 0.8, 0.15], [4, "8", 0.9, 0.14], [6, "r", 1.4, 0.2], [8, "r", 0.8, 0.15], [10, "5", 1.4, 0.17], [12, "8", 0.8, 0.14], [14, "a", 1.4, 0.17]],
        keys: [[0, 12, 0.026], [10, 2, 0.03]],
        pluck: [],
        vibe: { 1: [[2, 64], [6, 67], [10, 64], [14, 60]], 3: [[2, 62], [6, 59], [10, 56]], 5: [[2, 64], [6, 65], [10, 64]], 7: [[2, 62], [6, 60], [10, 56], [14, 59]] },
      },
    },
  };

  function create(ac, out, name) {
    const S = SONGS[name] || SONGS.b;
    const SPB = 60 / S.bpm / 4;
    const now = () => ac.currentTime;
    const bus = ac.createGain();
    bus.gain.value = 0.0001;
    const warm = lp(3400, 0.5);
    bus.connect(warm);
    warm.connect(out);
    bus.gain.setTargetAtTime(S.level, now() + 0.3, 1.2);

    function lp(freq, q = 0.7) {
      const f = ac.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    }
    function noise(sec) {
      const b = ac.createBuffer(1, Math.max(1, ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource();
      s.buffer = b;
      return s;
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
    function kick(t, v) {
      const o = ac.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(98, t);
      o.frequency.exponentialRampToValueAtTime(43, t + 0.12);
      V(o, v, 0.004, 0.3, t);
      o.start(t);
      o.stop(t + 0.38);
    }
    function snare(t, v) {
      const n = noise(0.25), f = ac.createBiquadFilter(), f2 = lp(3800);
      f.type = "bandpass";
      f.frequency.value = 1600;
      f.Q.value = 0.6;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.006, 0.17, t);
      n.start(t);
      const o = ac.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(200, t);
      o.frequency.exponentialRampToValueAtTime(145, t + 0.07);
      V(o, v * 0.55, 0.003, 0.08, t);
      o.start(t);
      o.stop(t + 0.14);
    }
    function hat(t, v) {
      const n = noise(0.06), f = ac.createBiquadFilter(), f2 = lp(6500);
      f.type = "highpass";
      f.frequency.value = 4500;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.002, 0.03, t);
      n.start(t);
    }
    function shaker(t, v) {
      const n = noise(0.1), f = ac.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 2600;
      f.Q.value = 1.1;
      n.connect(f);
      V(f, v, 0.025, 0.05, t);
      n.start(t);
    }
    // ベース：サイン＋三角（こもらせる）。次の音へ少しすべる
    function bass(m, t, dur, v) {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = lp(420, 1.1), g2 = ac.createGain();
      o.type = "sine";
      o2.type = "triangle";
      o.frequency.setValueAtTime(hz(m) * 0.985, t);
      o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.03);
      o2.frequency.value = hz(m);
      o2.detune.value = 4;
      g2.gain.value = 0.32;
      o.connect(f);
      o2.connect(g2);
      g2.connect(f);
      V(f, v, 0.015, dur, t);
      o.start(t);
      o2.start(t);
      o.stop(t + dur + 0.1);
      o2.stop(t + dur + 0.1);
    }
    // ローズ風：基音＋すぐ消える2倍音＋ゆれ
    function keys(notes, t, dur, v) {
      const f = lp(1600, 0.4), trem = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
      trem.gain.value = 1;
      lfo.frequency.value = 4.4;
      lg.gain.value = 0.16;
      lfo.connect(lg);
      lg.connect(trem.gain);
      lfo.start(t);
      lfo.stop(t + dur + 0.5);
      f.connect(trem);
      V(trem, v, 0.01, dur, t);
      notes.forEach((m, i) => {
        const t0 = t + i * 0.01;
        const o = ac.createOscillator();
        o.type = "sine";
        o.frequency.value = hz(m);
        o.detune.value = i % 2 ? 3 : -3;
        o.connect(f);
        o.start(t0);
        o.stop(t + dur + 0.5);
        const h = ac.createOscillator(), hg = ac.createGain();
        h.type = "sine";
        h.frequency.value = hz(m) * 2;
        hg.gain.setValueAtTime(0.32, t0);
        hg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        h.connect(hg);
        hg.connect(f);
        h.start(t0);
        h.stop(t0 + 0.26);
      });
    }
    // つまびく音（ギターの消音弾きのような、短く丸い音）
    function pluck(m, t, v) {
      const o = ac.createOscillator(), f = lp(1400, 1.4);
      o.type = "triangle";
      o.frequency.value = hz(m);
      f.frequency.setValueAtTime(1800, t);
      f.frequency.exponentialRampToValueAtTime(500, t + 0.18);
      o.connect(f);
      V(f, v, 0.004, 0.22, t);
      o.start(t);
      o.stop(t + 0.3);
    }
    // 低い鉄琴（ゆっくり立ち上がって、長く残る）
    function vibe(m, t) {
      const o = ac.createOscillator(), f = lp(1300, 0.5), o2 = ac.createOscillator(), g2 = ac.createGain();
      o.type = "sine";
      o.frequency.value = hz(m);
      o2.type = "sine";
      o2.frequency.value = hz(m) * 4;
      g2.gain.value = 0.07;
      o.connect(f);
      o2.connect(g2);
      g2.connect(f);
      V(f, 0.042, 0.025, 1.2, t);
      o.start(t);
      o2.start(t);
      o.stop(t + 1.4);
      o2.stop(t + 1.4);
    }
    function crackle() {
      const len = ac.sampleRate * 4, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.9 : (Math.random() * 2 - 1) * 0.012;
      const s = ac.createBufferSource(), f = lp(3800), g = ac.createGain();
      s.buffer = b;
      s.loop = true;
      g.gain.value = 0.15;
      s.connect(f);
      f.connect(g);
      g.connect(bus);
      s.start();
      return s;
    }
    const noteOf = (spec, C, next) =>
      ({ r: C.bass, 5: C.bass + 7, 8: C.bass + 12, 7: C.bass + 10, a: next.bass + (next.bass > C.bass ? -1 : 1) })[spec] ?? C.bass;

    function step(s, bar, t) {
      const P = S.pat, C = S.chords[bar], next = S.chords[(bar + 1) % S.chords.length];
      for (const [k, v] of P.kick) if (k === s) kick(t, v);
      for (const [k, v] of P.snare) if (k === s) snare(t, v);
      for (const [k, v] of P.ghost) if (k === s) snare(t, v);
      if (P.hat === "8" && s % 2 === 0) hat(t, s % 4 === 0 ? 0.01 : 0.018);
      if (P.hat === "16") hat(t, s % 4 === 2 ? 0.02 : s % 2 ? 0.007 : 0.011);
      if (P.shaker && s % 2 === 1) shaker(t, 0.012);
      for (const [k, spec, len, v] of P.bass) if (k === s) bass(noteOf(spec, C, next), t, SPB * len, v);
      for (const [k, len, v] of P.keys) if (k === s) keys(C.keys, t, SPB * len, v);
      for (const [k, i] of P.pluck) if (k === s) pluck(C.keys[i % C.keys.length], t, 0.05);
      for (const [k, m] of P.vibe[bar] || []) if (k === s) vibe(m, t);
    }

    const ck = crackle();
    let n = 0, t = now() + 0.15;
    const timer = setInterval(() => {
      while (t < now() + 0.12) {
        const s = n % 16, bar = Math.floor(n / 16) % S.chords.length;
        step(s, bar, t + (s % 2 === 1 ? SPB * S.swing : 0));
        n++;
        t += SPB;
      }
    }, 25);

    return {
      name: S.name,
      duck(ms, to = 0.03) {
        const t0 = now();
        bus.gain.cancelScheduledValues(t0);
        bus.gain.setTargetAtTime(to, t0, 0.04);
        bus.gain.setTargetAtTime(S.level, t0 + ms / 1000, 0.6);
      },
      stop() {
        clearInterval(timer);
        const t0 = now();
        bus.gain.cancelScheduledValues(t0);
        bus.gain.setTargetAtTime(0.0001, t0, 0.15);
        setTimeout(() => { try { ck.stop(); } catch {} bus.disconnect(); }, 900);
      },
    };
  }

  return { SONGS, create, pick: () => localStorage.getItem("trial-bgm") || "b" };
})();
