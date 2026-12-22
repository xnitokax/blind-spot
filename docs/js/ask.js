// =========================================================
//  ask：自由入力の質問を、用意した質問（intent）に当てる
//    三部の写しの尋問で使う予定（いまは docs/ask-test.html の試しだけ）
//    外と通信しない。文字の照らし合わせだけで、どの端末でも動く
//
//  しくみ
//    1. そろえる：全角半角・カタカナ→ひらがな・大文字小文字・空白と記号を消す
//    2. 言葉のまとまり（concept）を探す：「誰」なら だれ・どなた・何者…。長めの言葉は1文字の打ち間違いも拾う
//    3. 質問の型（q：誰・いつ・どこ・なぜ…）×話題（topic：窓・雨…）の組み合わせで、質問を決める
//    4. 話題を省いた質問（「それ、誰が？」）は、直前の話題を足して読む
//    5. 決めきれないときは「もしかして」：近い質問を3つまで返す（hidden の質問は出さない）
//
//  書き方（ASK.create に渡す）
//    concepts: { 名前: { kind: "q" | "topic" | "verb", forms: ["誰", "だれ", "どなた", ...] } }
//      forms の中の "a|b" は、どちらでもよいの意味（"閉め|しめ"）
//    intents: [{ id, label, need: [concept名 or [どれか1つ]], not: [concept名], hidden, answer }]
//      need … 全部そろえば当たり。足りない分が話題（topic）なら、直前の話題で埋める
//      not  … これが入っていたら当たりにしない（開けた／閉めたの区別など）
//      hidden … 「もしかして」に出さない質問（自分で思いつく決め手）
//    suggest: [intent id] … 何も分からないときに出す質問
// =========================================================

var ASK = (() => {
  // ---------------- そろえる ----------------
  const kataToHira = s => s.replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const norm = s =>
    kataToHira(String(s).normalize("NFKC").toLowerCase())
      .replace(/[\s、。，．,.!！?？「」『』（）()［］\[\]・…‥ー~〜\-—―'"“”‘’:;：；]/g, "");

  // 編集距離が1以内か（置きかえ・1文字多い・1文字少ない）
  const near1 = (a, b) => {
    if (a === b) return true;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0, j = 0, diff = 0;
    while (i < la && j < lb) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++diff > 1) return false;
      if (la > lb) i++;
      else if (lb > la) j++;
      else { i++; j++; }
    }
    return diff + (la - i) + (lb - j) <= 1;
  };

  function create(def) {
    // 言葉のまとまりを、そろえた形にしておく
    const concepts = {};
    for (const [name, c] of Object.entries(def.concepts)) {
      const forms = [...new Set(c.forms.flatMap(f => f.split("|")).map(norm).filter(Boolean))];
      // 長い言葉から先に見る（「何時」が「何」に負けないように）
      forms.sort((a, b) => b.length - a.length);
      concepts[name] = { name, kind: c.kind || "topic", forms };
    }
    const intents = def.intents.map(it => ({
      ...it,
      need: it.need.map(n => (Array.isArray(n) ? n : [n])),
      not: it.not || [],
    }));
    const byId = Object.fromEntries(intents.map(it => [it.id, it]));

    // 文の中に、どのまとまりがあるか
    function find(text) {
      const t = norm(text);
      const hits = new Set();
      for (const c of Object.values(concepts)) {
        for (const f of c.forms) {
          if (t.includes(f)) { hits.add(c.name); break; }
          // 打ち間違い：5文字以上の言葉だけ（短い言葉でやると、関係ない言葉に当たる。「ちゃんと」が「坊ちゃん」に当たった）
          //   1文字ちがい・1文字多いは5文字から、1文字少ないは6文字から
          if (f.length >= 5) {
            let ok = false;
            for (let L = f.length - (f.length >= 6 ? 1 : 0); L <= f.length + 1 && !ok; L++)
              for (let i = 0; i + L <= t.length; i++)
                if (near1(t.slice(i, i + L), f)) { ok = true; break; }
            if (ok) { hits.add(c.name); break; }
          }
        }
      }
      return { text: t, hits };
    }

    const kindOf = n => concepts[n]?.kind;
    let lastTopics = []; // 直前の話題（省いた質問を補う）

    // 1つの質問の当たり具合
    function score(it, hits, ctx) {
      if (it.not.some(n => hits.has(n))) return null;
      let got = 0, fromCtx = 0, topicGot = 0;
      for (const slot of it.need) {
        if (slot.some(n => hits.has(n))) {
          got++;
          if (slot.some(n => kindOf(n) !== "q")) topicGot++;
        } else if (slot.some(n => kindOf(n) !== "q" && ctx.includes(n))) {
          got++;
          fromCtx++;
        }
      }
      return { it, got, full: got === it.need.length, fromCtx, topicGot, size: it.need.length };
    }

    // peek：会話の流れ（直前の話題）を変えずに、当たりだけ見る（打っている途中の先読み）
    function ask(text, peek = false) {
      const { hits } = find(text);
      const topicsNow = [...hits].filter(n => kindOf(n) === "topic");
      const hasQ = [...hits].some(n => kindOf(n) === "q");
      // 話題が1つもない質問のときだけ、直前の話題を使う
      const ctx = topicsNow.length ? [] : lastTopics;
      const scored = intents.map(it => score(it, hits, ctx)).filter(Boolean);
      // 当たり：全部そろったもの。要素の多い（くわしい）ものを優先し、直前の話題に頼った分は少し下げる
      const full = scored
        .filter(s => s.full)
        .sort((a, b) => b.size - a.size || a.fromCtx - b.fromCtx);
      if (full.length) {
        const it = full[0].it;
        const topics = it.need.flat().filter(n => kindOf(n) === "topic" && (hits.has(n) || ctx.includes(n)));
        if (topics.length && !peek) lastTopics = topics;
        return { type: "hit", intent: it, hits: [...hits] };
      }
      // もしかして：話題が当たっているもの（hidden は出さない）
      const near = scored
        .filter(s => !s.it.hidden && s.got > 0 && (s.topicGot > 0 || !topicsNow.length))
        .sort((a, b) => b.got / b.size - a.got / a.size || b.got - a.got)
        .slice(0, 3)
        .map(s => s.it);
      if (topicsNow.length && !peek) lastTopics = topicsNow;
      if (near.length) return { type: "maybe", options: near, hits: [...hits], hasQ };
      return { type: "none", options: (def.suggest || []).map(id => byId[id]).filter(Boolean), hits: [...hits] };
    }

    return { ask, peek: text => ask(text, true), find, norm, intents, byId, reset: () => (lastTopics = []) };
  }

  return { create, norm };
})();
