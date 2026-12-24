# Sky Lady の流れ（三部の曲）の MIDI

`tools/beat/skylady_flow.py` で書き出したもの。99BPM・4/4・16小節で、頭に戻るとそのままつながる。

| ファイル | 中身 |
| --- | --- |
| `skylady-flow_all.mid` | 全部入り（ローズ・ベース・太鼓の3トラック） |
| `skylady-flow_rhodes.mid` | ローズ（エレピ）。2拍ずつ変わる和音。いちばん上の音が少しずつ動く |
| `skylady-flow_bass.mid` | ベース |
| `skylady-flow_drums.mid` | 太鼓。GM の並び（36 キック・38 スネア・42 閉じたハイハット・46 開いたハイハット） |
| `skylady-flow_full.mid` | 全部入り＋節の候補4つ（7トラック） |
| `skylady-flow_tones.mid` | 全部入り＋節 A2 を音色6つで（ビブラフォン・ジャズギター・フルート・テナーサックス・エレピ・ミュートトランペット）。Studio One は楽器の番号で音色を選ぶ |
| `skylady-flow_melody.mid` | 節（メロディ）の候補4つ（A2 nitoka の「てっ、てれって…」のリズム・A 16分で刻む・B ゆったり歌う・C 呼びかけと間）。5小節目から。1つずつ鳴らして選ぶ |

形：1〜4小節はローズとハイハットだけ、5〜16小節は全部、16小節目の終わりにスネアのつなぎ。
タイミングのはね（裏の16分を少し後ろ）と、強さのゆれは、もう入れてある。

## Studio One 5 で鳴らす（はじめての人向け）

### 1. ソングを作る
- 「新規ソング」の画面で「空のソング」を選ぶ
- ソングタイトル：`skylady-flow`（最初から入っている名前は、書き出したファイルの名前にも残るので変えておく）
- テンポ：`99`、拍子：`4 / 4`、サンプルレート：`44.1 kHz` のまま → OK

### 2. MIDI を入れる
- `skylady-flow_all.mid` をパソコンに保存する（ダウンロード：https://raw.githubusercontent.com/xnitokax/blind-spot/main/%E7%B4%A0%E6%9D%90/%E6%9B%B2/skylady-flow/skylady-flow_all.mid ）
- エクスプローラーから、Studio One の真ん中の何もない黒いところへドラッグする
- トラックが3本（Rhodes・Bass・Drums）できる。音源がのっていれば、スペースキーで鳴る

### 3. 音源をのせる（鳴らないとき・音を変えたいとき）
- 右上の「参照」（または F5）で右側にブラウザを出し、「インストゥルメント」のタブを開く
- 上の検索に言葉を入れて、出てきたものをトラックの上へドラッグする
  - Rhodes のトラック：`Electric Piano` や `E-Piano`（Presence XT の中にある）
  - Bass のトラック：`Bass`（指で弾くエレキベースが合う）
  - Drums のトラック：`Drum` で、Presence XT のドラムキット（MIDI の並びがそのまま合う）。Impact XT のキットは並びが違うことがある
- 鳴らしながら、好きな音に入れかえて大丈夫

### 4. 書き出す
- 上の「ソング」メニュー →「ミックスダウンをエクスポート」
- 範囲は 1小節目の頭 〜 17小節目の頭（16小節ぶん。頭に戻るとつながる）
- 形式は MP3（または WAV）→ OK
- できたファイルをチャットに送ってもらえれば、ゲームの曲として入れる

## 仕上げ（ステム → ゲームの mp3）

1. Studio One で `skylady-flow_tones.mid` を開く（「General MIDI サウンドを読み込みますか？」は「はい」）。太鼓に TM Jazz Kit 1 をのせる
2. ソング → ステムをエクスポート（Ctrl+Shift+E）：ソースは「トラック」、範囲は「ソングスタート/エンドマーカー間」、Wave
3. 書き出した WAV を1つのフォルダに入れ、ファイル名を「なんでも - Rhodes.wav」「- Bass.wav」「- Drums.wav」「- Tone mute.wav」のようにする
4. 本物の Rhodes を重ねるなら：`RHODES_STEM="そのフォルダ/x - Rhodes2.wav" python3 -I tools/beat/skylady_flow.py <jRhodes3c の sfz のフォルダ>`
5. `npm i @breezystack/lamejs` したフォルダで `node tools/beat/finish.mjs <WAV のフォルダ> <出力フォルダ>` → `skylady-<音色>.mp3` ができる。`docs/bgm/` に置く
