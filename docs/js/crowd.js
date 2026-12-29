// =========================================================
//  crowd：1億2千万人の写し。ふだんは、頭と肩だけの形が奥まで並ぶ。「わっ」と広がる間だけ、一人ずつちがう人になる
//    （2026/12/29 nitoka「人に個性持たせるのむずいかな？あと、線とかなの勿体無い！先進的な感じがいいなあ。」
//      「わって広がった後、元のデフォルメされた形に戻した方がいいかもね。」）
//    人は、前もって一枚の絵に焼いてある（3d/hitobito.webp。作り方は tools/3d/hitobito.py → hitobito.mjs）。ここでは並べて、光を当てるだけ
//    色で、人を分けない（同じ日 nitoka「人種の色みたいかも？」）。全員に、同じ白い光とオレンジの光が当たる。ちがうのは、年・体つき・髪・服・しぐさ
//    使い方：const c = CrowdGL(canvas, 名札の箱); c.lay(); c.draw(時刻, { lv 灯り具合, gap 予測の外か, red 赤いか, a 人になる波, b 元に戻る波 })　WebGL2 が無ければ null（koe.js の前の描き方になる）
// =========================================================
var CrowdGL = (() => {
  // その人の記録。並びは hitobito.py の PEOPLE と同じ（中身は Claude の叩き台）
  const WHO = [
    ["検索", "月曜　なくす方法"], ["次の一言", "「確認します」"], ["検索", "孫　喜ぶ　スタンプ"], ["次の一言", "「なんで？」"],
    ["買った物", "ダイエットの本　3冊目"], ["口ぐせ", "「いい天気ねえ」"], ["検索", "鴨居　頭　ぶつけた"], ["しおり", "いつも12ページで止まる"],
    ["口ぐせ", "「見て覚えろ」"], ["検索", "肩こり　すぐ治す"], ["次の一言", "「見て見て」"], ["次の一言", "「怒ってない」"],
    ["検索", "謝り方　ていねい"], ["下書き", "送れなかった 41件"], ["次の一言", "「いま向かってる」（まだ家）"], ["口ぐせ", "「大丈夫です」"],
    ["検索", "めがね　どこ"], ["検索", "既読　返事　こない"], ["検索", "指輪　返品"], ["次の一言", "「昔はね」"],
    ["次の一言", "「折り返します」"], ["検索", "敬語　これで合ってる"], ["検索", "身長　まだ伸びる"], ["口ぐせ", "「逆に」"],
    ["次の一言", "「種はありません」"], ["検索", "さっきの人　名前"], ["口ぐせ", "「運動はしてる」"], ["次の一言", "「起きてたよ」（寝てた）"],
    ["検索", "猫　飼う　口実"], ["次の一言", "「まだ眠くない」"], ["買った物", "花　1本"], ["検索", "文字　大きくする"],
  ];
  // 絵の中で、その人がいる所（左・右・頭のてっぺん）。余白を描かないぶん、軽くなる。人の絵を焼き直したら、ここも測り直す
  const BOX = [0.23,0.79,0.79,0.27,0.75,0.75,0.23,0.75,0.69,0.3,0.69,0.55,0.15,0.79,0.76,0.32,0.75,0.62,0.16,0.84,0.93,0.29,0.73,0.66,0.26,0.78,0.78,0.21,0.8,0.84,0.11,0.75,0.62,0.21,0.78,0.71,0.21,0.77,0.8,0.29,0.75,0.67,0.2,0.78,0.73,0.26,0.72,0.7,0.21,0.79,0.81,0.32,0.73,0.6,0.19,0.81,0.83,0.28,0.74,0.65,0.21,0.8,0.8,0.24,0.73,0.79,0.22,0.78,0.69,0.31,0.75,0.68,0.22,0.77,0.77,0.11,0.74,0.61,0.13,0.82,0.85,0.18,0.75,0.74,0.21,0.8,0.87,0.33,0.71,0.54,0.24,0.78,0.74,0.29,0.75,0.67];
  const COLS = 8, ROWS = 4, ASPECT = 320 / 208;
  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aQ;
  layout(location=1) in vec4 aP; // 横・奥・だれ・ばらつき
  layout(location=2) in vec4 aR; // 向き（±1）・ゆれの速さ・予測の外・背
  uniform vec4 uV;  // 幅・高さ・まんなか・画面の粗さ
  uniform vec4 uG;  // 地平線・手前の深さ・手前の人の高さ・横の間
  uniform vec4 uS;  // 時刻・灯り具合・予測の外・横の動き
  uniform vec3 uB[32];
  uniform vec2 uW;  // 人になる波・元に戻る波（手前から、どこまで届いたか）
  out vec2 vQ; out vec2 vC; flat out vec4 vI; flat out vec4 vJ; out float vPar;
  void main() {
    float z = aP.y, k = 1.0 / z, tall = uG.z * k * aR.w;
    float x = uV.z + (aP.x * uG.w + uS.w * 26.0) * k;
    float d = length(vec2((uV.z + aP.x * uG.w * k - uV.z) / uV.x, max(0.0, 1.0 - k) * 1.1)); // 手前のまんなかから、灯っていく
    float lit = clamp((uW.x - d) * 5.0 + 0.4, 0.0, 1.0) * (1.0 - clamp((uW.y - d) * 5.0 + 0.4, 0.0, 1.0));
    vec2 size = vec2(tall / ${ASPECT.toFixed(5)}, tall);
    vec3 bx = uB[int(aP.z + 0.5)];
    vec2 e = vec2(mix(bx.x, bx.y, aQ.x), aQ.y * bx.z); // 絵の中の場所
    if (aR.x < 0.0) e.x = 1.0 - e.x;
    vec2 p = vec2(x + (e.x - 0.5) * size.x, uG.x + uG.y * k - e.y * size.y);
    if (lit < 0.02 || p.x != p.x) p = vec2(-9.0);
    gl_Position = vec4(p.x / uV.x * 2.0 - 1.0, 1.0 - p.y / uV.y * 2.0, 0.0, 1.0);
    vQ = vec2(e.x, 1.0 - e.y);
    vC = vec2(mod(aP.z, ${COLS}.0), floor(aP.z / ${COLS}.0));
    vI = vec4(k, lit, aP.w, 0.0);
    vJ = vec4(aR.x, aR.y, tall * uV.w, d);
    vPar = uS.w * 0.9 + sin(uS.x * 0.5 * aR.y + aP.w) * 0.55 + (x - uV.z) / uV.x * 0.8;
  }`;
  const FS = `#version 300 es
  precision highp float;
  in vec2 vQ; in vec2 vC; flat in vec4 vI; flat in vec4 vJ; in float vPar;
  uniform sampler2D uT; uniform vec4 uS; uniform float uRed;
  out vec4 o;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec2 at(vec2 q, float part) { return vec2((vC.x + clamp(q.x, 0.004, 0.996)) / ${COLS}.0, (part * ${ROWS}.0 + vC.y + clamp(q.y, 0.003, 0.997)) / ${ROWS * 3}.0); }
  void main() {
    vec2 q = vQ;
    if (vJ.x < 0.0) q.x = 1.0 - q.x;
    // 奥行きの分だけ、ずらす（見る場所が動くと、体が回りこんで見える）
    float z = texture(uT, at(q, 0.0)).b - 0.5;
    q.x += z * vPar * vJ.x * 0.05;
    float a = texture(uT, at(q, 1.0)).r;
    if (a < 0.12) discard;
    vec3 t = texture(uT, at(q, 0.0)).rgb;
    float g = texture(uT, at(q, 2.0)).r;
    a = smoothstep(0.12, 0.72, a);
    vec3 n = vec3(t.xy * 2.0 - 1.0, 0.0);
    n.x *= vJ.x;
    n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
    float k = vI.x, lit = vI.y, T = uS.x, big = smoothstep(9.0, 46.0, vJ.z);
    // 光：どの人にも同じ。体は暗いまま、右うしろのオレンジと左上の白が、輪郭に回りこむ
    vec3 deep = mix(vec3(0.62, 0.17, 0.02), vec3(0.5, 0.02, 0.02), uRed), orange = mix(vec3(1.0, 0.47, 0.13), vec3(1.0, 0.2, 0.14), uRed), white = mix(vec3(1.0, 0.95, 0.89), vec3(1.0, 0.74, 0.69), uRed);
    float ang = 0.5 * sin(T * 0.23);
    float key = max(dot(n, normalize(vec3(-0.72, 0.62, 0.3))), 0.0);
    float rim = max(dot(n, normalize(vec3(0.95 * cos(ang), 0.25 + 0.5 * sin(ang), -0.12))), 0.0);
    float edge = 1.0 - n.z;
    // 息をするような明るさ：輪郭の光だけが、一人ずつちがう間でゆれる
    float br = 0.5 + 0.5 * sin(T * vJ.y + vI.z);
    float cloth = 0.3 + 0.9 * g; // 服の柄・髪・持ち物の濃さ
    float L = pow(key, 3.2) * 0.62 * cloth + pow(rim, 3.0) * (0.62 + 0.5 * br) * (0.6 + 0.4 * cloth) + pow(edge, 3.4) * (0.5 + 0.55 * br) + 0.2 * g * (0.3 + 0.7 * max(dot(n, normalize(vec3(-0.4, 0.5, 0.75))), 0.0));
    // 遠くは、光の粒に溶けていく
    L = mix((0.2 + 0.46 * br * br) * (0.6 + 0.5 * g), L * 1.12, big);
    L *= mix(0.62, 1.0, pow(k, 0.5));
    // 灯るとき：足もとから、光の粒が集まって体になる
    vec2 fine = vec2(vJ.z / ${ASPECT.toFixed(5)}, vJ.z) / 3.7, cell = floor(q * fine), in_ = fract(q * fine) - 0.5;
    float r = h(cell + vI.z) * 0.5 + (1.0 - vQ.y) * 0.5, e = lit * 1.25 - r, dotty = 1.0 - smoothstep(0.3, 0.46, length(in_));
    float seen = smoothstep(0.0, 0.03, e), solid = smoothstep(0.03, 0.24, e);
    seen *= mix(dotty, 1.0, solid);
    L += (1.0 - solid) * seen * (0.35 + 0.5 * h(cell + 3.0)) * big;
    // 下の端：粒になって、床へほどける
    float loose = smoothstep(0.66, 0.98, vQ.y), keep = h(cell + 7.0);
    float gone = smoothstep(loose - 0.08, loose + 0.02, keep);
    a *= mix(1.0, gone * mix(1.0, dotty, smoothstep(0.0, 0.25, loose)), big);
    L *= mix(1.0, 1.0 - 0.72 * loose, big);
    // 体の内側は、細かい光の粒。明るい輪郭だけが、つながって光る
    L *= mix(1.0, mix(0.5 + 0.95 * dotty, 1.0, smoothstep(0.34, 0.7, L)), big * smoothstep(60.0, 150.0, vJ.z));
    // ひと続きの色：黒 → 深いオレンジ → オレンジ → 白
    vec3 c = deep * smoothstep(0.0, 0.3, L) * 0.55 + (orange - deep * 0.55) * smoothstep(0.16, 0.62, L) + (white - orange) * smoothstep(0.55, 1.05, L);
    c += vec3(0.020, 0.013, 0.010);
    a *= mix(smoothstep(0.0, 0.6, lit), seen, big);
    o = vec4(min(c, vec3(1.0)) * a, a);
  }`;
  // ふだんの形：頭と肩だけ。並びも形も、前の線の絵と同じで、線のかわりに光の粒で描く
  const VI = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aQ;
  layout(location=1) in vec4 aP; // 横・下の端・大きさ・奥行き（手前が1）
  layout(location=2) in vec4 aR; // 手前のまんなかからの遠さ・ばらつき・ゆれの速さ・予測の外
  uniform vec4 uV, uS; uniform vec2 uW;
  out vec2 vQ; flat out vec4 vI; flat out float vS;
  void main() {
    float d = aR.x, real = clamp((uW.x - d) * 5.0 + 0.4, 0.0, 1.0) * (1.0 - clamp((uW.y - d) * 5.0 + 0.4, 0.0, 1.0));
    float lit = clamp((uS.y * 1.75 - d) * 5.0 + 0.4, 0.0, 1.0) * (1.0 - real);
    vec2 p = vec2(aP.x + (aQ.x - 0.5) * aP.z * 0.86, aP.y - aQ.y * aP.z);
    if (lit < 0.02 || aR.w * uS.z > 0.5) p = vec2(-9.0);
    gl_Position = vec4(p.x / uV.x * 2.0 - 1.0, 1.0 - p.y / uV.y * 2.0, 0.0, 1.0);
    vQ = vec2((aQ.x - 0.5) * 0.86, 1.0 - aQ.y);
    vI = vec4(aP.w, lit, aR.y, aR.z);
    vS = aP.z * uV.w;
  }`;
  const FI = `#version 300 es
  precision highp float;
  in vec2 vQ; flat in vec4 vI; flat in float vS;
  uniform vec4 uS; uniform float uRed; out vec4 o;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    float v = vQ.y, k = vI.x, lit = vI.y, px = 1.0 / vS;
    vec2 hd = vec2(vQ.x / 0.17, (v - 0.21) / 0.21);
    float w = v < 0.47 ? 0.07 : 0.4 * min(1.0, sqrt(clamp((v - 0.47) * 4.6, 0.0, 1.0)) * 0.72 + 0.28);
    float head = (1.0 - length(hd)) * 0.17, body = v < 0.36 ? -1.0 : w - abs(vQ.x), in_ = max(head, body);
    if (in_ < -px) discard;
    float a = smoothstep(-px, px, in_);
    // 丸み：右うしろから回りこむ光と、上からの光
    vec3 n = head > 0.0 ? vec3(hd.x, -hd.y, sqrt(max(0.0, 1.0 - dot(hd, hd)))) : vec3(vQ.x / w * 0.96, 0.25 + 0.6 * smoothstep(0.62, 0.47, v), 0.0);
    if (head <= 0.0) n.z = sqrt(max(0.02, 1.0 - n.x * n.x));
    n = normalize(n);
    float sh = 0.52 + 0.5 * pow(max(dot(n, normalize(vec3(0.8, 0.42, 0.25))), 0.0), 1.5) + 0.22 * max(dot(n, normalize(vec3(-0.6, 0.7, 0.4))), 0.0);
    float tw = lit * (0.34 + 0.66 * k) * (0.66 + 0.34 * sin(uS.x * vI.w + vI.z)) + lit * 0.04;
    // 光の粒：大きい人ほど、粒が見える
    vec2 g = vQ * vS / 3.9, c0 = floor(g);
    float dot_ = 1.0 - smoothstep(0.3, 0.5, length(fract(g) - 0.5)), big = smoothstep(14.0, 40.0, vS);
    float mesh = mix(1.0, 0.3 + 1.0 * dot_, big);
    float born = mix(1.0, step(h(c0 + vI.z), lit * 1.1), big);
    // 色は、全員おなじオレンジ。濃淡で肌の色に見えないように、うすい色・茶色にはしない
    vec3 c = mix(mix(vec3(0.95, 0.33, 0.05), vec3(1.0, 0.56, 0.2), smoothstep(0.6, 1.05, sh)), mix(vec3(0.8, 0.06, 0.05), vec3(1.0, 0.3, 0.24), smoothstep(0.6, 1.05, sh)), uRed);
    c = mix(c, mix(vec3(1.0, 0.9, 0.78), vec3(1.0, 0.7, 0.64), uRed), smoothstep(0.98, 1.2, sh) * 0.75);
    float back = a * smoothstep(0.0, 0.5, lit) * big * born; // うしろの人は、透けない
    o = vec4(c * a * min(1.0, tw * sh * 1.25) * mesh * born, back);
  }`;
  // 立ちのぼる、光の粒
  const VP = `#version 300 es
  precision highp float;
  layout(location=0) in vec4 aP;
  uniform vec4 uV, uG, uS; uniform vec2 uW; out float vA;
  void main() {
    float k = 1.0 / aP.y, t = fract(uS.x * (0.03 + 0.05 * aP.w) + aP.z);
    float x = uV.z + (aP.x * uG.w + uS.w * 26.0 + sin(uS.x * 0.4 + aP.z * 40.0) * 9.0) * k, y = uG.x + uG.y * k - t * uG.z * 1.25 * k;
    float d = length(vec2((x - uV.z) / uV.x, max(0.0, 1.0 - k) * 1.1)), lit = clamp((uW.x - d) * 5.0 + 0.4, 0.0, 1.0) * (1.0 - clamp((uW.y - d) * 5.0 + 0.4, 0.0, 1.0));
    gl_Position = vec4(x / uV.x * 2.0 - 1.0, 1.0 - y / uV.y * 2.0, 0.0, 1.0);
    gl_PointSize = max(1.0, (1.1 + 1.5 * aP.w) * uV.w * sqrt(k));
    vA = lit * sin(t * 3.14159) * (0.25 + 0.6 * k);
  }`;
  const FP = `#version 300 es
  precision mediump float; in float vA; uniform float uRed; out vec4 o;
  void main() { float r = length(gl_PointCoord - 0.5); o = vec4(mix(vec3(1.0, 0.6, 0.3), vec3(1.0, 0.3, 0.25), uRed) * vA * smoothstep(0.5, 0.1, r), 0.0); }`;

  return (cv, tags) => {
    const gl = cv.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) return null;
    const build = (v, f) => {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
      gl.linkProgram(p);
      const u = {};
      for (const n of ["uV", "uG", "uS", "uW", "uT", "uRed", "uB"]) u[n] = gl.getUniformLocation(p, n);
      return { p, u };
    };
    let men, dust, icon, tex, vao, vao2, vao3, bufs, n = 0, n3 = 0, ready = false, G = null, list = [], pic = null;
    const N2 = 260;
    function setup() {
      men = build(VS, FS); dust = build(VP, FP); icon = build(VI, FI);
      bufs = [0, 1, 2, 3].map(() => gl.createBuffer());
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs[0]);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      [vao, vao3] = [1, 3].map(k => {
        const v = gl.createVertexArray();
        gl.bindVertexArray(v);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs[0]);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs[k]);
        for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); }
        return v;
      });
      vao2 = gl.createVertexArray();
      gl.bindVertexArray(vao2);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs[2]);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      tex = gl.createTexture();
      if (pic) upload();
    }
    function upload() {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pic);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 5);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      ready = true;
    }
    try { setup(); } catch (e) { console.warn("crowd", e.message); return null; }
    cv.addEventListener("webglcontextlost", e => { e.preventDefault(); ready = false; });
    cv.addEventListener("webglcontextrestored", () => { try { setup(); me.lay(); } catch { ready = false; } });
    const img = new Image();
    img.onload = () => { pic = img; if (!gl.isContextLost()) upload(); };
    const rnd = s => { const x = Math.sin(s * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); }; // いつも同じ並びになる、ばらばらの数
    const me = {
      load() { if (!img.src) img.src = "3d/hitobito.webp?v=2"; else if (pic && !ready && !gl.isContextLost()) upload(); },
      free() { if (!ready) return; ready = false; gl.deleteTexture(tex); tex = gl.createTexture(); cv.width = cv.height = 1; }, // 使わない間は、絵のメモリを手放す
      lay() {
        const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight, wide = innerWidth >= 900, r = Math.min(devicePixelRatio || 1, 2);
        cv.width = w * r; cv.height = h * r;
        const hz = h * (wide ? 0.3 : 0.17), low = h * (wide ? 1.12 : 0.64), mid = w * (wide ? 0.72 : 0.5), man = Math.min((low - hz) * (wide ? 0.5 : 0.5), wide ? 380 : 230), step = man * 0.5;
        G = { w, h, r, mid, hz, deep: low - hz, man, step };
        list = [];
        const out = [];
        for (let i = 0, z = wide ? 1 : 0.6; i < 62; i++, z *= 1.012, z += z < 1 ? 0.19 : 0.24) list.push(z); // スマホは、会話の箱が消えている間だけ、手前にもう2列（画面の下まで人で埋まる）
        const rows = list; list = [];
        let id = 0;
        rows.forEach((z, i) => {
          const m = Math.ceil((Math.max(mid, w - mid) * z) / step) + 1;
          for (let u = -m; u <= m; u++) {
            const q = i * 131 + u * 17, x = u + (i % 2) * 0.5 + (rnd(q) - 0.5) * 0.1, px = mid + (x * step) / z;
            if (px < -man * 0.4 / z || px > w + man * 0.4 / z) continue;
            list.push({ x, z, who: 0, p: rnd(q + 1) * 6.28, f: rnd(q + 2) < 0.5 ? -1 : 1, v: 0.5 + rnd(q + 3) * 1.1, t: 0.96 + rnd(q + 4) * 0.08, i, u });
          }
        });
        // 手前から順に、近くに同じ人が立たないように割りふる
        let bag = [];
        const row = {};
        for (const m of list) {
          const near = [row[`${m.i}|${m.u - 1}`], row[`${m.i}|${m.u - 2}`], row[`${m.i}|${m.u - 3}`], row[`${m.i - 1}|${m.u}`], row[`${m.i - 1}|${m.u - 1}`], row[`${m.i - 1}|${m.u + 1}`], row[`${m.i - 2}|${m.u}`]];
          if (bag.length < 9) bag = bag.concat(WHO.map((_, k) => k).sort((a, b) => rnd(a + id * 3.1) - rnd(b + id * 3.1)));
          let j = bag.findIndex(k => !near.includes(k));
          if (j < 0) j = 0;
          m.who = row[`${m.i}|${m.u}`] = bag.splice(j, 1)[0];
          id++;
        }
        list.sort((a, b) => b.z - a.z);
        for (const m of list) out.push(m.x, m.z, m.who, m.p, m.f, m.v, 0, m.t);
        n = list.length;
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs[1]);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
        // ふだんの形の並び（前の線の絵と同じ式）
        const ic = [], low3 = h * (wide ? 1.02 : 0.6);
        for (let i = 0; i < 27; i++) {
          const k = (i / 26) ** 2.3, s = 2.2 + (wide ? 62 : 44) * k, y = hz + (low3 - hz) * k, st = s * 1.55, off = ((i % 2) * st) / 2;
          for (let u = -Math.ceil(w / st); u <= Math.ceil(w / st); u++) {
            const px = mid + u * st + off;
            if (px < -s || px > w + s) continue;
            ic.push(px, y, s, k, Math.hypot((px - mid) / w, (1 - k) * 1.1), Math.random() * 6.3, 0.4 + Math.random() * 1.4, i === 23 && u === 0 ? 1 : 0);
          }
        }
        n3 = ic.length / 8;
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs[3]);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ic), gl.STATIC_DRAW);
        const d = [];
        for (let i = 0; i < N2; i++) { const z = (wide ? 1 : 0.6) + rnd(i) ** 2 * 7; d.push(((rnd(i + 0.3) * w - mid) * z) / step, z, rnd(i + 0.6), rnd(i + 0.9)); }
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs[2]);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
        me.wipe(1);
      },
      draw(t, { lv, gap, red, a = -1, b = -1 }) {
        if (!G) return;
        gl.viewport(0, 0, cv.width, cv.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const pan = Math.sin(t * 0.17), real = ready && a > 0 && b < 1.75;
        if (!ready) a = b = -1; // 絵がまだ届いていないときは、ふだんの形のまま広がる
        for (const [g, v, k] of [[icon, vao3, n3], ...(real ? [[men, vao, n], [dust, vao2, 0]] : [])]) {
          gl.useProgram(g.p);
          gl.bindVertexArray(v);
          gl.uniform4f(g.u.uV, G.w, G.h, G.mid, G.r);
          gl.uniform4f(g.u.uG, G.hz, G.deep, G.man, G.step);
          gl.uniform4f(g.u.uS, t, lv, gap ? 1 : 0, pan);
          gl.uniform2f(g.u.uW, a, b);
          gl.uniform1f(g.u.uRed, red ? 1 : 0);
          if (g === men) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(g.u.uT, 0); gl.uniform3fv(g.u.uB, BOX); }
          if (k) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, k);
          else gl.drawArrays(gl.POINTS, 0, N2);
        }
        if (real && a > 0.7 && b < 0) me.talk(t, pan);
        else if (b >= 0 && me.up?.length) me.wipe();
      },
      // 灯った人の頭の上に、その人の記録が浮かぶ（一度に4つまで）
      talk(t, pan) {
        if (t < (me.next || (me.next = t + 0.05))) return;
        const now = me.up || (me.up = []);
        me.up = now.filter(a => a.el.isConnected);
        if (me.up.length >= 4) { me.next = t + 0.2; return; }
        const wide = innerWidth >= 900, ok = list.filter(m => {
          const k = 1 / m.z, x = G.mid + (m.x * G.step) * k;
          return m.i > (wide ? -1 : 1) && m.i < (wide ? 7 : 8) && x > 40 && x < G.w - 40 && !(me.past || []).includes(m.who);
        });
        const m = ok[Math.random() * ok.length | 0];
        if (!m) { me.past = []; return; }
        const k = 1 / m.z, el = document.createElement("p"), [a, b] = WHO[m.who];
        el.innerHTML = `<small>${a}</small><b>${b}</b>`;
        tags.append(el);
        const W = el.offsetWidth, H = el.offsetHeight, x = Math.max(12, Math.min(G.w - W - 12, G.mid + (m.x * G.step + pan * 26) * k - W / 2)), y = G.hz + G.deep * k - G.man * k * BOX[m.who * 3 + 2] - H - 6;
        if (y < G.hz - 70 || me.up.some(o => Math.abs(o.y - y) < H + 10 && x < o.x + o.w + 10 && o.x < x + W + 10)) { el.remove(); me.next = t + 0.1; return; }
        el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
        me.up.push({ el, x, y, w: W });
        me.past = [...(me.past || []), m.who].slice(-20);
        el.addEventListener("animationend", () => el.remove());
        me.next = t + 0.28 + Math.random() * 0.2;
      },
      wipe(now) { if (now) tags.innerHTML = ""; else for (const { el } of me.up) el.animate([{ opacity: 0 }], { duration: 350, fill: "forwards" }).onfinish = () => el.remove(); me.up = []; me.next = 0; },
      get size() { return n; },
    };
    return me;
  };
})();
