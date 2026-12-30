// =========================================================
//  三部：章の終わりの「シロ」「クロ」の表紙
//    2026/12/30 nitoka「だっさ笑笑　おしゃれな演出入れるところじゃないの？笑笑」（黒い画面に字と大きなボタンだけだった）
//    シロ：崩した言い分に線が引かれる → 光の線が下から加速して走り、画面がまるごと白い紙になる → 本人のうしろに、大きく「シロ」
//          字も人も、写しと同じ「水平の線」で刷った印刷物。本当だった言い分（安藤）だけは、白い紙にも残る
//    クロ：はじめに見た白い表紙が、もう一度出る → 身を守っていた一行に線が引かれる → 上から黒が落ちて、「シ」だけが「ク」に変わる。人の形は、穴になる
//    3D のほう（紙・線・昼の光）は tools/3d/slice.src.js の cover・poster・pose。時刻は、音（tools/beat/hantei_sfx.py）とそろえる
//    さわると、最後の形まで進む。もう一度さわると、次へ
// =========================================================
window.HANTEI = (() => {
  const T = { up: 1.15, down: 1.35 }; // 線が走りきるまでの秒（白・黒）。hantei_sfx.py も、ここを読む
  const $ = id => document.getElementById(id);
  const PAPER = "#f4efe7", NIGHT = "#0b0908";
  const accel = t => (Math.exp(5 * t) - 1) / (Math.exp(5) - 1); // だんだん速く。最後に走りきる
  const out = t => 1 - Math.pow(1 - t, 3);

  // うしろの大きな字：赤＝シロ・緑＝クロ（「ロ」は同じ場所に重なる）。字の形は M PLUS 1 Code を縦に伸ばして使う
  function word(W, H, [bx, by, bw, bh]) {
    const c = document.createElement("canvas"), k = Math.min(2, window.devicePixelRatio || 1), g = c.getContext("2d");
    c.width = W * k;
    c.height = H * k;
    g.scale(k, k);
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "lighter";
    const gap = W >= 900 ? W * 0.075 : 16, cw = (bw - gap) / 2;
    const put = (ch, x, col) => {
      g.save();
      g.font = '800 200px "M PLUS 1 Code", sans-serif';
      const m = g.measureText(ch), gw = m.actualBoundingBoxRight + m.actualBoundingBoxLeft, gh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      g.translate(x, by);
      g.scale(cw / gw, bh / gh);
      g.fillStyle = col;
      g.fillText(ch, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
      g.restore();
    };
    put("シ", bx, "#f00");
    put("ク", bx, "#0f0");
    put("ロ", bx + cw + gap, "#ff0");
    return c;
  }
  // 画面の大きさごとの、字の場所と、立つ場所
  function plan() {
    const W = innerWidth, H = innerHeight, st = parseFloat(getComputedStyle($("end")).getPropertyValue("padding-top")) || 0;
    if (W >= 900) return { W, H, box: [W * 0.05, H * 0.085, W * 0.9, H * 0.68], pose: { x: 0, y: -0.1, z: 2.75, look: 1.44 } };
    const top = st + 46, h = Math.min(H * 0.37, W * 0.86);
    // 頭のてっぺんが、字のまん中あたりに来るように
    return { W, H, box: [12, top, W - 24, h], pose: { x: 0, y: 0.5 - (top + h * 0.6) / H - 0.262, z: 3.45, look: 1.42 } };
  }

  // o：{ code, no, name, role, why, verdict, lies: [{ t, true }], person, was（クロのとき、はじめの表紙の { role, why }）, fast, play(音), music(大きさ), leave() }
  async function show(o) {
    const el = $("end"), black = o.verdict === "クロ", A = o.fast;
    const theme = document.querySelector('meta[name="theme-color"]');
    let hurry = false, stop = null, done = false, P = plan(), tap;
    const nap = ms => (hurry || A ? Promise.resolve() : new Promise(r => { const t = setTimeout(r, ms); stop = () => { clearTimeout(t); r(); }; }));
    const run = (ms, f, e = x => x) => new Promise(r => {
      const t0 = performance.now(), step = () => { const t = hurry || A ? 1 : Math.min(1, (performance.now() - t0) / ms); f(e(t)); t < 1 ? SLICE.frame(step) : r(); };
      step();
    });
    const wipe = v => { el.style.setProperty("--w", v); $("veil").style.clipPath = black ? "inset(100%)" : `inset(0 0 ${Math.max(0, Math.min(1, v)) * 100}% 0)`; SLICE.poster({ wipe: v }); };
    const foot = () => { const [, y, , h] = P.box; return [1 - (y + h) / P.H, 1 - (y + h * 0.45) / P.H]; };
    const paint = () => SLICE.poster({ word: word(P.W, P.H, P.box), foot: foot() });
    const back = c => { document.documentElement.style.background = document.body.style.background = c; if (theme) theme.content = c || NIGHT; };
    const text = (sel, v) => el.querySelectorAll(sel).forEach(x => (x.textContent = v || ""));

    // ---- 並べる
    const li = (l, on) => { const x = document.createElement("li"), s = document.createElement("span"); s.textContent = l.t; x.append(s); x.className = (l.true ? "true" : "") + (on ? " on" : ""); return x; };
    $("eL").replaceChildren(...o.lies.map(l => li(l)));
    const real = o.lies.filter(l => l.true);
    $("eT").replaceChildren(...(black ? [] : real.map(l => { const s = document.createElement("span"); s.textContent = l.t; return s; })));
    $("eV").textContent = o.verdict;
    text(".code", "mind://" + (o.code || ""));
    text(".no", o.no);
    text(".nm", o.name);
    text(".paper .rl", black ? o.was.role : o.role);
    text(".night .rl", o.role);
    text(".why b", black ? o.was.why : o.why);
    el.className = black ? "black" : "";
    void el.offsetWidth;
    el.classList.add("on");
    const click = new Promise(ok => (tap = ok));
    $("eGo").onclick = () => { if (done) return tap(); hurry = true; stop?.(); };
    await Promise.race([document.fonts?.load?.('800 100px "M PLUS 1 Code"', "シロク"), new Promise(r => setTimeout(r, 1200))]).catch(() => {});
    const size = () => { P = plan(); paint(); SLICE.pose(P.pose); };
    addEventListener("resize", size);
    paint();
    SLICE.mood("still");
    SLICE.gaze(1);

    if (!black) {
      // ---- シロ
      SLICE.poster({ lo: 1, hi: 0, fill: 0.25, line: 0 });
      wipe(-0.02);
      if (o.swap) { await SLICE.dim(0, A ? 1 : 260); await SLICE.person(o.person); SLICE.res(8); SLICE.top(2); SLICE.pose(P.pose); }
      else SLICE.pose(P.pose, A ? 0 : 1500);
      SLICE.dim(0.55, A ? 1 : 700);
      o.music(0.45);
      await nap(700);
      let gap = 560;
      for (const x of $("eL").children) {
        x.classList.add("on");
        if (!x.classList.contains("true") && !hurry && !A) setTimeout(() => !hurry && o.play("sen"), 200);
        await nap(gap);
        gap = Math.max(210, gap * 0.8);
      }
      await nap(560);
      if (!A && !hurry) o.play("shiro");
      SLICE.dim(1, A ? 1 : 500);
      SLICE.poster({ line: 1 });
      await run(T.up * 1000, t => wipe(-0.02 + 1.04 * t), accel);
      back(PAPER);
      el.classList.add("lit");
      o.music(1);
      await run(1000, t => SLICE.poster({ line: 1 - t, fill: 0.25 + 0.75 * t }), out);
    } else {
      // ---- クロ
      await SLICE.dim(0, A ? 1 : 500);
      await SLICE.person(o.person);
      SLICE.res(8);
      SLICE.top(2);
      SLICE.pose(P.pose);
      SLICE.poster({ lo: 1, hi: 2, fill: 1, line: 0 });
      wipe(1.02);
      await nap(300);
      el.classList.add("lit");
      SLICE.dim(1, A ? 1 : 1100);
      await run(1100, t => (el.style.opacity = t));
      el.style.opacity = "";
      back(PAPER);
      await nap(1500);
      if (!A && !hurry) o.play("sen");
      el.classList.add("cut");
      await nap(1000);
      if (!A && !hurry) o.play("kuro");
      SLICE.poster({ line: 1 });
      await run(T.down * 1000, t => wipe(1.02 - 1.04 * t), accel);
      back("");
      await run(700, t => SLICE.poster({ line: 1 - t }), out);
    }
    await nap(500);
    el.classList.add("go");
    done = true;
    if (hurry) await new Promise(r => setTimeout(r, 250)); // 早送りのひとさわりで、そのまま次へ行ってしまわないように
    await click;

    // ---- 次へ：黒が、上から落ちる
    el.classList.add("out");
    back("");
    if (!black) { SLICE.poster({ hi: 3, line: 0 }); hurry = false; await run(480, t => wipe(1.02 - 1.04 * t), accel); }
    await SLICE.dim(0, A ? 1 : black ? 700 : 60);
    removeEventListener("resize", size);
    el.className = "";
    el.style.removeProperty("--w");
    $("veil").style.clipPath = "";
    SLICE.poster({ lo: 0, hi: 0, wipe: -0.1, fill: 0, line: 0 });
    SLICE.gaze(0);
  }
  return { show, T };
})();
