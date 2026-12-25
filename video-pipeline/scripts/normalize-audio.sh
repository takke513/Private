#!/usr/bin/env bash
# 書き出した動画の音量を、YouTube の基準（約 -14 LUFS、最大 -1.5 dBTP）に揃える（ffmpeg の loudnorm を2回かける）。
# 映像はそのまま（再圧縮しない）。使い方: bash scripts/normalize-audio.sh [out/video.mp4]
set -euo pipefail
IN="${1:-out/video.mp4}"
TMP="${IN%.mp4}.norm.mp4"
TARGET="I=-14:TP=-1.5:LRA=11"
M=$(ffmpeg -hide_banner -nostats -i "$IN" -map 0:a -af "loudnorm=$TARGET:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
get() { echo "$M" | sed -n "s/.*\"$1\" : \"\\([^\"]*\\)\".*/\\1/p"; }
echo "音量を揃える前: $(get input_i) LUFS / 最大 $(get input_tp) dBTP"
ffmpeg -hide_banner -loglevel error -y -i "$IN" -map 0:v -map 0:a -c:v copy \
  -af "loudnorm=$TARGET:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true" \
  -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$TMP"
mv "$TMP" "$IN"
A=$(ffmpeg -hide_banner -nostats -i "$IN" -map 0:a -af "loudnorm=$TARGET:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
echo "音量を揃えた後: $(echo "$A" | sed -n 's/.*"input_i" : "\([^"]*\)".*/\1/p') LUFS / 最大 $(echo "$A" | sed -n 's/.*"input_tp" : "\([^"]*\)".*/\1/p') dBTP"
