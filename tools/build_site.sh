#!/usr/bin/env bash
# Assemble dist/ : la page d'accueil et les cinq jeux, prêts à publier chez n'importe quel hébergeur statique.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 tools/fetch_assets.py --sans-4k
rm -rf dist
mkdir -p dist/crique dist/zombie dist/ferme dist/cite dist/vendor/three
cp -r index.html accueil tidewater src assets dist/
rm -rf dist/assets/uhd
cp -r crique/index.html crique/src dist/crique/
cp -r zombie/index.html zombie/src dist/zombie/
cp -r ferme/index.html ferme/src ferme/lumiere dist/ferme/
cp -r cite/index.html cite/src dist/cite/
# le seul modèle publiable (CC BY 4.0, voir CREDITS.md) : nommé un à un, les autres fichiers de modeles/ ne sont pas redistribuables
mkdir -p dist/cite/modeles
cp cite/modeles/vaisseau.glb dist/cite/modeles/
cp -r vendor/three/build vendor/three/jsm vendor/three/LICENSE dist/vendor/three/
cp CREDITS.md dist/
