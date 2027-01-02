// Le hangar des Cauris : une nef basse posée sur la plateforme de l'ancien héliport, grande porte face à la zone de
// plongée et toit fendu sur le ciel. Bâti avec la ville en simple ébauche ; après le démarrage, habiller() charge et
// bâtit par tranches la flotte (flotte.js) puis la charpente, la dalle et le matériel (hangar-decor.js). Fournit aussi
// la physique à pied, les volumes pleins pour le vol et les bouées de la zone.
// Repère local : centre au sol de la nef, porte vers -z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pol } from './plan.js';
import { DECALAGE, ZONE, PILOTIS, ASCENSEUR } from './raccord.js';
import { pousserHors, dansObstacle } from './mondes/physique.js';
import { bordDuVaisseau } from './abysses/navire/bord.js';
import { matiereHangar, placerLampes } from './hangar-lumiere.js';

const [CX, CZ] = pol(131, 636);
const ZX = ZONE.x + DECALAGE.x, ZZ = ZONE.z + DECALAGE.z;
export const CAP = Math.atan2(-(ZX - CX), -(ZZ - CZ));      // la porte (-z local) regarde la zone de plongée
export const SOL = 12.5 + 3.4 + 0.3;                        // la dalle, sur le gradin de la plateforme
const LX = 23, LZ = 31, H = 11, FAITE = 16, FENTE = 7, PORTE = 13, HPORTE = 9.6, PARVIS = 8;
const C = Math.cos(CAP), S = Math.sin(CAP);
const monde = (x, z) => [CX + x * C + z * S, CZ - x * S + z * C];
const local = (x, z) => [(x - CX) * C - (z - CZ) * S, (x - CX) * S + (z - CZ) * C];
/** (x, z) du monde est-il sous l'emprise de la nef, à `marge` près ? (le petit bâti s'en écarte) */
export const surLeHangar = (x, z, marge = 0) => { const [u, v] = local(x, z); return Math.abs(u) < LX + 3 + marge && v > -LZ - PARVIS - 2 - marge && v < LZ + 3 + marge; };

export const ASCENSEUR_HANGAR = { x: 0, z: 25 };            // local
export const POSTE = { x: 0, z: -8 };                       // local : le vaisseau du voyageur, proue vers la porte
export const RANGEES = [-15, 15].flatMap(x => [-22, -8.5, 5, 18.5].map(z => [x, z]));
/** Hauteur du centre d'un vaisseau posé sur la dalle (les patins s'y logent). */
export const ASSIETTE = 1.45 - 0.12;
export const DECLIVITE = 0.1;                               // de la rampe, pour toucher la dalle
export const POTEAUX_Z = Array.from({ length: 7 }, (_, i) => -LZ + 0.5 + i * 10.2);
const PASS_Y = 5.15, PASS_X = 20.7;                         // les passerelles, au-dessus des postes
// le matériel au sol : [genre, x, z, demi-largeur x, demi-largeur z, hauteur, orientation]
const G = Math.PI / 2, poste = (genre, s, z, h) => [genre, s * 21.4, z, 0.68, 1.75, h, -s * G];
export const MOBILIER = [
  poste('etabli', -1, -22, 2.8), poste('console', -1, -8.5, 2.2), poste('chariot', -1, 5, 1.2), poste('caisses', -1, 18.5, 1.6),
  poste('futs', 1, -22, 1.15), poste('etabli', 1, -8.5, 2.8), poste('console', 1, 5, 2.2), poste('gaz', 1, 18.5, 1.6),
  ...[[-1, -5.2], [1, -18.8], [-1, 21.6], [1, 8.2]].map(([s, z]) => ['groupe', s * 18.9, z, 0.55, 0.9, 1.2, -s * G]),
  ['caisses', -19.8, 27.3, 1.6, 0.75, 1.7, Math.PI], ['futs', 19.4, 28.3, 1.55, 0.65, 1.15, Math.PI],
  ['caisses', -20.1, -28.8, 1.6, 0.75, 1.7, 0], ['chariot', 19.9, -28.8, 1.85, 0.45, 1.2, 0],
];

export function creerHangar(scene) {
  const groupe = new THREE.Group(); groupe.position.set(CX, 0, CZ); groupe.rotation.y = CAP; scene.add(groupe);

  // ------------------------------------------------ l'ébauche : ce qu'on voit de la ville avant l'habillage
  const ebauche = new THREE.Group(); groupe.add(ebauche);
  const dalleHaute = new THREE.Group(); dalleHaute.position.y = SOL; groupe.add(dalleHaute);   // le repère de l'habillage
  placerLampes(dalleHaute);
  const std = o => new THREE.MeshStandardMaterial(o);
  const M = {
    olive: std({ color: 0x59574a, roughness: 0.72, metalness: 0.25 }),
    panneau: std({ color: 0x737058, roughness: 0.68, metalness: 0.2 }),
    sombre: std({ color: 0x2c2f30, roughness: 0.55, metalness: 0.5 }),
    bronze: std({ color: 0x6d4f2c, roughness: 0.45, metalness: 0.7 }),
    ambre: std({ color: 0x111111, emissive: 0xffa62a, emissiveIntensity: 2.2 }),
    cyan: std({ color: 0x111111, emissive: 0x54e4ff, emissiveIntensity: 1.4 }),
    blanc: std({ color: 0x111111, emissive: 0xffe6c0, emissiveIntensity: 2.4 }),
    dalle: std({ color: 0xffffff, roughness: 0.62, metalness: 0.35, map: dallage() }),
  };
  const lots = new Map();
  const poser = (mat, g) => (lots.get(mat) ?? lots.set(mat, []).get(mat)).push(g.index ? g.toNonIndexed() : g);
  /** Boîte donnée par ses bornes locales (y depuis la dalle). */
  const bloc = (mat, x0, x1, y0, y1, z0, z1) => poser(mat, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, SOL + (y0 + y1) / 2, (z0 + z1) / 2));

  // ------------------------------------------------ la dalle et le parvis
  {
    const g = new THREE.PlaneGeometry(2 * LX, 2 * LZ + PARVIS).rotateX(-Math.PI / 2).translate(0, SOL, -PARVIS / 2);
    poser(M.dalle, g);
    const socle = new THREE.Mesh(new THREE.BoxGeometry(2 * LX + 2, 0.88, 2 * LZ + PARVIS + 1.6).translate(0, SOL - 0.46, -(PARVIS + 0.6 - 1) / 2), M.sombre);
    socle.receiveShadow = true; groupe.add(socle);
    for (const x of [-LX + 0.4, LX - 0.4]) for (let z = -LZ - PARVIS + 1; z < -LZ - 1; z += 2) bloc(M.bronze, x - 0.06, x + 0.06, 0, 1.05, z - 0.06, z + 0.06);
    for (const x of [-LX + 0.4, LX - 0.4]) bloc(M.bronze, x - 0.08, x + 0.08, 1.0, 1.14, -LZ - PARVIS, -LZ - 1);
    for (let x = -12; x <= 12; x += 3) bloc(M.ambre, x - 0.35, x + 0.35, 0, 0.08, -LZ - PARVIS - 0.5, -LZ - PARVIS - 0.15);
  }
  // ------------------------------------------------ les murs : cuirasse olive, côtes de bronze, filets de lumière
  const murs = [[-LX - 1, -LX, -LZ, LZ], [LX, LX + 1, -LZ, LZ], [-LX - 1, LX + 1, LZ, LZ + 1],
    [-LX - 1, -PORTE, -LZ - 1, -LZ], [PORTE, LX + 1, -LZ - 1, -LZ]];
  for (const [x0, x1, z0, z1] of murs) bloc(M.olive, x0, x1, 0, H, z0, z1);
  bloc(M.olive, -PORTE, PORTE, HPORTE, H, -LZ - 1, -LZ);
  for (const s of [-1, 1]) {
    for (let z = -LZ + 0.5; z <= LZ; z += 10.2) {
      bloc(M.bronze, s * LX - 0.5, s * LX + 0.5, 0, H + 0.3, z - 0.45, z + 0.45);
      bloc(M.bronze, s * (LX + 1) - 0.5, s * (LX + 1) + 0.5, -0.5, H - 1.5, z - 0.6, z + 0.6);     // contreforts, dehors
      bloc(M.blanc, s * LX - s * 0.56 - 0.04, s * LX - s * 0.56 + 0.04, 7.2, 9.4, z - 0.12, z + 0.12);
    }
    for (let z = -LZ + 5.6; z < LZ; z += 10.2) {
      bloc(M.panneau, s * LX - s * 0.25 - 0.1, s * LX - s * 0.25 + 0.1, 1.2, 6.4, z - 3.9, z + 3.9);
      bloc(M.sombre, s * LX - s * 0.4 - 0.08, s * LX - s * 0.4 + 0.08, 2.2, 5.4, z - 2.4, z + 2.4);
      bloc(M.ambre, s * LX - s * 0.52 - 0.03, s * LX - s * 0.52 + 0.03, 5.65, 5.8, z - 1.4, z + 1.4);
      bloc(M.panneau, s * (LX + 1.15) - 0.1, s * (LX + 1.15) + 0.1, 2.5, 8.5, z - 3.6, z + 3.6);
      bloc(M.cyan, s * (LX + 1.3) - 0.04, s * (LX + 1.3) + 0.04, 9.4, 9.6, z - 3.6, z + 3.6);
    }
    bloc(M.cyan, s * LX - s * 0.06 - 0.03, s * LX - s * 0.06 + 0.03, 0.35, 0.47, -LZ, LZ);
    // les montants de la porte
    bloc(M.bronze, s * PORTE - 0.6, s * PORTE + 0.6, 0, H + 0.6, -LZ - 1.5, -LZ + 0.4);
    for (let y = 0.6; y < HPORTE; y += 1.5) bloc(M.ambre, s * (PORTE - 0.62) - 0.04, s * (PORTE - 0.62) + 0.04, y, y + 0.7, -LZ - 1.2, -LZ - 0.9);
  }
  bloc(M.bronze, -PORTE - 0.6, PORTE + 0.6, HPORTE, HPORTE + 0.7, -LZ - 1.5, -LZ + 0.4);
  bloc(M.cyan, -PORTE + 0.6, PORTE - 0.6, HPORTE - 0.1, HPORTE, -LZ - 1.3, -LZ - 1.1);
  bloc(M.panneau, -LX + 1, LX - 1, 1.2, 8, LZ - 0.25, LZ - 0.05);
  for (let x = -18; x <= 18; x += 6) bloc(M.bronze, x - 0.3, x + 0.3, 0, H, LZ - 0.5, LZ);
  // ------------------------------------------------ le toit : deux rampants, et la fente sur le ciel
  const pente = Math.atan2(FAITE - H, LX - FENTE), portee = Math.hypot(LX + 1 - FENTE, FAITE - H);
  for (const s of [-1, 1]) {
    const pan = (mat, e, long, l, dy, z) => poser(mat, new THREE.BoxGeometry(long, e, l).rotateZ(-s * pente).translate(s * (LX + 1 + FENTE) / 2, SOL + (H + FAITE) / 2 + dy, z));
    pan(M.olive, 0.5, portee, 2 * LZ + 2, 0, 0);
    for (let z = -LZ + 0.5; z <= LZ; z += 10.2) pan(M.bronze, 1.1, portee + 0.4, 0.8, 0, z);
    for (let z = -LZ + 5.6; z < LZ; z += 10.2) pan(M.panneau, 0.16, portee * 0.7, 6.6, 0.36, z);
    bloc(M.bronze, s * FENTE - 0.4, s * FENTE + 0.4, FAITE - 0.7, FAITE + 0.5, -LZ - 1, LZ + 1);
    bloc(M.cyan, s * (FENTE - 0.42) - 0.04, s * (FENTE - 0.42) + 0.04, FAITE - 0.45, FAITE - 0.25, -LZ - 1, LZ + 1);
  }
  // pignons, au-dessus des murs
  for (const [z0, z1] of [[-LZ - 1, -LZ], [LZ, LZ + 1]]) {
    const s = new THREE.Shape([[-LX - 1, H], [LX + 1, H], [FENTE, FAITE], [-FENTE, FAITE]].map(([x, y]) => new THREE.Vector2(x, y)));
    poser(M.olive, new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }).translate(0, SOL, z0));
    bloc(M.ambre, -2.5, 2.5, FAITE - 1.6, FAITE - 1.3, z0 < 0 ? z0 - 0.06 : z1, z0 < 0 ? z0 : z1 + 0.06);
  }
  // ------------------------------------------------ l'ascenseur et le matériel
  const A = ASCENSEUR_HANGAR;
  for (const [r, mat, y] of [[1.7, M.bronze, 0.06], [1.45, M.cyan, 0.12], [1.7, M.bronze, 3.2], [1.55, M.blanc, 3.3]])
    poser(mat, new THREE.TorusGeometry(r, y === 0.12 ? 0.05 : 0.11, 8, 40).rotateX(Math.PI / 2).translate(A.x, SOL + y, A.z));
  const poteaux = [0.9, 2.3, 4.0, 5.4].map(a => [A.x + Math.sin(a) * 1.7, A.z + Math.cos(a) * 1.7]);
  for (const [x, z] of poteaux) poser(M.bronze, new THREE.CylinderGeometry(0.1, 0.1, 3.3, 10).translate(x, SOL + 1.65, z));
  for (const [, x, z, hx, hz, h] of MOBILIER) bloc(M.sombre, x - hx, x + hx, 0, h * 0.8, z - hz, z + hz);

  for (const [mat, l] of lots) {
    const m = new THREE.Mesh(mergeGeometries(l), mat);
    m.castShadow = m.receiveShadow = true; m.name = 'hangar'; ebauche.add(m);
    l.forEach(g => g.dispose());
  }

  // ------------------------------------------------ la zone de plongée : bouées, têtes de pilotis, balise
  const balisage = new THREE.Group(); scene.add(balisage);
  {
    const o = new THREE.Object3D();
    const semer = (geo, mat, pts) => {
      const m = new THREE.InstancedMesh(geo, mat, pts.length);
      pts.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
      m.computeBoundingSphere(); balisage.add(m);
    };
    const bouees = Array.from({ length: 30 }, (_, i) => [ZX + Math.cos(i / 30 * Math.PI * 2) * ZONE.r, 0.6, ZZ + Math.sin(i / 30 * Math.PI * 2) * ZONE.r]);
    semer(new THREE.CylinderGeometry(0.7, 1.4, 2.4, 10), std({ color: 0x8a4516, roughness: 0.5, metalness: 0.4 }), bouees);
    semer(new THREE.SphereGeometry(0.55, 10, 8), std({ color: 0x111111, emissive: 0xffa62a, emissiveIntensity: 3 }), bouees.map(([x, , z]) => [x, 2.3, z]));
    const tetes = PILOTIS.map(([x, z]) => [x + DECALAGE.x, 0, z + DECALAGE.z]);
    semer(new THREE.CylinderGeometry(13, 9, 1.6, 24).translate(0, 0.35, 0), std({ color: 0x4a4d48, roughness: 0.6, metalness: 0.45 }), tetes);
    semer(new THREE.TorusGeometry(12.2, 0.16, 6, 48).rotateX(Math.PI / 2).translate(0, 1.2, 0), std({ color: 0x111111, emissive: 0x54e4ff, emissiveIntensity: 1.6 }), tetes);
    semer(new THREE.CylinderGeometry(1.35, 1.35, 4, 16).translate(0, 1.4, 0), std({ color: 0x6d4f2c, roughness: 0.45, metalness: 0.7 }), [[ASCENSEUR.x + DECALAGE.x, 0, ASCENSEUR.z + DECALAGE.z]]);
  }

  // ------------------------------------------------ la physique à pied (en local), dans le monde du personnage
  const boite = (x0, x1, z0, z1, y1) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, a: 0, y1: SOL + y1 });
  const parois = [...murs.map(([x0, x1, z0, z1]) => boite(x0, x1, z0, z1, H)),
    boite(-LX - 2, -LX + 0.5, -LZ - PARVIS - 1, -LZ, 3), boite(LX - 0.5, LX + 2, -LZ - PARVIS - 1, -LZ, 3), boite(-LX, LX, -LZ - PARVIS - 2, -LZ - PARVIS, 3)];
  const meubles = [...MOBILIER.map(([, x, z, hx, hz, h]) => boite(x - hx, x + hx, z - hz, z + hz, h)),
    ...[-1, 1].flatMap(s => POTEAUX_Z.map(z => boite(s * 22.55 - 0.45, s * 22.55 + 0.45, z - 0.44, z + 0.44, H))),
    ...[-18, -12, -6, 6, 12, 18].map(x => boite(x - 0.44, x + 0.44, LZ - 1, LZ, H)),
    ...[-1, 1].map(s => boite(s * 22.35 - 0.2, s * 22.35 + 0.2, 28, 28.8, PASS_Y)),
    ...poteaux.map(([x, z]) => ({ x, z, r: 0.12, y1: SOL + 3.3 })),
    ...RANGEES.map(([x, z]) => boite(x - 2.6, x + 2.6, z - 4.9, z + 4.6, 2.9))];
  const plancher = SOL + ASSIETTE - 1.45 + 0.29;
  const bateau = bordDuVaisseau(POSTE.x, POSTE.z, plancher);
  const etat = { present: true, dedans: false };
  const p2 = { x: 0, z: 0 }, q2 = { x: 0, y: 0, z: 0 };
  const mondePied = {
    sol(x, z) { const [u, v] = local(x, z); return (etat.present ? bateau.sol(u, v) : null) ?? SOL; },
    plafond(x, z) { const [u, v] = local(x, z); return etat.present && bateau.dansCabine(u, v) ? plancher + 2.15 : SOL + H; },
    pousser(p, pieds) {
      [p2.x, p2.z] = local(p.x, p.z);
      pousserHors(p2, pieds, meubles);
      if (etat.present) pousserHors(p2, pieds, bateau.obstacles);
      pousserHors(p2, pieds, parois);
      p2.x = THREE.MathUtils.clamp(p2.x, -LX + 0.4, LX - 0.4); p2.z = THREE.MathUtils.clamp(p2.z, -LZ - PARVIS + 0.4, LZ - 0.4);
      etat.dedans = etat.present && bateau.dansCabine(p2.x, p2.z);
      [p.x, p.z] = monde(p2.x, p2.z);
    },
    plein(q) {
      [q2.x, q2.z] = local(q.x, q.z); q2.y = q.y;
      if (etat.present && etat.dedans) return bateau.plein(q2, true);
      if (q2.y < SOL + 0.18 || (etat.present && bateau.plein(q2, false))) return true;
      if (Math.abs(q2.x) > LX - 0.25 || q2.z > LZ - 0.25 || q2.z < -LZ - PARVIS) return q2.y < SOL + FAITE;
      if (q2.y > SOL + H - 0.2) return true;
      if (Math.abs(q2.y - SOL - PASS_Y) < 0.3 && (Math.abs(q2.x) > PASS_X || q2.z > 28.6)) return true;   // le plancher des passerelles
      return parois.some(o => dansObstacle(q2, o, 0.1)) || meubles.some(o => dansObstacle(q2, o, 0.1));
    },
    dansCabine: () => false, ascenseur: () => 0, devantPorte: () => false,
  };

  // ------------------------------------------------ les volumes pleins pour le vol (dans le monde)
  const prisme = (x0, x1, y0, y1, z0, z1) => ({ t: 'prisme', poly: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => monde(x, z)), y0: SOL + y0, y1: SOL + y1 });
  const volumes = [...murs.map(([x0, x1, z0, z1]) => prisme(x0, x1, 0, H, z0, z1)), prisme(-PORTE, PORTE, HPORTE, H + 0.6, -LZ - 1.5, -LZ),
    prisme(-LX - 1, LX + 1, -2, -0.02, -LZ - PARVIS, LZ + 1),
    ...RANGEES.map(([x, z]) => prisme(x - 2.6, x + 2.6, 0, 2.9, z - 4.9, z + 4.6)),
    ...[-1, 1].map(s => prisme(Math.min(s * PASS_X, s * LX), Math.max(s * PASS_X, s * LX), PASS_Y - 1.4, PASS_Y + 1.2, -LZ, LZ)),
    prisme(-21.7, 21.7, 9, 10.7, 21.4, 23.4), prisme(-5.3, 5.3, PASS_Y - 0.4, 8.7, 28.1, LZ)];
  // les rampants du toit et les pignons, en marches
  for (let i = 0; i < 4; i++) {
    const a = LX + 1 - (LX + 1 - FENTE) * i / 4, b = LX + 1 - (LX + 1 - FENTE) * (i + 1) / 4, y = H + (FAITE - H) * i / 4;
    for (const s of [-1, 1]) volumes.push(prisme(Math.min(s * a, s * b), Math.max(s * a, s * b), y - 0.2, y + (FAITE - H) / 4 + 0.4, -LZ - 1, LZ + 1));
    for (const [z0, z1] of [[-LZ - 1, -LZ], [LZ, LZ + 1]]) volumes.push(prisme(-a, a, y, y + (FAITE - H) / 4, z0, z1));
  }

  const [px, pz] = monde(POSTE.x, POSTE.z);
  const auPosteHangar = { x: px, y: SOL + ASSIETTE, z: pz, yaw: CAP };

  // ------------------------------------------------ l'habillage, après le démarrage
  let habillage = null, decor = null, flotte = null, auPoste = true, ombres = false, presse = false;
  const repos = () => new Promise(ok => {                          // rend la main : une image, ou 120 ms si l'onglet dort
    if (presse) return void setTimeout(ok, 0);                      // sous le voile, rien à redessiner : on enchaîne
    let fait = false; const f = () => { if (!fait) { fait = true; ok(); } };
    requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 120);
  });
  // tant que le joueur se promène, quelques millisecondes par image ; s'il attend à la porte, on met les bouchées doubles
  repos.budget = () => presse ? 45 : 7;
  async function batir({ renderer, q, aniso, camera, amorcer }) {
    const [{ creerFlotte }, { batirDecor }, { creerAtelier }] = await Promise.all([import('./flotte.js'), import('./hangar-decor.js'), import('./abysses/navire/matiere.js')]);
    const atelier = creerAtelier({ uniforms: {} }, aniso);
    await repos();
    const parc = new THREE.Group(); dalleHaute.add(parc);
    const coques = matiereHangar(atelier.matiere('air'));
    flotte = await creerFlotte({ groupe: parc, places: RANGEES, poste: [POSTE.x, POSTE.z], hauteur: ASSIETTE, matiere: coques, q, souffler: repos });
    parc.visible = false;
    await renderer.compileAsync(parc, camera, scene); parc.visible = true;
    // les vaisseaux complets, plus tard, ne sont pas instanciés : leur nuanceur se compile dès maintenant, sans attendre
    const temoin = new THREE.Mesh(parc.children[0].geometry, coques); temoin.layers.set(5);
    await renderer.compileAsync(temoin, camera, scene);
    const neuf = new THREE.Group(); neuf.visible = false; dalleHaute.add(neuf);
    const d = await batirDecor({ groupe: neuf, renderer, q, matiere: matiereHangar(atelier.matiere('air'), { charpente: true }), souffler: repos });
    // les nuanceurs d'abord, un maillage de chaque matière à la fois, pour que l'échange ne fige rien
    const vues = new Set();
    for (const m of neuf.children) {
      if (vues.has(m.material)) continue;
      vues.add(m.material);
      const prete = presse ? renderer.compile(m, camera, scene) && null : renderer.compileAsync(m, camera, scene);   // sous le voile, peu importe que l'image attende
      if (prete) { await prete; await repos(); }
    }
    // puis la géométrie monte à la carte graphique, un maillage par image, dans une cible d'un pixel
    const cible = new THREE.WebGLRenderTarget(1, 1), nu = new THREE.MeshBasicMaterial();
    neuf.updateWorldMatrix(true, true);
    let depuis = performance.now();
    for (const m of neuf.children) {
      if (!m.geometry.attributes.aN0) continue;
      const mat = m.material, avant = renderer.getRenderTarget();
      m.material = nu; m.frustumCulled = false; renderer.setRenderTarget(cible); renderer.render(m, camera);
      renderer.setRenderTarget(avant); m.material = mat; m.frustumCulled = true;
      if (performance.now() - depuis >= repos.budget()) { await repos(); depuis = performance.now(); }
    }
    cible.dispose(); nu.dispose();
    // enfin un premier dessin de chaque matière, une par image, dans la cible de la ville : sans lui, la première vue
    // du hangar figerait plusieurs secondes
    const oeilNu = camera.clone(), lampesCiel = scene.children.filter(o => o.isLight);
    oeilNu.layers.set(21); lampesCiel.forEach(l => l.layers.enable(21));
    const essais = new Map([...neuf.children, ...parc.children, temoin].map(m => [m.material.uuid + !!m.isInstancedMesh, m]));
    for (const m of essais.values()) {
      amorcer?.(() => {
        const masque = m.layers.mask, libre = m.frustumCulled, cache = neuf.visible, orphelin = !m.parent;
        const ombresDues = renderer.shadowMap.needsUpdate;          // surtout ne pas les calculer avec ce seul maillage
        m.layers.enable(21); m.frustumCulled = false; neuf.visible = true; if (orphelin) parc.add(m);
        renderer.shadowMap.needsUpdate = false; renderer.render(scene, oeilNu); renderer.shadowMap.needsUpdate = ombresDues;
        m.layers.mask = masque; m.frustumCulled = libre; neuf.visible = cache; if (orphelin) parc.remove(m);
      });
      await repos();
    }
    lampesCiel.forEach(l => l.layers.disable(21));
    decor = d; decor.groupe = neuf; decor.uPoste.value = auPoste ? 1 : 0;
    neuf.visible = true; ebauche.visible = false; ombres = true;
  }
  const oeil = new THREE.Vector3();
  let dehors = null;
  return {
    groupe, balisage, monde: mondePied, volumes, poste: auPosteHangar, etat, bateau, toit: SOL + FAITE,
    /** Charge et bâtit le reste ; une seule fois. */
    habiller({ attendu = false, ...options }) { presse ||= attendu; return habillage ??= batir(options).catch(e => { habillage = null; throw e; }); },
    get flotte() { return flotte; },
    get habille() { return decor !== null; },
    /** Avant de dessiner la ville vue de p : le bon niveau de détail, et les ombres à refaire après l'échange. */
    trier(p, renderer) {
      if (ombres) { renderer.shadowMap.needsUpdate = true; ombres = false; }
      flotte?.trier(p);
      if (!decor) return;
      decor.groupe.worldToLocal(oeil.copy(p));
      for (const m of decor.fins) m.visible = m.geometry.boundingBox.distanceToPoint(oeil) < (m.userData.portee ?? 17);
      // de loin, tuyaux et charpente ne se distinguent plus par la porte : on ne les dessine pas
      for (const m of decor.loin) m.visible = m.geometry.boundingBox.distanceToPoint(oeil) < m.userData.loin;
      // de dehors, ce qu'on voit d'abord c'est le bardage : le dessiner en premier évite de calculer l'intérieur caché
      const sorti = Math.abs(oeil.x) > LX || oeil.z > LZ || oeil.z < -LZ - 2 || oeil.y > FAITE;
      if (sorti !== dehors) {
        dehors = sorti;
        decor.groupe.traverse(m => { if (m.isMesh && m.userData.rang !== undefined) m.renderOrder = sorti ? -7 - m.userData.rang : m.userData.rang; });
      }
    },
    /** Le vaisseau du voyageur est-il posé au poste ? (son ombre sur la dalle) */
    auPoste(oui) { auPoste = oui; if (decor) decor.uPoste.value = oui ? 1 : 0; },
    local: (x, z) => local(x, z), enMonde: (x, z) => monde(x, z), centre: { x: CX, z: CZ },
    /** La dalle, pour le vol : sa hauteur sous (x, z), ou -Infinity. */
    solVol(x, z) { const [u, v] = local(x, z); return Math.abs(u) < LX + 1 && v > -LZ - PARVIS - 0.5 && v < LZ + 1 ? SOL : -Infinity; },
    /** Où se tient le voyageur : à l'arrivée par l'ascenseur, ou en quittant le siège. */
    arrivee() { const [x, z] = monde(A.x, A.z - 3.2); return { x, y: SOL, z, cap: CAP + Math.PI, yaw: CAP }; },
    debarquement() { const [x, z] = monde(POSTE.x, POSTE.z - 1.3); return { x, y: plancher, z, cap: CAP, yaw: CAP + Math.PI }; },
    dansCabine(p) { const [u, v] = local(p.x, p.z); return etat.present && bateau.dansCabine(u, v); },
    presSiege(p) { const [u, v] = local(p.x, p.z); return etat.present && bateau.dansCabine(u, v) && Math.hypot(u - POSTE.x, v - (POSTE.z - 2.2)) < 1.4; },
    aBord(p) { const [u, v] = local(p.x, p.z); return etat.present && (bateau.dansCabine(u, v) || bateau.surRampe(u, v)); },
    presRampe(p) { const [u, v] = local(p.x, p.z); return etat.present && Math.hypot(u - POSTE.x, v - (POSTE.z + 6.4)) < 3; },
    presAscenseur(p) { const [u, v] = local(p.x, p.z); return Math.hypot(u - A.x, v - A.z) < 2.7; },
  };
}

/** Le dallage : plaques, couloirs peints, emplacements, bandes de sécurité au seuil. */
function dallage() {
  const W = 2 * LX, D = 2 * LZ + PARVIS, k = 16, c = document.createElement('canvas'); c.width = W * k; c.height = D * k;
  const g = c.getContext('2d');
  const X = x => (x + LX) * k, Z = z => (z + LZ + PARVIS) * k;
  g.fillStyle = '#4c4e4a'; g.fillRect(0, 0, c.width, c.height);
  let graine = 7; const r = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  for (let z = -LZ - PARVIS; z < LZ; z += 3) for (let x = -LX; x < LX; x += 3) {
    const v = 66 + r() * 22 | 0; g.fillStyle = `rgb(${v},${v + 2},${v - 4})`; g.fillRect(X(x) + 1, Z(z) + 1, 3 * k - 2, 3 * k - 2);
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(20,20,18,${r() * 0.18})`; g.beginPath(); g.arc(r() * c.width, r() * c.height, 1 + r() * r() * 14, 0, 7); g.fill(); }
  g.strokeStyle = '#b58a1c'; g.lineWidth = k * 0.22;
  for (const [x, z] of [...RANGEES, [POSTE.x, POSTE.z]]) g.strokeRect(X(x - 4), Z(z - 5.6), 8 * k, 11.8 * k);
  g.strokeStyle = '#b9bdb4'; g.lineWidth = k * 0.16; g.setLineDash([2 * k, 1.4 * k]);
  for (const x of [-7.5, 7.5]) { g.beginPath(); g.moveTo(X(x), Z(-LZ - PARVIS + 1)); g.lineTo(X(x), Z(LZ - 2)); g.stroke(); }
  g.setLineDash([]); g.strokeStyle = '#5fe8ff'; g.lineWidth = k * 0.14;
  g.beginPath(); g.arc(X(ASCENSEUR_HANGAR.x), Z(ASCENSEUR_HANGAR.z), 2.7 * k, 0, 7); g.stroke();
  g.save(); g.beginPath(); g.rect(X(-PORTE), Z(-LZ - 0.9), 2 * PORTE * k, 1.4 * k); g.clip();
  g.fillStyle = '#c99a1e'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#17191b';
  for (let x = X(-PORTE) - 40; x < X(PORTE); x += 2 * k) { g.beginPath(); g.moveTo(x, Z(-LZ + 0.5)); g.lineTo(x + k, Z(-LZ + 0.5)); g.lineTo(x + 2.4 * k, Z(-LZ - 0.9)); g.lineTo(x + 1.4 * k, Z(-LZ - 0.9)); g.fill(); }
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
