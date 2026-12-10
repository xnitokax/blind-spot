// =========================================================
//  memo：任務2の部署コード一覧（右上の LIST ボタンで開く画面）
//    2026/12/02 nitoka の流れ（2-1）で、書きこむ表をやめて、読むだけの文書にした
//      ファイルサーバーの「部署コード一覧.txt」（総務課の宮下が、まめにまとめている）。上に「編集済み」。ところどころ番号が抜けている
//      （なくなった部署・本社から出ていった部署は、宮下がその日のうちに消している。あの部屋は、はじめから載っていない）
//    ボタンは、師匠が「上で、いつでも見えるように追加しといた」と言うのに合わせて出る（台本の { set: { memo: true } }）
//    はじめて開くと、師匠のひとこと → 外に送っていないのに逆探知が上がる（見張られている伏線。1回だけ。これで負けにはしない）
//    開くたびに、いまの段階で何を探せばいいかを、師匠がひとこと（memoStage。段階が変わってから、はじめて開いたときだけ）
//    画面に部署ができた年が分かる文が出たら、裏で覚えておく（段階を進めるため。一覧には書きこまない）
//  台本の書き方は src/scenario.js の m2.memo
// =========================================================

const memoState = () =>
  (state.memo ||= {
    years: {},
    said: {},
  });
const memoRows = () => [
  ...CH.memo.rows,
  ...(CH.memo.former || []).map(r => ({ ...r, former: true })),
  { ...CH.memo.special, special: true },
];
// LIST ボタンを出すのは、memo の目標（from 番目）で師匠が「追加しといた」と言ってから
//   その目標を飛ばして先へ進んだとき（手がかりを先に見つけていたとき）は、そのまま出す
const memoReady = () => {
  if (!CH?.memo || !state || state.over) return false;
  const from = CH.memo.from ?? 0;
  return state.objIdx > from || (state.objIdx === from && !!state.flags?.memo);
};
const isMemoOpen = () => $("memo")?.classList.contains("on");

// ---------------- 画面に出たものを拾う（print のたびに呼ばれる） ----------------
//   部署ができた年が分かる文（when）が出たら、覚えておく（段階を進めるため）
function memoSeen(el) {
  memoButton();
  if (!CH?.memo || !state || el.closest?.("#memo")) return;
  const m = memoState(),
    text = el.textContent;
  for (const r of memoRows()) {
    if (r.year && !m.years[r.name] && r.when?.some(w => text.includes(w))) {
      m.years[r.name] = true;
      state.idle = 0; // 進んだので、行き詰まりの数え直し（logic.js の stuckHint）
    }
  }
}

// ---------------- LIST ボタン（右上。SOUND の隣） ----------------
function memoButton() {
  let b = $("memoBtn");
  if (!b) {
    b = document.createElement("button");
    b.id = "memoBtn";
    b.type = "button";
    b.textContent = "LIST";
    b.setAttribute("aria-label", "部署コード一覧を開く");
    b.hidden = true;
    $("mute").after(b);
    b.addEventListener("click", e => {
      e.stopPropagation();
      if (isBusy() || !memoReady()) return;
      openMemo();
    });
  }
  const show = memoReady();
  b.hidden = !show;
  if (!show && isMemoOpen()) closeMemo();
}

// ---------------- 画面 ----------------
function memoEl() {
  let el = $("memo");
  if (el) return el;
  el = document.createElement("div");
  el.id = "memo";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "部署コード一覧");
  el.innerHTML = `
    <div class="memo-box">
      <div class="memo-head">
        <h2></h2><span class="memo-sub"></span>
        <button type="button" class="memo-close">とじる</button>
      </div>
      <div class="memo-trace" aria-label="逆探知"><span>TRACE</span><i><b></b></i><span class="n"></span></div>
      <div class="memo-table"></div>
      <div class="memo-voice"></div>
    </div>`;
  document.body.appendChild(el);
  el.addEventListener("click", e => {
    if (e.target.closest(".memo-close")) closeMemo();
  });
  el.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Escape") closeMemo();
  });
  return el;
}

// 見張られている：はじめて一覧を開くと、外に送っていないのに逆探知が上がる（罰ではなく、誰かに覗かれている演出）
//   外から読まれたログが一瞬出る。これで 100% にはしない
function memoWatched() {
  const conf = CH.memo.watched,
    m = memoState();
  if (!conf || m.said.watched) return false;
  m.said.watched = true;
  const up = Math.max(0, Math.min(conf.trace ?? 5, 99 - state.trace));
  addLog(conf.log || "READ ← ???", "bad");
  SFX.alert();
  if (up) addTrace(up);
  memoTrace();
  return (conf.say || [])
    .filter(s => up || !s.includes("{up}")) // 上げられなかったとき（99% のとき）は、「上がった」の行は言わない
    .map(s => s.replaceAll("{up}", String(up)).replaceAll("{trace}", `${Math.round(state.trace)}%`));
}

async function openMemo() {
  const m = memoState(),
    conf = CH.memo;
  $("memoBtn")?.classList.remove("spot");
  SFX.select();
  memoEl().classList.add("on");
  renderMemo();
  memoButton();
  if (finePointer) memoEl().querySelector(".memo-close").focus({ preventScroll: true });
  // はじめて開いたとき：師匠のひとこと（声の欄を光らせる）→ しばらくして、逆探知が上がる
  if (conf.first && !m.said.first) {
    const v = memoEl().querySelector(".memo-voice");
    v.classList.add("spot");
    await memoSay(conf.first.say, "first");
    v.classList.remove("spot");
    if (!isMemoOpen()) return;
    await sleep(REDUCED ? 300 : 1200);
    const lines = memoWatched();
    if (lines?.length) await memoSay(lines);
    return;
  }
  // 開くたびに、いまの段階のひとことを、1つ先へ進めて言う（1・2回目はつぶやき、3回目くらいからヒント）
  const st = memoStage();
  const lines = st && memoHintNext(st, true);
  if (lines) memoSay(lines);
}

// 段階 st のひとこと（hints[st] の次の1つ）を返して、1つ進める。全部言い終えていたら null
//   hints[st] … [[1回目], [2回目], [3回目] …]（文字列の並びだけなら、1つだけ）
//   fromOpen … 一覧を開いたとき。開くたびに進みすぎないよう、前のひとことから3回はコマンドを打ってから
function memoHintNext(st, fromOpen) {
  const m = memoState(),
    raw = CH.memo.hints?.[st];
  if (!raw?.length) return null;
  const levels = Array.isArray(raw[0]) ? raw : [raw];
  const lvl = (m.lvl ||= {});
  const n = lvl[st] || 0;
  if (n >= levels.length) return null;
  const now = state.cmdLog?.length || 0;
  if (fromOpen && m.lastHint != null && now - m.lastHint < 3) return null;
  lvl[st] = n + 1;
  m.lastHint = now;
  return levels[n];
}

// 推理の段階（一覧を開いたときの、師匠のひとこと hints のどれを出すか）
//   find … 宮下のファイルを、まだ見つけていない（一覧がない）／ open … まだ一覧を開いていない ／ rule … 決まり（三角数）を外で調べる ／ when … あの部屋ができた年を探す
//   years … まわりの部署ができた年を探す ／ gone … あいだにできて、今はない部署を探す ／ try … 番号を出して、社内を探す
//   null … 番号が分かった
function memoStage() {
  const conf = CH.memo,
    m = memoState();
  if (state.clues.includes(conf.special.clue)) return null;
  if (!state.flags.memo) return "find";
  if (conf.first && !m.said.first) return "open";
  if (!state.clues.includes(conf.rule)) return "rule";
  if (!m.years[conf.special.name]) return "when";
  if (!(conf.around || []).every(n => m.years[n])) return "years";
  if (!(conf.former || []).every(r => m.years[r.name])) return "gone";
  return "try";
}

function closeMemo() {
  const el = $("memo");
  if (!el?.classList.contains("on")) return;
  el.classList.remove("on");
  SFX.select();
  focusCmd();
}

// 師匠のひとこと（一覧の画面の下に、いつもの画面と同じように1文字ずつ出す。端末のログにも残す）
let memoVoiceRun = 0;
async function memoSay(lines, key) {
  const m = memoState();
  if (!lines?.length) return;
  if (key) {
    if (m.said[key]) return;
    m.said[key] = true;
  }
  const run = ++memoVoiceRun;
  const v = memoEl().querySelector(".memo-voice");
  v.innerHTML = "";
  for (const [i, s] of lines.entries()) {
    if (i) await sleep(REDUCED ? 300 : 1150); // 読み終えてから、次のセリフ（いつもの画面と同じ間）
    if (run !== memoVoiceRun) return; // 次のひとことが始まったら、前のは打ち切る
    printLine(s);
    const text = lineParts(s).text;
    v.insertAdjacentHTML("beforeend", `<p><span class="who">師匠</span><span class="t"></span></p>`);
    const t = v.lastElementChild.querySelector(".t");
    SFX.radio();
    if (REDUCED) {
      t.textContent = text;
      continue;
    }
    for (const ch of text) {
      if (run !== memoVoiceRun) return;
      t.textContent += ch;
      v.scrollTop = v.scrollHeight;
      await sleep("。、…！？.,".includes(ch) ? 90 : 38);
    }
  }
}

// 右上の TRACE（一覧を開いていても、逆探知が見えるように）
function memoTrace() {
  const el = $("memo");
  if (!el || !state) return;
  const t = Math.min(100, Math.round(state.trace));
  el.querySelector(".memo-trace b").style.width = `${t}%`;
  el.querySelector(".memo-trace .n").textContent = `${t}%`;
  el.querySelector(".memo-trace").classList.toggle("danger", t >= 70);
}

// 一覧の文書：いまある本社の部署だけを、コードの小さい順に（なくなった部署・あの部屋は載っていない）
//   doc … { file, tag, meta, notes }（台本の DEPT_LIST。ファイルサーバーで open したときと同じ中身）
function renderMemo() {
  const conf = CH.memo,
    doc = conf.doc || {},
    el = memoEl();
  memoTrace();
  el.querySelector(".memo-head h2").textContent = doc.file || "部署コード一覧";
  el.querySelector(".memo-sub").textContent = doc.tag || "";
  const rows = [...conf.rows].sort((a, b) => +a.code - +b.code);
  let html = doc.meta ? `<p class="memo-meta">${esc(doc.meta)}</p>` : "";
  html += `<div class="memo-row memo-th"><span>コード</span><span>部署名</span></div>`;
  for (const r of rows)
    html += `<div class="memo-row"><span class="memo-code">${esc(r.code)}</span><span class="memo-name">${esc(r.name)}</span></div>`;
  for (const n of [].concat(doc.notes || doc.note || [])) html += `<p class="memo-note">${esc(n)}</p>`;
  el.querySelector(".memo-table").innerHTML = html;
}
