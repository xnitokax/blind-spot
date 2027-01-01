// =========================================================
//  koe-docs：三部の記録（何人かの話で使うもの）。どれも二部で取ってきた物、という前提。中身は Claude の叩き台（2026/12/28）
//    data-s が、ふれられる字・場所。src（出どころ）は必ず書く
//    会社の時計で出る記録（23:00〜3:00 は、本当より31分進んでいる）：社員証・自販機・カメラ・スマホの控え
//    ずれない記録：守衛の手書き・工具のノート（手書き）・タクシー（社外）・しおりのスマホ（社外）
// =========================================================
var KOE_DOCS = (() => {
  // ---- 写真（線画） ----
  const hot = (id, x, label) => `<g data-s="${id}" data-x="${label}"><rect class="hot" ${x} rx="3"/></g>`;
  // 階段の写真：窓・壁の汚れ・手すり
  const TREE = `<g fill="#5d7a52"><circle cx="52" cy="92" r="22"/><circle cx="76" cy="78" r="25"/><circle cx="96" cy="98" r="19"/><circle cx="66" cy="104" r="20"/></g><g fill="#7b9a68"><circle cx="70" cy="70" r="11"/><circle cx="88" cy="84" r="9"/><circle cx="50" cy="84" r="8"/></g><path d="M74 124 72 100M72 108 60 96M73 104 88 92" stroke="#5b4a3a" stroke-width="3.5" fill="none"/>`;
  const KYUSHU = `<path d="M214 58c7-4 13-1 15 4 4-1 9 3 7 9 5 5 3 14-2 18 2 8-2 15-7 19-1 8-7 13-12 9-6-3-5-11-3-16-5-4-6-11-3-16-6-3-8-10-4-15-2-5 3-11 9-12Z" fill="#a58f6e" opacity=".62"/><path d="M203 84c-3 2-6 1-7-2M206 104c-3 3-3 6-6 7" stroke="#a58f6e" stroke-width="3" opacity=".5" fill="none"/>`;
  const stair = (in_, out, light = 1) => `<svg class="photo" viewBox="0 0 294 190"><defs><linearGradient id="w${light}" x1="0" x2="1"><stop offset="0" stop-color="#dcd8cd"/><stop offset="1" stop-color="#b9b3a6"/></linearGradient></defs>
    <rect width="294" height="190" fill="url(#w${light})"/><g ${in_}>
    <rect x="24" y="34" width="98" height="92" fill="#cfe0ea"/>${out}<path d="M24 34h98v92H24ZM73 34v92" fill="none" stroke="#7d786d" stroke-width="5"/>
    <path d="M-20 178 320 150" stroke="#8b857a" stroke-width="2"/>
    <g stroke="#59646c" fill="none"><path d="M-20 140 320 112" stroke-width="9" stroke="#6b767e"/><path d="M-20 137 320 109" stroke-width="2.500" stroke="#c4ccd1"/><path d="M20 138v44M92 132v44M164 126v44M236 120v44" stroke-width="5"/></g></g>
    <rect width="294" height="190" fill="${light === 2 ? "#ff9a4a" : "#fff"}" opacity="${light === 2 ? 0.1 : 0}"/></svg>`;
  const F1 = stair("", `<path d="M24 104q12-14 24 0t24 0 24 0 26 0v22H24Z" fill="#6d8a5e"/><g fill="none" stroke="#4d565c" stroke-width="2.500"><circle cx="58" cy="112" r="10"/><circle cx="88" cy="112" r="10"/><path d="M58 112 70 96 84 96 88 112M70 96 74 112 84 96"/></g>`) .replace("</g>\n    <rect", `<rect x="196" y="112" width="15" height="34" rx="4" fill="#b8392e"/><rect x="200" y="105" width="7" height="8" fill="#333"/></g>\n    <rect`);
  const F3 = stair("", TREE + "").replace('<path d="M-20 178', KYUSHU + '<path d="M-20 178');
  const F12 = stair('transform="translate(-13 -5) scale(1.07)"', TREE, 2).replace('<path d="M-20 178', KYUSHU + '<path d="M-20 178');
  // 現場の写真：非常階段の踊り場
  const post = (x, k) => `<path d="M${x} 58V150" stroke="#8d979d" stroke-width="7"/><path d="M${x - 2} 58V150" stroke="#c9d2d7" stroke-width="1.500"/><rect x="${x - 15}" y="146" width="30" height="10" fill="#7b858b"/>${[-9, 0, 9].map((d, i) => k === 3 && i === 2 ? `<circle cx="${x + d}" cy="151" r="3.600" fill="#7a4526"/>` : `<circle cx="${x + d}" cy="151" r="3.200" fill="#f3f7f9" stroke="#5e686e" stroke-width=".8"/>`).join("")}`;
  const GENBA1 = `<svg class="photo" viewBox="0 0 294 176"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fa3b8"/><stop offset="1" stop-color="#e6cdb4"/></linearGradient></defs><rect width="294" height="176" fill="url(#sky)"/>
    <g fill="#6b7683"><path d="M0 130V88h30v42M34 130V70h26v60M66 130V96h38v34M112 130V78h22v52M140 130V100h46v30M192 130V64h24v66M222 130V90h34v40M262 130V80h32v50"/></g><g fill="#f2dfb0" opacity=".8"><path d="M38 78h4v4h-4zM48 90h4v4h-4zM196 74h4v4h-4zM206 88h4v4h-4zM118 88h4v4h-4z"/></g>
    <path d="M0 156H294V176H0Z" fill="#59626a"/><path d="M0 160H294M0 168H294" stroke="#4a5259" stroke-width="1.500"/>
    ${[36, 110, 184, 258].map(post).join("")}
    <path d="M-4 58H298" stroke="#8d979d" stroke-width="9"/><path d="M-4 55H298" stroke="#dbe3e7" stroke-width="2"/><path d="M-4 102H298" stroke="#8d979d" stroke-width="5"/>
    <g transform="rotate(-5 40 126)"><path d="M-10 122H128" stroke="#e8c02e" stroke-width="11"/><path d="M-10 122H128" stroke="#23201a" stroke-width="11" stroke-dasharray="7 13"/></g>
    ${hot("rail", 'x="2" y="46" width="290" height="22"', "手すり　まっすぐ")}${hot("neji", 'x="92" y="142" width="112" height="18"', "新しいねじ")}${hot("sabi", 'x="236" y="140" width="46" height="20"', "さびたねじ")}</svg>`;
  const bolt = (x, y) => `<path d="M${x - 15} ${y - 9}h30l5 9-5 9h-30l-5-9Z" fill="#e9eff2" stroke="#6b757b" stroke-width="1.500"/><path d="M${x - 11} ${y - 5}h20" stroke="#fff" stroke-width="3"/>`;
  const GENBA2 = `<svg class="photo" viewBox="0 0 294 120"><rect width="294" height="120" fill="#6d767d"/><path d="M0 84H294V120H0Z" fill="#4f585f"/><rect x="24" y="30" width="246" height="58" fill="#98a3a9"/><path d="M24 32H270" stroke="#c9d2d6" stroke-width="3"/><rect x="118" y="-4" width="46" height="36" fill="#8d989f"/><path d="M122-4V32" stroke="#ced7dc" stroke-width="3"/>
    ${bolt(62, 60)}${bolt(142, 60)}
    <path d="M208 50h30l5 10-5 10h-30l-5-10Z" fill="#7d4727" stroke="#4e2a15" stroke-width="1.500"/><path d="M212 54h8M226 64h9M214 65h5" stroke="#b06a3a" stroke-width="2.500"/><path d="M203 78q20 9 40 0" stroke="#7d4727" stroke-width="3" opacity=".6" fill="none"/>
    <g fill="none" stroke-linecap="round"><path d="M236 52C250 40 262 48 256 60S238 78 252 88 274 80 268 96" stroke="#22315c" stroke-width="2.600"/><path d="M237 56C249 46 257 52 252 62S236 78 247 90" stroke="#e07a2c" stroke-width="1.900"/></g>
    ${hot("neji", 'x="34" y="42" width="136" height="38"', "新しいねじ")}${hot("sabi", 'x="194" y="42" width="44" height="38"', "さびたねじ")}${hot("ito", 'x="240" y="40" width="38" height="60"', "ねじに、からんだ糸くず")}</svg>`;

  const row = (id, cells, x) => `<tr data-s="${id}"${x ? ` data-x="${x}"` : ""}>${cells.map(c => `<td>${c}</td>`).join("")}</tr>`;
  const K = s => `<b class="k">${s}</b>`;

  return {
    // 2026/12/29 nitoka「意味が分からん。最終更新日と、自動か手動か見ても意味わからんくない？時間で検索して、出てきた中身とかならわかるけど、何が分かるのか、全くわからん。」
    //   → 「写しの一覧」（名前・最終更新・自動／手動）をやめて、見れば何が分かるかすぐ言える、2つの記録に分けた
    //   守衛も載せる。除くのは記録ではなく、師匠（2026/12/30 nitoka「守衛もそこに入れないと。守衛を除いたのは師匠なんだから。」）
    //   真壁 みなとは載せない。会社の中のデータは消されている（同じ日 nitoka「データ消されてるんだから、真壁みなと入れなくていいんじゃない？」）。自販機の明細に残っているのは、社外の会社の記録だから
    //   望月・佐伯の部署は、表向きの IT統括部（同じ日 nitoka「望月透が◻️になってるのは良くないかも。表面の何かの部署入れといて。」）。本当の所属（千里眼）は、最後の章で名札に出る
    //   在館表：時刻を選ぶと、そのときビルの中にいた人が出る（会社の時計。31分ずれていても、1時間ごとなら食いちがわない）
    zaikan: {
      name: "在館表", cls: "screen",
      src: "守衛室の画面。社員証のゲートの記録から、その時刻にビルの中にいた人を出す。",
      find: { hour: "11-23" },
      hours: [["11-22", "9/11　22:00"], ["11-23", "9/11　23:00"], ["12-00", "9/12　0:00"], ["12-01", "9/12　1:00"], ["12-02", "9/12　2:00"], ["12-03", "9/12　3:00"], ["12-04", "9/12　4:00"], ["12-05", "9/12　5:00"], ["12-06", "9/12　6:00"]],
      rows: [ // id・名前・部署・最後にいた時刻（夜10時から数えて、何時間目まで）
        ["ando", "安藤 樹里", "経営企画部", 8], ["saeki", "佐伯 渉", "IT統括部", 0], ["hase", "長谷部 昇", "警備（夜勤）", 8], ["mochi", "望月 透", "IT統括部", 4], ["yama", "山口 史郎", "総務部", 1],
      ],
      // 望月が2時の表に残っているのは、会社の時計が31分進んでいるから（1時36分には、もうタクシーの中）。気づいた人には、koe-shiori.js の三幕で返ってくる
      seek: s => ({ hour: s === "saeki" ? "11-22" : s === "mochi2" ? "12-02" : "11-23" }),
      html(q) {
        const k = this.hours.findIndex(h => h[0] === q.hour), rows = this.rows.filter(r => r[3] >= k), t = this.hours[k][1].split("　")[1];
        return `<h4>在館表</h4><p class="ask">${t} に、ビルの中にいた人</p><table class="gate"><tr><th>名前</th><th>部署</th></tr>${rows.map(r => `<tr data-s="${r[0]}${r[0] === "mochi" && q.hour === "12-02" ? 2 : ""}" data-x="${t}　${r[1]}"><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}</table><small>${rows.length}人</small>`;
      },
    },
    // 写しの記録：だれの記憶を、いつ、だれが、どうしたか。名前と日付で探す（最後の章で、案内が出す）
    //   写しは、1秒ごとに書きたされる（2027/1/1 nitoka「1日に一回なん？更新って。だったら1秒ごとに変わるのは変かも。1秒ごと変わる方がらしいけど」）。0:00 に、前の日の合計（86,400秒）が一行だけ残る
    koshin: {
      name: "写しの記録", cls: "screen",
      src: "千里眼の中の記録。だれの記憶を、いつ、どうしたか。",
      find: { name: "安藤", hour: "" },
      hours: [["", "日付　すべて"], ["11", "9/11"], ["12", "9/12"], ["13", "9/13"], ["27", "9/27"]],
      rows: [ // id・日・時刻・名前・読み・したこと・した人
        ...[["安藤", "あんどう", "ando"], ["山口", "やまぐち", "yama"], ["真壁 しおり", "まかべしおり", "shiori"]].flatMap(([n, y, id]) => [11, 12, 13, 27].map(d => [id, d, "0:00", n, y, "一日ぶん　86,400秒", "自動"])),
        ["mina", 11, "0:00", "真壁 みなと", "まかべみなと", "一日ぶん　86,400秒", "自動"], ["mina", 11, "23:57", "真壁 みなと", "まかべみなと", "全部を削除", "本人"],
        ["mochi", 11, "0:00", "望月", "もちづき", "一日ぶん　86,400秒", "自動"], ["mochi", 12, "0:00", "望月", "もちづき", "一日ぶん　86,400秒", "自動"],
        // 短いほう：時計を進めたこと・偽のメッセージを打ったこと・相談したこと。望月の写しは、それも知らない
        ["mijika", 12, "3:13", "望月", "もちづき", "短い切り取り　12か所", "本人"], ["kiri", 12, "3:14", "望月", "もちづき", "15分を切り取り", "本人"], ["tome", 12, "3:14", "望月", "もちづき", "自動の追加を停止", "本人"],
      ].sort((a, b) => a[1] - b[1] || parseInt(a[2]) * 60 + +a[2].split(":")[1] - parseInt(b[2]) * 60 - +b[2].split(":")[1]),
      seek: s => ({ name: /^(kiri|tome|mochi|mijika)/.test(s) ? "望月" : /^mina/.test(s) ? "みなと" : "", hour: "" }),
      html(q) {
        const n = q.name.replace(/[\s　]/g, "").replace(/(樹里|史郎|透)$/, ""), rows = this.rows.filter(r => (!n || r[3].replace("　", "").replace(" ", "").includes(n) || r[4].includes(n)) && (!q.hour || r[1] === +q.hour));
        const none = !n && !q.hour ? "名前か日付を入れてください" : !rows.length && "この日の記録はありません";
        return `<h4>写しの記録</h4><table class="gate utsu"><tr><th>日時</th><th>だれの記憶</th><th>内容</th><th>操作</th></tr>${none ? `<tr><td colspan="4" class="none">${none}</td></tr>` : rows.map(r => `<tr data-s="${r[0]}${r[1]}-${r[2].replace(":", "")}" data-x="9/${r[1]} ${r[2]}　${r[5]}　${r[6]}"${r[6] === "本人" ? ' class="own"' : ""}><td>9/${r[1]} ${r[2]}</td><td>${r[3]}</td><td>${r[5]}</td><td>${r[6]}</td></tr>`).join("")}</table>`;
      },
    },
    jihan: {
      name: "自販機の記録", cls: "bill",
      src: "12階の自販機。社員証で払うので、だれが何を買ったか、自販機の会社に残る。",
      html: `<h4>自動販売機　12F　利用明細</h4><table><tr><th>日時</th><th>社員証</th><th>品</th><th class="n">円</th></tr>
        ${row("a", ["9/11 10:02", "望月", "ブラック", "130"])}${row("b", ["9/11 15:20", "真壁", "カフェオレ", "150"])}${row("c", ["9/11 18:41", "佐伯", "おしるこ", "150"])}${row("bk", ["9/12 0:12", "望月", "ブラック", "130"])}${row("au", ["9/12 0:12", "望月", "カフェオレ", "150"])}${row("d", ["9/14 9:55", "佐伯", "おしるこ", "150"])}</table>`,
    },
    taxi: {
      name: "タクシーの領収書", cls: "bill",
      src: "経費のシステムに、本人が入れた写し。タクシーの機械が打ったもの。",
      html: `<h4>領 収 書</h4><p class="yen">¥8,900</p><table>
        ${row("hi", ["乗車日", "2026年 9月12日"])}${row("uke", ["配車の受付", "1:14"])}${row("nori", ["乗車", "1:36　本社前"])}${row("ori", ["降車", "2:09　三鷹"])}${row("ken", ["お支払い", "チケット　望月 様"])}</table><small>みどり交通　無線 044 号車</small>`,
    },
    // タクシー会社の電話の録音。▶ で、本当に聞ける（音は tools/voice/denwa.py → docs/sfx/rec/）。cue … 何秒目に、どの行が聞こえるか
    //   2027/1/1 nitoka「タクシーを呼んだってのが、証拠になってない。何か音がしてるとか、別の証拠が必要。」
    //   はじめは、手すりの音に聞こえる → 20台に1台ずつ鍵をかける部屋だと分かって、鍵の音になる（Claude の案）
    denwa: {
      name: "タクシーの電話", cls: "screen",
      src: "タクシー会社の録音。「品質向上のため」、電話は全部残っている。",
      cue: { "taxi-1": [[0.3, "u1"], [3.5, "k1"], [8.1, "o1"], [9.2, ""]], "taxi-2": [[0.3, "u2"], [3.2, "k2"], [4.3, "o2"], [4.85, "k2"], [6.6, ""]] }, // denwa.py が最後に出す秒
      html: `<h4>通話の録音　望月 様</h4>
        <p class="call"><button type="button" data-rec="taxi-1" aria-label="1時14分の電話を聞く"></button><b>1:14</b>受付への電話</p>
        <table class="talk">${row("u1", ["受付", "はい、配車センターです。"], "1:14　受付")}${row("k1", ["望月", "1時半ごろに、1台お願いします。<br>帝和の本社前です。"], "1:14　望月の電話")}${row("o1", ["後ろ", "（ガシャン）"], "1:14　後ろの音")}</table>
        <p class="call"><button type="button" data-rec="taxi-2" aria-label="1時31分の電話を聞く"></button><b>1:31</b>運転手からの電話</p>
        <table class="talk">${row("u2", ["運転手", "お車、着きました。本社前です。"], "1:31　運転手")}${row("k2", ["望月", "すみません。もう少し、待ってください。"], "1:31　望月の返事")}${row("o2", ["後ろ", "（ガシャン）"], "1:31　後ろの音")}</table>`,
    },
    himo: {
      // ひもだけの表をやめて、会社が貸している物ぜんぶの表に（2027/1/1 nitoka「これ特別すぎるから、なんか、濁してほしいけどね。備品とか。備品だと広いから、もうちょい狭めてもいいけど」）
      //   その前の直し：「ヒモの帳簿ってのは分かりづらいかもね。」「社員証のひもって言葉を使った方がいいかもね。」（同じ日）→ 物の名前は「社員証のひも」のまま
      name: "貸与品の交換表", cls: "note",
      src: "総務の棚にある、手書きの表。会社が社員に貸している物を、取りかえたときに書く。",
      html: `<h4>貸与品　交換</h4><table class="hand"><tr><th>日</th><th>名前</th><th>部署</th><th>物</th><th>理由</th></tr>
        ${[["oga", "8/27", "小川", "総務", "机の鍵", "", "なくした"], ["nishi", "9/2", "西山", "営業", "傘", "", "電車の中"], ["yama", "9/4", "山口", "設備", "手袋", "", "やぶれた"], ["ishi", "9/8", "石田", "営業", "社員証のひも", "赤", "金色は不可"], ["ono", "9/10", "小野寺", "IT", "社員証のひも", "青", "洗った"], ["mo", "9/14", "望月", "IT", "社員証のひも", "紺に橙", "切れた"], ["mu", "9/18", "向井", "人事", "電卓", "", "2が出ない"]]
          .map(([id, d, n, b, m, c, r]) => row(id, [d, n, b, c ? `${m}<i>${c}</i>` : m, r], [d, n, b, m + (c ? `（${c}）` : ""), r].join("　"))).join("")}</table><small class="hand">※ 金色の相談は、受けません。色は、部署ごとです。　宮下</small>`,
    },
    camera: {
      name: "カメラの記録", cls: "screen",
      src: "守衛室の録画の一覧。非常階段は、12階の1台だけ。",
      html: `<h4>録画　12F 非常階段</h4><table class="gate"><tr><th>開始</th><th>終了</th><th></th></tr>
        ${row("mae", ["9/11 18:02", "9/12 1:30", "録画"], "9/12 1:30 まで　録画")}${row("naka", ["9/12 1:30", "9/12 2:00", "停止"], "9/12 1:30 〜 2:00　停止")}${row("ato", ["9/12 2:00", "9/12 7:14", "録画"], "9/12 2:00 から　録画")}</table><small>停止の理由：メンテナンス</small>`,
    },
    yakan: {
      name: "夜間作業の届",
      src: "夜に作業をするとき、総務に出す届け。紙のスキャン。",
      html: `<h4>夜間作業届</h4><table>${row("who", ["氏名", "望月 透"])}${row("sho", ["所属", "IT統括部"])}${row("basho", ["場所", "12階　機械室"])}${row("tachi", ["立ち会い", "なし"])}</table>
        <table style="margin-top:14px"><tr><th>9月11日（金）</th><th>作業</th></tr>${row("tokei", ["23:00", "時計合わせ（全社）"])}${row("kou", ["23:10", "更新"])}${row("sai", ["3:00", "再起動・時計の確認"])}</table>`,
    },
    // ---- 山口 ----
    tenken: {
      name: "点検の写真",
      src: "設備の点検報告。毎月、階ごとに写真を1枚つける。9月11日の夕方の分。",
      html: k => {
        const F = ["1階", "3階", "12階"][k];
        const hots = k === 1 ? hot("ki3", 'x="22" y="32" width="102" height="96"', "窓の外の木") + hot("shimi3", 'x="192" y="48" width="54" height="76"', "壁の汚れ") : k === 2 ? hot("ki12", 'x="14" y="30" width="108" height="102"', "窓の外の木") + hot("shimi12", 'x="190" y="44" width="58" height="84"', "壁の汚れ") : hot("chari", 'x="22" y="32" width="102" height="96"', "窓の外の自転車") + hot("shoka", 'x="190" y="100" width="28" height="50"', "消火器");
        return `<div class="tog three">${["1階", "3階", "12階"].map((t, i) => `<button type="button" data-k="${i}" class="${i === (k || 0) ? "on" : ""}">${t}</button>`).join("")}</div>
        <div class="ph">${[F1, F3, F12][k || 0]}<svg class="photo over" viewBox="0 0 294 190">${hots}</svg></div>
        <table>${row("kai" + (k || 0), ["場所", `非常階段　${F || "1階"}　手すり`])}${row("ijo" + (k || 0), ["結果", "異常なし"])}${row("sha" + (k || 0), ["点検", "9/11　山口"])}</table>`;
      },
    },
    kogu: {
      name: "工具の貸出ノート", cls: "note",
      src: "設備の部屋に置いてあるノートのスキャン。借りるときと返すときに、手で書く。",
      html: `<h4>工具　貸出</h4><table class="hand"><tr><th>日</th><th>工具</th><th>名前</th><th>借りた</th><th>返した</th></tr>
        ${[["7", "22:40", "23:19"], ["8", "22:43", "23:24"], ["9", "22:38", "23:18"], ["10", "22:41", "23:20"]].map(([d, a, b]) => `<tr><td>9/${d}</td><td>レンチ</td><td>山口</td><td data-s="k${d}" data-x="9/${d} レンチ ${a}">${a}</td><td data-s="r${d}" data-x="9/${d} 返した ${b}">${b}</td></tr>`).join("")}<tr><td>9/10</td><td>脚立</td><td>小川</td><td data-s="ky" data-x="脚立 10:00">10:00</td><td>10:15</td></tr>
        <tr><td>9/11</td><td>レンチ</td><td>山口</td><td data-s="k11" data-x="9/11 レンチ 22:40">22:40</td><td data-s="r11" data-x="9/11 返した時刻が空いている">　　　</td></tr></table>
        <small class="hand">返すときは「作業、終わり」と書くこと</small>`,
    },
    gate2: {
      name: "社員証の記録", cls: "screen",
      src: "1階のゲートの記録。山口の、帰りの分。",
      html: `<h4>退館　山口 史郎</h4><table class="gate"><tr><th>日</th><th>出</th></tr>
        ${[["7", "23:22"], ["8", "23:29"], ["9", "23:23"], ["10", "23:24"], ["11", "23:52"]].map(([d, t]) => row("g" + d, [`9/${d}`, t], `9/${d} ${t} 出`)).join("")}</table>`,
    },
    neji: {
      name: "経費の差し戻し", cls: "screen",
      src: "経費のシステム。はねられた申請も、消えずに残っている。",
      html: `<h4>差し戻しのお知らせ</h4><table>${row("shin", ["申請した人", "総務部　山口 史郎"])}${row("hon", ["品", "ステンレスのねじ　12本"])}${row("kane", ["金額", "2,160円"])}${row("yoto", ["使いみち", "（空欄）"])}${row("riyu", ["返事", "予定にない買い物です。私物とみなします。"])}</table><small>9月2日　経理部</small>`,
    },
    genba: {
      name: "現場の写真",
      src: "9月12日の朝、総務が保険の書類のために撮った。",
      html: `<h4>12階　非常階段</h4><div class="ph">${GENBA1}</div><div class="ph" style="margin-top:8px">${GENBA2}</div><table><tr data-s="himo" data-x="真壁の社員証・ひも　傷みなし"><td>亡くなった人の持ち物</td><td>社員証・ひも（傷みなし）、スマホ、財布</td></tr></table><small>9/12　7:20</small>`,
    },
    shinsei: {
      name: "消された申請書",
      src: "9月12日の朝に消された書類。師匠が戻した。3通目は、まだ戻っていない。",
      html: k => `<div class="tog"><button type="button" data-k="0" class="${k ? "" : "on"}">1通目</button><button type="button" data-k="1" class="${k ? "on" : ""}">2通目</button></div>
        <h4>修理の申請</h4><table>${row("hi" + (k || 0), ["日付", k ? "8月17日" : "8月3日"])}${row("nan" + (k || 0), ["だれ", "設備　山口 史郎"])}${row("nai" + (k || 0), ["内容", k ? "12階の非常階段、手すりがぐらついています。<br>前より、ひどくなりました。" : "12階の非常階段、手すりがぐらついています。<br>直してください。"])}</table>
        <p class="stamp" data-s="kya${k || 0}" data-x="却下">却下</p><small>${k ? "「異常あり」にすると、階段を閉めることになります。<br>点検は「異常なし」で出してください。" : "今年度の予算にありません。"}</small>`,
    },
    shinsei3: {
      name: "3通目の申請書",
      src: "9月12日の朝に消された書類。師匠が戻した。",
      html: `<h4>修理の申請</h4><table>${row("x1", ["日付", "9月1日"])}${row("x2", ["だれ", "設備　山口 史郎"])}${row("x3", ["内容", "12階の非常階段、手すりがぐらついています。<br>お願いします。"])}</table>
        <table style="margin-top:12px"><tr><td>総務</td><td class="no">却下</td></tr><tr><td>管理</td><td class="no">却下</td></tr><tr><td>経理</td><td class="no">却下</td></tr><tr><td>■■■■</td><td class="yes">賛成</td></tr></table>
        <p class="hand" style="margin:14px 0 0;font-size:16px;line-height:1.7">すぐ直してください。<br>山口さんが、一人で直しています。<br>　　　　　　　　　真壁</p>`,
    },
    // ---- しおり ----
    phone: {
      name: "兄のスマホの控え", cls: "screen chat",
      src: "真壁みなとの、会社のスマホ。中身は、いつも会社のサーバーに控えられている。",
      html: `<h4>しおり</h4><small>9月10日</small><p class="in" data-s="ra">日曜、10時でいい？　寝坊しないでよ。<i>21:14</i></p><p class="out" data-s="ra2">ラーメンおごるから許して<i>21:15</i></p>
        <small>9月12日</small><p class="in"><span data-s="kai" data-x="いま、12階の非常階段にいる">いま、12階の非常階段にいる。</span><span data-s="hanashi" data-x="どうしても、話したい">どうしても、話したい。</span><i data-s="toki" data-x="1:28 に届いた">1:28</i></p>
        <p class="out" data-s="iku" data-x="すぐ行く">すぐ行く<i>1:29</i></p><p class="call" data-s="hasshin" data-x="しおりへ発信　1:29　応答なし">しおりへ発信　1:29　応答なし</p>`,
    },
    sphone: {
      name: "しおりさんのスマホ", cls: "screen chat",
      src: "本人に見せてもらった。時刻は、電話会社が合わせている。",
      html: `<h4>着信</h4><table class="gate">${row("chaku", ["兄", "9/12 0:58", "出なかった"], "兄　9/12 0:58　不在着信")}${row("p1", ["兄", "9/9 20:11", "12分"])}${row("p2", ["パン屋", "9/8 6:02", "1分"])}</table>`,
    },
    // ---- 最後 ----
    sodan: {
      name: "相談の記録", cls: "screen chat",
      src: "案内の声との会話。消されていたのを、師匠が戻した。",
      html: `<h4>9月11日　望月 透</h4>
        <p class="out" data-s="s1" data-x="真壁と一緒に、全部話そうと思います → 正しい判断だと思います">真壁が、月曜に全部話すと言っています。僕も一緒に、全部話そうと思います。<i>21:02</i></p><p class="in" data-s="s1b" data-x="21:02 正しい判断だと思います">正しい判断だと思います。</p>
        <p class="out" data-s="s2" data-x="事件は、増えますよね → はい。増えます">でも、そうしたら、事件は増えますよね。<i>21:47</i></p><p class="in" data-s="s2b" data-x="はい。増えます">はい。増えます。</p>
        <p class="out" data-s="s3" data-x="真壁を、止めるべきですか → 正しい判断だと思います">真壁を、止めるべきですか。<i>22:10</i></p><p class="in" data-s="s3b" data-x="22:10 正しい判断だと思います">正しい判断だと思います。</p>
        <p class="out" data-s="s4" data-x="会社の時計を進めれば → 正しい判断だと思います">会社の時計を進めれば、僕はいなかったことになりますか。<i>22:31</i></p><p class="in" data-s="s4b" data-x="はい。正しい判断だと思います">はい。正しい判断だと思います。</p>`,
    },
    yosoku: {
      name: "予測の一覧", cls: "screen",
      src: "9月11日 23:58。予測が止まる、1分前に出ていたもの。",
      html: `<h4>対象：この場所に来る人</h4><table class="yo">${[
        ["y1", "真壁 しおりが、兄の死を調べてほしいと頼む", "97.4%", "的中"],
        ["y2", "頼まれた者が、会社の中に入りこむ", "88.4%", "的中"],
        ["y3", "写しを使って、人を問いつめる", "93.6%", "的中"],
        ["y4", "3人とも、シロにする", "90.2%", "的中"],
        ["shiori", "真壁 しおりを、犯人として告発する", "97.1%", "―"],
        ["y6", "この一覧を読み、こわくなる", "99.3%", "的中"],
      ].map(r => `<tr data-s="${r[0]}" data-x="${r[1]}　${r[2]}"><td>${r[1]}</td><td class="n">${r[2]}<br><small>${r[3]}</small></td></tr>`).join("")}</table>`,
    },
  };
})();
