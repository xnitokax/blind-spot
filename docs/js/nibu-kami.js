// 二部の試作②：細切れの紙（シュレッダーで切られた紙を、並べ直して読む）。台詞・設定は Claude の叩き台
//   見つける決まり：刃がひとつ欠けていて、切り口の傷が、一本ごとに少しずつ下へずれる → 字を読まなくても、傷をつなげば並ぶ
//   3枚目は、もともと上下に人が向かいあって書いた紙。字の向きは、あてにならない。傷とコーヒーのしみで向きを決める
NIBU.push({
  id: "kami", no: 2, kind: "復元", name: "細切れの紙",
  lead: "シュレッダーの中の紙を、指で動かして並べ直す。字を読むか、紙の傷を読むか。",
  get: ["neji", "yakan", "jihan", "memo"],
  async run(root, nb) {
    const { el, wait, say, got, SND, FAST } = nb, W = 330;
    const DOC = { ...KOE_DOCS, memo: KOE_ANDO.files.memo };
    root.innerHTML = `<div class="kami"><div class="lamp"></div><div class="board"></div><p class="cap"></p></div>`;
    const board = root.querySelector(".board"), cap = root.querySelector(".cap");
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // ページ：紙1枚を n 本に切って、まぜる。docs … 1段ずつ（段＝1枚ぶん）
    function table(docs, n, { flip = false, h = 300, tries = 0 } = {}) {
      return new Promise(ok => {
        board.innerHTML = "";
        const rows = docs.length, all = [], sw = W / n;
        docs.forEach((id, d) => {
          const src = DOC[id], html = typeof src.html === "function" ? src.html(0) : src.html;
          for (let i = 0; i < n; i++) {
            const s = el("div", "strip"), inn = el("div", "in"), doc = el("div", "doc " + (src.cls === "screen" ? "" : src.cls || ""), html);
            doc.style.left = -i * sw + "px";
            inn.append(doc);
            // 傷：一本ごとに少し下がる線＋コーヒーのしみ
            inn.append(el("i", "scar", `<svg viewBox="0 0 ${W} ${h}" style="left:${-i * sw}px;width:${W}px;height:${h}px"><path d="M-4 ${22 + d * 26} ${W + 4} ${h - 34 - d * 40}" stroke="rgba(92,74,52,.55)" stroke-width="1.6" fill="none"/><path d="M-4 ${24.5 + d * 26} ${W + 4} ${h - 31.5 - d * 40}" stroke="rgba(255,255,255,.5)" stroke-width="1" fill="none"/>${id === "memo" ? "" : `<circle cx="${d ? 88 : 236}" cy="${h - 62}" r="34" fill="none" stroke="rgba(126,84,40,.22)" stroke-width="5"/>`}</svg>`));
            s.append(inn);
            s.style.width = sw + 0.6 + "px";
            s.style.height = h + "px";
            all.push({ el: s, doc: d, i, up: false, r: (rnd() - 0.5) * 1.1, dy: (rnd() - 0.5) * 7 });
          }
        });
        // まぜる（はじめから合っている隣どうしが、できるだけ無いように）
        let best = null;
        for (let k = 0; k < 400; k++) {
          const a = all.map(x => [rnd(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
          let c = 0;
          for (let j = 1; j < a.length; j++) if (a[j].doc === a[j - 1].doc && a[j].i === a[j - 1].i + 1) c++;
          for (let j = 0; j < a.length; j++) if (a[j].i === j % n) c += 0.4;
          if (!best || c < best[0]) best = [c, a];
        }
        let order = best[1], over = false, moves = 0;
        if (flip) order.forEach((x, j) => (x.up = j % 3 === 1 || j === 5));
        const size = () => { // 画面に合わせて、紙の大きさを決める
          const r = board.getBoundingClientRect(), k = Math.min(1.5, (r.width - 26) / W, (r.height - 14 - 16 * (rows - 1)) / (h * rows));
          return { k, x: (r.width - W * k) / 2, y: (r.height - (h * k * rows + 16 * (rows - 1))) / 2 };
        };
        let S = size();
        const slot = j => ({ x: S.x + (j % n) * sw * S.k, y: S.y + Math.floor(j / n) * (h * S.k + 16) });
        const place = (x, j, glide = true) => {
          const p = slot(j), gap = over ? 0 : ((j % n) - (n - 1) / 2) * 2.2;
          x.el.style.transition = glide ? "transform .28s cubic-bezier(.2,.7,.1,1)" : "none";
          x.el.style.zIndex = 1;
          x.el.style.transform = `translate(${p.x + gap}px, ${p.y + (over ? 0 : x.dy)}px) scale(${S.k}) rotate(${over ? 0 : x.r}deg)`;
          x.el.firstChild.style.transform = x.up ? "rotate(180deg)" : "";
        };
        const lay = glide => order.forEach((x, j) => place(x, j, glide));
        order.forEach(x => board.append(x.el));
        lay(false);
        const onsize = () => { S = size(); lay(false); };
        addEventListener("resize", onsize);
        // できた段：だれの紙でもよい（上下の段は入れかわっていてよい）
        const good = () => Array.from({ length: rows }, (_, r) => order.slice(r * n, r * n + n)).every(a => a.every((x, i) => x.i === i && x.doc === a[0].doc && !x.up));
        // 全部さかさまで、逆順に並んでいるのも、正しい（紙を回せばいい）
        const upside = () => flip && order.every((x, j) => x.up && x.i === n - 1 - j);
        const check = async () => {
          if (over || !(good() || upside())) return;
          if (upside()) { order.reverse(); order.forEach(x => (x.up = false)); }
          over = true;
          removeEventListener("resize", onsize);
          SND.play("show");
          lay();
          board.classList.add("glue");
          await wait(1500);
          board.classList.remove("glue");
          ok(moves);
        };
        all.forEach(x => {
          let sx, sy, ox, oy, drag = false, from;
          x.el.onpointerdown = e => {
            if (over) return;
            e.preventDefault();
            x.el.setPointerCapture?.(e.pointerId);
            from = order.indexOf(x); const p = slot(from); ox = p.x; oy = p.y; sx = e.clientX; sy = e.clientY; drag = false;
            x.el.style.zIndex = 9;
          };
          x.el.onpointermove = e => {
            if (over || from == null) return;
            const dx = e.clientX - sx, dy = e.clientY - sy;
            if (!drag && Math.hypot(dx, dy) < 6) return;
            if (!drag) { drag = true; SND.tick(900, 0.03, 0.08); }
            x.el.style.transition = "none";
            x.el.style.transform = `translate(${ox + dx}px, ${oy + dy - 8}px) scale(${S.k * 1.03}) rotate(0deg)`;
            const cx = ox + dx + (sw * S.k) / 2, cy = oy + dy + (h * S.k) / 2;
            const c = Math.max(0, Math.min(n - 1, Math.floor((cx - S.x) / (sw * S.k)))), r = Math.max(0, Math.min(rows - 1, Math.floor((cy - S.y) / (h * S.k + 16))));
            const to = r * n + c, now = order.indexOf(x);
            if (to !== now) { // 同じ段は間にさしこむ。ちがう段は入れかえる
              if (Math.floor(now / n) === r) { order.splice(now, 1); order.splice(to, 0, x); } else [order[now], order[to]] = [order[to], order[now]];
              order.forEach((y, j) => y !== x && place(y, j));
              SND.tick(700 + rnd() * 200, 0.035, 0.05);
            }
          };
          x.el.onpointerup = x.el.onpointercancel = () => {
            if (from == null) return;
            from = null;
            if (!drag && flip && !over) { x.up = !x.up; x.el.firstChild.style.transition = "transform .3s"; SND.tick(620, 0.05, 0.09); }
            if (drag) moves++;
            place(x, order.indexOf(x));
            setTimeout(check, FAST ? 1 : 300);
          };
        });
        nb.solve = () => { order = all.slice().sort((a, b) => a.doc - b.doc || a.i - b.i); order.forEach(x => (x.up = false)); lay(); return check(); }; // テスト用
        nb.order = () => order;
      });
    }
    await say(["師:総務の複合機に、入った。……妙なものを、ためこんでるぞ。", "我:何ですか、これ。細い、紙？", "師:シュレッダーだ。切る前に、念のため、一本ずつ写真を撮ってる。", "我:切る意味、ありますか。", "師:ない。だれも、説明書を読んでないんだろ。", "師:並べろ。指で動かせる。"]);
    let spot = "a";
    nb.hints(() => ({
      a: { k: "a", h: [["師:パズルは、端からやるもんだ。……字の頭が、そろう所を探せ。"], ["師:字だけ見るな。紙に、斜めの線が入ってる。……刃が欠けてるんだ、これ。"], ["師:斜めの傷が、左から右へ、下りていくように並べろ。字は、あとからついてくる。"]] },
      b: { k: "b", h: [["師:まず、分けろ。上と下。どっちの紙か。"], ["師:傷の線は、紙ごとに一本だ。角度が、ちがうだろ。"], ["師:字の形で分けるのが早い。角ばった細い字が、自販機だ。分けてから、傷を左上から右下へつなげ。"]] },
      c: { k: "c", h: [["師:字の向きを、信じるなよ。夜の守衛が、紙をさかさにして、日記を書いてる。"], ["師:傷は、一本だ。……さかさの紙だと、傷も、さかさになる。"], ["師:傷が左上から右下へ、まっすぐつながるように、並べて、回せ。さわると、上下が返る。"]] },
    }[spot]));
    cap.textContent = "指で動かして、並べ直す";
    await table(["neji"], 7, { h: 268 });
    await say(["我:つながった。……ねじ、12本。", "師:経費で、はねられた紙だな。はねた側が、紙まで切ったのか。", "我:2,160円なのに。", "師:2,160円だからだろ。大きい額は、だれも切らない。"]);
    const SRC = { src: "総務の複合機。シュレッダーが、切る前に一本ずつ撮っていた写真。つなぎ直したもの。" };
    await got("neji", { ...SRC, cls: "" });
    SND.stage(0.35);
    spot = "b";
    await say(["師:次。……2枚、混ざってるな。", "我:これ、傷がついてますよね。斜めに。", "師:刃が、欠けてる。紙を通すたびに、同じ傷がつく。", "我:じゃあ、字が読めなくても。", "師:並べられる。……説明書を読まない会社の、いい所だ。"]);
    cap.textContent = "上と下で、紙1枚ずつ";
    await table(["yakan", "jihan"], 6, { h: 262 });
    await say(["我:夜間作業の届と、自販機の記録です。", "師:おしるこ、150円。……切って隠すほどのものか、これ。", "我:9月ですからね。", "師:本人が切ったのか。"]);
    await got("yakan", SRC);
    await got("jihan", SRC);
    SND.stage(0.7);
    spot = "c";
    await say(["師:最後だ。守衛室のメモ。……手書きだぞ。", "我:師匠。これ、上下がさかさのが、混ざってます。", "師:さわれば、回せる。", "我:でも、字が……どっちも、さかさです。", "師:昼の日直と、夜の守衛が、同じ紙を使ってる。夜のやつは、さかさにして、日記を書いてる。半分は、さかさなのが正しい。", "我:……どっちが、上なんですか。", "師:それを、俺に聞くか。"]);
    cap.textContent = "さわると、上下が返る";
    await table(["memo"], 8, { flip: true, h: 432 });
    await say(["我:できた……！", "師:「ねむい　あと4時間」。……こいつは、これも残すのか。", "我:守衛さん、毎晩これ書いてるんですね。", "師:だれも読まないと思って書いた字が、いちばん本当のことを言う。"]);
    await got("memo", { ...SRC, doc: KOE_ANDO.files.memo });
    await say(["師:帰るぞ。", "我:あの、これ、元に戻さなくていいんですか。", "師:細切れにか？", "我:…………", "師:そのままでいい。次に見るのは、どうせ、俺たちみたいなやつだけだ。"]);
  },
});
