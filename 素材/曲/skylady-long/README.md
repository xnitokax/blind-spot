# 三部の曲「Sky Lady の流れ」長い版（完成版）

2026/12/24 nitoka「いいね！！！！！完成！！！めちゃいい！！ありがとう。」

- ゲームで鳴る音：`docs/bgm/skylady-long.mp3`（約2分55秒・3.3MB。前奏8小節は最初の1回だけ、そのあと64小節を回す）
- 形・節・音量の決まりは `tools/beat/skylady_long.py` の頭のコメントと、CLAUDE.md の BGM の記録

## 作り直すときの手順

1. `python3 -I tools/beat/skylady_long.py` → この `skylady-long.mid` ができる
2. nitoka の PC の Studio One 5 で開く（General MIDI のサウンドを読み込む → はい）
   - Drums のトラックに「TM Jazz Kit 1」をのせる（置換）
   - 音量は MIDI の CC7 で入っている（太鼓の Impact だけは CC7 を聞かない）
3. nitoka が聞いて OK を出してから、ステムをエクスポート（ソース：チャンネル・すべて・ソングスタート/エンドマーカー間）
4. トラックごとに mp3 にして、こちらへ送ってもらう（Rhodes・Lick・Bass・Lead・Vib・Kan・Drums。Drums は Impact St 1〜5 を足したもの）
5. こちらで
   - 本物のローズのステムを作る：`python3 -I tools/beat/skylady_long.py <jRhodes3c の flac のフォルダ> <ステムのフォルダ>`
   - 送ってもらった mp3 を wav にして、頭の 1105 サンプル（mp3 にしたときの遅れ）を切り、`skylady-long - Rhodes.wav` などの名前でステムのフォルダへ
   - `node finish.mjs <ステムのフォルダ> <出力> --loop 66 --straight --name skylady-long --bass -3`（--bass はベースだけを下げる。2026/12/26 nitoka「ベースもうちょい小さめ。」。@breezystack/lamejs のあるフォルダで）
   - 出力の mp3 を ffmpeg で wav にして、最初に |x|≥0.002 になるサンプルから 1105 を引き、44100 で割った秒を `docs/js/bgm.js` の `leadSec` に入れる（ゲームはこれでループの位置を合わせる。今は 0.01039）

## 歌った節を入れる（2026/12/25 nitoka「C　Eで！」）

- 仕上げ（`finish.mjs`）の前に、`ONLY=final python3 tools/beat/hum_after_kan.py <ステムのフォルダ> <出力>` → `<出力>/final/` のステムを使う（層の版も同じ）。下の `split/` の2つもステムのフォルダに入れておく
- 「かん、かん、かん」の後（22〜29・55〜62小節）は nitoka の歌から読んだ節をローズで。キラーフレーズの終わりは「ド・ド♯・ド」
- Studio One の曲と `skylady-long.mid` は、差しかえる前の形のまま

## 終わり方（2026/12/26 nitoka「キラーフレーズのラッパだけ残して終わりにしよう。」）

- `python3 tools/beat/long_ending.py <final のステム> <出力>` → その出力を `node finish.mjs <出力> <書き出し先> --loop 64 --straight --name skylady-long --bass -3`（輪は 64 小節になる）
- 悲しい場面用の、ラッパを抜いた伴奏（2026/12/30 nitoka「ラッパ（リード）の音消せる？」）：`python3 tools/beat/long_ending.py <final のステム> <出力2> --bed` → 上の `finish.mjs` に `--bed <出力2>` を足すと、`skylady-long-bed.mp3` もいっしょにできる（大きさと位置は完成版とぴったり同じ）
- 書き出したあと、`docs/js/bgm.js` の long の `loopSec`（155.15138）と `leadSec`（0.01039）を確かめる
- 層に分けた版は、この終わり方にしていない（66 小節のまま）

## 崩すたびに豪華になる版（層に分けた版）

2026/12/24 nitoka「これさ、一つずつ、Breakしていくごとに、音楽が豪華になっていく仕様にしない？」

- `skylady_long.py` が `split/` に書き出す `skylady-long - Rhodes2 Chords.wav`（和音だけ）と `skylady-long - Rhodes2 Lick.wav`（合いの手だけ）も、ステムのフォルダへ入れる（2026/12/24 nitoka「え、最初にリードがあるんだけど？」。合いの手を一番下の層に入れないため）
- 書き出されるのは base（ローズ・ベース。ベースには倍音を足してある）・kan（かん）・drums・color・lead の5つ。段ごとの base の大きさは `docs/js/bgm.js` の baseGain（2026/12/24 nitoka「なんか、小さいんじゃないかな。ベース。」）
- 上の 5 と同じステムのフォルダで `node finish.mjs <ステムのフォルダ> <出力> --loop 66 --straight --name skylady-long --layers`
- `skylady-long-base.mp3`（ローズ・ベース・かん）・`-drums`・`-color`（ビブラフォン・合いの手）・`-lead`（トランペット）ができる。`docs/bgm/` へ
- `-base.mp3` を ffmpeg で wav にして、最初に |x|≥0.002 になるサンプルから 1105 を引き、44100 で割った秒を `docs/js/bgm.js` の layers の `leadSec` に入れる（今は 0.01812）

## 2026/12/29：クリアな仕上げ
- nitoka「BGMの音割れがひどいです」「元々の音源は、クリアだったと思います」→ `finish.mjs` の「テープの温かさ」（わざと歪ませる処理）を外した。手順は同じ。前の仕上げに戻すときは、最後に `--tape` をつける

## 2026/12/31：入り（はじめの8小節）
- nitoka「BGMの入りの部分を作った方がいいかな。最初の8小説リードなしだったり？だんだん大きくしたり？これは例で、任せるけど。」
- `long_ending.py` の出力（ふつうのと `--bed` の2つ）を、それぞれ `python3 tools/beat/long_intro.py <ステム> <出力>` に通す → `node finish.mjs <出力> <書き出し先> --loop 64 --straight --intro 8 --name skylady-long --bass -3 --bed <伴奏のほうの出力>`
- `docs/js/bgm.js` の long：`introSec` 19.39392・`loopSec` 155.15138・`leadSec` 0.00027（曲の頭の音が変わったので、測り直した）
