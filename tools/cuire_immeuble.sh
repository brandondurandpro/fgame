#!/usr/bin/env bash
# Recalcule la lumière précalculée d'un immeuble de la ville bâti à l'approche. Le serveur doit tourner : python3 serve.py
# usage : tools/cuire_immeuble.sh clé [passes] [port]    (ex. tools/cuire_immeuble.sh hopital 288)
set -e; cd "$(dirname "$0")/.."; c=${1:?clé de l’immeuble, voir ferme/src/plan.js}; n=${2:-128}; p=${3:-8000}; d=ferme/lumiere
python3 tools/shoot.py --port "$p" --path ferme/ --q low --query '&ville=1' --size 640x400 --eval "CUIRE_TOUR($n, '$c')" --save "$d/${c}A.gz=FICHIER_TOUR('A')" --save "$d/${c}B.gz=FICHIER_TOUR('B')" --save "$d/${c}C.gz=FICHIER_TOUR('C')"
