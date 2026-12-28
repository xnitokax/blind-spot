// 二部の試作③：家捜し（人のパソコンの中を見てまわり、その人の癖で鍵を開ける）。台詞・設定は Claude の叩き台
//   山口の癖：決まりを、文字どおりに守る。「紙に書くな」→ 壁に書く／「毎月かえる」→ その月の最後の日（日＋月）／工具と、つきあいが長い
//   鍵は2つ：入口の4桁（壁の落書きの並び）と、ごみ箱の「ひみつの質問」（文字で答える）
NIBU.push({
  id: "ie", no: 3, kind: "家捜し", name: "異常なしの机",
  lead: "設備係のパソコンに入って、部屋じゅうを見てまわる。鍵の番号は、持ち主の性格の中にある。",
  get: ["kogu", "tenken", "neji", "shinsei"],
  async run(root, nb) {
    const { el, wait, say, got, SND } = nb, have = new Set();
    // 部屋のカメラ：壁の落書き・工具のかたち・スイッチ
    const wr = (x, y, n, gone) => `<g transform="translate(${x} ${y})">${gone ? `<path d="M0 8c0-6 5-10 10-9l-2 7 4 4 7-2c1 6-4 11-10 10L9 62a6 6 0 0 1-9 0Z" fill="none" stroke="#7f9488" stroke-width="1.4" stroke-dasharray="3 3"/>` : `<path d="M0 8c0-6 5-10 10-9l-2 7 4 4 7-2c1 6-4 11-10 10L9 62a6 6 0 0 1-9 0Z" fill="#8ea398"/>`}<text x="1" y="82" font-size="11" fill="#9fb3a8">${n}</text></g>`;
    const CAM = `<svg viewBox="0 0 390 500" preserveAspectRatio="xMidYMid meet"><defs><radialGradient id="lampG" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#d9efe2" stop-opacity=".5"/><stop offset="1" stop-color="#d9efe2" stop-opacity="0"/></radialGradient></defs>
      <rect x="-900" y="-700" width="2200" height="1060" fill="#26312c"/><path d="M-900 350H1300V1200H-900Z" fill="#1a2320"/><path d="M-900 350H1300" stroke="#3d4b44" stroke-width="3"/>
      <g opacity=".5" stroke="#2f3c36"><path d="M-900 0H1300M-900 60H1300M-900 120H1300M-900 180H1300M-900 240H1300M-900 300H1300"/></g>
      <path d="M196 -700V34" stroke="#0c100e" stroke-width="3"/><path d="M178 34h36l10 18h-56Z" fill="#12181a"/><circle cx="196" cy="58" r="9" fill="#f0fff6" class="bulb"/><path d="M196 52 -4 520H396Z" fill="url(#lampG)" class="beam"/>
      <g font-family="Yomogi, 'Klee One', cursive" fill="#dbe9e1"><text x="26" y="98" font-size="17">パスワード　毎月、かえる</text><path d="M26 106H224" stroke="#dbe9e1" stroke-width="1" opacity=".5"/>
        <g font-size="20"><text x="34" y="136">5月　3105</text><text x="34" y="164">6月　3006</text><text x="34" y="192">7月　3107</text><text x="34" y="220">8月　3108</text><text x="34" y="248">9月</text></g>
        <path d="M84 234q14-7 26 0t26 1M82 243q18-6 34 0t22-2M88 250q12-4 26 0" stroke="#7c8d84" stroke-width="7" opacity=".32" fill="none" stroke-linecap="round"/>
        <text x="252" y="100" font-size="14" opacity=".8">階段　264段</text><text x="252" y="122" font-size="14" opacity=".8">電球　412個</text><text x="252" y="144" font-size="14" opacity=".8">ドア　96枚</text></g>
      <rect x="236" y="164" width="140" height="112" fill="#1d2723" stroke="#3d4b44"/>${wr(250, 178, "10")}${wr(282, 178, "12")}${wr(314, 178, "13", true)}${wr(346, 178, "14")}
      <g><path d="M30 352V300H214V352M46 352V430M198 352V430" stroke="#55645c" stroke-width="7" fill="none"/><rect x="24" y="292" width="196" height="10" fill="#6a7a71"/><rect x="60" y="262" width="66" height="30" rx="3" fill="#33423b"/><path d="M78 262v-9h30v9" stroke="#33423b" stroke-width="5" fill="none"/><rect x="150" y="272" width="16" height="20" rx="2" fill="#7d8f85"/><path d="M166 277q8 0 8 6t-8 6" stroke="#7d8f85" stroke-width="3" fill="none"/></g>
      <g stroke="#4d5c54" stroke-width="6" fill="none"><path d="M262 440 296 300M340 440 306 300M270 408H332M278 374H324M286 340H316"/></g>
      <g class="sw" tabindex="0" role="button" aria-label="電気のスイッチ"><rect x="340" y="306" width="40" height="96" fill="transparent"/><rect x="350" y="322" width="22" height="34" rx="3" fill="#c9d8cf"/><rect x="356" y="329" width="10" height="20" rx="2" fill="#5c6b63"/><text x="288" y="376" font-size="10.5" fill="#c9d8cf" font-family="Yomogi, cursive">人がいなくなったら</text><text x="346" y="391" font-size="10.5" fill="#c9d8cf" font-family="Yomogi, cursive">消す</text></g></svg>`;
    // 壁紙：自分のビル（12階建て。灯りの消し忘れが、2つ）
    let w = "";
    for (let f = 0; f < 12; f++) for (let i = 0; i < 9; i++) w += `<rect x="${66 + i * 22}" y="${70 + f * 26}" width="13" height="15" fill="${(f === 2 && i === 6) || (f === 8 && i === 1) ? "#ffe0a0" : "#223743"}"/>`;
    const BLDG = `<svg viewBox="0 0 320 420" preserveAspectRatio="xMidYMax meet"><path d="M52 420V54H268V420Z" fill="#17262f"/><path d="M52 54H268" stroke="#34505e" stroke-width="2"/>${w}<g stroke="#34505e" stroke-width="2" fill="none"><path d="M268 80h26v26h-26M294 106v26h-26M268 132h26v26h-26M294 158v26h-26M268 184h26v26h-26M294 210v26h-26M268 236h26v26h-26M294 262v26h-26M268 288h26v26h-26M294 314v26h-26M268 340h26v26h-26M294 366v54"/></g></svg>`;
    root.innerHTML = `<div class="pc lock"><div class="wall">${BLDG}</div><div class="login"><p class="who"><i>設</i><b>山口 史郎</b><small>総務部　設備係</small></p><div class="pin"><i></i><i></i><i></i><i></i></div><div class="keys"></div></div><p class="note">紙に書くなと<br>言われたので、<br>壁に書きました。<em>山口</em></p><div class="desk hide"></div><div class="win"><header><b></b><button type="button" aria-label="閉じる">×</button></header><div class="body"></div></div><div class="toast"></div><div class="cam"><header>設備係の部屋　カメラ<button type="button">閉じる</button></header>${CAM}</div><button type="button" class="tocam">部屋の<br>カメラ</button></div>`;
    const q = s => root.querySelector(s), keys = q(".keys"), pin = q(".pin"), win = q(".win"), cam = q(".cam");
    q(".tocam").onclick = () => { cam.classList.add("on"); SND.tick(420, 0.05); };
    q(".cam header button").onclick = () => { cam.classList.remove("on"); SND.tick(360, 0.05); };
    win.querySelector("button").onclick = () => { win.classList.remove("on"); SND.tick(300, 0.05); };
    let spot = "pin";
    nb.hints(() => ({
      pin: { k: "pin", h: [["師:壁に書いた、か。……律儀なのか、反抗的なのか。"], ["師:部屋のカメラを開け。5月から8月まで、残ってる。"], ["師:うしろの2つは、月だな。前の2つは、その月の、最後の日だ。……9月は、何日まである。"]] },
      desk: { k: "desk" + have.size, h: [["師:人の机ってのは、しまい方に性格が出る。"], ["師:取っていないのは、" + left() + "あたりだ。"], ["師:" + left() + "を開け。"]] },
      bin: { k: "bin", h: [["師:いちばんの友だち、ね。……人間とは、限らないぞ。"], ["師:机の上の、メモ帳を読んだか。"], ["師:工具のことを書いたメモだ。長いつきあいのやつが、一人いる。番号で答えろ。"]] },
      off: { k: "off", h: [["師:急げ。足音がする。……気がする。"], ["師:部屋のカメラだ。スイッチは、壁の右下。"], ["師:カメラを開いて、右下の白いスイッチにさわれ。"]] },
    }[spot]));
    const left = () => (!have.has("kogu") ? "工具ノート" : !have.has("neji") ? "経費" : !have.has("tenken") ? "点検" : "ごみ箱");

    // ───────── 入口
    let press = () => {};
    for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "消"]) { const b = el("button", k ? "" : "no", k); b.type = "button"; b.disabled = !k; b.onclick = () => press(k); keys.append(b); }
    await say(["師:設備係の、山口のパソコンだ。このビルの鍵も、電球も、階段も、こいつが一人で見てる。", "我:入口に、番号が要ります。4桁です。", "師:画面のふちに、紙が貼ってあるぞ。", "我:「紙に書くなと言われたので、壁に書きました」。", "師:……総務が、泣いてるだろうな。"]);
    let typed = "", tries = 0;
    await new Promise(ok => {
      const show = () => [...pin.children].forEach((x, i) => { x.textContent = typed[i] || ""; });
      press = async k => {
        if (k === "消") { typed = typed.slice(0, -1); SND.tick(260, 0.05); return show(); }
        if (typed.length >= 4) return;
        typed += k; SND.tick(340 + k * 12, 0.05); show();
        if (typed.length < 4) return;
        await wait(250);
        if (typed === "3009") { pin.classList.add("ok"); SND.play("show"); await wait(900); return ok(); }
        const t = typed;
        typed = ""; tries++;
        pin.classList.remove("ng"); void pin.offsetWidth; pin.classList.add("ng"); show(); nb.lose();
        await say({ 3109: ["師:9月に、31日はない。……こいつは、そういうのに、うるさいと思うぞ。"], 3108: ["師:それは8月だ。毎月かえるやつだぞ。先月のままなわけがない。"], "0930": ["師:日付だと思ったのは、いい。……順番が、ちがう。"], 9030: ["師:日付だと思ったのは、いい。……順番が、ちがう。"], 3010: ["師:まだ、9月だ。"], "0264": ["師:それは、階段の段数だ。"], 1234: ["師:お前の自転車の鍵じゃないんだ。"], "0000": ["師:やる気を出せ。"] }[t] || [["師:適当に押すな。画面が減る。"], ["師:壁に、手本が4つもある。並べて見ろ。"], ["師:4桁を、2つずつに分けて読んでみろ。"]][Math.min(tries - 1, 2)]);
        if (!nb.line) { nb.full(); await say(["師:回線が切れた。……つなぎ直した。落ち着いて押せ。"]); }
      };
      nb.type = async s => { for (const c of s) await press(c); }; // テスト用
    });
    SND.stage(0.25);
    spot = "desk";
    q(".login").classList.add("hide"); q(".pc").classList.remove("lock"); q(".note").classList.add("hide"); cam.classList.remove("on");
    const desk = q(".desk");
    desk.classList.remove("hide");
    // ───────── 机の上
    const open = (title, html, cls = "") => { win.className = "win " + cls; win.querySelector("b").textContent = title; const b = q(".win .body"); b.innerHTML = html; b.scrollTop = 0; void win.offsetWidth; win.classList.add("on"); SND.tick(420, 0.05); return b; };
    let finish;
    const all = new Promise(ok => (finish = ok));
    const take = async (id, before, after) => {
      if (have.has(id)) return;
      if (before) await say(before);
      have.add(id);
      await got(id);
      if (after) await say(after);
      SND.stage(0.25 + have.size * 0.17);
      if (have.size === 4) finish();
    };
    const ICON = [
      ["工具ノート", "帳", async () => { open("工具ノート", `<p class="line">手書きのノートを、毎週スキャンしている。</p>`); await take("kogu", ["我:借りた人と、返した時刻が、分まで書いてあります。", "師:設備は一人しかいないのに、だれに見せるつもりなんだ。"]); win.classList.remove("on"); }],
      ["点検", "写", () => folder()],
      ["経費", "金", () => money()],
      ["メール", "便", () => mail()],
      ["メモ帳", "メ", () => open("メモ帳　工具のこと", `<ul class="memo2"><li><b>8番</b>すぐ、どこかへ行く</li><li><b>10番</b>朝が弱い</li><li><b>12番</b>しゃべらない</li><li><b>13番</b>すなお。長いつきあい</li><li><b>14番</b>人のせいにする</li><li><b>17番</b>まだ、よく分からない</li></ul>`)],
      ["ごみ箱", "捨", () => bin()],
    ];
    for (const [n, k, f] of ICON) { const b = el("button", "", `<i>${k}</i><span>${n}</span>`); b.type = "button"; b.dataset.n = n; b.onclick = f; desk.append(b); }
    await say(["我:入れました。……30日と、9月。", "師:その月の、最後の日か。いつ変えればいいか迷わないように、だろうな。", "師:工具のノートと、点検の写真。それと、消した書類が、あるはずだ。さがせ。"]);

    // 点検：出した写真は、どれか
    function folder() {
      const b = open("点検", `<div class="files">${[["9月_点検", "9/11 16:02"], ["9月_点検_撮り直し", "9/11 16:03"], ["9月_点検_撮り直しの撮り直し", "9/11 16:03"], ["9月_点検_出したほう", "9/11 16:20"]].map(([n, t], i) => `<button type="button" data-i="${i}"><b>${n}</b><small>${t}</small></button>`).join("")}</div>`);
      b.querySelectorAll("button").forEach(x => (x.onclick = async () => {
        const i = +x.dataset.i;
        if (i === 3) return take("tenken", ["我:「出したほう」。……分かりやすい。", "師:出してないほうも、消さないんだな。こいつは。"]).then(() => win.classList.remove("on"));
        open("点検", `<div class="shot s${i}"><svg viewBox="0 0 294 190"><rect width="294" height="190" fill="${i === 2 ? "#0b0b0b" : "#c9c4b8"}"/>${i === 2 ? "" : `<path d="M24 34h98v80H24Z" fill="#cfe0ea" stroke="#7d786d" stroke-width="5"/><path d="M-20 150 320 122" stroke="#6b767e" stroke-width="9"/><ellipse cx="${i ? 150 : 250}" cy="${i ? 110 : 160}" rx="${i ? 150 : 78}" ry="${i ? 96 : 62}" fill="#d9a184" transform="rotate(-24 ${i ? 150 : 250} 130)"/><path d="M${i ? 60 : 214} ${i ? 72 : 128}q30-26 62-10" stroke="#c98d70" stroke-width="4" fill="none"/>`}</svg></div>`);
        await say([["我:……親指です。", "師:親指だな。"], ["我:親指が、大きくなりました。", "師:近づいてどうする。"], ["我:まっくらです。", "師:レンズを、ふさいだんだろ。親指で。"]][i]);
        folder();
      }));
    }
    // 経費：はねられた3つ
    function money() {
      const L = [["軍手　2組", "8/4", ["我:「片手は、ポケットに入れてください」。", "師:経理は、手が2本あるのを知らないのか。"]], ["電球　1個", "8/21", ["我:「まだ光っているなら、不可」。", "師:光らなくなってから、暗い中で替えろってことだ。"]], ["ステンレスのねじ　12本", "9/2", null]];
      const b = open("経費　差し戻し", `<div class="files">${L.map(([n, t], i) => `<button type="button" data-i="${i}"><b>${n}</b><small>${t}　差し戻し</small></button>`).join("")}</div>`);
      b.querySelectorAll("button").forEach(x => (x.onclick = async () => { const i = +x.dataset.i; if (i === 2) { await take("neji", ["我:ねじを、12本。……使いみちが、書いてないです。", "師:書けないものに、使うのか。"]); win.classList.remove("on"); } else await say(L[i][2]); }));
    }
    function mail() {
      const M = [
        ["小川", "脚立、返しました", "脚立、返しました。<br>足が一本、短くなった気がします。", "床が、高いんです。"],
        ["宮下 まゆみ", "3階の電球", "1. 廊下の電球が、切れています。<br>2. 切れそうだと、3日前から知っていましたね。<br>以上です。", "はい。最後まで、使ってあげたくて。"],
        ["全社", "明日の天気", "膝が、痛みます。<br>明日は、傘をお持ちください。<br>設備　山口", "（返信 42件）「助かります」ほか"],
        ["真壁 みなと", "おはようございます", "12階の電球、替えてくださって、ありがとうございました。<br>明るくて、いい階段になりました。<br>真壁", "", "こちらこそ。階段を、いいと言われたのは"],
      ];
      const b = open("メール", `<div class="files">${M.map((m, i) => `<button type="button" data-i="${i}"><b>${m[1]}</b><small>${m[0]}</small></button>`).join("")}</div>`);
      b.querySelectorAll("button").forEach(x => (x.onclick = async () => {
        const m = M[+x.dataset.i];
        open(m[1], `<div class="mail2"><small>${m[0]}</small><p>${m[2]}</p>${m[3] ? `<p class="re">${m[3]}</p>` : `<p class="re draft"><small>下書き　送っていない</small>${m[4]}</p>`}</div>`);
        if (m[4]) await say(["我:真壁さん、だ。……返事、途中で止まってます。", "師:……送れなかったのか。送らなかったのか。"]);
      }));
    }
    function bin() {
      if (have.has("shinsei")) return open("ごみ箱", `<p class="line">3通目は、壊れている。戻すのに、時間がかかる。</p>`);
      spot = "bin";
      const b = open("ごみ箱", `<p class="line">9月12日 7:52 に消された書類　3件</p><p class="line">戻すには、本人の確認がいります。</p><form><label>ひみつの質問<b>いちばんの、友だちは？</b><input type="text" autocomplete="off" enterkeyhint="done" placeholder="文字で答える"></label><button type="submit">答える</button></form>`);
      const f = b.querySelector("form"), inp = f.querySelector("input");
      f.onsubmit = async e => {
        e.preventDefault();
        const v = inp.value.trim().replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
        if (!v) return;
        inp.blur();
        if (/13|十三/.test(v)) {
          SND.play("show");
          spot = "desk";
          await take("shinsei", ["我:開きました。……13番の、レンチです。", "師:友だちか、それ。", "我:「すなお。長いつきあい」。友だちですよ。"], ["師:3通、消してるな。2通は戻った。3通目は、壊れてる。……時間をかければ、戻せる。", "我:12階の、手すり。", "師:…………", "師:続きは、本人に聞く。"]);
          win.classList.remove("on");
          return;
        }
        nb.lose();
        const R = [[/小川/, ["師:脚立のやつか。……ちがうらしい。"]], [/真壁|みなと/, ["師:…………ちがった。", "師:……そうだったら、よかったのにな。"]], [/宮下/, ["師:3日前から知ってましたね、の人だぞ。"]], [/師匠/, ["師:会ったこともない。"]], [/レンチ|工具/, ["師:方向は、合ってそうだな。……何番だ。"]], [/膝|ひざ/, ["師:いちばんの敵だろ、それは。"]], [/14/, ["師:いちばん、仲が悪いやつだ。"]], [/8|10|12|17/, ["師:工具なのは、合ってる。……つきあいの長いやつだ。"]], [/電球/, ["師:切れる友情だな。"]], [/脚立|階段|ねじ/, ["師:近い気もするが、ちがう。"]], [/いない|なし|ゼロ/, ["師:…………やめろ。ちがったから、いいけどな。"]], [/猫|ねこ|犬|いぬ/, ["師:飼ってたら、もう少し早く帰るだろ。"]]];
        await say((R.find(r => r[0].test(v)) || [0, [["師:「" + v + "」は、ちがうらしい。"], ["師:こいつのことを、もう少し知ってから答えろ。机の上に、全部ある。"]][Math.min(1, (bin.n = (bin.n || 0) + 1) - 1)]])[1]);
        if (!nb.line) { nb.full(); await say(["師:切れた。……つなぎ直した。"]); }
        inp.value = "";
      };
    }
    nb.pc = { open: n => [...desk.children].find(b => b.dataset.n === n).click(), have }; // テスト用
    await all;
    // ───────── 帰りぎわ
    spot = "off";
    win.classList.remove("on");
    const t = q(".toast");
    t.innerHTML = "<small>小川</small>山口さん、まだいます？<br>設備の部屋、電気ついてますよ";
    t.classList.add("on");
    SND.tick(500, 0.08, 0.1);
    await wait(900);
    await say(["師:……人が、来るぞ。電気だ。", "我:消せますか。ここから。", "師:部屋のカメラを開け。スイッチは、壁の右下だ。"]);
    await new Promise(ok => { const s = q(".sw"); s.classList.add("live"); s.onclick = () => { s.onclick = null; ok(); }; });
    SND.tick(180, 0.16, 0.12);
    cam.classList.add("off");
    t.classList.remove("on");
    SND.stage(0);
    await wait(1500);
    await say(["我:……消えました。", "師:「人がいなくなったら、消す」。書いてあるとおりだ。", "我:師匠。壁の工具、一本だけ、かたちしか残ってないですね。", "師:13番だな。……友だちは、出かけてるらしい。"]);
  },
});
