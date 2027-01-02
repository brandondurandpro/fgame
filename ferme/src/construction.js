// Pièces de maison posées par le joueur : planchers, murs, fenêtres, portes, escaliers, étages et toits, sur une grille de 3 m.
// Contrat commun : constructor({ jeu, scene, M, monde, maison, nature, perso, sol, solV, terrain, renderer, camera }), maj(dt), touche(code) -> vrai si prise,
// clic(bouton) -> vrai si pris, etat() -> objet JSON, restaurer(etat).
// S'ajoute au mode construction des barricades (B) : 1 et 2 restent les barricades, 3 à 9 sont les pièces de maison.
// Le menu de fabrication (C) pose aussi des maisons et des bunkers tout montés (ensembles.js) : les mêmes pièces, payées d'un coup.
import * as THREE from 'three';
import { clamp } from './outils.js';
import { village, versMaison, VILLE } from './relief.js';
import { solides } from './barricades.js';
import { OBJETS } from './inventaire.js';
import { RECETTES } from './artisanat.js';
import { PLANS } from './ensembles.js';
import { Recuperation } from './recuperation.js';
import { Apercus } from './apercus.js';

const CASE = 3, ETAGE = 2.6, HMAX = 3, PI = Math.PI, LARGE = 0.6, LINTEAU = 2.12, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SORTES = ['sol', 'mur', 'fenetre', 'porte', 'escalier', 'etage', 'toit'];
const bois = planches => ({ planches });
/** cout : { objet: quantité }. Après les sept premières, les pièces qu'on ne pose qu'avec un bâtiment tout monté. */
export const PIECES = { sol: { nom: 'Plancher', cout: bois(4) }, mur: { nom: 'Mur', cout: bois(3), pv: 10 }, fenetre: { nom: 'Mur à fenêtre', cout: bois(3), pv: 8 }, porte: { nom: 'Porte', cout: bois(4), pv: 9 }, escalier: { nom: 'Escalier', cout: bois(6) }, etage: { nom: 'Plancher d’étage', cout: bois(4) }, toit: { nom: 'Toit', cout: bois(4) },
  pente: { nom: 'Toit de tuiles', cout: bois(4) }, lit: { nom: 'Lit', cout: bois(3) }, marche: { nom: 'Marche', cout: bois(2) },
  dalleb: { nom: 'Dalle de béton', cout: { terre: 3, pierre: 1 } }, murb: { nom: 'Mur de béton', cout: { terre: 4, ferraille: 3 }, pv: 100 }, meurtriere: { nom: 'Meurtrière', cout: { terre: 3, ferraille: 3 }, pv: 80 }, porteb: { nom: 'Porte blindée', cout: { ferraille: 8 }, pv: 75 }, toitb: { nom: 'Toit de béton', cout: { terre: 6, pierre: 1, ferraille: 2 } }, marcheb: { nom: 'Seuil de béton', cout: { terre: 2 } } };
const AIDE = 'Les chiffres choisissent la pièce · lève les yeux pour bâtir un étage plus haut';
const DALLES = new Set(['sol', 'etage', 'toit', 'pente', 'dalleb', 'toitb']), PAROIS = new Set(['mur', 'fenetre', 'porte', 'murb', 'meurtriere', 'porteb']), PREFIXE = { escalier: 'e', lit: 'f', marche: 's', marcheb: 's' };
const dalle = s => DALLES.has(s), paroi = s => PAROIS.has(s), battante = s => s === 'porte' || s === 'porteb', seuil = s => s === 'marche' || s === 'marcheb';
/** Quarts de tour : +z, +x, -z, -x ; côtés d'une case comptés depuis le fond ; pente des toits de tuiles. */
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]], COTES = { ar: 0, d: 1, av: 2, g: 3 }, PENTE = 0.42;
const dist = (b, x, z) => Math.hypot(Math.max(0, b.x0 - x, x - b.x1), Math.max(0, b.z0 - z, z - b.z1));
const croise = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const cleDe = p => paroi(p.sorte) ? `m:${p.o},${p.i},${p.j},${p.n}` : `${PREFIXE[p.sorte] || 'p'}:${p.i},${p.j},${p.n}`;
const liste = cout => Object.entries(cout).map(([o, n]) => `${n} ${OBJETS[o].nom.toLowerCase()}`).join(', ');
/** Ce que coûte un bâtiment : la somme de ses pièces, si bien qu'on ne récupère jamais plus qu'on n'a mis. */
export const prix = plan => { const c = {}; for (const p of plan.pieces) for (const [o, n] of Object.entries(PIECES[p.sorte].cout)) c[o] = (c[o] || 0) + n; return c; };
for (const P of PLANS) { P.cout = prix(P); RECETTES.push({ nom: P.nom, plan: P, cat: 'constructions', differe: true, icone: P.cle, texte: P.texte, cout: P.cout, faire: jeu => jeu.construction.projeter(P) }); }

/** Forme d'une pièce, dans son repère : planches à dessiner, volumes et sol à donner au monde. bas : point le plus bas du terrain sous un plancher. */
function forme({ sorte, i, j, n, o, base, bas = base - 0.3, s = 1 }) {
  const y = base + n * ETAGE, P = [], B = [];
  const th = paroi(sorte) ? (o === 'x' ? 0 : PI / 2) : (o || 0) * PI / 2, cos = Math.round(Math.cos(th)), sin = Math.round(Math.sin(th));
  const cx = paroi(sorte) && o === 'z' ? i * CASE : (i + 0.5) * CASE, cz = paroi(sorte) && o === 'x' ? j * CASE : (j + 0.5) * CASE;
  const mondeDe = (x, z) => [cx + x * cos + z * sin, cz - x * sin + z * cos];
  /** planche : largeur, hauteur, épaisseur, centre, matière, inclinaisons ; f : 1 bardage qui peut tomber, 2 battant */
  const pl = (w, h, d, x, yy, z, m, rz = 0, rx = 0, f = 0) => P.push({ w, h, d, x, y: yy, z, m, rz, rx, f });
  const boite = (x0, x1, z0, z1, y0, y1, plus) => { const [a, b] = mondeDe(x0, z0), [c, e] = mondeDe(x1, z1), q = { x0: Math.min(a, c), x1: Math.max(a, c), z0: Math.min(b, e), z1: Math.max(b, e), y0: y + y0, y1: y + y1, ...plus }; B.push(q); return q; };
  let sol = null, battant = null;
  if (sorte === 'pente') {
    // toit à deux pans : s = profondeur × 100 + rang × 10 + (1 pignon à gauche, 2 à droite, 4 cheminée)
    const D = s / 100 | 0, k = (s / 10 | 0) % 10, long = D * CASE, H = v => PENTE * Math.min(v, long - v), Z = v => v - (k + 0.5) * CASE, a = k * CASE, b = a + CASE, mi = long / 2, x0 = s & 1 ? -1.68 : -1.5, x1 = s & 2 ? 1.68 : 1.5;
    for (let [v0, v1] of mi > a && mi < b ? [[a, mi], [mi, b]] : [[a, b]]) {
      if (!v0) v0 = -0.34; if (v1 === long) v1 = long + 0.34; const dv = v1 - v0, dh = H(v1) - H(v0), l = Math.hypot(dv, dh), rx = -Math.atan2(dh, dv), nr = Math.ceil(l / 0.4);
      for (let r = 0; r < nr; r++) { const t = (r + 0.5) / nr; pl(x1 - x0, 0.055, l / nr + 0.03, (x0 + x1) / 2, H(v0) + dh * t + 0.07 + (r % 2) * 0.014, Z(v0 + dv * t), r % 2 ? 15 : 7, 0, rx); }
    }
    if (mi >= a && mi < b) pl(x1 - x0, 0.11, 0.24, (x0 + x1) / 2, H(mi) + 0.11, Z(mi), 15);
    for (const c of [-1, 1]) if (s & (c < 0 ? 1 : 2)) for (let r = 0; r * 0.2 < PENTE * mi; r++) { const m = (r * 0.2 + 0.1) / PENTE, v0 = Math.max(a, m), v1 = Math.min(b, long - m); if (v1 - v0 > 0.06) pl(0.1, 0.194, v1 - v0, c * 1.45, r * 0.2 + 0.097, Z((v0 + v1) / 2), r % 2 ? 0 : 2); }
    if (s & 4) { pl(0.44, 1.2, 0.44, 0.75, H(a + 1.5) + 0.45, 0, 4); pl(0.54, 0.09, 0.54, 0.75, H(a + 1.5) + 1.09, 0, 3); }
    for (let r = 0; r < 7; r++) pl(2.995, 0.05, CASE / 7 - 0.006, 0, -0.027, -1.5 + (r + 0.5) * CASE / 7, r % 2); boite(-1.5, 1.5, -1.5, 1.5, -0.16, 0, { plat: true });
  } else if (dalle(sorte)) {
    const deck = sorte === 'toit' ? 5 : -1, beton = sorte === 'dalleb' || sorte === 'toitb';
    if (sorte === 'dalleb') for (const x of [-0.75, 0.75]) for (const z of [-0.75, 0.75]) pl(1.485, 0.08, 1.485, x, -0.04, z, 8);
    else if (sorte === 'toitb') {
      pl(CASE, 0.22, CASE, 0, -0.11, 0, 8); pl(2.98, 0.04, 2.98, 0, 0.005, 0, 10);
      // sacs de sable sur les bords qui donnent dehors : 1 gauche, 2 droite, 4 façade, 8 fond
      for (const [bit, x, z] of [[1, -1, 0], [2, 1, 0], [4, 0, -1], [8, 0, 1]]) if (s & bit) for (let k = -1; k <= 1; k++) pl(x ? 0.34 : 0.94, 0.2, x ? 0.94 : 0.34, x * 1.38 + (x ? 0 : k), 0.12, z * 1.38 + (x ? k : 0), 12);
    } else if (deck < 0) for (let k = 0; k < 7; k++) pl(2.995, 0.06, CASE / 7 - 0.006, 0, -0.03, -1.5 + (k + 0.5) * CASE / 7, k % 3);
    else { pl(CASE, 0.1, CASE, 0, -0.052, 0, deck); for (const z of [-1, 0, 1]) pl(CASE, 0.025, 0.09, 0, 0.005, z, 3); for (const c of [-1, 1]) { pl(CASE + 0.14, 0.17, 0.06, 0, -0.1, c * 1.54, 1); pl(0.06, 0.17, CASE + 0.14, c * 1.54, -0.1, 0, 1); } }
    if (sorte === 'sol' || sorte === 'dalleb') { const h = Math.max(0.12, base - bas + 0.25), m = beton ? 9 : 4; for (const c of [-1, 1]) { pl(2.99, h, 0.07, 0, -0.05 - h / 2, c * 1.455, m); pl(0.07, h, 2.85, c * 1.455, -0.05 - h / 2, 0, m); } boite(-1.5, 1.5, -1.5, 1.5, -h - 0.15, 0, { dur: true }); }
    else { if (!beton) for (const x of [-1.35, 0, 1.35]) pl(0.1, 0.11, 2.98, x, -0.118, 0, 1); boite(-1.5, 1.5, -1.5, 1.5, beton ? -0.22 : -0.16, 0, { plat: true }); }
    sol = { x0: cx - 1.5, x1: cx + 1.5, z0: cz - 1.5, z1: cz + 1.5, y, y2: y };
  } else if (sorte === 'lit') {
    // dans un angle du fond, la tête au mur
    const x = -0.9, z = 0.42; for (const a of [-1, 1]) for (const b of [-1, 1]) pl(0.08, b > 0 ? 0.8 : 0.52, 0.08, x + a * 0.43, b > 0 ? 0.4 : 0.26, z + b * 0.93, 6);
    pl(0.94, 0.07, 1.94, x, 0.4, z, 1); pl(0.86, 0.14, 1.84, x, 0.5, z, 14); pl(0.9, 0.05, 1.22, x, 0.585, z - 0.32, 13); pl(0.6, 0.09, 0.34, x, 0.61, z + 0.66, 14); pl(0.88, 0.28, 0.05, x, 0.62, z + 0.93, 6); boite(x - 0.47, x + 0.47, z - 0.97, z + 0.97, 0, 0.62, { dur: true });
  } else if (seuil(sorte)) {
    // le seuil devant la porte : une pente douce jusqu'au terrain (bas : le sol à son pied)
    const h = clamp(base - bas, 0.08, 1), l = 1.2, a = Math.atan2(h, l), beton = sorte === 'marcheb'; for (let k = 0; k < 5; k++) { const t = (k + 0.5) / 5; pl(1.5, 0.06, l / 5 - 0.008, 0, -h * t - 0.025, 1.5 + l * t, beton ? 8 : k % 3, 0, a); } for (const c of [-1, 1]) pl(0.09, 0.16, Math.hypot(l, h), c * 0.77, -h / 2 - 0.09, 1.5 + l / 2, beton ? 9 : 1, 0, a);
    boite(-0.8, 0.8, 1.5, 2.7, -h - 0.1, -h, { plat: true }); const [x0, z0] = mondeDe(-0.8, 1.5), [x1, z1] = mondeDe(0.8, 2.7);
    sol = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), axe: o % 2 ? 'x' : 'z', y: o < 2 ? y : y - h, y2: o < 2 ? y - h : y };
  } else if (sorte === 'escalier') {
    const nb = 12; for (let k = 0; k < nb; k++) pl(1.4, 0.06, 0.27, 0, (k + 1) * ETAGE / nb - 0.03, -1.5 + (k + 0.5) * CASE / nb, k % 3);
    const long = Math.hypot(CASE, ETAGE), pente = Math.atan2(ETAGE, CASE); for (const c of [-1, 1]) { pl(0.08, 0.24, long - 0.1, c * 0.72, ETAGE / 2 - 0.06, 0, 1, 0, -pente); pl(0.1, ETAGE - 0.3, 0.1, c * 0.72, (ETAGE - 0.3) / 2, 1.32, 1); pl(0.06, 0.06, long - 0.1, c * 0.74, ETAGE / 2 + 0.92, 0, 6, 0, -pente); for (const t of [0.2, 1.5, 2.8]) pl(0.06, 0.95, 0.06, c * 0.74, t * ETAGE / CASE + 0.47, -1.5 + t, 6); }
    // les flancs : des tranches un peu sous la rampe, qu'on monte sans les heurter mais qu'on ne traverse pas de côté
    for (let k = 0; k < 8; k++) { const t = k * CASE / 8, h = t * ETAGE / CASE - 0.1; if (h > 0.3) boite(-0.76, 0.76, -1.5 + t, -1.5 + t + CASE / 8, -0.1, h); }
    const [x0, z0] = mondeDe(-0.72, -1.5), [x1, z1] = mondeDe(0.72, 1.5), axe = o % 2 ? 'x' : 'z', monte = o < 2;
    sol = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), axe, y: monte ? y : y + ETAGE, y2: monte ? y + ETAGE : y };
  } else {
    const beton = sorte === 'murb' || sorte === 'meurtriere' || sorte === 'porteb', H = ETAGE - 0.006, trou = battante(sorte) ? [0, LINTEAU] : sorte === 'fenetre' ? [0.95, 1.95] : sorte === 'meurtriere' ? [1.34, 1.66] : null, e = beton ? 0.13 : 0.09, cadre = beton ? 11 : 6;
    for (const x of [-1.5, 0, 1.5]) if (x || !trou) pl(beton ? 0.3 : 0.17, H, beton ? 0.3 : 0.17, x, H / 2, 0, beton ? 9 : 1);
    // les assises : dix planches, ou cinq levées de béton dont les bords tombent juste aux ouvertures
    const R = beton ? [0, 0.67, 1.34, 1.66, LINTEAU, H] : Array.from({ length: 11 }, (_, k) => k * H / 10);
    for (let k = 0; k + 1 < R.length; k++) {
      const a = R[k], b = R[k + 1], h = b - a - (beton ? 0.008 : 0.012), couper = trou && b > trou[0] + 0.02 && a < trou[1] - 0.02, m = beton ? (k % 2 ? 9 : 8) : [0, 2, 0, 1, 2][Math.abs(k + i * 3 + j) % 5], ep = beton ? 0.24 : 0.1;
      if (couper) for (const c of [-1, 1]) pl(1.5 - LARGE, h, ep, c * (1.5 + LARGE) / 2, a + (b - a) / 2, 0, m, 0, 0, 1); else if (beton) for (const c of [-1, 1]) pl(1.49, h, ep, c * 0.75, a + (b - a) / 2, 0, m, 0, 0, 1); else pl(2.99, h, ep, 0, a + (b - a) / 2, 0, m, 0, 0, 1);
    }
    if (!trou) boite(-1.5, 1.5, -e, e, -0.08, ETAGE, { mur: true });
    else {
      for (const c of [-1, 1]) { pl(0.09, trou[1] - trou[0], e * 2 - 0.02, c * (LARGE + 0.04), (trou[0] + trou[1]) / 2, 0, cadre); boite(c < 0 ? -1.5 : LARGE, c < 0 ? -LARGE : 1.5, -e, e, -0.08, ETAGE, { mur: true }); }
      pl(2 * LARGE + 0.18, 0.09, e * 2, 0, trou[1] + 0.045, 0, cadre); boite(-LARGE, LARGE, -e, e, trou[1], ETAGE, { mur: true });
      if (!battante(sorte)) { pl(2 * LARGE + 0.18, 0.07, e * 2 + 0.06, 0, trou[0] - 0.035, 0, cadre); if (!beton) { pl(0.045, trou[1] - trou[0], 0.045, 0, (trou[0] + trou[1]) / 2, 0, 6); pl(2 * LARGE, 0.045, 0.045, 0, (trou[0] + trou[1]) / 2, 0, 6); } else for (const x of [-0.2, 0.2]) pl(0.035, trou[1] - trou[0], 0.035, x, (trou[0] + trou[1]) / 2, 0, 3); /* la caméra ne sort pas par la fenêtre ; les balles, si */ boite(-LARGE, LARGE, -e, e, trou[0], trou[1], { plat: true, oeil: true, piece: true }); boite(-LARGE, LARGE, -e, e, -0.08, trou[0], { mur: true }); }
      else {
        if (beton) { pl(1.19, 2.09, 0.09, 0, 1.055, 0, 11, 0, 0, 2); for (const yy of [0.25, 1.05, 1.85]) for (const c of [-1, 1]) pl(1.12, 0.09, 0.03, 0, yy, c * 0.058, 3, 0, 0, 2); for (const c of [-1, 1]) { pl(0.24, 0.24, 0.03, 0.12, 1.33, c * 0.07, 3, 0, 0, 2); pl(0.05, 0.2, 0.06, LARGE - 0.15, 1.05, c * 0.09, 3, 0, 0, 2); } }
        else { for (let k = 0; k < 5; k++) pl(0.232, 2.07, 0.06, -LARGE + 0.02 + (k + 0.5) * 0.232, 1.045, 0, 6, 0, 0, 2); for (const yy of [0.32, 1.72]) for (const c of [-1, 1]) pl(1.08, 0.13, 0.025, 0, yy, c * 0.043, 1, 0, 0, 2); for (const c of [-1, 1]) pl(0.05, 0.14, 0.05, LARGE - 0.17, 1.05, c * 0.058, 3, 0, 0, 2); }
        battant = boite(-LARGE, LARGE, -0.05, 0.05, 0, LINTEAU, { porte: true });
      }
    }
    // dehors (côté s) : le talus de terre des murs de béton, des sacs de sable de part et d'autre de la porte (elle s'ouvre vers s, le dehors est à l'opposé)
    if (sorte === 'murb' || sorte === 'meurtriere') { pl(3.3, 1.2, 0.16, 0, 0.44, s * 0.38, 10, 0, -s * 0.34); pl(3.3, 0.66, 0.3, 0, 0.24, s * 0.27, 10); pl(3.3, 0.24, 0.12, 0, 0.68, s * 0.17, 10); pl(3.3, 0.7, 0.5, 0, -0.3, s * 0.37, 10); boite(-1.5, 1.5, Math.min(s * 0.13, s * 0.56), Math.max(s * 0.13, s * 0.56), -0.08, 0.8, { mur: true }); }
    if (sorte === 'porteb') for (const c of [-1, 1]) { for (let k = 0; k < 4; k++) pl(0.56 - (k % 2) * 0.06, 0.19, 0.34, c * 1.1, -0.1 + k * 0.2, -s * 0.33, 12); boite(c < 0 ? -1.38 : 0.82, c < 0 ? -0.82 : 1.38, Math.min(-s * 0.13, -s * 0.5), Math.max(-s * 0.13, -s * 0.5), -0.08, 0.6, { mur: true }); }
  }
  const murs = B.filter(q => !q.plat), R = murs.length ? murs : B, bloc = { x0: Math.min(...R.map(q => q.x0)), x1: Math.max(...R.map(q => q.x1)), z0: Math.min(...R.map(q => q.z0)), z1: Math.max(...R.map(q => q.z1)), y0: y - 0.2, y1: y + ETAGE };
  return { sorte, i, j, n, o, s, base, bas, y, cx, cz, th, planches: P, boites: B, sol, battant, bloc, mondeDe };
}

export class Construction {
  constructor(o) {
    Object.assign(this, o); Object.assign(this, { cases: new Map(), choix: null, rot: 0, projet: null, cassables: [], sale: false, ouvert: false, lots: [] });
    const mat = (c, x = {}) => this.M.simple(c, { roughness: 0.88, emissive: c, emissiveIntensity: 0.05, ...x });
    this.mats = [mat(0x8a6a44), mat(0x6e5234), mat(0x9a7c54), mat(0x34302a, { metalness: 0.6, roughness: 0.5 }), mat(0x67605a, { roughness: 0.95 }), mat(0x433630, { roughness: 0.8 }), mat(0x593a26),
      /* 7 tuile, 8 et 9 béton, 10 terre, 11 acier, 12 sacs, 13 couverture, 14 drap, 15 tuile sombre */ mat(0x8a4630, { roughness: 0.8 }), mat(0x85827a, { roughness: 0.96 }), mat(0x6c6a64, { roughness: 0.96 }), mat(0x4a3724, { roughness: 1 }), mat(0x465052, { metalness: 0.7, roughness: 0.45 }), mat(0x8d7f58, { roughness: 1 }), mat(0x6e2c26), mat(0xbdb6a2), mat(0x713324, { roughness: 0.8 })];
    this.cube = new THREE.BoxGeometry(1, 1, 1); this.groupe = new THREE.Group(); this.groupe.name = 'constructions'; this.scene.add(this.groupe); this.ens = null; this.recup = new Recuperation(this);
    // herbes, feuilles et cailloux ne percent pas les planchers du bas
    this.aDegager = []; for (const t of this.nature?.tapis || []) { const semer = t.semer; t.semer = (r, x, z) => { const q = semer(r, x, z); return q && !this.couvert(q.x, q.z) ? q : null; }; }
  }
  get B() { return this.jeu.barricades; }
  /** Vrai sous un plancher ou un seuil posé (à m près). */
  couvert(x, z, m = 0.1) { return this.monde.dalles.some(s => x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m); }
  /** Après une pose ou un retrait : ressème autour, cache ou rend les buissons et les touffes des rues. */
  degager() {
    for (const [x, z] of this.aDegager) this.jeu.pelle?.ressemer(x, z, 2); this.aDegager.length = 0;
    if (!this.touffes) { this.touffes = []; this.scene.traverse(o => { if (o.name === 'herbes' && o.isInstancedMesh) this.touffes.push([o, o.instanceMatrix.array.slice()]); }); }
    const q = V(); for (const [o, a] of this.touffes) { o.updateWorldMatrix(true, false); const b = o.instanceMatrix.array; for (let k = 0; k < a.length; k += 16) { q.set(a[k + 12], a[k + 13], a[k + 14]).applyMatrix4(o.matrixWorld); if (this.couvert(q.x, q.z, 0.5)) b.fill(0, k, k + 12); else b.set(a.subarray(k, k + 12), k); } o.instanceMatrix.needsUpdate = true; }
    const F = this.nature?.foret; if (!F) return; for (const a of F.A) if (a.e === 6) a.coupe = this.couvert(a.x, a.z, 0.6); F.o.set(1e9, 0, 0);
  }
  get pret() { const J = this.jeu; return !!this.B?.actif && J.mode === 'pied' && !J.transition && !J.inventaire?.ouvert; }
  get inv() { return this.jeu.inventaire; }
  // ------------------------------------------------------------------ entrées
  touche(k) {
    if (!this.pret) return false; const d = /^(?:Digit|Numpad)([1-9])$/.exec(k);
    if (this.ens) {
      if (k === 'KeyR') { this.ens.rot = (this.ens.rot + 1) % 4; this.apercu(); return true; }
      if (k === 'KeyE') { this.valider(); return true; } if (k === 'KeyB') { this.annuler(); return true; }
      if (!d) return false; this.lacher(); /* un chiffre : on repasse aux pièces à l’unité */
    }
    if (d) { const n = +d[1]; this.choix = n < 3 ? null : SORTES[n - 3]; this.rot = 0; this.projet = null; if (n < 3) { this.cacher(); return false; } }
    else if (!this.choix) return false; else if (k === 'KeyR') this.rot = (this.rot + 1) % 4; else if (k === 'KeyE') this.valider(); else return false;
    this.apercu(); return true;
  }
  clic(b) { if (this.ens && b === 2 && this.pret) { this.annuler(); return true; } if (b !== 0 || !this.choix || !this.pret) return false; this.valider(); this.apercu(); return true; }
  // ------------------------------------------------------------------ viser
  get(cle) { return this.cases.get(cle); }
  /** Hauteur de base de la maison qui touche ces cases (ou leurs voisines), ou undefined. */
  baseDe(cases) {
    const chercher = L => { for (const [i, j] of L) for (let n = 0; n <= HMAX; n++) { const p = this.get(`p:${i},${j},${n}`) || this.get(`e:${i},${j},${n}`) || [`m:x,${i},${j},${n}`, `m:x,${i},${j + 1},${n}`, `m:z,${i},${j},${n}`, `m:z,${i + 1},${j},${n}`].map(c => this.get(c)).find(Boolean); if (p) return p.base; } };
    return chercher(cases) ?? chercher(cases.flatMap(([i, j]) => [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]));
  }
  niveau(base) { return clamp(Math.round((this.jeu.y - base) / ETAGE), 0, HMAX); }
  /** Hauteur d'un premier plancher : au ras du point le plus haut, sans dépasser une marche au-dessus du plus bas. */
  assise(i, j) {
    const h = (x, z) => this.monde.hauteur(x, z); let bas = 1e9, haut = -1e9, large = -1e9;
    for (let a = -CASE; a <= 2 * CASE + 0.01; a += 0.5) for (let b = -CASE; b <= 2 * CASE + 0.01; b += 0.5) { const t = h(i * CASE + a, j * CASE + b); large = Math.max(large, t); if (a >= 0 && a <= CASE && b >= 0 && b <= CASE) { bas = Math.min(bas, t); haut = Math.max(haut, t); } }
    const voisin = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].map(([a, b]) => this.get(`p:${a},${b},0`)).find(Boolean);
    return { bas, haut, base: voisin ? voisin.base : Math.max(haut + 0.08, Math.min(large + 0.06, bas + 0.36)) };
  }
  /** Ce que donnerait une pose devant le personnage : { piece } si la place est prise, sinon une forme et sa raison de refus. */
  viser() {
    const J = this.jeu, fx = Math.sin(J.cy), fz = Math.cos(J.cy), sorte = this.choix, au = k => [J.x + fx * k, J.z + fz * k];
    let q;
    if (paroi(sorte)) {
      const o = (Math.abs(fz) >= Math.abs(fx)) !== !!(this.rot & 1) ? 'x' : 'z', [px, pz] = au(1.4), i = o === 'x' ? Math.floor(px / CASE) : Math.round(px / CASE), j = o === 'x' ? Math.round(pz / CASE) : Math.floor(pz / CASE);
      const cases = o === 'x' ? [[i, j - 1], [i, j]] : [[i - 1, j], [i, j]], base = this.baseDe(cases);
      // le regard levé vise l’étage au-dessus
      q = { sorte, i, j, o, n: base === undefined ? 0 : Math.min(HMAX, this.niveau(base) + (J.cp > 0.3 ? 1 : 0)), base: base ?? this.monde.hauteur(o === 'x' ? (i + 0.5) * CASE : i * CASE, o === 'x' ? j * CASE : (j + 0.5) * CASE) + 0.1 };
      // le battant s'ouvre à l'opposé de celui qui la pose
      q.s = (o === 'x' ? Math.sign(j * CASE - J.z) : Math.sign(i * CASE - J.x)) || 1; if (this.rot & 2) q.s = -q.s;
    } else {
      const viser = ([px, pz]) => { const i = Math.floor(px / CASE), j = Math.floor(pz / CASE), base = this.baseDe([[i, j]]), n = base === undefined ? 0 : this.niveau(base); return { i, j, base, n }; };
      let c = viser(au(1.8));
      if (sorte === 'sol') { const a = this.assise(c.i, c.j); q = { sorte, ...c, o: 0, n: 0, base: this.get(`p:${c.i},${c.j},0`)?.base ?? a.base, bas: a.bas, haut: a.haut, etage: c.n > 0 }; }
      else if (sorte === 'escalier') q = { sorte, ...c, o: ((Math.abs(fz) >= Math.abs(fx) ? (fz >= 0 ? 0 : 2) : (fx >= 0 ? 1 : 3)) + this.rot) % 4, base: c.base ?? this.monde.hauteur((c.i + 0.5) * CASE, (c.j + 0.5) * CASE) + 0.1 };
      else {
        const niveau = d => { let n = d.n >= 1 && !this.get(`p:${d.i},${d.j},${d.n}`) ? d.n : d.n + 1; if (this.get(`e:${d.i},${d.j},${n - 1}`)) n++; if (this.rot & 1) n = n === d.n ? d.n + 1 : Math.max(1, d.n); return Math.min(n, HMAX + 1); };
        const tient = d => d.base !== undefined && !this.get(`p:${d.i},${d.j},${niveau(d)}`) && this.tiendrait({ sorte, i: d.i, j: d.j, n: niveau(d), o: 0 });
        // dedans, face à un mur, le point visé tombe dehors : on couvre d’abord la case où l’on est ; le porte-à-faux vient ensuite
        const ici = viser([J.x, J.z]), fonde = d => !!this.get(`p:${d.i},${d.j},0`);
        if (tient(ici) && (!fonde(c) && fonde(ici) || !tient(c) && !this.get(`p:${c.i},${c.j},${niveau(c)}`))) c = ici;
        q = { sorte, ...c, o: 0, n: niveau(c), base: c.base ?? this.monde.hauteur((c.i + 0.5) * CASE, (c.j + 0.5) * CASE) + 0.1 };
      }
    }
    const pris = !q.etage && this.get(cleDe(q)); if (pris) return { piece: pris }; /* à l’étage, la fondation sous les pieds n’est pas visée */
    const f = forme(q); f.raison = this.refus(q, f); return f;
  }
  // ------------------------------------------------------------------ soutien
  /** Les pièces qui tiennent : les planchers du sol, puis étage par étage ce qui repose dessus. */
  soutenues(L) {
    const M = new Map(L.map(p => [cleDe(p), p])), S = new Set(), ok = c => { const p = M.get(c); return !!p && S.has(p); }, /* on ne bâtit pas dans un toit en pente */ plat = c => ok(c) && M.get(c).sorte !== 'pente';
    for (let n = 0; n <= HMAX + 1; n++) {
      const N = L.filter(p => p.n === n), planchers = N.filter(p => dalle(p.sorte)), porte = planchers.filter(p => n === 0 || [`m:x,${p.i},${p.j},${n - 1}`, `m:x,${p.i},${p.j + 1},${n - 1}`, `m:z,${p.i},${p.j},${n - 1}`, `m:z,${p.i + 1},${p.j},${n - 1}`].some(ok));
      // une case de porte-à-faux : un plancher tient aussi à un voisin qui, lui, repose sur un mur
      const appui = new Set(porte.map(cleDe)); for (const p of planchers) if (appui.has(cleDe(p)) || [[p.i - 1, p.j], [p.i + 1, p.j], [p.i, p.j - 1], [p.i, p.j + 1]].some(([a, b]) => appui.has(`p:${a},${b},${n}`))) S.add(p);
      for (const p of N) if (paroi(p.sorte) && ((p.o === 'x' ? [[p.i, p.j - 1], [p.i, p.j]] : [[p.i - 1, p.j], [p.i, p.j]]).some(([a, b]) => plat(`p:${a},${b},${n}`)) || ok(`m:${p.o},${p.i},${p.j},${n - 1}`))) S.add(p);
      for (const p of N) if ((p.sorte === 'escalier' || p.sorte === 'lit' || seuil(p.sorte)) && plat(`p:${p.i},${p.j},${n}`)) S.add(p);
    }
    return S;
  }
  tiendrait(q) { return this.soutenues([...this.cases.values(), q]).has(q); }
  refus(q, f) {
    if (village(this.jeu.x, this.jeu.z, 5)) return 'On ne construit pas chez les autres';
    const J = this.jeu, cout = PIECES[q.sorte].cout.planches, stock = this.inv.compter('planches'), h = (x, z) => this.monde.hauteur(x, z);
    if (q.sorte === 'sol') {
      if (q.etage) return 'En hauteur, c’est le plancher d’étage (8)';
      if (q.haut > q.base - 0.02) return 'Le sol remonte trop ici : commence par la case la plus haute';
      if (this.inv.objets.some(o => o.y < q.base - 0.1 && o.y > q.bas - 0.6 && o.x > q.i * CASE && o.x < (q.i + 1) * CASE && o.z > q.j * CASE && o.z < (q.j + 1) * CASE)) return 'Ramasse d’abord ce qui est posé là'; if (q.base - q.bas > 1.7) return 'Le terrain est trop pentu';
      if (q.base - J.y > 1.2) return 'Trop haut pour toi';
    } else if (!this.tiendrait(q)) return paroi(q.sorte) || q.sorte === 'escalier' ? 'Pose d’abord un plancher (3)' : 'Il faut un mur dessous pour le porter';
    if (q.n > HMAX || (q.n === HMAX && q.sorte !== 'toit' && q.sorte !== 'etage')) return 'Trop haut';
    if ((q.sorte === 'etage' || q.sorte === 'toit') && this.get(`e:${q.i},${q.j},${q.n - 1}`)) return 'L’escalier débouche ici';
    if (q.sorte === 'escalier' && this.get(`p:${q.i},${q.j},${q.n + 1}`)) return 'Un plancher bouche l’escalier';
    if (paroi(q.sorte) && q.n === 0) { const a = [-1.4, -0.7, 0, 0.7, 1.4].map(u => h(...f.mondeDe(u, 0))); if (Math.max(...a) > q.base + 0.05) return 'Le sol remonte trop ici'; }
    if (stock < cout) return `Il faut ${cout} planches (${stock} dans le sac)`;
    const b = f.bloc, X = q.o === 'x', zone = paroi(q.sorte) ? { x0: b.x0 + (X ? 0.25 : 0.02), x1: b.x1 - (X ? 0.25 : 0.02), z0: b.z0 + (X ? 0.02 : 0.25), z1: b.z1 - (X ? 0.02 : 0.25) } : { x0: b.x0 + 0.2, x1: b.x1 - 0.2, z0: b.z0 + 0.2, z1: b.z1 - 0.2 };
    if (this.encombre(zone, f.y + 0.35, f.y + 1.9)) return 'Le décor occupe la place';
    const gene = (x, y, z, r) => f.boites.some(c => !c.plat && c.y1 > y + 0.44 && c.y0 < y + 1.72 && dist(c, x, z) < r);
    if (gene(J.x, J.y, J.z, 0.29) || (q.sorte === 'escalier' && Math.abs(J.y - f.y) < 1.5 && dist(f.sol, J.x, J.z) < 0.2)) return 'Recule : tu es sur l’emplacement';
    if (J.horde?.L.some(m => m.etat !== 'mort' && gene(m.x, m.y, m.z, 0.33))) return 'Un mort est sur le passage';
    for (const P of J.engins) { const s = Math.sin(P.cap), c = Math.cos(P.cap); if (Math.abs(P.y - f.y) < 2) for (let u = -1; u <= 1; u += 0.5) for (let v = -2.65; v <= 2.8; v += 0.45) if (dist(zone, P.x + u * c + v * s, P.z - u * s + v * c) === 0) return P === J.pickup ? 'Le pick-up gêne' : 'Le tracteur gêne'; }
    if (paroi(q.sorte)) {
      if (this.inv.objets.some(o => o.y - f.y > -0.5 && o.y - f.y < 2 && dist(b, o.x, o.z) < 0.06)) return 'Un objet est posé là';
      if (this.B.pieces.some(p => Math.abs(p.y - f.y) < 1 && croise(p.bloc, zone))) return 'Une barricade occupe la place';
    }
    return '';
  }
  /** Bâtiments, clôtures, troncs, maison de la ferme et bunker dans le rectangle. */
  encombre(zone, ya, yb) {
    if (solides(this.monde, zone, ya, yb, () => false).length) return true;
    const rond = (x, z, r) => dist(zone, x, z) < r;
    for (const o of this.monde.obstacles) { if (o.y1 <= ya - 0.2 || o.y0 >= yb) continue; if (!o.a) { if (rond(o.x, o.z, o.r)) return true; } else { const n = Math.ceil(Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]) / 0.25) || 1; for (let k = 0; k <= n; k++) if (rond(o.a[0] + (o.b[0] - o.a[0]) * k / n, o.a[1] + (o.b[1] - o.a[1]) * k / n, o.r)) return true; } }
    if (this.monde.troncs.some(o => rond(o.x, o.z, o.r))) return true;
    for (let x = zone.x0; ; x = Math.min(zone.x1, x + 0.4)) { for (let z = zone.z0; ; z = Math.min(zone.z1, z + 0.4)) { const [u, v] = versMaison(x, z); if (u > -4.9 && u < 4.9 && v > -6.8 && v < 1.4 || this.monde.chez(x, z)) return true; if (z >= zone.z1) break; } if (x >= zone.x1) break; }
    return false;
  }
  // ------------------------------------------------------------------ poser, abîmer, retirer
  valider() {
    if (this.ens) return this.monter();
    const q = this.projet = this.viser(); if (q.piece) return this.demonter(q.piece);
    if (q.raison) { this.jeu.son.jouer('vide'); return this.inv.avis(q.raison); }
    this.payer(PIECES[q.sorte].cout); this.ajouter(q); this.jeu.son.jouer('coup'); this.jeu.son.jouer('craque'); this.jeu.horde?.appel(q.cx, q.cz, 10, q.y);
  }
  /** Inscrit une forme dans le monde (sans rien payer : sert aussi à la restauration). */
  ajouter(f, pv, ouverte = false) {
    const d = PIECES[f.sorte], p = Object.assign(f, { maison: true, cle: cleDe(f), max: d.pv || 1, pv: pv ?? (d.pv || 1), secoue: 0 });
    this.cases.set(p.cle, p); if (p.n === 0 && p.sol) this.aDegager.push([(p.sol.x0 + p.sol.x1) / 2, (p.sol.z0 + p.sol.z1) / 2]); this.monde.poses.push(...p.boites); if (p.sol) this.monde.dalles.push(p.sol);
    if (p.sorte === 'lit') { // le lit bâti sert de cachette, comme les autres
      const C = this.jeu.cachettes, [x, z] = p.mondeDe(-0.9, 0.42); C.creer({ type: 'lit', x, y: p.y, z, ry: p.th, w: 0.92, d: 1.94 }); p.cachette = C.L.at(-1);
    }
    if (battante(p.sorte)) {
      const pivot = { rotation: { y: 0 } }, [x, z] = p.mondeDe(0, 0), a = p.action = { w: V(x, p.y + 1, z), rayon: 1.6, nom: p.sorte === 'porteb' ? 'la porte blindée' : 'la porte', son: 'porte', pivot, axe: 'y', repos: 0, ouvre: p.s * 1.75, k: ouverte ? 1 : 0, ouverte, bloc: p.battant };
      if (ouverte) { pivot.rotation.y = a.ouvre; p.battant.off = true; } this.jeu.actions.push(a);
    }
    this.change(); return p;
  }
  retirer(p) {
    const oter = (L, x) => { const i = L.indexOf(x); if (i >= 0) L.splice(i, 1); }; this.cases.delete(p.cle); if (p.n === 0 && p.sol) this.aDegager.push([(p.sol.x0 + p.sol.x1) / 2, (p.sol.z0 + p.sol.z1) / 2]); for (const b of p.boites) oter(this.monde.poses, b); if (p.sol) oter(this.monde.dalles, p.sol);
    if (p.action) { oter(this.jeu.actions, p.action); if (this.jeu.cible === p.action) this.jeu.cible = null; }
    if (p.cachette) { const C = this.jeu.cachettes, c = p.cachette; if (this.jeu.cache?.c === c) C.sortir(); oter(C.L, c); oter(this.jeu.actions, c.action); if (this.jeu.cible === c.action) this.jeu.cible = null; p.cachette = null; }
    p.pv = 0; this.change();
  }
  change() { this.sale = true; this.cassables = [...this.cases.values()].filter(p => paroi(p.sorte)); this.B?.rebatir(); }
  payer(cout) { for (const [o, n] of Object.entries(cout)) this.inv.retirer(o, n); }
  /** Message de ce qui manque au sac, ou ''. */
  manque(cout) { const m = Object.entries(cout).filter(([o, n]) => this.inv.compter(o) < n); return m.length ? 'Il manque : ' + m.map(([o, n]) => `${OBJETS[o].nom.toLowerCase()} (${this.inv.compter(o)}/${n})`).join(', ') : ''; }
  /** Ce que rend le démontage d'une pièce : chaque matière qu'elle a coûtée, au prorata de son état. */
  valeur(p) { return Object.entries(PIECES[p.sorte].cout).map(([o, n]) => [o, Math.max(o === 'planches' ? 1 : 0, Math.floor(n * p.pv / p.max))]).filter(([, n]) => n > 0); }
  demonter(p) {
    if (this.cases.get(p.cle) !== p) return; const J = this.jeu, rendu = {};
    // un plancher emporte son lit et son seuil, qu'on récupère aussi
    const L = [...(p.sorte === 'sol' || p.sorte === 'etage' || p.sorte === 'dalleb' ? ['f', 's'].map(c => this.get(`${c}:${p.i},${p.j},${p.n}`)).filter(Boolean) : []), p];
    for (const q of L) { for (const [o, n] of this.valeur(q)) rendu[o] = (rendu[o] || 0) + n; this.retirer(q); }
    for (const [o, n] of Object.entries(rendu)) { const pris = this.inv.mettre(o, n); if (n > pris) this.inv.ajouter([{ x: J.x, y: J.y, z: J.z, objet: o, n: n - pris }]); }
    J.son.jouer('craque'); J.son.jouer('douille'); const k = this.ecrouler(), r = liste(rendu); this.inv.avis(`${r ? 'Récupéré : ' + r : 'Rien à récupérer'}${k ? ` · ${k} pièce${k > 1 ? 's' : ''} effondrée${k > 1 ? 's' : ''}` : ''}`);
  }
  /** Fait tomber tout ce qui n'est plus porté ; renvoie le nombre de pièces perdues. */
  ecrouler() {
    const L = [...this.cases.values()], S = this.soutenues(L), T = L.filter(p => !S.has(p)); for (const p of T) { this.debris(p, p.planches.filter((_, i) => i % 2 === 0).slice(0, 8)); this.retirer(p); }
    // les barricades posées sur un plancher disparu tombent avec lui
    for (const p of [...this.B?.pieces || []]) if (p.y > this.monde.hauteur(p.x, p.z) + 0.6 && this.monde.sol(p.x, p.z, p.y + 0.1) < p.y - 0.3) this.B.frapper(p, 99);
    if (T.length) this.jeu.son.jouer('choc', 2); return T.length;
  }
  /** Un mort (ou le pick-up) cogne : le bardage saute planche à planche, puis la paroi tombe. */
  frapper(p, k = 1) {
    if (this.cases.get(p.cle) !== p) return; const avant = this.perdues(p); p.pv -= k; p.secoue = 0.3; const J = this.jeu, loin = Math.hypot(p.cx - J.x, p.cz - J.z) * 0.3; J.son.jouer('coup', loin); J.son.jouer('craque', loin); this.sale = true;
    if (p.pv > 0) { const apres = this.perdues(p); this.debris(p, [...apres].filter(q => !avant.has(q))); return; }
    this.debris(p, p.planches); this.retirer(p); J.son.jouer('choc', loin); const n = this.ecrouler(); if (loin < 6) this.inv.avis(n ? `Un mur a cédé : ${n} pièce${n > 1 ? 's' : ''} s’effondre${n > 1 ? 'nt' : ''}` : 'Un mur de ta maison a cédé');
  }
  /** Planches du bardage déjà arrachées : toujours les mêmes pour un même état. */
  perdues(p) { if (p.pv >= p.max) return new Set(); const L = p.planches.filter(q => q.f === 1), n = Math.round(L.length * 0.6 * (1 - Math.max(0, p.pv) / p.max)); return new Set(L.map((q, i) => [(i * 7 + p.i * 3 + p.j * 5 + 101) % 11 + i / 100, q]).sort((a, b) => a[0] - b[0]).slice(0, n).map(c => c[1])); }
  debris(p, L) {
    if (!this.B) return; for (const q of L) { const o = new THREE.Mesh(new THREE.BoxGeometry(q.w, q.h, q.d), this.mats[q.m]); this.matrice(p, q).decompose(o.position, o.quaternion, new THREE.Vector3()); o.castShadow = true; this.scene.add(o); const s = Math.random() < 0.5 ? -1 : 1; this.B.debris.push({ o, sol: p.y + 0.04, vx: (Math.random() - 0.5) * 0.8 + Math.sin(p.th) * s * 0.6, vz: (Math.random() - 0.5) * 0.8 + Math.cos(p.th) * s * 0.6, vy: Math.random() * 1.2, r: (Math.random() - 0.5) * 6, t: 4 }); }
  }
  // ------------------------------------------------------------------ dessin : un lot d'instances par matière
  matrice(p, q, gros = 0) {
    const m = (this.m1 ||= new THREE.Matrix4()), t = (this.m2 ||= new THREE.Matrix4()), e = (this.e1 ||= new THREE.Euler()), s = p.secoue > 0 ? Math.sin(p.secoue * 70) * p.secoue * 0.1 : 0;
    m.makeRotationY(p.th).setPosition(p.cx + Math.sin(p.th) * s, p.y, p.cz + Math.cos(p.th) * s);
    if (q.f === 2 && p.action) { m.multiply(t.makeTranslation(-LARGE, 0, 0)).multiply(t.makeRotationY(-p.action.pivot.rotation.y)).multiply(t.makeTranslation(LARGE, 0, 0)); }
    t.makeRotationFromEuler(e.set(q.rx, 0, q.rz)).setPosition(q.x, q.y, q.z); m.multiply(t); return m.scale(V(q.w + gros, q.h + gros, q.d + gros));
  }
  dessiner() {
    this.sale = false; const L = this.mats.map(() => []);
    for (const p of this.cases.values()) { const ote = this.perdues(p); for (const q of p.planches) if (!ote.has(q)) L[q.m].push(this.matrice(p, q).clone()); }
    L.forEach((l, k) => { let o = this.lots[k]; if (!o || o.instanceMatrix.count < l.length) { if (o) { this.groupe.remove(o); o.dispose(); } o = this.lots[k] = new THREE.InstancedMesh(this.cube, this.mats[k], Math.max(64, l.length * 2)); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.layers.enable(1); this.groupe.add(o); } l.forEach((m, i) => o.setMatrixAt(i, m)); o.count = l.length; o.visible = l.length > 0; o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); });
  }
  cacher() { if (this.fantome) this.fantome.visible = false; if (this.fantomeE) this.fantomeE.visible = false; }
  /** Le fantôme vert, rouge ou jaune de la pièce visée, et le texte d'invite. */
  apercu() {
    const B = this.B; if (!B || !this.choix || !this.pret) return this.cacher(); if (this.ens) return this.apercuEnsemble();
    if (this.fantomeE) this.fantomeE.visible = false; const q = this.projet = this.viser(), p = q.piece || q;
    if (!this.fantome) { this.fantome = new THREE.InstancedMesh(this.cube, B.voiles.oui, 64); this.fantome.frustumCulled = false; this.fantome.renderOrder = 8; this.scene.add(this.fantome); }
    const f = this.fantome; p.planches.slice(0, 64).forEach((c, i) => f.setMatrixAt(i, this.matrice(p, c, q.piece ? 0.035 : 0.012))); f.count = Math.min(64, p.planches.length); f.instanceMatrix.needsUpdate = true; f.material = B.voiles[q.piece ? 'demonter' : q.raison ? 'non' : 'oui']; f.visible = true; B.fantome.visible = false;
    if (q.piece) { const L = [...this.cases.values()].filter(c => c !== p), n = L.length - this.soutenues(L).size; B.texte = `Démonter : ${PIECES[p.sorte].nom.toLowerCase()}${p.pv < p.max ? ` (état ${Math.ceil(p.pv / p.max * 100)} %)` : ''}${n ? ` · ${n} pièce${n > 1 ? 's' : ''} s’effondrer${n > 1 ? 'ont' : 'a'}` : ''}`; }
    else B.texte = q.raison || `Poser : ${PIECES[q.sorte].nom.toLowerCase()}${q.n ? `, niveau ${q.n}` : ''} · ${PIECES[q.sorte].cout.planches} planches sur ${this.inv.compter('planches')}`;
  }
  // ------------------------------------------------------------------ les bâtiments tout montés
  /** Depuis le menu de fabrication : le fantôme du bâtiment devant soi. Renvoie un message si on ne peut pas. */
  projeter(plan) {
    const J = this.jeu, B = this.B; if (!B || J.mode !== 'pied' || J.transition) return 'Pas maintenant'; const m = this.manque(plan.cout); if (m) return m;
    this.choix = 'ensemble'; /* barricades.js s’efface tant qu’une pièce est en main */ this.ens = { plan, rot: 0, t: -9, cle: '', q: null }; this.ouvert = true; B.ouvrir(); this.apercu();
  }
  lacher() { this.ens = null; this.choix = null; if (this.fantomeE) this.fantomeE.visible = false; }
  annuler() { this.lacher(); this.B.fermer(); }
  /** Où irait le bâtiment : devant le personnage, sur la grille ; d : vers où va sa profondeur (façade vers soi tant qu'on n'a pas tourné). */
  emplacement() {
    const J = this.jeu, { plan, rot } = this.ens, fx = Math.sin(J.cy), fz = Math.cos(J.cy), face = Math.abs(fz) >= Math.abs(fx) ? (fz >= 0 ? 0 : 2) : (fx >= 0 ? 1 : 3), d = (face + rot) % 4;
    const wx = d % 2 ? plan.D : plan.W, wz = d % 2 ? plan.W : plan.D, M = 1.5; let i0 = Math.round(J.x / CASE - wx / 2), j0 = Math.round(J.z / CASE - wz / 2);
    if (face === 0) j0 = Math.ceil((J.z + M) / CASE); else if (face === 2) j0 = Math.floor((J.z - M) / CASE) - wz; else if (face === 1) i0 = Math.ceil((J.x + M) / CASE); else i0 = Math.floor((J.x - M) / CASE) - wx;
    return { plan, d, i0, j0, wx, wz, zone: { x0: i0 * CASE, x1: (i0 + wx) * CASE, z0: j0 * CASE, z1: (j0 + wz) * CASE }, cle: `${i0},${j0},${d}` };
  }
  /** Les pièces du plan à leur place sur la grille. */
  disposer({ plan, d, i0, j0 }) {
    const { W, D } = plan, cellule = (a, b) => d === 0 ? [i0 + a, j0 + b] : d === 1 ? [i0 + b, j0 + W - 1 - a] : d === 2 ? [i0 + W - 1 - a, j0 + D - 1 - b] : [i0 + D - 1 - b, j0 + a];
    return plan.pieces.map(p => {
      const [i, j] = cellule(p.a, p.b), q = { sorte: p.sorte, i, j, n: p.n, o: (d + (p.vers || 0)) % 4, s: p.s ?? 1 };
      if (p.cote) { const [vx, vz] = DIRS[(d + COTES[p.cote]) % 4]; q.o = vx ? 'z' : 'x'; q.i = i + (vx > 0 ? 1 : 0); q.j = j + (vz > 0 ? 1 : 0); q.s = (vx + vz) * (battante(p.sorte) ? -1 : 1); }
      return q;
    });
  }
  /** Le plan posé là : { formes, raison } ; tout est vérifié avant de rien payer. */
  juger(E = this.emplacement()) {
    const J = this.jeu, { plan, zone } = E, h = (x, z) => this.monde.hauteur(x, z), Q = this.disposer(E);
    const releve = z => { let bas = 1e9, haut = -1e9; for (let x = z.x0; ; x = Math.min(z.x1, x + 0.5)) { for (let w = z.z0; ; w = Math.min(z.z1, w + 0.5)) { const t = h(x, w); bas = Math.min(bas, t); haut = Math.max(haut, t); if (w >= z.z1) break; } if (x >= z.x1) break; } return { bas, haut }; };
    const T = releve(zone), base = T.haut + 0.08, porte = Q.find(q => seuil(q.sorte)), [vx, vz] = DIRS[porte.o], pied = h((porte.i + 0.5) * CASE + vx * 2.7, (porte.j + 0.5) * CASE + vz * 2.7);
    const formes = Q.map(q => forme({ ...q, base, bas: seuil(q.sorte) ? pied : releve({ x0: q.i * CASE, x1: (q.i + 1) * CASE, z0: q.j * CASE, z1: (q.j + 1) * CASE }).bas }));
    return { ...E, base, formes, raison: this.obstacleA(E, formes, T, base, porte, pied) };
  }
  obstacleA({ plan, zone, i0, j0, wx, wz }, formes, T, base, porte, pied) {
    const J = this.jeu, sommet = base + plan.etages * ETAGE + 1.2, marge = (a, m) => ({ x0: a.x0 - m, x1: a.x1 + m, z0: a.z0 - m, z1: a.z1 + m }), large = marge(zone, plan.pieces.some(p => p.sorte === 'murb') ? 0.55 : 0.12), rampe = formes.find(f => seuil(f.sorte)).sol, devant = marge(rampe, -0.1);
    for (let x = zone.x0; x <= zone.x1; x += CASE) for (let z = zone.z0; z <= zone.z1; z += CASE) if (village(x, z, 4)) return 'On ne construit pas chez les autres';
    if (J.portes?.emprises.some(([x0, x1, z0, z1]) => croise({ x0: x0 + VILLE.x, x1: x1 + VILLE.x, z0: z0 + VILLE.z, z1: z1 + VILLE.z }, large))) return 'Pas à l’intérieur d’un bâtiment';
    // rien de déjà bâti : ni dans les cases, ni sur leurs bords, ni là où descend le seuil
    const pris = (i, j, murs) => { for (let n = 0; n <= HMAX + 1; n++) if (['p', 'e', 'f', 's'].some(c => this.get(`${c}:${i},${j},${n}`)) || murs && [`m:x,${i},${j},${n}`, `m:x,${i},${j + 1},${n}`, `m:z,${i},${j},${n}`, `m:z,${i + 1},${j},${n}`].some(c => this.get(c))) return true; return false; };
    for (let i = i0; i < i0 + wx; i++) for (let j = j0; j < j0 + wz; j++) if (pris(i, j, true)) return 'Une construction occupe la place';
    { const [vx, vz] = DIRS[porte.o]; if (pris(porte.i + vx, porte.j + vz, false) || [...this.cases.values()].some(p => seuil(p.sorte) && croise(p.sol, large))) return 'Une construction occupe la place'; }
    if (this.B.pieces.some(p => Math.abs(p.y - base) < 3 && (croise(p.bloc, large) || croise(p.bloc, devant)))) return 'Une barricade occupe la place';
    if (base - T.bas > 1.7) return 'Le terrain est trop pentu';
    if (base - J.y > 1.2 || J.y - base > 1.2) return 'Tu n’es pas au niveau du terrain à bâtir';
    if (base - pied > 0.95) return 'La porte donnerait dans le vide : tourne (R) ou déplace-toi';
    if (pied - base > 0.1 || this.monde.hauteur((devant.x0 + devant.x1) / 2, (devant.z0 + devant.z1) / 2) - base > 0.15) return 'Le terrain remonte devant la porte : tourne (R)';
    if (this.encombre(large, base + 0.35, sommet) || this.encombre(devant, pied + 0.35, pied + 1.9)) return 'Le décor occupe la place';
    // les branches basses traverseraient les murs : on ne se colle pas aux arbres
    if (this.monde.troncs.some(o => dist(large, o.x, o.z) < o.r + 1.6)) return 'Un arbre est trop près : abats-le ou éloigne-toi';
    const sur = (x, z, r) => dist(zone, x, z) < r || dist(rampe, x, z) < r;
    if (sur(J.x, J.z, 0.4)) return 'Recule : tu es sur l’emplacement';
    if (J.horde?.L.some(m => m.etat !== 'mort' && Math.abs(m.y - base) < 2 && sur(m.x, m.z, 0.45))) return 'Un mort est sur l’emplacement';
    for (const P of J.engins) { const s = Math.sin(P.cap), c = Math.cos(P.cap); if (Math.abs(P.y - base) < 2.5) for (let u = -1; u <= 1; u += 0.5) for (let v = -2.65; v <= 2.8; v += 0.45) if (sur(P.x + u * c + v * s, P.z - u * s + v * c, 0.1)) return P === J.pickup ? 'Le pick-up gêne' : 'Le tracteur gêne'; }
    if (this.inv.objets.some(o => o.y > T.bas - 0.8 && o.y < sommet && sur(o.x, o.z, 0.1))) return 'Un objet est posé là : ramasse-le d’abord';
    { const o = V(J.x, J.y + 1.4, J.z), d = V(clamp(J.x, zone.x0, zone.x1), base + 1.4, clamp(J.z, zone.z0, zone.z1)).sub(o), l = d.length(); if (l > 0.3 && this.monde.libre(o, d.divideScalar(l), l, 0.01) < l - 0.3) return 'Un mur te sépare de l’emplacement'; }
    const S = this.soutenues([...this.cases.values(), ...formes]); if (formes.some(f => !S.has(f))) return 'Ça ne tiendrait pas ici';
    return this.manque(plan.cout);
  }
  apercuEnsemble() {
    const B = this.B, E = this.ens, J = this.jeu, place = this.emplacement(); if (this.fantome) this.fantome.visible = false; B.fantome.visible = false;
    const neuf = place.cle !== E.cle; if (neuf || J.temps - E.t > 0.25) { E.t = J.temps; E.cle = place.cle; const q = this.juger(place), bouge = neuf || q.base !== E.q?.base; E.q = q;
      if (bouge) { const n = q.formes.reduce((s, f) => s + f.planches.length, 0); let g = this.fantomeE; if (!g || g.instanceMatrix.count < n) { if (g) { this.scene.remove(g); g.dispose(); } g = this.fantomeE = new THREE.InstancedMesh(this.cube, B.voiles.oui, n + 200); g.frustumCulled = false; g.renderOrder = 8; this.scene.add(g); } let k = 0; for (const f of q.formes) for (const c of f.planches) g.setMatrixAt(k++, this.matrice(f, c, 0.01)); g.count = k; g.instanceMatrix.needsUpdate = true; } }
    this.voiles ||= Object.fromEntries(['oui', 'non'].map(k => { const m = B.voiles[k].clone(); m.opacity = 0.1; return [k, m]; })); this.fantomeE.material = this.voiles[E.q.raison ? 'non' : 'oui']; this.fantomeE.visible = true;
    B.texte = (E.q.raison || `${E.plan.nom} : ${liste(E.plan.cout)} · E ou clic : monter`) + ' · R : tourner · clic droit : annuler';
  }
  monter() {
    const J = this.jeu, q = this.juger(); if (q.raison) { J.son.jouer('vide'); return this.inv.avis(q.raison); }
    this.payer(q.plan.cout); for (const f of q.formes) this.ajouter(f); J.son.jouer('coup'); J.son.jouer('craque'); J.son.jouer('choc', 2); J.horde?.appel((q.zone.x0 + q.zone.x1) / 2, (q.zone.z0 + q.zone.z1) / 2, 16, q.base);
    this.annuler(); this.inv.avis(`${q.plan.nom} : c’est monté. E ouvre la porte`);
  }
  // ------------------------------------------------------------------ ce que montrent les menus : les mêmes formes, donc rien qui diffère de ce qui se bâtit
  get images() { return this.atelierImages ||= new Apercus(this.renderer, this.scene.environment); }
  planches(formes) { return formes.flatMap(f => f.planches.map(q => [this.mats[q.m], this.matrice(f, q).clone()])); }
  /** Le bâtiment posé à plat, façade vers -z. */
  modele(plan) { return (this.modeles ||= new Map()).get(plan) || this.modeles.set(plan, this.images.modele(this.planches(this.disposer({ plan, d: 0, i0: 0, j0: 0 }).map(q => forme({ ...q, base: 0, bas: -0.08 }))), -0.08)).get(plan); }
  vignette(plan) { return (this.vignettes ||= new Map()).get(plan) || this.vignettes.set(plan, this.images.vignette(this.modele(plan))).get(plan); }
  /** La barricade ou le mur bas, montés par barricades.js sur un faux monde : rien n'est posé. */
  barricade(sorte) {
    const B = this.B, L = []; let g; const faux = { mats: B.mats, fer: B.fer, boite: B.boite, scene: { add: o => g = o }, monde: { poses: [] }, pieces: [], jeu: { actions: [] }, rebatir() {} };
    B.creer.call(faux, { sorte, x: 0, y: 0, z: 0, axe: 'x', l: sorte === 'mur' ? 2 : 1.5, cout: 0 }); g.updateMatrixWorld(true);
    g.traverse(o => { if (!o.isMesh) return; const d = o.geometry.parameters; L.push([o.material, o.matrixWorld.clone().scale(V(d.width, d.height, d.depth))]); o.geometry.dispose(); }); return L;
  }
  /** Les neuf pièces du mode construction (B), dans l'ordre des touches. */
  catalogue() {
    return this.neuf ||= ['porte', 'mur', ...SORTES].map((s, k) => {
      const plat = k > 1 && !paroi(s) && s !== 'escalier', m = this.images.modele(k < 2 ? this.barricade(s) : this.planches([forme({ sorte: s, i: 0, j: 0, n: 0, o: paroi(s) ? 'x' : 0, base: 0 })]));
      return { nom: k === 0 ? 'Barricade' : k === 1 ? 'Mur bas' : s === 'etage' ? 'Étage' : PIECES[s].nom, cout: k === 0 ? 0 : k === 1 ? 3 : PIECES[s].cout.planches, image: this.images.vignette(m, s === 'escalier' ? PI + 1.15 : PI + 0.55, plat ? 0.55 : 0.28) };
    });
  }
  /** La bande des pièces au bas de l'écran, la pièce en main en avant. */
  palette(actif) {
    const el = this.bande ||= document.getElementById('palette'), montrer = actif && !this.ens; el.hidden = !montrer; if (!montrer) return;
    const main = this.choix ? SORTES.indexOf(this.choix) + 2 : this.B.sorte === 'porte' ? 0 : 1, stock = this.inv.compter('planches'), etat = `${main},${stock}`; if (etat === this.etatBande) return; this.etatBande = etat;
    el.innerHTML = this.catalogue().map((p, k) => `<div class="${k === main ? 'main' : ''}"><img src="${p.image}" alt=""><kbd>${k + 1}</kbd><b>${p.nom}</b><small class="${stock < (p.cout || 2) ? 'court' : ''}">${p.cout ? p.cout + ' planches' : 'selon la largeur'}</small></div>`).join('');
  }
  /** Ce qu'on dit d'un bâtiment avant de le poser : tout vient de ses pièces. */
  fiche({ W, D, etages, pieces }) {
    const n = new Map(), pv = new Map(); for (const p of pieces) { const P = PIECES[p.sorte], nom = P.nom.toLowerCase(); n.set(nom, (n.get(nom) || 0) + 1); if (P.pv) pv.set(nom, P.pv); }
    return { taille: `${W * CASE} × ${D * CASE} m au sol · ${etages > 1 ? etages + ' niveaux' : 'de plain-pied'}`, contenu: [...n].map(([nom, k]) => `${k} × ${nom}`).join(' · '), solidite: [...pv].map(([nom, k]) => `${nom} ${k}`).join(' · ') };
  }
  // ------------------------------------------------------------------ ce que les morts demandent
  /** Proie à un autre niveau : l'escalier à prendre, { droit: point } ou { vers: { x, y, z } }, ou null. */
  passage(z, J) {
    let m = null, dm = 1e9; const monte = J.y > z.y;
    for (const p of this.cases.values()) {
      if (p.sorte !== 'escalier') continue; if (monte ? !(z.y > p.y - 0.7 && z.y < p.y + ETAGE - 0.15 && J.y > p.y + 1.2) : !(z.y > p.y + 0.15 && z.y < p.y + ETAGE + 0.7 && J.y < p.y + ETAGE - 1.2)) continue;
      const d = Math.hypot(p.cx - z.x, p.cz - z.z); if (d < dm) { dm = d; m = p; }
    }
    if (!m) return null; const cos = Math.cos(m.th), sin = Math.sin(m.th), dx = z.x - m.cx, dz = z.z - m.cz, u = dx * cos - dz * sin, v = dx * sin + dz * cos, [ex, ez] = m.mondeDe(0, monte ? -1.15 : 1.75), rampe = m.y + (v + 1.5) * ETAGE / CASE;
    // déjà sur les marches (ou à leur départ) : il n’y a plus qu’à suivre
    if ((Math.abs(u) < 0.85 && Math.abs(v) < 1.7 && Math.abs(z.y - rampe) < 0.6) || Math.hypot(z.x - ex, z.z - ez) < 0.5) return { droit: m.mondeDe(0, monte ? 2.4 : -2.2) };
    return { vers: { x: ex, z: ez, y: monte ? m.y : m.y + ETAGE } };
  }
  /** Les portes bâties, pour qu'on puisse les barricader. */
  entrees() { return [...this.cases.values()].filter(p => battante(p.sorte)).map(p => ({ x: p.cx, y: p.y, z: p.cz, nx: p.o === 'x' ? 0 : 1, nz: p.o === 'x' ? 1 : 0, l: 2 * LARGE })); }
  // ------------------------------------------------------------------ une image
  maj(dt) {
    this.recup.maj(dt); const B = this.B; if (!B) return; const J = this.jeu, actif = B.actif && J.mode === 'pied';
    if (this.ens && (!B.actif || J.mode === 'volant')) this.lacher(); /* la pause ne fait rien lâcher */
    if (actif && !this.ouvert) this.inv.avis(AIDE); this.ouvert = actif;
    const P = J.engin, volant = J.mode === 'volant' && P.choc > 1.2;
    for (const p of this.cases.values()) {
      if (p.secoue > 0) { p.secoue = Math.max(0, p.secoue - dt); this.sale = true; }
      if (p.action) { const a = p.action.pivot.rotation.y; if (a !== p.angle) { p.angle = a; this.sale = true; } const ouverte = !!p.battant.off; if (ouverte !== p.franchie) { p.franchie = ouverte; p.marge = ouverte ? 0.27 : 0; B.sale(); } }
      if (volant && paroi(p.sorte) && [1.62, 0, -1.62].some(k => p.boites.some(b => !b.off && b.y1 > P.y + 0.5 && b.y0 < P.y + 1.4 && dist(b, P.x + Math.sin(P.cap) * k, P.z + Math.cos(P.cap) * k) < 1.15))) this.frapper(p, P.choc * 2);
    }
    if (actif && this.choix) this.apercu(); else this.cacher(); this.palette(actif);
    if (this.aDegager.length) this.degager(); if (this.sale) this.dessiner();
  }
  // ------------------------------------------------------------------ sauvegarde
  etat() {
    const a = x => Math.round(x * 1000) / 1000;
    return { r: this.recup.etat(), p: [...this.cases.values()].map(p => [p.sorte, p.i, p.j, p.n, p.o, a(p.base), a(p.bas), p.s, p.pv, p.action?.ouverte ? 1 : 0]), b: (this.B?.pieces || []).map(p => [p.sorte, a(p.x), a(p.y), a(p.z), p.axe, a(p.l), p.cout, p.pv]) };
  }
  restaurer(e) {
    this.recup.restaurer(e?.r); if (!e || !this.B) return; for (const p of [...this.cases.values()]) this.retirer(p); for (const p of [...this.B.pieces]) this.B.retirer(p);
    for (const [sorte, i, j, n, o, base, bas, s, pv, ouverte] of e.p || []) if (PIECES[sorte]) this.ajouter(forme({ sorte, i, j, n, o, base, bas, s }), pv, !!ouverte);
    for (const [sorte, x, y, z, axe, l, cout, pv] of e.b || []) this.B.creer({ sorte, x, y, z, axe, l, cout }, pv);
  }
}
