#!/bin/bash
# Refaz as capturas do jogo usadas na página de entrada. Precisa de um servidor em http://localhost:8766 (python3 -m http.server 8766).
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot() { # cena largura altura
  "$CH" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="${TMPDIR:-/tmp}/duelo-capturas" --force-device-scale-factor=2 \
    --window-size=$2,$3 --virtual-time-budget=6000 --screenshot="img/cena-$1.png" "http://localhost:8766/jogar.html?arte=$1" >/dev/null 2>&1
  sips -s format jpeg -s formatOptions 84 "img/cena-$1.png" --out "img/cena-$1.jpg" >/dev/null && rm "img/cena-$1.png"
}
mkdir -p img
shot 1 1440 600; shot 6 1440 720; shot 2 1280 800; shot 3 1280 800; shot 4 1280 800; shot 5 1280 800
ls -la img
