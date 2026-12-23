// =========================================================
//  BGM：三部の試作の曲（WebAudio でその場で鳴らす。曲のファイルは使わない）
//    2026/12/22 nitoka「Sky lady って曲のビートみたいな感じ」「謎解きっぽく」
//    2026/12/23 nitoka「音楽は雰囲気に合わせてもっと早いほうがいいかもね。Sky ladyみたいなオシャレさも欲しい」
//    2026/12/23 nitoka「音楽後ろのざらざら要らないと思う。後、Sky ladyがいいの！！！聞いた？ラップのビートだよ？」
//      → Sweet William「Sky Lady」（2016『Arte Frasco』。96BPM・A♯マイナー。Jeff Lorber Fusion「Magic Lady」のローズをループした、ラップのビート）
//        に寄せて作り直した。曲そのもの・ネタの音は使わない。同じ作り方（ローズのループ＋ブームバップの太い太鼓）のオリジナル
//      → レコードのちりちり（ざらざら）はやめた
//      nitoka が送ってくれた動画は「Sky Lady by da dee mix」（DA-Dee-MiX：インストのヒップホップのバンド。生演奏の Sky Lady）
//        → 打ちこみっぽさを減らし、生のバンドらしく：太鼓の時間と強さを少しずつ揺らす、スネアは少し後ろ、ゴーストノート、
//          16分のハイハットに開いた音、ギターの短いカッティング（こもらせる）
//    2026/12/23 nitoka「Sweet Williamの方も好き。こっちはなんかおしゃれ感強いよね。…バンド？だっけ？バージョンで、ピアノとトラン？とかでおしゃれに感じる」
//      → バンドの版（生ピアノの刻み＋やわらかいトランペット。フリューゲルホルンのように丸く、低め）を足して、いちばん上に。
//        Sweet William 寄り（ローズのループ）は、打ちこみのビートのまま残す。夜の街はやめた
//    2026/12/23 nitoka「いや、違う。。。スカイレディの楽譜持ってきてよ。…あの目が覚める感じ」
//      → 楽譜・Tab 譜は見つからなかった。ネタの「Magic Lady」のコードは Chordify（みんなで作るコード譜）に Bm7・C♯7・F♯m7・Dmaj7 とあった。
//        Sky Lady は A♯マイナーなので、4つ上げると D♯m7・F7・A♯m7・F♯maj7（iv → V → i → VI）。
//        短調なのに2つ目で長調の V7 に上がるところが「目が覚める」ところだと読んで、和音をこの並びに変えた（B♭マイナーで書いている）。
//        曲の節（メロディ）はまねしていない。和音の並びだけ
//    聞きくらべは docs/bgm-test.html（選んだ曲は trial-test.html でも鳴る）
//  使い方：const p = BGM.create(AudioContext, 出口のノード, 曲の名前); p.duck(ms, 量); p.stop();
// =========================================================
var BGM = (() => {
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // 曲。chords：bass（ベースの根音）・keys（ローズの和音）。2小節ずつ同じ和音のループ
  //   pat：16分の何番目で何を鳴らすか
  //     kick・snare・clap・ghost：[何番目, 強さ]
  //     bass：[何番目, 音, 長さ（16分いくつ）, 強さ]。音は r 根音・5 五度・8 一つ上・7 七度・a 次の和音へ半音でつなぐ
  //     keys：[何番目, 長さ, 強さ]（和音をつまむ。ネタを切り貼りしたような刻み）
  //     lead：小節ごとの [何番目, 音, 長さ]（ローズの単音。ループの歌）
  const SONGS = {
    a: {
      name: "Magic Lady の和音（バンド・ピアノとトランペット）",
      desc: "iv → V → i → VI を1小節ずつ。生のバンドの版。ピアノが刻み、やわらかいトランペットが歌う",
      bpm: 96,
      per: 1,
      swing: 0.22,
      level: 0.5,
      room: 0.26,
      chords: [
        { bass: 39, keys: [54, 58, 61, 65], pn: [54, 58, 61, 65] }, // E♭m9（iv）
        { bass: 41, keys: [57, 62, 63, 67], pn: [57, 62, 63, 67] }, // F13（V。短調の中で長調に上がる、目が覚めるところ）
        { bass: 46, keys: [53, 56, 60, 61], pn: [56, 60, 61, 65] }, // B♭m9（i）
        { bass: 42, keys: [58, 61, 65, 68], pn: [58, 61, 65, 68] }, // G♭maj9（VI）
      ],
      pat: {
        kick: [[0, 0.55], [7, 0.32], [10, 0.45]],
        snare: [[4, 0.13], [12, 0.13]],
        clap: [],
        ghost: [[3, 0.022], [9, 0.02], [15, 0.03]],
        hat: [0.014, 0.007],
        open: [14],
        live: true,
        gtr: [[4, 0.6, 0.012], [12, 0.6, 0.012]],
        bass: [[0, "r", 3.5, 0.3], [7, "r", 1, 0.17], [10, "5", 2, 0.2], [14, "a", 1.6, 0.17]],
        keys: [],
        lead: {},
        piano: [[[0, 3, 0.07], [6, 2, 0.05], [11, 1.5, 0.045]], [[2, 2, 0.05], [6, 3, 0.06], [14, 1.5, 0.04]]],
        pfill: {
          1: [[8, 69, 1], [9, 70, 1], [10, 72, 2], [12, 69, 3]],
          5: [[8, 72, 1], [9, 70, 1], [10, 69, 2], [12, 67, 3]],
          7: [[6, 65, 1], [7, 66, 1], [8, 68, 2], [10, 70, 2], [12, 72, 3]],
        },
        horn: {
          0: [[4, 65, 2], [6, 66, 2], [8, 68, 7]],
          1: [[2, 69, 2], [4, 72, 3], [8, 69, 3], [12, 67, 4]],
          2: [[0, 68, 3], [4, 65, 2], [6, 61, 8]],
          3: [[2, 70, 2], [4, 72, 2], [6, 70, 2], [8, 65, 7]],
          4: [[4, 70, 2], [6, 68, 2], [8, 66, 7]],
          5: [[0, 69, 2], [2, 72, 2], [4, 69, 2], [6, 67, 8]],
          6: [[2, 65, 2], [4, 68, 2], [6, 70, 8]],
          7: [[4, 73, 2], [6, 72, 2], [8, 70, 7]],
        },
        hornLoops: [1, 2],
      },
    },
    b: {
      name: "Magic Lady の和音（ビート・ローズのループ）",
      desc: "同じ和音を1小節ずつ。Sweet William の版の作り方：ローズのループに、太いキックと乾いたスネアの打ちこみ",
      bpm: 96,
      per: 1,
      swing: 0.2,
      level: 0.46,
      chords: [
        { bass: 39, keys: [54, 58, 61, 65], pn: [54, 58, 61, 65] }, // E♭m9（iv）
        { bass: 41, keys: [57, 62, 63, 67], pn: [57, 62, 63, 67] }, // F13（V。短調の中で長調に上がる、目が覚めるところ）
        { bass: 46, keys: [53, 56, 60, 61], pn: [56, 60, 61, 65] }, // B♭m9（i）
        { bass: 42, keys: [58, 61, 65, 68], pn: [58, 61, 65, 68] }, // G♭maj9（VI）
      ],
      pat: {
        kick: [[0, 0.62], [7, 0.4], [10, 0.5]],
        snare: [[4, 0.15], [12, 0.15]],
        clap: [[4, 0.05], [12, 0.05]],
        ghost: [[15, 0.03]],
        hat: [0.016, 0.007],
        bass: [[0, "r", 3.5, 0.32], [7, "r", 1, 0.18], [10, "5", 2, 0.22], [14, "a", 1.6, 0.18]],
        keys: [[0, 3, 0.05], [3, 1, 0.03], [6, 2.5, 0.04], [11, 1.5, 0.032]],
        lead: {
          1: [[8, 69, 2], [10, 72, 2], [12, 69, 3]],
          3: [[6, 70, 2], [8, 72, 2], [10, 70, 2], [12, 65, 4]],
        },
      },
    },
    c: {
      name: "Magic Lady の和音（ビート・2小節ずつ）",
      desc: "b と同じ作りで、和音が2小節ずつゆっくり変わる版。どちらが近いか、くらべる用",
      bpm: 96,
      per: 2,
      swing: 0.2,
      level: 0.46,
      chords: [
        { bass: 39, keys: [54, 58, 61, 65], pn: [54, 58, 61, 65] }, // E♭m9（iv）
        { bass: 41, keys: [57, 62, 63, 67], pn: [57, 62, 63, 67] }, // F13（V。短調の中で長調に上がる、目が覚めるところ）
        { bass: 46, keys: [53, 56, 60, 61], pn: [56, 60, 61, 65] }, // B♭m9（i）
        { bass: 42, keys: [58, 61, 65, 68], pn: [58, 61, 65, 68] }, // G♭maj9（VI）
      ],
      pat: {
        kick: [[0, 0.62], [7, 0.4], [10, 0.5]],
        snare: [[4, 0.15], [12, 0.15]],
        clap: [[4, 0.05], [12, 0.05]],
        ghost: [[15, 0.03]],
        hat: [0.016, 0.007],
        bass: [[0, "r", 3.5, 0.32], [7, "r", 1, 0.18], [10, "5", 2, 0.22], [14, "a", 1.6, 0.18]],
        keys: [[0, 3, 0.05], [3, 1, 0.03], [6, 2.5, 0.04], [11, 1.5, 0.032]],
        lead: {
          1: [[2, 69, 2], [4, 72, 2], [8, 69, 3], [12, 67, 4]],
          3: [[2, 70, 2], [4, 72, 2], [6, 70, 2], [8, 65, 6]],
        },
      },
    },
  };

  function create(ac, out, name) {
    const S = SONGS[name] || SONGS.a;
    const SPB = 60 / S.bpm / 4;
    const now = () => ac.currentTime;
    const lp = (freq, q = 0.7) => {
      const f = ac.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    };
    // 全体：こもらせて、出口へ
    const bus = ac.createGain();
    bus.gain.value = 0.0001;
    const warm = lp(5200, 0.5);
    bus.connect(warm);
    warm.connect(out);
    bus.gain.setTargetAtTime(S.level, now() + 0.3, 1.2);
    // ローズ（ネタ）の道：やわらかく歪ませ、帯を狭め、キックのたびに少し沈む（ビートらしい揺れ）
    const kbus = ac.createGain();
    const sat = ac.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 1.6) / Math.tanh(1.6); }
    sat.curve = curve;
    const khp = ac.createBiquadFilter();
    khp.type = "highpass";
    khp.frequency.value = 150;
    const klp = lp(2600, 0.6);
    kbus.connect(sat);
    sat.connect(khp);
    khp.connect(klp);
    klp.connect(bus);
    // テープのゆれ（ローズの高さが、ほんの少し波打つ）
    const wob = ac.createOscillator(), wobG = ac.createGain();
    wob.frequency.value = 0.45;
    wobG.gain.value = 5;
    wob.connect(wobG);
    wob.start();
    // 部屋の響き（ピアノとトランペットだけ。こもらせた短めの残響）
    const room = ac.createGain();
    room.gain.value = S.room || 0;
    if (S.room) {
      const len = Math.floor(ac.sampleRate * 2.0), ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        let lpv = 0;
        for (let i = 0; i < len; i++) {
          lpv += ((Math.random() * 2 - 1) - lpv) * 0.25; // 高いところを落とす
          d[i] = lpv * Math.pow(1 - i / len, 2.6);
        }
      }
      const cv = ac.createConvolver();
      cv.buffer = ir;
      room.connect(cv);
      cv.connect(warm);
    }

    function noise(sec) {
      const b = ac.createBuffer(1, Math.max(1, ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource();
      s.buffer = b;
      return s;
    }
    const V = (node, peak, a, d, t0, to = bus) => {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
      node.connect(g);
      g.connect(to);
      return g;
    };
    // キック：太く、低く（とがった頭は丸める）
    function kick(t, v) {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = lp(900);
      o.type = "sine";
      o.frequency.setValueAtTime(115, t);
      o.frequency.exponentialRampToValueAtTime(46, t + 0.1);
      o2.type = "triangle";
      o2.frequency.setValueAtTime(70, t);
      o2.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      o.connect(f);
      const g2 = ac.createGain();
      g2.gain.value = 0.35;
      o2.connect(g2);
      g2.connect(f);
      V(f, v, 0.005, 0.42, t);
      o.start(t);
      o2.start(t);
      o.stop(t + 0.5);
      o2.stop(t + 0.5);
      // ローズを少し沈める
      kbus.gain.cancelScheduledValues(t);
      kbus.gain.setValueAtTime(1, t);
      kbus.gain.linearRampToValueAtTime(0.62, t + 0.02);
      kbus.gain.setTargetAtTime(1, t + 0.04, 0.09);
    }
    // スネア：乾いた胴鳴り＋ざっくりした響き（高いところは落とす）
    function snare(t, v) {
      const n = noise(0.3), f = ac.createBiquadFilter(), f2 = lp(4200);
      f.type = "bandpass";
      f.frequency.value = 1800;
      f.Q.value = 0.7;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.004, 0.16, t);
      n.start(t);
      const o = ac.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(210, t);
      o.frequency.exponentialRampToValueAtTime(160, t + 0.06);
      V(o, v * 0.8, 0.003, 0.1, t);
      o.start(t);
      o.stop(t + 0.16);
    }
    // クラップ（スネアに重ねる。3回ばらけて鳴る）
    function clap(t, v) {
      for (const [d, k] of [[0, 1], [0.011, 0.8], [0.024, 1]]) {
        const n = noise(0.12), f = ac.createBiquadFilter(), f2 = lp(3800);
        f.type = "bandpass";
        f.frequency.value = 1300;
        f.Q.value = 1.4;
        n.connect(f);
        f.connect(f2);
        V(f2, v * k, 0.002, d === 0.024 ? 0.12 : 0.02, t + d);
        n.start(t + d);
      }
    }
    function hat(t, v) {
      if (v <= 0) return;
      const n = noise(0.05), f = ac.createBiquadFilter(), f2 = lp(7000);
      f.type = "highpass";
      f.frequency.value = 5200;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.002, 0.028, t);
      n.start(t);
    }
    // ベース：サイン＋三角。指で弾いたように、頭だけ少し明るい
    function bass(m, t, dur, v) {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = lp(520, 1.0), g2 = ac.createGain();
      o.type = "sine";
      o2.type = "triangle";
      o.frequency.value = o2.frequency.value = hz(m);
      o2.detune.value = 3;
      g2.gain.value = 0.4;
      f.frequency.setValueAtTime(900, t);
      f.frequency.exponentialRampToValueAtTime(380, t + 0.12);
      o.connect(f);
      o2.connect(g2);
      g2.connect(f);
      V(f, v, 0.012, dur, t);
      o.start(t);
      o2.start(t);
      o.stop(t + dur + 0.1);
      o2.stop(t + dur + 0.1);
    }
    // ローズ：基音＋すぐ消える明るい倍音（つめで弾いた音）＋ゆれ
    function rhodes(m, t, dur, v, i = 0) {
      const t0 = t + i * 0.008;
      const o = ac.createOscillator(), h = ac.createOscillator(), hg = ac.createGain(), g = ac.createGain();
      o.type = "sine";
      o.frequency.value = hz(m);
      wobG.connect(o.detune);
      h.type = "sine";
      h.frequency.value = hz(m) * 3;
      hg.gain.setValueAtTime(0.22, t0);
      hg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      h.connect(hg);
      hg.connect(g);
      o.connect(g);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + 0.006);
      g.gain.setTargetAtTime(v * 0.55, t0 + 0.05, 0.25);
      g.gain.setTargetAtTime(0.0001, t0 + dur, 0.08);
      g.connect(kbus);
      o.start(t0);
      h.start(t0);
      o.stop(t0 + dur + 0.5);
      h.stop(t0 + 0.22);
    }
    // 開いたハイハット（こもらせて、短めに）
    function openHat(t, v) {
      const n = noise(0.3), f = ac.createBiquadFilter(), f2 = lp(6500);
      f.type = "highpass";
      f.frequency.value = 4200;
      n.connect(f);
      f.connect(f2);
      V(f2, v, 0.004, 0.2, t);
      n.start(t);
    }
    // ギターの短いカッティング（ミュートぎみ。高いところは落とす）
    function guitar(notes, t, dur, v) {
      const f = ac.createBiquadFilter(), f2 = lp(2200, 0.8);
      f.type = "bandpass";
      f.frequency.value = 900;
      f.Q.value = 0.9;
      f.connect(f2);
      V(f2, v, 0.003, dur, t, kbus);
      notes.forEach((m, i) => {
        const o = ac.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz(m + 12);
        o.detune.value = (i - 1.5) * 4;
        o.connect(f);
        o.start(t + i * 0.006);
        o.stop(t + dur + 0.1);
      });
    }
    // 生ピアノ：倍音を重ねて、上の倍音ほど早く消える。ハンマーは丸く。離すとダンパーで止まる
    function piano(m, t, dur, v, i = 0) {
      const t0 = t + i * 0.011, f0 = hz(m);
      const g = ac.createGain(), f = lp(Math.min(3000, 1200 + v * 22000), 0.5);
      g.gain.value = 1;
      g.connect(f);
      f.connect(bus);
      const send = ac.createGain();
      send.gain.value = 1;
      f.connect(send);
      send.connect(room);
      [[1, 1], [2, 0.42], [3, 0.2], [4, 0.1], [5, 0.05]].forEach(([n, a]) => {
        const o = ac.createOscillator(), e = ac.createGain();
        o.type = "sine";
        o.frequency.value = f0 * n * Math.sqrt(1 + 0.0004 * n * n);
        o.detune.value = (Math.random() - 0.5) * 3;
        e.gain.setValueAtTime(0.0001, t0);
        e.gain.exponentialRampToValueAtTime(v * a, t0 + 0.005);
        e.gain.setTargetAtTime(v * a * 0.0001, t0 + 0.01, 1.4 / n);
        e.gain.setTargetAtTime(0.0001, t0 + dur, 0.07);
        o.connect(e);
        e.connect(g);
        o.start(t0);
        o.stop(t0 + dur + 0.5);
      });
    }
    // トランペット：フリューゲルホルンのように丸く。ふわっと入り、少ししゃくり上げ、のばすと揺れる
    function horn(m, t, dur, v) {
      const f0 = hz(m), end = t + dur;
      const o = ac.createOscillator(), o2 = ac.createOscillator(), f = lp(400, 1.1), hp = ac.createBiquadFilter(), g = ac.createGain();
      o.type = o2.type = "sawtooth";
      o.frequency.value = o2.frequency.value = f0;
      o2.detune.value = 7;
      for (const x of [o, o2]) {
        x.detune.setValueAtTime(x === o2 ? -28 : -35, t);
        x.detune.linearRampToValueAtTime(x === o2 ? 7 : 0, t + 0.07);
      }
      // のばした音にだけ、遅れてビブラート
      if (dur > 0.45) {
        const lfo = ac.createOscillator(), lg = ac.createGain();
        lfo.frequency.value = 5.2;
        lg.gain.setValueAtTime(0, t);
        lg.gain.linearRampToValueAtTime(0, t + 0.3);
        lg.gain.linearRampToValueAtTime(9, t + 0.6);
        lfo.connect(lg);
        lg.connect(o.detune);
        lg.connect(o2.detune);
        lfo.start(t);
        lfo.stop(end + 0.3);
      }
      hp.type = "highpass";
      hp.frequency.value = 180;
      // 息の強さで明るさが変わる（いちばん明るくても 1,700Hz まで）
      f.frequency.setValueAtTime(380, t);
      f.frequency.linearRampToValueAtTime(1700, t + 0.09);
      f.frequency.setTargetAtTime(1150, t + 0.12, 0.2);
      f.frequency.setTargetAtTime(500, end, 0.06);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(v, t + 0.06);
      g.gain.setTargetAtTime(v * 0.82, t + 0.08, 0.15);
      g.gain.setTargetAtTime(0.0001, end, 0.07);
      const og = ac.createGain();
      og.gain.value = 0.5;
      o.connect(f);
      o2.connect(og);
      og.connect(f);
      f.connect(hp);
      hp.connect(g);
      g.connect(bus);
      const send = ac.createGain();
      send.gain.value = 1.4;
      g.connect(send);
      send.connect(room);
      // 息の音（ごく小さく）
      const n = noise(0.15), nb = ac.createBiquadFilter();
      nb.type = "bandpass";
      nb.frequency.value = 1100;
      nb.Q.value = 1.5;
      n.connect(nb);
      V(nb, v * 0.08, 0.02, 0.1, t);
      n.start(t);
      o.start(t);
      o2.start(t);
      o.stop(end + 0.5);
      o2.stop(end + 0.5);
    }
    const noteOf = (spec, C, next) =>
      ({ r: C.bass, 5: C.bass + 7, 8: C.bass + 12, 7: C.bass + 10, a: next.bass + (next.bass > C.bass ? -1 : 1) })[spec] ?? C.bass;

    // 生演奏らしい揺れ：時間（秒）と強さ
    const hum = (t, ms) => t + (Math.random() * 2 - 1) * (ms / 1000);
    const vel = v => v * (0.88 + Math.random() * 0.22);
    function step(s, bar, t0, loop = 0) {
      const t = t0;
      const per = S.per || 2; // 1つの和音が何小節か
      const P = S.pat, ci = Math.floor(bar / per) % S.chords.length, C = S.chords[ci], next = S.chords[(ci + 1) % S.chords.length];
      const half = bar % 2; // 奇数小節は、つなぎを入れる
      const chordStart = bar % per === 0, chordEnd = bar % per === per - 1;
      const live = !!P.live;
      const H = ms => (live ? hum(t, ms) : t), Vv = v => (live ? vel(v) : v);
      for (const [k, v] of P.kick) if (k === s) kick(H(4), Vv(v));
      if (half && s === 13) kick(H(4), Vv(0.32));
      // スネアは少しだけ後ろ（生のドラムのもたれ）
      for (const [k, v] of P.snare) if (k === s) snare(H(4) + (live ? 0.012 : 0), Vv(v));
      for (const [k, v] of P.clap) if (k === s) clap(t + (live ? 0.012 : 0), Vv(v));
      for (const [k, v] of P.ghost) if (k === s) snare(H(6), Vv(v));
      if (s % 2 === 0) hat(H(5), Vv(s % 4 === 0 ? P.hat[0] * 0.7 : P.hat[0]));
      else hat(H(5), Vv(P.hat[1]));
      for (const k of P.open || []) if (k === s) openHat(H(4), 0.012);
      for (const [k, len, v] of P.gtr || []) if (k === s) guitar(C.keys, H(5), SPB * len, Vv(v));
      for (const [k, spec, len, v] of P.bass) {
        if (k !== s) continue;
        const sp = !chordEnd && spec === "a" ? "8" : spec; // つなぎは、和音が変わる直前だけ
        bass(noteOf(sp, C, next), t, SPB * len, v);
      }
      for (const [k, len, v] of P.keys) if (k === s) C.keys.forEach((m, i) => rhodes(m, t, SPB * len, v, i));
      if (half) for (const [k, m, len] of P.lead[ci] || []) if (k === s) rhodes(m, t, SPB * len, 0.06);
      // バンドの版：ピアノの刻み・トランペット・ピアノの合いの手
      if (P.piano) {
        for (const [k, len, v] of P.piano[half]) if (k === s) (C.pn || C.keys).forEach((m, i) => piano(m, H(6), SPB * len, Vv(v), i));
        const blow = P.hornLoops.includes(loop % 4);
        if (blow) for (const [k, m, len] of P.horn[bar] || []) { if (k === s) horn(m, H(8) + 0.01, SPB * len, 0.05); }
        else if (loop % 4 !== 0) for (const [k, m, len] of P.pfill[bar] || []) { if (k === s) piano(m, H(6), SPB * len, 0.06); }
        // 前奏（0 回目）以外は、ピアノの低い左手も
        if (loop % 4 !== 0 && chordStart && s === 0) piano((C.pn || C.keys)[0] - 12, H(4), SPB * 6, 0.05);
      }
    }

    let n = 0, t = now() + 0.15;
    const timer = setInterval(() => {
      while (t < now() + 0.12) {
        const s = n % 16, bar = Math.floor(n / 16) % 8, loop = Math.floor(n / 16 / 8); // 8小節でひと回り
        step(s, bar, t + (s % 2 === 1 ? SPB * S.swing : 0), loop);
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
        setTimeout(() => { try { wob.stop(); } catch {} bus.disconnect(); }, 900);
      },
    };
  }

  // 選んだ曲（2026/12/23 作り直しで、保存の名前を変えた。前に選んだ曲は引きつがない）
  return { SONGS, create, pick: () => localStorage.getItem("trial-bgm2") || "a" };
})();
