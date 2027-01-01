#!/usr/bin/env bash
# Recalcule la lumière précalculée de l'immeuble « Le Sirocco » (ville). Le serveur doit tourner : python3 serve.py
# usage : tools/cuire_sirocco.sh [passes]
set -e; cd "$(dirname "$0")/.."; n=${1:-128}; d=ferme/lumiere
python3 tools/shoot.py --path ferme/ --q low --query '&ville=1' --size 640x400 --eval "CUIRE_TOUR($n)" --save "$d/tourA.gz=FICHIER_TOUR('A')" --save "$d/tourB.gz=FICHIER_TOUR('B')" --save "$d/tourC.gz=FICHIER_TOUR('C')"
