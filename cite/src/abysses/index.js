// Les abysses de Néréide : la base sous la cité, son océan et le Cauri, petit sous-marin d'exploration.
// Carte autonome : aucune écoute d'événement, aucun élément de page. Banc d'essai et exemple complet : banc.js
// (cite/abysses.html).
//
// API
//   const a = creerAbysses({ renderer, q = 'high', aniso, joueur, surRemonter, surVue, chauffe = true })
//     joueur       celui de creerJoueur(scene, relais) ; son corps est placé dans a.scene (retiré par a.dispose())
//     surRemonter  () => …   E à l'ascenseur du sas : à l'hôte de ramener le voyageur dans la tour
//     surVue       ({ yaw, pitch, fov }) => …   la vue doit être réorientée (embarquement, sortie, touche V)
//
//   a.scene        sa scène (eau, lumières et environnement compris). La caméra doit voir de 0,08 à 600 m au moins.
//   a.monde        physique pour creerJoueur (sol, plafond, pousser, plein, ascenseur… ; les portes s'y animent)
//   a.arrivee      { x, y, z, yaw } : où poser le voyageur (cap = yaw + π)
//   a.pret         promesse tenue quand le modèle du vaisseau est monté (ou precharger() avant creerAbysses)
//   a.exposition   renderer.toneMappingExposure à employer
//   a.pilotage     vrai quand le personnage est à bord
//
//   Chaque image, dans cet ordre :
//     si a.pilotage : a.piloter(dt, { av, cote, haut, course }, regard)     haut : Espace − C ; regard = { yaw, pitch }
//     sinon         : joueur.avancer(dt, commandes, regard.yaw)
//     si a.pilotage : a.cadrer(oeil, regard, dt)        sinon : joueur.cadrer(oeil, regard.yaw, regard.pitch)
//     a.actualiser(dt, joueur.pos, oeil) ; renderer.render(a.scene, oeil)
//     (ombres portées : la scène n'en a pas, inutile de lever renderer.shadowMap.needsUpdate)
//
//   a.touche(code, regard) → true si la touche a servi : l'hôte ne doit alors rien en faire d'autre.
//                  À pied : E (s'asseoir aux commandes, dans le vaisseau ; ascenseur au sas). Aux commandes : E (s'amarrer
//                  sous le puits de lune ou dedans), V, F. Rampe, nacelles, berceau et accostage s'enchaînent seuls.
//   CREDIT         mention CC BY 4.0 du modèle du vaisseau (cite/modeles/vaisseau.glb), à afficher ; voir CREDITS.md
//   a.invite(joueur.pos)   → texte HTML à afficher, ou ''
//   a.presAscenseur(joueur.pos)   vrai à portée de l'ascenseur du sas (l'hôte peut y proposer un choix d'étages)
//   a.chauffer(camera, paquet?)   dessine tout une fois, pour que la première visite ne saccade pas. Fait seul au
//                  premier actualiser(), dans la cible courante ; avec chauffe: false, c'est à l'hôte de l'appeler,
//                  dans la cible où il dessinera le jeu, paquet par paquet de a.paquets() (voir descente.js).
//   creerAbyssesParEtapes(options, souffler)   la même chose sans figer la page : souffler() attendu entre les étapes
//   a.sousmarin    { etat: { pos, yaw, pitch, vitesse, vue, projecteurs, phase, rampe, nacelles, … }, groupe }
//   a.decouvertes  Set des sites visités · a.sites  [{ id, nom, x, y, z, r }]
//   a.dispose()    libère toute la mémoire de la carte
//
// Cette carte n'a pas d'anneau : creerVoyage (mondes/voyage.js) ne peut pas la recevoir telle quelle.
import * as THREE from 'three';
import { liberer } from '../mondes/textures.js';
import { creerEau, SOLEIL, SURFACE } from './eau.js';
import { creerPlan, PUITS, ASCENSEUR, PIECES, ecart } from './plan.js';
import { precharger } from './navire/coque.js';
import { SIEGE } from './navire/modele.js';
import { matieres, batirCoque } from './base.js';
import { chantier } from './kit.js';
import { creerAtelier } from './navire/matiere.js';
import { amenager } from './salles.js';
import { carteHangar, sonder } from './hangar.js';
import { batirFonds } from './fonds.js';
import { batirSites } from './sites.js';
import { batirFaune } from './faune.js';
import { creerSousMarin, AMARRAGE } from './sousmarin.js';

export { SURFACE, SOLEIL, precharger };
/** Crédit obligatoire (CC BY 4.0) à afficher par l'hôte avec le jeu ; déjà repris dans l'invite du pilote. */
export const CREDIT = 'Vaisseau : « Puddle Jumper - Stargate SG1 » par rossrobotics (sketchfab.com), CC BY 4.0, modifié';

/** Reflets : l'eau claire au-dessus, le bleu autour, quelques lampes chaudes. */
function environnement(renderer) {
  const env = new THREE.Scene(), g = new THREE.SphereGeometry(30, 32, 20), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const haut = new THREE.Color(0.2, 0.75, 0.8), milieu = new THREE.Color(0.03, 0.24, 0.32), bas = new THREE.Color(0.012, 0.07, 0.1), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 30; c.copy(milieu).lerp(y > 0 ? haut : bas, Math.abs(y)); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  env.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const panneau = (w, h, rgb, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.material.color.setRGB(...rgb); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  panneau(14, 14, [2.2, 3, 3], 0, 26, 0); panneau(6, 3, [2.4, 1.6, 0.8], 18, 4, 14); panneau(6, 3, [1.2, 2, 2.4], -20, 3, -10); panneau(16, 2, [1.6, 2.2, 2.4], 0, 9, -24);
  const pmrem = new THREE.PMREMGenerator(renderer), cible = pmrem.fromScene(env, 0.02);
  pmrem.dispose(); liberer(env);
  return cible;
}

export function creerAbysses(options) {
  const etapes = batir(options);
  for (;;) { const e = etapes.next(); if (e.done) return e.value; }
}

/** La même carte, bâtie en plusieurs fois : `souffler` (une promesse) est attendu entre deux étapes, pour que la page vive. */
export async function creerAbyssesParEtapes(options, souffler) {
  const etapes = batir(options);
  for (;;) { const e = etapes.next(); if (e.done) return e.value; await souffler(); }
}

function* batir({ renderer, q = 'high', aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), joueur = null, surRemonter = () => { }, surVue = () => { }, chauffe = true }) {
  const scene = new THREE.Scene(), eau = creerEau(), plan = creerPlan();
  yield;
  const cible = environnement(renderer);
  scene.environment = cible.texture; scene.environmentIntensity = 0.75;
  scene.add(new THREE.HemisphereLight(0x8fe8ee, 0x35606a, 0.85));
  const soleil = new THREE.DirectionalLight(0xd2fff4, 1.7); soleil.position.copy(SOLEIL).multiplyScalar(100); scene.add(soleil);

  const M = matieres(eau, aniso);
  const atelier = creerAtelier(eau, aniso), pieces = { interieur: atelier.matiere('interieur'), exterieur: atelier.matiere('exterieur') };
  const ch = chantier();
  const coque = batirCoque({ scene, eau, M, ch, matieres: pieces });
  coque.lier(plan.portes);
  yield;
  const salles = amenager({ scene, eau, plan, M, ch });
  yield;
  ch.monter(coque.groupe, pieces);
  ch.bilan.grille = eau.rangerLampes();
  yield;
  const fonds = batirFonds({ scene, eau, q, aniso });
  yield;
  const sites = batirSites({ scene, eau, fonds, q, aniso });
  salles.maquette(fonds.relief, sites.sites);
  const faune = batirFaune({ scene, eau, q });
  yield;
  const sous = creerSousMarin({ scene, eau, atelier, relief: fonds.relief, solides: [...fonds.solides, ...sites.solides] });

  const voute = eau.voute(), surface = eau.surface(), rayons = eau.rayons(q === 'low' ? 24 : 46);
  const neige = eau.neige(q === 'low' ? 5000 : q === 'med' ? 10000 : 16000);
  scene.add(voute, surface, rayons, neige);
  yield;
  eau.uniforms.uCarte.value = carteHangar();
  yield;
  // le reflet du sol mouillé : photographié dès que le vaisseau est là (pour ne pas l'y inclure)
  let sonde = null;
  const photographier = () => { sonde ??= sonder(renderer, scene, eau, [voute, surface]); };
  photographier();
  if (joueur) scene.add(joueur.corps);

  let t = 0, pilotage = false, message = '', finMessage = 0, refus = 0, dehors = null;
  const decouvertes = new Set(), taille = new THREE.Vector2();
  const fov = () => pilotage ? (sous.etat.vue === 'cockpit' ? 72 : 62) : (joueur?.etat.vue === 'subj' ? 72 : 62);
  const siege = { x: AMARRAGE.x + SIEGE[0], z: AMARRAGE.z + SIEGE[1] };
  const presDuSiege = p => plan.dansCabine(p.x, p.z) && Math.hypot(p.x - siege.x, p.z - siege.z) < 1.4;
  const presDeLaRampe = p => plan.navire.aQuai && p.y < 1.2 && Math.hypot(p.x - AMARRAGE.x, p.z - (PUITS.z1 + 0.4)) < 3;
  let dernierRegard = null;
  const presDeLAscenseur = p => Math.hypot(p.x - ASCENSEUR.x, p.z - ASCENSEUR.z) < 2.7;
  /** La caméra est-elle au sec ? */
  const auSec = c => c.y > -0.45 && PIECES.some(p => c.y < (p.dome ?? p.voute ?? p.h) + 0.25 && ecart(p.poly, c.x, c.z) < 0.05);

  /** S'asseoir aux commandes. immediat : le vaisseau est aussitôt en manœuvre libre (bancs d'essai). */
  function embarquer(regard, { immediat = false } = {}) {
    if (pilotage) return;
    pilotage = true; dernierRegard = regard ?? dernierRegard;
    plan.navire.aQuai = false; plan.navire.dedans = false;
    sous.partir(immediat);
    if (joueur) joueur.corps.visible = false;
    const vue = { yaw: sous.etat.yaw, pitch: immediat ? 0 : -0.04, fov: fov() };
    if (regard) { regard.yaw = vue.yaw; regard.pitch = vue.pitch; }
    surVue(vue);
  }
  /** Se lever : le personnage est debout derrière le fauteuil, face à la rampe. */
  function debarquer(regard = dernierRegard) {
    if (!pilotage) return;
    pilotage = false;
    sous.amarrerDirect();
    plan.navire.aQuai = sous.etat.lieuQuai === 'puits';
    if (dehors?.debarquer(regard)) return;              // au hangar de la ville : l'hôte pose le voyageur
    const vue = { yaw: Math.PI, pitch: -0.12, fov: 0 };
    if (joueur) {
      joueur.corps.visible = true;
      const y = plan.monde.sol(siege.x, siege.z + 0.9, 1);
      joueur.placer(siege.x, y, siege.z + 0.9, 0);
      plan.monde.pousser(joueur.pos, y);
    }
    vue.fov = fov();
    if (regard) { regard.yaw = vue.yaw; regard.pitch = vue.pitch; }
    surVue(vue);
  }

  function touche(code, regard) {
    dernierRegard = regard ?? dernierRegard;
    if (pilotage) {
      if (code === 'KeyE') {
        if (sous.amarrable()) sous.amarrer();
        else if (sous.etat.phase === 'vol' && !dehors?.accoster()) refus = t + 3;
        return true;
      }
      if (code === 'KeyV') { sous.etat.vue = sous.etat.vue === 'cockpit' ? 'ext' : 'cockpit'; surVue({ yaw: regard?.yaw ?? sous.etat.yaw, pitch: regard?.pitch ?? 0, fov: fov() }); return true; }
      if (code === 'KeyF') { sous.etat.projecteurs = !sous.etat.projecteurs; return true; }
      return false;
    }
    if (code !== 'KeyE' || !joueur) return false;
    if (presDuSiege(joueur.pos)) { embarquer(regard); return true; }
    if (presDeLAscenseur(joueur.pos)) { surRemonter(); return true; }
    return false;
  }

  function invite(pos) {
    if (!pilotage) {
      if (!pos) return '';
      if (presDuSiege(pos)) return '<b>E</b> : s’asseoir aux commandes';
      if (plan.dansCabine(pos.x, pos.z) || plan.surRampe(pos.x, pos.z)) return 'Les commandes sont à l’avant, passé la cloison';
      if (presDeLaRampe(pos)) return 'Montez à bord du <b>Cauri</b> par la rampe';
      if (presDeLAscenseur(pos)) return '<b>E</b> : remonter vers la tour';
      return '';
    }
    const ciel = dehors?.invite();                        // en surface et au-dessus : l'hôte sait quoi dire
    if (ciel != null) return `${ciel}<br><small>${CREDIT}</small>`;
    const p = sous.etat.pos, loin = Math.hypot(p.x - AMARRAGE.x, p.z - AMARRAGE.z);
    const lignes = [`<b>Le Cauri</b> · profondeur ${Math.max(0, SURFACE - p.y).toFixed(0)} m · base à ${loin.toFixed(0)} m`];
    if (t < finMessage) lignes.push(message);
    const phase = sous.etat.phase;
    if (phase === 'fermeture') lignes.push('Fermeture de la rampe, déploiement des nacelles…');
    else if (phase === 'approche') lignes.push('Accostage automatique…');
    else if (phase === 'ouverture') lignes.push('Ouverture de la rampe…');
    else if (sous.amarrable()) lignes.push('<b>E</b> : accostage automatique');
    else if (sous.dansPuits()) lignes.push('<b>Espace</b> : remonter vers le berceau');
    else if (dehors && SURFACE - p.y < 14) lignes.push('<b>Espace</b> : sortir de l’eau');
    else if (t < refus) lignes.push('Revenez sous le hangar et remontez par le puits pour sortir');
    else if (loin < 20 && p.y < -3) lignes.push('Le puits de lune est au-dessus de l’anneau de lumière');
    lignes.push(`<b>F</b> projecteurs ${sous.etat.projecteurs ? 'allumés' : 'éteints'} · <b>V</b> ${sous.etat.vue === 'cockpit' ? 'vue extérieure' : 'vue cockpit'}`);
    lignes.push(`<small>${CREDIT}</small>`);
    return lignes.join('<br>');
  }

  // Mise en chauffe : le pilote graphique ne finit un nuanceur qu'à sa première image. Sans elle, la première visite
  // se fige plusieurs secondes : on dessine donc tout une fois, dès que le vaisseau est monté.
  let aChauffer = false;
  const vaisseauMonte = () => { aChauffer = chauffe; };
  sous.pret?.then(vaisseauMonte, vaisseauMonte);
  function chauffer(camera, seules = null) {
    aChauffer = false;
    const etats = [], matieresVues = seules ? lesMatieres().map(m => [m, m.visible]) : [];
    scene.traverse(o => { if (o.isLight) return; etats.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    for (const [m] of matieresVues) m.visible = seules.has(m);
    renderer.render(scene, camera);
    for (const [o, v, f] of etats) { o.visible = v; o.frustumCulled = f; }
    for (const [m, v] of matieresVues) m.visible = v;
  }
  function lesMatieres() { const l = new Set(); scene.traverse(o => { for (const m of [o.material].flat()) if (m) l.add(m); }); return [...l]; }
  /** Les matières de la carte par petits paquets : chauffer(camera, paquet) les dessine un à la fois. */
  function paquets(n = 3) { const l = lesMatieres(); return Array.from({ length: Math.ceil(l.length / n) }, (_, i) => new Set(l.slice(i * n, (i + 1) * n))); }

  function actualiser(dt, pos, camera) {
    t += dt;
    eau.uniforms.uT.value = t;
    renderer.getDrawingBufferSize(taille);
    eau.uniforms.uEchelle.value = taille.y * 0.5 / Math.tan(camera.fov * Math.PI / 360);
    eau.uniforms.uDehors.value = auSec(camera.position) ? 0 : 1;
    voute.position.copy(camera.position);
    surface.position.set(camera.position.x, SURFACE, camera.position.z);
    // hors pilotage, si personne ne marche (caméra de démonstration), les portes doivent quand même vivre
    coque.actualiser(camera.position);
    sous.trier(camera.position);
    fonds.trier(camera.position);
    if (sous.actualiser(dt, t, decouvertes.size, sites.sites.length) && pilotage) debarquer();
    salles.actualiser(t, sous.etat.pos);
    sites.actualiser(t);
    faune.actualiser(t);
    if (pilotage) for (const s of sites.sites) {
      if (decouvertes.has(s.id)) continue;
      if (Math.hypot(sous.etat.pos.x - s.x, sous.etat.pos.y - s.y, sous.etat.pos.z - s.z) < s.r) {
        decouvertes.add(s.id);
        message = `Découverte ${decouvertes.size}/${sites.sites.length} : <b>${s.nom}</b>`; finMessage = t + 7;
      }
    }
    if (aChauffer) chauffer(camera);
  }

  return {
    id: 'abysses', nom: 'Les abysses de Néréide',
    scene, monde: plan.monde, plan, exposition: 1,
    arrivee: { x: 0, y: 0, z: 33.4, yaw: 0 },
    sousmarin: sous, pret: sous.pret, bilan: ch.bilan, faune, sites: sites.sites, decouvertes, relief: fonds.relief,
    get pilotage() { return pilotage; },
    piloter: (dt, ctl, regard) => sous.piloter(dt, ctl, regard),
    cadrer: (camera, regard, dt) => sous.cadrer(camera, regard, dt),
    embarquer, debarquer, touche, invite, actualiser, chauffer, paquets, presAscenseur: presDeLAscenseur,
    /** Ouvre le ciel au vaisseau (voir sousmarin.js) ; d ajoute accoster(), invite() et debarquer(regard) → pris en charge. */
    brancher(d) { dehors = d; sous.brancher(d); },
    /** Range le vaisseau au mouillage de la base ('puits') ou au hangar de la ville ('hangar'). */
    mouiller(lieu) { sous.mouiller(lieu); plan.navire.aQuai = lieu === 'puits'; },
    /** Une matière du vaisseau de plus ('air', pour ses copies dans la ville). */
    matiere: mode => atelier.matiere(mode),
    dispose() {
      if (joueur) scene.remove(joueur.corps);
      sous.dispose();
      liberer(scene);
      for (const m of Object.values(M)) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); }
      eau.uniforms.uCaust.value.dispose(); eau.uniforms.uGrille.value.dispose();
      eau.uniforms.uCarte.value.dispose(); eau.uniforms.uSonde.value = null; sonde?.dispose();
      atelier.dispose();
      cible.dispose();
      scene.environment = null; scene.clear();
    },
  };
}
