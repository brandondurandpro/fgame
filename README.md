# Tidewater Rescue et La Crique des Mouettes

La page d'accueil (`index.html`) permet de choisir entre les deux jeux : `tidewater/` (décrit ci-dessous) et `crique/`.
`bash tools/build_site.sh` assemble la version en ligne dans `dist/` ; Netlify le fait à chaque push (`netlify.toml`).

Environnement côtier 3D explorable (Three.js r188, WebGL2) pour une simulation de sauvetage en mer :
base aéronavale de l'US Coast Guard, centre d'entraînement avec piscine, quartier résidentiel, marina,
chantier naval, phare, plages, dunes, marais et mer navigable à la nage.

## Lancer

Il faut Python 3 et un navigateur récent avec WebGL2 (testé avec Chrome uniquement). Ni Node ni compilation.

```bash
python3 tools/fetch_assets.py   # à faire après un clone : télécharge les ressources (environ 600 Mo)
python3 serve.py                # puis ouvrir http://localhost:8000 (accueil : choix du jeu)
```

`vendor/three/` contient Three.js (copie du paquet npm `three` 0.188.0 : `build/` et `examples/jsm/`).

## Commandes

| Touche | Action |
|---|---|
| Clic puis souris | Regarder |
| ZQSD / WASD / flèches | Se déplacer, nager |
| Maj | Courir |
| Espace | Sauter ; sortir de l'eau près d'un bord |
| E | Interagir (portes des hangars, barrière, rotors, phare) |
| F | Caméra libre (Espace / C pour monter / descendre, Maj pour accélérer) |
| 1 / 2 / 3 | Beau temps / couvert / tempête |
| H | Masquer l'interface |
| Molette | Distance de la caméra |

## Qualité

Détectée selon la carte graphique, forçable avec `?q=low`, `?q=med`, `?q=high` ou `?q=ultra`.

- `high` : textures de couleur 2K, ombres en cascade.
- `ultra` (RTX 4080/4090/5080/5090) : rendu 4K, sol et ciel 4K, ombres en cascade 4096. **Jamais testé.**
- Sur la Radeon intégrée de 2 Go, rester en `low` : `high` et la 4K ont provoqué des réinitialisations du pilote graphique.

Autres paramètres : `?weather=storm`, `?view=hangar` (noms dans `src/views.js`).

## Tests et captures

```bash
python3 serve.py &
python3 tools/shoot.py aerial street hangar storm              # captures dans shots/
python3 tools/shoot.py --eval "$(cat tools/test_gameplay.js)"  # 15 tests de jouabilité
```

`tools/shoot.py` pilote `google-chrome` en mode headless (Linux, GPU Vulkan).

Captures 4K : `bash tools/capture_4k.sh` (serveur lancé), résultat dans `captures/`.

## Architecture

| Fichier | Rôle |
|---|---|
| `src/layout.js` | Géographie : littoral, relief, routes, emplacements |
| `src/terrain.js` | Sol (mélange de 4 matériaux PBR), routes, marquages, pontons de dunes |
| `src/ocean.js` | Houle de Gerstner partagée entre shader et physique, écume, profondeur |
| `src/weather.js` | Ciel HDRI, soleil, brouillard, pluie, éclairs |
| `src/base.js`, `town.js`, `marina.js` | Architecture |
| `src/helicopter.js` | Hélicoptère de type MH-60 |
| `src/vegetation.js`, `props.js` | Instanciation, niveaux de détail, simplification |
| `src/player.js`, `world.js` | Personnage, caméras, collisions |
| `src/post.js` | MSAA, occlusion ambiante, bloom, tone mapping |

## Limites connues

- Bâtiments, véhicules, bateaux et hélicoptère sont modélisés par code : crédibles à distance, moins détaillés de près que des modèles d'artiste.
- L'intérieur des maisons n'est pas modélisé. L'hélicoptère ne vole pas et les bateaux ne se pilotent pas.
- Le personnage est généré par code sur le squelette et les animations d'un modèle Mixamo ; la nage est procédurale.
- La géographie est inspirée d'Elizabeth City, ce n'est pas un relevé réel (pas de données OpenStreetMap).
- Pas de son.
- Jamais mesuré sur une RTX 5080 (voir ci-dessous).

## Performances mesurées

Radeon 660M/680M intégrée, 1600×900, selon la vue : environ 20 à 65 images/s en `low` (choisi automatiquement), 10 à 35 en `med`, 17 à 23 en `high` (3 vues mesurées).
