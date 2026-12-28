// 二部の試作④（見回り）が解けるか。いちばん短い手順と、「待たずに最短で走る」と見つかるかを確かめる。node tools/nibu-test.mjs
import fs from "node:fs";
import vm from "node:vm";
const c = {};
vm.createContext(c);
vm.runInContext(fs.readFileSync("docs/js/nibu-mawari.js", "utf8").split("\nNIBU.push(")[0] + "\nthis.M = MAWARI;", c);
const M = c.M;
M.LV.forEach((L, k) => {
  const a = M.solve(k), s = M.begin(k), p = M.path(L, [s.x, s.y], M.find(L, "G"));
  let q = s, got = 0;
  for (const n of p) { const d = n[0] > q.x ? "E" : n[0] < q.x ? "W" : n[1] > q.y ? "S" : "N"; q = M.step(q, d); if (q.seen) break; got++; }
  let ok = 0, seed = 5;
  const N = 3000;
  for (let i = 0; i < N; i++) { let s = M.begin(k); for (let j = 0; j < 60; j++) { seed = (seed * 16807) % 2147483647; const o = M.step(s, "NESWNESW."[seed % 9]); if (o.hit) continue; if (o.seen) break; if (o.goal) { ok++; break; } s = o; } }
  console.log(`${L.name}：最短 ${a ? a.length : "解けない"}手 ${a}／まっすぐ走ると ${got === p.length ? "通れてしまう" : got + 1 + "手目で見つかる"}（道のり ${p.length}）／でたらめで通る ${(ok / N * 100).toFixed(1)}%`);
});
