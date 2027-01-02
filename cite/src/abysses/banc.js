// Banc d'essai des abysses (cite/abysses.html) : le personnage, le sous-marin et les cadrages pour les captures.
import * as THREE from 'three';
import { clamp } from '../../../src/util.js';
import { creerJoueur } from '../joueur.js';
import { creerRelais } from '../mondes/physique.js';
import { creerAbysses, CREDIT } from './index.js';

const params = new URLSearchParams(location.search), $ = id => document.getElementById(id);
const AIDE = {
  pied: 'Clic : regarder (Échap pour sortir) · <b>ZQSD / WASD / flèches</b> marcher · <b>Maj</b> courir · <b>Espace</b> sauter · <b>V</b> vue · <b>E</b> s’asseoir aux commandes, ascenseur · <b>H</b> masquer<br>' + CREDIT,
  bord: 'Clic : regarder · <b>ZQSD / WASD</b> avancer et virer · <b>Espace</b> monter · <b>C</b> descendre · <b>Maj</b> vite · <b>F</b> projecteurs · <b>V</b> cockpit / extérieur · <b>E</b> s’amarrer · <b>H</b> masquer<br>' + CREDIT,
};
// cadrages fixes : [position, point visé, ouverture]
const PHOTOS = {
  sas: [[-3.4, 2.5, 29.6], [1.2, 1.7, 38], 72],
  galerie: [[0.4, 1.8, 27.6], [-0.3, 1.9, 12], 74],
  observatoire: [[-7.6, 2.5, 6.8], [2.5, 2.9, -3], 76],
  dome: [[3.5, 1.7, 5], [-1, 8, -4], 80],
  salon: [[-16.6, 2.4, -6.5], [-29, 1.3, 2], 74],
  laboratoire: [[16.4, 2.5, -7.6], [27, 1.2, 2.5], 74],
  plongee: [[-5.5, 2.6, -15.9], [3, 1.2, -24], 76],
  hangar: [[7.3, 6.2, -32.8], [-2.2, 0.2, -46], 74],
  puits: [[7.6, 4.2, -48], [0, 0.4, -42.5], 66],
  rampe: [[1.6, 2.7, -33.4], [-0.1, 0.9, -41.5], 58],
  soute: [[0.25, 1.85, -40.3], [-0.15, 1.25, -45], 74],
  coque: [[8.2, 3.4, -36.6], [2.2, 1.4, -42], 48],
  coursive: [[0.7, 1.75, -27.4], [-0.25, 1.5, -33], 72],
  coursiveO: [[-10.2, 1.75, 0.8], [-15, 1.5, -0.2], 74],
  porte: [[-6.2, 1.9, 2.6], [-15, 1.7, -0.3], 66],
  hublots: [[1.3, 2.1, 25], [-1.5, 0.6, 16], 74],
  exterieur: [[-46, 9, 44], [0, -2, -8], 62],
  dessous: [[30, -11, -66], [-2, 0, -38], 68],
  grandlarge: [[-22, 4, -70], [30, 6, 10], 70],
  surface: [[20, 6, 30], [-10, 36, -20], 78],
  scaphandres: [[4.6, 1.75, -19.4], [8, 1.15, -22.6], 62],
  caisson: [[2.2, 1.8, -21.6], [5.4, 1.0, -25.6], 62],
  canapes: [[-31.5, 2.3, -0.6], [-27.6, 0.4, -4], 66],
  bar: [[-21, 1.75, 2.4], [-18.4, 0.9, 6.6], 66],
  paillasses: [[19, 1.9, 0.6], [24.5, 0.7, -3], 66],
  casiers: [[1.6, 1.75, 35], [4.6, 0.9, 37], 70],
};
// mises en place en sous-marin : [x, y, z, yaw, pitch, vue]
const BORD = {
  cockpit: [-36, -6, 38, 2.35, -0.08, 'cockpit'],
  exploration: [-30, -8, -52, 1.15, -0.14, 'ext'],
  epave: [66, -8, -44, -0.87, -0.17, 'ext'],
  cheminees: [-62, -12, -68, 0.8, -0.03, 'ext'],
  grotte: [-108, -14, 47, -2.45, 0.02, 'cockpit'],
  ruine: [50, -6, 62, -2.3, -0.16, 'ext'],
  retour: [0, -13, -27, 0, 0.36, 'ext'],
  vaisseau: [24, -6, 20, 2.5, -0.05, 'ext'],
};

async function start() {
  const q = ['low', 'med', 'high'].includes(params.get('q')) ? params.get('q') : 'high';
  const renderer = new THREE.WebGLRenderer({ antialias: q !== 'low', powerPreference: 'high-performance' });
  const ratio = () => ({ low: 0.75, med: 1, high: Math.min(devicePixelRatio, 2) })[q];
  renderer.setPixelRatio(ratio()); renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);
  const oeil = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.08, 600);
  const etat = { mode: 'pied', yaw: 0, pitch: -0.05 }, keys = new Set();
  const ouverture = fov => { oeil.fov = fov; oeil.updateProjectionMatrix(); };
  $('label').textContent = 'Plongée…'; await new Promise(r => setTimeout(r, 30));

  // le personnage a besoin d'un monde avant que la carte existe : un relais
  const relais = creerRelais(null), scene0 = new THREE.Scene(), joueur = creerJoueur(scene0, relais);
  let remontees = 0, carte;
  const creer = () => {
    carte = creerAbysses({
      renderer, q, joueur,
      surRemonter: () => { remontees++; $('toast').textContent = 'L’ascenseur vous ramènerait ici dans la tour.'; $('toast').hidden = false; setTimeout(() => $('toast').hidden = true, 3000); },
      surVue: ({ yaw, pitch, fov }) => { etat.yaw = yaw; etat.pitch = pitch; ouverture(fov); },
    });
    relais.actuel = carte.monde;
  };
  creer();

  function pied(o = {}) {
    if (carte.pilotage) carte.debarquer(etat);
    etat.mode = 'pied'; keys.clear();
    const p = { ...carte.arrivee, pitch: -0.05, vue: 'ext', ...o };
    etat.yaw = p.yaw; etat.pitch = p.pitch; joueur.etat.vue = p.vue; joueur.corps.visible = true;
    joueur.placer(p.x, p.y, p.z, p.yaw + Math.PI); joueur.cadrer(oeil, etat.yaw, etat.pitch); ouverture(p.vue === 'subj' ? 72 : 62);
  }
  function view(nom) {
    if (nom === 'jeu') return pied();
    if (PHOTOS[nom]) {
      if (carte.pilotage) carte.debarquer(etat);
      const [cam, vers, fov] = PHOTOS[nom];
      etat.mode = 'photo'; ouverture(fov); oeil.position.set(...cam); oeil.lookAt(...vers);
      joueur.corps.visible = false;
      return;
    }
    const b = BORD[nom]; if (!b) throw new Error('vue inconnue ' + nom);
    etat.mode = 'pied';
    carte.embarquer(etat, { immediat: true });
    const s = carte.sousmarin.etat;
    s.pos.set(b[0], b[1], b[2]); s.yaw = etat.yaw = b[3]; s.pitch = etat.pitch = b[4]; s.vue = b[5]; s.vel.set(0, 0, 0);
    ouverture(b[5] === 'cockpit' ? 72 : 62);
    for (let i = 0; i < 90; i++) carte.cadrer(oeil, etat, 1 / 30);
  }

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey) return;
    keys.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    if (etat.mode === 'photo') pied();
    if (carte.touche(e.code, etat)) return;
    if (e.code === 'KeyV' && !carte.pilotage) { joueur.etat.vue = joueur.etat.vue === 'subj' ? 'ext' : 'subj'; ouverture(joueur.etat.vue === 'subj' ? 72 : 62); }
    if (e.code === 'KeyH') $('hud').hidden = !$('hud').hidden;
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  renderer.domElement.addEventListener('click', () => renderer.domElement.requestPointerLock()?.catch?.(() => { }));
  addEventListener('mousemove', e => {
    if (document.pointerLockElement !== renderer.domElement || etat.mode !== 'pied') return;
    const borne = carte.pilotage ? 1.05 : 1.35;
    etat.yaw -= e.movementX * 0.0022; etat.pitch = clamp(etat.pitch - e.movementY * 0.0022, -borne, borne);
  });
  addEventListener('resize', () => { oeil.aspect = innerWidth / innerHeight; oeil.updateProjectionMatrix(); renderer.setPixelRatio(ratio()); renderer.setSize(innerWidth, innerHeight); });

  const k = (...codes) => codes.some(c => keys.has(c)) ? 1 : 0;
  const commandes = () => ({
    av: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), cote: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'),
    course: k('ShiftLeft', 'ShiftRight'), saut: k('Space'), haut: k('Space') - k('KeyC'),
  });
  function deplacer(dt) {
    if (etat.mode !== 'pied') return;
    if (carte.pilotage) { carte.piloter(dt, commandes(), etat); carte.cadrer(oeil, etat, dt); }
    else { joueur.avancer(dt, commandes(), etat.yaw); joueur.cadrer(oeil, etat.yaw, etat.pitch); }
  }
  function dessiner() {
    renderer.info.reset();
    renderer.toneMappingExposure = carte.exposition;
    renderer.render(carte.scene, oeil);
  }
  let fps = 60, last = performance.now(), aide = '';
  function affichage() {
    const lieu = carte.pilotage ? 'à bord du Cauri' : carte.plan.pieceEn(joueur.pos.x, joueur.pos.z)?.nom ?? 'Base sous-marine';
    $('status').textContent = `${Math.round(fps)} images/s · qualité ${q} · ${lieu} · découvertes ${carte.decouvertes.size}/${carte.sites.length}`;
    const a = AIDE[carte.pilotage ? 'bord' : 'pied']; if (a !== aide) $('help').innerHTML = aide = a;
    const invite = etat.mode === 'pied' ? carte.invite(joueur.pos) : '';
    if ($('invite').innerHTML !== invite) $('invite').innerHTML = invite;
    $('invite').hidden = !invite;
  }
  const pas = dt => { deplacer(dt); carte.actualiser(dt, joueur.pos, oeil); };
  const loop = () => {
    const now = performance.now(), ms = now - last; last = now; fps = fps * 0.95 + 0.05 * 1000 / Math.max(ms, 1);
    pas(Math.min(0.05, ms / 1000)); dessiner(); affichage();
  };

  await carte.pret;
  pied();
  carte.actualiser(0, joueur.pos, oeil);
  await renderer.compileAsync(carte.scene, oeil);
  renderer.setAnimationLoop(loop);

  window.GAME = {
    renderer, oeil, joueur, etat, view, pied, relais,
    get abysses() { return carte; },
    advance(n, dt = 1 / 30) { for (let i = 0; i < n; i++) pas(dt); dessiner(); affichage(); },
    /** Physique seule, sans rien dessiner (parcours automatiques). */
    simuler(n, dt = 1 / 60) { for (let i = 0; i < n; i++) pas(dt); },
    /** Démonte la carte puis la reconstruit (contrôle des fuites). */
    recreer() { carte.dispose(); const apres = { ...renderer.info.memory }; creer(); pied(); return apres; },
    stats() { const { render, memory, programs } = renderer.info; return { calls: render.calls, tris: render.triangles, geometries: memory.geometries, textures: memory.textures, programmes: programs.length, quality: q, lieu: carte.pilotage ? 'bord' : 'base', remontees }; },
    stop() { renderer.setAnimationLoop(null); }, start() { last = performance.now(); renderer.setAnimationLoop(loop); },
  };
  if (params.has('view')) view(params.get('view'));
  $('loading').hidden = true; $('hud').hidden = false; window.__ready = true;
}
start().catch(e => { console.error(e); $('label').textContent = 'Erreur : ' + e.message; window.__error = String(e.stack || e); });
