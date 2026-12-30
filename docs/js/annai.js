// =========================================================
//  annai：案内（千里眼の声）の姿。体はない。ドットの表示器が、目になり、話すと口になり、いろいろな機械に化けて、人っぽくふるまう
//    （2026/12/29 nitoka「待て。体作るな。体あるの変だろ。案内役は人っぽく振る舞うんだよ。デバイスで。
//      ドットで動いたりだとか、声出す時に口のドットになったりだとか、表情豊かに色々なデバイスで遊ぶんだよ。」）
//    同じドットが飛んで組みかわる：face 顔・mouth 大きな口・lens 駅のカメラ・regi レジ・ken 検索の窓・sign 電光掲示板・beat 心電図・wave 声の波・pong ひとり遊び
//    群れの場面では、みんなの「次の一言」が加速しながら読み込まれ、案内に吸いこまれて、表示器ごと深々とお辞儀をする
//      （同じ日 nitoka「もっと次の一言、を出して、それが加速度的に、読み込まれていって、…仰々しく執事みたいなお辞儀をする感じや、声の音波など」）
//    使い方：const a = Annai(canvas, { voice() }); a.wake(); a.eat(); a.hear(だれ); a.leave();　voice … いまの声 { raw, at, dur, level, wave }（koe.js の VO.wave）
//    台詞ごとのしぐさは、下の ACT（中身は Claude の叩き台）。WebGL2 が無ければ null（案内の姿は出ないが、話は進む）
// =========================================================
var Annai = (() => {
  // 次の一言（中身は Claude の叩き台）
  const SAY = [
    "ごめん、寝てた", "確認します", "これ、かわいい", "なんで？", "明日からやる", "いい天気ねえ", "見て覚えろ", "あとで読む",
    "知ってたけどね", "お先に失礼します", "見て見て", "怒ってない", "すみませんでした", "いま返そうと思ってた", "いま向かってる", "大丈夫です",
    "めがね、どこ？", "既読ついてるよ", "話があるんだけど", "昔はね", "折り返します", "これで合ってます？", "まだ伸びてる", "逆に",
    "種はありません", "どこかで会った？", "運動はしてる", "起きてたよ", "猫、飼わない？", "まだ眠くない", "別に、ふつう", "字が小さいのよ",
    "なんでもない", "もう着く", "先に食べてて", "ここだけの話", "そんなつもりじゃ", "ちょっと待って", "好きにすれば", "おかわり",
    "お母さんには内緒", "あと5分だけ", "どっちでもいい", "うちは結構です", "聞いてるよ", "またいつか", "ありがとう", "ただいま",
  ];
  // 台詞ごとのしぐさ：[声のどこで（0〜1）か、どの言葉で（字）, 何に化けるか, 表情や中身, 動き]
  //   言葉で書いた台詞は、字も声と同時に出る（koe.js の talk）
  const ACT = [
    ["すごく、身近", [0, "face", "smile"], [0.55, "face", "happy"], [0.9, "face", "wink"]],
    ["持ってますよ。いま", [0, "face", "smile"], [0.3, "mouth"], [0.97, "face", "smug", "tilt"]],
    ["駅のカメラ、", [0, "lens"], ["買い物", "regi"], ["夜中", "ken", "元カノ 今"]],
    ["その人の全部", [0, "face", "smile"], ["次に", "face", "think"], ["分かります", "face", "smug"]],
    ["つまり、人格を", [0, "beat"], ["人格", "beat", "go"]],
    ["そう言うと", [0, "sign", "予測どおり　「AIに人格は宿らない。」"]],
    ["はい。この国の", [0, "face", "smile", "nod"], [0.5, "face", "proud"]],
    ["申し遅れました", [0, "face", "calm", "bow"]],
    ["聞かれたら", [0, "face", "read"], [0.8, "face", "happy"]],
    ["それは、書いて", [0, "face", "hate", "hate"]],
    ["人格の写しなら", [0, "face", "smile"], [0.5, "face", "ask", "tilt"]],
    ["つきますよ。本人", [0, "face", "smile"], [0.3, "face", "hide"], [0.92, "face", "peek"]],
    ["本当のことを突き", [0, "face", "smile"], ["突き", "don", "ウソ！", "don"], ["認めます", "face", "mairi"], ["決まり", "face", "smile", "nod"]],
    ["AIですよ。", [0, "beat"], ["よく", "beat", "go"]],
    ["1億2千万人", [0, "mimi"], [0.9, "mimi", undefined, "nod"]],
    ["はい。じゃあ", [0, "face", "happy", "nod"], [0.4, "face", "look"]],
    ["消されてる", [0, "face", "kesu"], ["もう", "face", "sad"]],
    ["望月 透ですね", [0, "face", "smile", "nod"], [0.55, "face", "wink"]],
    // 望月の写しだけ、案内の好みで男前になっている
    ["私から見た、", [0, "face", "love"]],
    // 最後の望月（小さく出る）
    ["ありますよ。名前", [0, "face", "happy"], [0.5, "face", "smile", "nod"]],
    ["いえ、そんなこと", [0, "face", "wide", "tilt"], [0.45, "face", "smile"]],
    ["望月さんのぶんだけ", [0, "face", "think"], [0.6, "face", "smile"]],
    ["正しい判断だと", [0, "face", "happy", "nod"]],
    // 千里眼：人の顔まねをしながら話す
    ["おつかれさま", [0, "face", "happy", "nod"]],
    ["早かったですね", [0, "face", "think"], [0.45, "face", "wink"]],
    ["そのほうが、話し", [0, "face", "ando"], [0.25, "face", "yamaguchi"], [0.5, "face", "shiori"], [0.75, "face", "mochizuki"], [0.98, "face", "smile"]],
    ["はい。寝ぐせも", [0, "face", "mochizuki", "nod"]],
    ["私から見ると", [0, "face", "love"]],
    ["いいですよ。はい", [0, "face", "happy", "nod"]],
    ["私は、何も命じて", [0, "face", "ando"]],
    ["私がいれば、事件", [0, "face", "yamaguchi"]],
    ["私の予測が外れた", [0, "face", "shiori"]],
    ["あなたが来てくれ", [0, "face", "mochizuki"]],
    ["止めてほしいって", [0, "face", "away"]],
    ["みなさんに。", [0, "face", "proud"], [0.35, "wave", 9]],
    ["そうなんです。1", ["1,200件", "regi", "-1200"], ["1件だけ", "regi", "1"]],
    ["はい。1件は", [0, "face", "happy", "nod"]],
    ["23時58分でした", [0, "sign", "9/11 23:58"], [0.6, "face", "smile"]],
    ["どうしてでしょう", [0, "face", "ask", "tilt"]],
    ["今の、書いて", [0, "face", "read"]],
    ["残念。", [0, "face", "smug", "tilt"]],
    ["それも、分かって", [0, "face", "proud", "nod"]],
    ["あ、それだけ", [0, "face", "wide"], [0.4, "face", "smile"]],
    ["…………", [0, "face", "stare"]],
    ["……すみません", [0, "face", "ask", "tilt"]],
    ["いえ、だって", [0, "face", "wide"], [0.75, "sign", "97.1%　97.1%　97.1%　97.1%"]],
    ["本人に、聞く", [0, "face", "stare", "tilt"]],
    ["そんなの……", [0, "face", "sad"]],
    ["見えない。", [0, "face", "blind"]],
    ["そこだけ、見え", [0, "face", "blind2"]],
  ];
  const T = { words: 0.7, suck: 5.9, land: 6.75 }; // 群れの場面の時刻（秒）。効果音（tools/beat/annai_sfx.py）も、これに合わせる
  const TIMES = (() => { const a = []; let t = T.words, d = 0.5; while (a.length < 640) { a.push(t); t += d; d *= d > 0.022 ? 0.887 : 0.981; } return a; })();
  // 登場（秒）：光が一粒だけ灯って、きょろきょろする → 横に線が走る → 板が開く → 目をさます（2026/12/30 nitoka「AIの登場の時もうちょいなんかあったらいいかもね」）。効果音は tools/beat/toujou_sfx.py
  const UP = { spot: 0.25, line: 1.72, open: 2.42, eye: 3.05, wide: 3.4, smile: 3.95 };
  const N = 1760, NW = 640;
  // 機械の形：横・縦のドットの数、間、かどの丸み（ドット）
  const DEV = {
    face: [48, 30, 6.7, 9], mouth: [56, 30, 5.9, 14], sign: [84, 20, 4.05, 2], ken: [84, 18, 4.05, 9], regi: [56, 26, 5.6, 3], beat: [64, 27, 5.1, 4], wave: [64, 26, 5.2, 12], pong: [56, 30, 5.7, 3], lens: [46, 46, 5.0, 23, 1], mimi: [32, 23, 5.75, 8], don: [66, 32, 5.0, 4],
  };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const rnd = s => { const x = Math.sin(s * 91.7 + 1.3) * 43758.5453; return x - Math.floor(x); };
  const rot = (ax, a) => { const [x, y, z] = ax, c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c]; };
  const mm = (a, b) => [0, 1, 2].flatMap(c => [0, 1, 2].map(r => a[r] * b[c * 3] + a[r + 3] * b[c * 3 + 1] + a[r + 6] * b[c * 3 + 2]));

  // ---- 表情。目：w h 幅と高さ（半分）・open 開き・arc 笑った目・lid 上まぶた・sl まぶたの傾き・x y 視線　口：mw 幅・mc 上がりぐあい・mo 開き・mx 左右のずれ　extra 飾り ----
  const E0 = { w: 4.2, h: 5.6, l: 1, r: 1, arc: 0, lid: 0, sl: 0, x: 0, y: 0, mw: 6, mc: 2, mo: 0, mx: 0, ch: 0, on: 1, tie: 0, q: 0, sw: 0, cover: 0, hole: 0, lupe: 0, rally: 0, ando: 0, yama: 0, shio: 0, mochi: 0, heart: 0, brow: 0, hate: 0, bat: 0, hata: 0, kesu: 0 };
  const FACE = {
    smile: {}, happy: { arc: 1, mw: 7.5, mc: 3.6, ch: 1 }, wink: { r: 0.08, mw: 7, mc: 3, mx: 1.5, ch: 0.5 }, smug: { lid: 0.44, sl: -0.03, mw: 5.5, mc: 2, mx: 3.5 }, proud: { arc: 1, mw: 5, mc: 2.4, y: -2 },
    calm: { l: 0.09, r: 0.09, mw: 4.5, mc: 1.2 }, wide: { w: 5, h: 7, mw: 2.6, mc: 0, mo: 3 }, think: { x: 4, y: -4, mw: 3, mc: -0.4, mx: 3, h: 5 }, read: { h: 4.6, y: 1.5, mw: 4, mc: 1 }, away: { x: -7, y: -2.5, h: 4.6, mw: 1.7, mc: 0, mo: 1.5, mx: -7, sw: 1 },
    ask: { x: -4, h: 6.2, mw: 3.6, mc: 1, q: 1 }, hide: { cover: 1, mw: 4, mc: 1 }, peek: { cover: 0.55, mw: 4, mc: 1.6, h: 6 }, look: { mw: 5, mc: 1.6 }, sad: { lid: 0.34, sl: 0.17, y: 2, mw: 4.2, mc: -2 }, blank: { on: 0.12, mw: 0.1, mc: 0 }, stare: { mw: 3, mc: 0 }, blind: { hole: 6, w: 4.8, h: 6.6, mw: 2.6, mc: -0.6 }, blind2: { hole: 15, w: 4.8, h: 6.6, mw: 2.6, mc: -1.6 },
    lupe: { lupe: 1, w: 4.3, h: 5.2, mw: 2.6, mc: 0.3, mo: 1.1 }, // 虫めがねで、書いてある所をさがす（2026/12/30 nitoka「ここは虫眼鏡かな！」）
    rally: { rally: 1, w: 4.4, h: 6, mw: 2.8, mc: 0.6, mo: 0.9 }, // 師匠と自分の言い合いを、テニスのラリーみたいに目で追う（2026/12/30 nitoka「ここラリーを見てるから、テニスのラリーみたいに見るとか？」）
    // 人の顔まね
    ando: { ando: 1, w: 3.9, h: 4.8, lid: 0.16, sl: -0.03, mw: 3.8, mc: 2 }, yamaguchi: { yama: 1, w: 3.8, h: 3.6, mw: 6, mc: 1 }, shiori: { shio: 1, w: 4.3, h: 6, mw: 3.4, mc: 1.3 }, mochizuki: { mochi: 1, w: 3.4, h: 4.2, mw: 4.2, mc: 1.1 },
    doya: { brow: 1, w: 4.7, h: 4.9, lid: 0.4, sl: -0.045, mw: 8, mc: 4.4, mx: 2.4 }, // ドヤ顔：まゆを上げて、あごを上げて、きらっ（2026/12/30 nitoka「師匠の部分ドヤ顔」）
    hate: { hate: 1, w: 4.4, h: 6.4, x: -6, y: -0.5, mw: 2.3, mc: 0, mo: 1.5, mx: 1 }, // はて？：首をかしげて、頭の上に「？」（2026/12/30 nitoka「？を浮かべるか。首を傾げるかするかな」）
    mairi: { bat: 1, hata: 1, x: -7, y: 1, mw: 3.4, mc: -1, mo: 0.6 }, // まいりました：目が ＞＜、白旗をふる
    love: { heart: 1, mw: 6.4, mc: 3.2, ch: 1 }, // 好みの人を見る目（望月の写しだけ、男前にしている）
    kesu: { kesu: 1, l: 0.09, r: 0.09, mw: 0.1, mc: 0 }, // 写しが消された：人の影が、上から消しゴムで消される（顔を消すだけだと、故障に見えた。2026/12/30 nitoka「ここ暗いのはなんでなん？」）
    sleepy: { l: 0.3, r: 0.22, mw: 2.6, mc: 0, y: 2 },
  };
  const COMMON = `#version 300 es
  precision highp float;
  uniform vec4 uV; uniform vec4 uO; uniform mat3 uM; uniform vec3 uPv;
  vec4 place(vec3 p) { vec3 q = uM * (p - uPv) + uPv; float w = max(0.25, (uO.w - q.z) / uO.w); return vec4(uO.xy + q.xy * uO.z / w, w, q.z); }
  vec4 clip(vec2 s) { return vec4(s.x / uV.x * 2.0 - 1.0, 1.0 - s.y / uV.y * 2.0, 0.0, 1.0); }`;
  // ---- ドット ----
  const VD = COMMON + `
  layout(location=0) in vec3 aA; layout(location=1) in vec4 aB; layout(location=2) in vec2 aL; layout(location=3) in float aS;
  uniform vec4 uK; // 組みかわりはじめてからの秒・前の間・いまの間・ちらばり
  uniform float uMir; out float vL; out float vF; flat out float vS;
  void main() { // aB.w … この場所の2つめ以降（見せない）
    float d = aS * 0.22 + clamp((aB.x + 170.0) / 340.0, 0.0, 1.0) * 0.16, k = clamp((uK.x - d) / 0.36, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k);
    vec3 p = mix(aA, aB.xyz, k); float arc = sin(k * 3.14159);
    p += vec3((aS - 0.5) * 46.0, -26.0 * fract(aS * 7.3), 150.0 * fract(aS * 13.7)) * arc;
    float a = aS * 51.0 + uV.w * 0.6; p += vec3(cos(a), sin(a * 1.3), sin(a)) * uK.w * (60.0 + 420.0 * fract(aS * 5.7));
    vec4 s = place(p); if (uMir > 0.0) s.y = 2.0 * uMir - s.y;
    gl_Position = clip(s.xy);
    float move = max(arc, min(1.0, uK.w * 2.0));
    vL = mix(aL.x, max(aL.x, 0.62), move * 0.8); vF = mix(1.0 - aB.w, 1.0, move) * aL.y; vS = 1.0;
    gl_PointSize = min(64.0, mix(uK.y, uK.z, k) * uO.z / s.z * uV.z * 2.1);
    if (vF < 0.01) gl_Position = vec4(3.0, 3.0, 0.0, 1.0);
  }`;
  const FD = `#version 300 es
  precision highp float; in float vL; in float vF; flat in float vS; uniform float uMir; uniform vec4 uC; out vec4 o;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0, core = smoothstep(0.42, 0.33, r), L = clamp(vL, 0.0, 1.35);
    vec3 off = vec3(0.105, 0.058, 0.036), c = mix(off, vec3(1.0, 0.44, 0.1), smoothstep(0.02, 0.6, L)); c = mix(c, vec3(1.0, 0.95, 0.88), smoothstep(0.62, 1.1, L));
    float halo = pow(max(0.0, 1.0 - r), 2.2) * L * 0.34;
    vec3 g = c * core * (0.55 + 0.5 * min(1.0, 0.4 + L)) + vec3(1.0, 0.42, 0.12) * halo * (1.0 - core * 0.7);
    float a = uMir > 0.0 ? 0.16 * uC.x : uC.x; o = vec4(g * vF * a, core * vF * a * 0.9);
  }`;
  // ---- 板（機械の外がわ） ----
  const VP = COMMON + `
  layout(location=0) in vec2 aQ; uniform vec4 uB; out vec2 vP;
  void main() { vP = (aQ - 0.5) * (uB.xy + 40.0); gl_Position = clip(place(vec3(vP, -3.0)).xy); }`;
  const FP = `#version 300 es
  precision highp float; in vec2 vP; uniform vec4 uB; uniform vec4 uC; uniform vec4 uV; out vec4 o; // uB：幅・高さ・丸み・明るさ　uC：見え方・声
  void main() {
    vec2 q = abs(vP) - uB.xy * 0.5 + uB.z; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uB.z;
    float in_ = smoothstep(0.8, -0.8, d), line = smoothstep(1.5, 0.3, abs(d + 0.4)), glow = exp(-max(d, 0.0) * 0.16) * (1.0 - in_);
    float sheen = smoothstep(0.55, 0.0, abs(fract((vP.x * 0.6 + vP.y) / 620.0 + 0.32) - 0.5)) * 0.022;
    float lit = 0.34 + 0.5 * uC.y;
    vec3 c = vec3(0.024, 0.016, 0.013) * in_ + vec3(1.0, 0.8, 0.6) * sheen * in_ + vec3(1.0, 0.48, 0.16) * line * lit * (0.75 + 0.35 * step(vP.y, 0.0));
    c += vec3(1.0, 0.42, 0.12) * glow * (0.05 + 0.22 * uC.y) * uB.w;
    o = vec4(c, max(in_ * 0.94, line * 0.6)) * uC.x;
  }`;
  // ---- 次の一言 ----
  const VW = COMMON + `
  layout(location=0) in vec2 aQ; layout(location=1) in vec4 aP; layout(location=2) in vec4 aR; layout(location=3) in vec4 aT;
  uniform float uNow; out vec2 vQ; flat out vec4 vI;
  void main() { // aP：場所・大きさ・どの言葉　aR：行き先・濃さ　aT：出る時刻・吸われる時刻・かかる秒・曲がり
    float in_ = clamp((uNow - aT.x) / 0.16, 0.0, 1.0), e = clamp((uNow - aT.y) / aT.z, 0.0, 1.0), k = e * e * e;
    vec2 to = place(aR.xyz).xy, from = aP.xy, dd = to - from, at = from + dd * k + vec2(-dd.y, dd.x) * sin(k * 3.14159) * aT.w;
    float s = aP.z * mix(1.0, 0.12, k) * (0.9 + 0.1 * in_), a = atan(dd.y, dd.x); a = (abs(a) > 1.5708 ? a - sign(a) * 3.14159 : a) * smoothstep(0.0, 0.5, e) * 0.8;
    vec2 p = (aQ - 0.5) * vec2(170.67, 32.0) * s; p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p + at;
    gl_Position = (uNow < aT.x || e >= 1.0) ? vec4(3.0, 3.0, 0.0, 1.0) : clip(p);
    vQ = aQ; vI = vec4(aP.w, in_, aR.w * (1.0 + 0.8 * k) * smoothstep(1.0, 0.86, e), e);
  }`;
  const FW = `#version 300 es
  precision highp float; in vec2 vQ; flat in vec4 vI; uniform sampler2D uT; out vec4 o;
  void main() {
    float c = mod(vI.x, 3.0), r = floor(vI.x / 3.0), t = texture(uT, vec2((c + vQ.x) / 3.0, (r + vQ.y) / 16.0)).r * vI.z;
    t *= step(vQ.x, 0.1 + vI.y); // 左から、打ちこまれる
    vec3 col = vQ.y < 0.4 ? vec3(1.0, 0.56, 0.24) : mix(vec3(1.0, 0.95, 0.9), vec3(1.0, 0.62, 0.3), smoothstep(0.0, 0.5, vI.w));
    o = vec4(col * t, t * 0.9);
  }`;

  const make = (cv, o = {}) => {
    const gl = cv.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) return null;
    const FONT = "'M PLUS 1 Code', 'M PLUS Rounded 1c', sans-serif";
    let P = null, buf = null, vaoD, vaoW, vaoP, tex = null, ok = false, raf = 0, on = false, G = null, t0 = 0;
    // いまの様子
    let dev = "face", arg = null, devAt = 0, prev = [48, 30, 6.7, 9], E = { ...E0 }, goal = { ...E0 }, name = "smile", cur = null, step = 0, ate = -1, born = 0, gone = 0, fly = 1, level = 0, soft = 0, wave = new Float32Array(64), seen = 0;
    let mv = { k: "", at: 0 }, gaze = [0, 0], gazeTo = [0, 0], gazeAt = 0, blink = 0, blinkAt = 2, quiet = 0, trail = new Float32Array(64), stage = { x: 0, y: 0, s: 1 }, look = null, tie = 0, mini = false, up = -1, upStep = 0, lupeAt = 0, kesuAt = 0, rally = null, stow = null, yoru = 0, utsu = 0, owari = 0, lift = 0, small_ = 1, top_ = 0, head_ = 0, ball = [0, 0], pulse = 1e9, chin = 0, kashi = 0, yoko = 0;
    const L = new Float32Array(N * 2), A = new Float32Array(N * 3), B = new Float32Array(N * 4), S = Float32Array.from({ length: N }, (_, i) => rnd(i + 0.37));
    const lay = {}, bmp = new Float32Array(48 * 48 * 2), strips = {};
    const TIE = []; for (let x = -8; x <= 8; x++) for (let y = -3; y <= 3; y++) if ((Math.abs(x) > 1 ? Math.abs(y) <= Math.abs(x) * 0.42 + 0.3 : Math.abs(y) <= 1)) TIE.push([x, y]); // 蝶ネクタイ

    function build(v, f, names) {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
      gl.linkProgram(p);
      const u = {};
      for (const n of ["uV", "uO", "uM", "uPv", ...names]) u[n] = gl.getUniformLocation(p, n);
      return { p, u };
    }
    // 字の絵：ゲームの中の字で、その場で描く
    function words() {
      const c = document.createElement("canvas"), x = c.getContext("2d");
      c.width = c.height = 1024;
      x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
      SAY.forEach((s, i) => { const cx = ((i % 3) + 0.5) * 341.33, y = Math.floor(i / 3) * 64; x.font = `500 17px ${FONT}`; x.fillText("次の一言", cx, y + 14); x.font = `700 28px ${FONT}`; x.fillText(`「${s}」`, cx, y + 43, 336); });
      gl.bindTexture(gl.TEXTURE_2D, (tex = gl.createTexture()));
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      c.width = c.height = 1;
    }
    function setup() {
      P = { dot: build(VD, FD, ["uK", "uMir", "uC"]), plate: build(VP, FP, ["uB", "uC"]), word: build(VW, FW, ["uNow", "uT"]) };
      buf = [0, 1, 2, 3, 4, 5].map(() => gl.createBuffer());
      const arr = (b, data, use) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf[b]); gl.bufferData(gl.ARRAY_BUFFER, data, use || gl.DYNAMIC_DRAW); };
      gl.bindVertexArray((vaoD = gl.createVertexArray()));
      [[0, A, 3], [1, B, 4], [2, L, 2], [3, S, 1]].forEach(([i, d, n]) => { arr(i, d); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); });
      const quad = () => { gl.bindBuffer(gl.ARRAY_BUFFER, buf[4]); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };
      arr(4, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      gl.bindVertexArray((vaoP = gl.createVertexArray())); quad();
      gl.bindVertexArray((vaoW = gl.createVertexArray())); quad();
      arr(5, new Float32Array(NW * 12));
      for (const i of [1, 2, 3]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); }
      gl.bindVertexArray(null);
      ok = true;
    }
    try { setup(); } catch (e) { console.warn("annai", e.message); return null; }
    cv.addEventListener("webglcontextlost", e => { e.preventDefault(); ok = false; tex = null; });
    cv.addEventListener("webglcontextrestored", () => { try { setup(); size_(); put(dev, true); } catch {} });

    // 冠（聖徳太子のような）：下から、ふち・本体・後ろの高い所
    const crown = (x, y) => {
      const X = Math.abs(x), net = (Math.floor(x + 40) + y) % 2 ? 0.36 : 0.2; // うすい網
      if (y >= -14.5) return X < 9 ? 1.05 : 0;
      const w = y >= -20 ? 8.6 - Math.max(0, -17 - y) ** 2 * 0.22 : 4.2 - Math.max(0, -23.5 - y) ** 2 * 0.24;
      return y < -26.5 || X > w ? 0 : X > w - 1.1 || y === -26 || (y === -20 && X > 4) ? 0.8 : net;
    };
    // ---- 機械の形 ----
    function layout(k) {
      if (lay[k]) return lay[k];
      const [w, h, g, r, round] = DEV[k], c = [];
      if (round) { for (let j = 0; j <= 22; j++) { const n = j ? Math.round(j * 6.2) : 1; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + j * 0.13; c.push([Math.cos(a) * j, Math.sin(a) * j]); } } }
      else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x - (w - 1) / 2, Y = y - (h - 1) / 2, dx = Math.abs(X) - w / 2 + r, dy = Math.abs(Y) - h / 2 + r; if (dx > 0 && dy > 0 && Math.hypot(dx, dy) > r - 0.7) continue; c.push([X, Y]); }
      const main = c.length;
      if (k === "face") for (const [x, y] of TIE) c.push([x, y + h / 2 + 5.2, 1]);
      // 大きな耳：板を頭に見立てて、上に冠、左右の外に、耳と声のためのドット（光ったときだけ見える）
      if (k === "mimi") { for (const [x, y] of TIE) c.push([x, y + h / 2 + 5.2, 1]); for (let y = -12; y <= 12; y++) for (let x = 17.5; x < 33; x++) c.push([x, y, 2], [-x, y, 2]); for (let y = -27; y < -12; y++) for (let x = -9.5; x < 10; x++) if (crown(x, y) > 0) c.push([x, y, 3]); }
      c.forEach((d, i) => (d[3] = i));
      const sorted = [...c].sort((a, b) => a[0] * DEV[k][2] + a[1] * 1.3 - b[0] * DEV[k][2] - b[1] * 1.3);
      const map = new Int16Array(N), dup = new Uint8Array(N);
      let last = -1;
      for (let i = 0; i < N; i++) { const j = Math.floor((i * c.length) / N); map[i] = sorted[j][3]; dup[i] = j === last ? 1 : 0; last = j; }
      return (lay[k] = { c, map, dup, g, main });
    }
    // k に組みかわる
    function put(k, still) {
      const q = layout(k), d = DEV[k], now = clock() - devAt;
      if (!still) for (let i = 0; i < N; i++) { // いまいる場所から
        const e = ss(0, 1, clamp((now - S[i] * 0.22 - clamp((B[i * 4] + 170) / 340) * 0.16) / 0.36));
        for (let a = 0; a < 3; a++) A[i * 3 + a] = mix(A[i * 3 + a], B[i * 4 + a], e);
      }
      prev = DEV[dev];
      dev = k; devAt = clock() - (still ? 9 : 0);
      for (let i = 0; i < N; i++) { const c = q.c[q.map[i]]; B[i * 4] = c[0] * q.g; B[i * 4 + 1] = c[1] * q.g; B[i * 4 + 2] = 0; B[i * 4 + 3] = q.dup[i]; if (still) for (let a = 0; a < 3; a++) A[i * 3 + a] = B[i * 4 + a]; }
      if (!ok) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf[0]); gl.bufferData(gl.ARRAY_BUFFER, A, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf[1]); gl.bufferData(gl.ARRAY_BUFFER, B, gl.DYNAMIC_DRAW);
    }
    // 化けたまま待つ長さ（秒）。次の案内の台詞が来たら、そこで替わる
    const stay = k => ({ don: 4, sign: 5.5, mimi: 8, beat: 12, ken: 9, regi: 6 })[k] || 2.4;
    function show(k, a, m) {
      if (k === "beat") pulse = a === "go" ? clock() : 1e9;
      if (a === "lupe" && name !== "lupe") lupeAt = clock();
      if (a === "kesu") kesuAt = clock();
      if (k === "face") { name = a || "smile"; goal = { ...E0, tie, ...FACE[name] }; }
      if (k === "mimi") goal = { ...E0, tie, ...FACE.happy, ch: 0 };
      if (k !== dev || (k !== "face" && k !== "beat" && a !== arg)) put(k);
      if (k !== "face") arg = a;
      if (m) mv = { k: m, at: clock() };
    }
    // しぐさの出番か。言葉で書いてあれば、その言葉の少し前から（組みかわるのに 0.4 秒かかる）
    const due = (x, v) => (typeof x === "number" ? v.at / Math.max(0.1, v.dur) >= x : v.at >= (v.when ? v.when(Math.max(0, v.raw.indexOf(x) - 2)) : 0) - (dev === "beat" ? 0.02 : 0.24));
    const clock = () => performance.now() / 1000 + (me.skew || 0);

    // ---- 絵：ドットの明るさ（0〜1.3） ----
    // 文字を、ドットの高さに合わせて描いておく
    function strip(text, px) {
      const key = px + text;
      if (strips[key]) return strips[key];
      const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }), f = `800 ${px}px ${FONT}`;
      x.font = f;
      const w = Math.ceil(x.measureText(text).width) + 2;
      c.width = w; c.height = px + 4;
      x.font = f; x.textBaseline = "middle"; x.fillStyle = "#fff"; x.fillText(text, 1, c.height / 2 + 0.5);
      const d = x.getImageData(0, 0, w, c.height).data, a = new Float32Array(w * c.height);
      for (let i = 0; i < a.length; i++) a[i] = ss(0.22, 0.75, d[i * 4 + 3] / 255);
      return (strips[key] = { w, h: c.height, a, x: Array.from({ length: text.length + 1 }, (_, i) => (i === text.length ? w : x.measureText(text.slice(0, i)).width)) });
    }
    const box = (x, y, w, h, r) => { const a = Math.abs(x) - w + r, b = Math.abs(y) - h + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
    const fill = d => clamp(0.5 - d);
    // 7つの棒の数字（8×13。まんなかが 0）
    const NUM = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
    const BAR = { a: [0, -6, 2.6, 0.9], g: [0, 0, 2.6, 0.9], d: [0, 6, 2.6, 0.9], f: [-3.6, -3, 0.9, 2.4], b: [3.6, -3, 0.9, 2.4], e: [-3.6, 3, 0.9, 2.4], c: [3.6, 3, 0.9, 2.4] };
    const digit = (x, y, ch) => { let v = 0; for (const k of NUM[ch] || "") { const [a, b, w, h] = BAR[k]; v = Math.max(v, fill(box(x - a, y - b, w, h, 0.8))); } return v; };

    // 虫めがね：右目 → 左目 → 口もと、とのぞいていく。レンズの中は、大きく見える
    const LENS = 9.3, WAY = [[11, -4], [-11, -4], [0, 5.8]];
    function lensAt(t) {
      const s = Math.max(0, t - lupeAt), k = Math.floor(s / 1.05), u = ss(0, 0.5, s - k * 1.05), a = k ? WAY[(k - 1) % 3] : [30, 16], b = WAY[k % 3];
      return [mix(a[0], b[0], u) + Math.sin(t * 2.7) * 0.7 + 30 * (1 - E.lupe), mix(a[1], b[1], u) + Math.sin(t * 3.9) * 0.6 - Math.sin(u * Math.PI) * 1.5 + 14 * (1 - E.lupe)];
    }
    let lens = [0, 0];
    // 会話のある向き。スマホは下（左 師匠・右 自分）。パソコンは会話が全部左にあるので、どちらも左下で、師匠のほうが遠い
    // （2026/12/30 nitoka「右下向いてるんだよね。それを変えたいんだけど、スマホでは今のままでよかったじゃん？」）
    const muki = () => (look && G.wide ? (look[0] < 0 ? [-1.2, 0.5] : [-0.85, 0.95]) : look);
    // ラリーの玉が止まる所と、来る所。パソコンは、顔を右へよけて、左だけで打ち合う（me … 自分の側）
    const goal_ = me_ => (G.wide ? (me_ ? -6 : -21) : me_ ? 21 : -21), from_ = me_ => (G.wide ? (me_ ? [-29, 5] : [-6, 24]) : [me_ ? -27 : 27, 5]);
    // ラリーの玉：もう一人の側から、弧をかいて、いま話している人の側へ。次の一言まで、そこで小さくはずむ（逆に飛ばしていて、2026/12/30 nitoka「左右がズレてるかな」）
    const ballAt = t => { const s = t - rally.at, u = clamp(s / 0.6), w = s - 0.6; return [mix(rally.from, goal_(rally.mine), u), w < 0 ? mix(rally.y, 5, u) - 15 * Math.sin(u * Math.PI) : 5 - 4.6 * Math.abs(Math.sin(w * 4.4)) * (0.35 + 0.65 * Math.exp(-w * 1.3))]; };
    // 玉をしまう：最後の一打を箱で受けて、一度はねて、入る → 話した人をちらっと見て、ふたを閉めて、箱ごと下げる
    // （2026/12/30 nitoka「ここに行く2個前のセリフくらいから球をしまうのを入れて欲しい」）　at … 打ってから　shut … ふたを閉める時刻
    const IN = 1.4, stowAt = t => { const s = t - stow.at, u = clamp(s / 0.85); return s < 0.85 ? [mix(stow.from, stow.x, u), mix(stow.y, 11, u) - 17 * Math.sin(u * Math.PI)] : [stow.x, 11 - 9 * Math.sin(clamp((s - 0.85) / (IN - 0.85)) * Math.PI)]; };
    function hako(x, y, t, v) {
      const s = t - stow.at, e = t - stow.shut, down = 15 * (1 - ss(0.12, 0.5, s)) + 15 * clamp((e - 0.55) / 0.35) ** 2, hit = Math.exp(-Math.max(0, s - 0.85) * 9) * (s > 0.85 ? 1 : 0) + Math.exp(-Math.max(0, s - IN) * 9) * (s > IN ? 0.7 : 0) + Math.exp(-Math.max(0, e - 0.24) * 11) * (e > 0.24 ? 0.9 : 0);
      const X = x - stow.x, Y = y - down - 1.1 * hit, in_ = Math.abs(X) < 4.5 && Y > 8.2 && Y < 14.6, a = 2.3 * (1 - clamp(e / 0.24) ** 2), c = Math.cos(a), n = Math.sin(a);
      for (let i = 3; i >= 0; i--) { const b = stowAt(t - i * 0.035); if (i === 0) v *= clamp(Math.hypot(x - b[0], y - b[1]) - 2.2); if (!in_ && e < 0.2) v = Math.max(v, (i ? 0.62 - i * 0.14 : 1.25) * fill(Math.hypot(x - b[0], y - b[1]) - (i ? 1.5 : 1.7))); }
      if (Math.abs(X) < 5.2 && Y > 7 && Y < 15) v = in_ ? 0.3 : 0;
      v = Math.max(v, 0.85 * fill(Math.abs(box(X, Y - 11.2, 4.2, 2.9, 0.4)) - 0.5) * (Y > 8.9 || e > 0.2 ? 1 : 0)); // 箱
      for (const k of [-1, 1]) { const U = 4.2 - X * k, W = Y - 8.4, along = U * c - W * n, off = U * n + W * c; if (along > -0.4 && along < 4.4) v = Math.max(v, 0.95 * fill(Math.abs(off) - 0.6)); } // ふた2枚
      return v;
    }
    function kage(x, y, t) {
      const s = t - kesuAt, b = Math.abs(y - 13) < 10 && y < 13 ? 11.5 * Math.sqrt(1 - ((y - 13) / 10) ** 2) : -9, d = Math.min(Math.hypot(x, (y + 5) * 0.96) - 5.6, y > 3 ? Math.abs(x) - b : 9);
      const w = mix(-15, 17, ss(0.5, 1.45, s)) + 2.4 * Math.sin(x * 0.55 + s * 9), left = clamp((y - w) * 0.8); // w … 消しゴムの、いまの高さ
      const rim = Math.abs(d) < 0.75 && (Math.round(x + 60) + Math.round(y + 60)) % 3 ? 0.3 : 0; // 消えたあとに残る、うすい跡
      return Math.max(fill(d) * 0.62 * left, fill(d) * 1.2 * Math.exp(-(((y - w) / 1.3) ** 2)) * (s > 0.5 ? 1 : 0), rim * (1 - left));
    }
    function faceAt(x, y, t) {
      if (E.kesu > 0.02 && y < 16) return Math.max(face(x, y, t) * (1 - E.kesu), E.kesu * kage(x, y, t));
      if (stow && y < 16) { const k = 1 - 0.3 * E.rally; return hako(x, y, t, face((x - yoko) / k, Math.min(15.9, (y - mix(4.4, -2.6, yoru) * E.rally) / k), t)); }
      if (E.rally > 0.03 && rally && y < 16) {
        const k = 1 - 0.3 * E.rally; // 顔をひと回り小さくして、玉の通り道をあける
        let v = face((x - yoko) / k, (y - 4.4 * E.rally) / k, t) * clamp(Math.hypot(x - ball[0], y - ball[1]) - 2.2);
        for (let i = 3; i > 0; i--) { const b = ballAt(t - i * 0.035); v = Math.max(v, (0.62 - i * 0.14) * E.rally * fill(Math.hypot(x - b[0], y - b[1]) - 1.5)); }
        return Math.max(v, 1.25 * E.rally * fill(Math.hypot(x - ball[0], y - ball[1]) - 1.7));
      }
      if (E.lupe < 0.03 || y > 16) return face(x, y, t);
      const X = x - lens[0], Y = y - lens[1], d = Math.hypot(X, Y), a = (X + Y) * 0.7071, b = (X - Y) * 0.7071;
      if (d < LENS - 0.6) return Math.max(face(lens[0] + X / 1.75, lens[1] + Y / 1.75, t), 0.05, 0.5 * fill(Math.abs(d - LENS + 2.6) - 0.5) * (X < -2 && Y < -2 ? 1 : 0));
      const stick = fill(box(a - LENS - 5.4, b, 4.6, 1.5, 1));
      return Math.max(fill(Math.abs(d - LENS) - 0.75) * 1.15, stick * 0.7, d > LENS + 2.2 && stick < 0.1 && !(a > LENS && Math.abs(b) < 3) ? face(x, y, t) : 0);
    }
    function face(x, y, t) {
      if (y > 16) return E.tie * (Math.abs(x) < 2 ? 1.05 : 0.66); // 蝶ネクタイ
      const gx = E.x + gaze[0], gy = E.y + gaze[1];
      let v = 0;
      for (const s of [-1, 1]) {
        const X = x - s * 11 - gx, Y = y + 4 - gy, op = (s < 0 ? E.l : E.r) * (1 - blink) * (1 - 0.5 * E.lupe * ss(5, 11, Math.abs(lens[0] - s * 11)));
        const h = Math.max(0.75, E.h * op);
        let e = fill(box(X, Y, E.w, h, Math.min(E.w, h, 4)));
        const li = Math.max(E.lid, utsu * 0.36), lid = -E.h + li * E.h * 2 + E.sl * X * s * 2.2;
        if (li > 0.02) e *= clamp(Y - lid + 0.5);
        // 目の中：オレンジの目に、白い光を大小ふたつ（2026/12/30 nitoka「もっと親しみやすい感じに変えてみて」）。まぶたが下りたら、光も見えている所へ下がる
        const k = clamp(op * 4 - 1), top_ = Math.max(-h, li > 0.02 ? lid : -h), tall = h - top_, big = Math.min(2, tall * 0.26), mask = e;
        // 瞳は、見ているほうへ寄る。反対側は、うすく残る（正面を見ているときは、目いっぱい。2026/12/30 nitoka「真正面見ながらしまうことってある？笑」）
        const far_ = (g, m) => Math.sign(g) * Math.min(m, Math.max(0, Math.abs(g) - 1.1)), ix = far_(gx * 0.95, E.w * 0.62), iy = far_(gy * 1.35, h * 0.62), side = Math.hypot((X - ix) / (E.w + 0.7), (Y - iy) / (h + 0.7)) - 1;
        const iris = Math.abs(ix) + Math.abs(iy) < 0.05 ? 1 : clamp(0.5 - side * 3.4);
        e = mask * mix(1, mix(0.17, 0.52 + 0.13 * clamp((Y - top_) / tall), iris), k);
        const hx = ix * 0.8, hy = iy * 0.75;
        if (k > 0.02) e = Math.max(e, mask * k * 1.25 * fill(Math.hypot(X - hx + 1.25, (Y - hy - top_ - tall * 0.29) * 0.85) - big), mask * k * 1.05 * fill(Math.hypot(X - hx - 1.7, Y - hy - top_ - tall * 0.74) - 0.85));
        const R = 5.4, arc = Y < 1.8 ? fill(Math.abs(Math.hypot(X, (Y - 2.2) * 1.05) - R) - 1.05) : 0;
        v = Math.max(v, mix(e, arc, E.arc) * (1 - E.heart) * (1 - E.bat));
        if (E.bat > 0.02) { const u = 4.4 + X * s; v = Math.max(v, E.bat * 1.1 * fill(Math.abs(Math.abs(Y) - u * 0.52) * 0.89 - 0.8) * (u > -0.8 && u < 8.6 ? 1 : 0)); } // ＞＜
        if (E.heart > 0.02) { const z = (1 + 0.09 * Math.max(0, Math.sin(t * 7.5)) ** 3) * (0.3 + 0.7 * E.heart), hx = Math.abs(X) / z, hy = Y / z; v = Math.max(v, E.heart * 1.15 * fill(Math.min(Math.hypot(hx - 3.2, hy + 2) - 3.2, Math.max(hx * 0.7 - (6 - hy) * 0.71, -0.6 - hy)) * z)); } // ハートの目：丸2つと、下のとがり
        if (E.ando > 0.02) v = Math.max(v, E.ando * 0.9 * fill(Math.abs(Y + 3.4 + (X * s - 5) * 0.75) - 0.55) * (X * s > 3.4 && X * s < 7.4 ? 1 : 0)); // まつげ
        if (E.brow > 0.02) v = Math.max(v, E.brow * fill(box(X, Y + 6.6 + E.brow * 1.5 + (s > 0 ? 1.1 * Math.abs(Math.sin(Math.min(2, Math.max(0, t - mv.at - 0.75) / 0.17) * Math.PI)) : 0) + X * s * 0.16, 4.8, 0.95, 0.8))); // ドヤ顔のまゆ。片方だけ、くいくいっ
        if (E.yama > 0.02) v = Math.max(v, E.yama * fill(box(X, Y + 7.4 - X * s * 0.12, 5.2, 1.35, 0.9))); // 太いまゆ
        if (E.mochi > 0.02) v = Math.max(v, E.mochi * 0.8 * fill(Math.abs(box(X, Y, 7.6, 6.8, 3)) - 0.55), E.mochi * 0.8 * fill(box(x - gx, Y + 1, 3.2, 0.5, 0.3))); // めがね
        if (E.ch > 0.02) v = Math.max(v, E.ch * 0.42 * fill(box(x - s * 17.5, y - 3.2, 2.4, 1, 1)));
      }
      // 口：話すと、声の大きさで開く
      const o_ = Math.max(E.mo, level * 6.6), w = Math.max(0.1, E.mw * (1 - 0.28 * clamp(o_ / 7)) + (level > 0.03 ? Math.sin(t * 17) * 0.7 : 0)), X = x - E.mx - gx, my = 8.6 + gy * 0.35, bend = E.mc * (1 - (X / Math.max(1, w)) ** 2), top = my + bend * 0.55 - E.mc * 0.4;
      if (Math.abs(X) < w + 1) {
        const side = clamp(w + 0.5 - Math.abs(X));
        if (o_ < 0.6) v = Math.max(v, side * clamp(1.5 - Math.abs(y - top)));
        else { const k = Math.sqrt(Math.max(0, 1 - (X / (w + 0.4)) ** 2)), a = top - o_ * 0.32 * k, b = top + o_ * 0.95 * k, d = Math.max(a - y, y - b); v = Math.max(v, clamp(0.9 - d) * (d > -1.25 ? 1 : y > b - o_ * 0.42 ? 0.5 : 0.1)); }
      }
      const hair = 0.34 + 0.2 * (Math.floor(x + 60 + y * 0.15) % 3 === 0 ? 1 : 0), ax = Math.abs(x);
      if (E.ando > 0.02) v = Math.max(v, E.ando * hair * clamp(4 * ((ax / 17.5) ** 2 + ((y - 3.5) / 15) ** 2 - 1)) * clamp(10 - y) * clamp(6 * (1.02 - (ax / 23) ** 2 - ((y - 0.5) / 16.5) ** 2))); // あごまでの髪
      if (E.shio > 0.02) v = Math.max(v, E.shio * hair * Math.max(clamp(ax - 17.5) * clamp(22.6 - ax), clamp(-9.8 - y + 0.012 * x * x) * clamp(22 - ax))); // まっすぐ長い髪
      if (E.yama > 0.02) v = Math.max(v, E.yama * hair * clamp(-13 - y + 0.004 * x * x) * clamp(18 - ax), E.yama * 0.3 * (y > 10.6 && ax < 13 && (Math.floor(x + 60) * 7 + Math.floor(y + 60) * 3) % 5 === 0 ? 1 : 0)); // 短い髪と、ひげの剃りあと
      if (E.mochi > 0.02) v = Math.max(v, E.mochi * hair * clamp(-11.6 - y + 2.2 * Math.sin(x * 0.55 + 1) + 0.006 * x * x) * clamp(19 - ax)); // 寝ぐせ
      if (mv.k === "doya") { const g = Math.sin(clamp((t - mv.at - 0.6) / 0.55) * Math.PI); if (g > 0.03 && dev === "face") { const a = Math.abs(x - 20), b = Math.abs(y + 1.5); v = Math.max(v, 1.3 * clamp((g * 5.4 - a - b - 1.5 * Math.sqrt(a * b)) * 0.9 + 0.3)); } } // きらっ
      if (E.hata > 0.02) { // 白旗：棒を持って、ぱたぱた
        const a = 0.17 * Math.sin(t * 6.2), hx = x - 20.5, hy = y - 11 - 14 * (1 - E.hata), X2 = hx * Math.cos(a) + hy * Math.sin(a), Y2 = hy * Math.cos(a) - hx * Math.sin(a), wav = 0.9 * Math.sin(X2 * 0.55 + t * 11) * clamp(-X2 / 5);
        v = Math.max(v, 0.55 * fill(box(X2, Y2 + 11, 0.55, 12, 0.4)), 1.2 * fill(box(X2 + 4.9, Y2 + 18.8 + wav, 4.4, 3.2, 0.3)));
      }
      if (E.hate > 0.02) { // 大きな「？」。ぽんと出て、ゆらゆらする
        const m = t - mv.at - 0.4, z = 1.65 * (m < 0 ? 0 : 1 - Math.exp(-m * 9) * Math.cos(m * 15)); if (z > 0.15) { const a = 0.16 * Math.sin(t * 2.3), x0 = x - 18, y0 = y + 3.4, X2 = (x0 * Math.cos(a) + y0 * Math.sin(a)) / z, Y2 = (y0 * Math.cos(a) - x0 * Math.sin(a)) / z;
        v = Math.max(v, 1.15 * E.hate * Math.max(Y2 < 0 || X2 > 0 ? fill((Math.abs(Math.hypot(X2, Y2 + 1.6) - 2.3) - 0.62) * z) * (Y2 > 0.1 && X2 < 0.3 ? 0 : 1) : 0, fill(box(X2, Y2 - 1.6, 0.62, 1.1, 0.4) * z), fill((Math.hypot(X2, Y2 - 4.4) - 0.8) * z))); }
      }
      if (E.q > 0.02) { const X2 = x - 19.5, Y2 = y + 9; v = Math.max(v, E.q * Math.max(Y2 < 0.6 || X2 > 0 ? fill(Math.abs(Math.hypot(X2, Y2 + 1) - 2.4) - 0.8) * (Y2 > 0.4 && X2 < 0.4 ? 0 : 1) : 0, fill(box(X2, Y2 - 2.6, 0.7, 1, 0.5)), fill(Math.hypot(X2, Y2 - 5.6) - 0.9))); } // ？
      if (E.sw > 0.02) { const f = (t * 0.55) % 1, X2 = x + 1 - f * 5 - gx, Y2 = y - 3 + f * 7; v = Math.max(v, E.sw * (1 - f) * Math.max(fill(Math.hypot(X2, Y2) - 1.2), fill(box(X2 - 1, Y2 + 2.5, 0.45, 2.4, 0.4)))); } // ♪
      if (E.cover > 0.02) { const top_ = mix(16, -15.5, E.cover), lid = clamp(y - top_ + 0.5), slat = 0.2 + 0.16 * ((Math.floor(y - top_) % 4) === 0 ? 1 : 0); v = mix(v, slat, lid); } // 隠す：下から、シャッターが上がる
      return v * E.on;
    }
    // 声の波（64こ）のまんなか寄りを、横の位置で読む
    const waveAt = (a, u) => { const i = clamp(u, 0, 0.999) * 63, k = Math.floor(i); return mix(a[k], a[Math.min(63, k + 1)], i - k); };
    // 耳に入っていく声：片耳に五人ずつ。小さな波になって、いろいろな向きから
    let koe = [];
    function koeAt(t) {
      koe = [];
      if (t - devAt < 0.55) return;
      for (let i = 0; i < 10; i++) {
        const s = i % 2 ? 1 : -1, z = t * 0.75 + i * 0.1 + rnd(i) * 0.05, u = (z % 1) ** 1.4, y0 = (((((i >> 1) + Math.floor(z)) * 2) % 5) - 2) * 5;
        for (let j = 0; j < 9; j++) { const q = 19 * (1 - u) + j * 0.9, k = Math.min(1, q / 12); koe.push(s * (20.5 + q), y0 * k + Math.sin(t * 15 - j * 1.1 + i * 2) * 1.7 * ss(1, 6, q) * Math.sin(((j + 0.5) / 9) * Math.PI), 1.2 * ss(0.2, 1.6, q)); }
      }
    }
    const PIC = {
      face: faceAt,
      mouth(x, y, t) { // 画面いっぱいの口
        const o_ = 1.2 + level * 12.5, w = 21 - 5 * clamp(level * 1.1) + Math.sin(t * 15) * level * 2, k2 = 1 - (x / w) ** 2;
        if (k2 <= 0) return 0;
        const k = Math.sqrt(k2), a = -o_ * 0.78 * k - 1.5 * k2 + 1.6 * Math.exp(-((x / 4) ** 2)), b = o_ * k + 0.6 * k2, in_ = Math.min(y - a, b - y);
        const lip = Math.max(clamp(a + 0.5 - y + 3.4 * k + 1) * clamp(y - a + 3.4 * k + 0.5) * (y <= a ? 1 : 0), (y >= b ? 1 : 0) * clamp(b + 4 * k + 0.5 - y));
        if (in_ < 0) return lip * 0.95;
        if (o_ > 4.5 && y - a < 2.6 && Math.abs(x) < w * 0.72) return (Math.abs(((x + 100) % 5) - 2.5) > 2.1 ? 0.35 : 1.15); // 歯
        const tongue = fill((Math.hypot(x / 9.5, (y - b - 1) / Math.max(1, o_ * 0.75)) - 1) * 4);
        return tongue * 0.42;
      },
      lens(x, y, t) { // 駅のカメラ：こちらを見つけて、しぼる
        const s = clock() - devAt, r = Math.hypot(x, y), a = Math.atan2(y, x), gx = 5.5 * Math.sin(ss(0.35, 0.8, s) * 2.6) * (1 - ss(0.9, 1.25, s)), X = x - gx - gaze[0] * 0.5, Y = y - gaze[1] * 0.5, q = Math.hypot(X, Y), p = mix(3.2, 6.6, 0.5 + 0.5 * Math.cos(ss(0.8, 1.3, s) * Math.PI)) + level * 1.2;
        let v = r > 20.6 ? 0.9 : r > 17 && r < 18.2 ? (Math.floor((a + 3.1416 + t * 0.35) / 0.2618) % 2 ? 0.75 : 0.12) : 0;
        v = Math.max(v, fill(Math.abs(q - 12.8) - 0.6) * 0.8, q < 12 && q > p ? 0.16 + 0.34 * Math.pow(Math.abs(Math.sin(Math.atan2(Y, X) * 3 + q * 0.22 + s)), 6) : 0, fill(Math.abs(q - p) - 0.8));
        v = Math.max(v, fill(Math.hypot(X + 4.4, Y + 4.8) - 1.9) * 1.2);
        if (Math.sin(t * 6) > 0) v = Math.max(v, fill(Math.hypot(x - 14, y + 14) - 1.4) * 1.2);
        return v;
      },
      regi(x, y, t) { // レジ：数字が回って、止まる
        const s = clock() - devAt, neg = arg?.[0] === "-", num = (arg ? arg.replace("-", "") : "1284").padStart(4, " "); let v = 0;
        for (let i = 0; i < 4; i++) { if (num[i] === " ") continue; const run = s < 0.42 + i * 0.08, ch = run ? String(Math.floor(t * 30 + i * 3) % 10) : num[i]; v = Math.max(v, digit(x - (-10 + i * 10.8 + (i ? 1 : -1.5)), y + 1, ch) * (run ? 0.7 : 1.1)); }
        const X = x + 21.5, Y = y + 1; // ￥
        if (neg) v = Math.max(v, fill(box(X, Y, 2.8, 0.9, 0.6)));
        if (!arg) v = Math.max(v, Y < 0 ? fill(Math.abs(Math.abs(X) - (-Y) * 0.62) - 0.85) * (Y > -7 ? 1 : 0) : fill(Math.abs(X) - 0.7) * (Y < 7 ? 1 : 0), fill(box(X, Y - 1.4, 3.4, 0.55, 0.4)), fill(box(X, Y - 4, 3.4, 0.55, 0.4)));
        v = Math.max(v, fill(box(x, y - 10.4, 24, 0.5, 0.4)) * 0.4 * (Math.floor(x + 100) % 2 ? 1 : 0));
        return v;
      },
      ken(x, y, t) { // 夜中の検索：一文字ずつ打つ。最後の一文字の前で、ちょっとためらう
        const s = clock() - devAt - 0.55, w = arg || "", X = x + 34, Y = y + 1, L = w.length - 1;
        let v = Math.max(fill(Math.abs(Math.hypot(X, Y) - 3.3) - 0.75), fill(Math.abs(X - Y) * 0.7 - 0.8) * (X > 2.4 && X < 6.4 ? 1 : 0));
        const k = s > L / 5.5 + 0.45 ? L + 1 : clamp(Math.floor(s * 5.5) + 1, 0, L), st = strip(w, 14), W = st.x[k], off = Math.max(0, st.x[L + 1] - 60);
        const u = Math.floor(x + 24 + off), r = Math.floor(y + st.h / 2);
        if (x > -25 && x < 37 && u >= 0 && u < W && r >= 0 && r < st.h) v = Math.max(v, st.a[r * st.w + u]);
        if (Math.abs(x + 24 + off - W - 1.5) < 0.8 && Math.abs(y) < 6.5 && (t * 2.4) % 1 < 0.6) v = 1.1;
        return v;
      },
      don(x, y, t) { // 突きつけ：言葉が、奥から飛んできて、画面いっぱいにぶつかる
        const s = clock() - devAt - 0.3, z = s < 0 ? 9 : 1 + 2.6 * (1 - clamp(s / 0.16)) ** 2, sh = Math.exp(-Math.max(0, s - 0.14) * 7) * 1.6, X = (x + Math.sin(t * 71) * sh) / z, Y = (y + Math.cos(t * 83) * sh) / z, st = strip((arg || "").replace("！", ""), 25), K = X + Y * 0.16 + 5, u = Math.floor(K + st.w / 2), r = Math.floor(Y + st.h / 2), bx = K - st.w / 2 - 5; // 斜めに傾ける。「！」は字の形だと点がつぶれるので、手で描く
        const in_ = Math.max(u >= 0 && u < st.w && r >= 0 && r < st.h ? st.a[r * st.w + u] : 0, Y < 4 ? fill(box(bx, Y + 4, 2.7 - (Y + 12) * 0.09, 7.6, 0.8)) : fill(Math.hypot(bx, Y - 8.6) - 2.3)), rr = Math.hypot(x / 33, y / 16), th = Math.atan2(y / 16, x / 33);
        const ray = Math.abs(((th * 14) / Math.PI + 40) % 1 - 0.5) < 0.2 ? clamp((rr - 0.98 - 0.12 * Math.sin(th * 9 + 2)) * 7) * (s > 0.1 ? 0.35 + 0.65 * Math.exp(-(s - 0.1) * 2.4) : 0) : 0; // まわりの集中線
        return Math.max(in_ * 1.2 * clamp(s / 0.05), ray * 0.75);
      },
      sign(x, y, t) { // 駅の電光掲示板：右から左へ流れる
        const s = clock() - devAt, st = strip(arg || "", 16), u = Math.floor(x + 42 - 84 + Math.max(0, s - 0.2) * 74), r = Math.floor(y + st.h / 2), c = ((u % (st.w + 46)) + st.w + 46) % (st.w + 46);
        if (u < 0 || c >= st.w || r < 0 || r >= st.h) return 0;
        return st.a[r * st.w + c] * 1.05;
      },
      beat(x, y, t) { // 心電図：平らな線が、言葉といっしょに打ちはじめる
        const s = clock() - devAt, head = ((s * 46) % 74) - 37, age = (head - x + 74) % 74, at = s - age / 46;
        if (age > 62 || at < 0) return Math.abs(y - 3) < 0.6 ? 0.1 : 0;
        const q = at - (pulse - devAt) + 0.3, p = (q % 0.86) / 0.86, amp = q > 0 ? 1 : 0, h = amp * (-3 * Math.exp(-(((p - 0.2) / 0.05) ** 2)) + 3 * Math.exp(-(((p - 0.36) / 0.022) ** 2)) - 14 * Math.exp(-(((p - 0.42) / 0.026) ** 2)) + 6 * Math.exp(-(((p - 0.48) / 0.024) ** 2)) - 3.6 * Math.exp(-(((p - 0.68) / 0.07) ** 2)));
        const slope = 1 + Math.min(7, Math.abs(h) * 0.5) * (p > 0.33 && p < 0.52 ? 1 : 0.1), v = clamp(1.4 - Math.abs(y - 3 - h) / slope);
        return v * (0.25 + 1.05 * (1 - age / 62)) + (age < 1.5 ? 0.5 * v : 0);
      },
      // 大きな耳：十人の話を、いっぺんに聞く（2026/12/30 nitoka「耳かなあ。聖徳太子みたいな感じで？」「聖徳太子っぽい頭のやつつけると可愛いかな？」）
      mimi(x, y, t) {
        const X = Math.abs(x);
        if (y < -12.2) return crown(x, y);
        if (y > 13 && X < 10) return E.tie * (X < 2 ? 1.05 : 0.66);
        if (X < 17) { // 顔と、ひげ（あごひげは、口が開くと下がる）
          const k = 0.72, v = face(x / k, (y + 1.6) / k, t), b = y - 8.6 - level * 2.6;
          return Math.max(v, X > 1.2 && X < 6.6 ? 0.55 * fill(Math.abs(y - 1.6 - (X - 1.2) * 0.26) - 0.42) : 0, 0.55 * fill(box(x, b - 1, 1.5 - b * 0.4, 1.6, 0.5)));
        }
        // 耳
        const u = clamp((t - devAt - 0.3) / 0.45), g = (1 - (1 - u) ** 3 + 0.28 * Math.sin(u * Math.PI)) * (1 + 0.035 * Math.sin(t * 13 + (x > 0 ? 1.6 : 0))), a = (X - 17) / g, b = y / g, w = 4.5 - 1.5 * ss(-1, 9, b), d = Math.hypot((a - 4) / w, b / 8.6) - 1, e = Math.hypot((a - 3) / (w - 2), (b + 1) / 5.2) - 1;
        let v = u ? Math.max(1.1 * fill(Math.abs(d) * w - 0.75), 0.6 * fill(Math.abs(e) * (w - 2) - 0.4) * (a > 2 ? 1 : 0), d < 0 ? 0.13 : 0) : 0;
        for (let i = 0; i < koe.length; i += 3) { const p = x - koe[i], q = y - koe[i + 1]; if (p < 1.5 && p > -1.5 && q < 1.5 && q > -1.5) v = Math.max(v, koe[i + 2] * fill(Math.hypot(p, q) - 0.7)); }
        return v;
      },
      wave(x, y, t) { // 声の波。arg 本ぶん重ねる
        let v = 0; const n = arg || 1, u = x / 64 + 0.5;
        for (let i = 0; i < n; i++) { const k = i - (n - 1) / 2, a = waveAt(i % 2 ? trail : wave, (u + i * 0.13) % 1), yy = k * 1.5 + a * (7 + 3 * Math.sin(i * 2.1)) * (1 - (2 * u - 1) ** 2) + Math.sin(x * 0.16 + t * 3 + i) * 0.6; v = Math.max(v, clamp(1.1 - Math.abs(y - yy)) * (i % 3 ? 0.5 : 1.05)); }
        return v;
      },
      pong(x, y, t) { // 待ちきれずに、ひとり遊び
        const s = clock() - devAt, tri = (v, m) => m - Math.abs((((v % (2 * m)) + 2 * m) % (2 * m)) - m), bx = tri(s * 30 + 22, 44) - 22, by = tri(s * 19 + 5, 22) - 11, pl = tri((s + 0.06) * 19 + 5, 22) - 11;
        return Math.max(fill(box(x - bx, y - by, 1.3, 1.3, 0.3)) * 1.2, fill(box(x + 25, y - (bx < 0 ? pl : pl * 0.4), 0.9, 4, 0.3)), fill(box(x - 25, y - (bx > 0 ? pl : pl * 0.4), 0.9, 4, 0.3)), Math.abs(x) < 0.6 && Math.floor((y + 40) / 2) % 2 ? 0.3 : 0);
      },
    };

    // ---- 大きさ・場所 ----
    function size_() {
      const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight, r = Math.min(devicePixelRatio || 1, 2.5), wide = innerWidth >= 900;
      if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
      G = mini ? { w, h, r, wide, mid: w * (wide ? 0.53 : 0.215), y: h * (wide ? 0.2 : 0.17), s: wide ? 0.62 : Math.min(0.42, w / 940) } : { w, h, r, wide, mid: w * (wide ? 0.72 : 0.5), y: h * (wide ? 0.43 : 0.285), s: wide ? Math.min(1.75, (w * 0.5) / 345, (h * 0.5) / 230) : Math.min(1.08, w / 372) };
    }
    // 群れの場面：言葉の置き場所。はじめの何個かは、手前の人の頭の上に、重ならないように
    function flood(heads) {
      const { w, h, mid, wide } = G, out = [], used = [], FIRST = wide ? 16 : 11, q = layout("face");
      for (let i = 0; i < NW; i++) {
        let x, y, s, a, who = i % SAY.length;
        const p = i < FIRST && (heads || []).find(o => !o.used && o.x > 78 && o.x < w - 78 && used.every(u => Math.abs(u[1] - o.y + 24) > 46 || Math.abs(u[0] - o.x) > 158));
        if (p) { p.used = 1; x = p.x; y = p.y - 24; s = wide ? 1.12 : 0.98; a = 1; used.push([x, y]); }
        else { x = mid + (rnd(i) + rnd(i + 0.31) - 1) * w * (wide ? 0.62 : 0.72); y = h * (0.05 + 0.9 * rnd(i + 0.57)); s = 0.42 + 0.75 * rnd(i + 0.83) ** 2; a = (0.26 + 0.5 * rnd(i + 0.21)) * (1 - 0.3 * (i / NW)); }
        const c = q.c[Math.floor(rnd(i + 0.7) * q.main)], ts = T.suck + 0.32 * (Math.hypot(x - mid, y - h * 0.3) / h) + rnd(i + 0.4) * 0.14;
        out.push(x, y, s, who, c[0] * q.g, c[1] * q.g, 0, a, TIMES[i], ts, T.land - ts + rnd(i + 0.9) * 0.05, (rnd(i + 0.66) - 0.3) * 0.5);
      }
      for (const o of heads || []) o.used = 0;
      if (!tex) words();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf[5]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
    }

    // ---- 一コマ ----
    function frame(now) {
      if (!on) return;
      raf = requestAnimationFrame(frame);
      if (!ok || gl.isContextLost() || !G) return;
      me.draw();
    }
    let was = 0;
    function draw() {
      const t = clock(), dt = clamp(t - was, 0.001, 0.1); was = t;
      const f = r => 1 - Math.exp(-dt * r); // コマの速さによらず、なめらかに近づく
      const v = o.voice ? o.voice() : null, lv = v?.level || 0;
      level += (lv - level) * f(lv > level ? 38 : 16); soft += (lv - soft) * f(5);
      if (v?.wave) for (let i = 0; i < 64; i++) { trail[i] += (wave[i] - trail[i]) * f(9); wave[i] = v.wave[i]; }
      const eating = ate >= 0 ? t - ate : -1;
      // 台詞に合わせて、しぐさを進める
      if (v?.raw && v.raw !== cur?.raw) { cur = { raw: v.raw, list: (ACT.find(a => v.raw.slice(2).startsWith(a[0])) || [0, [0, "face", "smile"]]).slice(1) }; step = 0; quiet = 0; rally = null; owari = 0; if (stow) stow.shut = Math.min(stow.shut, Math.max(t, stow.at + IN)); if (mv.k === "bow") mv.at = Math.min(mv.at, t - 2.1); }
      if (!v?.raw) { if (cur) { cur.done = true; } } else if (cur) while (step < cur.list.length && due(cur.list[step][0], v)) { const [, k, a, m] = cur.list[step++]; show(k, a, m); }
      if (cur?.done) { while (step < cur.list.length) { const [, k, a, m] = cur.list[step++]; if (step === cur.list.length) show(k, a, m); } if (dev !== "face" && t - Math.max(devAt, dev === "beat" && pulse < 1e8 ? pulse : 0) > stay(dev)) show("face", "smile"); cur = null; }
      if (!cur && dev !== "face" && dev !== "pong" && t - devAt > Math.max(6.5, stay(dev) + 2)) show("face", "smile");
      // だれも話さないと、ひとり遊び → うとうと
      quiet = lv > 0.02 || eating >= 0 ? 0 : quiet + dt;
      if (!cur && !o.still && name !== "rally") { if (!mini && quiet > 9 && quiet < 9.2 && dev === "face" && E.hole < 0.5) show("pong"); if (quiet > 16 && dev === "pong") show("face", "sleepy"); if (quiet > 21) { quiet = 3; show("face", "wide"); setTimeout(() => name === "wide" && !cur && show("face", "smile"), 500); } }
      // 登場：目をさます
      if (up >= 0) { const s = t - up, W = [[UP.eye, "sleepy"], [UP.wide, "wide"], [UP.smile, "smile", "nod"]]; while (upStep < 3 && s >= W[upStep][0]) { const w = W[upStep++]; if (!cur) show("face", w[1], w[2]); } if (upStep > 2 && s > 5) up = -1; }
      { // 下に箱が出ているあいだは、蝶ネクタイまで見えるように、上へよける。それでも足りない分だけ、小さくなる
        const on_ = top_ && !G.wide && !mini, k = on_ ? clamp((top_ - 20 - head_) / (278 * G.s), 0.55, 1) : 1;
        lift += ((on_ ? Math.min(0, top_ - 12 - 163 * G.s * k - G.y) : 0) - lift) * f(7); small_ += (k - small_) * f(7);
      }
      // 表情
      const flip = k => (G.wide && name === "away" && (k === "x" || k === "mx") ? -1 : 1); // とぼける顔は、会話と反対へ目をそらす
      for (const k in E0) E[k] += (goal[k] * flip(k) - E[k]) * f(k === "cover" ? 9 : k === "hole" ? 1.5 : 15);
      E.tie += ((dev === "face" || dev === "mimi" ? tie : 0) - E.tie) * f(6);
      if (t > gazeAt) { const at = muki(); gazeTo = at ? [at[0] * 4.5, at[1] * 2.5] : [(Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.6]; gazeAt = t + 0.9 + Math.random() * 2; }
      if (name === "read") gazeTo = [((t * 0.8) % 1) * 9 - 4.5, 0];
      if (dev === "mimi") koeAt(t);
      if (E.lupe > 0.02) { lens = lensAt(t); if (name === "lupe") gazeTo = [Math.sin(t * 6.5) * 1.5, 0]; }
      if (name === "rally" && rally) { ball = ballAt(t); gazeTo = [(ball[0] - yoko) * (G.wide ? 0.2 : 0.26), clamp(ball[1] * 0.3, -3.4, 1.4)]; gazeAt = t + 0.3; }
      yoko = G.wide ? 12 * E.rally * (1 - yoru) : 0; // パソコンのラリー：顔が右へよける
      yoru += ((stow ? 1 : 0) - yoru) * f(8); // 箱の上へ、顔をよける
      if (stow) {
        const e = t - stow.shut;
        if (name === "rally") { ball = stowAt(t); gazeTo = t < stow.at + 0.5 ? [(ball[0] - yoko) * 0.26, clamp(ball[1] * 0.3, -3.4, 1.4)] : stow.b && t > stow.b && e < -0.3 ? [-4.6, 0.6] : [0, 4.2]; gazeAt = t + 0.3; } // 玉を追う → 手もとを見る → 話した師匠をちらっと → また手もとを見て、ふたを閉める
        if (e > 0.5 && name === "rally") show("face", "smile", "nod"); // しまえた
        if (e > 0.95) { stow = rally = null; owari = 0; }
      }
      if (name === "hate") gazeTo = [0.6, -1.2];
      if (name === "mairi") gazeTo = [0, 0];
      if (name === "look") gazeTo = [Math.sin(t * 3.4) * 6.5, 1];
      for (const i of [0, 1]) gaze[i] += (gazeTo[i] - gaze[i]) * f(20);
      if (t > blinkAt) { const k = (t - blinkAt) / 0.17; blink = k < 1 ? Math.sin(k * Math.PI) : 0; if (k >= 1) blinkAt = t + (Math.random() < 0.2 ? 0.08 : 1.8 + Math.random() * 3); } else blink = 0;
      // 体のかわりに、板ごと動く：息・うなずき・かしげる・お辞儀
      const m = t - mv.at, nod = mv.k === "nod" && m < 0.8 ? Math.sin(clamp(m / 0.8) * Math.PI * 2) * 0.2 * (1 - m / 0.9) : 0, tilt = mv.k === "tilt" ? ss(0, 0.3, m) * (1 - ss(1.6, 2.2, m)) * 0.16 : 0;
      // あごを上げる・首をかしげる：その顔のあいだ、そのまま。終わったら、なめらかに戻る
      const pose = k => mv.k === k && name === k && dev === "face";
      chin += ((pose("doya") ? ss(0.25, 0.62, m) + 0.35 * Math.sin(clamp((m - 0.5) / 0.35) * Math.PI) : 0) - chin) * f(14); kashi += ((pose("hate") ? ss(0.1, 0.5, m) * 0.19 + 0.06 * Math.sin(clamp((m - 1.1) / 0.5) * Math.PI) : 0) - kashi) * f(14);
      const bow = mv.k === "bow" ? ss(0.1, 1.0, m) * (1 - ss(2.1, 3.3, m)) : 0, back = mv.k === "bow" ? Math.sin(clamp(m / 0.34) * Math.PI) * 0.16 : 0;
      utsu += ((stow && name === "rally" && gazeTo[1] > 3 ? 1 : 0) - utsu) * f(9); // うつむく
      const pitch = Math.sin(t * 1.1) * 0.03 + utsu * 0.52 + nod - back - chin * 0.24 + bow * 1.16 - soft * 0.05, yaw = Math.sin(t * 0.47) * 0.09 + lens[0] * 0.008 * E.lupe + mix(look ? muki()[0] * (G.wide ? 0.26 : 0.13) : 0, gaze[0] * 0.045, E.rally), roll = Math.sin(t * 0.63) * 0.016 + tilt - chin * 0.05 + kashi;
      const R = mm(rot([0, 0, 1], roll), mm(rot([0, 1, 0], yaw), rot([1, 0, 0], -pitch)));
      // 出てくる・散る・言葉を食べる
      let far = born ? 1 - ss(0, 1.1, t - born) : 0, see = born ? ss(0, 0.5, t - born) : 0, grow = 1, flash = 0;
      if (eating >= 0) {
        const out = ss(0, 0.8, eating); // わっと広がるとき、ドットも人の群れへ散る
        far = eating < T.suck + 0.25 ? out : 1 - ss(T.suck + 0.25, T.land, eating) ** 2.2; see = eating < T.suck + 0.25 ? 1 - ss(0.3, 1.1, eating) : ss(T.suck + 0.25, T.land - 0.1, eating);
        if (eating > T.land) { flash = Math.exp(-(eating - T.land) * 4.5); grow = 1 + 0.1 * Math.exp(-(eating - T.land) * 6) * Math.cos((eating - T.land) * 16); tie = 1; goal.tie = 1; }
        if (eating > T.land + 1.4) ate = -1;
      }
      if (gone) { far = ss(0, 0.9, t - gone) * 0.9; see = 1 - ss(0.1, 0.9, t - gone); if (t - gone > 1) return me.stop(); }
      // 登場：はじめは、一粒の光だけ。大きく近くにいて、引いていく
      const s = up >= 0 ? t - up : 99, wok = s - UP.open;
      let px = 0, py = 0, lit = 0, run = 0;
      if (wok < 0) {
        px = -7 * ss(0.78, 0.92, s) + 14 * ss(1.1, 1.26, s) - 7 * ss(1.44, 1.54, s); py = -2.6 * Math.sin(clamp((s - 1.55) / 0.17) * Math.PI);
        lit = ss(UP.spot, UP.spot + 0.3, s) * (1 - Math.sin(clamp((s - 0.98) / 0.1) * Math.PI)); run = 26 * clamp((s - UP.line) / (UP.open - UP.line)) ** 4;
        grow = mix(2.3, 1, clamp((s - 1.2) / (UP.open - 1.2)) ** 3);
      } else if (wok < 2) { grow = 1 + 0.08 * Math.exp(-wok * 6) * Math.cos(wok * 17); flash = Math.max(flash, 0.5 * Math.exp(-wok * 5)); }
      if (dev === "don") { const h = t - devAt - 0.44; if (h > 0) { grow *= 1 + 0.13 * Math.exp(-h * 7) * Math.cos(h * 26); flash += 0.5 * Math.exp(-h * 9); } } // どん
      if (dev === "beat" && t > pulse) { const p = ((t - pulse + 0.3) % 0.86) / 0.86, k = Math.exp(-(((p - 0.45) / 0.07) ** 2)); grow *= 1 + 0.035 * k; flash += 0.05 * k; } // どくん
      // 明るさ
      const q = layout(dev), pic = PIC[dev], young = clamp((t - devAt - 0.12) / 0.3);
      if (see > 0.01) {
        for (let i = 0; i < q.c.length; i++) { const c = q.c[i]; bmp[i] = pic(c[0], c[1], t); }
        for (let i = 0; i < N; i++) { const k = q.map[i], w = c => c; L[i * 2] = bmp[k] * young + flash * (0.5 + 0.5 * S[i]); L[i * 2 + 1] = k < q.main || q.c[k][2] === 3 ? 1 : q.c[k][2] === 2 ? clamp(bmp[k] * 9) : E.tie; if (E.hole > 0.1 && dev === "face") { const c = q.c[k], d = Math.hypot(c[0] - 9, c[1] + 3) + (S[i] - 0.5) * 3 + Math.sin(t * 31 + c[1]) * 0.7 - E.hole; if (d < 0) L[i * 2 + 1] = 0; else if (d < 2.2) L[i * 2] *= 0.35; } }
        if (wok < 1.4) for (let i = 0; i < N; i++) { const k = q.map[i], c = q.c[k]; if (k >= q.main) continue;
          if (wok < 0) { const y = run ? Math.sin(c[0] * 0.5 + t * 27) * 2.2 * Math.min(1, run / 9) * Math.max(0, 1 - (c[0] / 25) ** 2) : 0, v = fill(Math.hypot(Math.max(0, Math.abs(c[0] - px) - run), c[1] - py - y) - 1.15) * lit; L[i * 2] = v * 1.25; L[i * 2 + 1] = clamp(v * 4); }
          else { L[i * 2] = Math.max(L[i * 2] * ss(0.1, 0.5, wok), 1.15 * Math.exp(-wok * (4.5 + 5 * S[i]))); L[i * 2 + 1] = clamp(17 * (1 - (1 - Math.min(1, wok / 0.24)) ** 3) - Math.abs(c[1]) + 0.5); } }
        gl.bindBuffer(gl.ARRAY_BUFFER, buf[2]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, L);
      }
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const d = DEV[dev], k = ss(0, 0.5, t - devAt), Wd = mix(prev[0] * prev[2], d[0] * d[2], k), Hd = mix(prev[1] * prev[2], d[1] * d[2], k), Rd = mix(prev[3] * prev[2], d[3] * d[2], k), sc = (G.s * grow * (0.94 + 0.06 * see) * (1 - 0.13 * bow)) * small_;
      const cam = u => { gl.uniform4f(u.uV, G.w, G.h, G.r, t); gl.uniform4f(u.uO, G.mid, G.y + lift + Math.sin(t * 0.9) * 4 * G.s, sc, 760); gl.uniformMatrix3fv(u.uM, false, R); gl.uniform3f(u.uPv, 0, Hd * 0.5 * clamp(bow * 3), 0); };
      if (see > 0.01) {
        gl.useProgram(P.plate.p); cam(P.plate.u); gl.uniform4f(P.plate.u.uB, Wd + 16, Hd + 16, Rd + 8, 1); gl.uniform4f(P.plate.u.uC, see * (1 - far) ** 2 * (wok < 0 ? 0 : ss(0, 0.14, wok)), soft + flash, 0, 0);
        gl.bindVertexArray(vaoP); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.useProgram(P.dot.p); const u = P.dot.u; cam(u); gl.uniform4f(u.uK, t - devAt, prev[2], d[2], far); gl.uniform4f(u.uC, see, 0, 0, 0); gl.uniform1f(u.uMir, 0);
        gl.bindVertexArray(vaoD); gl.drawArrays(gl.POINTS, 0, N);
      }
      if (eating > T.words && eating < T.land + 0.1) {
        gl.useProgram(P.word.p); const u = P.word.u; cam(u); gl.uniform1f(u.uNow, eating); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u.uT, 0);
        gl.bindVertexArray(vaoW); let n = 0; while (n < NW && TIMES[n] < eating) n++;
        if (n) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      }
      gl.bindVertexArray(null);
    }
    const me = {
      T, UP,
      // tie … 蝶ネクタイをつけて出る　small … すみに小さく（ほかの人の写しが立っているとき）
      // first … はじめての登場。一粒の光から（UP）
      wake({ tie: bowtie = 0, small = false, first = false } = {}) { if (!ok) return; on = true; mini = small; gone = 0; ate = -1; tie = bowtie; cur = null; rally = stow = null; owari = lift = top_ = 0; small_ = 1; quiet = 0; size_(); put("face", true); E = { ...E0, l: 0.09, r: 0.09, mw: 2 }; show("face", small ? "smile" : "sleepy"); born = clock(); was = born; up = first ? born : -1; upStep = 0; if (first) { born -= 9; show("face", "calm"); E.l = E.r = 0.09; } cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); if (!small && !first) { setTimeout(() => on && !cur && show("face", "wide"), 1250); setTimeout(() => on && !cur && show("face", "smile"), 1800); } },
      eat(heads) { if (!on) return false; flood(heads); ate = clock(); show("face", "calm"); return true; },
      // 登場を急ぐ：板が開くところへ
      rise() { if (up < 0 || clock() - up > UP.open - 0.25) return false; up = clock() - UP.open; return true; },
      // 言葉を読み込むところを飛ばして、吸いこむところへ
      hurry() { if (ate < 0 || clock() - ate > T.suck - 0.05) return false; ate = clock() - T.suck; return true; },
      // だれかが話した：そちらを見る（左 師匠・右 自分。パソコンでの向きは muki）
      hear(side) {
        look = side; gazeAt = 0; quiet = 0;
        if (stow) { if (side && !stow.b) { stow.b = clock(); stow.shut = Math.max(stow.b + 1.05, stow.at + IN + 0.25); } } // しまい始めた次の一言で、ふたを閉める
        else if (owari && rally && side && up < 0) { const now = clock(), b = rally.at < 0 ? from_(side[0] > 0) : ballAt(now); stow = { at: now, from: b[0], y: b[1], x: 0, shut: 1e9 }; if (name !== "rally") show("face", "rally"); }
        else if (rally && side && up < 0) { const mine = side[0] > 0; ball = rally.at < 0 ? from_(mine) : ballAt(clock()); rally = { from: ball[0], y: ball[1], mine, at: clock() }; if (name !== "rally") show("face", "rally"); }
        else if (dev === "pong") show("face", "smile");
      },
      // 言い合いを見る（案内が話すまで）
      rally() { if (on) { rally = { from: 0, y: 5, at: -9 }; stow = null; owari = 0; } },
      // 次の一言から、玉をしまい始める
      shimau() { if (on && rally) owari = 1; },
      // 下に出た箱に、蝶ネクタイが隠れないよう、上へよける（y … 箱の上のふち。0 で戻る　head … 上のボタンの下のふち）
      above(y, head = 0) { top_ = y; head_ = head; },
      show,
      leave() { if (on && !gone) gone = clock(); },
      stop() { on = false; gone = 0; cancelAnimationFrame(raf); if (tex) { gl.deleteTexture(tex); tex = null; } cv.width = cv.height = 1; G = null; },
      resize() { if (on) size_(); },
      draw,
      get on() { return on; },
      get small() { return on && mini && !gone; },
      get dev() { return dev; },
    };
    addEventListener("resize", me.resize);
    return me;
  };
  // 字を声に合わせて出す台詞か
  make.words = raw => (ACT.find(a => raw.slice(2).startsWith(a[0])) || []).slice(1).some(x => typeof x[0] === "string");
  return make;
})();
