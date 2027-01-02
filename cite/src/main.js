// Néréide : une cité sur l'océan. On commence à pied dans le hall de la flèche ; F pour survoler la ville.
// Dans la salle de l'anneau, trois planètes (src/mondes/). Sous la cité, la base des abysses (src/abysses/) ; sur une
// jetée, le hangar (src/hangar.js) : l'ascenseur de la tour mène aux deux, chargés à la première visite
// (src/descente.js), et le vaisseau va de l'un à l'autre, sous l'eau comme au-dessus de la ville (src/envol.js).
import * as THREE from 'three';
import { clamp } from '../../src/util.js';
import { creerCiel, HORIZON, SOLEIL } from './ciel.js';
import { creerMer } from './mer.js';
import { batirCite } from './cite.js';
import { texturesVitraux, NIVEAUX, BALCONS, indice, distances, NORMALE, EP, NOYAU } from './tour.js';
import { creerInterieur } from './interieur.js';
import { creerJoueur } from './joueur.js';
import { ANNEAU } from './niveaux/portail.js';
import { creerRelais } from './mondes/physique.js';
import { creerAnneau } from './mondes/anneau.js';
import { creerVoyage } from './mondes/voyage.js';
import { destinationsDepuis, chargerPlanete } from './mondes/planetes/index.js';
import { PROFILS, choisirQualite, changerQualite, menuQualite } from './qualite.js';
import { creerRendu, OCCLUSION } from './rendu.js';
import { creerRefletSol } from './reflets-sol.js';
import { finesse } from './matieres.js';
import { creerDescente } from './descente.js';
import { creerHangar } from './hangar.js';
import { DECALAGE } from './raccord.js';

const params = new URLSearchParams(location.search), $ = id => document.getElementById(id);
const VIEWS = {
  reference: { cam: [0, 390, 1800], vers: [0, 60.5, 0] },
  rasante: { cam: [-720, 34, 780], vers: [0, 120, 0] },
  centre: { cam: [430, 215, 650], vers: [-20, 195, -20] },
  pres: null,   // cadré sur un pont et un jardin réellement construits
  vitraux: { cam: [75, 235, 250], vers: [0, 229, 0] },
};
// cadrages intérieurs (pour les captures) et personnage mis en scène
const PHOTOS = {
  hall: { cam: [0.4, 48.75, 21.2], vers: [0.75, 49.7, 0], fov: 56 },
  nef: { cam: [-6, 193.2, -3.5], vers: [0.5, 209, 23], fov: 74 },
};
const SURFACE = -DECALAGE.y;       // la mer, en hauteur des abysses
const DEPART = { x: 0, y: NIVEAUX[0].y, z: 20, yaw: 0, pitch: -0.06, vue: 'ext' };
const AIDE = {
  vol: 'Clic : regarder (Échap pour sortir) · <b>ZQSD / WASD / flèches</b> voler · <b>Espace</b> monter · <b>C</b> descendre · <b>Maj</b> vite · molette : vitesse · <b>1</b> vue d\'ensemble <b>2</b> au ras de l\'eau <b>3</b> le centre <b>4</b> jardins et ponts · <b>F</b> retour dans la tour · <b>G</b> qualité · <b>H</b> masquer',
  pied: 'Clic : regarder (Échap pour sortir) · <b>ZQSD / WASD / flèches</b> marcher · <b>Maj</b> courir · <b>Espace</b> sauter · <b>V</b> vue subjective / extérieure · <b>E</b> ascenseur, pupitre de l\'anneau · <b>F</b> survoler la cité · <b>G</b> qualité · <b>H</b> masquer',
  abysses: 'Clic : regarder (Échap pour sortir) · <b>ZQSD / WASD / flèches</b> marcher · <b>Maj</b> courir · <b>Espace</b> sauter · <b>V</b> vue subjective / extérieure · <b>E</b> s’asseoir aux commandes, ascenseur · <b>G</b> qualité · <b>H</b> masquer',      // au sas comme au hangar
  bord: 'Clic : regarder (Échap pour sortir) · <b>ZQSD / WASD / flèches</b> avancer et virer · <b>Espace</b> monter · <b>C</b> descendre · <b>Maj</b> vite · <b>F</b> projecteurs · <b>V</b> cockpit / extérieur · <b>E</b> s’amarrer, rentrer au hangar, se poser · <b>G</b> qualité · <b>H</b> masquer',
  planete: 'Clic : regarder (Échap pour sortir) · <b>ZQSD / WASD / flèches</b> marcher · <b>Maj</b> courir · <b>Espace</b> sauter · <b>V</b> vue subjective / extérieure · <b>E</b> pupitre de l\'anneau (retour vers Néréide) · <b>G</b> qualité · <b>H</b> masquer',
};

async function start() {
  const q = choisirQualite(params), profil = PROFILS[q];
  finesse(profil.finesse);                                        // avant toute texture calculée
  const renderer = new THREE.WebGLRenderer({ antialias: profil.antialias, powerPreference: 'high-performance' });
  const ratio = () => profil.pixels(devicePixelRatio);
  renderer.setPixelRatio(ratio()); renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = profil.ombres; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);

  // deux scènes : la ville (unités de centaines de mètres) et l'intérieur de la flèche (à hauteur d'homme)
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 3, 70000);
  const oeil = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.08, 600);
  scene.fog = new THREE.FogExp2(HORIZON, 0.000115);
  const step0 = async s => { $('label').textContent = s; await new Promise(res => setTimeout(res, 0)); };

  await step0('Ciel…');
  // deux voûtes : la mer ne reflète que la première (calque 0), sans nuages, pour rester d'un bleu uni
  const ciel = creerCiel(0, profil.octaves), nuages = creerCiel(1, profil.octaves); nuages.layers.set(1); nuages.renderOrder = -0.5; camera.layers.enable(1); scene.add(ciel, nuages);
  // environnement : le ciel lui-même, pour que le métal le reflète
  const pmrem = new THREE.PMREMGenerator(renderer), env = new THREE.Scene(); env.add(creerCiel(1));
  scene.environment = pmrem.fromScene(env, 0, 1, 60000).texture; scene.environmentIntensity = 0.6; pmrem.dispose();

  const soleil = new THREE.DirectionalLight(0xffe7c8, 6.2);
  soleil.position.copy(SOLEIL).multiplyScalar(2200); soleil.castShadow = true;
  Object.assign(soleil.shadow.camera, { left: -960, right: 960, top: 960, bottom: -960, near: 800, far: 3800 });
  soleil.shadow.mapSize.setScalar(Math.min(profil.ombreVille, renderer.capabilities.maxTextureSize)); soleil.shadow.bias = -0.0002; soleil.shadow.normalBias = 0.5;
  if (q === 'ultra') { soleil.shadow.radius = 2; soleil.shadow.normalBias = 0.35; }
  scene.add(soleil, new THREE.HemisphereLight(0xb4d2f0, 0x3a4c60, 0.75));

  const vitraux = texturesVitraux();
  await step0('Océan…'); const mer = creerMer(scene, q);
  const aniso = Math.min(profil.aniso, renderer.capabilities.getMaxAnisotropy());
  await step0('Cité…'); const cite = batirCite(scene, q, aniso, vitraux), hangar = creerHangar(scene);
  camera.layers.enable(4); camera.layers.enable(5);            // le vaisseau et la flotte (envol.js)
  await step0('La tour…'); const interieur = creerInterieur(renderer, vitraux, q), monde = interieur.monde;
  await step0('L’anneau…');
  const anneau = creerAnneau({ scene: interieur.salle('anneau'), position: new THREE.Vector3(ANNEAU.x, ANNEAU.y, ANNEAU.z), cap: ANNEAU.cap, rayon: ANNEAU.rayon, destinations: destinationsDepuis('nereide'), aniso });
  monde.brancher('anneau', anneau);
  if (profil.salles) interieur.ombrer();                          // avant le personnage, qui règle lui-même ses ombres
  // le relais : le personnage reste le même quand le monde sous ses pieds change
  await step0('Personnage…'); const relais = creerRelais(monde), joueur = creerJoueur(interieur.scene, relais);

  // --- état : à pied, en survol, ou cadrage intérieur fixe ---
  const etat = { mode: 'pied', vol: { pos: new THREE.Vector3(), yaw: 0, pitch: 0, vitesse: 140 }, yaw: 0, pitch: 0 }, keys = new Set();
  VIEWS.pres = cite.pres;
  const rendu = creerRendu(renderer, profil.effets), reflet = profil.refletSol ? creerRefletSol(renderer, interieur.solsPolis) : null;
  /** Avant de recharger pour changer de qualité : où l'on est, pour s'y retrouver. */
  const REPRISE = 'nereide.reprise';
  const menu = menuQualite({ element: $('qualite'), courant: q, choisir: neuf => {
    const { vol } = etat, a = descente.lieu ? descente.carte : null, s = a?.pilotage ? a.sousmarin.etat : null;
    const abysses = a && { decouvertes: [...a.decouvertes], bord: s && { pos: s.pos.toArray(), yaw: s.yaw, pitch: s.pitch, vue: s.vue, projecteurs: s.projecteurs, phase: s.phase, quai: s.lieuQuai, pose: s.pose } };
    try {
      sessionStorage.setItem(REPRISE, JSON.stringify({ mode: etat.mode, lieu: descente.lieu ?? voyage.lieu, abysses, p: joueur.pos.toArray(), cap: joueur.etat.cap, vue: vueAvant ?? joueur.etat.vue, yaw: etat.yaw, pitch: etat.pitch,
        vol: { pos: vol.pos.toArray(), yaw: vol.yaw, pitch: vol.pitch, vitesse: vol.vitesse }, vu: etat.vu, retour: etat.retour, cabine: [monde.cab.y, monde.cab.niveau] }));
    } catch { /* stockage refusé : on repartira du hall */ }
    renderer.setAnimationLoop(null); rendu.dispose(); reflet?.dispose(); $('label').textContent = 'Changement de qualité…'; $('loading').hidden = false;
    changerQualite(neuf);
  } });
  const aide = () => {
    const a = descente.lieu ? descente.carte : null;
    $('help').innerHTML = a ? (a.pilotage ? AIDE.bord : `${AIDE.abysses}<br>${descente.credit}`) : AIDE[etat.mode === 'vol' ? 'vol' : voyage.planete ? 'planete' : 'pied'];
  };
  const voyage = creerVoyage({
    renderer, q, joueur, relais, oeil, origine: { scene: interieur.scene, monde, anneau, exposition: 0.8 },
    surArrivee: ({ yaw, pitch }) => { etat.yaw = yaw; etat.pitch = pitch; joueur.cadrer(oeil, yaw, pitch); aide(); },
  });
  // l'ascenseur de la flèche descend aussi jusqu'à la base sous-marine (0)
  let avis = '', finAvis = 0;
  const descente = creerDescente({
    renderer, q, aniso, joueur, relais, oeil, rendu, tour: { scene: interieur.scene, monde }, voile: $('voile'),
    hangar, ville: { scene, camera, rendre: cam => dehors(cam), volumes: cite.volumes },
    surHangar: () => auPoste(),
    surVue: ({ yaw, pitch, fov }) => { etat.yaw = yaw; etat.pitch = pitch; ouverture(fov); aide(); },
    surRemonter: () => remonter(0),
    surEchec: () => { avis = 'Trajet impossible : la base et le hangar n’ont pas pu être chargés.'; finAvis = performance.now() + 6000; },
  });
  /** Les vues et les mises en place sont celles de Néréide : on y revient d'abord. */
  const rentrer = () => { descente.remonterImmediat(); cabine(); if (voyage.planete) voyage.allerImmediat('nereide'); };
  const regard = (de, vers) => { const d = new THREE.Vector3(...vers).sub(new THREE.Vector3(...de)).normalize(); return [Math.atan2(-d.x, -d.z), Math.asin(d.y)]; };
  const ouverture = fov => { oeil.fov = fov; oeil.updateProjectionMatrix(); };
  const ouvertureAPied = () => ouverture(joueur.etat.vue === 'subj' ? 72 : 62);
  /** Pose le personnage à pied, regard compris. */
  function poser(x, y, z, cap, yaw, pitch) {
    etat.yaw = yaw; etat.pitch = pitch; joueur.placer(x, y, z, cap); joueur.cadrer(oeil, yaw, pitch); ouvertureAPied(); aide();
  }
  /** Sorti de l'ascenseur du sas. */
  const auSas = ({ arrivee: a }) => poser(a.x, a.y, a.z, a.yaw + Math.PI, a.yaw, -0.05);
  /** La cabine est à l'étage j, le voyageur dedans, face à la porte. */
  function dansLaCabine(j) {
    const { y } = NIVEAUX[j];
    Object.assign(monde.cab, { y, niveau: j, porte: 1, v: 0 });
    poser(NOYAU.x, y, NOYAU.z + 0.9, 0, Math.PI, -0.06);
  }
  const remonter = j => descente.remonter(() => dansLaCabine(j));
  /** Sorti de l'ascenseur du hangar. */
  const auHangar = () => { const a = hangar.arrivee(); poser(a.x, a.y, a.z, a.cap, a.yaw, -0.05); };
  /** Debout derrière le fauteuil, dans le vaisseau rentré au hangar. */
  const auPoste = () => { const a = hangar.debarquement(); poser(a.x, a.y, a.z, a.cap, a.yaw, -0.12); };
  const descendre = () => { $('qualite').hidden = true; avis = ''; descente.descendre(() => auSas(descente.carte)); };
  const versLeHangar = () => { $('qualite').hidden = true; avis = ''; descente.monterAuHangar(auHangar); };
  function mode(m) {
    etat.mode = m; keys.clear();
    aide(); $('invite').hidden = true;
    joueur.corps.visible = m === 'pied'; interieur.tache.visible = m === 'pied';
  }
  function view(name) {
    rentrer();
    if (PHOTOS[name]) {
      const p = PHOTOS[name]; mode('photo'); ouverture(p.fov);
      oeil.position.set(...p.cam); [etat.yaw, etat.pitch] = regard(p.cam, p.vers); oeil.rotation.set(etat.pitch, etat.yaw, 0, 'YXZ');
      return;
    }
    if (name === 'perso') return pied({ x: -2.6, z: 13, yaw: 0.35, pitch: -0.1, cap: 2.5 });
    const v = typeof name === 'object' ? name : VIEWS[name]; if (!v) throw new Error('vue inconnue ' + name);
    mode('vol'); etat.vol.pos.set(...v.cam); [etat.vol.yaw, etat.vol.pitch] = regard(v.cam, v.vers);
  }
  async function reprendre() {
    let r = null;
    try { r = JSON.parse(sessionStorage.getItem(REPRISE)); sessionStorage.removeItem(REPRISE); } catch { /* rien à reprendre */ }
    if (!r) return;
    if (r.lieu === 'abysses' || r.lieu === 'hangar') return reprendreAilleurs(r);
    if (r.lieu !== 'nereide') { await chargerPlanete(r.lieu); voyage.allerImmediat(r.lieu); }
    else [monde.cab.y, monde.cab.niveau] = r.cabine;
    joueur.etat.vue = r.vue; joueur.placer(...r.p, r.cap);
    etat.yaw = r.yaw; etat.pitch = r.pitch; etat.vu = r.vu; etat.retour = r.retour;
    etat.vol.pos.set(...r.vol.pos); Object.assign(etat.vol, { yaw: r.vol.yaw, pitch: r.vol.pitch, vitesse: r.vol.vitesse });
    joueur.cadrer(oeil, etat.yaw, etat.pitch); ouverture(r.vue === 'subj' ? 72 : 62);
    mode(r.mode === 'vol' ? 'vol' : 'pied');
  }
  /** Après un changement de qualité aux abysses ou au hangar : à pied au même endroit, ou aux commandes là où l'on était. */
  async function reprendreAilleurs(r) {
    joueur.etat.vue = r.vue; etat.vu = r.vu; etat.retour = r.retour;
    const b = r.abysses.bord, but = b ? (b.quai === 'hangar' ? 'hangar' : 'abysses') : r.lieu;
    try { await descente.allerImmediat(but, () => (but === 'hangar' ? auHangar() : auSas(descente.carte))); }
    catch (e) { console.error(e); return; }                     // on reste dans le hall
    const a = descente.carte;
    r.abysses.decouvertes.forEach(id => a.decouvertes.add(id));
    mode('pied');
    if (!b) return poser(...r.p, r.cap, r.yaw, r.pitch);
    if (b.phase === 'ouverture') return;                        // il rentrait : on le retrouve à quai
    const s = a.sousmarin.etat, manoeuvre = b.phase === 'fermeture';
    a.embarquer(etat, { immediat: !manoeuvre });
    s.projecteurs = b.projecteurs; s.vue = b.vue;
    if (!manoeuvre) { s.pos.set(...b.pos); s.yaw = b.yaw; s.pitch = b.pitch; s.vel.set(0, 0, 0); s.pose = b.pose; etat.yaw = r.yaw; etat.pitch = r.pitch; }
    ouverture(s.vue === 'cockpit' ? 72 : 62);
    for (let i = 0; i < 90; i++) a.cadrer(oeil, etat, 1 / 30);
    aide();
  }
  /** Replace le personnage à pied (départ du hall par défaut). */
  function pied(o = {}) {
    const p = { ...DEPART, ...o };
    rentrer();
    mode('pied'); etat.yaw = p.yaw; etat.pitch = p.pitch; joueur.etat.vue = p.vue;
    joueur.placer(p.x, p.y, p.z, p.cap ?? p.yaw + Math.PI); joueur.cadrer(oeil, etat.yaw, etat.pitch); ouverture(p.vue === 'subj' ? 72 : 62);
  }

  const niveauCourant = y => NIVEAUX.reduce((b, n, i) => n.y - 1 <= y ? i : b, 0);
  function ascenseur() {
    const p = joueur.pos;
    if (monde.dansCabine(p)) { if (monde.cab.v === 0) monde.appeler((monde.cab.niveau + 1) % NIVEAUX.length); }
    else if (monde.devantPorte(p)) monde.appeler(niveauCourant(p.y));
  }

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey) return;
    keys.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    // pendant la plongée ou la remontée, seul H répond
    if (descente.enTransit) { if (e.code === 'KeyH' && !e.repeat) $('hud').hidden = !$('hud').hidden; return; }
    if (!e.repeat && menu.touche(e.code)) { keys.delete(e.code); return; }
    if (descente.lieu) { if (!e.repeat) touchesDessous(e.code); return; }
    // l'anneau d'abord : E au pupitre puis un chiffre (il ne consomme rien ailleurs ; pendant la traversée, il retient E)
    if (etat.mode === 'pied' && !e.repeat && voyage.touche(e.code)) return;
    const ici = !voyage.planete;   // ascenseur et survol n'existent qu'à Néréide
    if (!e.repeat && etat.mode === 'pied' && ici && monde.dansCabine(joueur.pos)) {
      if (/^(?:Digit|Numpad)0$/.test(e.code)) return descendre();
      if (e.code === 'KeyB') return versLeHangar();
    }
    const chiffre = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    if (chiffre) {
      if (etat.mode === 'vol') { if (chiffre <= 4) view(Object.keys(VIEWS)[chiffre - 1]); }
      else if (etat.mode === 'pied' && ici && monde.dansCabine(joueur.pos) && chiffre <= NIVEAUX.length) monde.appeler(chiffre - 1);
    }
    if (e.repeat) return;
    if (e.code === 'KeyF' && ici && !voyage.enTransit) {
      if (etat.mode === 'vol') { mode('pied'); ouverture(joueur.etat.vue === 'subj' ? 72 : 62); etat.yaw = etat.retour?.[0] ?? 0; etat.pitch = etat.retour?.[1] ?? 0; }
      else { etat.retour = [etat.yaw, etat.pitch]; if (!etat.vu) { view('reference'); etat.vu = true; } else mode('vol'); }
    }
    if (e.code === 'KeyV' && etat.mode === 'pied') changerVue();
    if (e.code === 'KeyE' && etat.mode === 'pied' && ici) ascenseur();
    if (e.code === 'KeyH') $('hud').hidden = !$('hud').hidden;
  });
  function changerVue() { if (vueAvant !== null) return; joueur.etat.vue = joueur.etat.vue === 'subj' ? 'ext' : 'subj'; ouvertureAPied(); }
  /** Aux commandes, la carte prend E, V et F. À pied aux abysses ou au hangar, F ne fait rien : pas de survol. */
  function touchesDessous(code) {
    if (code === 'KeyH') { $('hud').hidden = !$('hud').hidden; return; }
    const a = descente.carte, auHangarAPied = descente.lieu === 'hangar' && !a.pilotage;
    if (auHangarAPied) {
      if (code === 'KeyE' && hangar.presSiege(joueur.pos)) return a.embarquer(etat);
      if (code === 'KeyE' && hangar.presAscenseur(joueur.pos)) return remonter(0);
    } else if (a.touche(code, etat) || a.pilotage) return;
    const ascenseurProche = auHangarAPied ? hangar.presAscenseur(joueur.pos) : a.presAscenseur(joueur.pos);
    const n = /^(?:Digit|Numpad)([0-9])$/.exec(code)?.[1];
    if (code === 'KeyV') changerVue();
    else if (!ascenseurProche) return;
    else if (n > 0 && n <= NIVEAUX.length) remonter(n - 1);
    else if (n === '0' && auHangarAPied) descendre();
    else if (code === 'KeyB' && !auHangarAPied) versLeHangar();
  }
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  renderer.domElement.addEventListener('click', () => renderer.domElement.requestPointerLock()?.catch?.(() => { }));
  addEventListener('mousemove', e => {
    if (document.pointerLockElement !== renderer.domElement || etat.mode === 'photo') return;
    const a = etat.mode === 'vol' ? etat.vol : etat, borne = etat.mode === 'vol' ? 1.5 : descente.lieu && descente.carte.pilotage ? 1.05 : 1.35;
    a.yaw -= e.movementX * 0.0022; a.pitch = clamp(a.pitch - e.movementY * 0.0022, -borne, borne);
  });
  addEventListener('wheel', e => { if (etat.mode === 'vol') etat.vol.vitesse = clamp(etat.vol.vitesse * (e.deltaY < 0 ? 1.15 : 0.87), 20, 900); });

  const resize = () => {
    for (const c of [camera, oeil]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); }
    renderer.setPixelRatio(ratio()); renderer.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', resize);

  let t = 0, last = performance.now(), fps = 60;
  const k = (...codes) => codes.some(c => keys.has(c)) ? 1 : 0;
  const commandes = () => voyage.fige || descente.fige ? { av: 0, cote: 0, course: 0, saut: 0, haut: 0 }
    : { av: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), cote: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), course: k('ShiftLeft', 'ShiftRight'), saut: k('Space'), haut: k('Space') - k('KeyC') };

  function dehors(cam) { renderer.toneMappingExposure = 1; ciel.position.copy(cam.position); nuages.position.copy(cam.position); mer(t, cam.position.y); hangar.trier(cam.position, renderer); renderer.render(scene, cam); }
  // à bord du vaisseau au mouillage, la caméra par-dessus l'épaule traverserait la coque : on passe d'office en vue
  // subjective, et l'on retrouve la vue d'avant en sortant
  let vueAvant = null;
  function cabine() {
    const a = descente.lieu ? descente.carte : null, p = joueur.pos;
    if (a?.pilotage) return;                             // aux commandes, le vaisseau a ses propres vues
    const dedans = !!a && (descente.lieu === 'hangar' ? hangar.dansCabine(p) : a.plan.dansCabine(p.x, p.z));
    if (dedans === (vueAvant !== null)) return;
    if (dedans) { vueAvant = joueur.etat.vue; joueur.etat.vue = 'subj'; } else { joueur.etat.vue = vueAvant; vueAvant = null; }
    ouvertureAPied();
  }
  // dedans, on garde une pénombre chaude
  function dedans() {
    renderer.toneMappingExposure = 0.8;
    if (profil.salles) renderer.shadowMap.needsUpdate = true;     // celles des salles suivent le personnage
    const etage = NIVEAUX[niveauCourant(oeil.position.y)];
    reflet?.rendre(interieur.scene, oeil, interieur.estPoli(etage.id) ? etage.y : null);
    renderer.render(interieur.scene, oeil);
  }

  // Quand faut-il dessiner la ville derrière l'intérieur ? Au belvédère (à l'air libre), et sur la salle de contrôle
  // dès qu'on est sorti sur un balcon ou qu'une baie est dans le champ.
  const CONTROLE = NIVEAUX[indice('controle')], BELVEDERE = NIVEAUX[indice('belvedere')];
  const baies = BALCONS.map(b => {
    const [nx, nz] = NORMALE[b.face], d = distances(b.ap)[b.face], boite = new THREE.Box3();
    for (const s of [-1, 1]) for (const [prof, alt] of [[-EP, 0], [0, b.haut]]) boite.expandByPoint(new THREE.Vector3(nx * (d + prof) + nz * (b.u + s * b.w / 2), b.y + alt, nz * (d + prof) - nx * (b.u + s * b.w / 2)));
    return boite;
  });
  const champ = new THREE.Frustum(), projection = new THREE.Matrix4(), murInterieur = distances(CONTROLE.ap, EP);
  function aCielOuvert() {
    const p = oeil.position;
    if (p.y > BELVEDERE.y - 1) return true;
    if (p.y < CONTROLE.y - 1) return false;
    if (NORMALE.some(([nx, nz], k) => nx * p.x + nz * p.z > murInterieur[k] - 0.2)) return true;   // dans la baie ou dehors
    oeil.updateMatrixWorld();
    champ.setFromProjectionMatrix(projection.multiplyMatrices(oeil.projectionMatrix, oeil.matrixWorldInverse));
    return baies.some(b => champ.intersectsBox(b));
  }

  function dessinerNereide() {
    if (etat.mode === 'vol') {
      const a = etat.vol;
      camera.layers.enable(2); camera.layers.enable(3); camera.fov = 40; camera.near = 3; camera.updateProjectionMatrix(); camera.position.copy(a.pos); camera.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
      dehors(camera);
      return;
    }
    interieur.actualiser(etat.mode === 'pied' ? joueur.pos : oeil.position, oeil.position);
    // salle fermée : ni la ville ni la mer (et son reflet) ne sont calculées
    if (aCielOuvert()) {
      camera.layers.disable(2);
      if (oeil.position.y > BELVEDERE.y - 1) camera.layers.enable(3); else camera.layers.disable(3);   // les balcons, vus d'en haut
      camera.fov = oeil.fov; camera.near = 1.2; camera.updateProjectionMatrix(); camera.position.copy(oeil.position); camera.quaternion.copy(oeil.quaternion);
      dehors(camera); camera.near = 3;
      interieur.scene.background = null; renderer.autoClear = false; renderer.clearDepth();
      dedans(); renderer.autoClear = true;
    } else { interieur.scene.background = interieur.FOND; dedans(); }
  }

  /** Un pas aux abysses, au hangar ou aux commandes du Cauri. */
  function avancerDessous(dt) {
    const a = descente.carte, c = commandes();
    if (a.pilotage) { a.piloter(dt, c, etat); a.cadrer(oeil, etat, dt); }
    else { joueur.avancer(dt, c, etat.yaw); cabine(); joueur.cadrer(oeil, etat.yaw, etat.pitch); }
    a.actualiser(dt, joueur.pos, oeil);
    if (a.pilotage || descente.lieu === 'hangar') descente.envol.actualiser(dt);
  }
  /** D'après la caméra : de la ville (au hangar, en vol) ou de sous la mer. */
  function dessinerDessous() {
    const a = descente.carte, envol = descente.envol;
    const aAir = a.pilotage ? oeil.position.y > SURFACE : descente.lieu === 'hangar';
    envol.traverser(a.pilotage ? aAir : null);
    if (aAir) return envol.dessiner(oeil);
    renderer.toneMappingExposure = a.exposition;
    rendu.image(() => renderer.render(a.scene, oeil), oeil, OCCLUSION.abysses);
  }

  const step = dt => {
    if (descente.opaque) return;                          // derrière le voile, rien à dessiner
    t += dt; renderer.info.reset();
    if (descente.lieu) { avancerDessous(dt); dessinerDessous(); return; }     // ni la tour ni la ville ne sont calculées
    cabine();
    if (etat.mode === 'vol') {
      const a = etat.vol, { av, cote } = commandes(), haut = k('Space') - k('KeyC');
      const v = a.vitesse * (k('ShiftLeft', 'ShiftRight') ? 4 : 1) * dt, cp = Math.cos(a.pitch), sy = Math.sin(a.yaw), cy = Math.cos(a.yaw);
      a.pos.x += (-sy * cp * av + cy * cote) * v; a.pos.z += (-cy * cp * av - sy * cote) * v; a.pos.y += (Math.sin(a.pitch) * av + haut) * v;
      a.pos.y = clamp(a.pos.y, 4, 2500); a.pos.x = clamp(a.pos.x, -6000, 6000); a.pos.z = clamp(a.pos.z, -6000, 6000);
    } else if (etat.mode === 'pied') { joueur.avancer(dt, commandes(), etat.yaw); joueur.cadrer(oeil, etat.yaw, etat.pitch); }
    voyage.actualiser(dt);                               // l'anneau, la traversée, la planète
    const planete = voyage.planete, vol = !planete && etat.mode === 'vol';
    rendu.image(() => { if (!voyage.rendre(oeil)) dessinerNereide(); },          // sur une planète, ni la tour ni la ville ne sont calculées
      vol ? camera : oeil, planete ? OCCLUSION.planete : vol ? OCCLUSION.ville : OCCLUSION.salle);
    voyage.dessinerVoile();
  };

  function affichage() {
    const p = joueur.pos, marche = etat.mode === 'pied', planete = voyage.planete, a = descente.lieu ? descente.carte : null;
    const enVol = a?.pilotage && (a.sousmarin.etat.pos.y > SURFACE || a.sousmarin.etat.lieuQuai === 'hangar' && a.sousmarin.etat.phase !== 'vol');
    const lieu = enVol ? ' · à bord du Cauri, au-dessus de la mer'
      : descente.lieu === 'hangar' && !a.pilotage ? ' · Hangar des Cauris'
      : a ? ` · Abysses · ${a.pilotage ? 'à bord du Cauri' : a.plan.pieceEn(p.x, p.z)?.nom ?? 'base sous-marine'} · découvertes ${a.decouvertes.size}/${a.sites.length}`
      : planete ? ` · ${planete.nom}` : etat.mode === 'vol' ? '' : ` · ${NIVEAUX[niveauCourant(marche ? p.y : oeil.position.y)].nom}${marche ? ` (${Math.round(p.y - NIVEAUX[0].y)} m)` : ''}`;
    $('status').textContent = `${Math.round(fps)} images/s · qualité ${q}${lieu}`;
    const etages = () => NIVEAUX.map((n, i) => `<b>${i + 1}</b> ${n.nom}`).join(' · ');
    let invite = '';
    if (descente.enTransit) invite = '';
    else if (descente.lieu === 'hangar' && !a.pilotage) {
      if (hangar.presSiege(p)) invite = '<b>E</b> : s’asseoir aux commandes';
      else if (hangar.aBord(p)) invite = 'Les commandes sont à l’avant, passé la cloison';
      else if (hangar.presRampe(p)) invite = 'Montez à bord du <b>Cauri</b> par la rampe';
      else if (hangar.presAscenseur(p)) invite = `<b>Ascenseur</b> · E : retour au hall<br>${etages()} · <b>0</b> Abysses`;
    } else if (a) invite = !a.pilotage && a.presAscenseur(p) ? `<b>Ascenseur</b> · E : remonter au hall<br>${etages()} · <b>B</b> Hangar` : a.invite(p);
    else if (performance.now() < finAvis) invite = avis;
    else if (marche && !planete && monde.dansCabine(p)) invite = `<b>Ascenseur</b> · E : niveau suivant<br>${etages()} · <b>0</b> Abysses · <b>B</b> Hangar`;
    else if (marche && !planete && monde.devantPorte(p) && !(monde.cab.v === 0 && Math.abs(monde.cab.y - p.y) < 0.6)) invite = monde.cab.v ? 'L’ascenseur arrive…' : '<b>E</b> : appeler l’ascenseur';
    else if (marche && (planete || Math.abs(p.y - ANNEAU.y) < 3)) invite = voyage.invite();
    $('invite').classList.toggle('bord', !!a?.pilotage);
    if ($('invite').innerHTML !== invite) $('invite').innerHTML = invite;
    $('invite').hidden = !invite;
  }

  await step0('Lumières…');
  view('reference'); renderer.shadowMap.needsUpdate = true; await renderer.compileAsync(scene, camera); step(0);
  await renderer.compileAsync(interieur.scene, oeil);
  pied();

  const loop = () => {
    const now = performance.now(), ms = now - last; last = now; fps = fps * 0.95 + 0.05 * 1000 / Math.max(ms, 1);
    step(Math.min(0.05, ms / 1000)); affichage();
  };
  renderer.setAnimationLoop(loop);

  window.GAME = {
    renderer, rendu, scene, camera, oeil, view, pied, cite, interieur, monde, joueur, etat, voyage, anneau, relais, descente, hangar,
    advance(n, dt = 1 / 30) { for (let i = 0; i < n; i++) step(dt); affichage(); },
    /** Fait avancer la physique sans rien dessiner (parcours automatiques). */
    simuler(n, dt = 1 / 60) {
      for (let i = 0; i < n; i++) if (descente.lieu) avancerDessous(dt); else { joueur.avancer(dt, commandes(), etat.yaw); voyage.actualiser(dt); }
      if (!descente.lieu) joueur.cadrer(oeil, etat.yaw, etat.pitch);
    },
    stats() {
      const { render, memory, programs } = renderer.info;
      return { calls: render.calls, tris: render.triangles, geometries: memory.geometries, textures: memory.textures, programmes: programs.length, lieu: descente.lieu ?? voyage.lieu, ...cite.stats, quality: q };
    },
    stop() { renderer.setAnimationLoop(null); }, start() { last = performance.now(); renderer.setAnimationLoop(loop); },
  };
  if (params.has('view')) view(params.get('view'));
  await reprendre();
  $('loading').hidden = true; $('hud').hidden = false; window.__ready = true;
  // le jeu tourne : la flotte et l'intérieur du hangar se chargent derrière
  setTimeout(() => hangar.habiller({ renderer, q, aniso, camera: oeil, amorcer: d => rendu.amorcer(d) }).catch(e => console.error(e)), 500);
}
start().catch(e => { console.error(e); $('label').textContent = 'Erreur : ' + e.message; window.__error = String(e.stack || e); });
