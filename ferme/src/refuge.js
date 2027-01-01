// Le refuge de Saint-Aubin, loin à l’est : clairière, chalet au toit rouge, feu de camp, et la famille.
import * as THREE from 'three';
import { Field, mesh, cap, ell, cut, box } from '../../zombie/src/sdf.js';
import { equiper } from './matieres.js';
import { hasard, bruit } from './outils.js';

/** Place du refuge dans le monde : hors de portée de la ville et des collines. */
export const REFUGE = { x: 1500, z: -40, y: 0 };
/** Zone rendue plate (main.js : hauteur du terrain). */
export const auRefuge = x => x > 1300;

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const mats = new Map(), mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, equiper(new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...o }), { nom: 'refuge' })); return mats.get(k); };
const pose = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, ombre = true) => { const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = ombre; o.receiveShadow = true; g.add(o); return o; };
const boite = (g, m, w, h, d, x, y, z, rx, ry, rz) => pose(g, new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz);
const tube = (g, m, r0, r1, h, x, y, z, rx, ry, rz, n = 10) => pose(g, new THREE.CylinderGeometry(r0, r1, h, n), m, x, y, z, rx, ry, rz);

// ------------------------------------------------------------------ les gens : sculptés propres (champs de distance de zombie/src/sdf.js), rien d’un mort
function sculpte(prims, cell) { const o = mesh(new Field(prims), cell), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.normal, 3)); g.setIndex(new THREE.BufferAttribute(o.index, 1)); return g; }
const deux = f => [f(1), f(-1)].flat();

/** Une personne debout, pieds en 0, face à +z. taille : échelle du corps ; tete : échelle de la tête (plus grosse chez l’enfant). */
export function personne({ taille = 1, tete = taille, peau = '#c98f70', cheveux = '#4a2a14', haut = '#6a7a8a', bas = '#3a4558', chaussures = '#3a2a1c', coiffure = 'court', robe = false, carrure = 1 }) {
  const P = new THREE.Group(), corps = new THREE.Group(), c = carrure; corps.scale.setScalar(taille); P.add(corps);
  const jambes = sculpte(deux(s => [cap([s * (robe ? 0.092 : 0.082), robe ? 0.66 : 0.92, -0.003], [s * 0.095, 0.50, 0.002], (robe ? 0.052 : 0.078) * c, 0.050 * c, 0.02), cap([s * 0.095, 0.50, 0.002], [s * 0.102, 0.10, -0.012], 0.050 * c, 0.038 * c, 0.02)]).concat(robe ? [] : ell([0, 0.95, -0.005], [0.14 * c, 0.11, 0.10 * c], 0.05)), 0.012);
  pose(corps, jambes, bas);
  for (const s of [-1, 1]) pose(corps, sculpte([ell([s * 0.103, 0.045, 0.035], [0.054, 0.046, 0.11], 0.02), cap([s * 0.102, 0.12, -0.012], [s * 0.103, 0.05, -0.01], 0.044, 0.05, 0.02)], 0.01), chaussures);
  const buste = sculpte([ell([0, 1.25, -0.008], [0.14 * c, 0.185, 0.098 * c], 0.04), ell([0, 1.09, 0], [0.118 * c, 0.13, 0.085 * c], 0.06), cap([-0.125 * c, 1.38, -0.018], [0.125 * c, 1.38, -0.018], 0.058, 0.058, 0.05), cap([0, 1.40, -0.02], [0, 1.47, -0.012], 0.06, 0.046, 0.03),
    ...(robe ? [cap([0, 1.08, 0], [0, 0.66, 0], 0.112 * c, 0.19 * c, 0.05), cut(box([0, 0.34, 0], [0.4, 0.28, 0.4], 0.004, 0.006))] : [ell([0, 0.99, -0.004], [0.142 * c, 0.09, 0.104 * c], 0.04)])], 0.013);
  pose(corps, buste, haut);
  const bras = [-1, 1].map(s => { const b = new THREE.Group(); b.position.set(s * 0.17 * c, 1.385, -0.018); corps.add(b);
    pose(b, sculpte([cap([0, 0, 0], [s * 0.045, -0.27, 0], 0.050 * c, 0.036 * c, 0.02), cap([s * 0.045, -0.27, 0], [s * 0.06, -0.50, 0.025], 0.036 * c, 0.028, 0.015)], 0.01), haut);
    pose(b, sculpte([cap([s * 0.06, -0.49, 0.025], [s * 0.062, -0.54, 0.03], 0.023, 0.026, 0.015), ell([s * 0.063, -0.575, 0.033], [0.022, 0.048, 0.034], 0.012), cap([s * 0.05, -0.545, 0.05], [s * 0.045, -0.59, 0.065], 0.011, 0.009, 0.008)], 0.006), peau); return b; });
  // tête : pivot à la base du cou
  const T = new THREE.Group(); T.position.set(0, 1.47 * taille, -0.01 * taille); T.scale.setScalar(tete); P.add(T);
  pose(T, sculpte([cap([0, -0.03, 0], [0, 0.085, 0], 0.043, 0.040, 0.02), ell([0, 0.17, 0.004], [0.083, 0.108, 0.096], 0.02), ell([0, 0.118, 0.030], [0.060, 0.052, 0.062], 0.035), cap([0, 0.172, 0.096], [0, 0.140, 0.110], 0.008, 0.011, 0.014),
    ...deux(s => [ell([s * 0.083, 0.160, -0.004], [0.010, 0.028, 0.018], 0.008), cut(ell([s * 0.032, 0.172, 0.096], [0.018, 0.012, 0.015], 0.008))])], 0.0055), peau);
  for (const s of [-1, 1]) { pose(T, new THREE.SphereGeometry(0.0125, 14, 10), mat('#e8e2d8', { roughness: 0.35 }), s * 0.032, 0.172, 0.076, 0, 0, 0, false); pose(T, new THREE.SphereGeometry(0.0064, 10, 8), mat('#3a2412', { roughness: 0.25 }), s * 0.0315, 0.1715, 0.0868, 0, 0, 0, false);
    pose(T, sculpte([cap([s * 0.017, 0.194, 0.092], [s * 0.048, 0.195, 0.083], 0.0036, 0.0028, 0.004)], 0.0022), cheveux); pose(T, sculpte([cap([s * 0.019, 0.182, 0.090], [s * 0.046, 0.181, 0.084], 0.0030, 0.0030, 0.004)], 0.0022), peau); }
  pose(T, new THREE.TorusGeometry(0.024, 0.0036, 6, 18, PI * 0.62), mat('#9a4a42', { roughness: 0.6 }), 0, 0.132, 0.0885, 0.25, 0, PI * 1.19, false);
  const ch = [ell([0, 0.187, -0.012], [0.094, 0.104, 0.108], 0.02), cut(ell([0, 0.140, 0.078], [0.080, 0.100, 0.070], 0.012)), ...deux(s => [cut(ell([s * 0.062, 0.135, 0.040], [0.040, 0.060, 0.050], 0.012))])];
  if (coiffure === 'long') ch.push(cap([0, 0.17, -0.06], [0, -0.04, -0.075], 0.068, 0.062, 0.035), ...deux(s => [cap([s * 0.07, 0.17, -0.02], [s * 0.078, 0.0, -0.035], 0.028, 0.034, 0.025)]));
  if (coiffure === 'couettes') ch.push(...deux(s => [ell([s * 0.088, 0.175, -0.045], [0.022, 0.022, 0.022], 0.01), cap([s * 0.108, 0.165, -0.048], [s * 0.125, 0.04, -0.04], 0.030, 0.014, 0.02)]));
  pose(T, sculpte(ch, 0.007), cheveux);
  return { o: P, tete: T, bras, taille };
}

const FAMILLE = [
  { nom: 'Claire', x: 0.2, z: 0.2, o: { taille: 0.97, peau: '#c9906f', cheveux: '#5a3018', coiffure: 'long', haut: '#8a3a32', bas: '#3a4660', carrure: 0.92 } },
  { nom: 'Léa', x: -0.9, z: -0.7, o: { taille: 0.72, tete: 0.86, peau: '#d29a7a', cheveux: '#7a4a1e', coiffure: 'couettes', haut: '#c8962a', bas: '#55402c', robe: true, carrure: 0.9 } },
  { nom: 'Tom', x: -0.5, z: 1.3, o: { taille: 0.62, tete: 0.82, peau: '#cb9474', cheveux: '#3a2010', coiffure: 'court', haut: '#3a6a8a', bas: '#4a4438', chaussures: '#8a2a20', carrure: 0.95 } },
];

// ------------------------------------------------------------------ le lieu
export class Refuge {
  constructor(scene, monde) {
    const g = this.o = new THREE.Group(); g.name = 'refuge'; g.position.set(REFUGE.x, 0, REFUGE.z); g.visible = false; scene.add(g);
    const r = hasard(4207), X = REFUGE.x, Z = REFUGE.z, dur = (x0, x1, z0, z1, y1 = 3) => monde.blocs.push({ x0: X + x0, x1: X + x1, y0: -0.5, y1, z0: Z + z0, z1: Z + z1 }), rond = (x, z, rr, h = 2) => monde.obstacles.push({ x: X + x, z: Z + z, r: rr, y0: -0.5, y1: h });
    // sol : herbe sèche, terre battue autour du feu et chemin vers l’ouest
    { const geo = new THREE.PlaneGeometry(420, 420, 150, 150); geo.rotateX(-PI / 2); const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), herbe = new THREE.Color('#4a4222'), seche = new THREE.Color('#6a5530'), terre = new THREE.Color('#4a3422');
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), n = bruit(x * 0.11, z * 0.11, 3), m = bruit(x * 0.5, z * 0.5, 8), feu = Math.max(0, 1 - Math.hypot(x, z) / 9), ch = x < 0 ? Math.max(0, 1 - Math.abs(z - Math.sin(x * 0.07) * 2.5) / 3) : 0;
        c.copy(herbe).lerp(seche, Math.min(1, Math.max(0, n * 1.8 - 0.4))).lerp(terre, Math.min(1, Math.max(feu * 1.6, ch * 1.4))).multiplyScalar(0.75 + m * 0.5); col.set([c.r, c.g, c.b], i * 3); const d = Math.hypot(x, z); if (d > 70) p.setY(i, ((d - 70) / 140) ** 2 * (14 + bruit(x * 0.02, z * 0.02, 5) * 30)); }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals(); pose(g, geo, mat('#ffffff', { vertexColors: true, roughness: 1 }), 0, -0.005, 0, 0, 0, 0, false); }
    // herbes et sapins
    const semis = (geo, m, n, f, ombre = false) => { const o = new THREE.InstancedMesh(geo, m, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(); let k = 0; for (let essai = 0; k < n && essai < n * 8; essai++) { const t = f(); if (!t) continue; o.setMatrixAt(k, M.compose(V(t.x, t.y || 0, t.z), q.setFromEuler(e.set(0, r() * 6.28, 0)), V(t.s, t.h ?? t.s, t.s))); o.setColorAt(k, c.setScalar(0.75 + r() * 0.5)); k++; } o.count = k; o.castShadow = ombre; o.receiveShadow = true; o.frustumCulled = false; g.add(o); return o; };
    const brin = new THREE.ConeGeometry(0.018, 0.3, 3); brin.translate(0, 0.14, 0); const touffe = new THREE.BufferGeometry(); { const pos = [], nor = [], a = brin.toNonIndexed(); for (let i = 0; i < 7; i++) { const b = a.clone(); b.rotateZ(r.pm(0.5)); b.rotateX(r.pm(0.5)); b.translate(r.pm(0.09), 0, r.pm(0.09)); pos.push(...b.attributes.position.array); nor.push(...b.attributes.normal.array); } touffe.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); touffe.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); }
    semis(touffe, mat('#7a6a34'), 2600, () => { const a = r() * 6.28, d = 5 + 45 * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d; return x < 0 && Math.abs(z - Math.sin(x * 0.07) * 2.5) < 2.4 ? null : { x, z, s: 0.6 + r() * 0.9 }; });
    const branches = (() => { const pos = [], nor = [], col = []; for (let i = 0; i < 7; i++) { const c = new THREE.ConeGeometry(2.1 - i * 0.25, 1.9 - i * 0.1, 11, 2, true), p = c.attributes.position; for (let j = 0; j < p.count; j++) { const k = 0.78 + r() * 0.44; if (p.getY(j) < 0) p.setXYZ(j, p.getX(j) * k, p.getY(j) + r.pm(0.22), p.getZ(j) * k); } c.translate(0, 2.4 + i * 0.95, 0); c.computeVertexNormals(); const a = c.toNonIndexed(), v = 0.75 + i * 0.07; pos.push(...a.attributes.position.array); nor.push(...a.attributes.normal.array); for (let j = 0; j < a.attributes.position.count; j++) col.push(v, v, v); } const b = new THREE.BufferGeometry(); for (const [n, d] of [['position', pos], ['normal', nor], ['color', col]]) b.setAttribute(n, new THREE.Float32BufferAttribute(d, 3)); return b; })();
    const futs = new THREE.CylinderGeometry(0.14, 0.24, 3, 7); futs.translate(0, 1.5, 0);
    const arbres = []; for (let essai = 0; arbres.length < 420 && essai < 3000; essai++) { const a = r() * 6.28, d = 24 + 150 * r() ** 1.3, x = Math.cos(a) * d, z = Math.sin(a) * d; if (x < 0 && Math.abs(z) < 7) continue; arbres.push({ x, z, s: 0.7 + r() * 0.75, y: d > 70 ? ((d - 70) / 140) ** 2 * (14 + bruit(x * 0.02, z * 0.02, 5) * 30) - 0.3 : 0 }); }
    let i = 0; semis(branches, mat('#263218', { vertexColors: true, side: THREE.DoubleSide }), arbres.length, () => arbres[i++], true); i = 0; semis(futs, mat('#3a2616'), arbres.length, () => arbres[i++], true);
    for (const a of arbres) if (Math.hypot(a.x, a.z) < 48) rond(a.x, a.z, 0.28 * a.s, 4);
    // chalet au toit rouge, porte ouverte vers le feu (côté ouest)
    { const C = new THREE.Group(); C.position.set(10.5, 0, -1); g.add(C); const bois = ['#6a4426', '#5c3a20', '#74502e'];
      const rondin = (long, x, y, z, ry) => tube(C, bois[r() * 3 | 0], 0.15, 0.15, long, x, y, z, 0, ry, PI / 2, 9);
      for (let k = 0; k < 10; k++) { const y = 0.15 + k * 0.27; rondin(6.4, 3, y, 0, PI / 2); rondin(6.4, 0, y + 0.13, -3, 0); rondin(6.4, 0, y + 0.13, 3, 0); if (k < 8) for (const s of [-1, 1]) rondin(2.35, -3, y, s * 1.85, PI / 2); else rondin(6.4, -3, y, 0, PI / 2); }
      for (const s of [-1, 1]) { boite(C, '#8a2a1e', 7.2, 0.12, 4.1, 0, 3.85, s * 1.68, s * 0.62, 0, 0); for (let k = 0; k < 9; k++) boite(C, '#6a1c14', 0.07, 0.04, 4.12, -3.4 + k * 0.85, 3.92, s * 1.68, s * 0.62, 0, 0); }
      for (const x of [-2.9, 2.9]) for (let k = 0; k < 6; k++) boite(C, bois[k % 3], 0.16, 0.3, 5.4 - k * 0.9, x, 2.9 + k * 0.3, 0);
      boite(C, '#7a7468', 0.6, 2.2, 0.6, 1.8, 4.4, -1.2); boite(C, '#4a4640', 0.74, 0.14, 0.74, 1.8, 5.55, -1.2); boite(C, '#3a2a1a', 6, 0.08, 6, 0, 0.04, 0);
      boite(C, '#241608', 0.1, 2.1, 1.25, -3.55, 1.06, 1.28, 0, -0.25, 0); for (const z of [-2, 2]) { boite(C, mat('#1a1208', { emissive: '#ffae48', emissiveIntensity: 1.6 }), 0.04, 0.7, 0.8, -3.17, 1.5, z); boite(C, '#3a2414', 0.08, 0.06, 0.9, -3.2, 1.5, z); boite(C, '#3a2414', 0.08, 0.78, 0.05, -3.2, 1.5, z); }
      boite(C, '#5a3a20', 1.6, 0.06, 6.4, -4, 2.45, 0, 0, 0, 0.16); for (const z of [-3, 3]) tube(C, '#4a3018', 0.07, 0.08, 2.4, -4.65, 1.2, z);
      dur(7.35, 13.65, -4.15, 2.15, 4); }
    // feu de camp : pierres, bûches, flammes, fumée, marmite
    for (let k = 0; k < 11; k++) { const a = k / 11 * 6.28; pose(g, new THREE.DodecahedronGeometry(0.17 + r() * 0.06), '#5a564e', Math.cos(a) * 0.75, 0.09, Math.sin(a) * 0.75, r() * 3, r() * 3, 0); }
    for (let k = 0; k < 5; k++) tube(g, '#2a1a0e', 0.07, 0.09, 1.0, 0, 0.18, 0, 1.15, k * 1.26, 0);
    this.flammes = [['#ff5a10', 0.34, 0.85], ['#ffa020', 0.24, 0.65], ['#ffe070', 0.13, 0.42]].map(([c, rr, h], k) => { const geo = new THREE.ConeGeometry(rr, h, 9, 1, true); geo.translate(0, h / 2, 0); return pose(g, geo, mat('#000000', { emissive: c, emissiveIntensity: 3.2 - k * 0.3, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }), 0, 0.15, 0, 0, k * 2, 0, false); });
    this.fumee = Array.from({ length: 14 }, () => pose(g, new THREE.IcosahedronGeometry(0.2, 1), mat('#8a8a88', { transparent: true, opacity: 0.16, depthWrite: false }), 0, 0, 0, 0, 0, 0, false));
    rond(0, 0, 0.85, 1);
    for (const [x, z, ry] of [[0.2, -2.3, 0], [2.3, 0.6, PI / 2]]) { tube(g, '#5a3c22', 0.2, 0.2, 2.0, x, 0.2, z, 0, ry, PI / 2, 12); rond(x, z, 0.4, 0.5); }
    // fil à linge, potager, tonneau, panneau, palissade à l’entrée
    for (const x of [2.5, 6.5]) tube(g, '#4a3420', 0.05, 0.06, 2.0, x, 1.0, 7); boite(g, '#c8c0ac', 4, 0.012, 0.012, 4.5, 1.9, 7); for (const [x, w, h, c] of [[3.2, 0.55, 0.8, '#3a6a8a'], [4.2, 0.7, 0.55, '#c8c2b0'], [5.2, 0.45, 0.6, '#c8962a'], [5.9, 0.4, 0.45, '#8a3a32']]) boite(g, c, w, h, 0.03, x, 1.9 - h / 2, 7);
    for (let k = 0; k < 4; k++) { boite(g, '#33241a', 3.6, 0.12, 0.55, 3, 0.05, -7 - k * 0.95); for (let j = 0; j < 9; j++) pose(g, new THREE.IcosahedronGeometry(0.11 + r() * 0.08, 0), k % 2 ? '#4a6a2a' : '#6a7a30', 1.4 + j * 0.4 + r.pm(0.07), 0.18, -7 - k * 0.95 + r.pm(0.07), r(), r(), 0); }
    tube(g, '#4a3a28', 0.38, 0.34, 0.95, 6.6, 0.47, 3.2, 0, 0, 0, 14); rond(6.6, 3.2, 0.4, 1);
    { const c = document.createElement('canvas'); c.width = 512; c.height = 192; const x = c.getContext('2d'); x.fillStyle = '#b89a68'; x.fillRect(0, 0, 512, 192); x.strokeStyle = '#4a3018'; x.lineWidth = 12; x.strokeRect(8, 8, 496, 176); x.fillStyle = '#2a1808'; x.textAlign = 'center'; x.font = 'bold 66px sans-serif'; x.fillText('SAINT-AUBIN', 256, 86); x.font = '36px sans-serif'; x.fillText('REFUGE · les vivants', 256, 142);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; boite(g, '#4a3018', 0.08, 0.78, 1.9, -15, 1.55, -4.2, 0, 0, 0); pose(g, new THREE.PlaneGeometry(1.84, 0.69), equiper(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }), { nom: 'refuge-panneau' }), -15.05, 1.55, -4.2, 0, -PI / 2, 0); for (const z of [-4.9, -3.5]) tube(g, '#3a2412', 0.06, 0.07, 1.6, -15, 0.8, z); rond(-15, -4.9, 0.1); rond(-15, -3.5, 0.1); }
    for (let z = -20; z <= 20; z += 0.55) { if (z > -3.2 && z < 3.6) continue; tube(g, '#503620', 0.09, 0.11, 1.5 + r() * 0.3, -18 + r.pm(0.06), 0.75, z, r.pm(0.05), 0, r.pm(0.05), 7); } dur(-18.2, -17.8, -20, -3.2, 2); dur(-18.2, -17.8, 3.6, 20, 2);
    this.famille = FAMILLE.map((f, k) => { const p = personne(f.o); p.nom = f.nom; p.base = V(-1.6 + f.x, 0, 1.4 + f.z); p.o.position.copy(p.base); p.o.rotation.y = -PI / 2; p.phase = k * 2.1; g.add(p.o); return p; });
    this.joie = 0; this.t = 0;
  }
  /** joueur : position monde ; elan : les retrouvailles ont lieu (les enfants courent, les bras s’ouvrent). */
  maj(dt, joueur, elan) {
    this.t += dt; const t = this.t; this.joie = Math.min(1, Math.max(0, this.joie + (elan ? dt / 1.6 : -dt))); const j = this.joie * this.joie * (3 - 2 * this.joie);
    this.flammes.forEach((f, k) => f.scale.set(1 + Math.sin(t * 9 + k * 2) * 0.12, 1 + Math.sin(t * 13 + k) * 0.18 + Math.sin(t * 5.3) * 0.1, 1 + Math.cos(t * 11 + k) * 0.12));
    this.fumee.forEach((f, k) => { const u = (t * 0.13 + k / 14) % 1; f.position.set(Math.sin(k * 7 + t * 0.4) * 0.3 * u + u * 0.9, 1.0 + u * 5, Math.cos(k * 5 + t * 0.3) * 0.3 * u); f.scale.setScalar(0.4 + u * 2.2); f.visible = u < 0.92; });
    const lx = joueur.x - this.o.position.x, lz = joueur.z - this.o.position.z;
    if (!elan) this.axe = null; else if (!this.axe) { const dx = -1.6 - lx, dz = 1.4 - lz, n = Math.hypot(dx, dz) || 1; this.axe = [dx / n, dz / n]; } if (this.axe) this.dernier = [lx + 0, lz + 0, ...this.axe];
    this.famille.forEach((p, k) => {
      // a : vers la famille, c : côté caméra ; Tom contourne son père
      const enfant = p.nom !== 'Claire', [mx, mz, ax, az] = this.dernier || [lx, lz, 1, 0], [a, c] = [[0.95, -0.1], [0.42, 0.42], [-0.52, 0.30]][k], arc = k === 2 ? Math.sin(Math.PI * j) * 0.8 : 0, bx = mx + ax * a + az * (c + arc), bz = mz + az * a - ax * (c + arc);
      p.o.position.set(p.base.x + (bx - p.base.x) * j, Math.abs(Math.sin(t * 9 + k)) * 0.05 * (j > 0.05 && j < 0.98 ? 1 : 0), p.base.z + (bz - p.base.z) * j);
      const d = Math.hypot(lx - p.o.position.x, lz - p.o.position.z);
      const q = p.o.position, cible = d < 14 ? Math.atan2(lx - q.x, lz - q.z) : -PI / 2; let e = cible - p.o.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); p.o.rotation.y += e * Math.min(1, dt * 4);
      p.tete.rotation.set((enfant ? -0.22 : -0.05) * (d < 4 ? 1 : 0) + Math.sin(t * 0.7 + p.phase) * 0.04, Math.sin(t * 0.45 + p.phase) * 0.18 * (1 - j), 0); p.tete.position.y = (1.47 + Math.sin(t * 1.7 + p.phase) * 0.004) * p.taille;
      p.bras.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.set(-j * (enfant ? 2.0 : 1.25) + Math.sin(t * 1.7 + p.phase + i) * 0.025, 0, -s * 0.07 + s * j * 0.18); });
    });
  }
}
