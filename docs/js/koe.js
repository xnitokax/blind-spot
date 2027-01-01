// =========================================================
//  koe：三部を動かす（docs/trial-test.html）。台本は js/koe-*.js、章の並びは js/koe-story.js、何人かで使う記録は js/koe-docs.js
//    2026/12/27 nitoka「試作を作ってみて」「BREAKってシステムすらいっしんしていいかな」「いろいろ読んだんでしょ？それを参考して」
//  しくみ
//    写しの言い分を一文ずつ読む。「潜る」＝その一文を問いつめる　「暴く」＝記録の中の一か所を、その一文にぶつける
//      記録は、どの紙の・どの字かまで選ぶ。紙は指で回せる
//    合うと、言い分が線で消され、写しが描き直されて鮮明になる。写しは次の言い分を作り直す（逆転裁判の学び.md の2）
//      消された言い分は、画面に積もっていく。最後に、本当だったものだけ線が外れる
//      （「BREAK」の字・崩した数・緊張の目盛り・自由入力は、なくした）
//      「暴く」は、前の「重ねる」（同日 nitoka「重ねるって言葉あんまりしっくり来てないんだよね、なんかいいのあれば」→ 仮の「突く」をへて、同日「暴くかなぁ。案の中だと」）
//    潜る・相談する・暴くあいだは、どの言い分の話かを、会話の上に出しておく（同日 nitoka「何に対して聞いてるのかをしっかり出した方が良い」）
//    （先読みは、なくした。同日 nitoka「先読みの話消そうか。意味ないもんね」）
//    外すと、写しに見返されて、回線が1本細くなる。5本なくなると切れて、同じところからつなぎ直す
//      （前は「視線」の目盛り。2026/12/27 nitoka「視線もよく分からん」で、電波の強さの形に変えた）
//    写しは声と大きな字、師匠は緑のチャット（本編の safehouse と同じ。声はなし：同日 nitoka「師匠はチャットでやり取りしてるからいらんかな」）
//    暴くときに、証拠のどこかを選ぶしくみは絶対採用（同日 nitoka「システムの選択システムは絶対採用。」「重ねるって文字じゃなくて、証拠のどこを選ぶのかって話ね」）
//    「師匠」＝つぶやき。相談した場所（言い分・問い）ごとにちがう（2026/12/27 nitoka）。1・2回目は独り言、3回目から本当のヒント（2026/12/10 nitoka）
//  章（2026/12/28。三部を通しで遊べる形にした）
//    章ごとに、台本・記録・写し（3D）・曲・声が替わる。who … その章の写しの頭文字　person … 3Dの人　look … 言い分が消えた数ごとの、写しの段（書かなければ 0 → 8）
//    望月の最後の章だけは逆で、はじめが人（8）、うそがはがれるほど線（0）に戻る
//    章をまたいで残るもの：見た会話（flag）・保留（pin）・遊び方の数（G.stat）。途中で閉じても、幕の頭から続けられる（localStorage の koe-save）
// =========================================================
var KOE = (() => {
  const $ = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, FAST ? Math.min(ms, 30) : ms));
  const FAST = /[?&]fast\b/.test(location.search); // 自動のテスト用
  const handle = () => (localStorage.getItem("uzu-handle") || "").trim() || "you";
  // 師匠の台詞は、本編と同じく「、」「。」を「, 」「. 」にする（screen.js の shishou）
  const shishou = s => s.replace(/、/g, ", ").replace(/。/g, ". ").trim();
  const SAVE = "koe-save"; // 途中の幕から続けるための控え
  let ST, D, S, G; // 三部ぜんぶ・今の章・章の中のこと・章をまたいで残ること
  // だれの台詞か：師匠・自分・地の文・その章の写し（大きな字）・そのほかの声（回線の向こうの望月、案内、本物のしおり、みなと）
  function voice(k) {
    if (k === "師") return ["shisho", "師匠"];
    if (k === "我") return ["me", handle()];
    if (k === "*") return ["note", ""];
    const c = ST.cast[k];
    return [k === D.who ? "you" : c.cls || "guest", c.name];
  }

  // ---------------- 音 ----------------
  const SND = (() => {
    // 音量のバランス（2027/1/1 nitoka「ここ音量バランスとか調整できる？」）：曲・声・効果音を、べつべつに変えられる。0〜10。5 が、作ったときのバランス
    const MIX = (() => { try { return { m: 5, v: localStorage.getItem("uzu-voice") === "0" ? 0 : 5, s: 5, ...JSON.parse(localStorage.getItem("koe-mix") || "{}") }; } catch { return { m: 5, v: 5, s: 5 }; } })();
    const amp = k => { const x = MIX[k] / 5; return x <= 1 ? x ** 1.7 : 1 + (x - 1) * (k === "m" ? 3 : 1); }; // 上は、曲が4倍、声と効果音が2倍まで
    const mixG = {}; // m 曲・v 声・s 効果音の通り道
    let ac, master, fx, bus, deep, player, files, synth, text, bare, bareG, bareUrl, bareAt = 0, bareBufs = {}, song = null, rainG = null, raining = false, okuG = null, okuV = null, tsubuAt = 0, lv = 0, stale = false, busy = [0, 0], lead = true, on = localStorage.getItem("uzu-muted") !== "1", vol = 1;
    const LEVEL = 0.1; // 曲は、効果音より後ろに（2026/12/29 nitoka「BGMが大きいです。ゲームに集中できるぐらいで」で 0.44 → 0.26、12/30「もうちょいBGM弱くていい」で → 0.18、同じ日「BGMもっと小さくていいかな」で → 0.1）
    // 効果音が「落ちる」秒と、声を始めてよい秒（鳴り始めから）。声や文字が、効果音の途中にかぶらないように待つ
    const LAND = { suberu: [1.5, 2.1], kazu: [3.0, 5.2], shiro: [1.15, 1.9], kuro: [1.35, 2.2], sen: [0.2, 0.4], okiru: [1.3, 1.9], annai: [6.8, 7.35], toujou: [2.45, 3.9], press: [0.25, 1.05], show: [0.7, 1.3], add: [0.35, 1.0], break: [1.1, 2.6], blind: [2.2, 3.5], miss: [0.45, 0.9], human: [2.6, 3.4], hiroga: [2.6, 3.4], extract: [2.2, 3.3] };
    // 戻ってきた iPhone では、音の仕組みが止まったまま戻らない（"running" のまま無音になることもある）ので、作り直す（本編の sound.js と同じ）
    const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const resume = () => { if (ac && ac.state !== "running" && ac.state !== "closed") ac.resume().catch(() => {}); };
    const api = {
      start(name, stage) {
        lv = stage;
        if (!ac) { song = name; return api.build(0); }
        api.song(name);
        api.stage(stage);
      },
      // 曲を替える（なしなら null）。前の曲のデータは捨てる（iPhone のメモリがいっぱいにならないように）
      song(name) {
        if (!ac || name === song) return;
        player?.stop();
        if (song) BGM.forget(song);
        song = name;
        player = name ? BGM.create(ac, deep, name, { stage: lv * 3, at: 0, lead }) : null;
      },
      // at：曲のどこ（秒）から
      build(at) {
        // iPhone は、3D が重いと音が途切れてプツプツ割れることがあるので、音をためる量を多めに頼む
        try { ac = new (window.AudioContext || window.webkitAudioContext)(IOS ? { latencyHint: "playback" } : undefined); } catch { return; }
        master = ac.createGain();
        master.gain.value = on ? 1 : 0;
        master.connect(ac.destination);
        // 声と効果音が重なっても、割れないように。曲は、ここを通さない（声に押されて曲が揺れ、大きさも上がってしまうので）
        fx = ac.createGain();
        const lim = ac.createDynamicsCompressor();
        lim.threshold.value = -5;
        lim.knee.value = 3;
        lim.ratio.value = 14;
        lim.attack.value = 0.002;
        lim.release.value = 0.12;
        fx.connect(lim).connect(master);
        for (const [k, to] of [["m", master], ["v", fx], ["s", fx]]) { mixG[k] = ac.createGain(); mixG[k].gain.value = amp(k); mixG[k].connect(to); }
        bus = ac.createGain();
        bus.gain.value = LEVEL * vol;
        bus.connect(mixG.m);
        // 潜るときに、曲がこもる所（ふだんは素通り）
        deep = ac.createBiquadFilter();
        deep.type = "lowpass";
        deep.Q.value = 0.5;
        deep.frequency.value = 20000;
        deep.connect(bus);
        player = song ? BGM.create(ac, deep, song, { stage: lv * 3, at, lead }) : null;
        files = SFX.player(ac, mixG.s);
        files.preload();
        synth = SFX.synth(ac, mixG.s);
        text = SFX.text(ac, mixG.s);
        text.preload();
        rainG = null;
        if (raining) api.rain(true);
        okuG = null;
        if (okuV) api.oku(okuV, 0.6);
      },
      // はじまりの、終わらない画面（oku.js）の音：低いうなり・さらさら・人のざわめき。8秒で一周する音を、流しっぱなしにする（tools/beat/oku_sfx.py）
      //   v … { soko, sara, zawa } の大きさ（書かなければ 0）。null で消える
      oku(v, sec = 1.5) {
        okuV = v;
        if (!ac || !files || (!okuG && !v)) return;
        if (!okuG) {
          okuG = {};
          for (const [k, cut] of [["soko", 2600], ["sara", 1900], ["zawa", 3200]]) {
            const g = ac.createGain(), lo = ac.createBiquadFilter();
            g.gain.value = 0; lo.type = "lowpass"; lo.frequency.value = cut; lo.Q.value = 0.4; // 高いほうは、丸める
            lo.connect(g).connect(mixG.s);
            const o = (okuG[k] = { g, s: null, off: false }), mine = okuG;
            files.load(`sfx/oku-${k}.mp3`).then(b => {
              if (!b || o.off || okuG !== mine) return;
              const s = (o.s = ac.createBufferSource());
              s.buffer = b; s.loop = true; s.loopStart = 0.25; s.loopEnd = 8.25;
              s.connect(lo); s.start(0, 0.25);
            });
          }
        }
        for (const k in okuG) { const p = okuG[k].g.gain; p.cancelScheduledValues(ac.currentTime); p.setTargetAtTime(v?.[k] || 0, ac.currentTime, sec / 3); }
        if (!v) { const old = okuG; okuG = null; setTimeout(() => { for (const k in old) { old[k].off = true; try { old[k].s?.stop(); } catch {} old[k].g.disconnect(); } }, sec * 1500 + 200); }
      },
      okuLoad() { if (files) for (const k of ["soko", "sara", "zawa", "tsubu"]) files.load(`sfx/oku-${k}.mp3`); },
      // 名前が一つ並ぶ音（「とっ」。8通り）。速くなったら、まびいて、小さくする
      tsubu(rate) {
        if (!ac || !on) return;
        const t = ac.currentTime, b = files.now("sfx/oku-tsubu.mp3");
        if (!b || t - tsubuAt < 0.085) return;
        tsubuAt = t;
        const s = ac.createBufferSource(), g = ac.createGain();
        g.gain.value = 0.85 / (1 + Math.max(0, rate - 3) / 9);
        s.buffer = b; s.connect(g).connect(mixG.s); s.start(0, Math.floor(Math.random() * 8) * 0.25 + 0.025, 0.22);
      },
      // 雨（事務所の場面）
      rain(v, sec = 1.6) {
        raining = v;
        if (!ac) return;
        if (!rainG && v) {
          const n = ac.sampleRate * 6, b = ac.createBuffer(2, n, ac.sampleRate);
          for (let c = 0; c < 2; c++) {
            const d = b.getChannelData(c);
            let a = 0, e = 0;
            for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = a * 0.985 + w * 0.06; e = e * 0.7 + w * 0.12; d[i] = a * 0.8 + e * 0.35; }
            for (let k = 0; k < 90; k++) { const p = Math.floor(Math.random() * (n - 900)), g = 0.05 + Math.random() * 0.12, f = 500 + Math.random() * 900; for (let i = 0; i < 900; i++) d[p + i] += Math.sin((i * f * 6.283) / ac.sampleRate) * Math.exp(-i / 160) * g; } // 窓に当たる粒
            for (let i = 0; i < 4000; i++) d[i] = d[i] * (i / 4000) + d[n - 4000 + i] * (1 - i / 4000);
          }
          const src = ac.createBufferSource(), lo = ac.createBiquadFilter();
          src.buffer = b;
          src.loop = true;
          src.loopEnd = (n - 4000) / ac.sampleRate;
          lo.type = "lowpass";
          lo.frequency.value = 2600;
          rainG = ac.createGain();
          rainG.gain.value = 0;
          src.connect(lo).connect(rainG).connect(mixG.s);
          src.start();
        }
        rainG?.gain.setTargetAtTime(v ? 0.2 : 0, ac.currentTime, sec / 3);
      },
      // 別のタブやアプリから戻ってきた：まず動かし直してみる。iPhone は、次にさわったときに作り直す
      back() { if (!ac) return; stale = true; resume(); },
      // さわったとき（音より先に呼ぶ）
      wake() {
        if (!ac) return;
        if (stale) {
          stale = false;
          if (IOS || ac.state === "closed") {
            const old = ac, at = player?.at || 0, url = bareUrl, sat = url ? bareAt && ac.currentTime - bareAt : 0;
            VO.stop();
            REC.off();
            // 前の仕組みは、先に線を抜いて黙らせる。閉じるのが効かないと、戻るたびに同じ曲が重なって、大きく割れる
            //   （2026/12/29 nitoka「BGMの音割れがひどいです」「元々の音源は、クリアだったと思います」）
            player?.stop();
            master.disconnect();
            api.build(at);
            old.suspend().catch(() => {});
            old.close().catch(() => {});
            bare = bareG = null;
            if (url) api.bare(url, sat);
          }
        }
        if (ac.state === "running") return;
        resume();
        // 通話や Siri で止まったときは、画面は裏に回らない。動かし直せなければ、次にさわったときに作り直す
        const a = ac;
        setTimeout(() => { if (a === ac && a.state !== "running" && !document.hidden) stale = true; }, 1500);
      },
      // 潜る：水に入ったように曲がこもって、ゆっくり晴れる
      sink() {
        if (!ac) return;
        const f = deep.frequency, t = ac.currentTime;
        f.cancelScheduledValues(t);
        f.setValueAtTime(9000, t);
        f.exponentialRampToValueAtTime(320, t + 0.6);
        f.setValueAtTime(320, t + 1.3);
        f.exponentialRampToValueAtTime(20000, t + 4.2);
      },
      // from：音の途中（秒）から鳴らす
      play(k, from = 0) {
        window.KOE_LOG?.push([performance.now(), "音", k, from]);
        if (!ac || !on) return;
        files.play(SFX.fileOf(k), 1, from) || synth[k]?.();
        const [a, b] = LAND[k], t = performance.now() - from * 1000;
        busy = [t + a * 1000, t + b * 1000];
      },
      // いまの効果音が落ちる（声なら、鳴り終わりかける）まで、あと何ミリ秒か
      left(voice) { return FAST ? 0 : Math.max(0, busy[voice ? 1 : 0] - performance.now()); },
      fade(sec = 0.35) { busy = [0, 0]; files?.fade(sec); },
      get ringing() { return !!files?.busy; },
      send(who, quiet) { if (ac && on && !FAST) text.send(who, quiet); },
      stage(x) { lv = x; player?.setStage?.(x * 3); }, // 言い分が消えるたびに、曲の楽器が増える
      music(v, sec = 0.9) { vol = v; if (ac) bus.gain.setTargetAtTime(LEVEL * v, ac.currentTime, sec); },
      get vol() { return vol; },
      // 節（ラッパ）を抜く・戻す。悲しい場面用（2026/12/30 nitoka「ラッパ（リード）の音消せる？」）。台本は { lead: false }
      lead(v) { lead = v; player?.setLead?.(v); },
      get player() { return player; },
      // 最後：飾りが取れて、同じ節がピアノ一本になる
      async bare(url, at = 0) {
        if (!ac) return;
        api.bareOff(0.1);
        bareUrl = url;
        const b = await (bareBufs[url] ||= fetch(url).then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a)).catch(() => (bareBufs[url] = null)));
        if (!b || bareUrl !== url) return;
        bare = ac.createBufferSource();
        bare.buffer = b;
        bare.loop = true;
        const bg = ac.createGain();
        bg.gain.value = 0.28; // 一人で鳴る楽器（四幕の子守唄など）
        bareG = bg;
        bare.connect(bg).connect(mixG.m);
        bare.start(0, at % b.duration);
        bareAt = ac.currentTime - at;
      },
      bareOff(sec = 1.2) {
        bareUrl = null;
        if (!bare) return;
        const b = bare;
        bareG.gain.cancelScheduledValues(ac.currentTime);
        bareG.gain.setTargetAtTime(0, ac.currentTime, sec / 3);
        setTimeout(() => { try { b.stop(); } catch {} }, sec * 1000 + 300);
        bare = bareG = null;
      },
      duck(v) { if (ac) bus.gain.setTargetAtTime(LEVEL * vol * v, ac.currentTime, 0.2); bareG?.gain.setTargetAtTime(v < 1 ? 0.135 : 0.28, ac.currentTime, v < 1 ? 0.1 : 0.5); }, // 写しが話すあいだ、曲を少し下げる
      get ac() { return ac; },
      get out() { return mixG.v; }, // 声の通り道
      // 音量の画面から。v … 0〜10
      mix(k, v) { if (v === undefined) return MIX[k]; MIX[k] = v; localStorage.setItem("koe-mix", JSON.stringify(MIX)); if (ac) mixG[k].gain.setTargetAtTime(amp(k), ac.currentTime, 0.04); },
      taste() { if (ac && on) files.play(SFX.fileOf("press"), 1, 0); }, // ためしに鳴らす
      hush(ms) { if (!ac) return; bus.gain.setTargetAtTime(0.0001, ac.currentTime, 0.05); setTimeout(() => bus.gain.setTargetAtTime(LEVEL * vol, ac.currentTime, 0.5), ms); },
      toggle() { on = !on; localStorage.setItem("uzu-muted", on ? "0" : "1"); if (ac) master.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.1); return on; },
      get on() { return on; },
    };
    return api;
  })();

  // ---------------- 音量の画面：右上の「音量」から。曲・声・効果音を、べつべつに ----------------
  //   棒は、右上の「回線」と同じ形。なぞると変わり、離すと、その音を一つ鳴らす。字をさわると、その音だけ消える・戻る
  function mixer(open) {
    const el = $("mix"), rows = [...el.querySelectorAll(".r")];
    const paint = () => {
      $("bMix").classList.toggle("off", !SND.on);
      el.classList.toggle("mute", !SND.on);
      $("mxAll").textContent = SND.on ? "ぜんぶ消す" : "音を出す";
      for (const r of rows) {
        const v = SND.mix(r.dataset.k), b = r.querySelector(".bars");
        [...b.children].forEach((i, n) => i.classList.toggle("on", n < v));
        b.setAttribute("aria-valuenow", v);
        r.classList.toggle("zero", !v);
      }
    };
    if (open !== undefined) { el.classList.toggle("on", open); $("bMix").classList.toggle("open", open); return paint(); }
    const set = (k, v) => { if (!SND.on) SND.toggle(); SND.mix(k, v); if (k === "v" && !v) VO.stop(); paint(); };
    const taste = k => (k === "v" ? VO.taste() : k === "s" ? SND.taste() : 0); // 曲は、鳴っているので分かる
    for (const r of rows) {
      const k = r.dataset.k, b = r.querySelector(".bars");
      let back = 5, drag = false;
      b.innerHTML = "<i></i>".repeat(10);
      const at = e => { const q = b.getBoundingClientRect(), v = Math.max(0, Math.min(10, Math.ceil(((e.clientX - q.left) / q.width) * 10))); if (v !== SND.mix(k)) set(k, v); };
      b.onpointerdown = e => { drag = true; try { b.setPointerCapture(e.pointerId); } catch {} at(e); };
      b.onpointermove = e => drag && at(e);
      b.onpointerup = b.onpointercancel = () => { if (drag) { drag = false; taste(k); } };
      b.onkeydown = e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); set(k, Math.max(0, Math.min(10, SND.mix(k) + d))); taste(k); } };
      r.querySelector("button").onclick = () => { const v = SND.mix(k); if (v) back = v; set(k, v ? 0 : back); taste(k); };
    }
    el.addEventListener("keydown", e => e.stopPropagation());
    $("mxBack").onclick = () => { for (const r of rows) set(r.dataset.k, 5); };
    $("mxAll").onclick = () => { SND.toggle(); if (!SND.on) VO.stop(); paint(); };
    $("bMix").onclick = () => mixer(!el.classList.contains("on"));
    el.onclick = e => { e.stopPropagation(); if (e.target === el) mixer(false); }; // 外をさわると、閉じる
    paint();
  }

  // ---------------- 写しの声（VOICEVOX で前もって作った音。tools/voice/koe.mjs） ----------------
  //   言い分が消えるたびに、棒読み → 人の話し方になり、こもった音も晴れていく
  const VO = (() => {
    const list = new Set(window.KOE_VOICE?.list || []), bufs = new Map();
    let now = null, turn = 0, from = 0, mouth = false, said = "", hum = null, taste = null;
    const hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
    // 台詞の番号。章の写しは、姿の段（r0〜r8）ごとに話し方がちがう。ほかの声は、いつも同じ（g）。安藤だけは、はじめに作った番号のまま（消えた言い分の数）
    const key = raw => (raw[0] === "安" ? `${hash(raw.slice(2))}_${S.lies}` : `${hash(raw)}_${raw[0] === D.who ? "r" + (S.vo ?? Math.round(resOf(S.lies))) : "g"}`);
    // 人の声に近いか（0〜1）：こもり方が変わる
    const human = k => ST.cast[k].human ?? (k !== D.who ? 1 : (S.vo ?? resOf(S.lies)) / 8);
    const VER = document.querySelector('script[src*="voice/koe/index.js"]')?.src.match(/\?.*$/)?.[0] || ""; // 作り直した声が、前のまま鳴らないように
    const load = k => {
      if (!bufs.has(k)) bufs.set(k, fetch(`voice/koe/${k}.mp3${VER}`).then(r => r.arrayBuffer()).then(a => SND.ac.decodeAudioData(a)).catch(() => (bufs.delete(k), null)));
      return bufs.get(k);
    };
    // 台詞の何文字目を、いつ話すか（秒）：声の中の長い切れ目を「、。」に当てはめて、あいだは等分する
    //   名前の空白は、間と数えない（数えていて「望月 透ですね」がもたつき、「ダウンロードして」が一瞬で出ていた。2027/1/1 nitoka「ここの文字気持ち悪いリズムで出てくるから気をつけて。」）
    const HALT = /[、。？！…][、。？！…\s]*/g, maps = new WeakMap();
    const beats = (raw, buf, sec) => {
      if (buf && maps.has(buf)) return maps.get(buf);
      const s = raw.slice(2), cut = [...s.matchAll(HALT)].map(m => [m.index, m.index + m[0].length]).filter(c => c[0] > 0 && c[1] < s.length);
      // [文字, 秒]。声がないときは、「、。」を7文字ぶんの間とみなす
      let pts = [[0, 0]], z0 = 0, i0 = 0;
      for (const c of cut) { z0 += c[0] - i0; pts.push([c[0], z0]); z0 += 7; i0 = c[1]; pts.push([i0, z0]); }
      z0 += s.length - i0; pts.push([s.length, z0]); for (const q of pts) q[1] *= (sec || 1) / z0;
      if (buf) {
        const d = buf.getChannelData(0), n = Math.round(buf.sampleRate / 100), lv = [];
        for (let i = 0; i + n <= d.length; i += n) { let v = 0; for (let k = 0; k < n; k += 2) v += d[i + k] ** 2; lv.push(Math.sqrt(v / (n / 2))); }
        const th = Math.max(...lv) * 0.03, on = i => lv[i] > th, a = lv.findIndex((_, i) => on(i)); let z = lv.length - 1; while (z > a && !on(z)) z--;
        const gaps = []; for (let i = a, q = -1; i <= z; i++) { if (!on(i)) { if (q < 0) q = i; } else if (q >= 0) { gaps.push([q / 100, i / 100]); q = -1; } }
        const got = gaps.sort((x, y) => y[1] - y[0] - x[1] + x[0]).slice(0, cut.length).sort((x, y) => x[0] - y[0]);
        pts = [[0, a / 100], ...(got.length === cut.length ? cut.flatMap((c, i) => [[c[0], got[i][0]], [c[1], got[i][1]]]) : []), [s.length, z / 100]];
      }
      // 漢字の多い句は、声に合わせると字だけ遅くなる。台詞ぜんぶの速さの平均より、大きくは遅らせない（句の頭は、いつも声とそろう）
      const W = (a, b) => s.slice(a, b).replace(/\s/g, "").length; let len = 0, sum = 0;
      for (let k = 1; k < pts.length; k += pts.length > 2 ? 2 : 1) { len += W(pts[k - 1][0], pts[k][0]); sum += pts[k][1] - pts[k - 1][1]; }
      const f = i => { let k = 1; while (k < pts.length - 1 && pts[k][0] < i) k++; const [a, b] = [pts[k - 1], pts[k]], w = W(a[0], b[0]); const v = (b[1] - a[1]) / Math.max(1, w); return a[1] + (k % 2 ? Math.min(v, (1.12 * sum) / Math.max(1, len)) : v) * W(a[0], Math.min(b[0], Math.max(a[0], i))); };
      if (buf) maps.set(buf, f);
      return f;
    };
    const stop = () => { turn++; if (now) { try { now.stop(); } catch {} now = null; SND.duck(1); } };
    return {
      get on() { return SND.mix("v") > 0; }, // 音量の画面で、声を 0 にすると、声なしで進む
      has(raw) { return !!SND.ac && VO.on && SND.on && !FAST && !!ST.cast[raw[0]] && !ST.cast[raw[0]].mute && list.has(key(raw)); },
      // これから言いそうな台詞を、先に読んでおく
      warm(texts) { if (SND.ac && VO.on && !FAST) for (const t of texts) if (ST.cast[t[0]] && !ST.cast[t[0]].mute) { const k = key(t); if (list.has(k)) load(k); } },
      async play(raw) {
        stop();
        const k = key(raw), id = turn;
        if (!SND.ac || !VO.on || !SND.on || FAST || !list.has(k) || ST.cast[raw[0]]?.mute) return;
        const b = await load(k);
        if (!b || id !== turn) return;
        const ac = SND.ac;
        const src = ac.createBufferSource(), lo = ac.createBiquadFilter(), hi = ac.createBiquadFilter(), g = ac.createGain(), t = human(raw[0]);
        src.buffer = b;
        lo.type = "lowpass";
        lo.frequency.value = 2300 * Math.pow(5.2, t);
        hi.type = "highpass";
        hi.frequency.value = 380 - 300 * t;
        g.gain.value = 0.68 - 0.08 * t;
        src.connect(lo).connect(hi).connect(g).connect(SND.out);
        // 前の効果音がまだ鳴っていたら、引かせてから話し始める（2026/12/28 録って測ったら、声の頭 0.2 秒に重なっていた）
        const gap = SND.ringing ? 0.17 : 0;
        SND.fade();
        src.start(ac.currentTime + gap);
        window.KOE_LOG?.push([performance.now(), "声", raw.slice(2)]);
        mouth = raw[0] === D.who;
        said = raw;
        now = src;
        from = ac.currentTime + gap;
        SND.duck(0.6);
        src.onended = () => { if (now === src) { now = null; SND.duck(1); } };
      },
      stop,
      // いま鳴っている声の大きさ（0〜1）。写しの口を動かす
      level() {
        if (!now || !mouth) return 0;
        const d = now.buffer.getChannelData(0), r = now.buffer.sampleRate, i = Math.max(0, Math.floor((SND.ac.currentTime - from) * r));
        let v = 0;
        for (let k = 0; k < 900; k += 3) v += (d[i + k] || 0) ** 2;
        return Math.min(1, Math.sqrt(v / 300) * 6);
      },
      // 案内の声の波と、台詞のどこを話しているか（annai.js）。声を切っているときは、字の長さだけ、口を動かす
      hum(raw) { hum = { raw, at: performance.now(), sec: (raw.length + (window.Annai?.words(raw) ? 6 * (raw.slice(2, -1).match(HALT) || []).length : 0)) * 0.13 }; },
      wave() {
        const w = new Float32Array(64);
        if (now && said[0] === "千") {
          hum = null;
          const d = now.buffer.getChannelData(0), at = SND.ac.currentTime - from, i = Math.floor(at * now.buffer.sampleRate);
          if (at < 0) return null;
          let v = 0;
          for (let k = 0; k < 64; k++) { w[k] = (d[i + k * 9] || 0) * 3.2 * Math.sin(((k + 0.5) / 64) * Math.PI); v += (d[i + k * 14] || 0) ** 2; }
          return { raw: said, at, dur: now.buffer.duration, when: beats(said, now.buffer), level: Math.min(1, Math.sqrt(v / 64) * 5), wave: w };
        }
        const t = hum ? (performance.now() - hum.at) / 1000 : 1e9;
        if (!hum || t > hum.sec) return null;
        const l = /^.:…+$/.test(hum.raw) ? 0 : 0.3 + 0.5 * Math.abs(Math.sin(t * 10.5)) * Math.abs(Math.sin(t * 2.4 + 1)); // 「…………」は、口を動かさない
        for (let k = 0; k < 64; k++) w[k] = l * Math.sin(k * 0.9 + t * 60) * Math.sin(k * 0.31 + t * 9) * Math.sin(((k + 0.5) / 64) * Math.PI);
        return { raw: hum.raw, at: t, dur: hum.sec, when: beats(hum.raw, null, hum.sec), level: l, wave: w };
      },
      // ためしに、案内の声を鳴らす（何か話しているときは、その声で分かるので鳴らさない）
      async taste() {
        if (!SND.ac || !SND.on || !VO.on || now) return;
        const b = await load(key("千:呼びました？"));
        if (!b || now) return;
        const s = SND.ac.createBufferSource(), g = SND.ac.createGain();
        try { taste?.stop(); } catch {}
        taste = s; s.buffer = b; g.gain.value = 0.6; s.connect(g).connect(SND.out); s.start();
      },
    };
  })();

  // ---------------- 一文を出す ----------------
  const deck = $("deck");
  new ResizeObserver(() => ($("talk").scrollTop = 1e9)).observe($("talk")); // 箱の大きさが変わったら、いちばん下へ
  const mode = m => {
    // 会話は、いまの話題のぶんだけ。話題の中は全部さかのぼれて、次の話題になったら前のは消す（2026/12/28 nitoka「その時の話題だけ遡れればいいんだって」）
    if (m === "wait" && !deck.classList.contains("wait")) $("talk").innerHTML = "";
    for (const c of ["exam", "asking", "choosing", "wait", "tell"]) deck.classList.toggle(c, c === m);
    $("frame").classList.toggle("tight", m === "exam" || m === "asking" || m === "tell");
    if (m === "tell") about();
    if (m === "exam" || m === "asking" || m === "choosing") { about(); AN?.aside(); }
  };
  // いま、何の話をしているか：会話の上に、言い分（問い）を出しておく
  function about(tag, text, sub) {
    const el = $("about");
    el.classList.toggle("on", !!text);
    $("app").classList.toggle("diving", !!text);
    if (!text) return;
    el.querySelector("small").textContent = tag;
    el.querySelector("i").textContent = sub || "";
    words(el.querySelector("b"), text);
  }
  let typing = null, tapped = null;
  // 言葉の途中で折り返さないように、ひとかたまりごとに分ける
  const seg = window.Intl?.Segmenter ? new Intl.Segmenter("ja", { granularity: "word" }) : null;
  // 人の名前は、途中で折らない
  function whole(list) {
    for (const n of names ||= ["真壁 みなと", ...Object.values(ST.cast).map(c => c.name).filter(x => / /.test(x))]) {
      for (let from = 0, at; (at = list.join("").indexOf(n, from)) >= 0; from = at + n.length) {
        let i = 0, len = 0;
        while (len + list[i].length <= at) len += list[i++].length;
        let j = i, end = len;
        while (end < at + n.length) end += list[j++].length;
        list.splice(i, j - i, list.slice(i, j).join(""));
      }
    }
    return list;
  }
  let names = null;
  // つなぐ決まり：助詞・語尾は前の言葉に／「お・ご・何・一」のような一文字は次の言葉に／「者・室・目・分」のような一文字は前の言葉に／数字と単位／記号は前に
  const KANA = /^[ぁ-んー]+$/, MARK = /^[、。，．,.？！?!」』）…]+$/;
  const UNIT = /^([階時分日月年人名台回枚つ万億本度段番通円件秒倍割歳個杯行通丁]|センチ)/;
  function phrases(text) {
    if (!seg) return [text];
    const out = [];
    let end = true;
    for (const { segment: w } of seg.segment(text)) {
      const last = out[out.length - 1] ?? "", sum = last.length + w.length;
      const glue = last && (MARK.test(w) || /^[「『（]+$/.test(last)
        || (!end && KANA.test(w) && !/を$/.test(last) && sum <= (w.length < 3 ? 17 : 11))
        || (!end && /(^|[^一-龥])[一-龥おご]$/.test(last) && last.length < 4)
        || (!end && /^[一-龥]$/.test(w) && /[一-龥0-9]$/.test(last) && sum < 9)
        || (/[0-9]$/.test(last) && UNIT.test(w)) || (/[0-9][時月:.,]$/.test(last) && /^[0-9]/.test(w)));
      if (glue) out[out.length - 1] += w; else out.push(w);
      end = /[、。？！　 ]…*$/.test(out[out.length - 1]);
    }
    return whole(out);
  }
  function words(el, text) {
    el.innerHTML = "";
    for (const w of phrases(text)) { const s = document.createElement("span"); s.textContent = w; el.append(s); }
  }
  // 札の一文（言い分・問い）
  function put(tag, title, text, ask) {
    $("pAsk").textContent = ask || "";
    $("pTag").textContent = tag;
    $("pTitle").textContent = title || "";
    $("line").setAttribute("aria-label", text);
    words($("line"), text);
  }
  // 言い分を話すところ：会話の続きにはしないで、あとで「潜る・暴く」を選ぶときと同じ札に、一つずつ出す
  //   （2026/12/30 nitoka「どこからが証言か分からない。」。前は、ふつうの会話と同じ見た目で、下に続けて出していた）
  function tell(v, who, text, [t, k, tag, of]) {
    put(tag || "言い分", t.title, text);
    $("deck").classList.toggle("more", !!tag);
    const step = FAST ? 0 : 38, line = $("line"), rail = $("rail");
    let n = 0;
    for (const s of line.children) s.innerHTML = [...s.textContent].map(ch => { const h = `<b style="animation-delay:${n}ms">${ch}</b>`; n += /[、。？！]/.test(ch) ? step * 5 : ch === "…" ? step * 4 : step; return h; }).join("");
    rail.innerHTML = "";
    for (let i = 0; i < (of || k + 1); i++) rail.append(Object.assign(document.createElement("button"), { type: "button", tabIndex: -1, className: "seen" + (i === k ? " on" : "") }));
    window.KOE_LOG?.push([performance.now(), "文字", v, text]);
    const end = performance.now() + n + 60;
    typing = () => {
      if (performance.now() >= end) return false;
      line.querySelectorAll("b").forEach(b => { b.style.animation = "none"; b.style.opacity = 1; });
      return true;
    };
  }
  // 会話を一つ足す。前の会話は、薄くなって上へ送られる
  function bubble(v, who, text) {
    const m = document.createElement("div"), w = document.createElement("span"), p = document.createElement("p");
    m.dataset.w = who;
    m.className = "m " + v + (v === "you" && /！/.test(text) ? " loud" : "");
    w.className = "w";
    w.textContent = who;
    if (who) m.append(w);
    m.append(p);
    return [m, p];
  }
  function talk(v, who, text, sync) {
    const [m, p] = bubble(v, who, text), box = $("talk");
    for (const x of box.children) x.classList.add("past");
    box.append(m);
    const step = FAST ? 0 : v === "you" || v === "bro" ? 38 : v === "shisho" || v === "me" || v === "note" ? 20 : 30;
    let t = 0;
    for (const w of phrases(text)) {
      const s = document.createElement("span");
      for (const ch of w) {
        const b = document.createElement("b");
        b.textContent = ch;
        b.style.animationDelay = t + "ms";
        s.append(b);
        t += /[、。,.？！?!]/.test(ch) ? step * 5 : ch === "…" ? step * 4 : step;
      }
      p.append(s);
    }
    follow(); // 文字の場所は先に空いているので、並び終わるまで動かない
    // 師匠と自分の吹き出しは、送られたときに1回鳴る
    if (v === "shisho" || v === "me") SND.send(v === "shisho" ? "s" : "m", !/[^、。,.\s…！？!?─]/.test(text));
    window.KOE_LOG?.push([performance.now(), "文字", v, text]);
    const end = performance.now() + t + 60;
    // 案内が、言葉ごとに機械へ化ける台詞：字も、声と同時に出す（2026/12/30 nitoka「文字に合わせても欲しい」）
    if (sync) {
      const bs = [...p.querySelectorAll("b")], t0 = performance.now(); let n = 0, got = false, done = false;
      for (const b of bs) { b.style.animation = "none"; b.style.animationDelay = "0s"; }
      const out = k => { for (; n < Math.min(k, bs.length); n++) bs[n].style.animation = ""; if (n >= bs.length) done = true; };
      const f = () => {
        if (done || !p.isConnected) return;
        const w = VO.wave();
        if (w?.raw === sync) { got = true; let k = n; while (k < bs.length && w.when(k) <= w.at + 0.04) k++; out(k); }
        else if (w || got || performance.now() - t0 > 1800) return out(bs.length);
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
      typing = () => { if (done) return false; out(bs.length); return true; };
      return;
    }
    typing = () => {
      if (performance.now() >= end) return false;
      p.querySelectorAll("b").forEach(b => { b.style.animation = "none"; b.style.opacity = 1; });
      return true;
    };
  }
  function parse(raw) {
    const [v, who] = voice(raw[0]), body = raw.slice(2).replace(/\{handle\}/g, handle()).replace(/\{stat\.(\w+)\}/g, (_, k) => stat(k));
    const t = body.replace(/──/g, "――"); // 「──」は、この字だと半分の幅で、漢字の「一」に見える。長い線の字で出す
    return { v, who, text: v === "shisho" ? shishou(t) : t };
  }
  // ms 待つ。さわったら、すぐ先へ（はじめの deaf ミリ秒は、前の台詞を送ったさわりとして数えない）
  function hold(ms, deaf = 500) {
    if (FAST) return wait(30);
    return new Promise(ok => {
      const t0 = performance.now(), end = () => { clearTimeout(id); tapped = null; ok(); };
      const id = setTimeout(end, ms);
      typing = null;
      tapped = () => { if (performance.now() - t0 > deaf) end(); };
    });
  }
  // 写しを取り出す：音が駆けあがるあいだに、足もとから描かれて、「とーん」で立つ。話し始めるのは、そのあと
  //   title があれば、言い分の題も、いっしょに落ちる
  //   線も写しも、音と同じに加速する（2026/12/27 nitoka「等速はださい。音が加速度的な感じだから、加速度的に頼むわ」）
  const rush = t => (Math.exp(9 * t) - 1) / (Math.exp(9) - 1); // 半分の時間でも1%、9割の時間で4割。最後の一瞬で走りきる（2026/12/28 nitoka「もっともっと加速度的でいい」）
  const HIT = 1940; // 響きがふくらむ時刻（ミリ秒。docs/sfx/extract-*.mp3 は、どの候補もここにそろえてある）
  //   もう出ているとき（次の幕の言い分）は、写しはそのまま。左右から来た光が体に吸いこまれて、題が出る（2027/1/1 nitoka「こう言う人になってから、…消えて、また人になるのはあってない感じがする。」）
  async function wake(title) {
    const here = S.awake;
    S.awake = true;
    S.opened = S.act;
    const el = $("open");
    deck.classList.add("hide");
    el.querySelector("b").textContent = title || "";
    if (title) el.classList.add("on");
    SND.play("extract");
    if (D.device && !AN?.on) setTimeout(() => AN?.wake({ tie: 1 }), FAST ? 0 : 1050); // 千里眼は、体を持たない。ドットの表示器で出る（annai.js）
    SLICE.dim(1, FAST ? 1 : 500);
    SLICE[here ? "gather" : "tune"](FAST ? 1 : HIT); // もう立っているときは、左右から来た光が体に吸いこまれるだけ（写しは消えない）。はじめて出てくるときは、 細い光の線が、加速しながら体の形に集まって、響きがふくらむ所（HIT）で写しになる
    const line = el.querySelector("i"), run = Array.from({ length: 121 }, (_, i) => rush(i / 120));
    const a = line.animate(run.map(v => ({ width: `${v * 100}%`, height: `${1 + v}px` })), { duration: FAST ? 1 : HIT, fill: "both" });
    await hold(HIT);
    a.cancel();
    if (here) SLICE.glow(FAST ? 1 : 1500);
    else SLICE.clear(FAST ? 1 : 700, FAST ? 1 : 1500); // 線がふわっと太くなり、輪が水面のように広がって、音の余韻といっしょに落ちつく
    if (!S.gone) for (const x of ["plate", "frame"]) $(x).classList.remove("hide");
    el.classList.add("land");
    await hold(title ? 1700 : 900, 350);
    if (title && !FAST) { el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: "none" }); await hold(360); }
    el.classList.remove("on", "land");
    deck.classList.remove("hide");
  }
  // 話の続きの言い分：音は鳴らさず、題だけ静かに出す
  async function titled(title) {
    const el = $("open");
    deck.classList.add("hide");
    el.querySelector("b").textContent = title;
    el.classList.add("on", "calm");
    await hold(1500);
    el.classList.remove("on", "calm");
    deck.classList.remove("hide");
  }
  async function say(raw, inTest) { // inTest … [言い分のまとまり, 何番目か]
    const { v, who, text } = parse(raw), voiced = VO.has(raw);
    S.log.push([v, who, text]);
    mode(inTest ? "tell" : "wait");
    if (!voiced) VO.stop();
    if (v === "you" && !S.awake) { VO.warm([raw]); await wake(); }
    // 前の効果音が落ちてから（声なら、鳴り終わりかけてから）話し始める。急ぐ人は、さわれば待たない
    const left = SND.left(voiced);
    if (left > 60) await hold(left, 250);
    if (inTest) tell(v, who, text, inTest);
    else talk(v, who, text, !FAST && raw[0] === "千" && AN?.on && window.Annai.words(raw) ? raw : null);
    if (voiced) VO.play(raw);
    else if (raw[0] === "千") VO.hum(raw);
    if (!D.device && !CROWD.on) AN?.beside(raw);
    if (v === "shisho" || v === "me") AN?.hear(v === "me" ? [0.8, 0.9] : [-0.8, 0.9], raw); // 案内は、話している人のほうを見て、顔で返事をする（パソコンでは、待ちくたびれると一人で遊ぶ）
    else if (raw[0] === "千") AN?.hear(null);
    if (v === "you" && /！/.test(text)) SLICE.jolt();
    const go = S.go;
    S.go = 0;
    await new Promise(ok => {
      tapped = ok;
      if (!go || FAST) return;
      deck.classList.add("auto");
      const t0 = performance.now(); let got = false, end = 0;
      const f = now => {
        if (tapped !== ok) return;
        const on = VO.wave()?.raw === raw;
        got ||= on;
        if (!on && !end && (got || now - t0 > 2500)) end = now;
        if (end && now - end > go) return ok();
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    deck.classList.remove("auto");
    tapped = null;
  }
  // ---------------- 会話をさかのぼる ----------------
  //   どこでホイールを回しても・3D の上を指でなぞっても、なめらかに動く（2026/12/28 nitoka「スムーズに戻れない、戻れる時と戻れないときがある」）
  let gliding = 0, glideTo = 0;
  const edge = () => $("talk").scrollHeight - $("talk").clientHeight, back = () => edge() - $("talk").scrollTop;
  const halt = () => { cancelAnimationFrame(gliding); gliding = 0; };
  const jump = () => { halt(); $("talk").scrollTop = edge(); };
  // 新しい台詞を、いちばん下に出す。スマホで指の動きと重なって下まで行かないことがあるので、少しのあいだ確かめ続ける
  //   （2026/12/28 nitoka の画面で、次の吹き出しが下に隠れていた）。自分でさかのぼり始めたら、やめる
  let chase = 0;
  function follow() {
    const id = ++chase, end = performance.now() + 700;
    jump();
    const f = () => {
      if (id !== chase || gliding) return;
      if (back() > 1) $("talk").scrollTop = edge();
      if (performance.now() < end) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }
  for (const e of ["wheel", "touchmove"]) addEventListener(e, () => chase++, { passive: true });
  function glide(to, ms = 220) {
    halt();
    const box = $("talk"), from = box.scrollTop, t0 = performance.now();
    glideTo = Math.max(0, Math.min(edge(), to));
    const f = now => {
      const t = Math.min(1, Math.max(0, now - t0) / ms);
      box.scrollTop = from + (glideTo - from) * (1 - (1 - t) ** 3);
      gliding = t < 1 ? requestAnimationFrame(f) : 0;
    };
    gliding = requestAnimationFrame(f);
  }
  const nudge = d => glide((gliding ? glideTo : $("talk").scrollTop) + d);
  const canBack = () => S && !$("term").classList.contains("on") && deck.classList.contains("wait") && !F && !$("logs").classList.contains("on");
  // さわったら：出ている途中なら全部出す。出終わっていたら次へ
  function tap() {
    if ($("term").classList.contains("on")) return tapped?.();
    // さかのぼっていたら、まず今の台詞へ戻る。戻る途中でもう一度さわったら、すぐ戻りきる
    if (back() > 24) return gliding && glideTo >= edge() ? jump() : glide(edge(), 280);
    if (!tapped) return;
    if (typing && typing()) { typing = null; return; }
    const f = tapped;
    f();
  }

  // ---------------- 言い分が消える ----------------
  function walk(steps, f) {
    for (const s of steps || []) {
      if (typeof s !== "object") continue;
      f(s);
      for (const k of ["test", "point", "choose"]) if (s[k]) { walk(s[k].after, f); for (const e of s[k].each || []) if (!e.alt) walk(e.then, f); walk(s[k].then, f); }
      if (s.if) walk(s.then, f);
    }
  }
  function count(steps) { let n = 0; walk(steps, s => s.lie && n++); return n; }
  const resOf = n => (D.look ? D.look[Math.min(n, D.look.length - 1)] : (n / (S.total || 1)) * 8); // 写しの段（slice.src.js の LOOK。0〜8）
  function stackLie(text, still) {
    const p = document.createElement("p"), s = document.createElement("span");
    for (const w of phrases(text)) { const u = document.createElement("u"); u.textContent = w; s.append(u); }
    p.append(s);
    p.dataset.t = text;
    if (still) p.style.animation = "none";
    $("lies").append(p);
    const all = [...$("lies").children];
    all.forEach((x, i) => x.classList.toggle("old", i < all.length - 3));
  }
  const anim = (el, kf, ms, easing = "ease", delay = 0) => el.animate(kf, { duration: FAST ? 1 : ms, delay: FAST ? 0 : delay, easing, fill: "both" }).finished;
  async function strike(text, soft) {
    const lay = $("lay"), [a, b] = lay.querySelectorAll(".li"), bar = lay.querySelector(".bar"), slash = lay.querySelector(".slash");
    if (S.gone) $("plate").classList.add("hide");
    const deg = -Math.atan2(28, Math.min(innerWidth - 36, 900)) * 57.3;
    deck.classList.add("hide");
    $("plate").classList.add("hide");
    VO.stop();
    words(a, text);
    words(b, text);
    lay.classList.add("on");
    SND.fade(0.3);
    SND.hush(2500);
    if (!soft) SND.play("break"); // 1.0秒で、いちばん大きく鳴る（逆回しで吸いこんで、落ちる）
    // 「人に近づいた」は 2.6秒かけて満ちる。描き直しの線が顔に届くとき（切れてから 1.8秒）に、いちばん大きくなるように
    setTimeout(() => SND.play("human"), FAST ? 1 : 200);
    SLICE.freeze(FAST ? 1 : 1500);
    SLICE.dim(0.5, FAST ? 1 : 800);
    for (const x of $("lies").querySelectorAll(".true")) x.classList.add("off");
    for (const x of [a, b]) anim(x, [{ opacity: 0, transform: "scale(1.12)" }, { opacity: 1, transform: "none" }], 700, "cubic-bezier(.2,.7,.1,1)");
    bar.style.rotate = slash.style.rotate = deg + "deg";
    await anim(bar, [{ scale: "0 1" }, { scale: "1 1" }], 1000, "cubic-bezier(.8,0,.9,.4)");
    // 線に沿って、斜めに切れて、ずれて落ちる
    const r = resOf(++S.lies);
    SLICE.dim(1, FAST ? 1 : 200);
    const done = SLICE.cut(r, S.lies === S.total ? 1.25 : 1);
    SLICE.mood(D.cold ? "calm" : S.lies === S.total ? "final" : S.cry ? "cry" : "hurt");
    SND.stage(S.lies / S.total);
    anim(slash, [{ scale: "1 .02", opacity: 1 }, { scale: "1 1", opacity: 0.9, offset: 0.25 }, { scale: "1 0", opacity: 0.9 }], 420, "cubic-bezier(.2,.8,.2,1)");
    anim(a, [{ transform: "none", opacity: 1 }, { transform: "translate(-26px,-12px)", opacity: 1, offset: 0.35 }, { transform: "translate(-70px,-46px)", opacity: 0 }], 900, "cubic-bezier(.1,.8,.3,1)");
    anim(b, [{ transform: "none", opacity: 1 }, { transform: "translate(26px,14px)", opacity: 1, offset: 0.35 }, { transform: "translate(70px,90px) rotate(4deg)", opacity: 0 }], 900, "cubic-bezier(.1,.8,.3,1)");
    anim(bar, [{ opacity: 1 }, { opacity: 0 }], 500, "ease", 260);
    await wait(900);
    stackLie(text);
    plate(true);
    if (!S.gone) $("plate").classList.remove("hide");
    if (!FAST) await done; else await wait(30);
    lay.classList.remove("on");
    for (const x of [a, b, bar, slash]) x.getAnimations().forEach(y => y.cancel());
    deck.classList.remove("hide");
  }
  // 名札：言い分が一つ消えるごとに、目盛りが一つ点く
  function plate(fresh) {
    $("plRole").textContent = S.plate?.role ?? D.role ?? "";
    $("plName").textContent = S.plate?.name ?? D.name ?? "";
    $("plSeg").innerHTML = "";
    // 点いた分だけ見せる。あといくつあるかは、見せない（2026/12/27 nitoka「後何個謎があるか分かるのは好きくない」「光の部分だけ表示して」）
    for (let i = 0; i < S.lies; i++) {
      const x = document.createElement("i");
      x.className = "on" + (fresh && i === S.lies - 1 ? " new" : "");
      $("plSeg").append(x);
    }
  }
  // 名札の所属が、その場で書きかわる（2026/12/30 nitoka「所属IT統括部だけど、ＩＴ統括部じゃなかったですってなって」「所属が変わって」）
  async function role(text) {
    const el = $("plRole"), was = [...el.textContent], to = [...text];
    S.plate = { name: S.plate?.name ?? D.name, role: text };
    if (FAST) return plate();
    deck.classList.add("hide");
    $("plate").classList.remove("hide");
    $("plate").classList.add("turn");
    await wait(500);
    SND.play("sen");
    el.classList.add("cut"); // 前の所属に、線が引かれる
    await wait(780);
    el.classList.remove("cut");
    const noise = "■▓▒░";
    for (let f = 0; f <= to.length + 5; f++) {
      el.textContent = Array.from({ length: Math.max(to.length, f > to.length ? 0 : was.length) }, (_, i) => (i < f - 5 ? to[i] ?? "" : i < f ? noise[(i * 7 + f) % 4] : was[i] ?? "")).join("");
      await wait(46);
    }
    plate();
    await wait(1100);
    $("plate").classList.remove("turn");
    deck.classList.remove("hide");
  }
  // 30分の帯：カメラが止まっていたあいだに、望月がどこにいたかを、時刻の上に並べる
  //   { obi: { door, car, cam, shift, hole } } … 出しておくもの。shift で、カメラの帯だけ31分前へすべる　{ obi: null } でしまう
  async function obi(o) {
    const el = $("obi");
    if (!o) { el.classList.remove("on"); SLICE.dim(1, FAST ? 1 : 500); return wait(400); }
    const first = !el.classList.contains("on"), had = el.dataset.k || "";
    if (first) SLICE.dim(0.35, FAST ? 1 : 500);
    el.classList.add("on");
    for (const k of ["door", "car", "cam", "shift", "hole"]) el.classList.toggle(k, !!o[k]);
    el.dataset.k = Object.keys(o).join();
    if (o.shift && !/shift/.test(had)) SND.play("break"); else if (!o.still) SND.play("sen");
    await wait(first ? 900 : o.shift && !/shift/.test(had) ? 1500 : 750);
  }
  // 記録を、言い分にぶつける：斜めの帯で切りこむ（2026/12/22 nitoka「あの突きつけるのカットインとかよかった」）
  //   当たると、帯が白く光って、写しの動きが止まる
  async function overlay(act, liText, good) {
    const el = $("cut"), band = el.querySelector(".band"), to = el.querySelector(".to");
    deck.classList.add("hide");
    band.querySelector("small").textContent = handle();
    words(band.querySelector("b"), act.text);
    words(to, liText || "");
    el.classList.add("on");
    SND.play("show");
    if (D.device && good) AN?.show("face", "stare");
    SLICE.freeze(FAST ? 1 : 900);
    SLICE.zoom(true, 0.8);
    anim(el.querySelector(".bk"), [{ opacity: 0 }, { opacity: 1 }], 160);
    if (liText) anim(to, [{ opacity: 0, transform: "translateX(40px)" }, { opacity: 1, transform: "none" }], 420, "cubic-bezier(.1,.8,.1,1)", 220);
    await anim(band, [{ translate: "-110% 0" }, { translate: "0 0" }], 300, "cubic-bezier(.1,.9,.2,1)");
    await wait(850);
    if (good) {
      SND.play("blind", 0.9); // 静かな出だしを飛ばして、1.3秒で満ちる
      await wait(500);
      band.classList.add("hit");
      SLICE.jolt();
      await wait(1100);
    }
    await anim(band, good ? [{ scale: "1 1" }, { scale: "1 .01" }] : [{ translate: "0 0" }, { translate: "110% 0" }], 260, "cubic-bezier(.7,0,.9,.3)");
    el.classList.remove("on");
    band.classList.remove("hit");
    for (const x of [band, to, el.querySelector(".bk")]) x.getAnimations().forEach(y => y.cancel());
    SLICE.zoom(false);
    deck.classList.remove("hide");
  }
  // 本当だったと分かる：線が外れる
  async function truth(text) {
    const p = [...$("lies").children].find(x => x.dataset.t === text);
    if (!p) return;
    S.truth.add(text);
    p.classList.remove("old");
    p.classList.add("true");
    await wait(2600);
  }

  // ---------------- 回線（外すと1本ずつ細くなる） ----------------
  const LINK = 5;
  function link(n, hit) {
    S.link = n;
    const box = $("link");
    box.classList.toggle("low", n <= 2);
    box.classList.toggle("hit", !!hit);
    box.querySelectorAll("i").forEach((x, i) => { x.classList.toggle("off", i >= n); x.classList.toggle("gone", !!hit && i === n); });
  }
  async function miss(list) {
    mode("wait"); // 待つあいだは、手のボタンを押せないように
    SND.play("miss");
    SLICE.stare();
    if (D.device) AN?.show("face", "smug", "tilt");
    link(S.link - 1, true);
    G.stat.miss++;
    await wait(700); // 「外れ」の音と、見返す動きを見せてから、口を開く
    if (S.link <= 0) {
      const vol = SND.vol; // つなぎ直したら、その場面の大きさに戻す
      SND.music(0, 0.1);
      await wait(900);
      $("caught").classList.add("on");
      await new Promise(ok => ($("cGo").onclick = ok));
      $("caught").classList.remove("on");
      SND.music(vol);
      // つなぎ直す：音が駆けあがるあいだに、回線が1本ずつ戻る
      const w = wake();
      for (let i = 1; i <= LINK; i++) { await wait([800, 510, 330, 215, 145][i - 1]); link(i); } // 間も、音に合わせて詰まっていく
      await w;
      return run(D.relink || ST.relink);
    }
    if (!G.warned) { G.warned = true; if (D.firstMiss) return run(D.firstMiss); }
    const pool = list || D.miss || ST.miss;
    await run(pool[S.missN++ % pool.length]);
  }

  // ---------------- 言い分を調べる・示す・選ぶ ----------------
  const turned = p => Math.abs(((p.rot % 360) + 360) % 360 - 180) < 50; // 紙を、さかさに回しているか
  const muki = p => G.flags[turned(p) ? "add" : "delete"]("turned"); // 返事を { if: "turned" } で出し分ける
  // 記録の一か所（pick）が、答え（ans）に合うか
  // 言い分（l）は、広く受ける。言い分のほうで止めると、遊ぶ人の気が散る（2027/1/1 nitoka「暴く場所が違いそうだって何気にストレスだから。受けは広くとっておいた方がいいでしょ」「これは全部にいえることね」）
  //   see … その言い分が画面に出てから、正解になる（それまでは near の返事）
  function hit(ans, pick, line, shown) {
    return ans.some(a => a.f === pick.f && (!a.s || a.s.includes(pick.s)) && (a.l == null || line == null || a.l.includes(line)) && (a.see == null || !shown || shown.includes(a.see)) && (!a.turn || turned(pick)));
  }
  const nearOf = (near, pick, line) => near && (near[`${line}|${pick.f}|${pick.s}`] || near[`${pick.f}|${pick.s}`] || near[pick.f]);
  // 師匠に相談：1・2回目はつぶやき、3回目から本当のヒント。話す中身は、言い分・問いごとに別。
  // 回数は、同じ尋問（unit）の中なら、どの言い分で聞いても続きから数える（2026/12/30 nitoka「回数を共通にする」）
  async function hint(place, text, unit = place) {
    const list = place.hint || [], n = (S.hints.get(unit) || 0);
    S.hints.set(unit, n + 1);
    G.stat.hint++;
    if (text) about("師匠に相談", text);
    await run([].concat(list[Math.min(n, list.length - 1)] || "師:……考えてる。"));
  }
  // 使い方を、言い分とボタンを見せたまま話す。話しているボタンだけが光る。最後の一言が出たら、もう押せる（押すか、ほかをさわると消える）
  async function coach(list) {
    deck.classList.add("coach");
    lit("");
    await wait(700); // まず、画面が出たのを見せる
    for (const [k, s] of list.entries()) {
      const { v, who, text } = parse(s.t);
      if (!s.keep) $("talk").innerHTML = "";
      lit(s.on);
      S.log.push([v, who, text]);
      talk(v, who, text);
      deck.classList.toggle("free", k === list.length - 1);
      await new Promise(ok => (tapped = ok));
      tapped = null;
      if (!deck.classList.contains("coach")) return;
    }
    uncoach();
  }
  const lit = on => { for (const id of ["hDive", "hShow", "hSee", "hHint"]) $(id).classList.toggle("lit", on === "all" || on === id); $("tray").classList.toggle("lit", on === "hSee"); }; // パソコンには「証拠」のボタンがない。左上の記録が光る
  const uncoach = () => { if (!deck.classList.contains("coach")) return; deck.classList.remove("coach", "free"); lit(""); const f = tapped; tapped = null; f?.(); };
  // t.each があれば、暴ける言い分がいくつもある。好きな順に崩せて、崩した言い分は札から消える（ラスボス）
  //   part … { l 暴ける言い分（書かなければ、どの言い分でも）, need 先に崩しておく言い分, off 崩れる言い分（書かなければ、暴いた言い分）, alt 同じ所へ着く別の道（崩した数には入れない） }
  async function test(t) {
    const all = t.lines.map((l, k) => ({ ...l, k, src: l })), done = new Set(), parts = t.each || [{ ans: t.ans, then: null }];
    // 潜る深さ：一度目は dive。deep がある言い分だけ、もう一度、奥へ潜れる。そこで、言い分が増えたり、こちらが聞かれたりする
    //   （2026/12/30 nitoka「全部寄り道なのはおかしいって。オモシロボタンじゃん。ただの」「こっからどう考えるかはそっち次第！！！」）
    const depth = new Map(), whole = l => (depth.get(l.k) || 0) >= (l.deep ? 2 : 1);
    let order = all.filter(l => !l.hide), stuck = !t.stuck;
    const ex = (S.exam = {
      k: 0, to: null,
      async add(k, drop) { // hide の言い分が、いま潜っている言い分のすぐあとに増える（drop … その言い分と入れかわる）
        const l = all[k];
        if (order.includes(l)) return;
        order.splice(order.findIndex(x => x.k === ex.k) + 1, 0, l);
        if (drop != null) order = order.filter(x => x.k !== drop);
        ex.to = k;
        if (!FAST) { deck.classList.add("hide"); await wait(350); deck.classList.remove("hide"); }
        SND.play("add");
        await say(`${D.who}:${l.t}`, [t, order.indexOf(l), drop != null ? "言い分が、変わった" : "言い分が、増えた", order.length]);
      },
    });
    VO.warm(order.map(l => `${D.who}:${l.t}`));
    if (S.opened !== S.act) await wake(t.title);
    else await titled(t.title);
    for (const [k, l] of [...order].entries()) { if (l.body) await body(l.body); await say(`${D.who}:${l.t}`, [t, k]); }
    await run(t.after);
    VO.warm(t.lines.flatMap(l => l.dive || []).filter(x => typeof x === "string"));
    let i = 0, taught = false;
    const seen = new Set();
    for (;;) {
      const lines = order.filter(l => !done.has(l.k));
      if (ex.to != null) i = lines.findIndex(l => l.k === ex.to);
      ex.to = null;
      i = Math.max(0, Math.min(i, lines.length - 1));
      const act = await new Promise(ok => {
        const draw = () => {
          mode("exam");
          seen.add(lines[i].k);
          if (lines[i].body) body(lines[i].body);
          const rail = $("rail");
          rail.innerHTML = "";
          lines.forEach((l, k) => {
            const b = document.createElement("button");
            b.type = "button";
            b.setAttribute("aria-label", `${k + 1}つ目の言い分`);
            b.className = (seen.has(l.k) ? "seen " : "") + (depth.get(l.k) && !whole(l) ? "under " : "") + (k === i ? "on" : "");
            const tx = document.createElement("span"); // パソコンでは、言い分を全部並べて見せる
            tx.textContent = l.t;
            b.append(tx);
            b.onclick = () => go(k);
            rail.append(b);
          });
          put("言い分", t.title, lines[i].t);
          const under = !!depth.get(lines[i].k) && !whole(lines[i]); // 一度潜って、まだ奥がある
          $("hDive").classList.toggle("under", under);
          $("hDive").innerHTML = under ? "<span>奥へ<small>もっと潜る</small></span>" : "<span>潜る<small>問いつめる</small></span>";
          $("pN").textContent = `${i + 1} / ${lines.length}`;
        };
        const go = k => { i = (k + lines.length) % lines.length; draw(); };
        S.go = d => { if (!deck.classList.contains("coach") || deck.classList.contains("free")) go(i + d); };
        $("hDive").onclick = () => ok("dive");
        $("hShow").onclick = async () => { const p = await openFiles(lines[i].t); if (p) ok(p); };
        $("hSee").onclick = async () => { const p = await openFiles(lines[i].t, null, { see: true }); if (p) ok(p); };
        $("hHint").onclick = () => ok("hint");
        draw();
        if (t.teach && !taught) { taught = true; coach(t.teach); }
      });
      uncoach();
      S.go = null;
      const line = lines[i];
      ex.k = line.k;
      if (act === "hint") { await hint(line.src, line.t, t); continue; }
      if (act === "dive") {
        const under = !!depth.get(line.k) && !whole(line);
        depth.set(line.k, under ? 2 : Math.max(1, depth.get(line.k) || 0));
        about("", line.t); // 何に潜っているかは、言い分だけで分かる（名札は外した。2026/12/31 nitoka「「もぐってる言い分」いらんかもね。」）
        G.stat.dive++;
        SND.play("press");
        SND.sink();
        SLICE.zoom(true, under ? 0.56 : undefined);
        $("app").classList.toggle("under", under);
        if (!S.cry) SLICE.mood("guard");
        await run(under ? line.deep : line.dive);
        SLICE.zoom(false);
        $("app").classList.remove("under");
        // 手詰まり：全部潜っても、崩す所がない
        if (!stuck && order.every(whole)) { stuck = true; about(); $("talk").innerHTML = ""; await run(t.stuck); }
        continue;
      }
      muki(act);
      const over = p => p.done || (p.off || []).some(k => done.has(k)); // もう済んだ・別の道で崩れた
      const part = parts.find(p => !over(p) && (p.need == null || done.has(p.need)) && (p.l == null || p.l === line.k) && hit(p.ans, act, line.k, lines.map(l => l.k))); // need … 先に崩しておく言い分（それまでは、はずれ）
      await overlay(act, line.t, !!part);
      if (part) {
        mode("wait");
        if (!t.each) return run(t.then);
        part.done = true;
        S.hints.delete(t); // 一つ崩したら、次の謎。相談も、つぶやきから
        await run(part.then);
        for (const k of part.off || [line.k]) done.add(k);
        if (parts.every(over)) { parts.forEach(p => (p.done = false)); return run(t.then); }
        await titled(t.again || t.title);
        continue;
      }
      about("疑った言い分", line.t, act.text);
      const n = nearOf(t.near, act, line.k);
      n ? await run(n) : await miss(t.miss);
    }
  }
  // 選んだ言葉で、こちらが足をすくわれる：回線が一本減る（はじめてなら、師匠が回線の説明だけする）
  async function lose() {
    const told = G.warned;
    G.warned = true;
    await miss([[]]);
    if (!told && S.link < LINK && D.firstMiss) await run(D.firstMiss.filter(x => x[0] === "師"));
  }
  async function point(t) {
    for (;;) {
      const act = await new Promise(ok => {
        mode("asking");
        put(t.tag, "", t.q, t.ask);
        $("hShow").onclick = async () => { const p = await openFiles(t.q); if (p) ok(p); };
        $("hSee").onclick = async () => { const p = await openFiles(t.q, null, { see: true }); if (p) ok(p); };
        $("hHint").onclick = () => ok("hint");
      });
      if (act === "hint") { await hint(t, t.q); continue; }
      muki(act);
      const good = hit(t.ans, act);
      await overlay(act, t.q, good);
      if (good) { // 正解がいくつもあるとき、どれを選んだかで返事を分ける（{ if: "pick:c3" }）
        for (const f of [...G.flags]) if (f.startsWith("pick:")) G.flags.delete(f);
        G.flags.add("pick:" + act.s).add("pick:" + act.f);
        mode("wait");
        return run(t.then);
      }
      const n = nearOf(t.near, act);
      n ? await run(n) : await miss(t.miss);
    }
  }
  async function choose(t) {
    const used = new Set();
    for (;;) {
      const o = await new Promise(ok => {
        mode("choosing");
        put(t.tag, "", t.q, t.ask);
        deck.classList.toggle("foe", !!t.foe); // 写しに、聞き返されている（札の白黒が、ひっくり返る）
        if (t.foe) { SND.hush(1800); SLICE.zoom(true, 0.5); }
        if (t.voice && !used.size) (VO.has(t.voice) ? VO.play(t.voice) : t.voice[0] === "千" && VO.hum(t.voice), AN?.hear(null)); // 問いを、その人が声で聞く（はじめの1回だけ。2026/12/29 nitoka「これ案内の声入れてあげて。笑」）
        if (t.paper) paper(t.paper);
        const box = $("opts");
        box.innerHTML = "";
        t.opts.forEach((x, k) => {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = x.t;
          b.style.animationDelay = 0.08 * k + "s";
          if (used.has(x) || (x.once && G.flags.has(x.once))) b.className = "used";
          b.onclick = () => ok(x);
          box.append(b);
        });
        if (t.hint) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "hint";
          b.textContent = "師匠";
          b.onclick = () => ok("hint");
          box.append(b);
          if (S.files.length) {
            const e = document.createElement("button");
            e.type = "button";
            e.className = "see";
            e.textContent = "証拠";
            e.onclick = () => openFiles("", null, { view: true });
            box.append(e);
          }
        }
        AN?.above(deck.getBoundingClientRect().top, $("top").getBoundingClientRect().bottom); // 問いの箱に、案内の蝶ネクタイが隠れないように
      });
      $("opts").innerHTML = "";
      deck.classList.remove("foe");
      if (t.voice) VO.stop();
      if (o === "hint") { await hint(t, t.q); continue; }
      used.add(o);
      if (o.flag) G.flags.add(o.flag);
      if (t.paper) await write(o.write, !!o.ok, o.t);
      if (o.pin) pin(o.pin);
      if (o.say) await run(o.say);
      if (t.paper && o.ok) setTimeout(() => $("paper").classList.remove("on"), 1200);
      if (o.ok) {
        AN?.above(0);
        await run(o.then || t.then);
        if (S.again) { S.again = false; await run(t.again); continue; } // 結末を選び直す
        return;
      }
      if (o.cost) await miss([[]]);
    }
  }

  const gaki = t => (typeof GAKI === "function" && [...t].every(GAKI.has) ? GAKI(t, { h: 27, w: 2 }) : t);
  // 電話の再現：言ったとおりに、守衛のメモが一字ずつ書かれる。本物の一行と同じになるか
  function paper(real) {
    $("paper").querySelector(".real b").innerHTML = gaki(real);
    $("paper").classList.add("on");
  }
  async function write(text, ok, said) {
    const el = $("paper"), b = el.querySelector(".mine b");
    mode("wait");
    S.log.push(["me", handle(), said]);
    talk("me", handle(), said);
    el.classList.remove("ok", "ng");
    b.textContent = "";
    await wait(500);
    for (let i = 1; i <= text.length; i++) { b.innerHTML = gaki(text.slice(0, i)); await wait(text[i - 1] === "　" ? 200 : 75); }
    await wait(350);
    el.classList.add(ok ? "ok" : "ng");
    SND.play(ok ? "show" : "press");
    await wait(650);
  }
  // 当てた読みを、「保留」で残しておく
  function pin(text) {
    G.pin = text;
    words($("pin").querySelector("b"), text);
    $("pin").className = "on";
    SND.play("add");
  }
  async function pinHit() {
    G.pin = null;
    deck.classList.add("hide");
    SND.play("human", 1.3); // 1.3秒で満ちる。そこで「当たり」に変わる
    await wait(1200);
    $("pin").classList.add("hit");
    SLICE.jolt();
    await wait(1100);
    deck.classList.remove("hide");
    setTimeout(() => ($("pin").className = ""), FAST ? 60 : 4000); // 役目が終わったら、しまう
  }

  // ---------------- 記録 ----------------
  let F = null; // { f, rot, pick, ok, view }
  //   only … その記録だけを、見るだけ　o.see … 手もとの証拠を見る（2026/12/29 nitoka「証拠見るボタン欲しいな」）。o.f … 開いておく記録
  // ---------------- 録音の証拠（紙の上の ▶。音は docs/sfx/rec/、どの行が何秒目かは記録の cue） ----------------
  const REC = (() => {
    const bufs = {};
    let now = null;
    const load = k => (bufs[k] ||= fetch(`sfx/rec/${k}.mp3?v=1`).then(r => r.arrayBuffer()).then(a => SND.ac.decodeAudioData(a)).catch(() => (delete bufs[k], null)));
    // いま鳴っている ▶ と、聞こえている行を光らせる
    const paint = () => {
      const t = now ? SND.ac.currentTime - now.at : 0, line = now?.cue?.filter(c => c[0] <= t).pop()?.[1];
      for (const b of $("turn").querySelectorAll("[data-rec]")) b.classList.toggle("on", b.dataset.rec === now?.k);
      for (const r of $("turn").querySelectorAll(".talk [data-s]")) r.classList.toggle("now", r.dataset.s === line);
    };
    const off = () => { if (!now) return; const n = now; now = null; clearInterval(n.id); try { n.src?.stop(); } catch {} SND.duck(1); paint(); };
    async function play(k, cue) {
      off();
      if (!SND.ac || !SND.on || FAST) return;
      VO.stop();
      const me = (now = { k, cue: null, at: SND.ac.currentTime });
      const b = await load(k);
      if (now !== me) return;
      if (!b) return off();
      const ac = SND.ac, src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = b; g.gain.value = 0.9;
      src.connect(g).connect(SND.out);
      src.start();
      Object.assign(me, { src, cue, at: ac.currentTime, id: setInterval(paint, 90) });
      SND.duck(0.25);
      src.onended = () => { if (now === me) off(); };
      paint();
      return b.duration;
    }
    return { play, off, paint, tap: (k, cue) => (now?.k === k ? off() : play(k, cue)), warm: ks => { if (SND.ac && !FAST) ks.forEach(load); } };
  })();
  function openFiles(q, only, o = {}) {
    return new Promise(ok => {
      F = { f: only || o.f || (S.files.includes(S.lastFile) ? S.lastFile : S.files[0]), rot: 0, pick: null, ok, view: !!only || !!o.view, see: !!o.see, q };
      words($("fQ"), only ? "" : o.see || o.view ? "手もとの証拠" : q);
      $("fTabs").innerHTML = "";
      for (const id of only ? [only] : S.files) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = D.files[id].name;
        b.dataset.id = id;
        b.onclick = () => { F.f = id; F.rot = 0; F.pick = null; drawFile(); b.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); };
        $("fTabs").append(b);
      }
      $("files").classList.add("on");
      drawFile();
      [...$("fTabs").children].find(b => b.dataset.id === F.f)?.scrollIntoView({ inline: "center", block: "nearest" }); // 開いた記録の見出しが、端で切れないように
    });
  }
  function closeFiles(v) {
    if (!F) return;
    const f = F;
    REC.off();
    S.lastFile = f.view ? S.lastFile : f.f;
    F = null;
    $("files").classList.remove("on");
    f.ok(v);
  }
  const paperOf = (id, sub) => { const d = D.files[id]; return `<div class="doc ${d.cls || ""}">${typeof d.html === "function" ? d.html(sub) : d.html}</div>`; };
  // パソコンの画面の左上：手もとの記録を、小さく並べておく（2026/12/27 nitoka「パソコンだと、画面寂しいかも？」）
  function tray() {
    const box = $("tray").querySelector("div");
    box.innerHTML = "";
    box.style.setProperty("--n", Math.max(6, S.files.length));
    for (const id of S.files) {
      const b = document.createElement("button"), m = document.createElement("span"), n = document.createElement("small");
      b.type = "button";
      m.innerHTML = paperOf(id, D.files[id].find || 0);
      n.textContent = D.files[id].name;
      b.append(m, n);
      // 暴けるときは、その記録を開いて選べる。話の途中なら、見るだけ
      b.onclick = () => {
        if (F || deck.classList.contains("hide")) return;
        if (deck.classList.contains("exam") || deck.classList.contains("asking")) { S.lastFile = id; $("hShow").click(); } else openFiles("", id);
      };
      box.append(b);
    }
  }
  function drawFile() {
    const d = D.files[F.f], turn = $("turn");
    if (d.cue) REC.warm(Object.keys(d.cue)); else REC.off();
    for (const b of $("fTabs").children) b.classList.toggle("on", b.dataset.id === F.f);
    turn.innerHTML = paperOf(F.f, d.find ? found() : S.sub[F.f] || 0);
    $("fFind").classList.toggle("on", !!d.find);
    if (d.find) {
      const q = found(), hs = d.hours || GATE_HOURS, h = $("fHour"), key = hs.length + hs[0][1];
      $("fFind").classList.toggle("one", q.name == null); // 時刻だけで探す記録（在館表）
      if (h.dataset.k !== key) { h.dataset.k = key; h.innerHTML = hs.map(([v, t]) => `<option value="${v}">${t}</option>`).join(""); }
      if (q.name != null && document.activeElement !== $("fName")) $("fName").value = q.name;
      h.value = q.hour;
    }
    $("fSrc").textContent = d.src + (F.view || d.find ? "" : "\n紙は指で回せる。");
    layFile();
    drawGo();
    REC.paint();
  }
  // 検索できる記録：名前と時刻でしぼる（時刻の並びは記録ごと。hours がなければ社員証の並び）
  const GATE_HOURS = [["", "時刻　すべて"], ...Array.from({ length: 25 }, (_, i) => { const t = (i + 8) % 24, d = i < 16 ? 11 : 12; return [`${d}-${String(t).padStart(2, "0")}`, `9/${d}　${t}時台`]; })];
  const found = () => (S.sub[F.f] ||= { ...D.files[F.f].find });
  function findEvents() {
    const h = $("fHour");
    const go = () => { if (!F) return; const q = found(); q.hour = h.value; if (q.name != null) q.name = $("fName").value.trim(); F.pick = null; F.rot = 0; drawFile(); };
    $("fName").oninput = go;
    $("fName").onkeydown = e => { if (e.key === "Enter" && !e.isComposing) e.target.blur(); };
    h.onchange = go;
    $("fClr").onclick = () => { $("fName").value = ""; go(); };
  }
  function layFile(smooth) {
    const doc = $("turn").firstChild, desk = $("desk");
    if (!doc) return;
    const h = doc.offsetHeight, s = Math.min((desk.clientWidth - 40) / 330, (desk.clientHeight - 36) / h, 1.35);
    doc.style.top = -h / 2 + "px";
    $("turn").style.transition = smooth ? "transform .45s cubic-bezier(.2,.7,.1,1)" : "none";
    $("turn").style.transform = `rotate(${F.rot}deg) scale(${s})`;
  }
  function drawGo() {
    const g = $("fGo");
    if (F.view || (F.see && !F.pick)) { g.textContent = "閉じる"; g.className = "ok"; return; }
    if (F.see) words($("fQ"), F.q); // 見ているうちに、当たりを見つけたら、そのまま暴ける
    g.className = F.pick ? "ok" : "";
    g.innerHTML = F.pick ? `<span></span>で、暴く` : "証拠になるところにふれる";
    if (F.pick) g.querySelector("span").textContent = `「${yomi()}」`;
  }
  const yomi = () => (F.pick.up && turned(F) ? F.pick.up : F.pick.text); // 回して読むと、ちがう字になる所（data-y）
  function pickAt(x, y) {
    const el = document.elementFromPoint(x, y);
    const rec = el?.closest?.("[data-rec]"), tog = el?.closest?.(".tog button");
    if (rec) return REC.tap(rec.dataset.rec, D.files[F.f].cue?.[rec.dataset.rec]);
    if (tog) { S.sub[F.f] = +tog.dataset.k; F.pick = null; return drawFile(); }
    // 字のあいだにふれたときは、すぐ近くの字を拾う
    let s = null;
    for (const [dx, dy] of [[0, 0], [0, -9], [0, 9], [-12, 0], [12, 0], [0, -16], [0, 16]]) if ((s = document.elementFromPoint(x + dx, y + dy)?.closest?.("#turn [data-s]"))) break;
    if (!s || F.view) return;
    $("turn").querySelectorAll(".pick").forEach(x => x.classList.remove("pick"));
    s.classList.add("pick");
    F.pick = { f: F.f, s: s.dataset.s, up: s.dataset.y, text: (s.dataset.x || (s.cells ? [...s.cells].map(c => c.textContent).join("　") : s.textContent)).trim().replace(/\s+/g, " ") };
    drawGo();
  }
  function deskEvents() {
    const desk = $("desk");
    let p = null;
    const ang = e => { const r = desk.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 57.29578; };
    desk.addEventListener("pointerdown", e => { p = { x: e.clientX, y: e.clientY, a: ang(e), r: F.rot, sum: 0, moved: false }; desk.setPointerCapture(e.pointerId); });
    desk.addEventListener("pointermove", e => {
      if (!p || !F) return;
      if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 10) return;
      p.moved = true;
      let d = ang(e) - p.a;
      d = ((d + 540) % 360) - 180;
      p.a += d;
      p.sum += Math.max(-24, Math.min(24, d)); // まん中の近くで急に回らないように
      F.rot = p.r + p.sum;
      layFile();
    });
    const up = e => {
      if (!p || !F) return (p = null);
      if (p.moved) { F.rot = Math.round(F.rot / 90) * 90; layFile(true); drawGo(); } else if (e.type === "pointerup") pickAt(e.clientX, e.clientY);
      p = null;
    };
    desk.addEventListener("pointerup", up);
    desk.addEventListener("pointercancel", up);
    $("fX").onclick = () => closeFiles(null);
    $("fGo").onclick = () => {
      if (!F) return;
      if (F.view || (F.see && !F.pick)) return closeFiles(null);
      if (F.pick) closeFiles({ ...F.pick, text: yomi(), rot: F.rot });
    };
  }

  // ---------------- 台本を進める ----------------
  async function run(steps) {
    for (const s of steps || []) {
      if (typeof s === "string") { await say(s); continue; }
      if (s.go) { S.go = s.go; VO.warm(steps.slice(steps.indexOf(s) + 1).filter(x => typeof x === "string").slice(0, 2)); } // 次の一文は、言い終わって go ミリ秒たったら、自動で進む（2026/12/30 nitoka「ここは、タップじゃなくて進もう。」）
      if (s.body) await body(s.body);
      if (s.lie) await strike(s.lie, s.soft);
      if (s.role) await role(s.role);
      if (s.add != null) await S.exam?.add(s.add, s.drop);
      if (s.lose) await lose();
      if (s.obi !== undefined) await obi(s.obi);
      if (s.mood) { S.cry = s.mood === "cry"; SLICE.mood(s.mood); }
      if (s.music != null) SND.music(s.music, s.sec);
      if (s.lead !== undefined) SND.lead(s.lead);
      if (s.song !== undefined) SND.song(s.song);
      if (s.sfx) SND.play(s.sfx, s.from);
      if (s.voice !== undefined) S.vo = s.voice; // 声の段だけ変える（最後の一言は、線の体のまま、人の声で話す）
      if (s.jolt) SLICE.jolt();
      if (s.dim != null) SLICE.dim(s.dim, s.ms || 900);
      if (s.res != null) { SLICE.cut(s.res); await wait(1500); }
      if (s.oku !== undefined) await oku(s.oku);
      if (s.crowd !== undefined) CROWD.set(s.crowd, s.gap, s.hito);
      if (s.clock !== undefined) await clock(s.clock, s.jump);
      if (s.scene !== undefined) await scene(s.scene, s.face, s.rain);
      if (s.face !== undefined && s.scene === undefined) face(s.face);
      if (s.rain != null && s.scene === undefined) SND.rain(s.rain);
      if (s.pin) pin(s.pin);
      if (s.red != null) $("app").classList.toggle("red", s.red);
      if (s.term) await term(s.term, s);
      if (s.termOff) $("term").classList.remove("on");
      if (s.spot) await spot();
      if (s.fin) await fin(s.fin);
      if (s.file && !S.files.includes(s.file)) { S.files.push(s.file); S.lastFile = s.file; SND.play("add"); tray(); }
      if (s.an === "wake") { // 案内の登場（annai.js の UP）。さわれば、板が開くところへ
        deck.classList.add("hide");
        if (AN) SND.play("toujou");
        AN?.wake({ first: true });
        await hold(2300, 600);
        if (AN?.rise()) { SND.fade(0.15); SND.play("toujou", AN.UP.open); }
        await wait(2150);
        deck.classList.remove("hide");
      } else if (s.an === "rally" || s.an === "shimau") AN?.[s.an]();
      else if (s.an) AN?.show(...[].concat(s.an)); // 案内の姿
      if (s.eat) { // みんなの「次の一言」を、案内が食べる。さわれば、急ぐ
        deck.classList.add("hide");
        if (AN?.on) { const T = AN.T; SND.play("annai"); await hold(T.suck * 1000, 700); if (CROWD.hurry()) { SND.fade(0.2); SND.play("annai", T.suck); } await wait((T.land - T.suck) * 1000 + 450); } else await wait(4300);
        deck.classList.remove("hide");
      }
      if (s.pause) { deck.classList.add("hide"); await wait(s.pause); deck.classList.remove("hide"); }
      if (s.flag) G.flags.add(s.flag);
      if (s.if) await run(G.flags.has(s.if) ? s.then : s.else);
      else if (s.not) { if (!G.flags.has(s.not)) await run(s.then); }
      if (s.test) await test(s.test);
      if (s.point) await point(s.point);
      if (s.choose) await choose(s.choose);
      if (s.truth) await truth(s.truth);
      if (s.pinHit) await pinHit();
      if (s.bare) SND.bare(s.bare);
      if (s.bareOff) SND.bareOff();
      if (s.wake && !S.awake) await wake(); // 写しを、話しかける前に出しておく（ふつうは、写しがはじめて話すときに出る）
      if (s.enter) { // 写しが、もう一度立つ（別の人なら、名札も替わる）
        S.gone = false;
        S.awake = true;
        S.plate = s.enter.name ? s.enter : null;
        for (const x of ["plate", "frame", "tray"]) $(x).classList.remove("hide");
        plate();
        SLICE.mood("still");
        SLICE.dim(1, FAST ? 1 : 900);
        SND.play("human");
        SLICE.show(FAST ? 1 : 2400);
        await wait(2600);
      }
      if (s.leave) { S.gone = true; if (D.device) AN?.leave(true); deck.classList.add("hide"); $("plate").classList.add("hide"); $("frame").classList.add("hide"); $("tray").classList.add("hide"); await Promise.race([SLICE.hide(2800), wait(3000)]); deck.classList.remove("hide"); }
      if (s.doc) { // 紙を見せる。rec … 開いたら、その録音がそのまま流れる
        if (!s.file) SND.play("add");
        const shut = openFiles("", s.doc);
        if (s.rec) setTimeout(() => F && REC.play(s.rec, D.files[s.doc].cue?.[s.rec]), 700);
        await shut;
      } else if (s.rec) { REC.play(s.rec); await hold(1500, 300); }
    }
  }
  // 写しの体だけ入れかえる。千里眼（device）は体を持たないので、ドットの顔で、その人の顔まねをする
  async function body(who) {
    if (D.device) return AN?.show("face", who); // 顔まね
    if (S.body === who) return;
    S.body = who;
    SLICE.jolt();
    await SLICE.person(who);
  }
  // 事務所の場面：絵と雨。写しは止める
  async function scene(name, who, rain = true) {
    const el = $("scene");
    deck.classList.add("hide");
    if (name) {
      el.style.setProperty("--bg-img", `url(${new URL(`img/${name}.jpg`, location.href).href})`);
      el.classList.add("on");
      for (const x of ["plate", "frame", "tray"]) $(x).classList.add("hide");
      el.classList.toggle("dawn", !rain);
      CROWD.set(false);
      SLICE.off = true;
      SND.rain(rain);
    } else {
      el.classList.remove("on");
      SLICE.off = !!D?.device;
      SND.rain(false);
      if (D.who) $("tray").classList.remove("hide");
    }
    face(who || null);
    await wait(900);
    deck.classList.remove("hide");
  }
  function face(who) {
    const f = $("scene").querySelector(".face");
    if (who) f.style.backgroundImage = `url(${new URL(`img/${who}.jpg`, location.href).href})`;
    f.classList.toggle("on", !!who);
  }
  // 二つの時計：会社の時計と、本当の時刻（四人目の三幕「31分」）。jump … 片方だけが飛ぶ
  async function clock(v, jump) {
    const el = $("clock"), [a, b] = el.querySelectorAll("b");
    if (!v) { el.classList.remove("on"); return wait(400); }
    const first = !el.classList.contains("on");
    if (!jump) { a.textContent = v[0]; b.textContent = v[1]; el.classList.add("on"); el.classList.toggle("off31", v[0] !== v[1]); SND.play("add"); return wait(first ? 700 : 450); }
    // 会社の時計だけが、31分先へ走る
    const m = t => { const [h, x] = t.split(":").map(Number); return h * 60 + x; }, from = m(a.textContent), to = m(v[0]);
    SND.play("break");
    el.classList.add("run");
    await new Promise(ok => {
      const t0 = performance.now(), ms = FAST ? 1 : 1000;
      const f = now => { const k = Math.min(1, (now - t0) / ms), x = Math.round(from + (to - from) * k ** 3); a.textContent = `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`; k < 1 ? requestAnimationFrame(f) : ok(); };
      requestAnimationFrame(f);
    });
    a.textContent = v[0];
    el.classList.remove("run");
    el.classList.add("off31");
    await wait(1100);
  }
  // 案内（千里眼の声）の姿：ドットの表示器（annai.js）
  const AN = typeof Annai === "undefined" ? null : (() => {
    let a = null, made = false, idle = 0;
    const get = () => { if (!made) { made = true; a = Annai($("an"), { voice: () => VO.wave() }); } return a; };
    return {
      get T() { return a.T; }, get UP() { return a.UP; },
      wake(o) { if (!FAST) get()?.wake(o); },
      eat: h => get()?.eat(h), hurry: () => a?.hurry(), rise: () => a?.rise(), rally: () => a?.rally(), shimau: () => a?.shimau(), above: (...x) => a?.above(...x), show: (...x) => a?.on && a.show(...x), hear: (...x) => a?.on && a.hear(...x), leave: x => a?.leave(x),
      get on() { return !!a?.on; },
      // ほかの人の写しが立っているときは、すみに小さく出て、話が移ったら引っこむ
      beside(raw) { if (raw[0] === "千") { idle = 0; if (!a?.on || !a.small) this.wake({ tie: 1, small: true, obake: raw.startsWith("千:呼びました") }); } else if (a?.small && /^師:─*呼んでない。$/.test(raw)) setTimeout(() => a.small && a.urouro(), 900); else if (a?.small && a.uro) a.kike(); else if (a?.small && ++idle >= 3) a.leave(); }, // 「呼んでない。」と言われたら、うろうろして、あきらめて帰る
      aside() { if (a?.small) a.leave(); },
    };
  })();
  // 1億2千万人の写し：光る人が、奥まで並ぶ。level 0〜1 … どこまで灯るか　gap … 一人ぶんだけ、暗い（予測の外）
  //   hito … 「わっ」と広がって、一人ずつちがう人になる。頭の上の「次の一言」が加速して増え、案内（annai.js）に吸いこまれて、人は消える
  //     案内がいないとき（描けない機械）は、HITO 秒で元の形に戻る
  const CROWD = (() => {
    const c = $("crowd"), G = CrowdGL(c), x = G ? null : c.getContext("2d"); // G … 光の立体で描く（crowd.js）。描けない機械では、下の線の絵
    const HITO = 4.2; // 人でいる長さ（秒）
    let on = false, lv = 0, goal = 0, gap = false, list = [], raf = 0, last = 0, hito = 0, fed = false, spin = 0; // fed … 言葉は、案内に吸いこまれる（人は戻らない）　spin … 群れの回る速さ
    function lay() {
      if (G) return G.lay();
      const w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight, r = Math.min(devicePixelRatio || 1, 2), wide = innerWidth >= 900;
      c.width = w * r; c.height = h * r;
      x.setTransform(r, 0, 0, r, 0, 0);
      const hz = h * (wide ? 0.3 : 0.17), low = h * (wide ? 1.02 : 0.6), mid = w * (wide ? 0.72 : 0.5);
      list = [];
      for (let i = 0; i < 27; i++) {
        const k = (i / 26) ** 2.3, s = 2.2 + (wide ? 62 : 44) * k, y = hz + (low - hz) * k, step = s * 1.55, off = (i % 2) * step / 2;
        for (let u = -Math.ceil(w / step); u <= Math.ceil(w / step); u++) {
          const px = mid + u * step + off;
          if (px < -s || px > w + s) continue;
          list.push({ x: px, y, s, k, d: Math.hypot((px - mid) / w, (1 - k) * 1.1), p: Math.random() * 6.3, v: 0.4 + Math.random() * 1.4, hole: i === 23 && u === 0 });
        }
      }
    }
    // 人の場面の、回る速さ（s … 人になってからの秒）と、そこまでに回る量
    const SUCK = () => (fed && AN?.on ? AN.T.suck : HITO), speed = s => G.pace * (1 + 6 * Math.min(1, s / SUCK()) ** 4), spun = s => G.pace * (s + (6 * s ** 5) / (5 * SUCK() ** 4));
    function draw(now) {
      if (!on) return;
      raf = requestAnimationFrame(draw);
      const ms = now - last;
      if (ms < (G ? 30 : 66)) return;
      last = now;
      lv += (goal - lv) * (1 - 0.93 ** (Math.min(ms, 200) / 66));
      if (G) {
        // 群れは、ゆっくり回っている。人になると速くなり、案内に吸いこまれるところへ向けて、加速する（2027/1/1 nitoka「なんか、回ってるイメージかも。横に移動してる。」）
        const s = hito ? (now - hito) / 1000 : 0, dt = Math.min(ms, 200) / 1000;
        spin += ((hito ? speed(s) : G.pace * (gap ? 1 : 0.3)) - spin) * (1 - Math.exp(-dt * 2.5));
        G.turn += spin * dt;
        const wave = s => (s > 0 ? 2.05 * (1 - Math.exp(-s / 0.95)) : -1); // 灯りの広がりと同じ速さ
        if (fed) {
          if (s > AN.T.suck + 1.8) { cancelAnimationFrame(raf); G.free(); return; }
          return G.draw(now / 1000, { lv: s > 2.4 ? -1 : lv, red: false, a: wave(s), b: wave((s - AN.T.suck + 0.35) * 1.5) });
        }
        if (s > HITO + 4) hito = 0;
        return G.draw(now / 1000, { lv, gap, red: $("app").classList.contains("red"), a: hito ? wave(s) : -1, b: hito ? wave((s - HITO) * 1.5) : -1 });
      }
      x.clearRect(0, 0, c.width, c.height);
      const t = now / 1000;
      for (const m of list) {
        const lit = Math.max(0, Math.min(1, (lv * 1.75 - m.d) * 5 + 0.4));
        if (lit <= 0.02 || (m.hole && gap)) continue;
        const a = lit * (0.3 + 0.7 * m.k) * (0.5 + 0.5 * Math.sin(t * m.v + m.p)) + lit * 0.12, s = m.s;
        x.fillStyle = `rgba(255,${125 + 60 * m.k | 0},${45 + 90 * m.k | 0},${a.toFixed(3)})`;
        if (s < 6) { x.fillRect(m.x - s * 0.16, m.y - s * 0.95, s * 0.32, s * 0.34); x.fillRect(m.x - s * 0.36, m.y - s * 0.5, s * 0.72, s * 0.5); continue; }
        // 輪切りの線で、頭と肩を描く（写しの荒い段と、同じ見た目）
        const n = Math.max(5, Math.min(17, s / 2.6 | 0)), g = s / n, th = Math.max(0.8, g * 0.52);
        for (let j = 0; j < n; j++) {
          const v = (j + 0.5) / n, q = v < 0.42 ? 0.17 * Math.sqrt(Math.max(0, 1 - ((v - 0.21) / 0.21) ** 2)) : v < 0.47 ? 0.08 : 0.4 * Math.min(1, 0.5 + (v - 0.47) * 2.4);
          x.fillRect(m.x - s * q, m.y - s + v * s, s * q * 2, th);
        }
      }
    }
    addEventListener("resize", () => on && lay());
    return {
      set(level, hole, people) {
        gap = !!hole;
        if (people) hito = performance.now();
        if (level === false) { c.classList.remove("on"); AN?.leave(); goal = 0; setTimeout(() => { if (!goal) { on = fed = false; hito = 0; cancelAnimationFrame(raf); G?.free(); if (!$("scene").classList.contains("on")) SLICE.off = !!D?.device; } }, FAST ? 1 : 1300); return; }
        goal = level;
        c.classList.add("on");
        G?.load();
        SLICE.off = true;
        if (!on) { on = true; lv = spin = 0; if (G) { G.turn = 0; G.gap = gap; } lay(); raf = requestAnimationFrame(draw); }
        if (people) fed = !!(G && AN?.on && AN.eat({ heads: G.heads, flow: G.flow, after: spun, get turn() { return G.turn; } }));
      },
      load() { G?.load(); },
      // 言葉を読み込むところを、急ぐ（さわったとき）
      hurry() { if (!fed || !AN.hurry()) return false; hito = performance.now() - AN.T.suck * 1000; return true; },
      get on() { return on; },
    };
  })();
  // 端末の画面：一行ずつ流れる。さわると、残りを一度に出す。もう一度さわると次へ
  //   行：文字／{ t, p, x }＝予測の一行（p 確率・x 当たり外れ）／{ w }＝待つ／{ eye }＝赤い目
  async function term(list, o = {}) {
    const el = $("term"), box = el.querySelector("div");
    if (!o.keep) box.innerHTML = "";
    deck.classList.add("hide");
    el.className = "on " + (o.cls || "");
    let fast = false;
    tapped = () => (fast = true);
    typing = null;
    for (const l of list) {
      if (l.w) { if (!fast) await wait(l.w); continue; }
      const p = document.createElement("p"), text = (typeof l === "string" ? l : l.t || "").replace(/\{handle\}/g, handle()).replace(/\{stat\.(\w+)\}/g, (_, k) => stat(k));
      if (l.p) { p.className = "yo"; const b = document.createElement("b"), i = document.createElement("i"); b.textContent = l.p; i.textContent = l.x || ""; if (l.x === "外れ") p.classList.add("ng"); const t = document.createElement("span"); t.textContent = text; p.append(t, b, i); }
      else if (l.eye) { p.className = "eye"; p.innerHTML = "<svg viewBox='0 0 120 60'><path d='M4 30Q60 -18 116 30Q60 78 4 30Z'/><circle cx='60' cy='30' r='15'/><circle class='c' cx='60' cy='30' r='6'/></svg>"; }
      else if (l.v != null) { p.className = "kv"; const a = document.createElement("span"), b = document.createElement("b"); a.textContent = text; b.textContent = l.v.replace(/\{stat\.(\w+)\}/g, (_, k) => stat(k)); p.append(a, b); }
      else { if (o.cls === "letter") words(p, text); else p.textContent = text; if (l.c) p.className = l.c; }
      box.append(p);
      box.scrollTop = 1e9;
      if (l.s) SND.play(l.s, l.from);
      if (!fast) await wait(l.d ?? o.ms ?? 260);
    }
    el.classList.add("done");
    tapped = null;
    if (o.auto) await wait(o.auto);
    else await new Promise(ok => { const t0 = performance.now(); tapped = () => (performance.now() - t0 > (FAST ? 0 : 350)) && ok(); });
    tapped = null;
    if (!o.stay) { el.classList.remove("on"); await wait(350); }
    deck.classList.remove("hide");
  }
  // はじまりの、終わらない画面（oku.js。流れはそのファイルの頭）。会話のあいだも、名前はずっと流れ続ける
  //   （2026/12/31 nitoka「ここ、12億件をもっと目立たせたい。」「ゆっくり、異常さがあってもいいかなって。終わらないとか。」「任せるけど、1から作り替えてみる？ここだけ。」）
  const OKU = window.Oku ? Oku($("oku")) : null;
  if (OKU) OKU.tick = rate => SND.tsubu(rate);
  async function oku(k) {
    if (!OKU || FAST) return;
    if (k === false) { OKU.off(); SND.oku(null, 2.4); return; }
    if (k === "start") {
      deck.classList.add("hide");
      OKU.start();
      await hold(OKU.typed * 1000 + 450, 400);
      OKU.go(1.9, 1, 0.1, true);
      SND.oku({ soko: 0.35 }, 5);
      await hold(3000, 300);
      OKU.go(6.5, 1, 2.6);
      await hold(3400, 300);
      const s = OKU.slide(); // パソコン：左に出ていた名前が右へすべって、空いた左に会話が出る
      if (s) { SND.play("suberu"); await wait(s * 1000 + 350); }
      deck.classList.remove("hide");
    } else if (k === "more") {
      OKU.go(34, 0.56, 1.7);
      SND.oku({ soko: 0.7, sara: 0.34 }, 4);
      await hold(3600, 500);
    } else if (k === "stop") {
      OKU.stop();
      SND.oku(null, 0.09);
      SND.fade(0.1);
      await hold(1300, 500);
    } else if (k === "count") {
      deck.classList.add("hide");
      await wait(450);
      OKU.ask(); // 数える命令を打つ
      await wait(OKU.typed2 * 1000 + 450);
      OKU.count();
      SND.oku({ soko: 1, sara: 0.4, zawa: 0.8 }, 3.4);
      await hold(3300, 900);
      SND.play("kazu"); // 3.0秒で、低くひらく。字がそろうのと同じ
      await wait(1150);
      OKU.form();
      SND.oku({ soko: 0.5, sara: 0.1, zawa: 0.28 }, 3.6);
      await wait(2300);
      await hold(1500, 300);
      deck.classList.remove("hide");
    } else if (k === "open") {
      await wait(250);
      OKU.open();
      await wait(1250);
      OKU.ng();
      SND.play("miss");
      await hold(1300, 600);
    }
  }
  // 予測の外：題が、画面いっぱいに出る（ここが BLIND//SPOT）
  async function spot() {
    deck.classList.add("hide");
    $("plate").classList.add("hide");
    const el = $("spot");
    SND.play("blind");
    await wait(700);
    el.classList.add("on");
    SLICE.jolt();
    await wait(3400);
    el.classList.remove("on");
    await wait(500);
    deck.classList.remove("hide");
  }
  // 遊び方の数（一つの結末でだけ、画面に出す）
  function stat(k) {
    if (k === "min") return Math.max(1, Math.round((G.stat.ms + performance.now() - S.t0) / 60000));
    if (k === "still") return Math.max(1, Math.round(G.stat.still / 1000));
    return G.stat[k] || 0;
  }
  // 結末のあと
  async function fin({ title, text }) {
    deck.classList.add("hide");
    $("term").classList.remove("on");
    const el = $("fin");
    el.querySelector("small").textContent = "結末";
    el.querySelector("b").textContent = title;
    el.querySelector("p").textContent = text || "";
    el.classList.add("on");
    const r = await new Promise(ok => { $("nAgain").onclick = () => ok(true); $("nTop").onclick = () => ok(false); });
    if (!r) { S.done = S.over = true; localStorage.removeItem(SAVE); return FAST || location.reload(); }
    el.classList.remove("on");
    $("app").classList.remove("red");
    SND.bareOff();
    S.again = true;
    await wait(400);
    deck.classList.remove("hide");
  }
  // 幕の変わり目：すっと暗くなって、次が始まるだけ。題も音も出さない（2026/12/30 nitoka「「二つのコーヒー」どーんとかいらんと思う。ああいうの消して欲しい。」）
  async function dusk(mid) {
    deck.classList.add("hide");
    VO.stop();
    mode("wait");
    $("talk").innerHTML = "";
    $("dusk").classList.add("on");
    await wait(550);
    await mid?.();
    await wait(250);
    $("dusk").classList.remove("on");
    await wait(450);
    deck.classList.remove("hide");
  }
  // 途中で閉じても、幕の頭から続けられるように
  const saved = () => { try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; } };
  function save(c, a) {
    if (FAST) return;
    G.stat.ms += performance.now() - S.t0;
    S.t0 = performance.now();
    localStorage.setItem(SAVE, JSON.stringify({ c, a, flags: [...G.flags], pin: G.pin, stat: G.stat, warned: G.warned }));
  }
  const fresh = () => ({ flags: new Set(), pin: null, warned: false, stat: { dive: 0, miss: 0, hint: 0, ms: 0, still: 0 } });
  async function play(c, from, keep) {
    G = keep ? { ...fresh(), ...keep, flags: new Set(keep.flags) } : fresh();
    $("boot").style.opacity = 0;
    $("boot").style.pointerEvents = "none";
    $("pick").classList.remove("on");
    await wait(700);
    $("boot").style.display = "none";
    for (; c < ST.chapters.length; c++) {
      await chapter(c, from, !!keep || from > 0 || c > 0);
      if (S.over) return;
      from = 0;
    }
  }
  // 一つの章
  async function chapter(c, from) {
    D = ST.chapters[c];
    S = { c, log: [], files: [...(D.have || [])], lies: 0, truth: new Set(), hints: new Map(), sub: {}, link: LINK, missN: 0, lastFile: (D.have || [])[0], cry: false, total: 0, t0: performance.now() };
    S.total = count(D.acts.flatMap(a => a.steps));
    $("lies").innerHTML = "";
    $("paper").className = "";
    $("app").classList.remove("red");
    $("app").classList.toggle("bare", !D.who);
    CROWD.set(false);
    OKU?.kill();
    SND.oku(null, 0.2);
    if (c === 0) { CROWD.load(); OKU?.load(); SND.okuLoad(); } // 群れの絵・はじまりの字と音を、先に読んでおく
    $("clock").classList.remove("on");
    $("obi").className = "";
    $("scene").classList.remove("on");
    SLICE.off = !!D?.device;
    if (D.pin && from === 0 && !G.pin) G.pin = D.pin;
    // 途中の幕から：それまでに消した言い分と、手に入れた記録をそろえる
    walk(D.acts.slice(0, from).flatMap(a => a.steps), s => {
      if (s.lie) { S.lies++; stackLie(s.lie, true); }
      if (s.file && !S.files.includes(s.file)) S.files.push(s.file);
    });
    $("tCode").textContent = D.code || "";
    SND.bareOff();
    SND.lead(true);
    SND.start(D.song || null, S.total ? S.lies / S.total : 0);
    SND.music(D.quiet ?? 1);
    link(LINK);
    plate();
    tray();
    S.body = D.person;
    $("app").classList.toggle("device", !!D.device);
    const ready = D.person && !D.device && SLICE.person(D.person);
    ST.chapters[c + 1]?.person && !ST.chapters[c + 1].device && setTimeout(() => SLICE.fetchPerson(ST.chapters[c + 1].person), 9000); // 次の人を、先に読んでおく
    for (let a = from; a < D.acts.length; a++) {
      const act = D.acts[a];
      link(LINK);
      S.act = a;
      save(c, a);
      await dusk(a === from ? async () => {
        await ready;
        SLICE.show(1);
        SLICE.top(0.2);
        SLICE.res(resOf(S.lies));
        SLICE.mood("calm");
        $("pin").className = G.pin ? "on" : "";
        words($("pin").querySelector("b"), G.pin || "");
      } : null);
      $("top").classList.remove("hide");
      if (a === from) {
        S.gone = !!act.empty; // "plate" … 写しがいないだけで、記録は並んでいる
        for (const x of ["plate", "frame", "tray"]) $(x).classList.toggle("hide", act.empty === "plate" ? x !== "tray" : !!act.empty || (!act.lit && x !== "tray")); // 名札と枠は、写しが現れてから、静かに出る（wake）
        // はじめは、何も映っていない。写しが話し始めるときに、音といっしょに現れる（wake）
        // （問いから始まって写しがなかなか話さない幕（lit）は、はじめから明るく）
        S.awake = !!act.lit;
        // （写しがいないだけの幕は、体だけ消して、背景は見せる。つづきから始めても、続けて遊んだときと同じ画面にする）
        SLICE.dim(act.empty && act.empty !== "plate" ? 0 : 1, 1);
        if (act.empty === "plate") SLICE.hide(1); else { SLICE.standby(); if (S.awake) SLICE.tune(FAST ? 1 : 700).then(() => SLICE.clear(FAST ? 1 : 700, FAST ? 1 : 1500)); }
        if (D.device && act.lit) { SND.play("okiru"); AN?.wake({ tie: 1 }); await wait(1500); }
        await wait(700);
      }
      await run(act.steps);
      if (S.over) return;
    }
    save(c + 1, 0);
    VO.stop();
    if (!D.verdict) return;
    // 章の終わり：シロ・クロの表紙（hantei.js）。はずれた言い分に線を引いて、画面がまるごと白か黒になる
    for (const x of ["top", "plate", "frame", "pin", "tray"]) $(x).classList.add("hide");
    deck.classList.add("hide");
    const vol = SND.vol, first = ST.chapters.find(x => x.person === D.person && x.verdict);
    await HANTEI.show({
      code: D.code, no: D.pick.split("　")[0], name: D.name, role: D.cover ?? D.role, why: D.why, verdict: D.verdict, was: { ...first, role: first.cover ?? first.role }, person: D.person, swap: S.body !== D.person,
      lies: [...$("lies").children].map(p => ({ t: p.dataset.t, true: S.truth.has(p.dataset.t) })),
      fast: FAST, play: k => SND.play(k), music: v => SND.music(vol * v, 0.4),
    });
    S.body = D.person;
    place();
    await wait(500);
    deck.classList.remove("hide");
  }

  // ---------------- 画面の組み立て ----------------
  function place() {
    const w = innerWidth, h = innerHeight;
    if (w >= 900) SLICE.view(0.215, -0.02, 3.9);
    else SLICE.view(w < 600 ? 0.15 : 0, h < 720 ? 0.145 : 0.13, h < 720 ? 5.1 : 4.8);
  }
  function boot(data) {
    ST = data;
    D = ST.chapters[0];
    $("bCr").textContent = `音が出ます。写しの声：${window.KOE_VOICE?.credit || "なし"}　${BGM.CREDIT}`;
    place();
    addEventListener("resize", () => { place(); F && layFile(); });
    SLICE.res(1);
    SLICE.voice = () => VO.level();
    const ready = SLICE.init($("stage")).then(() => S || SLICE.show(3200)).catch(e => console.error("3D", e));
    for (const w of [500, 700]) document.fonts?.load?.(`${w} 17px "Zero"`, "0");
    document.fonts?.load?.('17px "Yomogi"');
    document.fonts?.load?.('600 17px "Klee One"');
    const start = async (c, a, keep) => { SND.start(ST.chapters[c].song || null, 0); await ready; play(c, a, keep); };
    // 別のタブやアプリから戻ってきたら、止まった音を動かし直す（2026/12/28 nitoka「スマホで入り直したら音消えちゃうんだけどなんで？」）
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") SND.back(); });
    addEventListener("pageshow", () => SND.back());
    for (const e of ["pointerdown", "touchend", "click", "keydown"]) document.addEventListener(e, () => SND.wake(), { capture: true });
    let started = false;
    const once = (c, a, keep) => { if (!started) { started = true; $("bGo").textContent = "接続中"; start(c, a, keep); } };
    api.go = once;
    $("bGo").onclick = () => once(0, 0);
    const old = saved();
    if (old && (old.c || old.a) && ST.chapters[old.c]?.acts[old.a]) {
      const c = ST.chapters[old.c];
      $("bCont").hidden = false;
      $("bCont").querySelector("small").textContent = `${c.pick || c.name}　${c.acts.length > 1 ? `第${c.acts[old.a].no}幕` : ""}`.trim();
      $("bCont").onclick = () => once(old.c, old.a, old);
    }
    // 途中から：章と幕を選ぶ（確かめる用）
    $("bPick").onclick = () => $("pick").classList.add("on");
    $("pX").onclick = () => $("pick").classList.remove("on");
    ST.chapters.forEach((ch, c) => {
      const d = document.createElement("div"), h = document.createElement("h3"), r = document.createElement("p");
      h.textContent = ch.pick || ch.name;
      ch.acts.forEach((x, a) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = ch.acts.length > 1 ? x.no : "ここから";
        b.onclick = () => once(c, a);
        r.append(b);
      });
      d.append(h, r);
      $("pList").append(d);
    });
    // 話しているあいだは、画面のどこをさわっても次へ。言い分の札も、その下の空いた所も（2026/12/30 nitoka「ここで、下をタップで進まない」）
    deck.addEventListener("click", e => { if ($("talk").contains(e.target) || deck.classList.contains("wait") || deck.classList.contains("tell")) tap(); });
    $("term").addEventListener("click", () => tapped?.());
    $("scene").addEventListener("click", tap);
    // いちばん長く手が止まっていた時間（一つの結末でだけ使う）
    let touched = performance.now();
    for (const e of ["pointerdown", "pointermove", "wheel", "keydown"]) addEventListener(e, () => { const n = performance.now(); if (G && document.visibilityState === "visible" && n - touched < 600000) G.stat.still = Math.max(G.stat.still, n - touched); touched = n; }, { passive: true, capture: true });
    document.addEventListener("visibilitychange", () => (touched = performance.now()));
    addEventListener("wheel", e => {
      if (!canBack() || e.ctrlKey) return;
      if ($("talk").contains(e.target)) return halt(); // 会話の上では、ブラウザの動きにまかせる
      nudge(e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? $("talk").clientHeight : 1));
    }, { passive: true });
    $("talk").addEventListener("touchstart", halt, { passive: true });
    $("bPrev").onclick = () => S?.go?.(-1);
    $("bNext").onclick = () => S?.go?.(1);
    deskEvents();
    findEvents();
    // 写し：さわると次へ、横に動かすと回る
    let p = null;
    const st = $("stage");
    // 指で縦に動かしたら、会話をさかのぼる
    st.addEventListener("pointerdown", e => { halt(); p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp, v: 0, way: "" }; st.setPointerCapture(e.pointerId); });
    st.addEventListener("pointermove", e => {
      if (!p) return;
      const dx = Math.abs(e.clientX - p.x0), dy = Math.abs(e.clientY - p.y0);
      if (!p.way && Math.max(dx, dy) > 8) p.way = dy > dx && e.pointerType !== "mouse" && canBack() ? "talk" : "spin";
      if (p.way === "spin") SLICE.spin(e.clientX - p.x);
      if (p.way === "talk") { $("talk").scrollTop -= e.clientY - p.y; p.v = p.v * 0.6 + 0.4 * (e.clientY - p.y) / Math.max(1, e.timeStamp - p.t); }
      p.x = e.clientX; p.y = e.clientY; p.t = e.timeStamp;
    });
    const up = e => { if (!p) return; SLICE.spin(0, true); if (!p.way && e.type === "pointerup") tap(); if (p.way === "talk" && Math.abs(p.v) > 0.1) glide($("talk").scrollTop - p.v * 260, 600); p = null; };
    st.addEventListener("pointerup", up);
    st.addEventListener("pointercancel", up);
    // 一文を横にはらうと、前・次の言い分
    let sx = null;
    $("panel").addEventListener("touchstart", e => (sx = e.touches[0].clientX), { passive: true });
    $("panel").addEventListener("touchend", e => { if (sx == null || !S?.go) return; const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 40) S.go(d < 0 ? 1 : -1); sx = null; });
    addEventListener("keydown", e => {
      if (e.target.closest?.("button") && (e.key === "Enter" || e.key === " ")) return;
      if (e.key === "Enter" || e.key === " ") tap();
      if (canBack() && (e.key === "ArrowUp" || e.key === "ArrowDown")) nudge(e.key === "ArrowUp" ? -140 : 140);
      if (e.key === "ArrowRight") S?.go?.(1);
      if (e.key === "ArrowLeft") S?.go?.(-1);
      if (e.key === "Escape") { closeFiles(null); $("logs").classList.remove("on"); mixer(false); }
    });
    mixer();
    $("bLog").onclick = () => {
      $("lB").innerHTML = "";
      for (const [v, w, t] of S.log) {
        const [m, p] = bubble(v, w, t);
        p.textContent = t;
        $("lB").append(m);
      }
      $("logs").classList.add("on");
      $("lB").scrollTop = 1e9;
    };
    $("lX").onclick = () => $("logs").classList.remove("on");
  }
  const api = { boot, open: id => openFiles("", id), get state() { return S; }, get data() { return D; }, get keep() { return G; } };
  return api;
})();
