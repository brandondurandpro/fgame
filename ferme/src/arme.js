// Les armes de tir (pistolet, fusil à pompe, carabine, mitraillette, arbalète) : modèles, visée, tir, recul, rechargement, impacts, douilles et boîtes de munitions.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { B } from '../../zombie/src/rig.js';
import { clamp, lerp, doux } from './outils.js';
import { equiper } from './matieres.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, amorti = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const NB = 48, DOUILLE = [1, 1, 1];
/** Une ligne par arme. touche : chiffre qui la sort ; calibre : réserve où elle puise ; dotation : ce qui vient avec elle ; chargeur ; cadence (s) ; duree du rechargement (uneParUne : par cartouche).
 * ecart : [à la hanche, en visant] ; gerbe : [élargissement par coup, son poids] ; plombs, cone : décharge de chevrotine ; degats : 1 = une balle de pistolet au torse (tete : à la tête, sinon 9 fois plus) ;
 * chute : [pleine force jusqu’à, presque plus à] ; perce : corps traversés ; recul : poussée sur le mort ; bruit : [dehors, dedans], rayon d’appel des morts (muet : aucun) ; auto : tir tant que la détente est tenue.
 * bouche : bout du canon dans le repère de l’arme ; montee, secousse : recul à la caméra ; champ : champ visuel en visant [1re, 3e personne] ; lent : freinage de la souris en visant ;
 * main : arme longue, abscisse de la main gauche sur le fût ; douille : gabarit (et rouge) ; cycle : délai avant éjection (pompe, verrou). */
export const ARMES = {
  pistolet: { touche: 1, nom: 'Pistolet', calibre: 'munitions', dotation: 24, chargeur: 12, cadence: 0.19, duree: 1.55, ecart: [0.016, 0.0022], gerbe: [0.55, 0.010], degats: 1, recul: 1, portee: 90, bruit: [55, 22], bouche: [0.178, 0.060], montee: 0.020, secousse: 0.10, champ: [50, 47], douille: DOUILLE },
  pompe: { touche: 4, nom: 'Fusil à pompe', court: 'Pompe', calibre: 'chevrotine', dotation: 12, chargeur: 6, cadence: 0.95, duree: 0.55, uneParUne: true, ecart: [0.012, 0.006], gerbe: [0.3, 0.008], plombs: 9, cone: 0.052, degats: 0.7, tete: 2.2, chute: [7, 30], recul: 2.2, portee: 45, bruit: [75, 32], bouche: [0.62, 0.077], montee: 0.080, secousse: 0.40, champ: [55, 49], main: 0.29, douille: [2.6, 1.8, 1.8], rouge: true, cycle: 0.36 },
  carabine: { touche: 5, nom: 'Carabine de chasse', court: 'Carabine', calibre: 'balles', dotation: 10, chargeur: 5, cadence: 1.3, duree: 2.6, ecart: [0.034, 0.0003], gerbe: [0.6, 0.012], degats: 7, perce: 3, recul: 1.8, portee: 180, bruit: [95, 40], bouche: [0.73, 0.068], montee: 0.055, secousse: 0.28, champ: [20, 23], lent: 0.75, lunette: true, main: 0.27, douille: [2.2, 1.15, 1.15], cycle: 0.6 },
  mitraillette: { touche: 6, nom: 'Mitraillette', calibre: 'munitions', dotation: 30, chargeur: 30, cadence: 0.08, duree: 2.2, auto: true, ecart: [0.030, 0.009], gerbe: [0.30, 0.018], degats: 0.6, chute: [14, 50], recul: 0.5, portee: 60, bruit: [60, 26], bouche: [0.305, 0.062], montee: 0.011, secousse: 0.08, champ: [52, 46], main: 0.17, douille: DOUILLE },
  arbalete: { touche: 7, nom: 'Arbalète', calibre: 'carreaux', dotation: 6, chargeur: 1, cadence: 0.4, duree: 2.1, ecart: [0.014, 0.001], gerbe: [0, 0], degats: 5, recul: 1.2, portee: 50, muet: true, trait: true, bouche: [0.45, 0.083], montee: 0.014, secousse: 0.05, champ: [42, 40], main: 0.23 }
};
/** Armes faites main, repère de la poignée : +x vers la bouche, +y vers le haut. Renvoie [géométrie, matière, partie mobile] ; le pistolet, lui, est un modèle chargé. */
export function pieces(nom) {
  const L = [], mettre = (g, m, q) => L.push([g, m, q]), B = (m, w, h, d, x, y, z = 0, rz = 0, q) => mettre(new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z), m, q),
    T = (m, r, l, x, y, z = 0, q, r1 = r) => mettre(new THREE.CylinderGeometry(r1, r, l, 12).rotateZ(-PI / 2).translate(x, y, z), m, q),
    P = (m, pts, ep, q) => mettre(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: ep, bevelEnabled: false }).translate(0, 0, -ep / 2), m, q),
    F = (m, a, b, r, q) => { const d = V(...b).sub(V(...a)), g = new THREE.CylinderGeometry(r, r, d.length(), 6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); mettre(g, m, q); },
    gachette = () => { mettre(new THREE.TorusGeometry(0.024, 0.004, 6, 14, PI).rotateZ(PI).translate(0.03, 0.026, 0), 'noir'); B('acier', 0.006, 0.022, 0.006, 0.028, 0.017, 0, 0.3); };
  if (nom === 'pompe') {
    P('bois', [[-0.33, -0.078], [-0.33, 0.035], [-0.20, 0.050], [-0.04, 0.072], [-0.02, 0.028], [0.015, 0.028], [-0.015, -0.062], [-0.062, -0.052], [-0.075, -0.002], [-0.19, -0.030]], 0.034); B('noir', 0.014, 0.115, 0.038, -0.335, -0.022);
    B('acier', 0.19, 0.068, 0.042, 0.045, 0.060); B('noir', 0.075, 0.022, 0.044, 0.06, 0.066); T('acier', 0.0135, 0.48, 0.38, 0.077); T('noir', 0.012, 0.37, 0.32, 0.048); T('acier', 0.017, 0.018, 0.49, 0.048); B('acier', 0.014, 0.046, 0.03, 0.50, 0.063); B('laiton', 0.007, 0.009, 0.007, 0.61, 0.095);
    T('bois', 0.026, 0.15, 0.29, 0.048, 0, 'pompe'); for (let i = 0; i < 5; i++) T('noir', 0.0268, 0.006, 0.24 + i * 0.025, 0.048, 0, 'pompe'); gachette();
  } else if (nom === 'carabine') {
    P('bois', [[-0.35, -0.082], [-0.35, 0.030], [-0.22, 0.046], [-0.07, 0.052], [0.02, 0.060], [0.42, 0.058], [0.42, 0.036], [0.14, 0.022], [0.015, 0.020], [-0.018, -0.058], [-0.064, -0.050], [-0.078, -0.004], [-0.20, -0.028]], 0.036); B('noir', 0.014, 0.115, 0.040, -0.355, -0.026);
    T('acier', 0.017, 0.23, 0.07, 0.068); T('acier', 0.0115, 0.55, 0.455, 0.068, 0, undefined, 0.0095); T('noir', 0.014, 0.03, 0.715, 0.068); B('acier', 0.035, 0.008, 0.038, 0.32, 0.052);
    T('noir', 0.016, 0.20, 0.09, 0.128); T('noir', 0.016, 0.07, 0.225, 0.128, 0, undefined, 0.028); T('noir', 0.025, 0.06, -0.04, 0.128, 0, undefined, 0.017); T('verre', 0.024, 0.004, 0.262, 0.128); B('noir', 0.028, 0.022, 0.028, 0.09, 0.15); for (const x of [0.02, 0.15]) B('acier', 0.02, 0.042, 0.022, x, 0.095);
    F('acier', [-0.015, 0.070, 0.012], [-0.02, 0.045, 0.062], 0.0065); mettre(new THREE.SphereGeometry(0.013, 8, 6).translate(-0.021, 0.042, 0.066), 'acier'); gachette();
  } else if (nom === 'mitraillette') {
    B('acier', 0.27, 0.062, 0.042, 0.06, 0.062); T('noir', 0.021, 0.08, 0.232, 0.062); T('acier', 0.0095, 0.04, 0.288, 0.062); for (let i = 0; i < 3; i++) T('acier', 0.0225, 0.007, 0.21 + i * 0.022, 0.062);
    P('noir', [[-0.045, 0.034], [0.018, 0.034], [-0.014, -0.068], [-0.064, -0.056]], 0.032); B('noir', 0.11, 0.022, 0.036, 0.06, 0.022); B('noir', 0.032, 0.17, 0.028, 0.098, -0.062, 0, 0.05, 'chargeur'); B('acier', 0.036, 0.012, 0.032, 0.102, -0.148, 0, 0.05, 'chargeur');
    for (const z of [-0.017, 0.017]) F('acier', [-0.07, 0.078, z], [-0.25, 0.066, z], 0.006); F('acier', [-0.07, 0.040, 0], [-0.25, 0.0, 0], 0.006); B('noir', 0.018, 0.105, 0.046, -0.255, 0.030); B('noir', 0.012, 0.028, 0.008, 0.18, 0.106); B('noir', 0.024, 0.022, 0.026, -0.05, 0.103); B('laiton', 0.035, 0.012, 0.004, 0.05, 0.066, 0.022); gachette();
  } else if (nom === 'arbalete') {
    P('bois', [[-0.29, -0.072], [-0.29, 0.030], [-0.17, 0.046], [-0.05, 0.068], [0.37, 0.068], [0.37, 0.028], [0.11, 0.022], [0.015, 0.020], [-0.018, -0.055], [-0.064, -0.048], [-0.076, -0.004], [-0.17, -0.022]], 0.038); B('noir', 0.014, 0.105, 0.042, -0.295, -0.022);
    B('acier', 0.045, 0.05, 0.065, 0.37, 0.048); for (const s of [1, -1]) { mettre(new THREE.BoxGeometry(0.026, 0.016, 0.24).rotateY(-s * 0.38).translate(0.328, 0.060, s * 0.135), 'noir'); mettre(new THREE.SphereGeometry(0.011, 8, 6).translate(0.284, 0.066, s * 0.246), 'acier'); }
    mettre(new THREE.TorusGeometry(0.038, 0.007, 6, 16).translate(0.43, 0.040, 0), 'acier'); B('acier', 0.025, 0.018, 0.03, 0.10, 0.076); gachette();
    F('corde', [0.284, 0.070, 0.246], [0.284, 0.070, -0.246], 0.0035, 'decharge'); for (const s of [1, -1]) F('corde', [0.284, 0.070, s * 0.246], [0.11, 0.076, 0], 0.0035, 'charge');
    T('bois', 0.0065, 0.32, 0.27, 0.083, 0, 'charge'); T('acier', 0.012, 0.045, 0.45, 0.083, 0, 'charge', 0.001); B('rouge', 0.065, 0.028, 0.002, 0.15, 0.094, 0, 0, 'charge'); B('rouge', 0.065, 0.002, 0.030, 0.15, 0.083, 0, 0, 'charge');
  }
  return L;
}
const a1 = V(), a2 = V(), a3 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m1 = new THREE.Matrix4();
/** Teintes des armes faites main : [couleur, rugosité, métal]. */
export const TEINTES = { acier: [0x3a3d41, 0.36, 0.85], noir: [0x161719, 0.6, 0.35], bois: [0x5c3519, 0.55, 0], laiton: [0xb08a3a, 0.32, 0.8], rouge: [0x8a1c14, 0.6, 0], corde: [0xb9b1a0, 0.8, 0], verre: [0x1d3a48, 0.08, 0.9] };
/** Transparence qui laisse intacte la marque de l'image (canal alpha). */
export const VOILE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export function toile(n, f) { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const trou = () => toile(64, (g, n) => { const h = n / 2, d = (r, c0, c1) => { const q = g.createRadialGradient(h, h, 0, h, h, r); q.addColorStop(0, c0); q.addColorStop(0.55, c0); q.addColorStop(1, c1); g.fillStyle = q; g.beginPath(); for (let i = 0; i <= 18; i++) { const a = i / 18 * 2 * PI, k = r * (0.75 + 0.25 * Math.sin(i * 7.3) * Math.cos(i * 3.1)); g.lineTo(h + Math.cos(a) * k, h + Math.sin(a) * k); } g.fill(); }; d(30, 'rgba(150,140,125,.75)', 'rgba(150,140,125,0)'); d(13, 'rgba(12,10,9,1)', 'rgba(20,16,13,.2)'); });
const eclair = () => toile(128, (g, n) => { const h = n / 2; g.translate(h, h); for (let i = 0; i < 9; i++) { g.rotate(0.7 + i * 0.13); const l = h * (i % 3 ? 0.55 : 0.95), q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, 'rgba(255,240,200,1)'); q.addColorStop(0.4, 'rgba(255,170,70,.7)'); q.addColorStop(1, 'rgba(255,90,10,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -h * 0.13); g.lineTo(l, 0); g.lineTo(0, h * 0.13); g.fill(); } const q = g.createRadialGradient(0, 0, 0, 0, 0, h * 0.4); q.addColorStop(0, 'rgba(255,255,240,1)'); q.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = q; g.fillRect(-h, -h, n, n); });

export class Arme {
  constructor({ scene, M, perso, monde, son, poussiere, spot }) {
    Object.assign(this, { scene, M, perso, monde, son, poussiere, spot, sel: 'pistolet', sortie: false, vise: false, kv: 0, kt: 0, tir: 9, pret: 0, rech: 0, recul: 0, lacet: 0, gerbe: 0, culasse: 0, tirs: 0, touches: 0, tues: 0, marque: 0, tete: false, port: 0, lunette: false, kr: 0, temps: 0, attend: {}, tEj: 0, tPompe: 0, trait: null, dire: null });
    this.avoir = new Set(['pistolet']); this.mags = Object.fromEntries(Object.entries(ARMES).map(([k, F]) => [k, k === 'pistolet' ? F.chargeur : 0])); this.res = { munitions: 36, chevrotine: 0, balles: 0, carreaux: 0 };
    this.o = new THREE.Group(); this.o.name = 'pistolet'; this.o.visible = false; scene.add(this.o); this.pistolet = new THREE.Group(); this.gl = new THREE.Group(); this.pistolet.add(this.gl); this.o.add(this.pistolet); this.modeles = { pistolet: this.pistolet }; this.mobiles = { pompe: [], charge: [], decharge: [], chargeur: [] };
    this.feu = new THREE.Group(); const mf = new THREE.MeshBasicMaterial({ map: eclair(), color: new THREE.Color(9, 7, 5), ...VOILE, blending: THREE.CustomBlending, blendDst: THREE.OneFactor, side: THREE.DoubleSide }); for (const [rx, ry, l, w] of [[0, PI / 2, 0.20, 0.20], [0, 0, 0.30, 0.13], [PI / 2, 0, 0.30, 0.13]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, w), mf); m.rotation.set(rx, ry, 0); m.position.x = ry ? 0.02 : 0.10; m.renderOrder = 9; this.feu.add(m); } this.feu.visible = false; this.o.add(this.feu);
    const d = this.trous = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.075), new THREE.MeshStandardMaterial({ map: trou(), roughness: 0.95, ...VOILE, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), NB); d.count = 0; d.frustumCulled = false; d.receiveShadow = true; d.renderOrder = 2; this.it = 0; scene.add(d);
    this.mdRouge = new THREE.MeshStandardMaterial({ color: 0x8a1c14, roughness: 0.6 }); this.droite = V(1, 0, 0);
    this.douilles = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(Arme.gd ||= new THREE.CylinderGeometry(0.0052, 0.0052, 0.020, 10).rotateZ(PI / 2), Arme.md ||= new THREE.MeshStandardMaterial({ color: 0xc08f3c, metalness: 0.9, roughness: 0.32 })); m.visible = false; scene.add(m); return { m, v: V(), w: V(), t: 9 }; }); this.id = 0; this.boites = [];
  }
  // ------------------------------------------------------------------ l'arme choisie, son chargeur et la réserve de son calibre
  get fiche() { return ARMES[this.sel]; }
  get balles() { return this.mags[this.sel]; }
  set balles(n) { this.mags[this.sel] = n; }
  get reserve() { return this.res[this.fiche.calibre]; }
  set reserve(n) { this.res[this.fiche.calibre] = n; }
  garnir(calibre, n) { this.res[calibre] = (this.res[calibre] || 0) + n; }
  /** Sort l'arme demandée, ou la range si elle est déjà en main. Faux si on ne l'a pas. */
  choisir(nom) { if (!this.avoir.has(nom)) return false; if (nom === this.sel) this.degainer(); else { this.degainer(false); this.sel = nom; this.culasse = this.gerbe = 0; this.degainer(true); } return true; }
  /** Une arme trouvée ou fabriquée : chargée, aussitôt en main. Déjà possédée, il n'en reste que les munitions. */
  obtenir(nom) {
    const F = ARMES[nom]; this.garnir(F.calibre, F.dotation); if (this.avoir.has(nom)) return this.dire?.(`${F.nom} en double : tu ne gardes que les munitions (+ ${F.dotation})`);
    this.avoir.add(nom); this.mags[nom] = F.chargeur; if (nom !== this.sel || !this.sortie) this.choisir(nom); this.dire?.(`${F.nom} en main. Touche ${F.touche} pour ranger ou ressortir`);
  }
  /** Charge le modèle du pistolet, monte les autres armes et dispose les boîtes de munitions : { x, y, z, ry, k }. */
  async charger(munitions = []) {
    const lire = n => new GLTFLoader().loadAsync(`../assets/models/${n}/${n}.gltf`), [p, b] = await Promise.all([lire('service_pistol'), munitions.length ? lire('ammo_box') : null]), mat = new Map(), hab = m => { if (!mat.has(m)) mat.set(m, this.M.habiller(m, { crasse: 0.25, marque: 0.60 })); return mat.get(m); };
    p.scene.updateMatrixWorld(true); p.scene.traverse(m => { if (!m.isMesh || !/_a$/.test(m.name) && !/_a$/.test(m.parent?.name || '')) return; const x = new THREE.Mesh(m.geometry.clone().applyMatrix4(m.matrixWorld), hab(m.material)); x.castShadow = x.receiveShadow = true; x.name = m.name; (/slide/.test(m.name + m.parent?.name) ? this.gl : this.pistolet).add(x); });
    this.ceinture = this.pistolet.clone(); this.ceinture.visible = false; this.scene.add(this.ceinture); this.ceinture.traverse(o => o.layers.enable(1)); this.monter();
    const bm = []; b?.scene.updateMatrixWorld(true); b?.scene.traverse(m => { if (m.isMesh) bm.push([m.geometry.clone().applyMatrix4(m.matrixWorld), this.M.habiller(m.material, { crasse: 0.35 })]); });
    this.modeleMunitions = bm; this.ajouter(munitions); this.o.traverse(o => o.layers.enable(1));
  }
  /** Les armes faites main : un maillage par matière et par partie mobile. */
  monter() {
    const mats = {}, mat = n => mats[n] ||= equiper(new THREE.MeshStandardMaterial({ color: TEINTES[n][0], roughness: TEINTES[n][1], metalness: TEINTES[n][2] }), { nom: 'simple' });
    for (const nom in ARMES) { if (nom === 'pistolet') continue; const g = this.modeles[nom] = new THREE.Group(), lots = new Map(); g.name = nom; g.visible = false; this.o.add(g);
      for (const [ge, m, q = ''] of pieces(nom)) { const c = m + '|' + q; if (!lots.has(c)) lots.set(c, []); lots.get(c).push(ge.index ? ge.toNonIndexed() : ge); }
      for (const [c, L] of lots) { const [m, q] = c.split('|'), x = new THREE.Mesh(mergeGeometries(L), mat(m)); x.castShadow = x.receiveShadow = true; g.add(x); if (q) this.mobiles[q].push(x); }
    }
  }
  /** Pose des boîtes de munitions supplémentaires (immeuble bâti en cours de route). */
  ajouter(munitions) {
    const bm = this.modeleMunitions || []; for (const q of munitions) { const g = new THREE.Group(); for (const [ge, ma] of bm) { const x = new THREE.Mesh(ge, ma); x.receiveShadow = true; g.add(x); } g.position.set(q.x, q.y, q.z); g.rotation.y = q.ry; g.name = 'munitions'; this.scene.add(g); this.boites.push({ type: 'munitions', o: g, x: q.x, y: q.y, z: q.z, k: q.k, bat: q.bat, pris: false }); g.traverse(o => o.layers.enable(1)); }
  }
  sauver() { return { avoir: [...this.avoir], sel: this.sel, mags: { ...this.mags }, res: { ...this.res } }; }
  restaurer(e) {
    this.avoir = new Set(['pistolet', ...(e.avoir || []).filter(n => ARMES[n])]); this.sel = this.avoir.has(e.sel) ? e.sel : 'pistolet'; for (const k in this.mags) if (e.mags?.[k] >= 0) this.mags[k] = Math.min(e.mags[k], ARMES[k].chargeur); for (const k in this.res) if (e.res?.[k] >= 0) this.res[k] = e.res[k]; this.rech = 0;
  }
  degainer(v = !this.sortie) { if (v === this.sortie) return; this.sortie = v; this.rech = 0; this.tEj = this.tPompe = 0; this.pret = v && this.fiche.main ? 0.45 : 0.3; this.son.jouer(v ? 'degaine' : 'rengaine'); }
  recharger() { const F = this.fiche; if (!this.sortie || this.rech > 0 || this.balles >= F.chargeur || this.reserve <= 0) return; this.rech = F.duree; if (F.uneParUne) { this.rech += 0.2; this.sonCartouche(0.35); } else this.son.jouer('chargeur'); }
  /** Boîte de 9 mm ; il s'y trouve aussi de quoi nourrir les armes qu'on possède. */
  ramasser(b) { b.pris = true; b.o.visible = false; this.garnir('munitions', 24); if (this.avoir.has('pompe')) this.garnir('chevrotine', 4); if (this.avoir.has('carabine')) this.garnir('balles', 3); this.son.jouer('munitions'); }
  // ------------------------------------------------------------------ sons propres à chaque arme
  synth(f) { const s = this.son; if (s.c) f(s, s.c.currentTime, s.bus(1)); }
  sonCartouche(dans = 0) { this.synth((s, t, d) => { s.bruit(t + dans, 0.03, 0.3, d, { f0: 2100, q: 3 }); s.bruit(t + dans + 0.07, 0.04, 0.35, d, { f0: 900, q: 2 }); }); }
  sonTir(clos) {
    const n = this.sel; if (n === 'pistolet') return this.son.coupDeFeu(clos);
    if (n === 'arbalete') return this.synth((s, t, d) => { s.ton(t, 0.16, 0.5, d, 230, 85, 'triangle'); s.bruit(t, 0.05, 0.4, d, { f0: 1600, f1: 500, q: 2 }); s.bruit(t + 0.01, 0.14, 0.12, d, { f0: 3400, f1: 1200, q: 1, a: 0.02 }); });
    if (n === 'mitraillette') return this.synth((s, t, d) => { s.bruit(t, 0.015, 0.9, d, { type: 'highpass', f0: 2900, a: 0.0006 }); s.bruit(t, 0.11, 1.0, d, { type: 'lowpass', f0: 3600, f1: 320, a: 0.0008 }); s.ton(t, 0.08, 0.8, d, 190, 60, 'sine', 0.0008); if (!clos) s.bruit(t + 0.16, 0.3, 0.07, d, { type: 'lowpass', f0: 900, f1: 130, a: 0.02 }); });
    this.son.coupDeFeu(clos); this.synth((s, t, d) => { if (n === 'pompe') { s.ton(t, 0.34, 1.5, d, 105, 30, 'sine', 0.001); s.bruit(t, 0.38, 1.3, d, { type: 'lowpass', f0: 1500, f1: 70, a: 0.002 }); } else { s.bruit(t, 0.05, 1.4, d, { type: 'highpass', f0: 1700, a: 0.0005 }); s.bruit(t + 0.12, 1.4, 0.22, d, { type: 'lowpass', f0: 1100, f1: 70, a: 0.05 }); } });
  }
  /** Écarte un peu une direction, dans un cône. */
  devier(d, ec) { const an = Math.random() * 2 * PI, ra = Math.sqrt(Math.random()) * ec; return d.addScaledVector(a1, Math.cos(an) * ra).addScaledVector(a2, Math.sin(an) * ra).normalize(); }
  /** Tire vers ce que vise la caméra. Renvoie vrai si le coup est parti ; this.trait dit alors où retrouver le carreau. */
  tirer(camera, recule, horde, dehors) {
    const F = this.fiche; if (!this.sortie) { this.degainer(true); return false; } if (F.uneParUne && this.rech > 0 && this.balles > 0) this.rech = 0; /* une cartouche dans le tube suffit à interrompre */ if (this.rech > 0 || this.temps < (this.attend[this.sel] || 0) || this.pret > 0) return false; /* chaque arme a son temps de repos, même rangée */ if (this.balles <= 0) { this.tir = 0; this.attend[this.sel] = this.temps + F.cadence; if (this.reserve > 0) this.recharger(); else this.son.jouer('vide'); return false; }
    this.balles--; if (!F.muet) this.tirs++; this.tir = 0; this.attend[this.sel] = this.temps + F.cadence; this.kt = 1.3; this.trait = null; const W = this.monde, c = V().setFromMatrixPosition(camera.matrixWorld), d = camera.getWorldDirection(V()), ec = lerp(F.ecart[0], F.ecart[1], this.kv) + this.gerbe * F.gerbe[1]; a1.set(1, 0, 0).applyQuaternion(camera.quaternion); a2.set(0, 1, 0).applyQuaternion(camera.quaternion); this.devier(d, ec);
    // point visé par la caméra, puis trajet réel depuis la bouche du canon
    const de = c.clone().addScaledVector(d, recule), w = W.rayon(de, d, F.portee), h = horde?.rayon(de, d, w ? w.t : F.portee), but = de.clone().addScaledVector(d, h ? h.t + 0.1 : w ? w.t : F.portee), tete = this.perso.tetePos(V()); this.o.updateMatrixWorld(true); const bo = this.o.localToWorld(V(F.bouche[0], F.bouche[1], 0)), dep = tete.clone().lerp(bo, 0.35);
    // collé à un mur, le bout d’une arme longue passe derrière : le trajet repart alors de la tête
    if (F.main) { const v = dep.clone().sub(tete), l = v.length(); if (W.rayon(tete, v.divideScalar(l), l + 0.05) || but.clone().sub(dep).dot(d) <= 0) dep.copy(tete); }
    const axe = but.clone().sub(dep), L = axe.length(); axe.divideScalar(L);
    // chaque plomb, chaque corps traversé ajoute ses dégâts au mort touché : il n'encaisse qu'un choc par coup de feu
    const pris = new Map(), loin = F.plombs || F.perce; let murs = 0, w2 = null, dd = axe;
    for (let i = 0; i < (F.plombs || 1); i++) {
      dd = F.plombs ? this.devier(axe.clone(), F.cone * (1 - 0.25 * this.kv)) : axe; w2 = W.rayon(dep, dd, loin ? F.portee : L + 0.3); const max = w2 ? w2.t : loin ? F.portee : L + 0.6; let sauf = null, force = 1, h2 = null;
      for (let n = 0; n < (F.perce || 1); n++) {
        h2 = horde?.rayon(dep, dd, max, sauf); if (!h2) break; (sauf ||= new Set()).add(h2.z); const tc = h2.part === 'head', chute = F.chute ? clamp(1 - (h2.t - F.chute[0]) / (F.chute[1] - F.chute[0]), 0.2, 1) : 1; let q = pris.get(h2.z);
        if (!q) pris.set(h2.z, q = { pv: 0, part: h2.part, p: dep.clone().addScaledVector(dd, h2.t), d: dd, t: h2.t }); else if (tc) { q.part = 'head'; q.p = dep.clone().addScaledVector(dd, h2.t); } q.pv += (tc ? F.tete ?? 9 * F.degats : (h2.part === 'torso' ? 1 : 0.6) * F.degats) * chute * force; force *= 0.7;
      }
      if (!sauf && w2) this.impact(dep.clone().addScaledVector(dd, w2.t), w2.n, dd, w2.t, murs++ > 0);
    }
    let touche = null, atete = false; for (const [z, q] of pris) { const vif = z.etat !== 'mort'; if (horde.toucher(z, q.part, q.d, q.p, q.pv, F.recul).mort && vif) this.tues++; this.sang(q.p, q.d, q.part === 'head'); touche ||= q; atete ||= q.part === 'head'; if (F.trait) this.trait = { x: z.x, y: z.y, z: z.z }; }
    if (touche) { this.touches++; this.marque = 0.22; this.tete = atete; this.son.jouer('chair', touche.t * 0.3); } else if (F.trait && w2) { const p = dep.clone().addScaledVector(dd, w2.t - 0.25); this.trait = { x: p.x, y: W.sol(p.x, p.z, p.y), z: p.z }; }
    if (!F.muet) horde?.appel(c.x, c.z, F.bruit[dehors ? 0 : 1], this.perso.racine.position.y); this.sonTir(dehors ? 0 : 1); this.recul = 1; this.lacet = (Math.random() - 0.5); this.culasse = 1; this.gerbe = Math.min(1.6, this.gerbe + F.gerbe[0]);
    if (!F.muet) { this.feu.visible = true; this.feu.position.set(F.bouche[0], F.bouche[1], 0); this.feu.rotation.x = Math.random() * PI; this.feu.scale.setScalar((0.8 + Math.random() * 0.5) * (F.plombs ? 1.7 : F.perce ? 1.35 : 1)); this.spot.t = 0.06;
      for (let i = 0; i < 3; i++) this.poussiere.jeter(bo.x, bo.y, bo.z, d.x * (0.8 + i * 0.5), 0.15 + Math.random() * 0.2, d.z * (0.8 + i * 0.5), { d: 0.7 + Math.random() * 0.5, s0: 0.03, s1: 0.28, o: 0.10, c: [0.5, 0.5, 0.5] }); }
    if (F.douille) { this.droite.copy(a1); if (F.cycle) this.tEj = F.cycle; else this.ejecter(); } return true;
  }
  ejecter() {
    const F = this.fiche, q = this.douilles[this.id++ % 10]; this.o.updateMatrixWorld(true); this.o.localToWorld(q.m.position.set(0.03, 0.07, 0.012)); q.v.copy(this.droite).multiplyScalar(1.2 + Math.random() * 0.8).add(a3.set(0, 1.5 + Math.random() * 0.6, 0)); q.w.set(Math.random() * 20, Math.random() * 20, Math.random() * 20); q.m.material = F.rouge ? this.mdRouge : Arme.md; q.m.scale.set(...F.douille); q.t = 0; q.m.visible = true; q.n = 0;
  }
  sang(p, d, fort) { const P = this.poussiere; for (let i = 0; i < (fort ? 20 : 11); i++) { const k = 0.6 + Math.random() * 2; P.jeter(p.x, p.y, p.z, d.x * k + (Math.random() - 0.5) * 1.6, d.y * k + Math.random() * 1.5, d.z * k + (Math.random() - 0.5) * 1.6, { d: 0.6, s0: 0.012 + Math.random() * 0.03, s1: 0.012, o: 0.95, g: 9.8, c: [0.10, 0.008, 0.006], net: 1 }); } for (let i = 0; i < 3; i++) P.jeter(p.x, p.y, p.z, d.x * 0.7, 0.1, d.z * 0.7, { d: 0.4, s0: 0.06, s1: 0.34, o: 0.30, c: [0.14, 0.02, 0.016] }); }
  impact(p, n, d, l, muet = false) {
    const P = this.poussiere, N = V(...n); for (let i = 0; i < 9; i++) { const k = 0.7 + Math.random() * 1.8; P.jeter(p.x, p.y, p.z, N.x * k + (Math.random() - 0.5) * 1.3, N.y * k + Math.random() * 1.2, N.z * k + (Math.random() - 0.5) * 1.3, { d: 0.55, s0: 0.008 + Math.random() * 0.018, s1: 0.008, o: 0.95, g: 9.8, c: [0.20, 0.17, 0.14], net: 1 }); } for (let i = 0; i < 4; i++) P.jeter(p.x + N.x * 0.03, p.y + N.y * 0.03, p.z + N.z * 0.03, N.x * 0.7, N.y * 0.7 + 0.1, N.z * 0.7, { d: 0.9, s0: 0.05, s1: 0.45, o: 0.22, c: [0.42, 0.38, 0.33] });
    if (!muet) this.son.jouer('impact', l * 0.35); q1.setFromUnitVectors(a1.set(0, 0, 1), N).multiply(q2.setFromAxisAngle(a2.set(0, 0, 1), Math.random() * 6.28)); this.trous.setMatrixAt(this.it, m1.compose(p.clone().addScaledVector(N, 0.004), q1, a3.setScalar(0.8 + Math.random() * 0.5))); this.it = (this.it + 1) % NB; this.trous.count = Math.min(NB, this.trous.count + 1); this.trous.instanceMatrix.needsUpdate = true;
  }
  /** Avant l'animation du corps : met à jour les états. actif : à pied et en jeu. */
  maj(dt, { actif, premiere }) {
    const F = this.fiche, v = actif && this.sortie && this.vise && this.rech <= 0; this.kv = amorti(this.kv, v ? 1 : 0, 13, dt); this.kt = Math.max(0, this.kt - dt); this.tir += dt; this.temps += dt; this.pret = Math.max(0, this.pret - dt); this.recul *= Math.exp(-11 * dt); this.culasse = Math.max(0, this.culasse - dt * 14); this.gerbe = Math.max(0, this.gerbe - dt * 2.4); this.marque = Math.max(0, this.marque - dt); if (this.tir > 0.045) this.feu.visible = false; if (this.spot.t > 0) this.spot.t -= dt;
    // pompe ou verrou : l'étui saute un peu après le coup
    if (this.tEj > 0 && (this.tEj -= dt) <= 0) { this.ejecter(); this.tPompe = 0.3; this.son.jouer('culasse'); } this.tPompe = Math.max(0, this.tPompe - dt);
    if (this.rech > 0) { const a = this.rech; this.rech -= dt; if (!F.uneParUne && a > 0.35 && this.rech <= 0.35) this.son.jouer('culasse'); if (this.rech <= 0) { const n = Math.min(F.uneParUne ? 1 : F.chargeur - this.balles, this.reserve); this.balles += n; this.reserve -= n; this.rech = 0; if (F.uneParUne) { if (this.balles < F.chargeur && this.reserve > 0) { this.rech = F.duree; this.sonCartouche(0.2); } else { this.tPompe = 0.3; this.son.jouer('culasse'); } } } }
    // l'arbalète se retend d'elle-même
    if (F.trait && actif && this.sortie && !this.balles && this.tir > 0.35 && this.rech <= 0) this.recharger();
    // tenue : 0 bras ballants (arme longue en travers du corps), 1 arme levée
    this.tenue = amorti(this.tenue || 0, actif && this.sortie && (this.vise || this.kt > 0 || this.rech > 0 || premiere) ? 1 : 0, 11, dt); this.port = amorti(this.port, this.sortie ? 1 : 0, 10, dt); this.kr = amorti(this.kr, this.rech > 0 ? 1 : 0, 12, dt); for (const q of this.douilles) { if (q.t > 4) { q.m.visible = false; continue; } q.t += dt; if (q.n > 3) continue; q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += q.w.x * dt; q.m.rotation.y += q.w.y * dt; const h = this.monde.sol(q.m.position.x, q.m.position.z, q.m.position.y + 0.05, 0.05); if (q.m.position.y < h + 0.006) { q.m.position.y = h + 0.006; if (!q.n++) this.son.jouer('douille'); q.v.y = Math.abs(q.v.y) * 0.35; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.4); } }
    const r = this.rech > 0 ? clamp(1 - this.rech / F.duree) : 0, br = F.uneParUne ? this.kr : this.rech > 0 ? doux(0, 0.15, r) * (1 - doux(0.85, 1, r)) : 0; return { on: this.sortie, k: this.tenue, v: this.kv, recul: this.recul, lacet: this.lacet, rech: r, br, premiere, main: F.main, uneParUne: F.uneParUne, port: this.port, pompe: F.uneParUne ? Math.sin(PI * this.tPompe / 0.3) : 0 };
  }
  /** Le pistolet à la ceinture, côté droit. */
  accrocher(o) {
    const R = this.perso.rig, b = R.bones[B.hips]; b.localToWorld(o.position.set(-0.178, 0.045, 0.02)); b.getWorldQuaternion(q1); m1.makeBasis(a1.set(0.06, -1, 0.10).normalize(), a2.set(0, 0.10, 1).normalize(), a3.crossVectors(a1, a2).normalize()); a2.crossVectors(a3, a1); m1.makeBasis(a1, a2, a3); o.quaternion.copy(q1).multiply(q2.setFromRotationMatrix(m1));
  }
  /** Après l'animation : pose l'arme dans la main, canon vers la visée. */
  poser(dir) {
    const P = this.perso, R = P.rig, F = this.fiche, la = (P.racine.visible || this.lunette) && P.racine.parent === this.scene && !!this.ceinture; this.o.visible = la && !this.lunette; if (this.ceinture) this.ceinture.visible = this.o.visible && this.sortie && this.sel !== 'pistolet'; if (!la) return; P.racine.updateMatrixWorld(true); this.gl.position.x = -0.036 * this.culasse;
    const main = this.sortie ? this.sel : 'pistolet'; for (const k in this.modeles) this.modeles[k].visible = k === main; if (this.ceinture.visible) this.accrocher(this.ceinture);
    const M = this.mobiles, course = Math.sin(PI * this.tPompe / 0.3); for (const x of M.pompe) x.position.x = -0.075 * course; for (const x of M.charge) x.visible = this.mags.arbalete > 0; for (const x of M.decharge) x.visible = !this.mags.arbalete; const ch = this.sortie && this.sel === 'mitraillette' && this.rech > 0 ? 1 - this.rech / F.duree : 0; for (const x of M.chargeur) x.visible = ch < 0.18 || ch > 0.66;
    if (!this.sortie) return this.accrocher(this.o);
    const h = a1.setFromMatrixPosition(R.bones[B.handR].matrixWorld), c = a2.setFromMatrixPosition(R.bones[B.foreR].matrixWorld), av = h.clone().sub(c).normalize(), k = this.tenue, longue = F.main && P.canon, d = longue ? P.canon.clone().applyQuaternion(P.racine.quaternion) : av.clone().lerp(dir, doux(0, 0.8, k)).normalize(); d.y += this.recul * (longue ? 0.10 : 0.22) * k; d.normalize(); const haut = V(0, 1, 0); if (!longue && k < 0.99) { const f = V(Math.sin(P.racine.rotation.y), 0.25, Math.cos(P.racine.rotation.y)); haut.lerp(f, 1 - k).normalize(); } if (this.bascule) haut.addScaledVector(V(Math.cos(P.racine.rotation.y), 0, -Math.sin(P.racine.rotation.y)), this.bascule);
    const z = V().crossVectors(d, haut).normalize(), y = V().crossVectors(z, d).normalize(); this.o.quaternion.setFromRotationMatrix(m1.makeBasis(d, y, z)); this.o.position.copy(h).addScaledVector(av, 0.072).addScaledVector(y, 0.012);
  }
}
