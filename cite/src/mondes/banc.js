// Banc d'essai de l'anneau et des planètes : une salle simple à la place de la tour (voir cite/mondes.html).
import * as THREE from 'three';
import { clamp, rng } from '../../../src/util.js';
import { creerJoueur } from '../joueur.js';
import { creerAnneau } from './anneau.js';
import { creerPhysique, creerRelais } from './physique.js';
import { creerVoyage } from './voyage.js';
import { PLANETES, destinationsDepuis, chargerPlanete } from './planetes/index.js';
import { pierre, usure, toile, texture } from './textures.js';
import { PROFILS, choisirQualite } from '../qualite.js';
import { creerRendu, OCCLUSION } from '../rendu.js';

const params = new URLSearchParams(location.search), $ = id => document.getElementById(id);

function salle(renderer, aniso) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070a); scene.fog = new THREE.Fog(0x0a0e14, 30, 75);
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 12), new THREE.MeshBasicMaterial({ color: 0x1b2029, side: THREE.BackSide })));
  const panneau = (w, h, rgb, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.material.color.setRGB(...rgb); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  panneau(24, 10, [2.2, 1.9, 1.6], 6, 14, 22); panneau(8, 18, [0.7, 1.2, 1.8], -24, 4, 4); panneau(8, 18, [1.8, 1.1, 0.6], 24, 4, -4); panneau(14, 14, [1, 1, 1.1], 0, 26, 0);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(env, 0.03).texture; pmrem.dispose();

  const mur = new THREE.MeshStandardMaterial({ color: 0x5a606b, ...pierre(aniso), roughness: 0.8, metalness: 0.15 });
  const t = pierre(aniso);
  const dalle = new THREE.MeshStandardMaterial({ color: 0x4b4f58, ...t, roughness: 0.42, metalness: 0.4 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x8b909c, metalness: 0.85, roughness: 0.45, ...usure(aniso) });
  const lueur = new THREE.MeshStandardMaterial({ color: 0x081014, emissive: 0x6fd6ff, emissiveIntensity: 1.2 });
  const plan = (w, h, mat, tuile, place) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tuile, uv.getY(i) * h / tuile);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; place(m); scene.add(m); return m;
  };
  plan(34, 32, dalle, 5, m => m.rotation.x = -Math.PI / 2);
  plan(34, 32, mur, 6, m => { m.rotation.x = Math.PI / 2; m.position.y = 11; });
  plan(34, 11, mur, 6, m => m.position.set(0, 5.5, -16));
  plan(34, 11, mur, 6, m => { m.position.set(0, 5.5, 16); m.rotation.y = Math.PI; });
  plan(32, 11, mur, 6, m => { m.position.set(-17, 5.5, 0); m.rotation.y = Math.PI / 2; });
  plan(32, 11, mur, 6, m => { m.position.set(17, 5.5, 0); m.rotation.y = -Math.PI / 2; });
  const boite = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); };
  for (const x of [-12, -6, 6, 12]) { boite(1, 11, 0.7, x, 5.5, -15.7, metal); boite(0.1, 8, 0.05, x, 5, -15.32, lueur); }
  for (const z of [-10, -2, 6, 13]) for (const s of [-1, 1]) { boite(0.7, 11, 1, s * 16.7, 5.5, z, metal); boite(0.05, 8, 0.1, s * 16.32, 5, z, lueur); }

  scene.add(new THREE.HemisphereLight(0x9fb8d8, 0x1a1410, 0.55));
  const cle = new THREE.DirectionalLight(0xfff0dc, 2.3); cle.position.set(7, 13, 14); cle.castShadow = true;
  Object.assign(cle.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 50 }); cle.shadow.mapSize.setScalar(2048); cle.shadow.bias = -0.0004; cle.shadow.normalBias = 0.04;
  const contre = new THREE.DirectionalLight(0x7fc4ff, 1.1); contre.position.set(-10, 6, -8);
  scene.add(cle, contre);
  const physique = creerPhysique({ toit: 11, borner: p => { p.x = clamp(p.x, -16, 16); p.z = clamp(p.z, -15, 15.6); }, murs: q => Math.abs(q.x) > 16.5 || q.z < -15.5 || q.z > 15.8 });
  return { scene, physique };
}

/** Fond chaud et flou, pour comparer l'anneau de face à l'image de référence. */
function roche() {
  const c = toile(1024, 768), g = c.getContext('2d'), r = rng(5);
  g.fillStyle = '#c08a6a'; g.fillRect(0, 0, 1024, 768); g.filter = 'blur(28px)';
  for (let i = 0; i < 260; i++) { g.fillStyle = `hsl(${12 + r() * 22},${30 + r() * 35}%,${30 + r() * 45}%)`; g.beginPath(); g.ellipse(r() * 1024, r() * 768, 14 + r() * 70, 10 + r() * 45, r() * 3, 0, 7); g.fill(); }
  g.fillStyle = '#5a4a48'; g.fillRect(90, 620, 150, 110);
  return texture(c, { srgb: true, repete: false });
}

async function start() {
  const q = choisirQualite(params), profil = PROFILS[q];
  const renderer = new THREE.WebGLRenderer({ antialias: profil.antialias, powerPreference: 'high-performance' });
  const ratio = () => profil.pixels(devicePixelRatio);
  renderer.setPixelRatio(ratio()); renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = profil.ombres; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);
  const aniso = Math.min(profil.aniso, renderer.capabilities.getMaxAnisotropy());
  const rendu = creerRendu(renderer, profil.effets);
  const oeil = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.08, 600);

  const { scene, physique } = salle(renderer, aniso);
  const anneau = creerAnneau({ scene, position: new THREE.Vector3(0, 0, -3), destinations: destinationsDepuis('nereide'), aniso });
  const monde = anneau.envelopper(physique), relais = creerRelais(monde);
  const joueur = creerJoueur(scene, relais);
  const etat = { mode: 'pied', yaw: 0, pitch: -0.04 }, keys = new Set();
  const voyage = creerVoyage({ renderer, q, joueur, relais, oeil, origine: { scene, monde, anneau, exposition: 0.95 }, surArrivee: ({ yaw, pitch }) => { etat.yaw = yaw; etat.pitch = pitch; } });

  const fond = roche(), noir = scene.background;
  let cache = [];
  const ouverture = fov => { oeil.fov = fov; oeil.updateProjectionMatrix(); };
  function retablir() { cache.forEach(o => o.visible = true); cache = []; scene.background = noir; anneau.estrade.visible = true; joueur.corps.visible = true; }
  function photo(cam, vers, fov) {
    etat.mode = 'photo'; ouverture(fov); oeil.position.set(...cam); oeil.lookAt(...vers);
    voyage.planete?.actualiser(0, joueur.pos, oeil);
  }
  function pied(o = {}) {
    retablir(); etat.mode = 'pied'; keys.clear();
    const p = { x: 0.6, z: 11, yaw: 0, pitch: -0.02, ...o };
    etat.yaw = p.yaw; etat.pitch = p.pitch;
    joueur.placer(p.x, p.y ?? relais.sol(p.x, p.z, 100), p.z, p.yaw + Math.PI); joueur.cadrer(oeil, etat.yaw, etat.pitch); ouverture(joueur.etat.vue === 'subj' ? 72 : 62);
  }
  const C = anneau.centre;
  const VUES = {
    salle: () => photo([8.5, 4.6, 9], [0, 2.6, -3], 56),
    anneau: () => photo([3.4, 3.6, 4.6], [-0.6, 3.5, -3], 52),
    detail: () => photo([1.5, 5.6, -0.6], [0.5, 5.5, -3], 46),
    face: () => {
      for (const o of scene.children) if (o.isMesh) { o.visible = false; cache.push(o); }
      anneau.estrade.visible = false; for (const o of anneau.group.children) if (o !== anneau.estrade && o.position.x) { o.visible = false; cache.push(o); }
      joueur.corps.visible = false; scene.background = fond;
      // cadré comme la référence : l'anneau occupe 97 % de la hauteur
      photo([C.x, C.y, C.z + 6.4 / 0.975 / 2 / Math.tan(10 * Math.PI / 180) + 0.22], [C.x, C.y, C.z], 20);
    },
    compose: () => { VUES.anneau(); anneau.fermer(); anneau.composer('akhra'); for (let i = 0; i < 150; i++) anneau.actualiser(1 / 60, null); },
    ouvert: () => { anneau.ouvrir('vyrn'); pied({ x: 1.6, z: 5.5, yaw: 0.12, pitch: 0.06 }); },
  };
  function view(nom) {
    const [id, angle] = nom.split('_');
    if (PLANETES.some(p => p.id === id)) {
      retablir(); voyage.allerImmediat(id); etat.mode = 'pied';
      const p = voyage.planete;
      if (angle === 'anneau') photo([9, p.anneau.solY + 4, 14], [-2, p.anneau.solY + 2, -6], 62);
      else if (angle === 'pano') photo([-16, 11, -17], [6, 1, 14], 64);
      else if (angle === 'retour') { p.anneau.ouvrir('nereide'); pied({ x: 1.5, z: 8, yaw: 0.14, pitch: 0.06 }); }
      else { etat.yaw = p.arrivee.yaw; etat.pitch = 0.06; joueur.cadrer(oeil, etat.yaw, etat.pitch); ouverture(62); }
      return;
    }
    if (voyage.planete) voyage.allerImmediat('nereide');
    if (nom === 'jeu') return pied();
    if (!VUES[nom]) throw new Error('vue inconnue ' + nom);
    retablir(); VUES[nom]();
  }

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey) return;
    keys.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat || etat.mode !== 'pied') return;
    if (voyage.touche(e.code)) return;
    if (e.code === 'KeyV') { joueur.etat.vue = joueur.etat.vue === 'subj' ? 'ext' : 'subj'; ouverture(joueur.etat.vue === 'subj' ? 72 : 62); }
    if (e.code === 'KeyH') $('hud').hidden = !$('hud').hidden;
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  renderer.domElement.addEventListener('click', () => renderer.domElement.requestPointerLock()?.catch?.(() => { }));
  addEventListener('mousemove', e => {
    if (document.pointerLockElement !== renderer.domElement || etat.mode !== 'pied') return;
    etat.yaw -= e.movementX * 0.0022; etat.pitch = clamp(etat.pitch - e.movementY * 0.0022, -1.35, 1.35);
  });
  addEventListener('resize', () => { oeil.aspect = innerWidth / innerHeight; oeil.updateProjectionMatrix(); renderer.setPixelRatio(ratio()); renderer.setSize(innerWidth, innerHeight); });

  const k = (...codes) => codes.some(c => keys.has(c)) ? 1 : 0;
  const commandes = () => voyage.fige ? { av: 0, cote: 0, course: 0, saut: 0 }
    : { av: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), cote: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), course: k('ShiftLeft', 'ShiftRight'), saut: k('Space') };
  function simuler(dt) {
    if (etat.mode === 'pied') { joueur.avancer(dt, commandes(), etat.yaw); joueur.cadrer(oeil, etat.yaw, etat.pitch); }
    voyage.actualiser(dt);
  }
  function dessiner() {
    renderer.info.reset();
    rendu.image(() => {
      if (!voyage.rendre(oeil)) { renderer.toneMappingExposure = 0.95; if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true; renderer.render(scene, oeil); }
    }, oeil, voyage.planete ? OCCLUSION.planete : OCCLUSION.salle);
    voyage.dessinerVoile();
  }
  let fps = 60, last = performance.now();
  function affichage() {
    const lieu = voyage.planete?.nom ?? 'Néréide';
    $('status').textContent = `${Math.round(fps)} images/s · qualité ${q} · ${lieu}`;
    const invite = etat.mode === 'pied' ? voyage.invite() : '';
    if ($('invite').innerHTML !== invite) $('invite').innerHTML = invite;
    $('invite').hidden = !invite;
  }
  const loop = () => {
    const now = performance.now(), ms = now - last; last = now; fps = fps * 0.95 + 0.05 * 1000 / Math.max(ms, 1);
    simuler(Math.min(0.05, ms / 1000)); dessiner(); affichage();
  };

  await Promise.allSettled(PLANETES.map(p => chargerPlanete(p.id)));
  pied();
  await renderer.compileAsync(scene, oeil);
  renderer.setAnimationLoop(loop);

  window.GAME = {
    renderer, rendu, scene, oeil, joueur, voyage, anneau, relais, etat, view, pied,
    advance(n, dt = 1 / 30) { for (let i = 0; i < n; i++) { simuler(dt); } dessiner(); affichage(); },
    simuler(n, dt = 1 / 60) { for (let i = 0; i < n; i++) simuler(dt); },
    stats() { const { render, memory, programs } = renderer.info; return { calls: render.calls, tris: render.triangles, geometries: memory.geometries, textures: memory.textures, programmes: programs.length, quality: q, lieu: voyage.lieu }; },
    stop() { renderer.setAnimationLoop(null); }, start() { last = performance.now(); renderer.setAnimationLoop(loop); },
  };
  if (params.has('view')) view(params.get('view'));
  $('loading').hidden = true; $('hud').hidden = false; window.__ready = true;
}
start().catch(e => { console.error(e); $('label').textContent = 'Erreur : ' + e.message; window.__error = String(e.stack || e); });
