// Démarrage : charge les matières, bâtit la scène, branche le rendu et le jeu.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { G, reglerTextures, chargerTextures, creerMatieres, marquer } from './matieres.js';
import { creerCamion, BOITES } from './camion.js';
import { creerMaison } from './maison.js';
import { creerSol, calculerRelief, CAMION, MAISON } from './terrain.js';
import { creerAtelier } from './equipe.js';
import { Chantier } from './chantier.js';
import { Accessoires } from './accessoires.js';
import { creerInterieur } from './interieur.js';
import { creerBunker, NIVEAU_EAU } from './bunker.js';
import { creerNature } from './nature.js';
import { creerDecor } from './decor.js';
import { creerRendu, bandeHorizon } from './rendu.js';
import { placerGrilles, suivreCamion, chargerLumiere } from './lumiere.js';
import { VUES } from './vues.js';
import { Monde } from './monde.js';
import { Perso } from './perso.js';
import { Pickup } from './conduite.js';
import { Son } from './son.js';
import { Poussiere } from './poussiere.js';
import { Jeu } from './jeu.js';

const $ = id => document.getElementById(id), params = new URLSearchParams(location.search), Q = ['low', 'med', 'high', 'ultra'], qualite = Q.includes(params.get('q')) ? params.get('q') : 'high';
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
  etape('Chargement des matières', 0.02); const atelier = creerAtelier(), corps = atelier.faire({ type: 'corps', fin: { low: 2, med: 1.6, high: 1.25 }[qualite] || 1 }), [T, hdr, R] = await chrono('matieres', () => Promise.all([chargerTextures(k => etape('Chargement des matières', 0.02 + k * 0.4)), new HDRLoader().loadAsync('../assets/hdri/soir.hdr'), calculerRelief(atelier, qualite)]));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.05, 2200), M = creerMatieres(T), tour = 2.35;
  terreSous(hdr); hdr.mapping = THREE.EquirectangularReflectionMapping; scene.background = hdr; const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; scene.backgroundRotation.y = scene.environmentRotation.y = tour; scene.environmentIntensity = 0.62; scene.backgroundIntensity = 0.80;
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
  etape('L’automne tombe', 0.74); await pause(); const nature = await chrono('nature', () => creerNature(dehors, renderer, sol, atelier, qualite, soleil.position.clone().normalize()));
  etape('On meuble', 0.82); await chrono('accessoires', () => A.monter({ maison: dedans, bunker, monde: dehors }, k => etape('On meuble', 0.82 + k * 0.12)));
  placerGrilles(maison); suivreCamion(camion); const cuire = params.has('cuire'), lumiere = cuire ? null : await chrono('lumiere', () => chargerLumiere().catch(e => { console.warn('lumière précalculée absente : ' + e.message); return null; }));
  if (cuire) { const { cuire: calcul, base64 } = await import('./cuisson.js'), d = {}, inv = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -MAISON.ry), o = { chantier: { boites: [...CM.boites, ...CB.boites], lampes: [...CM.lampes, ...CB.lampes] }, boitesCamion: BOITES, soleil: V(...soleil.color.toArray()).multiplyScalar(soleil.intensity), dirSoleil: soleil.position.clone().normalize().applyQuaternion(inv), ciel: moyenneCiel(hdr).multiplyScalar(scene.environmentIntensity) };
    const joindre = (a, b) => { const r = new Uint8Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; }; window.CUIRE = async (partie, passes) => { const t = performance.now(); d[partie] = await calcul(renderer, partie, { ...o, passes }); return partie + ' ' + (performance.now() - t | 0) + ' ms'; };
    window.FICHIER = async n => { const f = { A: () => joindre(d.maison.A, d.bunker0.A), B0: () => joindre(d.maison.B, d.bunker0.B), C0: () => joindre(d.maison.C, d.bunker0.C), B1: () => joindre(d.maison.B, d.bunker1.B), C1: () => joindre(d.maison.C, d.bunker1.C), camion: () => d.camion.A }[n]().slice(); return base64(new Uint8Array(await new Response(new Blob([f]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())); }; }

  // ombre des toits : des plaques simples à la place des tôles ondulées
  maison.traverse(o => { if (o.name === 'toles') o.castShadow = false; }); { const L = CM.boites.filter(b => b.q), o = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), L.length), m = new THREE.Matrix4(); L.forEach((b, i) => o.setMatrixAt(i, m.compose(V((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(b.q[0], 0, b.q[1])), V(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0)))); o.castShadow = true; o.name = 'toits'; maison.add(o); }
  // ---- calque 1 : ce que reflètent les flaques
  for (const o of [camion, dehors, soleil, ...spots]) o.traverse(m => m.layers.enable(1)); maison.children.forEach(o => { if (o !== dedans) o.traverse(m => m.layers.enable(1)); });
  const rendu = creerRendu(renderer, scene, camera, { soleil, phares: spots[0], horizon: bandeHorizon(hdr, tour), sol: sol.userData, qualite, refleter: () => {} }), S = rendu.state;
  const lampes = [...CM.lampes.map(l => ({ ...l, b: 0 })), ...CB.lampes.map(l => ({ ...l, b: 1 }))].map(l => ({ ...l, w: maison.localToWorld(V(...l.p)) })); let courant = 0;
  const secteur = k => { courant = k; lumiere?.courant(k > 0.5 ? 1 : 0); feux.secteur.emissiveIntensity = k * 7; feux.ampoule.emissiveIntensity = k * 14; };

  // ---- le jeu
  etape('Quelqu’un arrive', 0.95); const perso = await chrono('perso', async () => new Perso(await corps, M)); scene.add(perso.racine); perso.racine.traverse(o => o.layers.enable(1)); atelier.fermer();
  const etat = { trappe: 0 }, pickup = new Pickup(camion, sol.userData), portes = [], monde = new Monde({ hauteur: sol.userData.hauteur, murs: [...CM.murs, ...CB.murs], sols: [...CM.sols, ...CB.sols], boites: [...CM.boites, ...CB.boites], obstacles, troncs: nature.troncs, camion: pickup, boitesCamion: BOITES }); monde.portes = portes; pickup.appliquer(0.001, { gaz: 0 });
  const poussiere = new Poussiere(scene, soleil), jeu = new Jeu({ renderer, scene, camera, pickup, perso, monde, maison, sol, actions: [...CM.actions, ...CB.actions], lieux: [...CB.lieux, ...CM.lieux], groupe: maison.localToWorld(CB.groupe.clone()), spots, S, secteur, son: new Son(), poussiere, etat });
  const p = V(), pl = V();
  /** Cache ce que la caméra ne peut pas voir et règle brume, halos et reflets. */
  const preparer = () => {
    camera.updateMatrixWorld(); camera.getWorldPosition(p); pl.copy(p); maison.worldToLocal(pl); const chez = pl.x > -4.3 && pl.x < 4.3 && pl.z > -6.2 && pl.z < 0, puits = pl.x > -1.5 && pl.x < 3.4 && pl.z > -6.1 && pl.z < -4.8, sous = pl.y < -0.45 || (puits && pl.y < 0.5), loin = Math.hypot(pl.x, pl.z + 3);
    bunker.visible = sous || (etat.trappe > 0.02 && chez) || etat.libre; const dessus = !sous || (puits && pl.y > -3.45 && etat.trappe > 0.02); maison.visible = dehors.visible = sol.visible = dessus; camion.visible = dessus; dedans.visible = dessus && loin < 45; S.sous = sous ? 1 : 0; if (jeu.mode === 'libre') S.dedans = chez || sous ? 1 : 0; S.brume = 1 - 0.6 * S.dedans;
    const L = lampes.filter(l => (l.b ? bunker.visible && (l.groupe === 1 || courant > 0.5) : dedans.visible)).map(l => [l.w.distanceToSquared(p), l]).sort((a, b) => a[0] - b[0]); S.halos.forEach((h, i) => { const l = L[i]?.[1]; if (l) { h.p.set(l.w.x, l.w.y, l.w.z, 0); h.c.set(...l.c); } else h.c.set(0, 0, 0); });
    S.corps[0].m.copy(camion.matrixWorld); suivreCamion(camion); spots[0].shadow.autoUpdate = spots[0].intensity > 0 || !spots[0].shadow.map; if (dessus) nature.maj(camera, S.reset); return !sous && Math.hypot(p.x, p.z) < 27 && p.y < 9;
  };
  const taille = () => { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio, 1.5); renderer.setPixelRatio(r); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); rendu.setSize(Math.round(w * r), Math.round(h * r)); }; addEventListener('resize', taille); taille();
  const image = dt => { S.dt = dt; const r = preparer(); renderer.info.reset(); rendu.render(r); };
  const aller = n => { const v = VUES[n], q = V(...v.cam), c = V(...v.cible); if (v.maison) { maison.localToWorld(q); maison.localToWorld(c); } camera.position.copy(q); camera.lookAt(c); camera.fov = v.fov; camera.updateProjectionMatrix(); S.reset = true; jeu.mode = 'libre'; $('menu').hidden = true; etat.libre = !!v.maison && v.cam[1] < 0.5; };
  let t = 0, avant = performance.now(); const pas = dt => { t += dt; G.gTemps.value = t; jeu.maj(dt); image(dt); }, boucle = () => { const n = performance.now(), d = Math.min(0.05, (n - avant) / 1000); cadence(n - avant); avant = n; pas(d); };
  // résolution interne : baisse si l'image tarde, remonte prudemment quand le rythme tient
  let som2 = 0, nb = 0, calme = 0, attente = 0; const cadence = ms => { if (ms > 250 || document.hidden) return; som2 += ms; if (++nb < 45) return; const m = som2 / nb; som2 = nb = 0; if (attente > 0) attente--; if (m > 19.5 && S.scale > 0.62) { rendu.setScale(Math.max(0.62, S.scale - (m > 28 ? 0.12 : 0.06))); if (calme < 0) attente = 24; calme = -1; } else if (m < 17.6 && S.scale < 1 && !attente) { if (++calme > 3) { rendu.setScale(Math.min(1, S.scale + 0.06)); calme = -1; } } else if (calme < 0) calme = 0; };
  etape('Presque prêt', 0.96); await chrono('compilation', async () => { etat.trappe = 1; bunker.visible = true; await renderer.compileAsync(scene, camera); etat.trappe = 0; }); pas(0.016); $('attente').classList.add('fini'); $('menu').hidden = false; renderer.setAnimationLoop(boucle);
  window.GAME = { THREE, jeu, perso, pickup, monde, renderer, scene, camera, camion, maison, dedans, bunker, M, CM, CB, A, G, S, rendu, nature, sol, decor, obstacles, spots, temps, VUES, secteur, soleil, feux, etat, stop() { renderer.setAnimationLoop(null); $('attente').hidden = true; }, start() { avant = performance.now(); renderer.setAnimationLoop(boucle); }, view: aller, advance(n) { for (let i = 0; i < n; i++) pas(1 / 60); }, stats: () => ({ appels: renderer.info.render.calls, tri: renderer.info.render.triangles, echelle: S.scale }) }; window.__ready = true;
}
start().catch(e => { console.error(e); $('etape').textContent = 'La scène n’a pas pu démarrer : ' + e.message; window.__error = String(e.stack || e); });
