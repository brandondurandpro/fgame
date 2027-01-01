// Les abysses de Néréide : la base sous la cité, son océan et le Cauri, petit sous-marin d'exploration.
// Carte autonome : aucune écoute d'événement, aucun élément de page. Banc d'essai et exemple complet : banc.js
// (cite/abysses.html).
//
// API
//   const a = creerAbysses({ renderer, q = 'high', aniso, joueur, surRemonter, surVue })
//     joueur       celui de creerJoueur(scene, relais) ; son corps est placé dans a.scene (retiré par a.dispose())
//     surRemonter  () => …   E à l'ascenseur du sas : à l'hôte de ramener le voyageur dans la tour
//     surVue       ({ yaw, pitch, fov }) => …   la vue doit être réorientée (embarquement, sortie, touche V)
//
//   a.scene        sa scène (eau, lumières et environnement compris). La caméra doit voir de 0,08 à 600 m au moins.
//   a.monde        physique pour creerJoueur (sol, plafond, pousser, plein, ascenseur… ; les portes s'y animent)
//   a.arrivee      { x, y, z, yaw } : où poser le voyageur (cap = yaw + π)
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
//                  À pied : E (embarquer au bord du puits, ascenseur au sas). À bord : E (s'amarrer), V, F.
//   a.invite(joueur.pos)   → texte HTML à afficher, ou ''
//   a.sousmarin    { etat: { pos, yaw, pitch, vitesse, vue, projecteurs, … }, groupe }
//   a.decouvertes  Set des sites visités · a.sites  [{ id, nom, x, y, z, r }]
//   a.dispose()    libère toute la mémoire de la carte
//
// Cette carte n'a pas d'anneau : creerVoyage (mondes/voyage.js) ne peut pas la recevoir telle quelle.
import * as THREE from 'three';
import { liberer } from '../mondes/textures.js';
import { creerEau, SOLEIL, SURFACE } from './eau.js';
import { creerPlan, PUITS, ASCENSEUR, PIECES, ecart } from './plan.js';
import { matieres, batirCoque } from './base.js';
import { amenager } from './salles.js';
import { batirFonds } from './fonds.js';
import { batirSites } from './sites.js';
import { batirFaune } from './faune.js';
import { creerSousMarin, AMARRAGE } from './sousmarin.js';

export { SURFACE, SOLEIL };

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

export function creerAbysses({ renderer, q = 'high', aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), joueur = null, surRemonter = () => { }, surVue = () => { } }) {
  const scene = new THREE.Scene(), eau = creerEau(), plan = creerPlan();
  const cible = environnement(renderer);
  scene.environment = cible.texture; scene.environmentIntensity = 0.75;
  scene.add(new THREE.HemisphereLight(0x8fe8ee, 0x35606a, 0.85));
  const soleil = new THREE.DirectionalLight(0xd2fff4, 1.7); soleil.position.copy(SOLEIL).multiplyScalar(100); scene.add(soleil);

  const M = matieres(eau, aniso);
  const coque = batirCoque({ scene, eau, M });
  coque.lier(plan.portes);
  const salles = amenager({ scene, eau, plan, M });
  const fonds = batirFonds({ scene, eau, q, aniso });
  const sites = batirSites({ scene, eau, fonds, q, aniso });
  salles.maquette(fonds.relief, sites.sites);
  const faune = batirFaune({ scene, eau, q });
  const sous = creerSousMarin({ scene, eau, aniso, relief: fonds.relief, solides: [...fonds.solides, ...sites.solides] });

  const voute = eau.voute(), surface = eau.surface(), rayons = eau.rayons(q === 'low' ? 24 : 46);
  const neige = eau.neige(q === 'low' ? 2500 : q === 'med' ? 5000 : 8000), filets = eau.filets(q === 'low' ? 50 : 100);
  scene.add(voute, surface, rayons, neige, filets);
  if (joueur) scene.add(joueur.corps);

  let t = 0, pilotage = false, message = '', finMessage = 0, refus = 0;
  const decouvertes = new Set(), taille = new THREE.Vector2();
  const fov = () => pilotage ? (sous.etat.vue === 'cockpit' ? 72 : 62) : (joueur?.etat.vue === 'subj' ? 72 : 62);
  const presDuPuits = p => p.y < 1.2 && Math.hypot(Math.max(PUITS.x0 - p.x, 0, p.x - PUITS.x1), Math.max(PUITS.z0 - p.z, 0, p.z - PUITS.z1)) < 1.5;
  const presDeLAscenseur = p => Math.hypot(p.x - ASCENSEUR.x, p.z - ASCENSEUR.z) < 2.7;
  /** La caméra est-elle au sec ? */
  const auSec = c => c.y > -0.45 && PIECES.some(p => c.y < (p.dome ?? p.voute ?? p.h) + 0.25 && ecart(p.poly, c.x, c.z) < 0.05);

  function embarquer(regard) {
    if (pilotage) return;
    pilotage = sous.etat.pilote = true; sous.etat.vel.set(0, 0, 0);
    if (joueur) joueur.corps.visible = false;
    const vue = { yaw: sous.etat.yaw, pitch: 0, fov: fov() };
    if (regard) { regard.yaw = vue.yaw; regard.pitch = 0; }
    surVue(vue);
  }
  function debarquer(regard) {
    if (!pilotage) return;
    pilotage = sous.etat.pilote = false;
    const vue = { yaw: 0, pitch: -0.14, fov: 0 };
    if (joueur) { joueur.corps.visible = true; joueur.placer(0, 0, PUITS.z1 + 1.35, Math.PI); }
    vue.fov = fov();
    if (regard) { regard.yaw = 0; regard.pitch = vue.pitch; }
    surVue(vue);
  }

  function touche(code, regard) {
    if (pilotage) {
      if (code === 'KeyE') { if (sous.amarrable()) debarquer(regard); else refus = t + 3; return true; }
      if (code === 'KeyV') { sous.etat.vue = sous.etat.vue === 'cockpit' ? 'ext' : 'cockpit'; surVue({ yaw: regard?.yaw ?? sous.etat.yaw, pitch: regard?.pitch ?? 0, fov: fov() }); return true; }
      if (code === 'KeyF') { sous.etat.projecteurs = !sous.etat.projecteurs; return true; }
      return false;
    }
    if (code !== 'KeyE' || !joueur) return false;
    if (presDuPuits(joueur.pos)) { embarquer(regard); return true; }
    if (presDeLAscenseur(joueur.pos)) { surRemonter(); return true; }
    return false;
  }

  function invite(pos) {
    if (!pilotage) {
      if (!pos) return '';
      if (presDuPuits(pos)) return '<b>E</b> : embarquer dans le <b>Cauri</b>';
      if (presDeLAscenseur(pos)) return '<b>E</b> : remonter vers la tour';
      return '';
    }
    const p = sous.etat.pos, loin = Math.hypot(p.x - AMARRAGE.x, p.z - AMARRAGE.z);
    const lignes = [`<b>Le Cauri</b> · profondeur ${Math.max(0, SURFACE - p.y).toFixed(0)} m · base à ${loin.toFixed(0)} m`];
    if (t < finMessage) lignes.push(message);
    if (sous.amarrable()) lignes.push('<b>E</b> : s’amarrer et sortir');
    else if (sous.dansPuits()) lignes.push('<b>Espace</b> : remonter dans le bassin');
    else if (t < refus) lignes.push('Revenez sous le hangar et remontez par le puits pour sortir');
    else if (loin < 20 && p.y < -3) lignes.push('Le puits de lune est au-dessus de l’anneau de lumière');
    lignes.push(`<b>F</b> projecteurs ${sous.etat.projecteurs ? 'allumés' : 'éteints'} · <b>V</b> ${sous.etat.vue === 'cockpit' ? 'vue extérieure' : 'vue cockpit'}`);
    return lignes.join('<br>');
  }

  function actualiser(dt, pos, camera) {
    t += dt;
    eau.uniforms.uT.value = t;
    renderer.getDrawingBufferSize(taille);
    eau.uniforms.uEchelle.value = taille.y * 0.5 / Math.tan(camera.fov * Math.PI / 360);
    eau.uniforms.uDehors.value = auSec(camera.position) ? 0 : 1;
    voute.position.copy(camera.position);
    surface.position.set(camera.position.x, SURFACE, camera.position.z);
    // hors pilotage, si personne ne marche (caméra de démonstration), les portes doivent quand même vivre
    coque.actualiser();
    sous.actualiser(dt, t, decouvertes.size, sites.sites.length);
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
  }

  return {
    id: 'abysses', nom: 'Les abysses de Néréide',
    scene, monde: plan.monde, plan, exposition: 1,
    arrivee: { x: 0, y: 0, z: 33.4, yaw: 0 },
    sousmarin: sous, faune, sites: sites.sites, decouvertes, relief: fonds.relief,
    get pilotage() { return pilotage; },
    piloter: (dt, ctl, regard) => sous.piloter(dt, ctl, regard),
    cadrer: (camera, regard, dt) => sous.cadrer(camera, regard, dt),
    embarquer, debarquer, touche, invite, actualiser,
    dispose() {
      if (joueur) scene.remove(joueur.corps);
      liberer(scene);
      for (const m of Object.values(M)) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); }
      eau.uniforms.uCaust.value.dispose();
      cible.dispose();
      scene.environment = null; scene.clear();
    },
  };
}
