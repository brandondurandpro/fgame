// Banque, fast-food et pizzeria, sur la rive nord de la grande rue (u -62 à -4, façades sur v = -12), avec leur arrière-cour.
// butin : [{ x, y, z, objet, n }] en monde ; emprises : [x0, x1, z0, z1] locales ; entrees : [{ x, y, z, nx, nz, l }] en monde, une par porte extérieure :
// centre de l'ouverture AU MILIEU de l'épaisseur du mur (0,12 m sous le nu extérieur), y au sol intérieur, normale vers l'extérieur, largeur de l'ouverture.
// Repère local de la ville (u = x vers l'est, v = z vers le sud), comme bourg.js, dont les outils sont repris ici.
import * as THREE from 'three';
import { V, Lot, hasard, teinte } from './outils.js';
import { VILLE, TROTTOIR } from './relief.js';
import { sty } from './immeuble.js';

const PI = Math.PI, SOL = TROTTOIR + 0.015, E = 0.24, PLATRE = 0, BRIQUE = 2;

/** Les enseignes des trois commerces sur une seule planche : seize bandes de 1024 × 128. */
const TEXTES = [['BANQUE · CRÉDIT DE LA VALLÉE', '#1c2c48', '#e8d8a8'], ['BANQUE', '#d8d2c0', '#1c2c48'], ['BURGER EXPRESS', '#b01c14', '#ffd24a'], ['PIZZERIA DA MARCO', '#1e4a2c', '#f4ecd8'],
  ['DISTRIBUTEUR', '#1c2c48', '#e8e8e0'], ['GUICHET 1', '#2e2a24', '#e8d8a8'], ['GUICHET 2', '#2e2a24', '#e8d8a8'], ['SALLE DES COFFRES', '#3a3a38', '#e8c860'], ['DIRECTION · PRIVÉ', '#4a3020', '#e8d8b0'],
  ['BURGER 6,50 · DOUBLE 8,90', '#1a1714', '#ffd24a'], ['FRITES 2,80 · SODA 2,00', '#1a1714', '#f4e8c8'], ['MENU COMPLET 9,90', '#b01c14', '#fff0d0'], ['PIZZAS AU FEU DE BOIS', '#7a1a12', '#f4e6c0'], ['COMMANDEZ ICI', '#b01c14', '#fff0d0'], ['MARGHERITA 9 · REINE 11', '#2a1c14', '#f0dcae'], ['CUISINE · PERSONNEL', '#3a3a38', '#e8e8e0']];
function planche() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 2048; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  TEXTES.forEach(([s, fond, encre], i) => { const y = i * 128; let t = 88; g.fillStyle = fond; g.fillRect(0, y, 1024, 128); g.strokeStyle = encre; g.lineWidth = 5; g.strokeRect(9, y + 9, 1006, 110); do { g.font = `bold ${t}px Georgia, "Liberation Serif", serif`; t -= 2; } while (g.measureText(s).width > 950 && t > 20); g.fillStyle = encre; g.fillText(s, 512, y + 67); });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx;
}

export function creerCommerces({ M, Murs, F, g, t, b, n, et, solide, pose, plaque }) {
  const r = hasard(5209), m = new Murs(), de = new Lot(), lu = new Lot(), aff = new Lot(), vit = new Lot(), butin = [], emprises = [], entrees = []; for (const l of [de, lu, aff, vit]) l.r = r;

  // ---- styles
  const mac = (c, { couche = PLATRE, eca = 0.3, noir = 0 } = {}) => ({ c, couche, graine: r(), casse: 0, rdc: 0, d: [0, 0, noir, eca] });
  const bois = (c, couvre = 0.8) => ({ c: c ? teinte(c) : [1, 1, 1], u: [c ? couvre : 0, 0.08, r(), 0.6], l: [0, 0, 0, 0] });
  const peint = (c, rouille = 0.12, rug = 0.5, met = 0.1) => ({ c: teinte(c), u: [rouille, 0.1, r(), 0], l: [met, rug, 0.15, 0] });
  const toile = c => ({ c: teinte(c), u: [0, 0, r(), 0], l: [0, 0, 0, 0] });
  const lueur = (c, k) => ({ c: teinte(c), u: [k, 0, r(), 0] });
  const INOX = () => peint('#b8bcb4', 0.2, 0.3, 0.8), NOIR = () => peint('#181816', 0, 0.35, 0.4);

  // ---- volumes
  const bloc = (x0, x1, y0, y1, z0, z1, s, dur = true, faces = 'nseohb') => { m.boite(x0, x1, y0, y1, z0, z1, s, faces); if (dur) solide(x0, x1, z0, z1, y1, y0 <= 0.2 ? -1 : y0); };
  /** Boîte d'un lot, donnée par ses bornes. dur : arrête aussi le joueur. */
  const bx = (lot, s, x0, x1, y0, y1, z0, z1, dur = false, ch = 0.012) => { lot.style(s).boite(x1 - x0, y1 - y0, z1 - z0, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, ch: Math.min(ch, (x1 - x0) / 4, (y1 - y0) / 4, (z1 - z0) / 4) }); if (dur) solide(x0, x1, z0, z1, y1, y0 <= 0.6 ? -1 : y0); };
  const cyl = (lot, s, x, y0, z, R, h, seg = 12) => lot.style(s).cylindre(V(x, y0, z), V(x, y0 + h, z), R, R, seg);
  /** Mur percé. axe : direction de l'épaisseur (c0 à c1) ; il court de a0 à a1. trous : [début, fin, bas, haut]. int : crépi, du côté `vers`. */
  const mur = (axe, c0, c1, a0, a1, h, trous, s, int = null, vers = 1) => {
    const X = [...new Set([a0, a1, ...trous.flatMap(q => [q[0], q[1]])])].sort((p, q) => p - q), Y = [...new Set([0, h, ...trous.flatMap(q => [q[2], q[3]])])].filter(v => v <= h).sort((p, q) => p - q);
    for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1;) {
      const plein = k => { const p = (X[i] + X[i + 1]) / 2, q = (Y[k] + Y[k + 1]) / 2; return !trous.some(o => p > o[0] && p < o[1] && q > o[2] && q < o[3]); }; if (!plein(j)) { j++; continue; } let e = j + 1; while (e < Y.length - 1 && plein(e)) e++;
      const P = (d0, d1) => axe === 'x' ? [d0, d1, X[i], X[i + 1]] : [X[i], X[i + 1], d0, d1], [x0, x1, z0, z1] = P(c0, c1); bloc(x0, x1, Y[j], Y[e], z0, z1, s);
      if (int) { const [u0, u1, w0, w1] = vers > 0 ? P(c1, c1 + 0.012) : P(c0 - 0.012, c0); bx(de, int, u0, u1, Math.max(SOL, Y[j]), Y[e], w0, w1, false, 0); }
      j = e;
    }
  };
  /** Cloison intérieure, crépie sur ses deux faces. */
  const cloison = (axe, c0, c1, a0, a1, h, trous, s, int) => { mur(axe, c0, c1, a0, a1, h, trous, s, int, 1); const X = [a0, ...trous.flatMap(q => [q[0], q[1]]), a1]; for (let i = 0; i < X.length - 1; i += 2) { if (axe === 'x') bx(de, int, c0 - 0.012, c0, SOL, h, X[i], X[i + 1], false, 0); else bx(de, int, X[i], X[i + 1], SOL, h, c0 - 0.012, c0, false, 0); } for (const [p, q, , y1] of trous) { if (axe === 'x') bx(de, int, c0 - 0.012, c0, y1, h, p, q, false, 0); else bx(de, int, p, q, y1, h, c0 - 0.012, c0, false, 0); } };
  /** Vitre sale : rectangle vertical entre deux points du sol. */
  const vitre = (x0, z0, x1, z1, y0, y1) => { const nr = V(z1 - z0, 0, x0 - x1).normalize(), l = Math.hypot(x1 - x0, z1 - z0), a = r() * 7, q = [[x0, y0, z0, a, 0], [x1, y0, z1, a + l, 0], [x1, y1, z1, a + l, y1 - y0], [x0, y1, z0, a, y1 - y0]].map(([x, y, z, u, v]) => vit.sommet(V(x, y, z), nr, u, v)); vit.tri(q[0], q[1], q[2]); vit.tri(q[0], q[2], q[3]); };
  /** Enseigne i (hauteur = largeur / 8), face vers +z si ry = 0. */
  const panneau = (i, x, y, z, ry, w, { lumiere = 0, sale = 0.35, ecaille = 0 } = {}) => {
    const h = w / 8, v0 = 1 - (i + 1) / 16, v1 = 1 - i / 16; aff.style({ c: [1, 1, 1], u: [lumiere, sale, r(), ecaille], l: [0, 0, 0, 0] }).entrer(x, y, z, ry); const N = V(0, 0, 1), q = [aff.sommet(V(-w / 2, -h / 2, 0), N, 0, v0), aff.sommet(V(w / 2, -h / 2, 0), N, 1, v0), aff.sommet(V(w / 2, h / 2, 0), N, 1, v1), aff.sommet(V(-w / 2, h / 2, 0), N, 0, v1)]; aff.tri(q[0], q[1], q[2]); aff.tri(q[0], q[2], q[3]); aff.sortir();
    et.style(peint('#2c2620', 0.4)).boite(w + 0.1, h + 0.1, 0.05, { x: x - Math.sin(ry) * 0.035, y, z: z - Math.cos(ry) * 0.035, ry, ch: 0.01 });
  };

  /**
   * Rez-de-chaussée visitable. Ouvertures par façade (n, s, o, e) : [début, fin, genre] ; genre 'porte', 'vitrine', 'fenetre' ou 'haute'.
   * Les huisseries, une partie des vitres et les vantaux ouverts sont posés avec ; chaque porte donne une entrée.
   */
  const GENRES = { porte: [0, 2.6], vitrine: [0.75, 2.75], fenetre: [1.05, 2.35], haute: [1.3, 3.7] };
  function salle({ x0, x1, z0, z1, h, ext, int = '#b9b29c', sol = ['parquet', '#8a7458'], ouv = {}, cadre = '#4e4438', battant = '#5a4630' }) {
    const I = sty('enduit', int, { sale: 0.55, e: 0.35 }).style, O = k => (ouv[k] || []).map(([p, q, k2]) => [p, q, ...GENRES[k2]]);
    mur('z', z0, z0 + E, x0, x1, h, O('n'), ext, I, 1); mur('z', z1 - E, z1, x0, x1, h, O('s'), ext, I, -1); mur('x', x0, x0 + E, z0 + E, z1 - E, h, O('o'), ext, I, 1); mur('x', x1 - E, x1, z0 + E, z1 - E, h, O('e'), ext, I, -1);
    bx(de, sty(sol[0], sol[1], { sale: 0.7, e: sol[0] === 'damier' ? 0.55 : 0.4, rug: 0.75 }).style, x0 + E, x1 - E, TROTTOIR - 0.02, SOL, z0 + E, z1 - E, false, 0);
    for (const face of ['n', 's', 'o', 'e']) for (const [p, q, genre] of ouv[face] || []) {
      const [y0, y1] = GENRES[genre], P = (a, d) => face === 'n' ? [a, z0 + d] : face === 's' ? [a, z1 - d] : face === 'o' ? [x0 + d, a] : [x1 - d, a];
      const piece = (lot, s, a0, a1, h0, h1, d0, d1) => { const [u0, w0] = P(a0, d0), [u1, w1] = P(a1, d1); bx(lot, s, Math.min(u0, u1), Math.max(u0, u1), h0, h1, Math.min(w0, w1), Math.max(w0, w1)); };
      for (const a of [p, q - 0.07]) piece(b, bois(cadre), a, a + 0.07, Math.max(SOL, y0), y1, -0.02, E + 0.03); piece(b, bois(cadre), p - 0.06, q + 0.06, y1 - 0.02, y1 + 0.1, -0.05, E + 0.03);
      if (genre === 'porte') {
        const bat = Math.min(q - p - 0.16, 1.25), [hx, hz] = P(p + 0.09, E + 0.05), ry = { n: -1.75, s: 1.75, o: -0.18, e: PI + 0.18 }[face], [ex, ez] = P((p + q) / 2, E / 2);
        b.style(bois(battant, 0.7)).dans([hx, SOL, hz, ry], l => { l.boite(bat, 2.34, 0.05, { x: bat / 2, y: 1.18, ch: 0.008 }); });
        entrees.push({ x: ex + VILLE.x, y: SOL, z: ez + VILLE.z, nx: face === 'o' ? -1 : face === 'e' ? 1 : 0, nz: face === 'n' ? -1 : face === 's' ? 1 : 0, l: q - p }); continue;
      }
      piece(b, bois(cadre), p - 0.08, q + 0.08, y0 - 0.07, y0 + 0.02, -0.09, E + 0.05);
      const nb = Math.max(1, Math.round((q - p) / (genre === 'vitrine' ? 1.5 : 0.75))), w = (q - p) / nb;
      for (let i = 1; i < nb; i++) piece(b, bois(cadre), p + i * w - 0.025, p + i * w + 0.025, y0, y1, 0.08, 0.15);
      for (let i = 0; i < nb; i++) if (r() < 0.55) { const [u0, w0] = P(p + i * w, 0.115), [u1, w1] = P(p + (i + 1) * w, 0.115); vitre(u0, w0, u1, w1, y0, y1); }
    }
    emprises.push([x0, x1, z0, z1]);
  }
  /** Dalle, acrotère et quelques caissons ; on ne traverse pas. */
  function toitPlat(x0, x1, z0, z1, h, s, liser = null) {
    bloc(x0 - 0.15, x1 + 0.15, h, h + 0.24, z0 - 0.15, z1 + 0.15, s);
    for (const [a, c, e, f] of [[x0, x1, z0, z0 + 0.18], [x0, x1, z1 - 0.18, z1], [x0, x0 + 0.18, z0 + 0.18, z1 - 0.18], [x1 - 0.18, x1, z0 + 0.18, z1 - 0.18]]) bloc(a, c, h + 0.24, h + 0.7, e, f, s, false);
    if (liser) for (const z of [z0 - 0.17, z1 + 0.17]) bx(et, peint(liser, 0.2), x0 - 0.17, x1 + 0.17, h + 0.04, h + 0.2, z - 0.025, z + 0.025);
    for (let i = 0; i < 2; i++) { const a = r.entre(x0 + 1, x1 - 2.4), c = r.entre(z0 + 1, z1 - 4); bx(et, peint('#7c7e76', 0.4), a, a + 1.3, h + 0.24, h + 0.9, c, c + 1); }
  }
  /** Toit de tôle à deux pans, faîtage le long de x, pignons et plafond. */
  function toitPente(x0, x1, z0, z1, h, f, s) {
    const demi = (z1 - z0) / 2, pente = Math.atan2(f - h, demi), deb = 0.35, lon = Math.hypot(demi, f - h) + deb, a0 = x0 - 0.2, a1 = x1 + 0.2, nb = Math.round((a1 - a0) / 0.95), w = (a1 - a0) / nb, mi = (z0 + z1) / 2;
    for (const sg of [-1, 1]) for (let i = 0; i < nb; i++) { const a = a0 + (i + 0.5) * w, bord = (sg < 0 ? z0 : z1) + sg * deb * Math.cos(pente), y = h - deb * Math.sin(pente) + 0.08 + r() * 0.015; plaque(t, [a, y, bord, sg < 0 ? 0 : PI, PI / 2 - pente, r.pm(0.006)], w + 0.1, lon, r, { rouge: true, plie: false, fin: 2, nv: 2 }); }
    bx(et, peint('#4a3428', 0.5), a0, a1, f + 0.04, f + 0.16, mi - 0.14, mi + 0.14);
    for (const [c, sg] of [[x0 + 0.02, -1], [x1 - 0.02, 1]]) { const P = [[c, h, sg > 0 ? z1 : z0], [c, h, sg > 0 ? z0 : z1], [c, f, mi], [c, f, mi]]; m.quad(P, [sg, 0, 0], P.map(p => [p[2], p[1], demi * 2, f - h]), s); }
    bx(b, bois(null), x0 + E, x1 - E, h - 0.1, h - 0.02, z0 + E, z1 - E); solide(x0, x1, z0, z1, f, h - 0.1);
  }

  // ---- mobilier
  const loot = (u, v, objet, y = SOL, nb = 1) => butin.push({ x: u + VILLE.x, y, z: v + VILLE.z, objet, n: nb });
  const comptoir = (x0, x1, z0, z1, corps, dessus = '#2e2620', h = 1.05) => { bx(b, bois(corps), x0, x1, SOL, SOL + h - 0.05, z0, z1, true); bx(b, bois(dessus, 0.6), x0 - 0.06, x1 + 0.06, SOL + h - 0.05, SOL + h, z0 - 0.06, z1 + 0.06); };
  const table = (x, z, w, d, h = 0.76, c = null) => { bx(b, bois(c), x - w / 2, x + w / 2, SOL + h - 0.05, SOL + h, z - d / 2, z + d / 2); for (const i of [-1, 1]) for (const k of [-1, 1]) bx(et, peint('#3a3029', 0.4), x + i * (w / 2 - 0.08) - 0.025, x + i * (w / 2 - 0.08) + 0.025, SOL, SOL + h - 0.05, z + k * (d / 2 - 0.08) - 0.025, z + k * (d / 2 - 0.08) + 0.025); solide(x - w / 2, x + w / 2, z - d / 2, z + d / 2, SOL + h); };
  /** Objet scanné posé de plain-pied, avec son emprise (demi-largeur, demi-profondeur, hauteur) s'il arrête. */
  const meuble = (nom, x, z, ry = 0, [a, c, h] = [0, 0, 0], o = {}) => { pose(nom, x, z, ry, { y: SOL, crasse: 0.65, ...o }); if (h) solide(x - a, x + a, z - c, z + c, SOL + h); };
  const chaise = (x, z, ry) => meuble('painted_wooden_chair_01', x, z, ry, Math.abs(Math.sin(ry)) > 0.7 ? [0.26, 0.22, 0.9] : [0.22, 0.26, 0.9]);
  const ampoule = (x, y, z, h) => { bx(et, peint('#2f2a24', 0.4), x - 0.008, x + 0.008, y, h, z - 0.008, z + 0.008); et.style(peint('#3a4a3c')).entrer(x, y, z).tour([[0.2, 0], [0.16, 0.08], [0.02, 0.16]], 14).sortir(); lu.style(lueur('#ffc47a', 5)).entrer(x, y + 0.01, z).tour([[0, -0.07], [0.05, -0.03], [0.04, 0.02], [0, 0.03]], 10).sortir(); };
  const caisse = (x, z, w = 0.6, h = 0.55, d = 0.6, y = SOL) => bx(b, bois(null), x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, y === SOL, 0.02);
  const banc = (x, z, w, dos = 1) => { bx(b, bois('#6a4a2c', 0.5), x - w / 2, x + w / 2, SOL + 0.43, SOL + 0.48, z - 0.22, z + 0.22); bx(b, bois('#6a4a2c', 0.5), x - w / 2, x + w / 2, SOL + 0.55, SOL + 0.95, z + (dos > 0 ? 0.2 : -0.26), z + (dos > 0 ? 0.26 : -0.2)); for (const i of [-1, 1]) bx(b, bois('#3a2a1c', 0.5), x + i * (w / 2 - 0.08) - 0.04, x + i * (w / 2 - 0.08) + 0.04, SOL, SOL + 0.45, z - 0.22, z + 0.22); solide(x - w / 2, x + w / 2, z - 0.26, z + 0.26, SOL + 0.9); };
  /** Liasses posées sur un dessus à la hauteur y. */
  const liasses = (x, z, y, nb = 6, w = 0.5, d = 0.3) => { for (let i = 0; i < nb; i++) { const u = x + r.pm(w / 2), v = z + r.pm(d / 2), e = 0.025 * (1 + (r() * 3 | 0)); et.style(peint(r.choix(['#6a8a64', '#8a9a70', '#a08a70']), 0, 0.8, 0)).boite(0.16, e, 0.08, { x: u, y: y + e / 2, z: v, ry: r.pm(0.5), ch: 0.004 }); et.style(peint('#d8d0b0', 0, 0.8, 0)).boite(0.04, e + 0.004, 0.084, { x: u, y: y + e / 2, z: v, ry: 0, ch: 0 }); } };
  const pot = (x, z, y = SOL) => { pose('potted_plant_02', x, z, r() * 6, { y, e: 1.1, teinte: '#b0a078' }); if (y === SOL) solide(x - 0.35, x + 0.35, z - 0.35, z + 0.35, SOL + 0.7); };

  // ------------------------------------------------------------ Banque « Crédit de la Vallée »
  {
    const x0 = -24, x1 = -4, z0 = -26, z1 = -12, h = 4.4, cx = -13.5;
    const P = mac([1.14, 1.10, 0.98], { eca: 0.2 }), S = mac([0.84, 0.80, 0.70], { eca: 0.35 }), pierre = sty('dalle', '#c8c0aa', { sale: 0.6, e: 0.4 }).style, I = sty('enduit', '#c6bfa8', { sale: 0.5, e: 0.4 }).style;
    salle({ x0, x1, z0, z1, h, ext: P, int: '#c6bfa8', sol: ['blanc', '#b8b0a0'], ouv: { s: [[-22.2, -20.4, 'haute'], [-18.6, -16.8, 'haute'], [cx - 1, cx + 1, 'porte'], [-10.4, -8.6, 'haute'], [-7.2, -5.4, 'haute']] }, cadre: '#2a3448', battant: '#1c2c48' });
    toitPlat(x0, x1, z0, z1, h, S);
    // façade : quatre colonnes, entablement, fronton au-dessus de l'acrotère
    for (const x of [-23.55, cx - 1.7, cx + 1.7, -4.45]) { de.style(pierre).entrer(x, TROTTOIR, z1 + 0.26).tour([[0.34, 0], [0.34, 0.25], [0.24, 0.34], [0.2, 3.36], [0.3, 3.46], [0.32, 3.62], [0, 3.62]], 16).sortir(); solide(x - 0.28, x + 0.28, z1, z1 + 0.56, 3.8); }
    bloc(x0 - 0.3, x1 + 0.3, 3.77, 4.4, z1, z1 + 0.6, S); panneau(1, cx, 4.08, z1 + 0.63, 0, 4.4);
    bloc(cx - 5, cx + 5, h + 0.24, h + 1.75, z1 - 0.32, z1 + 0.02, P, false); panneau(0, cx, h + 1.1, z1 + 0.06, 0, 9);
    for (let i = 0; i < 5; i++) { const w = 10.4 - i * 2.2; bx(de, pierre, cx - w / 2, cx + w / 2, h + 1.75 + i * 0.2, h + 1.95 + i * 0.2, z1 - 0.34, z1 + 0.06); }
    // distributeur de billets éventré
    bx(et, peint('#5a6068', 0.35), -8.35, -7.45, TROTTOIR, 1.85, z1, z1 + 0.22, true); bx(et, NOIR(), -8.18, -7.62, 1.25, 1.62, z1 + 0.22, z1 + 0.235); bx(et, INOX(), -8.2, -7.6, 0.98, 1.06, z1 + 0.2, z1 + 0.34); bx(lu, lueur('#6ab0ff', 0.7), -8.1, -7.7, 1.34, 1.54, z1 + 0.235, z1 + 0.24); panneau(4, -7.9, 2.06, z1 + 0.05, 0, 1.3);
    // comptoir des guichets, vitres et montants ; passage du personnel à l'est
    const za = -17.4, zb = -16.7, fin = -7;
    comptoir(x0 + E, fin, za, zb, '#5a3a24', '#d8d0bc', 1.1);
    for (let x = x0 + E + 0.5; x < fin; x += 2.6) bx(b, bois('#3a2416', 0.7), x - 1.1 < x0 + E ? x0 + E + 0.15 : x - 1.1, Math.min(x + 1.1, fin - 0.15), SOL + 0.15, SOL + 0.9, zb, zb + 0.02);
    for (let x = x0 + E, i = 0; x < fin - 0.1; x += 2.75, i++) { const a = Math.min(x + 2.75, fin), zm = -17.2; bx(et, peint('#b89a58', 0.2, 0.35, 0.8), x, x + 0.06, SOL + 1.1, SOL + 2.2, zm - 0.03, zm + 0.03); bx(et, peint('#b89a58', 0.2, 0.35, 0.8), x, a, SOL + 2.16, SOL + 2.22, zm - 0.03, zm + 0.03); if (r() < 0.6) vitre(x + 0.06, zm, a, zm, SOL + 1.38, SOL + 2.16); }
    bx(et, peint('#b89a58', 0.2, 0.35, 0.8), fin - 0.06, fin, SOL + 1.1, SOL + 2.22, -17.23, -17.17);
    for (const [i, x] of [[5, -19.6], [6, -11.4]]) panneau(i, x, SOL + 2.42, -17.14, 0, 1.8);
    for (const x of [-21.2, -15.8, -10.4]) { bx(b, bois('#6a4a2c', 0.5), x - 0.7, x + 0.7, SOL + 0.72, SOL + 0.76, -18.35, -17.75); bx(et, peint('#1c1c1a', 0, 0.3, 0.5), x - 0.25, x + 0.25, SOL + 0.9, SOL + 1.25, -17.9, -17.86); bx(et, peint('#1c1c1a', 0, 0.3, 0.5), x - 0.04, x + 0.04, SOL + 0.76, SOL + 0.9, -17.9, -17.86); solide(x - 0.7, x + 0.7, -18.35, -17.4, SOL + 0.76); chaise(x + r.pm(0.15), -18.85, r.pm(0.4)); }
    // hall : banquettes, cordons de file, pupitre des bordereaux, plantes
    banc(-21.4, -12.65, 2.4, 1); banc(-6.4, -12.65, 1.9, 1); pot(-23.2, -13.4); pot(-4.85, -13.4); pot(-23.2, -16.1);
    for (const x of [-16.2, -10.8]) { for (const z of [-15.8, -14.2]) { cyl(et, peint('#b89a58', 0.2, 0.3, 0.8), x, SOL, z, 0.16, 0.03); cyl(et, peint('#b89a58', 0.2, 0.3, 0.8), x, SOL, z, 0.03, 0.95, 8); solide(x - 0.1, x + 0.1, z - 0.1, z + 0.1, SOL + 0.95); } n.style(toile('#7a1a20')).tube([V(x, SOL + 0.92, -15.8), V(x, SOL + 0.78, -15), V(x, SOL + 0.92, -14.2)], 0.025, { seg: 5, pas: 0.12 }); }
    table(-19.2, -14.6, 1.4, 0.6, 1.05, '#5a3a24'); for (let i = 0; i < 9; i++) et.style(peint('#d8d4c4', 0, 0.9, 0)).boite(0.15, 0.004, 0.21, { x: -19.2 + r.pm(0.55), y: SOL + 1.052 + i * 0.002, z: -14.6 + r.pm(0.18), ry: r.pm(0.9), ch: 0 });
    for (let i = 0; i < 26; i++) et.style(peint(r.choix(['#d8d4c4', '#8a9a70']), 0, 0.9, 0)).boite(0.18, 0.004, 0.1, { x: r.entre(-22, -6), y: SOL + 0.004, z: r.entre(-16.4, -12.8), ry: r() * 6, ch: 0 });
    for (const x of [-19, cx, -8]) ampoule(x, 3.3, -14.5, h); for (const x of [-19, -9]) ampoule(x, 3.1, -18.9, h);
    // fond : salle des coffres à l'ouest, bureau du directeur à l'est
    const zc = -20.8, zd = -20.5, xm = -14.1;
    cloison('z', zc, zd, x0 + E, x1 - E, h, [[-19.6, -18, 0, 2.5], [-9, -7.4, 0, 2.5]], S, I);
    cloison('x', xm, xm + 0.28, z0 + E, zc - 0.012, h, [], S, I);
    for (const [a, c] of [[-19.6, -18], [-9, -7.4]]) { for (const x of [a - 0.1, c]) bx(et, peint('#4a4e50', 0.3, 0.4, 0.7), x, x + 0.1, SOL, SOL + 2.5, zc - 0.03, zd + 0.03); bx(et, peint('#4a4e50', 0.3, 0.4, 0.7), a - 0.1, c + 0.1, SOL + 2.38, SOL + 2.52, zc - 0.03, zd + 0.03); }
    panneau(7, -18.8, 2.95, zd + 0.06, 0, 2.6); panneau(8, -8.2, 2.9, zd + 0.06, 0, 2);
    // porte blindée ronde, rabattue contre la cloison
    { const x = -16.75, y = SOL + 1.22; et.style(peint('#7a8084', 0.3, 0.32, 0.85)).cylindre(V(x, y, zd + 0.02), V(x, y, zd + 0.3), 1.18, 1.18, 36); et.style(peint('#5a6064', 0.3, 0.35, 0.8)).cylindre(V(x, y, zd + 0.3), V(x, y, zd + 0.38), 0.94, 0.94, 36);
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; et.style(INOX()).cylindre(V(x + Math.cos(a) * 1.06, y + Math.sin(a) * 1.06, zd + 0.3), V(x + Math.cos(a) * 1.06, y + Math.sin(a) * 1.06, zd + 0.35), 0.05, 0.05, 8); }
      et.style(INOX()).entrer(x, y, zd + 0.46).geo(new THREE.TorusGeometry(0.42, 0.035, 8, 28)).sortir(); for (let i = 0; i < 4; i++) et.style(INOX()).boite(0.88, 0.05, 0.05, { x, y, z: zd + 0.44, rz: i * PI / 4, ch: 0.008 }); solide(x - 1.18, x + 1.18, zd, zd + 0.46, SOL + 2.4);
      bx(et, peint('#4a4e50', 0.3, 0.4, 0.7), -18, -17.75, SOL + 0.3, SOL + 2.1, zd, zd + 0.14); }
    // casiers : deux parois de petites portes, quelques tiroirs arrachés
    const casiers = (axe, fond, a0, a1, sg) => { const nb = Math.round((a1 - a0) / 0.42), w = (a1 - a0) / nb, B = (d0, d1, p, q) => axe === 'z' ? [p, q, Math.min(fond + sg * d0, fond + sg * d1), Math.max(fond + sg * d0, fond + sg * d1)] : [Math.min(fond + sg * d0, fond + sg * d1), Math.max(fond + sg * d0, fond + sg * d1), p, q];
      { const [u0, u1, w0, w1] = B(0, 0.34, a0, a1); bx(et, peint('#3c4246', 0.3, 0.4, 0.6), u0, u1, SOL, SOL + 2.2, w0, w1, true); }
      for (let i = 0; i < nb; i++) for (let j = 0; j < 6; j++) { const p = a0 + i * w, y = SOL + 0.14 + j * 0.34, ouvert = r() < 0.13, [u0, u1, w0, w1] = B(0.34, ouvert ? 0.5 : 0.357, p + 0.025, p + w - 0.025); bx(et, peint(ouvert ? '#5a5e60' : '#9aa0a0', 0.25, 0.3, 0.8), u0, u1, y + 0.02, ouvert ? y + 0.16 : y + 0.3, w0, w1, false, 0.006); if (!ouvert) { const [k0, k1, l0, l1] = B(0.357, 0.375, p + w / 2 - 0.03, p + w / 2 + 0.03); bx(et, peint('#b89a58', 0.2, 0.3, 0.8), k0, k1, y + 0.13, y + 0.19, l0, l1, false, 0); } } };
    casiers('z', z0 + E, x0 + E + 0.4, xm - 0.2, 1); casiers('x', x0 + E, z0 + E + 0.4, zc - 0.5, 1);
    table(-19, -23.4, 2.2, 0.8, 0.85, '#3a3430'); liasses(-19.5, -23.4, SOL + 0.85, 9, 0.5, 0.45); liasses(-18.4, -23.4, SOL + 0.85, 7, 0.4, 0.45);
    for (const [x, z] of [[-15.1, -24.6], [-15.1, -23.5]]) { caisse(x, z, 0.8, 0.5, 0.8); for (let i = 0; i < 6; i++) et.style(peint('#d0a838', 0.05, 0.28, 0.9)).boite(0.24, 0.07, 0.11, { x: x - 0.14 + (i % 2) * 0.27 + r.pm(0.02), y: SOL + 0.585 + (i / 2 | 0) * 0.07, z: z + r.pm(0.03), ry: r.pm(0.15), ch: 0.012 }); }
    n.style(toile('#8a7a58')).entrer(-22.6, SOL, -21.5).tour([[0, 0], [0.24, 0.02], [0.28, 0.2], [0.2, 0.42], [0.06, 0.5], [0.09, 0.58], [0, 0.57]], 12).sortir(); liasses(-22.1, -21.7, SOL, 5, 0.4, 0.4);
    ampoule(-19, 3.1, -23.3, h);
    loot(-19.55, -23.2, 'argent', SOL + 0.85, 60); loot(-18.4, -23.2, 'argent', SOL + 0.85, 45); loot(-22, -21.6, 'argent', SOL, 30); loot(-16, -24.1, 'argent', SOL, 25);
    // bureau : table du directeur, sièges, classeurs, bibliothèque, coffre personnel
    table(-9.4, -23.6, 1.8, 0.85, 0.76, '#4a2e1c'); bx(b, bois('#4a2e1c', 0.7), -10.25, -8.55, SOL + 0.2, SOL + 0.7, -23.2, -23.16); chaise(-9.4, -24.5, 0); chaise(-10, -22.55, PI - 0.3); chaise(-8.6, -22.6, PI + 0.25);
    bx(et, peint('#2a4a38', 0.2), -10.15, -9.95, SOL + 0.76, SOL + 0.79, -23.85, -23.65); bx(et, peint('#b89a58', 0.2, 0.3, 0.8), -10.06, -10.04, SOL + 0.79, SOL + 1.05, -23.76, -23.74); lu.style(lueur('#a8ffb0', 1.4)).boite(0.26, 0.06, 0.12, { x: -10.05, y: SOL + 1.08, z: -23.75, ch: 0.02 });
    for (let i = 0; i < 4; i++) { const z = -25.4 + i * 0.52; bx(et, peint('#7c8074', 0.3), -4.84, -4.26, SOL, SOL + 1.35, z, z + 0.5, true); for (let j = 0; j < 3; j++) bx(et, INOX(), -4.87, -4.84, SOL + 0.28 + j * 0.44, SOL + 0.31 + j * 0.44, z + 0.14, z + 0.36); }
    meuble('wooden_bookshelf_worn', -12, -25.47, 0, [0.69, 0.29, 2.06]); pot(-13.35, -21.4); pot(-5, -21.4);
    bx(et, peint('#2a3026', 0.25, 0.4, 0.5), -7.3, -6.5, SOL, SOL + 0.85, -25.74, -25.1, true); et.style(INOX()).cylindre(V(-6.9, SOL + 0.46, -25.1), V(-6.9, SOL + 0.46, -25.05), 0.12, 0.12, 14);
    bx(n, toile('#6a1c22'), -11.2, -7.6, SOL, SOL + 0.008, -24.8, -22, false, 0); ampoule(-9.4, 3.1, -23, h);
    loot(-8.85, -23.4, 'cle', SOL + 0.76); loot(-9.6, -23.35, 'argent', SOL + 0.76, 15); loot(-6.9, -25.3, 'munitions', SOL + 0.85, 2); loot(-12.9, -23, 'batterie'); loot(-19.75, -14.6, 'bandage', SOL + 1.07);
    loot(-21.2, -16.9, 'argent', SOL + 1.1, 20); loot(-10.4, -16.9, 'argent', SOL + 1.1, 12); loot(-15.4, -18.05, 'munitions', SOL + 0.76);
    emprises.push([x0 - 0.3, x1 + 0.3, z1, z1 + 0.6]);
  }

  // ------------------------------------------------------------ Fast-food « Burger Express »
  {
    const x0 = -45, x1 = -27, z0 = -25, z1 = -12, h = 3.5;
    const P = mac([1.18, 1.02, 0.80], { eca: 0.25 }), R = mac([1.3, 0.42, 0.32], { eca: 0.3 });
    salle({ x0, x1, z0, z1, h, ext: P, int: '#d8c9a4', sol: ['damier', '#c8beaa'], ouv: { s: [[-44.2, -37.4, 'vitrine'], [-35.9, -34.1, 'porte'], [-32.6, -27.8, 'vitrine']], o: [[-17, -14.2, 'vitrine']], e: [[-17, -14.2, 'vitrine']], n: [[-31.9, -30.4, 'porte']] }, cadre: '#8a8e88', battant: '#a8241a' });
    toitPlat(x0, x1, z0, z1, h, R, '#e8b830');
    for (const [a, c] of [[x0 - 0.02, -35.96], [-34.04, x1 + 0.02]]) for (const [y, col] of [[0.34, '#b01c14'], [0.52, '#e8b830']]) bx(et, peint(col, 0.2), a, c, y, y + 0.12, z1 - 0.01, z1 + 0.03);
    // enseigne lumineuse et hamburger géant sur le toit
    panneau(2, -34.4, h + 1.45, z1 - 0.3, 0, 9.6, { lumiere: 0.8 }); for (const x of [-38, -30.8]) bx(et, peint('#3a3a36', 0.4), x - 0.06, x + 0.06, h + 0.24, h + 0.9, z1 - 0.44, z1 - 0.36);
    { const x = -42.4, z = -13.6, y = h + 1.0; cyl(et, peint('#5a5c58', 0.4), x, h + 0.2, z, 0.14, 0.85);
      const couche = (c, prof, dy) => { n.style(toile(c)).entrer(x, y + dy, z).tour(prof, 24).sortir(); };
      couche('#c8842c', [[0, 0], [0.95, 0], [1.12, 0.14], [1.08, 0.34], [0, 0.34]], 0); couche('#3a7a24', [[0, 0], [1.22, 0.02], [1.2, 0.08], [0, 0.1]], 0.34); couche('#4a2010', [[0, 0], [1.1, 0], [1.18, 0.14], [1.08, 0.28], [0, 0.28]], 0.43); n.style(toile('#e8b020')).boite(1.75, 0.07, 1.75, { x, y: y + 0.74, z, ry: 0.4, ch: 0.02 }); couche('#a8241a', [[0, 0], [1.08, 0], [1.08, 0.1], [0, 0.1]], 0.76); couche('#d09034', [[0, 0], [1.14, 0], [1.08, 0.3], [0.84, 0.56], [0.46, 0.72], [0, 0.78]], 0.86);
      for (let i = 0; i < 40; i++) { const a = r() * 6.28, d = r.entre(0.1, 0.8); n.style(toile('#f4e4b0')).boite(0.08, 0.035, 0.05, { x: x + Math.cos(a) * d, y: y + 0.86 + (d < 0.46 ? 0.78 - d * 0.13 : 0.72 - (d - 0.46) * 0.42), z: z + Math.sin(a) * d, ry: a, ch: 0.012 }); } }
    // comptoir, caisses, présentoir chauffant et menus suspendus ; la cuisine s'ouvre à l'est
    const za = -18.8, zb = -18.1, fin = -30.4;
    comptoir(x0 + E, fin, za, zb, '#a8241a', '#c8ccc4');
    for (let x = x0 + 0.9; x < fin - 0.5; x += 0.9) bx(et, peint('#e8b830', 0.2), x, x + 0.4, SOL + 0.2, SOL + 0.86, zb, zb + 0.012);
    for (const x of [-42.6, -38.4, -34.2]) meuble('CashRegister_01', x, -18.45, 0, undefined, { y: SOL + 1.05, e: 0.8 });
    for (const x of [-41, -36.6, -32.4]) { bx(et, peint('#6a6e68', 0.25), x - 0.35, x + 0.35, SOL + 1.05, SOL + 1.07, -18.65, -18.2); for (let i = 0; i < 3; i++) bx(n, toile(r.choix(['#c8962c', '#b01c14', '#d8d0bc'])), x - 0.3 + i * 0.21, x - 0.12 + i * 0.21, SOL + 1.07, SOL + 1.07 + r.entre(0.08, 0.17), -18.55, -18.35); }
    for (const [i, x] of [[9, -41.6], [11, -37.4], [10, -33.2]]) { panneau(i, x, 2.82, -18.3, 0, 3.6, { lumiere: 0.5 }); for (const d of [-1.5, 1.5]) bx(et, NOIR(), x + d - 0.008, x + d + 0.008, 3.05, h, -18.34, -18.32); }
    panneau(13, -38.4, SOL + 0.62, zb + 0.07, 0, 2.4);
    // bornes de commande
    for (const x of [-38.6, -32.6]) { bx(et, peint('#a8241a', 0.15), x - 0.28, x + 0.28, SOL, SOL + 1.75, -16.1, -15.85, true); bx(lu, lueur(r.choix(['#ffd890', '#a8e0ff']), 0.8), x - 0.21, x + 0.21, SOL + 0.95, SOL + 1.6, -15.85, -15.84); }
    // cuisine : fourneaux, plaque, friteuses, hotte, chambre froide, plan de travail, étagères
    for (const x of [-42.3, -41.6, -40.9]) { bx(et, INOX(), x - 0.33, x + 0.33, SOL, SOL + 0.9, z0 + E, -24.1, true); bx(et, NOIR(), x - 0.28, x + 0.28, SOL + 0.9, SOL + 0.92, -24.7, -24.15); bx(et, NOIR(), x - 0.24, x + 0.24, SOL + 0.2, SOL + 0.65, -24.1, -24.085); for (const d of [-0.14, 0.14]) for (const e of [-0.14, 0.14]) cyl(et, peint('#3a3a36', 0.3, 0.5, 0.6), x + d, SOL + 0.92, -24.42 + e, 0.09, 0.025, 10); }
    bx(et, INOX(), -40.4, -38.6, SOL, SOL + 0.88, z0 + E, -24.1, true); bx(et, NOIR(), -40.3, -38.7, SOL + 0.88, SOL + 0.9, -24.68, -24.2); for (let i = 0; i < 5; i++) cyl(n, toile('#4a2010'), -40.05 + i * 0.3, SOL + 0.9, -24.42 + r.pm(0.15), 0.09, 0.035, 10);
    for (const x of [-38, -37.1]) { bx(et, INOX(), x - 0.42, x + 0.42, SOL, SOL + 0.95, z0 + E, -24.1, true); bx(et, peint('#a87818', 0.1, 0.15, 0.5), x - 0.3, x + 0.3, SOL + 0.95, SOL + 0.955, -24.65, -24.25); et.style(NOIR()).tube([V(x - 0.15, SOL + 0.96, -24.45), V(x - 0.15, SOL + 1.15, -24.2), V(x + 0.15, SOL + 1.15, -24.2), V(x + 0.15, SOL + 0.96, -24.45)], 0.016, { seg: 5, pas: 0.08 }); }
    bx(et, INOX(), -42.7, -36.6, 2.15, 2.5, z0 + E, -23.95); bx(et, INOX(), -40, -39.4, 2.5, h, z0 + E, -24.4);
    for (const x of [-35.8, -34.7]) { bx(et, peint('#d8dcd4', 0.25, 0.3, 0.4), x - 0.5, x + 0.5, SOL, SOL + 2.05, z0 + E, -24.05, true); bx(et, INOX(), x + 0.28, x + 0.33, SOL + 0.8, SOL + 1.6, -24.05, -24.0); }
    table(-38.6, -21.6, 3, 0.9, 0.9, '#c0c4bc'); for (let i = 0; i < 4; i++) bx(b, bois('#c89858', 0.5), -39.7, -39.25, SOL + 0.9 + i * 0.025, SOL + 0.92 + i * 0.025, -21.9, -21.45); meuble('pot_enamel_01', -37.6, -21.7, 1, undefined, { y: SOL + 0.9 });
    meuble('worn_metal_rack', -44.4, -22.9, PI / 2, [0.31, 0.47, 1.9]); meuble('worn_metal_rack', -44.4, -20.9, PI / 2, [0.31, 0.47, 1.9]); caisse(-43.9, -24.2, 0.7, 0.5, 0.7); caisse(-43.9, -24.2, 0.5, 0.35, 0.5, SOL + 0.5); meuble('Barrel_02', -33.4, -24.3, 1, [0.28, 0.28, 0.88]);
    bx(et, INOX(), -28.1, -27.24, SOL, SOL + 0.9, -23.4, -21.6, true); bx(et, NOIR(), -27.95, -27.39, SOL + 0.9, SOL + 0.905, -23.2, -22.5); meuble('korean_fire_extinguisher_01', -29.9, -24.55, 0);
    panneau(15, -28.7, 2.6, -18.45, 0, 2.2); for (const d of [-0.9, 0.9]) bx(et, NOIR(), -28.7 + d - 0.008, -28.7 + d + 0.008, 2.72, h, -18.49, -18.47);
    for (const x of [-41, -34.5]) ampoule(x, 2.75, -22, h); ampoule(-29, 2.75, -22.5, h);
    // salle : banquettes le long des vitrines, deux tables, poubelle à plateaux
    const banquette = x => { table(x, -13.45, 0.66, 1.0, 0.76, '#d8d0bc'); for (const s of [-1, 1]) { const u = x + s * 0.72; bx(n, toile('#a8241a'), u - 0.23, u + 0.23, SOL + 0.3, SOL + 0.48, -14.05, -12.75, false, 0.05); bx(n, toile('#a8241a'), u + s * 0.17 - 0.07, u + s * 0.17 + 0.07, SOL + 0.46, SOL + 1.15, -14.05, -12.75, false, 0.05); bx(et, peint('#3a3a36', 0.4), u - 0.2, u + 0.2, SOL, SOL + 0.3, -14, -12.8); solide(u - 0.25, u + 0.25, -14.05, -12.75, SOL + 1.1); } };
    for (const x of [-43.5, -41.1, -38.7, -31.5, -29]) banquette(x);
    for (const [x, z] of [[-42, -16], [-30, -16]]) { table(x, z, 0.8, 0.8, 0.76, '#d8d0bc'); chaise(x - 0.72, z, PI / 2); chaise(x + 0.72, z, -PI / 2); }
    bx(b, bois('#a8241a'), -34.2 + 0.9, -34.2 + 1.5, SOL, SOL + 1.15, -13.0, -12.4, true); bx(et, NOIR(), -33.15, -32.85, SOL + 0.82, SOL + 1.02, -13.015, -13.0);
    for (let i = 0; i < 22; i++) n.style(toile(r.choix(['#d8d0bc', '#b01c14', '#c8962c']))).boite(0.14, 0.012, 0.11, { x: r.entre(-43, -30), y: SOL + 0.008, z: r.entre(-17.8, -14.5), ry: r() * 6, ch: 0 });
    for (const x of [-41.5, -35, -29.5]) ampoule(x, 2.75, -15.4, h);
    loot(-39.9, -18.4, 'argent', SOL + 1.05, 14); loot(-35.2, -18.35, 'eau', SOL + 1.05, 2); loot(-38.2, -21.35, 'conserve', SOL + 0.9, 2); loot(-43.9, -23.6, 'munitions', SOL, 2);
    loot(-27.7, -22, 'bandage', SOL + 0.9); loot(-33.5, -23.5, 'essence'); loot(-31.5, -13.45, 'eau', SOL + 0.76); loot(-41.1, -13.3, 'conserve', SOL + 0.76);
  }

  // ------------------------------------------------------------ Pizzeria « Da Marco »
  {
    const x0 = -62, x1 = -48, z0 = -24, z1 = -12, h = 3.6;
    const P = mac([1.25, 0.82, 0.52], { eca: 0.45 }), Br = mac([1.35, 0.8, 0.6], { couche: BRIQUE, eca: 0.3 }), brique = sty('enduit', '#9a4a2c', { sale: 0.8, e: 0.4 }).style;
    salle({ x0, x1, z0, z1, h, ext: P, int: '#d4b886', sol: ['parquet', '#7a5234'], ouv: { s: [[-60.6, -56.2, 'vitrine'], [-54.4, -52.6, 'porte'], [-51, -48.8, 'vitrine']], e: [[-17, -15, 'fenetre']], o: [[-17, -15, 'fenetre']], n: [[-51.2, -49.7, 'porte']] }, cadre: '#1e4a2c', battant: '#7a1a12' });
    toitPente(x0, x1, z0, z1, h, 5.7, P);
    // stores aux trois couleurs, grande enseigne sur le toit
    for (const [a, c] of [[-60.8, -56], [-51.2, -48.6]]) n.nappe([...Array(21)].map((_, i) => a + (c - a) * i / 20), [0, 0.33, 0.66, 1], (u, v) => V(u, 2.9 - v * 0.48 - 0.05 * Math.sin((u - a) / (c - a) * PI) * v, z1 + v * 0.95), { usure: (u, v) => [0, 0, null, [[0.05, 0.22, 0.09], [0.66, 0.62, 0.5], [0.5, 0.06, 0.04]][Math.floor((u - a) / 0.4) % 3].map(k => k * (0.75 + 0.3 * v))], uv: (u, v) => [u, v] });
    panneau(3, -53.5, 4.6, z1 - 0.35, 0, 8, { lumiere: 0.35 }); for (const x of [-56.5, -50.5]) bx(et, peint('#3a3a36', 0.4), x - 0.05, x + 0.05, 3.7, 4.1, z1 - 0.48, z1 - 0.42); panneau(12, -53.5, 3.07, z1 + 0.06, 0, 3.6);
    // comptoir, caisse, cartons, ardoises
    const za = -19.4, zb = -18.7;
    comptoir(-57.4, -50.6, za, zb, '#5a2a18', '#d0c8b4');
    for (let x = -57; x < -51; x += 0.55) bx(b, bois('#3a1a0e', 0.7), x, x + 0.4, SOL + 0.12, SOL + 0.9, zb, zb + 0.015);
    meuble('CashRegister_01', -51.5, -19.05, -0.1, undefined, { y: SOL + 1.05, e: 0.8 });
    const carton = (x, z, y, nb) => { for (let i = 0; i < nb; i++) { const ry = r.pm(0.18); n.style(toile('#b89868')).boite(0.46, 0.06, 0.46, { x, y: y + 0.03 + i * 0.062, z, ry, ch: 0.008 }); n.style(toile('#a8241a')).boite(0.2, 0.004, 0.2, { x, y: y + 0.062 + i * 0.062, z, ry, ch: 0 }); } };
    carton(-56.8, -19.05, SOL + 1.05, 6); carton(-56.2, -19.1, SOL + 1.05, 3);
    for (const [i, x] of [[14, -55.6], [12, -52.4]]) { panneau(i, x, 2.85, -19, 0, 2.9); for (const d of [-1.2, 1.2]) bx(et, NOIR(), x + d - 0.008, x + d + 0.008, 3.03, h - 0.1, -19.04, -19.02); }
    meuble('wine_bottles_01', -53.9, -19.05, 0.15, undefined, { y: SOL + 1.05, recentre: true });
    // four à bois : massif de briques, voûte, gueule rougeoyante, conduit
    { const cx = -59.9, cz = -22.35;
      bloc(cx - 1.35, cx + 1.35, 0, SOL + 0.95, z0 + E, -20.95, Br);
      de.style(brique).entrer(cx, SOL + 0.95, cz).tour([[1.16, 0], [1.13, 0.34], [0.94, 0.72], [0.58, 0.98], [0.14, 1.09], [0, 1.1]], 20).sortir(); solide(cx - 1.16, cx + 1.16, z0 + E, -21.15, SOL + 2.05);
      bx(de, brique, cx - 0.62, cx + 0.62, SOL + 0.95, SOL + 1.62, -21.5, -21.05); bx(et, peint('#0a0806', 0, 0.9, 0), cx - 0.44, cx + 0.44, SOL + 0.98, SOL + 1.42, -21.05, -21.04);
      for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; bx(de, sty('enduit', i % 2 ? '#b8623a' : '#8a3a22', { sale: 0.7 }).style, cx + Math.cos(a) * 0.53 - 0.08, cx + Math.cos(a) * 0.53 + 0.08, SOL + 1.12 + Math.sin(a) * 0.4, SOL + 1.28 + Math.sin(a) * 0.4, -21.06, -20.99); }
      for (let i = 0; i < 9; i++) lu.style(lueur(r.choix(['#ff6a10', '#ffb030', '#d83008']), r.entre(1.5, 4))).boite(r.entre(0.06, 0.14), r.entre(0.05, 0.16), 0.01, { x: cx + r.pm(0.32), y: SOL + 1.04 + r() * 0.06, z: -21.035, ch: 0.004 });
      bx(de, sty('dalle', '#b0a48c', { sale: 0.8 }).style, cx - 1.38, cx + 1.38, SOL + 0.95, SOL + 1.0, -21.2, -20.88);
      bloc(cx - 0.3, cx + 0.3, SOL + 1.9, 6.5, -23.3, -22.7, Br, false); bx(et, peint('#2c2620', 0.6), cx - 0.4, cx + 0.4, 6.5, 6.6, -23.4, -22.6);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4 - j % 2; i++) b.style(bois(null)).cylindre(V(-58.25 + i * 0.22 + (j % 2) * 0.11, SOL + 0.1 + j * 0.19, -23.7), V(-58.25 + i * 0.22 + (j % 2) * 0.11, SOL + 0.1 + j * 0.19, -23.05), 0.1, 0.095, 8); solide(-58.4, -57.45, z0 + E, -23, SOL + 0.8);
      b.style(bois(null)).barre(V(-58.35, SOL, -20.9), V(-58.75, SOL + 2.0, -21.5), 0.045, 0.045); bx(et, INOX(), -58.55, -58.15, SOL + 0.005, SOL + 0.025, -20.95, -20.6); }
    // cuisine : pétrin, plan de marbre, étagères, frigo, sacs de farine
    table(-54.6, -21.9, 2.4, 0.9, 0.9, '#d8d4c8');
    for (let i = 0; i < 5; i++) n.style(toile('#e4d4a8')).entrer(-55.5 + i * 0.24, SOL + 0.9, -22.1).tour([[0, 0], [0.09, 0.01], [0.08, 0.06], [0, 0.09]], 10).sortir();
    n.style(toile('#c89848')).entrer(-54, SOL + 0.9, -21.85).tour([[0, 0], [0.26, 0.005], [0.25, 0.03], [0, 0.025]], 18).sortir(); for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 0.18; n.style(toile(r.choix(['#a81c10', '#a81c10', '#e8dcb0', '#2a5a1a']))).boite(0.06, 0.01, 0.06, { x: -54 + Math.cos(a) * d, y: SOL + 0.932, z: -21.85 + Math.sin(a) * d, ry: a, ch: 0.003 }); }
    for (const y of [1.45, 1.95]) { bx(b, bois('#5a3a22'), -57.2, -52, y, y + 0.04, z0 + E, z0 + E + 0.28); for (let x = -57; x < -52.2; x += r.entre(0.16, 0.34)) if (r() < 0.7) { const c = r.choix(['#a8241a', '#c8b070', '#3a5a34', '#a8a294']); cyl(et, peint(c, 0.2, 0.35, 0.4), x, y + 0.04, z0 + E + 0.14, 0.055, r.entre(0.12, 0.24), 8); } }
    for (const [x, z] of [[-52.6, -23.35], [-52, -23.4], [-52.3, -22.95]]) n.style(toile('#c8bc98')).entrer(x, SOL, z).tour([[0, 0], [0.26, 0.03], [0.29, 0.28], [0.2, 0.52], [0, 0.6]], 10).sortir(); solide(-52.9, -51.7, z0 + E, -22.7, SOL + 0.6);
    bx(et, peint('#d8dcd4', 0.3, 0.3, 0.4), -49.05, -48.24, SOL, SOL + 1.95, -23.76, -23.0, true); bx(et, INOX(), -48.97, -48.92, SOL + 0.8, SOL + 1.5, -23.0, -22.95);
    caisse(-48.7, -20.6, 0.8, 0.9, 0.9); meuble('wooden_crate_02', -61.1, -19.4, 0, [0.28, 0.6, 0.46]);
    // salle : nappes à carreaux, chaises, porte-bouteilles, plantes
    const couvert = (x, z) => { table(x, z, 0.9, 0.9, 0.76, '#5a3a22'); bx(n, toile('#a8241a'), x - 0.48, x + 0.48, SOL + 0.758, SOL + 0.766, z - 0.48, z + 0.48, false, 0); for (const i of [-0.3, 0, 0.3]) { bx(n, toile('#e8e0d0'), x + i - 0.05, x + i + 0.05, SOL + 0.766, SOL + 0.768, z - 0.48, z + 0.48, false, 0); bx(n, toile('#e8e0d0'), x - 0.48, x + 0.48, SOL + 0.767, SOL + 0.769, z + i - 0.05, z + i + 0.05, false, 0); } chaise(x - 0.74, z, PI / 2 + r.pm(0.2)); chaise(x + 0.74, z, -PI / 2 + r.pm(0.2)); if (r() < 0.75) meuble('wine_bottles_01', x + r.pm(0.06), z - 0.22, r.pm(0.25), undefined, { y: SOL + 0.77, recentre: true }); cyl(et, peint('#e8e4d8', 0.1, 0.2, 0.2), x + 0.15, SOL + 0.77, z + 0.18, 0.13, 0.012, 16); };
    for (const [x, z] of [[-59.9, -14], [-56.6, -14], [-58.2, -16.6], [-50.2, -14], [-50.2, -17]]) couvert(x, z);
    meuble('Barrel_01', -61.3, -12.75, 0.3, [0.3, 0.3, 0.9]); pot(-55.1, -12.65); pot(-51.9, -12.65);
    for (const x of [-59, -55, -50.5]) ampoule(x, 2.7, -15, h - 0.1); for (const x of [-57, -51.5]) ampoule(x, 2.7, -21.3, h - 0.1);
    loot(-52.7, -19.05, 'argent', SOL + 1.05, 9); loot(-55.3, -19.05, 'cle', SOL + 1.05); loot(-54.8, -21.6, 'conserve', SOL + 0.9, 2); loot(-56.35, -14, 'eau', SOL + 0.78, 2);
    loot(-57.5, -20.6, 'bandage'); loot(-48.75, -20.5, 'munitions', SOL + 0.9, 2); loot(-48.9, -22.3, 'conserve');
  }

  // ------------------------------------------------------------ arrière-cour, ruelles et mur de fond
  for (let x = -62.2; x < -2.9;) { const l = Math.min(-2.8 - x, r.entre(5, 11)), h = r.entre(2.3, 3.3), s = mac(r.choix([[1.35, 0.9, 0.7], [1.05, 1.0, 0.9], [1.1, 0.8, 0.68]]), { couche: r() < 0.6 ? BRIQUE : PLATRE, eca: 0.6 }); bloc(x, x + l, 0, h, -37.5, -37.2, s); bloc(x - 0.05, x + 0.35, 0, h + 0.25, -37.58, -37.12, s, false); x += l; }
  for (const [x, z] of [[-57, -36.3], [-34, -36.3], [-18, -36.3]]) { bx(et, peint('#2c5a3a', 0.45), x - 0.9, x + 0.9, TROTTOIR + 0.12, 1.25, z - 0.55, z + 0.55, true); bx(et, peint('#1c3a26', 0.4), x - 0.95, x + 0.95, 1.25, 1.33, z - 0.6, z + 0.6); for (const i of [-0.7, 0.7]) cyl(et, NOIR(), x + i, TROTTOIR, z + 0.4, 0.09, 0.14, 8); }
  for (const [x, z] of [[-55.6, -36], [-54.9, -36.5], [-32.4, -35.9], [-16.4, -36.4], [-16, -35.6], [-46, -28]]) pose('trashbag', x, z, r() * 6, { y: TROTTOIR });
  for (const [x, z] of [[-44, -36], [-43.3, -36.2], [-7, -33]]) { pose(r() < 0.5 ? 'Barrel_01' : 'Barrel_02', x, z, r() * 6, { y: TROTTOIR, teinte: '#a08a78' }); solide(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 1.05); }
  for (const [x, z] of [[-26, -35], [-9, -36.4]]) { caisse(x, z, 1.1, 0.7, 1.1); }
  loot(-26, -35, 'batterie', SOL + 0.7); loot(-43.8, -35.2, 'essence', TROTTOIR);

  // ---- maillages
  g.add(m.maillage(F, 'commerces'));
  for (const [l, mat, nom] of [[de, M.deco, 'commerces-sols'], [lu, M.lueur, 'commerces-lueurs'], [aff, M.affiche(planche()), 'commerces-enseignes'], [vit, M.vitre, 'commerces-vitres']]) if (l.nb) { const q = l.maillage(mat, nom); q.castShadow = false; if (nom === 'commerces-vitres') q.renderOrder = 6; g.add(q); }
  return { butin, emprises, entrees };
}
