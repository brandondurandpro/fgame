# Cinq jeux 3D dans le navigateur

| Jeu | Dossier | En bref | Ressources à télécharger |
|---|---|---|---|
| **La cour** | `ferme/` | Maison délabrée, pick-up à conduire, bunker à trois niveaux, et une ville en ruine avec un immeuble à visiter et des morts-vivants lents | communes avec Tidewater |
| **La Crique des Mouettes** | `crique/` | Balade sur une île de pêcheurs, hélicoptère et hydravion | aucune |
| **Tidewater Rescue** | `tidewater/` | Base de sauvetage en mer à explorer | environ 600 Mo |
| **Perdition** | `zombie/` | Survie contre les morts au Texas, 1887 : une ville et sa mine, puis une évasion de prison | aucune |
| **Néréide** | `cite/` | Cité futuriste sur l'océan : survol, visite à pied de la grande flèche, anneau vers trois planètes, base sous-marine et vaisseau qui vole et plonge | aucune |

Les cinq jeux utilisent Three.js r188 (WebGL2), dont une copie est dans `vendor/three/` (paquet npm `three` 0.188.0 : `build/` et `examples/jsm/`).

## Lancer les jeux

Il faut Python 3 et un navigateur récent avec WebGL2, sur un ordinateur avec clavier et souris. Ni Node ni compilation. Testé avec Chrome uniquement.

```bash
git clone git@github.com:brandondurandpro/fgame.git
cd fgame
python3 tools/fetch_assets.py   # pour La cour et Tidewater Rescue : télécharge leurs ressources
python3 serve.py                # laisser ce terminal ouvert ; Ctrl+C pour arrêter
```

| Page | Adresse |
|---|---|
| Accueil, choix du jeu et de la qualité | http://localhost:8000/ |
| La cour | http://localhost:8000/ferme/ |
| La cour, directement en ville | http://localhost:8000/ferme/?ville |
| La Crique des Mouettes | http://localhost:8000/crique/ |
| Tidewater Rescue | http://localhost:8000/tidewater/ |
| Perdition | http://localhost:8000/zombie/ |
| Perdition, directement au chapitre 2 | http://localhost:8000/zombie/?niveau=prison |

- **Autre port** : `python3 serve.py 8080`.
- **Windows** : les mêmes commandes marchent dans WSL, ou avec `py serve.py` si Python est installé sous Windows. L'adresse s'ouvre dans le navigateur Windows.
- **Ouvrir `index.html` par un double-clic ne marche pas** : les navigateurs refusent de charger des modules JavaScript sans serveur.
- **Qualité** : à choisir sur la page d'accueil, ou avec `?q=low`, `?q=med`, `?q=high` ou `?q=ultra` à la fin de l'adresse.
- **Page blanche ou erreur** : vérifier que l'accélération matérielle est activée dans le navigateur (dans Chrome : `chrome://gpu`).

## Néréide

Une cité sur l'océan, entièrement générée par code. On commence à pied dans le hall de la flèche ; un ascenseur et un escalier mènent aux salles, jusqu'au belvédère. Adresse : http://localhost:8000/cite/

| Touche | Action |
|---|---|
| Souris, ZQSD / WASD | Regarder, marcher |
| Maj, Espace | Courir, sauter |
| V | Vue subjective ou extérieure |
| E, puis 1 à 9 | Appeler l'ascenseur, choisir l'étage |
| 0 ou B dans la cabine | Descendre aux abysses, aller au hangar |
| E au pupitre de l'anneau, puis 1 à 3 | Composer une destination |
| F | Survol de la cité (à Néréide seulement) |
| G, puis 1 à 4 | Changer la qualité du rendu |
| H | Masquer l'affichage |

La salle de l'anneau (étage 2) mène à trois planètes : Akhra, les sables jumeaux ; Vyrn, la nuit de givre ; Oumbé, la forêt géante. Une fois le passage ouvert, franchir l'anneau. Sur chaque planète, le pupitre de l'anneau permet de revenir à Néréide (1) ou de partir vers une autre planète (2 ou 3).

### Abysses, hangar et vaisseau

L'ascenseur de la flèche mène aussi à la base sous-marine (**0**) et au hangar des vaisseaux, sur la jetée de l'ancien héliport (**B**). La première visite de l'un ou de l'autre prépare les deux sous un voile (environ 25 s sur une GTX 1060) ; les suivantes sont immédiates, et rien n'est téléchargé tant qu'on reste dans la tour. À l'ascenseur du sas ou du hangar : **E** ramène au hall, **1 à 9** choisit l'étage, **B** va au hangar, **0** aux abysses.

Le Cauri attend là où l'on arrive. On y monte par la rampe, puis **E** au fauteuil.

| Aux commandes | Action |
|---|---|
| ZQSD / WASD, souris | Avancer, virer, viser |
| Espace, C, Maj | Monter, descendre, aller vite |
| V | Cockpit ou vue extérieure |
| F | Projecteurs |
| E | S'amarrer au puits de lune, rentrer au hangar ou se poser sur une dalle plane (Espace pour redécoller) |

Il sort du hangar par la grande porte ou par la fente du toit, survole la cité et plonge **entre les bouées**, au large de la porte (ailleurs la mer est trop peu profonde : il flotte). Sous l'eau, il reste dans le périmètre de la base ; **Espace** le fait ressortir.

La page http://localhost:8000/cite/abysses.html montre toujours la base seule. Le modèle du vaisseau est sous licence CC BY 4.0 : voir `CREDITS.md`, y compris la réserve sur le design dont il s'inspire.

### Qualité du rendu

`?q=` dans l'adresse, ou **G** en jeu. Un choix fait en jeu est mémorisé et sert quand l'adresse n'a pas de `?q=` ; sans choix : haute. Changer en jeu recharge la page (textures, ombres et images intermédiaires sont refaites) et vous repose au même endroit.

| Niveau | Rendu |
|---|---|
| `low` | 75 % de la résolution, sans ombres ni post-traitement, mer simplifiée |
| `med` | résolution 1:1, ombres du soleil, mer réfléchissante |
| `high` | anticrénelage x4 (x2 au-delà de 5 millions de pixels, donc en 4K), ombres plus fines et ombres douces dans les salles, occlusion ambiante légère, halo |
| `ultra` | image calculée en 3840×2160 (au plus le double de la fenêtre), anticrénelage x2, occlusion ambiante, halo, SMAA, reflets des sols polis, textures deux fois plus fines, ombres 8192 dehors, étalonnage |

Images par seconde mesurées sur une GeForce GTX 1060 6 Go (Chrome sans fenêtre, WSL) ; ordres de grandeur, à 10 % près ou plus :

| Fenêtre et niveau | Cité vue de loin | Hall | Balcon | Akhra |
|---|---|---|---|---|
| 1600×900 `low` | 228 | 318 | 161 | 300 |
| 1600×900 `med` | 134 | 275 | 121 | 199 |
| 1600×900 `high` | 100 | 143 | 89 | 154 |
| 3840×2160 `low` | 158 | 183 | 114 | 181 |
| 3840×2160 `med` | 87 | 117 | 77 | 112 |
| 3840×2160 `high` | 61 | 40 | 47 | 67 |

**`ultra` n'est pas validé sur cette carte** : la machine de test a cessé de répondre pendant un parcours en `ultra` (cause non établie), et ses images par seconde n'ont pas été mesurées sur la version actuelle. En 4K sur une carte de cette classe, choisir `high`.

Réglages dans `cite/src/qualite.js` ; chaîne d'images dans `cite/src/rendu.js` ; reflets des sols dans `cite/src/reflets-sol.js`.

## Mettre en ligne

`bash tools/build_site.sh` assemble le site dans `dist/`, prêt pour n'importe quel hébergeur statique. À chaque push sur `main`, GitHub Actions l'assemble et l'envoie sur le serveur (`.github/workflows/deploy.yml`).

## La cour

Une ferme abandonnée un soir d'automne. On incarne un personnage qui explore la maison, conduit le pick-up sur une piste en forêt et descend dans un bunker à trois niveaux pour y rétablir le courant. Bâtiments, pick-up, personnage, arbres et sons sont générés par du code ; les textures, le ciel et une partie du mobilier viennent de Poly Haven.

**La ville** est reliée à la ferme : de l'est de la piste, une route de terre file jusqu'à la grande rue, à pied ou en pick-up. Elle est chargée d'office (environ 215 Mo de plus que la cour seule) ; `?ville`, ou le lien du menu, fait commencer directement sur place. **Contenu violent.** Dans la ville, l'immeuble « Le Sirocco » se visite de la rue au toit, par l'escalier ou l'escalator : centre commercial, casino, cinéma, savane, piscine, toit-terrasse. `?ville&etage=casino` démarre à un étage (`commerces`, `casino`, `cinema`, `savane`, `piscine`, `toit`). Les morts-vivants sont lents mais attirés par le bruit, donc par les coups de feu ; une balle dans la tête suffit.

**Le bourg.** Autour des immeubles : station-service, chapelle, épicerie, snack, maisons, garage et place du marché, dont plusieurs rez-de-chaussée visitables.

**Les toits.** Deux passerelles de fortune (hôpital–Sirocco, muséum–hôtel) et une tyrolienne entre le Sirocco et le muséum (**E** sur l’estrade).

**Butin et inventaire.** Des objets traînent dans la maison, le bunker et la ville ; un éclat les signale. **E** les ramasse, **I** ou **Tab** ouvre le sac (dix cases, **Échap** pour fermer). Les touches **1** à **0** ou la souris utilisent une case : bandages, conserves et eau soignent, les cartouches remplissent la réserve, le reste se garde. « Jeter » repose une pile à vos pieds.

**Rues, commerces et résidence.** Épaves, lampadaires, feux, panneaux, passages piétons et abribus dans les rues ; banque, Burger Express et pizzeria Da Marco ; maisons visitables ; Résidence des Tilleuls et ses douze appartements (`?ville&etage=entree`, puis `premier` à `quatrieme`, `terrasse`).

**Histoire.** Marc se réveille dans sa maison en pleine épidémie : sa femme Claire et leurs enfants sont partis. Sept indices (cinq nécessaires, dans n’importe quel ordre) mènent à eux ; **J** ouvre le journal. Une fois les cinq réunis, sortir de la ville en pick-up par l’est. La partie est sauvegardée dans le navigateur ; « Nouvelle partie » dans le menu (ou `?neuf`) l’efface.

**Outils et fabrication.** La hache est plantée dans un billot près du tas de bois (**E** pour la prendre, **2** pour la sortir, clic pour frapper les arbres). **C** ouvre la fabrication : planches, pelle, bandage, repas, cartouches. La pelle (**3**) creuse hors de la ville et loin de la maison.

**Maisons.** En mode construction (**B**) : **3** plancher, **4** mur, **5** fenêtre, **6** porte, **7** escalier, **8** étage, **9** toit. Les pièces coûtent des planches ; ce qui n’est plus porté s’écroule. En ville, les morts les cassent.

**Barricades et murs.** **B** ouvre le mode construction, **1** barricade de porte, **2** mur, **R** pivote, **E** ou clic pose ou démonte, **B** quitte. Ils coûtent des planches (24 au départ, d’autres à ramasser). Les morts contournent les murs, passent par les portes et cassent ce qui leur barre la route.

| Touche | Action |
|---|---|
| Souris, ZQSD / WASD / flèches | Regarder, marcher ou conduire |
| E | Ouvrir, monter, descendre, actionner, ramasser |
| Clic, clic droit | Tirer, viser |
| R, 1 | Recharger ; sortir ou ranger le pistolet |
| X | Repousser un mort |
| F | Lampe torche ; phares au volant |
| V | Vue extérieure ou subjective ; vue cabine au volant |
| Maj, Espace | Courir, sauter ; frein à main au volant |
| H | Klaxon |
| Échap | Pause |

| Fichier de `ferme/src/` | Rôle |
|---|---|
| `main.js`, `jeu.js` | Chargement et boucle ; règles, commandes, caméras, affichage |
| `perso.js`, `corps.js`, `conduite.js`, `monde.js` | Personnage, conduite, collisions |
| `camion.js`, `maison.js`, `interieur.js`, `bunker.js`, `decor.js` | Pick-up, maison, mobilier, bunker, cour |
| `terrain.js`, `relief.js`, `nature.js`, `feuillage.js` | Sol, collines, arbres, herbes |
| `route.js` | Liaison entre la cour et la ville : sol du passage, zone où le pick-up peut rouler |
| `matieres.js`, `rendu.js`, `lumiere.js` | Matières usées, rendu final, lumière précalculée |
| `ville.js`, `morts.js`, `arme.js` | Rues et façades, morts-vivants, pistolet |
| `plan.js`, `immeuble.js`, `etages.js`, `enseignes.js`, `animaux.js` | Le Sirocco : cotes, gros œuvre, décors des étages, enseignes et affiches, éléphant et zèbres |

- **Lumière précalculée** : après avoir déplacé une lampe, un mur ou un meuble, relancer `bash tools/cuire_lumiere.sh 900` (environ 2 min 30, serveur allumé). Les résultats sont dans `ferme/lumiere/`. Pour Le Sirocco : `bash tools/cuire_sirocco.sh 288` (environ 3 min).
- **Mesures** : GTX 1060 6 Go, Chrome sous Windows, 1280×800, qualité haute : 45 à 55 images/s dehors, 60 et plus à l'intérieur. La résolution interne s'ajuste toute seule.
- Les sons ont été vérifiés pour les erreurs, pas à l'oreille.
- Des captures sont dans `ferme/apercu/` ; le jeu ne les utilise pas.

## Perdition

Jeu de tir à la première personne, en deux chapitres. Les décors, les morts et les sons sont entièrement générés par du code : aucune image, aucun modèle 3D ni aucun son enregistré n'est chargé. **Contenu violent.**

- **I. La veine n° 9** : s'armer chez le shérif, sonner la cloche et tenir le siège, rassembler les explosifs, descendre dans la mine, détruire le nid, sortir avant l'effondrement.
- **II. L'évasion** : prendre les clés du gardien, traverser le bloc sans bruit, ouvrir toutes les cellules, tenir, sortir dans la cour, envoyer la vapeur au portail par trois vannes, abattre le bourreau, lever la herse et attraper le train. Accroupi, un coup de surin dans le dos tue un mort qui n'a rien entendu.
- **Survie** : des vagues de plus en plus dures, en ville.

Les deux chapitres sont accessibles dès le départ. Chacun garde sa propre sauvegarde dans le navigateur, à chaque objectif sauf la fuite finale. Passer de l'un à l'autre recharge la page. Le chargement prend environ 30 secondes, le temps de fabriquer les textures et les modèles.

### Commandes

| Touche | Action |
|---|---|
| Souris | Regarder |
| ZQSD / WASD / flèches | Se déplacer |
| Maj, C, Espace | Courir, s'accroupir, sauter |
| Clic gauche | Tirer ; maintenir puis relâcher pour lancer la dynamite |
| Clic droit | Viser |
| R, V | Recharger, coup de couteau |
| 1 à 5, molette | Changer d'arme (5 : surin, chapitre 2) |
| E | Ramasser, agir |
| F, H | Lanterne, se soigner |
| Échap ou P | Pause |

### Organisation du code

| Fichier de `zombie/src/` | Rôle |
|---|---|
| `main.js` | Chargement, boucle d'affichage, entrées, menus |
| `game.js`, `hud.js` | Règles communes, mission du chapitre 1, vagues, objets, sauvegarde ; affichage |
| `ville.js` | Chapitre 1 : assemble la ville et la mine |
| `layout.js`, `town.js`, `terrain.js`, `mine.js` | Plan et décor du chapitre 1 |
| `prison/lieu.js` | Chapitre 2 : assemble le pénitencier |
| `prison/plan.js`, `bloc.js`, `cour.js`, `train.js`, `pluie.js`, `macon.js` | Plan et décor du chapitre 2 (dans `prison/`) |
| `prison/evasion.js` | Mission du chapitre 2 |
| `props.js`, `builder.js`, `world.js` | Objets communs, assemblage des géométries, collisions |
| `textures.js`, `materials.js` | Textures peintes par la carte graphique, matières |
| `sdf.js`, `forge.js`, `worker.js`, `models/` | Corps, mains et rochers sculptés par le calcul, en tâche de fond |
| `rig.js`, `horde.js`, `nav.js` | Animation des morts, comportement, recherche de chemin |
| `weapons.js`, `fx.js`, `player.js`, `audio.js` | Armes, effets, joueur, sons synthétisés |
| `sky.js`, `lights.js`, `post.js` | Ciel, éclairage, rendu final |

### Performances et limites

- GTX 1060 6 Go sous WSL, sortie 1920×1080, qualité haute, résolution interne fixée à 70 % : 37 images/s dans la rue vide, 28 avec 12 morts au contact. En jeu, la résolution interne s'ajuste toute seule. Chapitre 2, même machine, résolution interne automatique (descendue à 45 %) : 41 dans la nef et 44 dans la cour avec 12 morts, 57 sur le quai. Jamais mesuré ailleurs.
- Les sons ont été vérifiés pour les erreurs, pas à l'oreille.
- Des captures sont dans `zombie/apercu/` ; le jeu ne les utilise pas.

## La Crique des Mouettes

Village de pêcheurs sur son île, à parcourir à pied, à la nage, en hélicoptère ou en hydravion. Les commandes sont affichées dans le jeu. Des captures sont dans `crique/apercu/`.

## Tidewater Rescue

Environnement côtier 3D explorable (Three.js r188, WebGL2) pour une simulation de sauvetage en mer :
base aéronavale de l'US Coast Guard, centre d'entraînement avec piscine, quartier résidentiel, marina,
chantier naval, phare, plages, dunes, marais et mer navigable à la nage.

### Commandes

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

### Qualité

Détectée selon la carte graphique, forçable avec `?q=low`, `?q=med`, `?q=high` ou `?q=ultra`.

- `high` : textures de couleur 2K, ombres en cascade.
- `ultra` (RTX 4080/4090/5080/5090) : rendu 4K, sol et ciel 4K, ombres en cascade 4096. **Jamais testé.**
- Sur la Radeon intégrée de 2 Go, rester en `low` : `high` et la 4K ont provoqué des réinitialisations du pilote graphique.

Autres paramètres : `?weather=storm`, `?view=hangar` (noms dans `src/views.js`).

### Architecture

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

### Limites connues

- Bâtiments, véhicules, bateaux et hélicoptère sont modélisés par code : crédibles à distance, moins détaillés de près que des modèles d'artiste.
- L'intérieur des maisons n'est pas modélisé. L'hélicoptère ne vole pas et les bateaux ne se pilotent pas.
- Le personnage est généré par code sur le squelette et les animations d'un modèle Mixamo ; la nage est procédurale.
- La géographie est inspirée d'Elizabeth City, ce n'est pas un relevé réel (pas de données OpenStreetMap).
- Pas de son.
- Jamais mesuré sur une RTX 5080 (voir ci-dessous).

### Performances mesurées

Radeon 660M/680M intégrée, 1600×900, selon la vue : environ 20 à 65 images/s en `low` (choisi automatiquement), 10 à 35 en `med`, 17 à 23 en `high` (3 vues mesurées).

## Tests et captures

```bash
python3 serve.py &
python3 tools/shoot.py aerial street hangar storm              # captures dans shots/
python3 tools/shoot.py --eval "$(cat tools/test_gameplay.js)"  # 15 tests de jouabilité
```

`tools/shoot.py` pilote `google-chrome` en mode headless (Linux, GPU Vulkan).

Captures 4K : `bash tools/capture_4k.sh` (serveur lancé), résultat dans `captures/`.

Pour les autres jeux : `--path crique/` ou `--path zombie/` (vues de Perdition dans `zombie/src/views.js`, et dans `zombie/src/prison/lieu.js` pour le chapitre 2). Sous WSL, l'outil passe par OpenGL.
