// 試作のページ（trial-test.html・bgm-test.html など）の js・css に ?v=日時 をつける。
// GitHub Pages は10分ほどキャッシュするので、直したのに前のままに聞こえる・見えるのを防ぐ。js・css を変えたら、コミットの前に node tools/bump-test.mjs
import fs from "node:fs";
const v = new Date().toISOString().replace(/\D/g, "").slice(0, 12);
for (const f of ["docs/trial-test.html", "docs/trial-old.html", "docs/bgm-test.html", "docs/voice-test.html", "docs/3d-test.html", "docs/ask-test.html", "docs/sfx-test.html", "docs/text-test.html", "docs/part2-test.html", "docs/annai-voice.html", "docs/nia-voice.html"]) {
  if (!fs.existsSync(f)) continue;
  const s = fs.readFileSync(f, "utf8");
  const t = s.replace(/((?:src|href)="(?!https?:)[^"]+\.(?:js|css))(?:\?v=\d+)?"/g, `$1?v=${v}"`);
  if (t !== s) { fs.writeFileSync(f, t); console.log("v=" + v, f); }
}
