// Le tracteur du Ranch Rouge : grandes roues arrière, capot, pot vertical, siège à ciel ouvert. L’avant regarde +z, le sol est à y = 0.
// Il roule avec la même physique que le pick-up (conduite.js) ; sa fiche est ci-dessous.
import * as THREE from 'three';
import { V, Lot, hasard, teinte } from './outils.js';
import { marquer } from './matieres.js';

const PI = Math.PI, DEMI = 1.08, AR = { x: 0.86, ray: 0.74, l: 0.40 }, AVT = { x: 0.70, ray: 0.44, l: 0.24 };
/** Ce que la conduite, la caméra et les lumières ont besoin de savoir. */
export const FICHE = {
  demi: DEMI, vmax: 9, rap: [0, 2.2, 4.4, 6.6, 9], acc: 3.0, chocs: [1.25, 0, -1.25], rayon: 0.98, bas: 0.42, haut: 1.9,
  siege: [0, 0.82, -0.62], oeil: [0, 1.93, -0.70], phare: [[0, 1.18, 1.72], [0, 0.6, 11]], fumee: { d: [0.26, 2.52, 0.48], arriere: 0.15, monte: 1.5 },
  caisse: [1.2, 1.9, 2.0], portiere: [1.34, -0.62], sortie: [1.65, -0.5, -2.6], vue: [1.85, 6.4],
};
/** Collisions : capot, garde-boue, plancher et siège. */
export const BOITES = [[-0.38, 0.38, 0.55, 1.42, 0.15, 1.72], [-0.52, 0.52, 0.45, 1.0, -1.0, 0.3], [-1.1, -0.62, 0.0, 1.55, -1.85, -0.3], [0.62, 1.1, 0.0, 1.55, -1.85, -0.3], [-0.84, -0.56, 0.0, 0.9, 0.62, 1.54], [0.56, 0.84, 0.0, 0.9, 0.62, 1.54], [-0.3, 0.3, 0.9, 1.5, -1.25, -0.7]]
  .map(([x0, x1, y0, y1, z0, z1]) => ({ x0, x1, y0, y1, z0, z1, a: [0.2, 0.22, 0.14] }));

/** Une roue centrée sur son axe (x), face extérieure du côté `s`. */
function roue(s, R, large, jante, r, crampons) {
  const pneu = new Lot(), fer = new Lot(); pneu.r = fer.r = r; const e = large / 2;
  pneu.style({ c: [0.022, 0.021, 0.020], u: [-1, 0.25, r(), 0], l: [0, 0.92, 0.5, 0] }).entrer(0, 0, 0, 0, 0, -PI / 2).tour([[jante, -e * 0.8], [jante + 0.04, -e], [R - 0.09, -e], [R - 0.045, -e * 0.86], [R - 0.045, e * 0.86], [R - 0.09, e], [jante + 0.04, e], [jante, e * 0.8]], 40).sortir();
  // les crampons en chevrons
  for (let i = 0; i < crampons; i++) for (const c of [-1, 1]) { const a = (i + (c > 0 ? 0.5 : 0)) / crampons * PI * 2; pneu.entrer(0, 0, 0, 0, a, 0); pneu.boite(e * 1.12, 0.055, 0.085, { x: c * e * 0.46, y: R - 0.028, ry: c * 0.55, ch: 0.012 }); pneu.sortir(); }
  fer.style({ c: teinte('#d8cfa8'), u: [-1, 0.12, r(), 0], l: [0.15, 0.55, 0.4, 0] }).entrer(0, 0, 0, s > 0 ? 0 : PI).entrer(0, 0, 0, 0, 0, -PI / 2);
  fer.tour([[jante + 0.012, -e * 0.7], [jante + 0.012, e * 0.82], [jante - 0.03, e * 0.86], [jante - 0.05, e * 0.35], [jante * 0.5, e * 0.18], [jante * 0.42, e * 0.5], [0.07, e * 0.56], [0.06, e * 0.8], [0, e * 0.82]], 32);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; fer.cylindre(V(Math.cos(a) * jante * 0.3, e * 0.5, Math.sin(a) * jante * 0.3), V(Math.cos(a) * jante * 0.3, e * 0.5 + 0.045, Math.sin(a) * jante * 0.3), 0.018, 0.016, 6); }
  fer.tour([[jante * 0.6, -e * 0.5], [0, -e * 0.5]], 24); fer.sortir(); fer.sortir();
  return [pneu, fer];
}

export function creerTracteur(M) {
  const g = new THREE.Group(), r = hasard(581), L = new Lot(), noir = new Lot(), opt = new Lot(), rou = new Lot(), vol = new Lot(); for (const l of [L, noir, opt, rou, vol]) l.r = r; g.name = 'tracteur';
  const VERT = { c: teinte('#2f6b3a'), u: [-1, 0.08, r(), 0], l: [0.1, 0.45, 0.4, 0] }, FONTE = { c: [0.045, 0.042, 0.038], u: [0.08, 0.2, r(), 0], l: [0.5, 0.6, 0.8, 0] }, CHROME = { c: [0.55, 0.54, 0.5], u: [0.1, 0.05, r(), 0], l: [0.85, 0.3, 0.3, 0] };
  const bx = (s, x0, x1, y0, y1, z0, z1, ch = 0.02) => L.style(s).boite(x1 - x0, y1 - y0, z1 - z0, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, ch });
  const tige = (s, a, b, r0, r1 = r0, n = 10) => L.style(s).cylindre(V(...a), V(...b), r0, r1, n);
  // moteur et transmission
  bx(FONTE, -0.24, 0.24, 0.55, 0.92, -0.05, 1.45, 0.06); bx(FONTE, -0.30, 0.30, 0.55, 1.02, -1.25, -0.05, 0.10);
  for (const z of [0.3, 0.55, 0.8, 1.05]) for (const s of [-1, 1]) { tige(FONTE, [s * 0.24, 0.76, z], [s * 0.34, 0.80, z], 0.075); tige(FONTE, [s * 0.34, 0.80, z], [s * 0.30, 0.94, z], 0.028); }
  tige(FONTE, [-AR.x, AR.ray, -DEMI], [AR.x, AR.ray, -DEMI], 0.11); tige(FONTE, [-AVT.x, AVT.ray, DEMI], [AVT.x, AVT.ray, DEMI], 0.05); bx(FONTE, -0.14, 0.14, AVT.ray - 0.04, 0.62, DEMI - 0.12, DEMI + 0.12);
  for (const s of [-1, 1]) tige(FONTE, [s * 0.52, AVT.ray, DEMI - 0.02], [s * 0.10, 0.62, DEMI - 0.35], 0.022);
  // capot, calandre, flancs à ouïes
  bx(VERT, -0.34, 0.34, 0.98, 1.38, 0.10, 1.56, 0.11); bx(VERT, -0.30, 0.30, 0.74, 1.0, 1.30, 1.58, 0.05);
  L.style({ c: [0.02, 0.02, 0.018], u: [-1, 0, 0.4, 0], l: [0.3, 0.5, 0.3, 0] }).boite(0.48, 0.52, 0.03, { y: 1.05, z: 1.59, ch: 0.005 }); for (let i = 0; i < 7; i++) bx(CHROME, -0.23, 0.23, 0.83 + i * 0.065, 0.845 + i * 0.065, 1.605, 1.62, 0.003);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) bx(FONTE, s * 0.335, s * 0.335 + s * 0.012, 1.06, 1.24, 0.62 + i * 0.14, 0.68 + i * 0.14, 0.003);
  bx(CHROME, -0.012, 0.012, 1.38, 1.40, 0.2, 1.45, 0.004); tige(CHROME, [0.0, 1.36, 1.28], [0.0, 1.47, 1.28], 0.045, 0.045, 12);
  // tableau de bord et colonne de direction
  bx(VERT, -0.36, 0.36, 0.98, 1.44, -0.06, 0.14, 0.05); noir.style({ c: [0.02, 0.018, 0.016], u: [-1, 0, 0.1, 0], l: [0, 0.4, 0.25, 0] }).boite(0.5, 0.16, 0.012, { y: 1.33, z: -0.068, ch: 0 });
  L.style({ ...CHROME }); for (const x of [-0.16, 0, 0.16]) L.entrer(x, 1.34, -0.078, 0, -PI / 2).tour([[0.05, 0], [0.056, 0.006], [0.044, 0.01], [0, 0.01]], 20).sortir();
  tige(FONTE, [0, 1.30, -0.04], [0, 1.50, -0.24], 0.028);
  // plancher et marches
  for (const s of [-1, 1]) { bx(VERT, s * 0.28, s * 0.66, 0.80, 0.86, -0.85, 0.12, 0.012); for (let i = 0; i < 4; i++) bx(FONTE, s * 0.34, s * 0.60, 0.86, 0.868, -0.7 + i * 0.2, -0.64 + i * 0.2, 0.002); bx(FONTE, s * 0.52, s * 0.72, 0.46, 0.50, -0.38, -0.08); tige(FONTE, [s * 0.64, 0.48, -0.23], [s * 0.5, 0.8, -0.23], 0.018); }
  bx(VERT, -0.30, 0.30, 0.86, 1.02, -1.18, -0.62, 0.05);
  // le siège baquet sur sa lame, leviers, pédales
  const CUIR = { c: teinte('#c8a018'), u: [0.05, 0.2, r(), 0], l: [0.1, 0.6, 0.3, 0] };
  tige(FONTE, [0, 1.0, -0.9], [0, 1.16, -0.86], 0.035); bx(CUIR, -0.23, 0.23, 1.15, 1.22, -1.06, -0.68, 0.06); bx(CUIR, -0.23, 0.23, 1.2, 1.52, -1.14, -1.04, 0.05);
  for (const [x, z, h] of [[0.22, -0.34, 1.36], [-0.22, -0.3, 1.24], [0.30, -0.5, 1.18]]) { tige(FONTE, [x * 0.8, 0.95, z + 0.05], [x, h, z], 0.014); L.style({ c: [0.02, 0.02, 0.018], u: [-1, 0, 0.2, 0], l: [0, 0.35, 0.2, 0] }).boite(0.055, 0.055, 0.055, { x, y: h + 0.02, z, ch: 0.022 }); }
  for (const x of [-0.18, 0.14, 0.24]) { tige(FONTE, [x, 0.8, 0.02], [x, 0.98, -0.1], 0.012); L.style(FONTE).boite(0.075, 0.09, 0.02, { x, y: 0.99, z: -0.11, rx: 0.6, ch: 0.004 }); }
  // les grands garde-boue arrière, feux compris
  for (const s of [-1, 1]) {
    const x0 = s * 0.62, x1 = s * 1.1, R = AR.ray + 0.13, n = 9;
    for (let i = 0; i < n; i++) { const a = PI * (0.16 + 0.70 * (i + 0.5) / n), l = R * PI * 0.70 / n * 1.12; L.style(VERT).boite(Math.abs(x1 - x0), 0.04, l, { x: (x0 + x1) / 2, y: AR.ray + Math.sin(a) * R, z: -DEMI + Math.cos(a) * R, rx: PI / 2 - a, ch: 0.008 }); }
    for (let i = 0; i < n; i++) { const a = PI * (0.16 + 0.70 * (i + 0.5) / n); L.style(VERT).boite(0.035, 0.20, R * PI * 0.70 / n * 1.15, { x: x0, y: AR.ray + Math.sin(a) * (R - 0.08), z: -DEMI + Math.cos(a) * (R - 0.08), rx: PI / 2 - a, ch: 0.006 }); }
    rou.style({ c: [1, 1, 1], u: [0, 0, 0, 0], l: [0, 0.5, 1, 0] }).boite(0.11, 0.08, 0.04, { x: s * 0.92, y: AR.ray + Math.sin(PI * 0.84) * R + 0.07, z: -DEMI + Math.cos(PI * 0.84) * R, ch: 0.012 });
  }
  // phares sur les côtés de la calandre
  for (const s of [-1, 1]) { tige(FONTE, [s * 0.30, 1.18, 1.46], [s * 0.44, 1.18, 1.5], 0.016); L.style(FONTE).entrer(s * 0.47, 1.18, 1.50, 0, PI / 2).tour([[0, -0.07], [0.06, -0.05], [0.095, 0.03], [0.09, 0.05]], 20).sortir(); opt.style({ c: [1, 1, 1], u: [0, 0, 0, 0], l: [0, 0.2, 1, 0] }).entrer(s * 0.47, 1.18, 1.54, 0, PI / 2).tour([[0.088, 0], [0.05, 0.02], [0, 0.026]], 20).sortir(); }
  // le pot vertical et son chapeau, le filtre à air, le crochet d’attelage
  tige(FONTE, [0.26, 1.2, 0.48], [0.26, 1.62, 0.48], 0.095, 0.095, 14); tige({ c: [0.12, 0.08, 0.05], u: [0.6, 0.2, r(), 0], l: [0.6, 0.7, 0.4, 0] }, [0.26, 1.62, 0.48], [0.26, 2.44, 0.48], 0.052, 0.052, 12); L.style(FONTE).boite(0.14, 0.012, 0.14, { x: 0.26, y: 2.48, z: 0.45, rx: -0.5, ch: 0.004 });
  tige(FONTE, [-0.24, 1.36, 0.7], [-0.24, 1.62, 0.7], 0.055); tige(FONTE, [-0.24, 1.62, 0.7], [-0.24, 1.70, 0.7], 0.085, 0.085, 14);
  bx(FONTE, -0.28, 0.28, 0.62, 0.70, -1.72, -1.24); tige(CHROME, [0, 0.58, -1.70], [0, 0.76, -1.70], 0.022);
  // le volant
  vol.style({ c: [0.02, 0.018, 0.016], u: [-1, 0, 0.1, 0], l: [0, 0.4, 0.25, 0] }).tube(Array.from({ length: 24 }, (_, i) => V(Math.cos(i / 24 * PI * 2) * 0.205, Math.sin(i / 24 * PI * 2) * 0.205, 0)), 0.016, { ferme: true, pas: 0.04 }); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2 - PI / 2; vol.cylindre(V(0, 0, 0.01), V(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0), 0.011, 0.011, 6); } vol.boite(0.06, 0.06, 0.035, { z: 0.015, ch: 0.015 });

  const optique = marquer(M.optique, M.optique.userData.marque), rouge = M.rouge.clone(); rouge.userData = {};
  for (const [l, m, n] of [[L, M.tole, 'tracteur-toles'], [noir, M.noir, 'tracteur-creux'], [opt, optique, 'tracteur-optiques'], [rou, rouge, 'tracteur-feux']]) g.add(l.maillage(m, n));
  const volant = new THREE.Group(), tv = vol.maillage(M.tole, 'tracteur-volant'); volant.position.set(0, 1.52, -0.25); volant.rotation.x = 1.05; volant.add(tv); g.add(volant);
  const paire = (R, large, jante, n) => [1, -1].map(s => roue(s, R, large, jante, r, n).map(l => l.geometrie()));
  const arriere = paire(AR.ray, AR.l, 0.42, 16), avant = paire(AVT.ray, AVT.l, 0.24, 14);
  const roues = [[1, true], [-1, true], [1, false], [-1, false]].map(([s, av], i) => {
    const Q = av ? AVT : AR, [pneu, fer] = (av ? avant : arriere)[s > 0 ? 0 : 1], pivot = new THREE.Group(), m = new THREE.Group(); for (const [geo, mat] of [[pneu, M.tole], [fer, M.tole]]) { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; o.name = 'roue-tracteur'; m.add(o); }
    m.rotation.x = r() * 6; const z = av ? DEMI : -DEMI; pivot.position.set(s * Q.x, Q.ray - 0.017, z); pivot.add(m); g.add(pivot); return { pivot, m, x: s * Q.x, z, avant: av, ray: Q.ray, axe: Q.ray - 0.017 };
  });
  g.userData = { roues, volant: tv, mats: { optique, rouge }, fiche: FICHE }; return g;
}
