// Démarrage : charge les matières, bâtit la scène, branche le rendu et le jeu.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { G, reglerTextures, chargerTextures, creerMatieres, marquer } from './matieres.js';
import { creerCamion, BOITES } from './camion.js';
import { creerMaison } from './maison.js';
import { creerSol, calculerRelief, CAMION, MAISON } from './terrain.js';
import { creerPassage, terrainEnsemble } from './route.js';
import { creerAtelier } from './equipe.js';
import { Chantier } from './chantier.js';
import { Accessoires } from './accessoires.js';
import { creerInterieur } from './interieur.js';
import { creerBunker, NIVEAU_EAU } from './bunker.js';
import { Horde, sculpterMorts } from './morts.js';
import { creerVille } from './ville.js';
import { VILLE, EAU } from './relief.js';
import { creerImmeuble } from './immeuble.js';
import { TOUR, IMMEUBLES, BASSIN, etageDe, immeubleDe } from './plan.js';
import { Quartier } from './quartier.js';
import { creerNature } from './nature.js';
import { creerDecor } from './decor.js';
import { creerRendu, bandeHorizon } from './rendu.js';
import { placerGrilles, suivreCamion, chargerLumiere, chargerImmeuble, lumiereVille, installerImmeuble } from './lumiere.js';
import { VUES } from './vues.js';
import { Monde } from './monde.js';
import { Perso } from './perso.js';
import { Pickup } from './conduite.js';
import { Son } from './son.js';
import { Poussiere } from './poussiere.js';
import { Jeu } from './jeu.js';
import { Arme } from './arme.js';
import { creerPasserelles } from './passerelles.js';
import { Inventaire } from './inventaire.js';
import { Barricades } from './barricades.js';
import { Portes } from './portes.js';
import { Cachettes } from './cachettes.js';
import { creux, Pelle } from './creuser.js';
import { Artisanat } from './artisanat.js';
import { Outillage } from './outillage.js';
import { Construction } from './construction.js';
import { Histoire, PARVIS } from './histoire.js';
import { auRefuge } from './refuge.js';
import { Sauvegarde, lirePartie } from './sauvegarde.js';
import { creerRanch } from './ranch.js';
import { creerTracteur, BOITES as BOITES_TRACTEUR } from './tracteur.js';
import { creerLotissement } from './lotissement.js';
import { creerFort } from './fort.js';
import { creerPerche } from './perche.js';
import { Habitants } from './habitants.js';

const PI2 = Math.PI / 2, $ = id => document.getElementById(id), params = new URLSearchParams(location.search), Q = ['low', 'med', 'high', 'ultra'], qualite = Q.includes(params.get('q')) ? params.get('q') : 'high';
/** La ville est reliée à la ferme par la route et chargée d'office ; ?ville y fait seulement commencer. La cuisson de la cour s'en passe. */
const DEPART_VILLE = params.has('ville'), AVEC_VILLE = DEPART_VILLE || !params.has('cuire');
const pause = () => new Promise(r => setTimeout(r, 0)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Luminance moyenne de la moitié haute du ciel, pour les rebonds. */
function moyenneCiel(h) { const { data, width: w, height: n } = h.image, c = V(); let p = 0; for (let y = 0; y < n / 2; y += 4) { const s = Math.sin((y + 0.5) / n * Math.PI); for (let x = 0; x < w; x += 4) { const i = (y * w + x) * 4, f = v => h.type === THREE.HalfFloatType ? THREE.DataUtils.fromHalfFloat(v) : v; c.x += Math.min(f(data[i]), 20) * s; c.y += Math.min(f(data[i + 1]), 20) * s; c.z += Math.min(f(data[i + 2]), 20) * s; p += s; } } return c.divideScalar(p); }
/** Teinte de terre la moitié basse du ciel : le sol renvoie du brun, pas du blanc. */
function terreSous(h) { const { data, width: w, height: n } = h.image, demi = h.type === THREE.HalfFloatType, t = [0.17, 0.115, 0.07]; for (let y = n >> 1; y < n; y++) { const k = Math.min(1, (y / n - 0.5) / 0.03); for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; for (let c = 0; c < 3; c++) { const v = demi ? THREE.DataUtils.fromHalfFloat(data[i + c]) : data[i + c], o = v * (1 - k) + t[c] * k; data[i + c] = demi ? THREE.DataUtils.toHalfFloat(o) : o; } } } h.needsUpdate = true; }

async function start() {
  const etape = (t, k) => { $('etape').textContent = t; $('barre').firstElementChild.style.transform = `scaleX(${k})`; }, temps = {}, chrono = async (nom, f) => { const t = performance.now(), r = await f(); temps[nom] = performance.now() - t | 0; return r; };
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false; document.body.prepend(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', () => { renderer.setAnimationLoop(null); $('hud').hidden = $('menu').hidden = true; $('attente').hidden = false; $('attente').classList.remove('fini'); $('barre').hidden = true; document.exitPointerLock?.(); etape('La carte graphique a coupé l’affichage, souvent par manque de mémoire. Ferme les autres onglets 3D puis recharge la page, ou ajoute ?q=low à l’adresse.', 0); });
  reglerTextures(renderer, { low: 1024, med: 1024, high: 2048, ultra: 2048 }[qualite], Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  etape('Chargement des matières', 0.02); const atelier = creerAtelier(), corps = atelier.faire({ type: 'corps', fin: { low: 2, med: 1.6, high: 1.25 }[qualite] || 1 }), [T, hdr, R, RV, hdrV] = await chrono('matieres', () => Promise.all([chargerTextures(k => etape('Chargement des matières', 0.02 + k * 0.4), AVEC_VILLE), new HDRLoader().loadAsync('../assets/hdri/soir.hdr'), calculerRelief(atelier, qualite), AVEC_VILLE && calculerRelief(atelier, qualite, 'ville'), AVEC_VILLE && new HDRLoader().loadAsync('../assets/hdri/overcast.hdr')])), morts = AVEC_VILLE ? sculpterMorts(atelier) : Promise.resolve(null), betes = Promise.all(!AVEC_VILLE ? [] : ['elephant', 'zebre', 'vache', 'mouton'].map(nom => atelier.faire({ type: 'animal', nom }))); morts.catch(() => {}); betes.catch(() => {});
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.05, 2200), M = creerMatieres(T), tour = 2.35;
  terreSous(hdr); hdr.mapping = THREE.EquirectangularReflectionMapping; scene.background = hdr; const pm = new THREE.PMREMGenerator(renderer); const envCour = pm.fromEquirectangular(hdr).texture; let envVille = envCour, cielVille = null; if (hdrV) { terreSous(hdrV); hdrV.mapping = THREE.EquirectangularReflectionMapping; envVille = pm.fromEquirectangular(hdrV).texture; cielVille = moyenneCiel(hdrV); hdrV.dispose(); } scene.environment = envCour; scene.backgroundRotation.y = scene.environmentRotation.y = tour; scene.environmentIntensity = 0.62; scene.backgroundIntensity = 0.80;
  const soleil = new SunLight(0xffb870, 6.4); soleil.position.set(-14, 6.8, 11.5); soleil.castShadow = true; const som = { low: 1536, med: 2048, high: 3072, ultra: 4096 }[qualite]; soleil.shadow.mapSize.set(som, som); soleil.shadow.camera.far = 110; soleil.shadow.bias = -0.0003; soleil.shadow.normalBias = 0.03; soleil.shadow.radius = 2.5; scene.add(soleil);
  // deux projecteurs : le premier a une ombre (phares au volant, torche à pied), le second non
  const projecteur = ombre => { const s = new THREE.SpotLight(0xffd9a0, 0, 60, 0.6, 0.75, 1.9); s.castShadow = ombre; if (ombre) { s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = 0.12; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.02; s.shadow.radius = 2; } scene.add(s, s.target); return s; }, spots = [projecteur(true), projecteur(false)];

  etape('On sort le pick-up', 0.46); await pause(); const camion = await chrono('camion', () => creerCamion(M)); camion.position.set(CAMION.x, 0, CAMION.z); camion.rotation.y = CAMION.ry; scene.add(camion); camion.updateMatrixWorld(true); { const c = new Map(); camion.traverse(o => { if (!o.isMesh || o.material.transparent) return; if (!c.has(o.material)) c.set(o.material, marquer(o.material, 0.30)); o.material = c.get(o.material); }); const m = camion.userData.mats; for (const k in m) m[k] = c.get(m[k]) || m[k]; }
  etape('On cloue les planches', 0.54); await pause(); const maison = await chrono('maison', () => creerMaison(M)), dedans = new THREE.Group(), bunker = new THREE.Group(), dehors = new THREE.Group(); maison.position.set(MAISON.x, 0, MAISON.z); maison.rotation.y = MAISON.ry; maison.add(dedans); scene.add(maison, dehors); bunker.position.copy(maison.position); bunker.rotation.copy(maison.rotation); scene.add(bunker);
  etape('On creuse le bunker', 0.60); await pause(); const CM = new Chantier(7), CB = new Chantier(11), A = new Accessoires(M, { maison: CM, bunker: CB }, qualite);
  const monter = (L, g) => { for (const p of L) { g.add(p); for (const [l, m] of p.userData.lots) p.add(l.maillage(M[m], 'mobile')); for (const [h, l, m] of p.userData.enfants || []) h.add(l.maillage(M[m], 'mobile')); } }; await chrono('interieur', () => { monter(creerInterieur(CM, A), dedans); CM.monter(dedans, M); monter(creerBunker(CB, A), bunker); CB.monter(bunker, M); });
  const feux = { secours: M.simple(0x1a0402, { emissive: 0xff2a0a, emissiveIntensity: 5 }), secteur: M.neon(0xf4ffe0, 0), ampoule: M.simple(0x1c1710, { emissive: 0xffa24a, emissiveIntensity: 0 }) }; for (const k in CB.feux) { const m = CB.feux[k].maillage(feux[k], 'feu'); m.castShadow = false; bunker.add(m); }
  { const e = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 8).rotateX(-Math.PI / 2), M.eau); e.position.set(-8.4, NIVEAU_EAU, -3.4); e.receiveShadow = true; bunker.add(e); }
  { const o = new THREE.SphereGeometry(0.032, 16, 12); for (const l of CM.lampes.slice(0, 2)) { const m = new THREE.Mesh(o, M.ampoule); m.position.set(...l.p); dedans.add(m); } }
  etape('Il a plu toute la nuit', 0.66); await pause(); const sol = await chrono('sol', () => creerSol(T, R)); scene.add(sol);
  const obstacles = []; etape('On plante la cour', 0.70); await pause(); const decor = await chrono('decor', () => creerDecor(dehors, M, A, sol, obstacles));
  etape('Au loin, la ville', 0.72); await pause(); const solV = AVEC_VILLE ? creerSol(T, RV, sol.userData.uni) : new THREE.Group(); solV.name = 'rues'; const ville = AVEC_VILLE ? await chrono('ville', () => creerVille(M, T, A, solV, qualite, camion)) : { groupe: new THREE.Group(), herbes: [], blocs: [] }; scene.add(ville.groupe, solV); const passage = creerPassage(T, R.N, sol, AVEC_VILLE ? solV : null), terrain = terrainEnsemble(sol, passage, AVEC_VILLE ? solV : null), hauteur = (x, z) => auRefuge(x) ? 0 : base(x, z) + creux.delta(x, z); const base = terrain.hauteur; terrain.hauteur = hauteur; scene.add(passage);
  // le lotissement, à côté de la cour : bâti avant les accessoires et la construction (qui lit les épaves une fois pour toutes)
  const lot = AVEC_VILLE ? await chrono('lotissement', () => creerLotissement({ M, facade: ville.facade, hauteur, sauve: lirePartie() })) : null; if (lot) scene.add(lot.groupe);
  etape('On meuble le Sirocco', 0.73); await pause(); const [elephant, zebre, vache, mouton] = await betes, tour5 = !AVEC_VILLE ? { groupe: new THREE.Group(), kits: [], etages: [], chantiers: [], bouchons: [], lampes: [], morts: [], munitions: [], collisions: () => null, maj() {} } : await chrono('immeuble', () => creerImmeuble(M, T, A, sol.userData.uni, { elephant, zebre })); scene.add(tour5.groupe); tour5.kits.forEach((k, i) => { A.C['e' + i] = k.C; });
  // la ferme, à l’est : ses meubles scannés se demandent ici, avant le chargement des accessoires
  const ranch = AVEC_VILLE ? await chrono('ranch', () => creerRanch({ M, A, facade: ville.facade, hauteur, sauve: lirePartie(), betes: { zebre, vache, mouton } })) : null; if (ranch) scene.add(ranch.groupe);
  etape('L’automne tombe', 0.74); await pause(); const nature = await chrono('nature', () => creerNature(dehors, renderer, { userData: terrain }, atelier, qualite, soleil.position.clone().normalize()));
  if (ville.herbes.length) nature.herbes(ville.groupe, ville.herbes.map(h => ({ ...h, x: h.x - VILLE.x, z: h.z - VILLE.z })));
  tour5.kits.forEach((k, i) => { if (k.herbes.length) nature.herbes(tour5.etages[i], k.herbes, { dedans: true }); });
  etape('On meuble', 0.82); await chrono('accessoires', () => A.monter({ maison: dedans, bunker, monde: dehors, ville: ville.groupe, ...(ranch ? { eranch: ranch.scannes } : {}), ...Object.fromEntries(tour5.etages.map((g, i) => ['e' + i, g])) }, k => etape('On meuble', 0.82 + k * 0.12)));
  placerGrilles(maison); suivreCamion(camion);
  const quartier = AVEC_VILLE ? new Quartier({ M, A, scene, renderer, camera, ville, uni: sol.userData.uni, qualite, sirocco: tour5 }) : null; if (quartier) quartier.nature = nature; const cuire = params.has('cuire'), lumiere = cuire ? null : await chrono('lumiere', () => chargerLumiere().catch(e => { console.warn('lumière précalculée absente : ' + e.message); return null; }));
  if (!cuire && AVEC_VILLE) await chargerImmeuble().catch(e => console.warn('lumière du Sirocco absente : ' + e.message));
  if (cuire) { const { cuire: calcul, base64 } = await import('./cuisson.js'), d = {}, inv = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -MAISON.ry), o = { chantier: { boites: [...CM.boites, ...CB.boites], lampes: [...CM.lampes, ...CB.lampes] }, boitesCamion: BOITES, soleil: V(...soleil.color.toArray()).multiplyScalar(soleil.intensity), dirSoleil: soleil.position.clone().normalize().applyQuaternion(inv), ciel: moyenneCiel(hdr).multiplyScalar(scene.environmentIntensity) };
    const joindre = (a, b) => { const r = new Uint8Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; }; window.CUIRE = async (partie, passes) => { const t = performance.now(); d[partie] = await calcul(renderer, partie, { ...o, passes }); return partie + ' ' + (performance.now() - t | 0) + ' ms'; };
    window.FICHIER = async n => { const f = { A: () => joindre(d.maison.A, d.bunker0.A), B0: () => joindre(d.maison.B, d.bunker0.B), C0: () => joindre(d.maison.C, d.bunker0.C), B1: () => joindre(d.maison.B, d.bunker1.B), C1: () => joindre(d.maison.C, d.bunker1.C), camion: () => d.camion.A }[n]().slice(); return base64(new Uint8Array(await new Response(new Blob([f]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())); }; }

  /** Calcul de la lumière d'un immeuble, lancé à la demande : CUIRE_TOUR(passes, clé), puis FICHIER_TOUR('A' | 'B' | 'C'). */
  window.CUIRE_TOUR = async (passes, cle = 'sirocco') => { const { cuireTour, base64 } = await import('./cuisson.js'), j = [], t = performance.now(), bat = IMMEUBLES.find(b => b.cle === cle), tr = await quartier.construire(bat), mx = bat.x + bat.L / 2, mz = bat.z + bat.P / 2, voisins = ville.blocs.filter(b => b.y1 > 8 && b.immeuble !== cle && Math.hypot((b.x0 + b.x1) / 2 - mx, (b.z0 + b.z1) / 2 - mz) < 75).map(b => ({ x0: b.x0 - bat.x, x1: b.x1 - bat.x, y0: -1, y1: Math.min(b.y1, 30), z0: b.z0 - bat.z, z1: b.z1 - bat.z, a: [0.24, 0.20, 0.16] })), boites = [...tr.chantiers.flatMap(c => c.boites), ...voisins, { x0: -60, x1: 80, y0: -0.5, y1: 0.05, z0: -60, z1: 80, a: [0.13, 0.11, 0.09] }], ev = 0.72;
    const d = await cuireTour(renderer, { bat, boites, lampes: tr.chantiers.flatMap(c => c.lampes), soleil: V(...soleil.color.toArray()).multiplyScalar(2.7), dirSoleil: soleil.position.clone().normalize(), ciel: cielVille.clone().multiplyScalar(ev), passes, bornes: [-9, 4.75, 8.98, 13.18, 17.38, 22.2, 99], avance: (k, ms, b, l) => j.push(`${k}: ${b} boîtes ${l} lampes ${ms} ms`) }); installerImmeuble(bat, d); window.FICHIER_TOUR = async n => base64(new Uint8Array(await new Response(new Blob([d[n].slice()]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())); return j.join(' | ') + ' total ' + (performance.now() - t | 0); };

  // ombre des toits : des plaques simples à la place des tôles ondulées
  maison.traverse(o => { if (o.name === 'toles') o.castShadow = false; }); { const L = CM.boites.filter(b => b.q), o = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), L.length), m = new THREE.Matrix4(); L.forEach((b, i) => o.setMatrixAt(i, m.compose(V((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(b.q[0], 0, b.q[1])), V(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0)))); o.castShadow = true; o.name = 'toits'; maison.add(o); }
  // ---- calque 1 : ce que reflètent les flaques
  for (const o of [camion, dehors, ville.groupe, tour5.groupe, ...(quartier?.racines || []), soleil, ...spots]) o.traverse(m => m.layers.enable(1)); maison.children.forEach(o => { if (o !== dedans) o.traverse(m => m.layers.enable(1)); });
  const rendu = creerRendu(renderer, scene, camera, { soleil, phares: spots[0], horizon: bandeHorizon(hdr, tour), sol: sol.userData, qualite, refleter: () => {} }), S = rendu.state;
  const lampes = [...CM.lampes.map(l => ({ ...l, b: 0 })), ...CB.lampes.map(l => ({ ...l, b: 1 }))].map(l => ({ ...l, w: maison.localToWorld(V(...l.p)) })); let courant = 0;
  const secteur = k => { courant = k; lumiere?.courant(k > 0.5 ? 1 : 0); feux.secteur.emissiveIntensity = k * 7; feux.ampoule.emissiveIntensity = k * 14; };

  // ---- le jeu
  etape('Quelqu’un arrive', 0.95); const perso = await chrono('perso', async () => new Perso(await corps, M)); scene.add(perso.racine); perso.racine.traverse(o => o.layers.enable(1)); etape('Quelque chose bouge en ville', 0.95); const corpsMorts = await chrono('morts', () => morts); atelier.fermer();
  const etat = { trappe: 0 }, pickup = new Pickup(camion, terrain), portes = [], monde = new Monde({ hauteur, murs: [...CM.murs, ...CB.murs], sols: [...CM.sols, ...CB.sols], boites: [...CM.boites, ...CB.boites], obstacles, troncs: nature.troncs, camion: pickup, boitesCamion: BOITES }); monde.portes = portes; monde.blocs = ville.blocs; monde.tour = tour5.collisions(); if (quartier) quartier.monde = monde; pickup.appliquer(0.001, { gaz: 0 });
  // le tracteur attend à l'entrée de la grange, tourné vers la cour
  let tracteur = null; if (ranch && !ranch.vides.includes('grange')) { const o = creerTracteur(M); o.position.set(133.5, 0, 0); o.rotation.y = -Math.PI / 2; scene.add(o); o.traverse(m => m.layers.enable(1)); tracteur = new Pickup(o, terrain); tracteur.appliquer(0.016, { gaz: 0 }); monde.engins.push({ v: tracteur, boites: BOITES_TRACTEUR }); }
  const poussiere = new Poussiere(scene, soleil), son = new Son(), arme = new Arme({ scene, M, perso, monde, son, poussiere, spot: { t: 0 } }); await chrono('arme', () => arme.charger(!AVEC_VILLE ? [] : [...tour5.munitions, { x: VILLE.x - 19.5, y: 0.2, z: VILLE.z - 8.2, ry: 0.5, k: -1 }].map(q => ({ ...q, y: Math.max(q.y, monde.sol(q.x, q.z, q.y + 0.3)) })))); const jeu = new Jeu({ arme, renderer, scene, camera, pickup, perso, monde, maison, sol: { userData: terrain }, actions: [...CM.actions, ...CB.actions], lieux: [...CB.lieux, ...CM.lieux], groupe: maison.localToWorld(CB.groupe.clone()), spots, S, secteur, son, poussiere, etat });
  if (AVEC_VILLE) { jeu.horde = new Horde(corpsMorts, { groupe: scene, monde, son, nb: 14, places: tour5.morts, pavillons: [...lot.morts, ...ranch.morts], visible: (b, k) => quartier.voit(b, k) }); quartier.horde = jeu.horde; quartier.arme = arme; }
  // passerelles et tyrolienne entre les toits, puis ce qu'on peut ramasser
  const passerelles = AVEC_VILLE ? creerPasserelles({ scene, M, monde, quartier }) : null; ville.spirale?.brancher(monde, jeu); /* avant de semer : le butin se pose sur ses planchers */ lot?.brancher(monde); ranch?.brancher(monde); jeu.passerelles = passerelles; if (passerelles) jeu.actions.push(...passerelles.actions);
  jeu.inventaire = new Inventaire({ jeu, scene, M, monde }); if (AVEC_VILLE) jeu.inventaire.semer([...(ville.butin || []), ...passerelles.butin, ...lot.butin, ...ranch.butin]);
  if (AVEC_VILLE) jeu.barricades = new Barricades({ jeu, scene, M, monde, entrees: [...ville.entrees, ...lot.entrees, ...ranch.entrees] });
  // histoire, outils, fabrication, terrassement et construction : chaque module reçoit touches, clics et images, et se sauvegarde
  jeu.tracteur = tracteur; /* avant la pelle, qui fait descendre ses roues dans les trous */
  { const o = { jeu, scene, M, monde, maison, nature, perso, sol, solV, terrain, renderer, camera, quartier }; jeu.quartier = quartier;
    jeu.artisanat = new Artisanat(o); jeu.outillage = new Outillage(o); jeu.pelle = new Pelle(o); jeu.construction = new Construction(o); jeu.histoire = new Histoire(o);
    jeu.villages = [await creerFort(o), await creerPerche(o)]; for (const v of jeu.villages) scene.add(v.groupe); jeu.habitants = new Habitants({ ...o, villages: jeu.villages });
    jeu.cachettes = new Cachettes(o); if (AVEC_VILLE) jeu.portes = new Portes({ ...o, entrees: [...ville.entrees, ...lot.entrees, ...lot.portes, ...ranch.entrees, ...ranch.portes], emprises: [...ville.emprises, ...lot.emprises, ...ranch.emprises] }); if (lot) { lot.jeu = jeu; jeu.lotissement = lot; } if (ranch) { ranch.jeu = jeu; jeu.ranch = ranch; ranch.tracteur = tracteur; }
    jeu.modules = [jeu.cachettes, ...(jeu.portes ? [jeu.portes] : []), jeu.histoire, jeu.habitants, { maj: dt => jeu.villages.forEach(v => v.maj?.(dt)) }, jeu.artisanat, jeu.outillage, jeu.pelle, jeu.construction, ...(ville.spirale ? [ville.spirale] : []), ...(lot ? [lot] : []), ...(ranch ? [ranch] : [])];
    jeu.sauvegarde = new Sauvegarde(jeu, { inventaire: jeu.inventaire, outillage: jeu.outillage, pelle: jeu.pelle, construction: jeu.construction, histoire: jeu.histoire, habitants: jeu.habitants, ...(jeu.portes ? { portes: jeu.portes } : {}), ...(lot ? { lotissement: lot } : {}), ...(ranch ? { ranch } : {}) }); }
  // la partie avec histoire commence à l’hôpital : la liste des choses à faire part de là
  const versLaVille = AVEC_VILLE && !DEPART_VILLE; if (versLaVille) { jeu.taches = [['sortie', 'Sortir de Sainte-Odile'], ['maison', 'Rentrer à la maison'], ...jeu.taches.filter(([k]) => k !== 'maison')]; $('taches').innerHTML = jeu.taches.map(([k, t]) => `<li id="t-${k}">${t}</li>`).join(''); }
  if (DEPART_VILLE) $('ailleurs').textContent = 'Reprendre l’histoire';
  const faisceau = tour5.kits[2]?.faisceau, p = V(), pl = V();
  /** Cache ce que la caméra ne peut pas voir et règle brume, halos et reflets. */
  const preparer = () => {
    camera.updateMatrixWorld(); camera.getWorldPosition(p); const ar = auRefuge(p.x); jeu.histoire?.voirRefuge(ar); pl.copy(p); maison.worldToLocal(pl); const chez = pl.x > -4.3 && pl.x < 4.3 && pl.z > -6.2 && pl.z < 0, puits = pl.x > -1.5 && pl.x < 3.4 && pl.z > -6.1 && pl.z < -4.8, sous = (pl.y < -0.45 && Math.abs(pl.x) < 16 && pl.z > -9 && pl.z < 4) || (puits && pl.y < 0.5), loin = Math.hypot(pl.x, pl.z + 3);
    bunker.visible = sous || (etat.trappe > 0.02 && chez) || etat.libre; const dessus = !sous || (puits && pl.y > -3.45 && etat.trappe > 0.02); const vi = AVEC_VILLE && p.x > 200 && !ar ? 1 : 0, vo = !AVEC_VILLE || ar ? 0 : Math.min(1, Math.max(0, (p.x - 150) / 70)); S.voile = vo * vo * (3 - 2 * vo); maison.visible = dessus && p.x < 320; lot?.voir(p, dessus && !ar); ranch?.voir(p, dessus && !ar); ville.groupe.visible = solV.visible = dessus && !ar; const bat = vi ? quartier.suivre(p) : null, actif = bat && quartier.tour, siro = bat?.cle === 'sirocco'; if (quartier) { for (const T of quartier.tours.values()) T.groupe.visible = dessus && !ar; for (const o of quartier.racines) o.visible = dessus && !ar && (o.name !== '' || !quartier.tours.has(o.userData.cle)); } lumiereVille(bat); const et = vi && immeubleDe(p.x, p.y, p.z) === bat ? etageDe(p.x, p.y, p.z) : -1; if (quartier) quartier.voir(p, et); if (vi) S.etage = et; else if (S.etage >= 0) S.etage = -1; dehors.visible = sol.visible = passage.visible = dessus && !ar && !(et >= 0 && et < 5); for (const b of arme.boites) b.o.visible = !b.pris && !!vi && (b.k < 0 || quartier.voit(b.bat, b.k)); const reflet = et < 0 ? null : siro ? (et === 4 ? BASSIN.eau : et === 3 ? TOUR.F[3] + 0.088 : null) : actif.def.reflets?.[et] ?? null; S.eau = reflet ?? EAU; if (jeu.mode === 'libre' && vi) S.dedans = et >= 0 && et < 5 ? 1 : 0; soleil.intensity = 6.4 - 3.7 * S.voile; const ev = S.voile > 0.5; scene.environment = ev ? envVille : envCour; scene.environmentRotation.y = ev ? 0 : tour; scene.environmentIntensity = ev ? 0.72 : 0.62; camion.visible = dessus; dedans.visible = dessus && loin < 45; S.sous = sous ? 1 : 0; if (jeu.mode === 'libre' && !vi) S.dedans = chez || sous ? 1 : 0; S.brume = 1 - 0.6 * S.dedans;
    const L = (vi ? actif.lampes.filter(l => l.k < 0 ? et >= 0 : actif.etages[l.k].visible) : lampes.filter(l => l.b ? bunker.visible && (l.groupe === 1 || courant > 0.5) : dedans.visible).concat(ranch?.groupe.visible && p.x > 60 ? ranch.lampes : [])).map(l => [l.w.distanceToSquared(p), l]).sort((a, b) => a[0] - b[0]); S.halos.forEach((h, i) => { const l = L[i]?.[1]; if (l) { h.p.set(l.w.x, l.w.y, l.w.z, 0); h.c.set(...l.c); } else h.c.set(0, 0, 0); });
    S.corps[0].m.copy(camion.matrixWorld); suivreCamion(camion); spots[0].shadow.autoUpdate = spots[0].intensity > 0 || !spots[0].shadow.map; if (dehors.visible) nature.maj(camera, S.reset); if (et >= 0) return reflet != null; return !sous && (vi ? p.y < 12 : Math.hypot(p.x, p.z) < 27 && p.y < 9);
  };
  const taille = () => { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio, 1.5); renderer.setPixelRatio(r); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); rendu.setSize(Math.round(w * r), Math.round(h * r)); }; addEventListener('resize', taille); taille();
  const image = dt => { S.dt = dt; const r = preparer(); renderer.info.reset(); rendu.render(r); };
  const aller = n => { const v = VUES[n], q = V(...v.cam), c = V(...v.cible); if (v.maison) { maison.localToWorld(q); maison.localToWorld(c); } camera.position.copy(q); camera.lookAt(c); camera.fov = v.fov; camera.updateProjectionMatrix(); S.reset = true; jeu.mode = 'libre'; $('menu').hidden = true; etat.libre = !!v.maison && v.cam[1] < 0.5; };
  let t = 0, avant = performance.now(); const cine = () => { const a = t * 16 | 0, h = x => { const v = Math.sin(x * 91.17) * 43758.5453; return v - Math.floor(v); }; return 0.80 + 0.22 * h(a) * h(Math.floor(t * 2.3)) + 0.10 * Math.sin(t * 1.7); }, pas = dt => { t += dt; G.gTemps.value = t; if (S.etage === 2 && quartier?.actif.cle === 'sirocco') { const c = G.gCine.value = cine(); if (faisceau) faisceau.value = c; } else G.gCine.value = 1; if (S.etage >= 0) quartier.tour.maj(dt); if (versLaVille) { if (jeu.histoire.reveille && !immeubleDe(jeu.x, jeu.y, jeu.z)) jeu.fait.sortie = true; jeu.refuge = jeu.x > 236 ? jeu.refuge ?? PARVIS : jeu.refuge === PARVIS ? undefined : jeu.refuge; /* tombé en ville, on se relève à Sainte-Odile ; à la ferme, chez soi */ } jeu.maj(dt); image(dt); }, boucle = () => { const n = performance.now(), d = Math.min(0.05, (n - avant) / 1000); cadence(n - avant); avant = n; pas(d); };
  // résolution interne : baisse si l'image tarde, remonte prudemment quand le rythme tient
  let som2 = 0, nb = 0, calme = 0, attente = 0; const cadence = ms => { if (ms > 250 || document.hidden) return; som2 += ms; if (++nb < 45) return; const m = som2 / nb; som2 = nb = 0; if (attente > 0) attente--; if (m > 19.5 && S.scale > 0.62) { rendu.setScale(Math.max(0.62, S.scale - (m > 28 ? 0.12 : 0.06))); if (calme < 0) attente = 24; calme = -1; } else if (m < 17.6 && S.scale < 1 && !attente) { if (++calme > 3) { rendu.setScale(Math.min(1, S.scale + 0.06)); calme = -1; } } else if (calme < 0) calme = 0; };
  // les intérieurs sont bâtis à l’approche : la chambre du réveil, et l’étage où l’on s’était arrêté, doivent exister avant de jouer
  if (quartier && jeu.histoire.actif) { const d = jeu.sauvegarde.lire(), j = d?.joueur, la = j?.y > 1.5 && immeubleDe(j.x, j.y, j.z); for (const cle of new Set([...(d?.modules?.histoire?.reveille ? [] : ['hopital']), ...(la ? [la.cle] : [])])) { etape('On ouvre ' + IMMEUBLES.find(b => b.cle === cle).nom, 0.94); await chrono(cle, () => quartier.construire(cle)).catch(e => console.warn(cle + ' : ' + e.message)); } }
  etape('Presque prêt', 0.96); await chrono('compilation', async () => { etat.trappe = 1; bunker.visible = true; await renderer.compileAsync(scene, camera); etat.trappe = 0; }); pas(0.016); $('attente').classList.add('fini'); $('menu').hidden = false; renderer.setAnimationLoop(boucle);
  if (DEPART_VILLE) arme.sortie = true; if (DEPART_VILLE) jeu.arriver(VILLE.x - 22, VILLE.z - 9.4, 1.0, VILLE.x + 6.5, VILLE.z + 2.6, -PI2 + 0.25);
  { const cle = params.get('etage'), bat = IMMEUBLES.find(b => b.etages.some(e => e.cle === cle)); if (DEPART_VILLE && bat) { etape('On ouvre ' + bat.nom, 0.98); await quartier.construire(bat); quartier.actif = bat; const k = bat.etages.findIndex(e => e.cle === cle); jeu.x = bat.x + 4.7; jeu.z = bat.z + bat.P - 6.3; jeu.y = jeu.py = jeu.pivotY = monde.sol(jeu.x, jeu.z, (k < 5 ? TOUR.F[k] : TOUR.TOIT) + 0.3); jeu.cap = jeu.cy = 2.2; } }
  window.GAME = { THREE, passage, terrain, quartier, arme, tour5, ville, solV, jeu, perso, pickup, monde, ranch, renderer, scene, camera, camion, maison, dedans, bunker, M, CM, CB, A, G, S, rendu, nature, sol, decor, obstacles, spots, temps, VUES, secteur, soleil, feux, etat, stop() { renderer.setAnimationLoop(null); $('attente').hidden = true; }, start() { avant = performance.now(); renderer.setAnimationLoop(boucle); }, view: aller, advance(n) { for (let i = 0; i < n; i++) pas(1 / 60); }, stats: () => ({ appels: renderer.info.render.calls, tri: renderer.info.render.triangles, echelle: S.scale }) }; window.__ready = true;
}
start().catch(e => { console.error(e); $('etape').textContent = 'La scène n’a pas pu démarrer : ' + e.message; window.__error = String(e.stack || e); });
