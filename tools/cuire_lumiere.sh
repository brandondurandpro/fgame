#!/usr/bin/env bash
# Recalcule la lumière précalculée de ferme/ (maison, bunker, pick-up). Le serveur doit tourner : python3 serve.py
# usage : tools/cuire_lumiere.sh [passes]
set -e; cd "$(dirname "$0")/.."; n=${1:-160}; d=ferme/lumiere
args=(); for f in A B0 C0 B1 C1 camion; do args+=(--save "$d/$f.gz=FICHIER('$f')"); done
python3 tools/shoot.py --path ferme/ --q low --query '&cuire' --size 640x400 --eval "CUIRE('camion', $n)" --eval "CUIRE('maison', $n)" --eval "CUIRE('bunker0', $n)" --eval "CUIRE('bunker1', $n)" "${args[@]}"
