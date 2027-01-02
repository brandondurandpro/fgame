// Le hangar des Cauris : une nef basse posée sur la plateforme de l'ancien héliport, grande porte face à la zone de
// plongée et toit fendu sur le ciel. Bâti avec la ville (coque seule : les vaisseaux n'arrivent qu'à la première
// visite, voir envol.js). Fournit aussi la physique à pied, les volumes pleins pour le vol et les bouées de la zone.
// Repère local : centre au sol de la nef, porte vers -z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pol } from './plan.js';
import { DECALAGE, ZONE, PILOTIS, ASCENSEUR } from './raccord.js';
import { pousserHors, dansObstacle } from './mondes/physique.js';
import { bordDuVaisseau } from './abysses/navire/bord.js';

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
const POSTE = { x: 0, z: -8 };                              // local : le vaisseau du voyageur, proue vers la porte
export const RANGEES = [-15, 15].flatMap(x => [-22, -8.5, 5, 18.5].map(z => [x, z]));
/** Hauteur du centre d'un vaisseau posé sur la dalle (les patins s'y logent). */
export const ASSIETTE = 1.45 - 0.12;
export const DECLIVITE = 0.1;                               // de la rampe, pour toucher la dalle

export function creerHangar(scene) {
  const groupe = new THREE.Group(); groupe.position.set(CX, 0, CZ); groupe.rotation.y = CAP; scene.add(groupe);

  // ------------------------------------------------ des lampes calculées : aucune lumière ajoutée à la ville
  const lampes = {
    pos: [[-17, 9.4, -19], [17, 9.4, -19], [-17, 9.4, 3], [17, 9.4, 3], [-9, 9.8, 24], [9, 9.8, 24]].map(([x, y, z]) => { const [a, b] = monde(x, z); return new THREE.Vector4(a, SOL + y, b, 30); }),
    col: [[1, 0.8, 0.55], [1, 0.8, 0.55], [1, 0.8, 0.55], [1, 0.8, 0.55], [0.55, 0.85, 1], [0.55, 0.85, 1]].map(c => new THREE.Vector3(...c).multiplyScalar(2.6)),
  };
  function eclairer(mat) {
    mat.onBeforeCompile = s => {
      s.uniforms.uHgPos = { value: lampes.pos }; s.uniforms.uHgCol = { value: lampes.col };
      s.vertexShader = 'varying vec3 vHg;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vHg = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = 'uniform vec4 uHgPos[6]; uniform vec3 uHgCol[6]; varying vec3 vHg;\n' + s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 nm = transformNormalByInverseViewMatrix(normal, viewMatrix);
          for (int i = 0; i < 6; i++) {
            vec3 L = uHgPos[i].xyz - vHg; float l2 = dot(L, L), q = max(0.0, 1.0 - l2 / (uHgPos[i].w * uHgPos[i].w));
            reflectedLight.directDiffuse += diffuseColor.rgb * uHgCol[i] * (q * q / (1.0 + l2 * 0.012)) * max(dot(nm, L * inversesqrt(max(l2, 1e-4))), 0.0);
          }
        }`);
    };
    mat.customProgramCacheKey = () => 'hangar';
    return mat;
  }
  const std = o => new THREE.MeshStandardMaterial(o);
  const M = {
    olive: eclairer(std({ color: 0x59574a, roughness: 0.72, metalness: 0.25 })),
    panneau: eclairer(std({ color: 0x737058, roughness: 0.68, metalness: 0.2 })),
    sombre: eclairer(std({ color: 0x2c2f30, roughness: 0.55, metalness: 0.5 })),
    bronze: eclairer(std({ color: 0x6d4f2c, roughness: 0.45, metalness: 0.7 })),
    ambre: std({ color: 0x111111, emissive: 0xffa62a, emissiveIntensity: 2.2 }),
    cyan: std({ color: 0x111111, emissive: 0x54e4ff, emissiveIntensity: 1.4 }),
    blanc: std({ color: 0x111111, emissive: 0xffe6c0, emissiveIntensity: 2.4 }),
    dalle: eclairer(std({ color: 0xffffff, roughness: 0.62, metalness: 0.35, map: dallage() })),
  };
  const lots = new Map();
  const poser = (mat, g) => (lots.get(mat) ?? lots.set(mat, []).get(mat)).push(g.index ? g.toNonIndexed() : g);
  /** Boîte donnée par ses bornes locales (y depuis la dalle). */
  const bloc = (mat, x0, x1, y0, y1, z0, z1) => poser(mat, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, SOL + (y0 + y1) / 2, (z0 + z1) / 2));

  // ------------------------------------------------ la dalle et le parvis
  {
    const g = new THREE.PlaneGeometry(2 * LX, 2 * LZ + PARVIS).rotateX(-Math.PI / 2).translate(0, SOL, -PARVIS / 2);
    poser(M.dalle, g);
    bloc(M.sombre, -LX - 1, LX + 1, -0.9, -0.02, -LZ - PARVIS - 0.6, LZ + 1);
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
  // ------------------------------------------------ l'ascenseur et quelques caisses
  const A = ASCENSEUR_HANGAR;
  for (const [r, mat, y] of [[1.7, M.bronze, 0.06], [1.45, M.cyan, 0.12], [1.7, M.bronze, 3.2], [1.55, M.blanc, 3.3]])
    poser(mat, new THREE.TorusGeometry(r, y === 0.12 ? 0.05 : 0.11, 8, 40).rotateX(Math.PI / 2).translate(A.x, SOL + y, A.z));
  const poteaux = [0.9, 2.3, 4.0, 5.4].map(a => [A.x + Math.sin(a) * 1.7, A.z + Math.cos(a) * 1.7]);
  for (const [x, z] of poteaux) poser(M.bronze, new THREE.CylinderGeometry(0.1, 0.1, 3.3, 10).translate(x, SOL + 1.65, z));
  const caisses = [[-20.5, 27, 1.6, 1.3], [-18.5, 28.6, 1.2, 1], [20, 28, 2, 1.5], [17.4, 28.8, 1, 0.9], [-21, -29, 1.3, 1.1], [20.8, -28.8, 1.5, 1.2]];
  for (const [x, z, w, h] of caisses) { bloc(M.sombre, x - w / 2, x + w / 2, 0, h, z - w / 2, z + w / 2); bloc(M.bronze, x - w / 2 - 0.05, x + w / 2 + 0.05, h - 0.18, h - 0.08, z - w / 2 - 0.05, z + w / 2 + 0.05); }

  for (const [mat, l] of lots) {
    const m = new THREE.Mesh(mergeGeometries(l), mat);
    m.castShadow = m.receiveShadow = true; m.name = 'hangar'; groupe.add(m);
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
  const meubles = [...caisses.map(([x, z, w, h]) => boite(x - w / 2, x + w / 2, z - w / 2, z + w / 2, h)),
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
      return parois.some(o => dansObstacle(q2, o, 0.1)) || meubles.some(o => dansObstacle(q2, o, 0.1));
    },
    dansCabine: () => false, ascenseur: () => 0, devantPorte: () => false,
  };

  // ------------------------------------------------ les volumes pleins pour le vol (dans le monde)
  const prisme = (x0, x1, y0, y1, z0, z1) => ({ t: 'prisme', poly: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => monde(x, z)), y0: SOL + y0, y1: SOL + y1 });
  const volumes = [...murs.map(([x0, x1, z0, z1]) => prisme(x0, x1, 0, H, z0, z1)), prisme(-PORTE, PORTE, HPORTE, H + 0.6, -LZ - 1.5, -LZ),
    prisme(-LX - 1, LX + 1, -2, -0.02, -LZ - PARVIS, LZ + 1),
    ...RANGEES.map(([x, z]) => prisme(x - 2.6, x + 2.6, 0, 2.9, z - 4.9, z + 4.6))];
  // les rampants du toit et les pignons, en marches
  for (let i = 0; i < 4; i++) {
    const a = LX + 1 - (LX + 1 - FENTE) * i / 4, b = LX + 1 - (LX + 1 - FENTE) * (i + 1) / 4, y = H + (FAITE - H) * i / 4;
    for (const s of [-1, 1]) volumes.push(prisme(Math.min(s * a, s * b), Math.max(s * a, s * b), y - 0.2, y + (FAITE - H) / 4 + 0.4, -LZ - 1, LZ + 1));
    for (const [z0, z1] of [[-LZ - 1, -LZ], [LZ, LZ + 1]]) volumes.push(prisme(-a, a, y, y + (FAITE - H) / 4, z0, z1));
  }

  const [px, pz] = monde(POSTE.x, POSTE.z);
  const poste = { x: px, y: SOL + ASSIETTE, z: pz, yaw: CAP };
  return {
    groupe, balisage, lampes, monde: mondePied, volumes, poste, etat, bateau, toit: SOL + FAITE,
    local: (x, z) => local(x, z), enMonde: (x, z) => monde(x, z), centre: { x: CX, z: CZ },
    /** La dalle, pour le vol : sa hauteur sous (x, z), ou -Infinity. */
    solVol(x, z) { const [u, v] = local(x, z); return Math.abs(u) < LX + 1 && v > -LZ - PARVIS - 0.5 && v < LZ + 1 ? SOL : -Infinity; },
    /** Où se tient le voyageur : à l'arrivée par l'ascenseur, ou en quittant le siège. */
    arrivee() { const [x, z] = monde(A.x, A.z - 3.2); return { x, y: SOL, z, cap: CAP + Math.PI, yaw: CAP }; },
    debarquement() { const [x, z] = monde(POSTE.x, POSTE.z - 1.3); return { x, y: plancher, z, cap: CAP, yaw: CAP + Math.PI }; },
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
