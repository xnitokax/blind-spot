// =========================================================
//  演算
//  手がかりと目標の判定・検索（言葉のゆれ・件数・並べ方）
// =========================================================

// ---------------- 手がかり ----------------
function countClues(ch) {
  if (ch.clueTotal != null) return ch.clueTotal;
  // 同じ手がかりが何か所かにあっても（検索の notes など）、1つと数える
  const set = new Set();
  for (const node of Object.values(ch.nodes)) {
    if (node.clue) set.add(node.clue);
    for (const e of node.search?.entries || []) if (e.clue) set.add(e.clue);
    for (const d of node.dir || []) if (d.clue) set.add(d.clue);
    for (const a of Object.values(node.actions || {})) for (const x of a.script || []) if (x?.clue) set.add(x.clue);
    // 検索の notes の台本の中で渡す手がかり（任務2：「特別プロジェクト室」がどこにも出てこない）
    for (const n of node.search?.notes || []) for (const x of n.script || []) if (x?.clue) set.add(x.clue);
    // 道具の画面（tools の pages）で渡す手がかり（任務2：電力・入館ゲート）
    for (const t of node.tools || []) for (const p of t.pages || []) if (p.clue) set.add(p.clue);
    for (const t of node.tools || []) if (t.indexClue) set.add(t.indexClue);
    // 人格モデル（任務3）：うその証言（clue）と、崩したときの証言（gives）、質問で渡す手がかり
    for (const l of node.mind?.lies || []) for (const c of [l.clue, l.gives]) if (c) set.add(c);
    for (const t of node.mind?.topics || []) if (t.clue) set.add(t.clue);
  }
  // 禁止ワードで検索したときの台本で渡す手がかり（任務2：「特別プロジェクト室」は検索が禁じられている）
  for (const x of ch.banned?.first || []) if (x?.clue) set.add(x.clue);
  return set.size;
}
// ---------------- 目標（objectives） ----------------
// 任務の中の小さな目標を、上から順に1つずつ進める（書き方は src/scenario.js の先頭を参照）
const mainObjs = () => (CH?.objectives || []).filter(o => !o.side);
const sideObjs = () => (CH?.objectives || []).filter(o => o.side);
const nowObj = () => mainObjs()[state.objIdx] || null;
const objCount = o => (o.clues || []).filter(c => state.clues.includes(c)).length;
const allClues = o => !!o.clues?.length && o.clues.every(c => state.clues.includes(c));
// その手がかりが、どの目標のものか（今の目標・済んだ目標・気になること のうち、見えているものだけ）
function objOf(label) {
  return (
    [...mainObjs().slice(0, state.objIdx + 1), ...sideObjs()].find(o =>
      (o.clues || []).includes(label),
    ) || null
  );
}
function objDone(o) {
  const u = o.until || {};
  if (u.opened) return state.opened.has(u.opened);
  if (u.visited) return state.visited.has(u.visited);
  if (u.clue) return state.clues.includes(u.clue);
  if (u.all) return allClues(o); // その目標の手がかりが、全部そろったら
  return false; // goal は任務完了のときに済ませる
}

function updateClueCount() {
  const o = nowObj();
  const total = CH ? countClues(CH) : 0;
  // noEvidence（任務2）：手がかりの数は出さない（目標を進めるためには、裏で数えている）
  $("eviCount").textContent =
    CH?.noEvidence || (CH?.objectives?.length && !state.objShown)
      ? ""
      : o?.clues?.length
        ? `${objCount(o)}/${o.clues.length}`
        : total
          ? `${state.clues.length}/${total}`
          : "";
  renderObjectives();
}

// 右の欄：CASE（全体の目標）→ MISSION（任務の目的）→ 済んだ目標 → ▶ 今の目標と、その手がかり → 気になること
function renderObjectives(fresh) {
  const li = (cls, html, clue) =>
    `<li class="${cls}"${clue ? ` data-clue="${esc(clue)}" title="押すと、見つけた場所へ飛ぶ"` : ""}>${html}</li>`;
  const box = $("evi");
  // 見つけた手がかりだけを並べる（まだの分を「？？？」で先に見せることはしない）
  const clueItems = o =>
    (CH?.noEvidence ? [] : o.clues || [])
      .filter(c => state.clues.includes(c))
      .map(c => li(`o-clue jump${c === fresh ? " new" : ""}`, `◆ ${esc(c)}`, c))
      .join("");
  let html = "";
  if (S.caseGoal && CH?.objective) html += li("o-sec", "CASE") + li("o-case", esc(S.caseGoal));
  if (CH?.objective) html += li("o-sec", "MISSION") + li("o-mission", esc(CH.objective));
  if (!CH?.objectives?.length) {
    // ゲームの世界（rpg）では、ステータスともちものを出す
    if (document.body.dataset.zone === "rpg") {
      html += li("o-sec", "ステータス") + li("o-case", `ゆうしゃ ${esc(who())}　LV ${state.flags.lv || 1}`);
      html += li("o-sec", "もちもの");
      html += state.bag.length ? state.bag.map(b => li("o-clue", `◆ ${esc(b.name)}`)).join("") : li("dim", "なし");
      box.innerHTML = html;
      return;
    }
    // 目標のない任務（エピローグなど）は、手がかりを新しい順に並べるだけ
    if (state.clues.length)
      html +=
        li("o-sec", "EVIDENCE") +
        [...state.clues]
          .reverse()
          .map(c => li(c === fresh ? "new" : "", esc(c)))
          .join("");
    box.innerHTML = html;
    return;
  }
  // 最初の目標のカードがターミナルに出るまでは、右の欄にも目標を出さない
  if (!state.objShown) {
    box.innerHTML = html;
    return;
  }
  const mains = mainObjs();
  html += li("o-sec", "OBJECTIVE");
  mains.slice(0, state.objIdx).forEach(o => {
    html += li(
      "o-done",
      `${o.clues?.length ? `<span class="o-n">${objCount(o)}/${o.clues.length}</span>` : ""}${esc(o.text)}`,
    );
  });
  const o = nowObj();
  if (o) {
    html += li(
      "o-now",
      `${o.clues?.length ? `<span class="o-n">${objCount(o)}/${o.clues.length}</span>` : ""}${esc(o.text)}`,
    );
    html += clueItems(o);
  } else if (state.saveReady) {
    // 調べ終わったら、最後の目標として return を案内する
    html += li("o-now", "「return」で成果を持って帰る");
  }
  // 見つけてはいるが、まだ出ていない目標の手がかり（見出しは NOTE。任務2の部署コード表 MEMO と、名前がかぶらないように）
  const shown = new Set(
    [...mains.slice(0, state.objIdx + 1), ...sideObjs()].flatMap(x => x.clues || []),
  );
  const extra = state.clues.filter(c => !shown.has(c));
  if (extra.length)
    html +=
      li("o-sec", "NOTE") +
      extra.map(c => li(`o-clue jump${c === fresh ? " new" : ""}`, `◆ ${esc(c)}`, c)).join("");
  for (const s of sideObjs()) {
    if (!objCount(s)) continue; // ひとつも見つけていない「気になること」は、まだ出さない
    html +=
      li(
        "o-sec o-side",
        `<span class="o-n">${objCount(s)}/${s.clues.length}</span>？ ${esc(s.text)}`,
      ) + clueItems(s);
  }
  box.innerHTML = html;
}

const eviTipShown = () => {
  if (state.eviTipDone) return true;
  try {
    return localStorage.getItem("uzu-evi-tip") === "1";
  } catch {
    return false;
  }
};

// 目標が済んでいたら「OBJECTIVE CLEAR」→ 次の目標を出す（いくつか続けて済むこともある）
async function checkObjectives() {
  // 初めて手がかりを見つけたら、どこにまとめてあるかを師匠が教える（この端末で一度だけ）
  //   スマホでは手がかりの欄が画面の上にたたまれていて、気づきにくいので
  //   教えるのは eviTip のある任務（任務1）と練習だけ。任務2からは、チュートリアルの言葉は出さない
  if (state.clues.length && !eviTipShown() && (CH.eviTip || CH.practice)) {
    state.eviTipDone = true;
    try {
      localStorage.setItem("uzu-evi-tip", "1");
    } catch {}
    if (CH.practice) return checkObjectives(); // 練習では、師匠が台本の中でくわしく説明する
    const phone = matchMedia("(max-width: 800px)").matches;
    await speak(
      phone
        ? [
            "[師匠] 見つけた手がかりは、画面の上の欄にまとめておいた。",
            "[師匠] 押すと開く。手がかりを押せば、見つけた場所に飛べるぞ。",
          ]
        : [
            "[師匠] 見つけた手がかりは、右の欄にまとめておいた。",
            "[師匠] 手がかりを押せば、見つけた場所に飛べるぞ。",
          ],
      BEAT.react,
    );
  }
  // 今の目標の手がかりが全部そろったら、師匠が次にやることを案内する（一度だけ）
  const cur = nowObj();
  if (
    cur?.ready &&
    cur.clues?.length &&
    !objDone(cur) &&
    cur.clues.every(c => state.clues.includes(c))
  ) {
    const k = `ready:${cur.text}`;
    if (!state.said.has(k)) {
      state.said.add(k);
      await speak(cur.ready, BEAT.react);
    }
  }
  // tap の任務では、見るものが変わるところ（師匠の話 → CLEAR → NEXT → 師匠の案内）で、タップを待つ
  let cleared = false;
  if (nowObj() && objDone(nowObj()))
    await busy(async () => {
      while (nowObj() && objDone(nowObj())) {
        const o = nowObj();
        state.objIdx++;
        if (tapMode()) await tapWait();
        else await pause(cleared ? 400 : 700);
        cleared = true;
        SFX.objective();
        const card = print(
          `<div class="obj-card clear"><span class="o-tag">OBJECTIVE CLEAR</span><span class="o-text">${esc(o.text)}</span></div>`,
        );
        addLog(`CLEAR  ${o.text}`);
        updateClueCount();
        // 達成した目標を噛みしめる間（カードがもう一度光ってから、次へ）
        await pause(900);
        card.querySelector(".obj-card").classList.add("landed");
        await pause(tapMode() ? 500 : 1300);
      }
      if (nowObj()) {
        if (tapMode()) await tapWait();
        showObjective(nowObj());
        await pause(1500);
        // 新しい目標の案内（どこを探すか）
        if (nowObj().intro) {
          if (tapMode()) await tapWait();
          await speak(nowObj().intro, BEAT.small);
        }
        setGuide(nowObj().next, nowObj().intro);
      }
    });
  // 目標の goal：その目標の手がかりが全部そろったら、任務完了（どの順番で見つけても、最後の1つで終わる）
  //   goal.early … 前の目標が済んでいなくても、手がかりがそろったら終わる（任務2：千里眼のファイルを開くと、パソコンごと落ちる）
  const last = nowObj()?.goal ? nowObj() : CH.objectives?.find(o => o.goal?.early && allClues(o));
  if (last?.goal && !state.saveReady && !state.over && allClues(last)) await runGoal(last.goal);
}
function showObjective(o, tag = "NEXT OBJECTIVE") {
  if (!o) return;
  SFX.select();
  decode(
    print(
      `<div class="obj-card next"><span class="o-tag">${tag}</span><span class="o-text">${esc(o.text)}</span></div>`,
    ),
    400,
  );
}

// ---------------- 行き詰まったときの助け舟（目標の stuck） ----------------
// 手がかりが増えないまま、コマンドを（任務の stuckAfter）回打つと、師匠が今の目標の stuck から一言だけ言う
//   stuck: [{ clue, if, say }] … その手がかりがまだで、if（logic.js の cond）に合う、まだ言っていないものを上から1つ
//          同じ clue を何行も書くと、だんだん具体的になる（1回目はぼんやり、2回目はもう少し）
//   { memo: true } … 任務2の部署コード表の段階（memo.js の memoStage）に合わせた、MEMO のひとことを言う
async function stuckHint() {
  const o = nowObj();
  if (!o?.stuck || !state || state.over || state.mode) return;
  state.idle = (state.idle || 0) + 1;
  if (state.idle < (CH.stuckAfter ?? 8)) return;
  let lines = null;
  for (const [i, s] of o.stuck.entries()) {
    if (s.clue && state.clues.includes(s.clue)) continue;
    if (s.if != null && !cond(s.if)) continue;
    if (s.memo) {
      const st = typeof memoStage === "function" && memoStage();
      const key = `hint:${st}`;
      if (!st || !CH.memo?.hints?.[st] || state.memo?.said?.[`stuck:${st}`]) continue;
      memoState().said[`stuck:${st}`] = true;
      memoState().said[key] = true; // MEMO を開いたときに、同じ話をくり返さない
      lines = CH.memo.hints[st];
      break;
    }
    const key = `stuck:${state.objIdx}:${i}`;
    if (state.said.has(key)) continue;
    state.said.add(key);
    lines = s.say;
    break;
  }
  if (!lines?.length) return;
  state.idle = 0;
  await speak(lines, BEAT.react);
}

// 手がかりを記録する。カードが光って現れ、文字が解読されてから、しばらく余韻を残す（呼ぶ側は await する）
async function addClue(label, opt = {}) {
  if (!label || state.clues.includes(label)) return;
  state.clues.push(label);
  state.idle = 0; // 進んだので、行き詰まりの数え直し（stuckHint）
  // 右の欄（CASE FILE の EVIDENCE）に載せる。カードを出す任務では、カードが出てから載せる（タップの前に右の欄で先にネタが割れないように）
  const listIt = () => {
    updateClueCount();
    renderObjectives(label);
  };
  // noEvidence（任務2）：EVIDENCE のカードは出さない（手がかりは裏で記録して、目標だけ進める）
  if (opt.quiet || CH?.noEvidence) return listIt();
  // カードの数字は「その目標の手がかり n / N」（目標のない手がかりは任務全体の数）
  const o = objOf(label),
    total = countClues(CH);
  const n = o
    ? `${esc(o.text)}　${objCount(o)} / ${o.clues.length}`
    : total
      ? `${state.clues.length} / ${total}`
      : "";
  // タップの任務（練習・任務1）では、見つけたものを読み終えてタップしてから、EVIDENCE のカードを出す
  if (tapMode()) await tapWait();
  else await pause(250);
  const card = print(
    `<div class="evi-card" data-clue="${esc(label)}"><span class="evi-tag">EVIDENCE</span><span class="evi-label">${esc(label)}</span>` +
      (n ? `<span class="evi-n">${n}</span>` : "") +
      `</div>`,
    "evidence",
  ).querySelector(".evi-card");
  SFX.evidence();
  listIt();
  await decode(card.querySelector(".evi-label"), 650);
  card.classList.add("landed");
  await pause(tapMode() ? 800 : 1500);
}

// ---------------- 検索 ----------------
// 検索用に文字をそろえる：全角・半角、大文字・小文字、ひらがな・カタカナ、長音（ー）のあるなしを区別しない
// （「ゆーざーID」「ユーザID」でも「ユーザーID」が見つかる）
const fold = s =>
  lower(s)
    .replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/ー/g, "");

function searchText(e) {
  if (!e._text) {
    const box = document.createElement("div");
    box.innerHTML = e.html;
    box.querySelectorAll(".nosearch").forEach(el => el.remove());
    // 空白は取りのぞいて比べる（「朝比奈さつき」と続けて打っても「朝比奈 さつき」が見つかるように）
    e._text = fold(box.textContent + " " + (e.keys || "")).replace(/\s+/g, "");
  }
  return e._text;
}

// 言いかえ（aliases）：「userid」→「ユーザーID」のように、同じ意味の言葉を1つにまとめる
function unalias(conf, s) {
  const k = fold(s).replace(/\s+/g, "");
  for (const [canon, list] of Object.entries(conf.aliases || {})) {
    if ([canon, ...list].some(a => fold(a).replace(/\s+/g, "") === k)) return canon;
  }
  return s;
}

async function search(arg) {
  const node = here();
  if (!node.search) {
    print("search: ここには検索できるものがありません。", "dim");
    return oops("noSearch", [
      "[師匠] ここには、検索できるものがないな。",
      "[師匠] search が使えるのは、日報みたいに検索の案内が出ている場所だけだ。",
    ]);
  }
  let q = arg.trim();
  const conf = node.search,
    limit = conf.limit ?? 3;
  // 師匠のハンドルネームで検索すると、検索はせずに師匠がツッコむ
  if (S.author?.handle && q && fold(q).replace(/\s+/g, "") === fold(S.author.handle)) {
    // 外の検索サイト（fanPage のある検索）では、謎のファンページが見つかる
    if (conf.fanPage) return fanPage();
    return speak(
      ["[師匠] それ俺じゃねーか。", "[師匠] ──おい、なんで俺のハンドルネーム知ってるんだ？"],
      BEAT.small,
    );
  }
  // 全体が言いかえに当たればそれを、当たらなければ言葉ごとに言いかえる
  //   数字のあいだの「、」「,」「・」「と」は、区切りとして扱う（search 1035、1081 / search 1596と1830）
  if (conf.numberFacts) q = q.normalize("NFKC").replace(/(\d)\s*[、,，・と]\s*(?=\d)/g, "$1 ");
  const terms = fold(unalias(conf, q))
    .split(/\s+/)
    .filter(Boolean)
    .map(t => fold(unalias(conf, t)).replace(/\s+/g, ""))
    .filter(Boolean);
  if (!terms.length)
    return print("使い方：search &lt;言葉&gt;（スペースで区切ると条件を重ねられます）", "dim");

  // 禁止ワード（任務の banned）：社内のシステムでは、その言葉で検索すること自体が禁じられている
  //   打つたびに逆探知（TRACE）が上がる。外のサイト（outside）では効かない
  const ban = CH.banned;
  if (ban && !conf.outside && terms.some(t => ban.words.some(w => t.includes(fold(w).replace(/\s+/g, "")))))
    return bannedSearch(ban, q);

  // 未登録の部署コード（任務の codeAudit）：本社にない部署コードで社内を検索すると、監査に引っかかる
  //   当てずっぽうの総当たりを防ぐ。外のサイト（outside）では効かない
  const audit = CH.codeAudit;
  if (audit && !conf.outside && terms.some(t => audit.codes.includes(t.replace(/^dept:?/, ""))))
    return auditSearch(audit, q);

  // need … その flag が立っているときだけ見つかる結果（任務2：権限を上げたあとにだけ見える、隠されたデータ）
  const hits = conf.entries.filter(
    e => (!e.need || state.flags[e.need]) && terms.every(t => searchText(e).includes(t)),
  );
  // numberFacts（外の検索サイト）：数字で検索すると、AI がその数の特性を答える（いちばん上に出る）
  //   数字が1つなら特性を3つ、2〜8つ並べたら共通点（logic.js の aiNumbers）
  //   「数列」「規則」「共通点」などの添え言葉がついていても、数字の質問として答える
  //   「59番目の三角数」「三角数 59」（小さい数）… その番目の三角数を答える
  const numQ = conf.numberFacts ? numberQuery(terms) : null;
  if (numQ) {
    const nums = numQ.nums;
    const ai = numQ.nth ? aiNthTri(numQ.nth) : aiNumbers(nums);
    const say = [];
    // aiSay：はじめて AI の回答が出たときの、師匠のひとこと（一度だけ）
    if (conf.aiSay && !state.said.has("aiSay")) {
      state.said.add("aiSay");
      say.push(...conf.aiSay);
    }
    // numberRule：数字を2つ以上まとめて調べて、どれも三角数だった → 決まりに気づいた（手がかり）
    const rule = conf.numberRule;
    if (rule && ai.allTri && nums.length > 1 && !state.clues.includes(rule.clue)) {
      ai.clue = rule.clue;
      say.push(...(rule.say || []));
    }
    // numberHint：決まった数（任務2の部署コード）を1つずつ調べても気づかないとき、師匠が見比べるように言う（一度だけ）
    const nh = conf.numberHint;
    if (nh && !(nh.until && state.clues.includes(nh.until)) && !ai.clue) {
      for (const n of nums) if (nh.codes?.includes(String(n))) (state.numbersSeen ||= new Set()).add(String(n));
      if ((state.numbersSeen?.size || 0) >= (nh.after ?? 2) && !state.said.has("numberHint")) {
        state.said.add("numberHint");
        say.push(...nh.say);
      }
    }
    if (say.length) ai.say = say;
    hits.unshift(ai);
  }
  const shown = hits.slice(0, limit);
  state.minutes += 1;
  updateClock();
  addLog(`QUERY "${q}" @${shortHost(node.host)}`);

  await busy(async () => {
    // 検索中の演出：件数が回っていく
    const total = conf.records ?? 10000,
      frames = 12;
    const line = print("", "dim scan");
    // stream：ログが高速で流れていく（変更ログなど。ハッキングしている手ざわり）
    const flow = conf.stream ? print("", "dim scan flow") : null;
    for (let f = 1; f <= frames; f++) {
      line.textContent = `scanning [${"▮".repeat(f)}${"·".repeat(frames - f)}] ${Math.round((total * f) / frames).toLocaleString()} records`;
      if (flow) flow.textContent = [fakeLogLine(), fakeLogLine(), fakeLogLine()].join("\n");
      SFX.tick();
      await wait(28);
    }
    flow?.remove();
    await showResults(conf, q, terms, hits, shown, limit);
  });
}

// 高速で流れていくログの1行（見た目だけ）
function fakeLogLine() {
  const hh = String(Math.floor(Math.random() * 24)).padStart(2, "0"),
    mm = String(Math.floor(Math.random() * 60)).padStart(2, "0");
  const host = pickOne([
    "auth.sso",
    "ad.accounts",
    "backup.daily",
    "mail.relay",
    "keiri.ledger",
    "gate.log",
    "vpn.edge",
    "cam.lobby",
  ]);
  const act = pickOne([
    "session open",
    "token refresh",
    "write 4096B",
    "policy sync",
    "index rebuild",
    "rotate",
    "read 512B",
    "heartbeat",
  ]);
  return `2026/09/${String(1 + Math.floor(Math.random() * 25)).padStart(2, "0")} ${hh}:${mm}:${String(Math.floor(Math.random() * 60)).padStart(2, "0")}  ${host.padEnd(14)}${act}  ${randHex(3)}`;
}

// それらしい件数：記録の数と言葉の長さから決める（短い言葉ほど多くヒットする）。
// 言葉から作った数で揺らすので、同じ言葉なら毎回同じ件数になる
function plausibleTotal(conf, word) {
  let h = 2166136261;
  for (const c of word) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  const r = (h % 1000) / 1000;
  const share = [0, 0.02, 0.004, 0.0009, 0.0002, 0.00006][Math.min([...word].length, 5)];
  return Math.max(1, Math.round((conf.records ?? 10000) * share * (0.4 + r * 1.2)));
}

async function showResults(conf, q, terms, hits, shown, limit) {
  // 見せかけの総件数（totals）：その言葉1つだけで検索したときに、大企業らしい件数を出す
  const joined = terms.join("");
  const key = Object.keys(conf.totals || {}).find(k => fold(k).replace(/\s+/g, "") === joined);
  const exact = (conf.exact || []).some(w => fold(w).replace(/\s+/g, "") === joined);
  let total = hits.length;
  if (key) total = hits.length ? Math.max(hits.length, conf.totals[key]) : 0;
  // fakeTotals：表にない言葉でも、それらしい件数にする
  // （1〜2件しか見つからないときは、その件数のまま。「上位3件を表示」なのに1件しか出ない、を避ける）
  else if (conf.fakeTotals && !exact && (hits.length === 0 || hits.length >= limit))
    total = Math.max(hits.length, plausibleTotal(conf, joined));
  // 広すぎる言葉（任務の broad）：「特別」「プロジェクト」だけで探すと、何万件も出る（社内のシステムだけ）
  //   share … 記録のうち何割が出るか。{ "言葉": 割合 } で、言葉ごとに変えられる
  const broadWord =
    CH.broad && !conf.outside && CH.broad.words.find(w => fold(w).replace(/\s+/g, "") === joined);
  const broad = !!broadWord;
  if (broad) {
    const sh = CH.broad.share;
    const share = (typeof sh === "object" ? sh[broadWord] : sh) ?? 0.05;
    total = Math.max(total, Math.round((conf.records ?? 10000) * share));
  }
  // 何件かはあるが、目ぼしいものは1件もない（一覧は出さず、師匠がひとこと）
  const nothing = !hits.length && total > 0;
  // 見出し：「何を探したか」を大きく、件数は小さく横に
  print(
    `<div class="res-head${total ? "" : " none"}"><span class="res-title">${esc(conf.label)} ─ 「${esc(q)}」</span>` +
      `<span class="res-count">${total.toLocaleString()} 件${hits.length && total > shown.length ? `（上位 ${shown.length} 件を表示）` : ""}</span></div>`,
  );
  if (!total) print(esc(conf.empty || "該当するものはありません。"), "dim");
  // 結果は1件ずつ（解読しながら）出す
  await wait(BEAT.small);
  for (const e of shown) {
    // before：その結果を出す前に流れる演出（初めて見るときだけ。例：消された差分を復元する）
    if (e.before && !state.said.has(e.before)) {
      state.said.add(e.before);
      await play(e.before);
      await wait(BEAT.small);
    }
    // hidden … 意図的に隠されていたデータ（赤い文字で出す）
    const decoding = decode(
      print(
        `<div class="doc${e.hidden ? " hidden-data" : ""}">${e.html}</div>`,
        "node result reveal",
      ),
      e.decodeMs || 380,
    );
    // hold … 出しきってから、読む時間をとる（復元した差分など）
    if (e.hold) {
      await decoding;
      await pause(e.hold);
    } else await wait(450);
  }

  const clues = shown.map(e => e.clue).filter(c => c && !state.clues.includes(c));
  // 手がかりのカードも1枚ずつ
  // goal.quietClue … 結果をじっくり読ませたいので、カードは出さずに手がかりだけ回収する
  const quiet = shown.some(e => e.goal?.quietClue);
  if (clues.length) {
    if (!quiet && !CH.noEvidence && !tapMode()) await wait(700); // タップの任務では、カードの前でタップを待つので、ここでは待たない
    for (const c of clues) await addClue(c, { quiet });
  }

  // 師匠のひとこと（それぞれ一度だけ）
  const lines = [];
  let next = null,
    nextLines = null; // 師匠が言った「次の一手」と、そのときのセリフ
  const noteScripts = [];
  for (const e of shown) {
    // sayNew … その手がかりを、この検索で初めて見つけたときだけ話す（ほかの場所で先に気づいていたら、くり返さない）
    if (e.sayNew && !clues.includes(e.clue)) continue;
    if (e.say && !state.said.has(e)) {
      state.said.add(e);
      lines.push(...e.say);
    }
    if (e.next) {
      next = e.next;
      nextLines = e.say;
    }
  }
  const goal = state.saveReady ? null : shown.find(e => e.goal)?.goal;
  if (!goal) {
    (conf.notes || []).forEach((n, i) => {
      const key = `${state.current}:note${i}`;
      if (state.said.has(key)) return;
      // need … その flag が立っているときだけ ／ not … その flag が立っていないときだけ（同じ検索でも、状況で師匠の反応が変わる）
      //   どちらも ["a", "b"] のように並べられる（need は全部、not はどれか1つでも立っていたら出さない）
      if (n.need && ![].concat(n.need).every(f => state.flags[f])) return;
      if (n.not && [].concat(n.not).some(f => state.flags[f])) return;
      // anyNumber … 数字（dept:1081 のような形もふくむ）で検索したときも、当たったことにする
      const numHit = n.anyNumber && terms.some(t => /^(dept:?)?\d{1,6}$/.test(t));
      if (numHit || [].concat(n.when || []).some(w => terms.some(t => t.includes(fold(w))))) {
        state.said.add(key);
        lines.push(...(n.say || []));
        if (n.next) {
          next = n.next;
          nextLines = n.say;
        }
        if (n.script) noteScripts.push(n.script);
      }
    });
  }
  // 広すぎる言葉のときは、師匠が「これを1から読むのか？」（その場所で、言葉ごとに一度だけ）
  if (broad && !state.said.has(`broad:${state.current}:${joined}`)) {
    state.said.add(`broad:${state.current}:${joined}`);
    lines.push(...(CH.broad.say || []));
  }
  if (nothing && !lines.length) lines.push("[師匠] この中に必要そうなものはなさそうだな。");
  // 任務（tap）：検索結果が出たら、読み終えてタップしてから、師匠が話す
  if (shown.length && (lines.length || noteScripts.length)) await tapWait();
  await speak(lines, BEAT.react);
  // notes の script（師匠が話したあとの見せ場）
  for (const sc of noteScripts) await play(sc);
  // after：師匠が話したあとに流れる演出（初めてのときだけ。例：監査に見つかって、足跡を消す）
  for (const e of shown) {
    if (e.after && !state.said.has(e.after)) {
      state.said.add(e.after);
      await wait(BEAT.small);
      await play(e.after);
    }
    // afterQuery：{ "言葉": [台本] } … その言葉で探して見つけたときだけ流れる（一度だけ）
    //   任務2：あの部屋の伝票は、室長の名前でも見つかるが、部署コード（1770）が分かるのは、番号で探したときだけ
    for (const [w, steps] of Object.entries(e.afterQuery || {})) {
      if (state.said.has(steps) || !terms.some(t => t.includes(fold(w)))) continue;
      state.said.add(steps);
      await wait(BEAT.small);
      await play(steps);
    }
  }
  setGuide(next, nextLines);
  await checkObjectives();
  if (goal) await runGoal(goal);
}

// ---------------- 条件と、もちもの（チュートリアルのゲームの世界） ----------------
// 条件の書き方：
//   "名前"                … その flag が立っている
//   { 名前: true / false } … 立っている／立っていない
//   { 名前: 数 }           … その数（{ add } で増やす）以上
//   { has: "もの" }        … そのものを持っている
function cond(c) {
  if (c == null) return true;
  if (typeof c === "string") return !!state.flags[c];
  return Object.entries(c).every(([k, v]) => {
    if (k === "has") return [].concat(v).every(name => state.bag.some(b => b.name === name));
    if (typeof v === "number") return (state.flags[k] || 0) >= v;
    return !!state.flags[k] === v;
  });
}

// もちものに足す・取り上げる（右の欄にも出る）
function giveItem(name, flag) {
  if (state.bag.some(b => b.name === name)) return;
  state.bag.push({ name, flag });
  if (flag) state.flags[flag] = true;
  renderObjectives();
}
function takeItem(name) {
  const b = state.bag.find(x => x.name === name);
  if (!b) return;
  state.bag = state.bag.filter(x => x !== b);
  if (b.flag) state.flags[b.flag] = false;
  renderObjectives();
}

// エンドの記録（この端末だけ）。{ id: 見た回数 }
function endingsSeen() {
  try {
    return JSON.parse(localStorage.getItem("uzu-endings") || "{}");
  } catch {
    return {};
  }
}
function recordEnding(id) {
  const seen = endingsSeen();
  seen[id] = (seen[id] || 0) + 1;
  try {
    localStorage.setItem("uzu-endings", JSON.stringify(seen));
  } catch {}
  return seen;
}

// 禁止ワードで検索したとき：検索は弾かれ、監査に記録されて、逆探知（TRACE）が上がる
//   ban … { words: [...], trace: 初めてのときに上がる量, traceAgain: 2回目から上がる量,first: [初めてのときの台本], again: [2回目の台本] }（3回目からは、警告と TRACE だけ）
// 外の検索サイトの AI の回答：数字だけで検索したときに出る、その数の特性（任務2）
//   数字が1つ … 特性を3つ（元号・素因数分解・三角数など。三角数なら、3つのどこかに入る。並びは数ごとに変わる）
//   数字が2〜4つ … 共通する特性（どれも三角数・どれも偶数・最大公約数 など）
//   元号は、確かめたものだけ（任務2の部署コードと、そのあいだの番号）
const ERA_YEARS = {
  1035: "長元8年", 1081: "永保元年", 1128: "大治3年", 1176: "安元2年", 1225: "嘉禄元年", 1275: "建治元年", 1326: "嘉暦元年",
  1431: "永享3年", 1485: "文明17年", 1540: "天文9年", 1596: "慶長元年", 1653: "承応2年", 1711: "正徳元年", 1770: "明和7年",
  1830: "天保元年", 1891: "明治24年", 1953: "昭和28年",
};
const triIndex = n => {
  const k = (Math.sqrt(8 * n + 1) - 1) / 2;
  return Number.isInteger(k) ? k : 0;
};
const SUP = { 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
function factorText(n) {
  const m = new Map();
  for (let x = n, p = 2; x > 1; ) {
    if (p * p > x) {
      m.set(x, (m.get(x) || 0) + 1);
      break;
    }
    if (x % p) p++;
    else {
      m.set(p, (m.get(p) || 0) + 1);
      x /= p;
    }
  }
  return [...m].map(([p, e]) => (e > 1 ? `${p}${SUP[e] || "^" + e}` : `${p}`)).join(" × ");
}
function roman(n) {
  if (n >= 4000) return "";
  const R = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let x = n,
    r = "";
  for (const [v, c] of R)
    while (x >= v) {
      r += c;
      x -= v;
    }
  return r;
}
// 数字の質問かどうか：数字（1〜8個）と、添え言葉だけでできているか。「n番目の三角数」なら nth
const NUM_FILLERS = ["数列", "規則", "法則", "共通点", "共通", "関係", "特徴", "特性", "性質", "とは", "意味", "何", "なに", "なん", "番号", "数字", "並び", "パターン", "の", "は", "?", "？"].map(w => fold(w));
function numberQuery(terms) {
  const joined = terms.join("");
  // fold でひらがなはカタカナになる（「の」→「ノ」）
  const m = joined.match(/^第?(\d{1,3})番目[のノ]?三角数$/) || joined.match(/^三角数[のノ]?第?(\d{1,3})番目?$/);
  if (m && +m[1] > 0) return { nth: +m[1], nums: [] };
  const nums = terms.filter(t => /^\d{1,6}$/.test(t) && +t > 0).map(Number);
  const words = terms.filter(t => !/^\d{1,6}$/.test(t));
  if (!nums.length || nums.length > 8) return null;
  // 「三角数 59」：小さい数なら、その番目の三角数
  if (words.length === 1 && words[0] === fold("三角数") && nums.length === 1 && nums[0] <= 200) return { nth: nums[0], nums: [] };
  if (!words.every(w => w === fold("三角数") || NUM_FILLERS.includes(w))) return null;
  return { nums: [...new Set(nums)] };
}
// n 番目の三角数（計算の助け）
function aiNthTri(n) {
  const t = (n * (n + 1)) / 2;
  const near = [n > 1 ? `ひとつ前（${n - 1} 番目）は ${((n - 1) * n) / 2}、ひとつ後（${n + 1} 番目）は ${((n + 1) * (n + 2)) / 2} です。` : `ひとつ後（2 番目）は 3 です。`];
  return {
    html:
      `<p class="meta">Seek AI による回答</p><p>${n} 番目の三角数は <b>${t}</b> です。</p>` +
      `<p>・1 から ${n} までを足した数です（${n} ×（${n}＋1）÷ 2）。<br>・${esc(near[0])}</p>` +
      `<p class="ai-note">※ AI の回答は、まちがっていることがあります。</p>`,
    allTri: true,
  };
}
function aiNumbers(nums) {
  const head = `<p class="meta">Seek AI による回答</p>`;
  const foot = `<p class="ai-note">※ AI の回答は、まちがっていることがあります。</p>`;
  const list = items => `<p>${items.map(f => `・${esc(f)}`).join("<br>")}</p>`;
  const allTri = nums.every(n => triIndex(n));
  if (nums.length === 1) {
    const n = nums[0],
      t = triIndex(n),
      sq = Math.sqrt(n);
    const prime = n > 1 && factorText(n) === String(n);
    const parts = [];
    parts.push(ERA_YEARS[n] ? `西暦 ${n} 年は、日本の元号で${ERA_YEARS[n]}にあたります。` : roman(n) ? `ローマ数字では ${roman(n)} と書きます。` : `2進数では ${n.toString(2)} です。`);
    parts.push(n === 1 ? "1 は、素数でも合成数でもありません。" : prime ? `${n} は素数です。` : `${n % 2 ? "奇数" : "偶数"}で、素因数分解すると ${factorText(n)} です。`);
    if (t) parts.push(t > 1 ? `${t} 番目の三角数です（1 から ${t} までを足した数）。` : "最初の三角数です（三角数は 1, 3, 6, 10, 15 ……と続きます）。");
    else if (Number.isInteger(sq)) parts.push(`${sq} の2乗です（平方数）。`);
    else parts.push(`各位の数を足すと ${[...String(n)].reduce((a, c) => a + +c, 0)} です。`);
    // 並びは数ごとに変える（三角数が、いつもいちばん下にならないように）
    const r = n % 3;
    const items = [...parts.slice(r), ...parts.slice(0, r)];
    return { html: head + `<p>「${n}」には、次のような特性があります。</p>` + list(items) + foot, allTri };
  }
  const items = [];
  if (allTri) items.push(`どれも三角数です（${nums.map(triIndex).join(" 番目・")} 番目）。`);
  if (nums.every(n => n % 2 === 0)) items.push("どれも偶数です。");
  else if (nums.every(n => n % 2)) items.push("どれも奇数です。");
  const gcd = nums.reduce((a, b) => {
    while (b) [a, b] = [b, a % b];
    return a;
  });
  items.push(gcd > 1 ? `最大公約数は ${gcd} です。` : "1 のほかに、共通の約数はありません。");
  // 3つ以上なら、小さい順に並べたときの差（三角数が続いていれば、差が1ずつ増える）
  const sorted = [...nums].sort((a, b) => a - b);
  const diffs = sorted.slice(1).map((n, i) => n - sorted[i]);
  if (diffs.length >= 2) {
    const step = diffs.slice(1).every((d, i) => d - diffs[i] === 1);
    items.splice(1, 0, `小さい順に並べると、差は ${diffs.join("、")}${step ? " と、1 ずつ増えていきます" : " です"}。`);
  } else if (items.length < 3 && nums.length === 2) items.push(`差は ${diffs[0]} です。`);
  const names = nums.map(n => `「${n}」`).join("");
  return { html: head + `<p>${names}に共通する特性は、次のとおりです。</p>` + list(items.slice(0, 3)) + foot, allTri };
}

// 未登録の部署コードで検索したとき（任務2の codeAudit）：0件で、監査に記録され、TRACE が上がる
async function auditSearch(audit, q) {
  state.minutes += 1;
  updateClock();
  addLog(`QUERY "${q}" @${shortHost(here().host)} ── AUDIT`);
  const n = (state.auditHits = (state.auditHits || 0) + 1);
  await busy(async () => {
    const line = print("", "dim scan");
    for (let f = 1; f <= 6; f++) {
      line.textContent = `scanning [${"▮".repeat(f)}${"·".repeat(14 - f)}]`;
      SFX.tick();
      await wait(32);
    }
    print(
      `<div class="res-head none"><span class="res-title">${esc(here().search.label)} ─ 「${esc(q)}」</span><span class="res-count">0 件</span></div>`,
    );
    SFX.denied?.();
    print("[!] 欠番の部署コードを照会しました ── 監査ログに記録されました", "alert");
    addTrace(audit.trace ?? 20);
    await wait(BEAT.small);
    if (state.over) return;
    if (n === 1 && audit.first?.length) await speak(audit.first, BEAT.react);
  });
}

async function bannedSearch(ban, q) {
  state.minutes += 1;
  updateClock();
  addLog(`QUERY "${q}" @${shortHost(here().host)} ── BLOCKED`);
  const n = (state.banHits = (state.banHits || 0) + 1);
  await busy(async () => {
    const line = print("", "dim scan");
    for (let f = 1; f <= 6; f++) {
      line.textContent = `scanning [${"▮".repeat(f)}${"·".repeat(14 - f)}]`;
      SFX.tick();
      await wait(32);
    }
    SFX.denied?.();
    print(`[!] 「${esc(q)}」は、検索が禁止されているキーワードです`, "alert");
    // 怖い演出：ノイズ → ブルースクリーン（初めてのときだけ、赤い目がこちらを向く）→ ノイズ
    await fxWatched(n === 1);
    print("[!] この検索は、監査ログに記録されました", "alert");
    addTrace(n === 1 ? (ban.trace ?? 40) : (ban.traceAgain ?? 10));
    await wait(BEAT.small);
    if (state.over) return;
    const script = n === 1 ? ban.first : n === 2 ? ban.again : null;
    if (script?.length) {
      await tapWait();
      await play(script);
    }
  });
  await checkObjectives();
}
