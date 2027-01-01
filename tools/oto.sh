#!/usr/bin/env bash
# 音づくりの支度と片づけを、ひとまとめに（くわしくは 音の作り方.md）
#   2027/1/1 nitoka「音楽作る時に毎回作り方調べてるなら、次のためのmd好きに用意して。効率的になる部分があるなら、積極的に作ってみて。」
#
#   tools/oto.sh gakki          楽器の録音を取ってくる（曲・効果音。約2.6GB。もうあれば何もしない）
#   tools/oto.sh py             音の計算に使う python を作る（もうあれば何もしない）
#   tools/oto.sh voice          声のエンジンを立てる（VOICEVOX 50021・AivisSpeech 10101。足りない声も入れる）
#   tools/oto.sh yomi [章]      まだ確かめていない台詞の読みを出す（読まずに次へ進まない）
#   tools/oto.sh koe            読みを確かめたあと：声を作る → 一覧を書く → 新しい声の高低を測る
#   tools/oto.sh hakaru <mp3…>  大きさ・スマホで聞こえるか・割れ・つなぎ目を測る
#   tools/oto.sh python <…>     音の計算用の python で動かす（曲・効果音を作るとき）
#   tools/oto.sh down           声のエンジンを止める（終わったら必ず）
#   tools/oto.sh status         いま何がそろっているか
set -euo pipefail
cd "$(dirname "$0")/.."
VENV="${OTO_VENV:-$HOME/.cache/blind-oto}"; PY="$VENV/bin/python"
VCSL="${VCSL_DIR:-/home/user/sgossner/vcsl}"; SFZ="${SFZ_DIR:-/home/user/sfzinstruments}"
# 使う楽器だけ（全部取ると 10GB を超える）。足したい楽器は、ここに一行足して、もう一度 gakki
KURA=(
  "Idiophones/Struck Idiophones/Vibraphone" "Idiophones/Struck Idiophones/Marimba" "Idiophones/Plucked Idiophones/Kalimba, Tanzania"
  "Idiophones/Friction Idiophones/Wine Glasses" "Idiophones/Struck Idiophones/Tubular Bells 2" "Idiophones/Struck Idiophones/Gong 1"
  "Idiophones/Struck Idiophones/Gong 2" "Idiophones/Struck Idiophones/Hand Chimes" "Idiophones/Struck Idiophones/Slit Drum"
  "Membranophones/Struck Membranophones/Bass Drum 2" "Membranophones/Struck Membranophones/Timpani 1" "Membranophones/Other Membranophones/Ocean Drum"
  "Membranophones/Struck Membranophones/Frame Drum" "Chordophones/Composite Chordophones/Concert Harp" "Electrophones/TX81Z/FM Piano"
  "Aerophones/Lip Aerophones/Didgeridoo" "Idiophones/Struck Idiophones/Suspended Cymbal 1" "Aerophones/Reed Aerophones/Tenor Saxophone/Vibrato"
  "Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato" "Chordophones/Zithers/Upright Piano, Knight/Sustains" "Idiophones/Struck Idiophones/Shaker, Small"
  "Idiophones/Struck Idiophones/Hi-Hat Cymbal" "Membranophones/Struck Membranophones/Snare Drum, Modern 1" "Membranophones/Struck Membranophones/Bass Drum 1"
)
up() { curl -s -m 2 -o /dev/null "http://localhost:$1/version"; }
wait_up() { for _ in $(seq 50); do up "$1" && return 0; sleep 1; done; echo "！ $2 が立ちあがらない（docker logs $3）" >&2; return 1; }

gakki() {
  mkdir -p "$(dirname "$VCSL")" "$SFZ"
  [ -d "$VCSL/.git" ] || git clone -q --filter=blob:none --no-checkout --depth 1 https://github.com/sgossner/vcsl "$VCSL"
  git -C "$VCSL" sparse-checkout set --no-cone "${KURA[@]/%//}"; git -C "$VCSL" checkout -q
  [ -d "$SFZ/jlearman.jrhodes3c/.git" ] || git clone -q --depth 1 https://github.com/sfzinstruments/jlearman.jrhodes3c "$SFZ/jlearman.jrhodes3c"
  [ -d "$SFZ/karoryfer.meatbass/.git" ] || git clone -q --depth 1 https://github.com/sfzinstruments/karoryfer.meatbass "$SFZ/karoryfer.meatbass"
  du -sh "$VCSL" "$SFZ"/* | cat
}
py() {
  if ! "$PY" -c "import numpy, scipy, soundfile, mido, pyworld, numba, pyloudnorm" 2>/dev/null; then
    python3 -m venv "$VENV"; "$VENV/bin/pip" -q install numpy scipy soundfile mido pyworld numba pyloudnorm "setuptools<81"
  fi
  "$PY" -c "import numpy, scipy, pyworld; print('python', '$PY')"
}
voice() {
  docker info >/dev/null 2>&1 || { (dockerd >/tmp/dockerd.log 2>&1 &); for _ in $(seq 20); do docker info >/dev/null 2>&1 && break; sleep 1; done; }
  docker start vv >/dev/null 2>&1 || docker run -d -p 50021:50021 --name vv voicevox/voicevox_engine:cpu-latest >/dev/null
  docker start av >/dev/null 2>&1 || {
    local ca=(); [ -f /root/.ccr/ca-bundle.crt ] && ca=(-v /root/.ccr/ca-bundle.crt:/ca.crt:ro -e SSL_CERT_FILE=/ca.crt -e REQUESTS_CA_BUNDLE=/ca.crt -e CURL_CA_BUNDLE=/ca.crt)
    docker run -d --network host --name av -e HTTPS_PROXY -e NO_PROXY=localhost,127.0.0.1 "${ca[@]}" ghcr.io/aivis-project/aivisspeech-engine:cpu-latest >/dev/null; }
  wait_up 50021 VOICEVOX vv; wait_up 10101 AivisSpeech av
  # 手本の声（らせつん・fumifumi。nia.py の MODELS。規約 ACML 1.0）
  local have; have=$(curl -s http://localhost:10101/aivm_models)
  for id in 9f36ec0d-8dac-42dc-aff4-149c5f99faad 71e72188-2726-4739-9aa9-39567396fb2a; do
    grep -q "$id" <<<"$have" || { echo "声を入れる $id"; curl -sf -X POST http://localhost:10101/aivm_models/install -F "url=https://api.aivis-project.com/v1/aivm-models/$id/download?model_type=AIVMX"; }
  done
  echo "声のエンジン：立っている"
}
down() { docker stop -t 2 vv av >/dev/null 2>&1 || true; pkill -x dockerd || true; echo "声のエンジン：止めた"; }
status() {
  [ -d "$VCSL" ] && echo "楽器 ある" || echo "楽器 ない → tools/oto.sh gakki"
  [ -x "$PY" ] && echo "python ある" || echo "python ない → tools/oto.sh py"
  up 50021 && echo "VOICEVOX 立っている" || echo "VOICEVOX 止まっている"
  up 10101 && echo "AivisSpeech 立っている" || echo "AivisSpeech 止まっている"
}
c="${1:-status}"; shift || true
case "$c" in
  gakki|py|voice|down|status) "$c" ;;
  yomi) if [ $# -gt 0 ]; then node tools/voice/koe.mjs --kana "$1" --new; else for i in 0 1 2 3 4 5 6 7; do node tools/voice/koe.mjs --kana $i --new; done; fi ;;
  koe) node tools/voice/koe.mjs --ok | tail -1; "$PY" tools/voice/nia_koe.py; node tools/voice/koe.mjs | tail -1; "$PY" tools/voice/accent.py --new ;;
  hakaru) "$PY" tools/beat/hakaru.py "$@" ;;
  python) "$PY" "$@" ;;
  *) sed -n 2,16p "$0"; exit 1 ;;
esac
