#!/usr/bin/env bash
# Captures 4K, un navigateur par vue. S'arrête au premier échec pour ne pas enchaîner les resets du pilote graphique.
#   python3 serve.py &   puis   bash tools/capture_4k.sh [qualité] [vues...]
cd "$(dirname "$0")/.." || exit 1
q=${1:-med}; shift
views=${*:-aerial street station rescuer rescuerback helicopter hangar pool marina promenade beach water lighthouse storm stormsea overcast swim backyard}
tmp=$(mktemp -d)
for v in $views; do
  timeout 300 python3 tools/shoot.py "$v" --q "$q" --size 3840x2160 --nohud --out "$tmp" >/dev/null
  if [ -f "$tmp/$v.jpg" ] && [ "$(stat -c %s "$tmp/$v.jpg")" -gt 80000 ]; then
    mkdir -p captures && mv "$tmp/$v.jpg" captures/ && echo "ok    $v"
  else
    echo "ÉCHEC $v (image noire ou absente) — arrêt"; rm -rf "$tmp"; exit 1
  fi
done
rm -rf "$tmp"
