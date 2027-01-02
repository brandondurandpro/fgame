// Le Ranch Rouge, la ferme à l’est du lotissement : la grande maison de la famille, la grange, le silo, l’éolienne, les enclos, le champ et les bêtes.
// L’enclos, le chemin et l’emprise des bâtiments sont dans relief.js. La maison se décrit dans son repère : a le long de la façade (vers l’est), b en profondeur (vers le nord).
import * as THREE from 'three';
import { V, Lot, hasard, teinte } from './outils.js';
import { VILLE, RANCH, CHEMIN, LOGIS, GRANGE } from './relief.js';
import { sty } from './immeuble.js';
import { Murs } from './ville.js';
import { equiper } from './matieres.js';
import { CACHETTES } from './registre.js';
import { batisAnciens } from './lotissement.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
await MeshoptSimplifier.ready;
import { planche } from './ranch-images.js';

const PI = Math.PI, F = 0.22, EP = 0.22, HAUT = 3.0, PLATRE = 0, BRIQUE = 2, BETON = 3;
const croise = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const ROUGE = '#a8251c', ROUGE2 = '#8c1c16', BLANC = '#e8e2d2', SOMBRE = '#4a3220', MIEL = '#9a6a38';
/** Ce qui reste nu si le joueur y avait déjà bâti. */
const PARTS = { logis: { x0: 107.5, x1: 126.5, z0: -23, z1: -7 }, grange: { x0: 128.5, x1: 140.5, z0: -7.5, z1: 7.5 }, silo: { x0: 133, x1: 141.5, z0: -22, z1: -10 }, potager: { x0: 96.5, x1: 107, z0: -23.5, z1: -12 }, poulailler: { x0: 98.5, x1: 105, z0: -8, z1: -1.8 }, enclos: { x0: 97.5, x1: 122.5, z0: 6.5, z1: 22.5 }, champ: { x0: 124, x1: 141.5, z0: 9, z1: 22.5 } };

/** Découpe un pan [u0, u1] × [y0, y1] percé de trous [u0, u1, y0, y1] en rectangles pleins. */
function decoupe(u0, u1, y0, y1, trous) {
  const out = [], U = [...new Set([u0, u1, ...trous.flatMap(q => [q[0], q[1]])])].filter(v => v >= u0 && v <= u1).sort((p, q) => p - q), Y = [...new Set([y0, y1, ...trous.flatMap(q => [q[2], q[3]])])].filter(v => v >= y0 && v <= y1).sort((p, q) => p - q);
  for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < Y.length - 1;) {
    const plein = k => { const p = (U[i] + U[i + 1]) / 2, q = (Y[k] + Y[k + 1]) / 2; return !trous.some(t => p > t[0] && p < t[1] && q > t[2] && q < t[3]); }; if (!plein(j)) { j++; continue; } let e = j + 1; while (e < Y.length - 1 && plein(e)) e++;
    out.push([U[i], U[i + 1], Y[j], Y[e]]); j = e;
  }
  return out;
}

/**
 * M : les matières ; A : les modèles scannés ; facade : la matière des murs maçonnés ; hauteur(x, z) : le sol ; sauve : la partie enregistrée ;
 * betes : { zebre, vache, mouton } sculptées dans un worker (les chevaux sont des zèbres qu’on a repeints).
 */
export function creerRanch({ M, A, facade, hauteur, sauve, betes }) {
  const r = hasard(4471), H = hauteur, groupe = new THREE.Group(); groupe.name = 'ranch';
  const blocs = [], gardes = [], tabliers = [], planchers = [], obstacles = [], butin = [], morts = [], entrees = [], portes = [], emprises = [], lampes = [];
  const memo = sauve?.modules?.ranch, deja = memo ? memo.deja || [] : batisAnciens(sauve?.modules?.construction), vides = memo?.vides ?? Object.keys(PARTS).filter(k => deja.some(q => croise(PARTS[k], q)));
  const la = k => !vides.includes(k);
  const libre = (x0, x1, z0, z1) => !deja.some(q => croise({ x0, x1, z0, z1 }, q));

  // ---------------------------------------------------------------- styles
  /** Peint (couvre ≥ 0,7 : l’écaillage vient quand la couverture baisse) ou ciré : le bois nu, plus ou moins sombre selon la teinte demandée. */
  const bois = (c, couvre = 0.85) => {
    if (c && couvre >= 0.7) return { c: teinte(c), u: [couvre + 0.12, 0, r(), 0.6], l: [0, 0, 0, 0] };
    const n = c ? parseInt(c.slice(1), 16) : 0x8a6a48, clair = Math.max(0, Math.min(1, (((n >> 16) + (n >> 8 & 255) + (n & 255)) / 765 - 0.22) * 2.2));
    return { c: [1, 1, 1], u: [0, 0, clair * 0.8 + r() * 0.2, 1 - clair * 0.8], l: [0, 0, 0, 0] };
  };
  const peint = (c, rouille = 0.1, rug = 0.5, met = 0.1) => ({ c: teinte(c), u: [rouille < 0.12 ? -1 : rouille, 0.08, r(), 0], l: [met, rug, 0.15, 0] }); // sous 0,12 : pas une tache de rouille
  const toile = c => ({ c: teinte(c), u: [0, 0, r(), 0], l: [0, 0, 0, 0] });
  const feu = (c, k = 5, vac = 0) => ({ c: teinte(c), u: [k, vac, r(), 0], l: [0, 0, 0, 0] });
  const deco = (k, c, o = {}) => sty(k, c, { sale: 0.25, ...o }).style;
  const mac = (c, couche = PLATRE, eca = 0.15) => ({ c, couche, graine: r(), casse: 0.15, rdc: 0, d: [0, 0, 0, eca] });

  // ---------------------------------------------------------------- lots : X le dehors, I la maison (de près), P les bibelots (de tout près)
  const lots = () => { const o = { bois: new Lot(), tole: new Lot(), tissu: new Lot(), deco: new Lot(), vitre: new Lot(), affiche: new Lot(), lueur: new Lot() }; for (const k in o) o[k].r = r; return o; };
  const X = lots(), I = lots(), P = lots(), murs = new Murs();
  const bx = (lot, s, x0, x1, y0, y1, z0, z1, ch = 0) => { lot.style(s).boite(x1 - x0, y1 - y0, z1 - z0, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, ch: Math.min(ch, (x1 - x0) / 4, (y1 - y0) / 4, (z1 - z0) / 4) }); };
  const solide = (L, x0, x1, z0, z1, y0, y1) => L.push({ x0, x1, y0, y1, z0, z1 });
  const rond = (x, z, k, h = 1.2) => obstacles.push({ x, z, r: k, y0: -0.5, y1: h });
  const tige = (lot, s, a, b, r0, r1 = r0, n = 6) => lot.style(s).cylindre(V(...a), V(...b), r0, r1, n);
  /** Cadre accroché : la case `c` de la planche d’images, tournée vers ry. */
  const cadre = (lots_, c, x, y, z, ry, w, h = w, moulure = SOMBRE) => {
    const banc = c >= 12, u0 = banc ? (c - 12) * 0.5 : (c % 4) / 4, u1 = u0 + (banc ? 0.5 : 0.25), v1 = banc ? 0.25 : 1 - (c >> 2) / 4, v0 = v1 - 0.25;
    const a = lots_.affiche.style({ c: [1, 1, 1], u: [0, 0, r(), 0], l: [0, 0, 0, 0] }).entrer(x, y, z, ry), N = V(0, 0, 1), q = [a.sommet(V(-w / 2, -h / 2, 0.022), N, u0, v0), a.sommet(V(w / 2, -h / 2, 0.022), N, u1, v0), a.sommet(V(w / 2, h / 2, 0.022), N, u1, v1), a.sommet(V(-w / 2, h / 2, 0.022), N, u0, v1)]; a.tri(q[0], q[1], q[2]); a.tri(q[0], q[2], q[3]); a.sortir();
    if (moulure) lots_.bois.style(bois(moulure, 0.7)).boite(w + 0.07, h + 0.07, 0.03, { x, y, z, ry, ch: 0 });
  };
  const vitre = (x0, z0, x1, z1, y0, y1) => { const vit = X.vitre, n = V(z1 - z0, 0, x0 - x1).normalize(), l = Math.hypot(x1 - x0, z1 - z0), a = r() * 7, q = [[x0, y0, z0, a, 0], [x1, y0, z1, a + l, 0], [x1, y1, z1, a + l, y1 - y0], [x0, y1, z0, a, y1 - y0]].map(([x, y, z, u, v]) => vit.sommet(V(x, y, z), n, u, v)); vit.tri(q[0], q[1], q[2]); vit.tri(q[0], q[2], q[3]); };
  /** Modèle scanné, posé dans la maison (chargé avec les accessoires, montré avec l’intérieur). */
  const modele = (nom, x, y, z, ry = 0, o = {}) => A.poser(nom, x, y, z, ry, { dehors: true, etage: 'ranch', mur: false, crasse: 0.2, ...o });
  const dehorsModele = (nom, x, y, z, ry = 0, o = {}) => A.poser(nom, x, y, z, ry, { dehors: true, mur: false, ...o });
  const loot = (x, y, z, objet, n = 1) => butin.push({ x, y, z, objet, n });
  /**
   * Un meuble en (x, z), l’avant tourné vers ry (0 : vers le sud) : b(lot, style, x0, x1, y0, y1, z0, z1) dessine dans son repère,
   * dur(x0, x1, z0, z1, h) l’arrête, pt(x, z) rend le point du monde.
   */
  const meuble = (x, z, ry = 0, y = F) => {
    const c = Math.cos(ry), s = Math.sin(ry), pt = (a, b) => [x + a * c + b * s, z - a * s + b * c];
    return {
      x, y, z, ry, pt,
      b(lot, st, x0, x1, y0, y1, z0, z1, ch = 0) { lot.entrer(x, y, z, ry); bx(lot, st, x0, x1, y0, y1, z0, z1, ch); lot.sortir(); return this; },
      dans(lot, f) { lot.entrer(x, y, z, ry); f(lot); lot.sortir(); return this; },
      dur(x0, x1, z0, z1, h, L = gardes) { const p = pt(x0, z0), q = pt(x1, z1); solide(L, Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1]), y - 0.3, y + h); return this; },
    };
  };
  /** Clôture de a à b : trois lisses peintes. */
  const cloture = (a, b, c = BLANC) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.3 || !libre(Math.min(a[0], b[0]) - 0.05, Math.max(a[0], b[0]) + 0.05, Math.min(a[1], b[1]) - 0.05, Math.max(a[1], b[1]) + 0.05)) return;
    const pt = t => [a[0] + dx * t, a[1] + dz * t], ry = Math.atan2(-dz, dx), n = Math.max(1, Math.round(l / 2)); obstacles.push({ a, b, r: 0.07, y0: -0.5, y1: 1.15 });
    for (let i = 0; i <= n; i++) { const [x, z] = pt(i / n), y = H(x, z); bx(X.bois, bois(c, 0.92), x - 0.06, x + 0.06, y - 0.1, y + 1.18, z - 0.06, z + 0.06); }
    for (let i = 0; i < n; i++) { const [x, z] = pt((i + 0.5) / n), y = H(x, z); for (const h of [0.38, 0.70, 1.02]) X.bois.style(bois(c, r.entre(0.78, 1.0))).boite(l / n, 0.11, 0.035, { x, y: y + h + r.pm(0.01), z, ry, rz: r.pm(0.008), ch: 0 }); }
  };

  // ================================================================ la maison
  const X0 = LOGIS.x, Z0 = LOGIS.z, W = LOGIS.w, D = LOGIS.d, HM = F + HAUT + 0.15, mi = D / 2, PENTE = 0.46, montee = mi * PENTE;
  /** Rectangle [x0, x1, z0, z1] du rectangle (a, b) de la maison. */
  const R = (a0, a1, b0, b1) => [X0 + a0, X0 + a1, Z0 - b1, Z0 - b0];
  const boite = (lot, st, a0, a1, y0, y1, b0, b1, ch) => { const [x0, x1, z0, z1] = R(a0, a1, b0, b1); bx(lot, st, x0, x1, y0, y1, z0, z1, ch); };
  const dur = (L, a0, a1, b0, b1, y0, y1) => { const [x0, x1, z0, z1] = R(a0, a1, b0, b1); solide(L, x0, x1, z0, z1, y0, y1); };
  const W_ = a => X0 + a, Z_ = b => Z0 - b;

  function logis() {
    // ---- ouvertures : [u0, u1, y0, y1 au-dessus du plancher, genre]
    const porte = (u, l = 1.2) => [u, u + l, 0, 2.3, 'porte'], fen = (u, l = 1.5) => [u, u + l, 0.9, 2.25, 'fenetre'];
    const FACES = {
      S: [fen(1.1, 1.6), fen(3.6, 1.6), fen(6.6, 1.3), porte(8.6), fen(10.5, 1.4), fen(14.4, 1.8)],
      N: [fen(1.4, 1.6), fen(7.1, 1.6), porte(10.6, 1.1), fen(14.4, 1.8)],
      O: [fen(2.2, 1.8), fen(8.2, 1.6)],
      E: [fen(2.0, 1.8), fen(8.0, 1.8)],
    };
    const plan = { S: [0, W, (u0, u1, d0, d1) => [u0, u1, d0, d1]], N: [0, W, (u0, u1, d0, d1) => [u0, u1, D - d1, D - d0]], O: [EP, D - EP, (u0, u1, d0, d1) => [d0, d1, u0, u1]], E: [EP, D - EP, (u0, u1, d0, d1) => [W - d1, W - d0, u0, u1]] };
    const ext = mac([0.62, 0.12, 0.09]);
    for (const [nom, trous] of Object.entries(FACES)) {
      const [u0, u1, Af] = plan[nom];
      for (const [p, q, y0, y1] of decoupe(u0, u1, 0, HM - F, trous)) { const [x0, x1, z0, z1] = R(...Af(p, q, 0.02, EP)); murs.boite(x0, x1, F + y0, F + y1, z0, z1, ext, 'nseohb'); solide(blocs, x0, x1, z0, z1, y0 < 0.05 ? -1 : F + y0, F + y1); }
      // bardage : de larges planches rouges debout, sur tout le tour
      const L = nom === 'S' || nom === 'N' ? W : D, pas = 0.24;
      for (let u = 0; u < L - 0.01; u += pas) { const v = Math.min(L, u + pas); for (const [p, q, y0, y1] of decoupe(u, v, 0, HM - F, trous)) { const [x0, x1, z0, z1] = R(...planExt(nom, p + 0.006, q - 0.006, -0.022, 0.022)); bx(X.bois, bois(r() < 0.5 ? ROUGE : ROUGE2, 0.93), x0, x1, F + y0 - (y0 < 0.05 ? 0.2 : 0), F + y1, z0, z1); } }
      // encadrements blancs, appuis, volets, carreaux et rideaux
      for (const [p, q, y0, y1, genre] of trous) {
        const pc = (lot, st, a, b, h0, h1, d0, d1) => { const [x0, x1, z0, z1] = R(...planExt(nom, a, b, d0, d1)); bx(lot, st, x0, x1, F + h0, F + h1, z0, z1); };
        for (const a of [p - 0.08, q - 0.02]) pc(X.bois, bois(BLANC, 0.9), a, a + 0.1, y0, y1, -0.05, EP + 0.02);
        pc(X.bois, bois(BLANC, 0.9), p - 0.14, q + 0.14, y1 - 0.02, y1 + 0.14, -0.065, EP + 0.02);
        if (genre === 'porte') continue;
        pc(X.bois, bois(BLANC, 0.9), p - 0.14, q + 0.14, y0 - 0.09, y0 + 0.02, -0.11, EP + 0.08);
        pc(X.bois, bois(BLANC, 0.85), (p + q) / 2 - 0.025, (p + q) / 2 + 0.025, y0, y1, 0.07, 0.11); pc(X.bois, bois(BLANC, 0.85), p, q, y0 + 0.78, y0 + 0.82, 0.07, 0.11);
        const [x0, x1, z0, z1] = R(...planExt(nom, p, q, 0.09, 0.09)); vitre(x0, z0, x1, z1, F + y0, F + y1);
        // rideaux à carreaux, noués sur les côtés
        const tr = [rideauTeinte(nom, p)];
        for (const [a, b] of [[p + 0.02, p + 0.32], [q - 0.32, q - 0.02]]) { pc(I.tissu, toile(tr[0]), a, b, y0 + 0.55, y1 + 0.02, EP + 0.03, EP + 0.06); pc(I.tissu, toile(tr[0]), a + 0.06, b - 0.06, y0 - 0.05, y0 + 0.55, EP + 0.03, EP + 0.06); pc(I.tissu, toile('#c8a050'), a + 0.03, b - 0.03, y0 + 0.52, y0 + 0.58, EP + 0.02, EP + 0.07); }
        pc(I.bois, bois(SOMBRE, 0.7), p - 0.2, q + 0.2, y1 + 0.08, y1 + 0.12, EP + 0.02, EP + 0.12);
      }
    }
    function planExt(nom, u0, u1, d0, d1) { return nom === 'S' ? [u0, u1, d0, d1] : nom === 'N' ? [u0, u1, D - d1, D - d0] : nom === 'O' ? [d0, d1, u0, u1] : [W - d1, W - d0, u0, u1]; }
    function rideauTeinte(nom, p) { return nom === 'E' || nom === 'S' && p > 12 ? (p > 5 && nom === 'E' ? '#6a8a9a' : '#c89838') : '#9a2a24'; }
    // cornières blanches et soubassement de pierre
    for (const a of [-0.04, W - 0.1]) for (const b of [-0.04, D - 0.1]) boite(X.bois, bois(BLANC, 0.9), a, a + 0.14, F - 0.2, HM, b, b + 0.14);
    { const [x0, x1, z0, z1] = R(-0.05, W + 0.05, -0.05, D + 0.05); murs.boite(x0, x1, -0.15, F - 0.03, z0, z1, mac([0.55, 0.52, 0.48], BETON, 0.4), 'nseoh'); }

    // ---- pièces : sol, habillage des murs, plafond
    const SALLES = {
      salon: { a0: 6, a1: 12.4, b0: 0, b1: 7.6, mur: ['bois', '#b08050'], sol: ['parquet', '#a8784a'] },
      manger: { a0: 0, a1: 6, b0: 0, b1: 6.2, mur: ['deco', '#e8d4a8', '#b8783c'], sol: ['parquet', '#96683e'] },
      cuisine: { a0: 0, a1: 6, b0: 6.2, b1: 12, mur: ['deco', '#d0dcb8', '#7a9a6a'], sol: ['damier', '#d8c8b0'] },
      bureau: { a0: 6, a1: 12.4, b0: 7.6, b1: 12, mur: ['bois', '#8a6038'], sol: ['parquet', '#80583a'] },
      enfants: { a0: 12.4, a1: 18, b0: 0, b1: 5.8, mur: ['deco', '#b8d4e8', '#e8e4d0'], sol: ['parquet', '#b08858'] },
      parents: { a0: 12.4, a1: 18, b0: 5.8, b1: 12, mur: ['deco', '#e0bcb0', '#9a5a60'], sol: ['parquet', '#8a5c3c'] },
    };
    /** Passages percés dans les cloisons : [axe, c, u0, u1]. */
    const PASSES = [['a', 6, 2.4, 3.6], ['a', 6, 9.0, 10.2], ['a', 12.4, 2.0, 3.2], ['a', 12.4, 9.0, 10.2], ['b', 6.2, 2.4, 3.6], ['b', 7.6, 6.5, 7.7]];
    const trousDe = (axe, c) => PASSES.filter(q => q[0] === axe && q[1] === c).map(q => [q[2], q[3], 0, 2.3]);
    for (const s of Object.values(SALLES)) {
      const ia = s.a0 === 0 ? EP : s.a0 + 0.06, ib = s.a1 === W ? W - EP : s.a1 - 0.06, ja = s.b0 === 0 ? EP : s.b0 + 0.06, jb = s.b1 === D ? D - EP : s.b1 - 0.06;
      boite(I.deco, s.sol[0] === 'damier' ? deco('mosaique', s.sol[1], { e: 0.6, rug: 0.5 }) : deco('parquet', s.sol[1], { e: 0.45, rug: 0.62 }), ia, ib, F - 0.04, F, ja, jb);
      for (const [cote, axe, c, u0, u1] of [['S', 'b', s.b0, ia, ib], ['N', 'b', s.b1, ia, ib], ['O', 'a', s.a0, ja, jb], ['E', 'a', s.a1, ja, jb]]) {
        const facade_ = cote === 'S' && s.b0 === 0 || cote === 'N' && s.b1 === D || cote === 'O' && s.a0 === 0 || cote === 'E' && s.a1 === W;
        const trous = facade_ ? FACES[cote] : trousDe(axe, c), d = cote === 'S' ? ja : cote === 'N' ? jb : cote === 'O' ? ia : ib, sens = cote === 'S' || cote === 'O' ? 1 : -1;
        const pan = (lot, st, p, q, y0, y1, e) => { const d0 = Math.min(d, d + sens * e), d1 = Math.max(d, d + sens * e); if (axe === 'b') boite(lot, st, p, q, F + y0, F + y1, d0, d1); else boite(lot, st, d0, d1, F + y0, F + y1, p, q); };
        for (const [p, q, y0, y1] of decoupe(u0, u1, 0, HAUT, trous)) {
          if (s.mur[0] === 'bois') { for (let u = p; u < q - 0.01; u += 0.2) pan(I.bois, bois(s.mur[1], r.entre(0.35, 0.6)), u, Math.min(q, u + 0.194), y0, y1, 0.014); } else { pan(I.deco, deco('velours', s.mur[1], { e: 1.1, sale: 0.08, rug: 0.95, teint: 1, f: 0.85 }), p, q, y0, y1, 0.012); for (let u = p + 0.14; u < q - 0.03; u += 0.28) { pan(I.tissu, toile(s.mur[2]), u, u + 0.035, y0, y1, 0.0135); pan(I.tissu, toile(s.mur[2]), u + 0.07, u + 0.082, y0, y1, 0.0135); } }
        }
        // lambris bas, plinthe et cimaise
        for (const [p, q] of decoupe(u0, u1, 0, 0.88, trous)) { if (s.mur[0] !== 'bois') { for (let u = p; u < q - 0.01; u += 0.16) pan(I.bois, bois(s === SALLES.enfants ? '#e0d8c8' : MIEL, 0.6), u, Math.min(q, u + 0.152), 0, 0.86, 0.026); pan(I.bois, bois(SOMBRE, 0.7), p, q, 0.86, 0.92, 0.045); } pan(I.bois, bois(SOMBRE, 0.7), p, q, 0, 0.09, 0.04); }
        for (const [p, q] of decoupe(u0, u1, HAUT - 0.1, HAUT, trous)) pan(I.bois, bois(SOMBRE, 0.7), p, q, HAUT - 0.09, HAUT, 0.04);
      }
    }
    // cloisons : âme de bois, collisions, chambranles
    for (const [axe, c, u0, u1] of [['a', 6, EP, D - EP], ['a', 12.4, EP, D - EP], ['b', 6.2, EP, 5.95], ['b', 7.6, 6.05, 12.35], ['b', 5.8, 12.45, W - EP]]) {
      for (const [p, q, y0, y1] of decoupe(u0, u1, 0, HAUT, trousDe(axe, c))) { const [a0, a1, b0, b1] = axe === 'a' ? [c - 0.048, c + 0.048, p, q] : [p, q, c - 0.048, c + 0.048]; boite(I.bois, bois('#7a5230', 0.4), a0, a1, F + y0, F + y1, b0, b1); dur(blocs, a0 - 0.012, a1 + 0.012, b0 - 0.012, b1 + 0.012, F + y0, F + y1); }
    }
    for (const [axe, c, u0, u1] of PASSES) {
      for (const u of [u0 - 0.04, u1 - 0.04]) { const [a0, a1, b0, b1] = axe === 'a' ? [c - 0.09, c + 0.09, u, u + 0.08] : [u, u + 0.08, c - 0.09, c + 0.09]; boite(I.bois, bois(SOMBRE, 0.75), a0, a1, F, F + 2.32, b0, b1); }
      { const [a0, a1, b0, b1] = axe === 'a' ? [c - 0.09, c + 0.09, u0 - 0.04, u1 + 0.04] : [u0 - 0.04, u1 + 0.04, c - 0.09, c + 0.09]; boite(I.bois, bois(SOMBRE, 0.75), a0, a1, F + 2.28, F + 2.4, b0, b1); }
      const um = (u0 + u1) / 2;
      portes.push(axe === 'a' ? { x: W_(c), y: F, z: Z_(um), nx: -1, nz: 0, l: u1 - u0, h: 2.26, c: '#8a5c34', lot: true, vue: 24 } : { x: W_(um), y: F, z: Z_(c), nx: 0, nz: 1, l: u1 - u0, h: 2.26, c: '#8a5c34', lot: true, vue: 24 });
    }
    // plafond de planches claires et grosses poutres
    for (let b = EP; b < D - EP - 0.01; b += 0.3) boite(I.bois, bois('#c8a878', r.entre(0.35, 0.55)), EP, W - EP, F + HAUT, F + HAUT + 0.04, b, Math.min(D - EP, b + 0.292));
    for (let a = 1.5; a < W - 0.5; a += 1.5) { if (Math.abs(a - 6) < 0.2 || Math.abs(a - 12.4) < 0.25) continue; boite(I.bois, bois(SOMBRE, 0.55), a - 0.08, a + 0.08, F + HAUT - 0.16, F + HAUT, EP, D - EP); }
    dur(tabliers, 0, W, 0, D, F + HAUT, F + HAUT + 0.25);
    planchers.push({ x0: X0, x1: X0 + W, z0: Z0 - D, z1: Z0, y: F, y2: F, axe: 'z' });

    // ---- toit : deux pans de tôle brune, faîtage le long de la façade, pignons rouges
    const deb = 0.5, larg = Math.hypot(mi + deb, (mi + deb) * PENTE);
    for (const k of [0, 1]) {
      const dz = Z_(mi) - Z_(k ? D : 0), pente = V(0, montee, dz).normalize(), n = Math.ceil(larg / 0.4);
      for (let i = 0; i < n; i++) { const b = -deb + (i + 0.5) / n * (mi + deb), y = HM + b * PENTE + Math.abs(pente.z) * 0.05 + (i % 2) * 0.012, z = Z_(k ? D - b : b) - Math.sign(dz) * pente.y * 0.05; X.bois.style(bois('#3e3a38', r.entre(0.6, 0.85))).barre(V(X0 - 0.45, y, z), V(X0 + W + 0.45 + r.pm(0.03), y, z), larg / n * 1.2, 0.045, { haut: pente, r, courbe: 0.005, vrille: 0.006 }); }
      for (const a of [-0.42, W + 0.42]) X.bois.style(bois(BLANC, 0.85)).barre(V(W_(a), HM - deb * PENTE - 0.02, Z_(k ? D + deb : -deb)), V(W_(a), HM + montee, Z_(mi)), 0.2, 0.06, { r });
      boite(X.bois, bois(BLANC, 0.85), -0.45, W + 0.45, HM - deb * PENTE - 0.1, HM - deb * PENTE + 0.02, k ? D + deb - 0.05 : -deb - 0.05, k ? D + deb + 0.05 : -deb + 0.05);
      for (let j = 0; j < 3; j++) dur(tabliers, 0, W, j * mi / 3, D - j * mi / 3, j ? HM + montee * j / 3 : HM - 0.05, HM + montee * (j + 1) / 3);
    }
    X.tole.style(peint('#5a2018', 0.2, 0.6)).cylindre(V(X0 - 0.48, HM + montee + 0.09, Z_(mi)), V(X0 + W + 0.48, HM + montee + 0.09, Z_(mi)), 0.11, 0.11, 8);
    for (const [a, est] of [[0.02, false], [W - 0.02, true]]) {
      const x = W_(a), za = Z_(D), zb = Z_(0), zm = Z_(mi), Q = est ? [[x, HM, zb], [x, HM, za], [x, HM + montee, zm], [x, HM + montee, zm]] : [[x, HM, za], [x, HM, zb], [x, HM + montee, zm], [x, HM + montee, zm]];
      murs.quad(Q, [est ? 1 : -1, 0, 0], Q.map(p => [p[2], p[1], D, montee]), ext);
      for (let b = 0; b < D - 0.01; b += 0.24) { const h = montee * (1 - Math.abs(b + 0.12 - mi) / mi); if (h > 0.12) boite(X.bois, bois(r() < 0.5 ? ROUGE : ROUGE2, 0.93), est ? W - 0.02 : -0.03, est ? W + 0.03 : 0.02, HM, HM + h - 0.04, b + 0.006, b + 0.234); }
      // œil-de-bœuf du grenier
      const xo = W_(est ? W + 0.06 : -0.06); X.tole.style(peint(BLANC, 0.05, 0.6)).entrer(xo, HM + 0.95, zm, est ? PI / 2 : -PI / 2, PI / 2).tour([[0.34, 0], [0.42, 0], [0.42, 0.05], [0.34, 0.05]], 20).sortir(); X.tole.style(peint('#101418', 0, 0.15, 0.5)).entrer(xo, HM + 0.95, zm, est ? PI / 2 : -PI / 2, PI / 2).tour([[0, 0.01], [0.35, 0.01]], 20).sortir();
    }
    // cheminée de brique, contre le foyer du salon
    { const [x0, x1, z0, z1] = R(8.9, 10.3, 7.68, 8.38); murs.boite(x0, x1, F + HAUT + 0.06, HM + montee + 0.7, z0, z1, mac([1.0, 0.62, 0.48], BRIQUE, 0.1), 'nseo'); bx(X.tole, peint('#2e2824', 0.3), x0 - 0.08, x1 + 0.08, HM + montee + 0.7, HM + montee + 0.8, z0 - 0.08, z1 + 0.08); tige(X.tole, peint('#2e2824', 0.4), [x0 + 0.4, HM + montee + 0.8, (z0 + z1) / 2], [x0 + 0.4, HM + montee + 1.15, (z0 + z1) / 2], 0.16, 0.13, 10); }
    emprises.push(R(0, W, 0, D));

    // portes d'entrée : devant et derrière
    entrees.push({ x: W_(9.2), y: F, z: Z_(0), nx: 0, nz: 1, l: 1.2, d: 0.13, h: 2.3, c: '#e0d8c4', lot: true });
    entrees.push({ x: W_(11.15), y: F, z: Z_(D), nx: 0, nz: -1, l: 1.1, d: 0.13, h: 2.3, c: '#e0d8c4', lot: true });

    veranda();
    salon(); manger(); cuisine(); bureau(); enfants(); parents();
  }

  // ---------------------------------------------------------------- la véranda, sur toute la façade
  function veranda() {
    const P1 = 2.5;
    for (let b = -P1; b < -0.06; b += 0.22) boite(X.bois, bois(MIEL, r.entre(0.2, 0.45)), -0.1, W + 0.1, F - 0.07, F - 0.005, b, b + 0.21);
    boite(X.bois, bois(ROUGE2, 0.9), -0.12, W + 0.12, -0.15, F - 0.07, -P1 - 0.02, -P1 + 0.04);
    planchers.push({ x0: X0 - 0.1, x1: X0 + W + 0.1, z0: Z0, z1: Z0 + P1, y: F, y2: F, axe: 'z' });
    for (const a of [0.05, 3.05, 6.1, 8.2, 10.2, 12.4, 15.1, W - 0.05]) { boite(X.bois, bois(BLANC, 0.9), a - 0.07, a + 0.07, F, F + 2.72, -P1 + 0.03, -P1 + 0.17); const [x0, x1, z0, z1] = R(a - 0.07, a + 0.07, -P1 + 0.03, -P1 + 0.17); rond((x0 + x1) / 2, (z0 + z1) / 2, 0.08, 2.7); }
    // garde-corps blanc, ouvert devant la porte
    for (const [a0, a1] of [[0.05, 8.2], [10.2, W - 0.05]]) { for (const h of [0.86, 0.16]) boite(X.bois, bois(BLANC, 0.85), a0, a1, F + h, F + h + 0.07, -P1 + 0.06, -P1 + 0.13); for (let a = a0 + 0.2; a < a1 - 0.05; a += 0.22) boite(X.bois, bois(BLANC, 0.8), a - 0.02, a + 0.02, F + 0.2, F + 0.86, -P1 + 0.08, -P1 + 0.11); obstacles.push({ a: [W_(a0), Z_(-P1 + 0.1)], b: [W_(a1), Z_(-P1 + 0.1)], r: 0.06, y0: -0.5, y1: 1.15 }); }
    // l'auvent
    { const pente = V(0, 0.42, -P1 - 0.2).normalize(), n = 8; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, b = -P1 - 0.25 + t * (P1 + 0.25); X.bois.style(bois('#3e3a38', r.entre(0.6, 0.85))).barre(V(X0 - 0.25, F + 2.74 + t * 0.4 + (i % 2) * 0.01, Z_(b)), V(X0 + W + 0.25, F + 2.74 + t * 0.4, Z_(b)), 0.37, 0.04, { haut: V(0, 0.42, -P1 - 0.25).normalize(), r, courbe: 0.004 }); } boite(X.bois, bois(BLANC, 0.85), -0.25, W + 0.25, F + 2.68, F + 2.8, -P1 + 0.04, -P1 + 0.16); dur(tabliers, -0.2, W + 0.2, -P1 - 0.2, -0.05, F + 2.75, F + 2.95); }
    // l'enseigne au-dessus de la porte, deux lanternes, des guirlandes de maïs
    cadre(X, 12, W_(9.2), F + 2.52, Z_(-0.07), 0, 2.3, 0.57);
    for (const a of [8.25, 10.15]) { boite(X.tole, peint('#1a1816', 0.2), a - 0.07, a + 0.07, F + 1.95, F + 2.0, -0.2, -0.02); boite(X.lueur, feu('#ffb050', 5), a - 0.05, a + 0.05, F + 1.76, F + 1.93, -0.19, -0.09); boite(X.tole, peint('#1a1816', 0.2), a - 0.07, a + 0.07, F + 1.72, F + 1.76, -0.21, -0.07); lampes.push({ w: V(W_(a), F + 1.85, Z_(-0.15)), c: [1.4, 0.75, 0.3] }); }
    for (const a of [1.0, 2.9, 12.9, 17.0]) for (let i = 0; i < 4; i++) tige(X.tissu, toile(r.choix(['#c89a28', '#b8701c', '#8a3418'])), [W_(a + r.pm(0.07)), F + 2.62 - i * 0.07, Z_(-0.1)], [W_(a + r.pm(0.1)), F + 2.36 - i * 0.07, Z_(-0.12)], 0.035, 0.012, 7);
    // fauteuils à bascule, banc, petite table, jardinières
    for (const [a, ry] of [[1.6, 0.35], [3.2, -0.25], [15.7, 0.15]]) dehorsModele('Rockingchair_01', W_(a), F - 0.1, Z_(-1.2), ry);
    for (const [a] of [[1.6], [3.2], [15.7]]) rond(W_(a), Z_(-1.2), 0.38, 1.0);
    { const f = meuble(W_(2.4), Z_(-0.85), 0); f.b(X.bois, bois(SOMBRE, 0.5), -0.28, 0.28, 0.46, 0.5, -0.28, 0.28); f.b(X.bois, bois(SOMBRE, 0.5), -0.04, 0.04, 0, 0.46, -0.04, 0.04); f.b(X.tole, peint('#3a5a8a', 0.15, 0.3, 0.4), -0.1, -0.02, 0.5, 0.6, -0.05, 0.03); f.b(X.tole, peint('#c8c0a8', 0.1, 0.3, 0.3), 0.05, 0.13, 0.5, 0.59, 0.02, 0.1); f.dur(-0.28, 0.28, -0.28, 0.28, 0.5); }
    { const f = meuble(W_(13.6), Z_(-0.6), 0); for (const h of [0.42, 0.62, 0.8]) f.b(X.bois, bois('#3a6a4a', 0.75), -0.7, 0.7, h, h + 0.1, h > 0.5 ? -0.3 : -0.28, h > 0.5 ? -0.26 : 0.2); for (const x of [-0.68, 0.62]) { f.b(X.bois, bois('#3a6a4a', 0.7), x, x + 0.06, 0, 0.92, -0.3, -0.24); f.b(X.bois, bois('#3a6a4a', 0.7), x, x + 0.06, 0, 0.42, 0.12, 0.18); } f.b(X.tissu, toile('#b04030'), -0.55, -0.1, 0.52, 0.64, -0.2, 0.15, 0.05); f.b(X.tissu, toile('#d8b050'), 0.1, 0.55, 0.52, 0.63, -0.2, 0.15, 0.05); f.dur(-0.7, 0.7, -0.3, 0.2, 0.9); }
    for (const a of [0.7, 4.9, 7.4, 11.1, 13.9, 17.2]) { boite(X.bois, bois(ROUGE2, 0.85), a - 0.4, a + 0.4, F, F + 0.28, -P1 + 0.2, -P1 + 0.46); for (let i = 0; i < 12; i++) X.tissu.style(toile(r.choix(['#d83a2a', '#e8b820', '#e86a90', '#4a6a24', '#3a5a1c', '#3a5a1c']))).boite(0.09, r.entre(0.06, 0.16), 0.09, { x: W_(a + r.pm(0.34)), y: F + 0.34 + r() * 0.05, z: Z_(-P1 + 0.33 + r.pm(0.09)), ry: r() * 3, rz: r.pm(0.4), ch: 0.02 }); }
  }

  // ---------------------------------------------------------------- outils d'intérieur
  /** Petits objets posés : bocaux, bols, assiettes… autour de (x, y, z). */
  const bocal = (x, y, z, h = 0.18, c = null) => { const col = c || r.choix(['#a8341c', '#c88a18', '#5a7a24', '#7a1c3a', '#d8b858', '#8a4a18']); P.tole.style(peint(col, 0, 0.15, 0.35)).cylindre(V(x, y, z), V(x, y + h * 0.82, z), 0.052, 0.052, 8); P.tole.style(peint('#b8b0a0', 0.1, 0.4, 0.8)).cylindre(V(x, y + h * 0.82, z), V(x, y + h, z), 0.056, 0.05, 8); };
  const assiette = (x, y, z, k = 0.13, c = '#e8e4d8') => P.tole.style(peint(c, 0, 0.25, 0.1)).dans([x, y, z], l => l.tour([[0, 0.006], [k * 0.65, 0.006], [k, 0.022], [k, 0.028], [k * 0.62, 0.014], [0, 0.014]], 14));
  const tasse = (x, y, z, c = '#b8382a') => { tige(P.tole, peint(c, 0, 0.25, 0.1), [x, y, z], [x, y + 0.09, z], 0.035, 0.042, 10); P.tole.boite(0.018, 0.05, 0.012, { x: x + 0.05, y: y + 0.048, z, ch: 0 }); };
  const verre = (x, y, z) => tige(P.tole, peint('#9ab8b0', 0, 0.08, 0.7), [x, y, z], [x, y + 0.12, z], 0.028, 0.038, 8);
  const livres = (lot, x0, x1, y, z, axe = 'x') => { for (let u = x0; u < x1 - 0.04;) { const e = r.entre(0.028, 0.055), h = r.entre(0.18, 0.28); if (r() < 0.9) { const c = toile(r.choix(['#7a2a22', '#234a6a', '#4a6a3a', '#c8a860', '#3a3a4a', '#8a5a28', '#d8d0b8'])); if (axe === 'x') bx(lot.tissu, c, u, u + e, y, y + h, z - 0.08, z + 0.08); else bx(lot.tissu, c, z - 0.08, z + 0.08, y, y + h, u, u + e); } u += e + 0.004; } };
  const bougie = (x, y, z, h = 0.16) => { tige(P.tole, peint('#e8dcc0', 0, 0.7), [x, y, z], [x, y + h, z], 0.018, 0.016, 8); P.lueur.style(feu('#ffa830', 9, 0.4)).dans([x, y + h + 0.03, z], l => l.tour([[0, -0.028], [0.012, -0.008], [0.009, 0.012], [0, 0.034]], 6, { vif: false })); };
  /** Une peau étalée, ou une tache : un disque aux bords irréguliers, de rayons `k`. */
  const peau = (x, y, z, c, k) => { const t = P.tissu.style(toile(c)), N = V(0, 1, 0), o = t.sommet(V(x, y, z), N, 0, 0), ids = k.map((q, i) => { const a = i / k.length * PI * 2; return t.sommet(V(x + Math.cos(a) * q * 1.25, y, z + Math.sin(a) * q), N, Math.cos(a) * q, Math.sin(a) * q); }); ids.forEach((id, i) => t.tri(o, id, ids[(i + 1) % ids.length])); };
  /** Tapis à bordure et motif de losanges. */
  const tapis = (a0, a1, b0, b1, fond, bord = '#c8a050', motif = '#d8c8a0') => {
    boite(I.tissu, toile(bord), a0, a1, F, F + 0.008, b0, b1); boite(I.tissu, toile(fond), a0 + 0.14, a1 - 0.14, F + 0.008, F + 0.012, b0 + 0.14, b1 - 0.14);
    for (let a = a0 + 0.55; a < a1 - 0.4; a += 0.6) for (let b = b0 + 0.55; b < b1 - 0.4; b += 0.6) I.tissu.style(toile(motif)).boite(0.18, 0.004, 0.18, { x: W_(a), y: F + 0.014, z: Z_(b), ry: PI / 4, ch: 0 });
    for (let a = a0 + 0.04; a < a1; a += 0.09) for (const b of [b0 - 0.05, b1 + 0.05]) boite(P.tissu, toile('#d8ceb0'), a, a + 0.02, F, F + 0.006, b - 0.05, b + 0.05);
  };
  /** Lustre : une roue de charrette suspendue, ses bougies électriques. */
  const roue = (x, z, k = 0.62) => {
    const y = F + HAUT - 0.5, t = I.bois.style(bois(SOMBRE, 0.5)); t.tube(Array.from({ length: 16 }, (_, i) => V(x + Math.cos(i / 16 * PI * 2) * k, y, z + Math.sin(i / 16 * PI * 2) * k)), 0.035, { ferme: true, pas: 0.12, seg: 6 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI; tige(I.bois, bois(SOMBRE, 0.5), [x - Math.cos(a) * k, y, z - Math.sin(a) * k], [x + Math.cos(a) * k, y, z + Math.sin(a) * k], 0.022); }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * PI * 2, u = x + Math.cos(a) * k, v = z + Math.sin(a) * k; tige(I.tole, peint('#e0d4b8', 0, 0.6), [u, y + 0.02, v], [u, y + 0.13, v], 0.018); I.lueur.style(feu('#ffb850', 8)).dans([u, y + 0.16, v], l => l.tour([[0, -0.028], [0.022, 0], [0, 0.038]], 8, { vif: false })); }
    for (const [u, v] of [[k * 0.7, k * 0.7], [-k * 0.7, k * 0.7], [0, -k]]) tige(I.tole, peint('#2a2622', 0.3), [x + u, y, z + v], [x, F + HAUT - 0.06, z], 0.006);
    lampes.push({ w: V(x, y + 0.1, z), c: [1.9, 1.15, 0.5] });
  };
  /** Suspension à abat-jour. */
  const suspension = (x, z, y = F + 2.2, c = '#2a5a4a') => { tige(I.tole, peint('#1a1816', 0.05), [x, y + 0.2, z], [x, F + HAUT, z], 0.007); I.tole.style(peint(c, 0.05, 0.35, 0.3)).dans([x, y, z], l => { l.tour([[0.26, 0], [0.24, 0.07], [0.11, 0.18], [0.04, 0.2], [0, 0.2]], 18); l.tour([[0, 0.17], [0.1, 0.165], [0.23, 0.062], [0.252, 0]], 18); }); I.lueur.style(feu('#ffc060', 7)).dans([x, y + 0.04, z], l => l.tour([[0, -0.07], [0.06, -0.04], [0.06, 0.02], [0, 0.05]], 10, { vif: false })); lampes.push({ w: V(x, y - 0.08, z), c: [1.7, 1.05, 0.45] }); };
  /** Lampe de chevet ou de bureau. */
  const lampe = (x, y, z, c = '#d8b070') => { tige(P.tole, peint('#6a5030', 0.1, 0.4, 0.7), [x, y, z], [x, y + 0.2, z], 0.015); P.tole.style(peint('#6a5030', 0.1, 0.4, 0.7)).dans([x, y, z], l => l.tour([[0, 0], [0.075, 0], [0.06, 0.03], [0, 0.04]], 12)); P.lueur.style(feu(c, 2.6)).dans([x, y + 0.23, z], l => l.tour([[0.11, -0.04], [0.065, 0.1]], 12)); lampes.push({ w: V(x, y + 0.25, z), c: [0.9, 0.55, 0.24] }); };
  /** Patère et vêtements accrochés. */
  const chapeau = (x, y, z, c = '#8a6a40', vers = 1) => { P.tissu.style(toile(c)).dans([x, y, z, 0, vers * PI / 2], l => l.tour([[0.17, 0], [0.165, 0.012], [0.085, 0.018], [0.075, 0.1], [0, 0.11]], 14)); P.tissu.style(toile('#3a2418')).dans([x, y, z, 0, vers * PI / 2], l => l.tour([[0.084, 0.03], [0.082, 0.052]], 14)); };
  /** Massacre de cerf sur son écusson, face vers +z local. */
  const trophee = (x, y, z, ry, tete = true) => {
    const f = meuble(x, z, ry, y);
    f.b(I.bois, bois(SOMBRE, 0.6), -0.2, 0.2, -0.28, 0.24, 0, 0.04, 0.02);
    f.dans(I.tissu, l => { l.style(toile('#7a5232')); if (tete) { l.boite(0.22, 0.34, 0.3, { y: -0.08, z: 0.17, rx: 0.5, ch: 0.08 }); l.boite(0.2, 0.22, 0.24, { y: 0.1, z: 0.3, rx: 0.2, ch: 0.07 }); l.boite(0.12, 0.12, 0.24, { y: 0.02, z: 0.46, rx: 0.5, ch: 0.04 }); l.style(toile('#181410')).boite(0.07, 0.05, 0.04, { y: -0.03, z: 0.575, rx: 0.5, ch: 0.015 }); for (const s of [-1, 1]) { l.boite(0.022, 0.03, 0.02, { x: s * 0.095, y: 0.14, z: 0.4, ch: 0.006 }); l.style(toile('#6a4428')).boite(0.07, 0.13, 0.03, { x: s * 0.15, y: 0.17, z: 0.25, rz: -s * 0.9, ch: 0.01 }); l.style(toile('#181410')); } } else l.style(toile('#d8d0bc')).boite(0.14, 0.24, 0.08, { y: -0.02, z: 0.08, ch: 0.03 }); });
    f.dans(I.tole, l => { l.style(peint('#d8c8a0', 0.05, 0.7)); for (const s of [-1, 1]) { const p = [V(s * 0.06, 0.2, 0.24), V(s * 0.22, 0.38, 0.22), V(s * 0.38, 0.5, 0.2), V(s * 0.45, 0.68, 0.17)]; l.tube(p, 0.022, { seg: 5, pas: 0.07 }); l.tube([p[1], V(s * 0.22, 0.56, 0.28)], 0.015, { seg: 5, pas: 0.07 }); l.tube([p[2], V(s * 0.36, 0.7, 0.24)], 0.013, { seg: 5, pas: 0.07 }); } });
  };
  /** Fusil accroché à l’horizontale. */
  const fusil = (f, y) => { f.b(P.bois, bois('#8a3a14', 0.8), -0.62, -0.28, y - 0.08, y + 0.035, 0.04, 0.1); f.b(P.bois, bois('#8a3a14', 0.8), -0.28, 0.12, y - 0.025, y + 0.035, 0.04, 0.1); f.b(P.tole, peint('#6a7078', 0, 0.2, 0.95), -0.2, 0.64, y + 0.025, y + 0.06, 0.05, 0.085); f.b(P.tole, peint('#6a7078', 0, 0.2, 0.95), -0.26, -0.08, y - 0.06, y - 0.025, 0.05, 0.085); };
  const lit = (f, w, couv, motifs, cacher = true) => {
    if (cacher) CACHETTES.push({ type: 'lit', x: f.x, y: f.y, z: f.z, ry: f.ry, w, d: 2.1 });
    f.b(I.bois, bois(SOMBRE, 0.6), -w / 2, w / 2, 0.14, 0.34, -1, 1); for (const x of [-w / 2 - 0.04, w / 2 - 0.04]) for (const [z, h] of [[-1.08, 1.15], [1.0, 0.72]]) f.b(I.bois, bois(SOMBRE, 0.65), x, x + 0.08, 0, h, z, z + 0.08, 0.02);
    for (const [y, z] of [[0.9, -1.06], [0.62, -1.06], [0.55, 1.02]]) f.b(I.bois, bois(SOMBRE, 0.65), -w / 2, w / 2, y, y + 0.09, z, z + 0.04);
    f.b(I.tissu, toile('#e0d8c4'), -w / 2 + 0.03, w / 2 - 0.03, 0.34, 0.52, -0.99, 0.98, 0.05);
    f.b(I.tissu, toile(couv), -w / 2 - 0.01, w / 2 + 0.01, 0.4, 0.555, -0.42, 1.0, 0.02);
    const n = Math.max(3, Math.round(w / 0.24)), m = 6; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) f.b(I.tissu, toile(motifs[(i + j * 2) % motifs.length]), -w / 2 + 0.02 + i * (w - 0.04) / n, -w / 2 + (i + 1) * (w - 0.04) / n, 0.555, 0.562, -0.38 + j * 0.225, -0.18 + j * 0.225);
    for (let i = 0; i < (w > 1.2 ? 2 : 1); i++) { const x0 = w > 1.2 ? -w / 2 + 0.1 + i * w / 2 : -w / 2 + 0.12; f.b(I.tissu, toile('#f0ead8'), x0, x0 + (w > 1.2 ? w / 2 - 0.2 : w - 0.24), 0.52, 0.66, -0.95, -0.6, 0.07); }
    f.dur(-w / 2 - 0.04, w / 2 + 0.04, -1.08, 1.08, 0.58);
  };
  const armoire = (f, w = 1.3, c = '#7a4a28') => {
    CACHETTES.push({ type: 'armoire', x: f.x, y: f.y, z: f.z, ry: f.ry, w, d: 0.6 });
    f.b(I.bois, bois(c, 0.6), -w / 2, w / 2, 0.08, 2.05, -0.3, 0.27); f.b(I.bois, bois(c, 0.45), -w / 2 - 0.05, w / 2 + 0.05, 2.05, 2.15, -0.32, 0.33); f.b(I.bois, bois(c, 0.5), -w / 2 - 0.02, w / 2 + 0.02, 0, 0.08, -0.31, 0.3);
    for (const g of [-1, 1]) { f.b(I.bois, bois(c, 0.85), g < 0 ? -w / 2 + 0.05 : 0.012, g < 0 ? -0.012 : w / 2 - 0.05, 0.14, 1.98, 0.27, 0.295); for (const [y0, y1] of [[0.28, 0.9], [1.05, 1.86]]) f.b(I.bois, bois(c, 0.55), g < 0 ? -w / 2 + 0.14 : 0.1, g < 0 ? -0.1 : w / 2 - 0.14, y0, y1, 0.295, 0.31); f.b(I.tole, peint('#c8a860', 0.15, 0.3, 0.8), g * 0.06 - 0.015, g * 0.06 + 0.015, 0.95, 1.1, 0.31, 0.34); }
    f.dur(-w / 2, w / 2, -0.3, 0.3, 2.1);
  };

  // ---------------------------------------------------------------- le salon
  function salon() {
    // la cheminée de pierre, sur le mur du fond
    const f = meuble(W_(9.6), Z_(7.54), 0), pierre = () => deco('dalle', r.choix(['#9a8c7a', '#b0a08a', '#84766a']), { e: 1.4, sale: 0.35 });
    for (let y = 0; y < 1.18; y += 0.197) for (const s of [-1, 1]) { let u = 0.55; while (u < 1.14) { const e = Math.min(1.15 - u, r.entre(0.2, 0.38)); f.b(I.deco, pierre(), s < 0 ? -u - e + 0.012 : u + 0.006, s < 0 ? -u - 0.006 : u + e - 0.012, y + 0.006, y + 0.191, 0, 0.34 + r.pm(0.015), 0.025); u += e; } }
    for (let y = 1.05; y < HAUT - 0.18; y += 0.22) for (let u = -0.82; u < 0.8;) { const e = Math.min(0.82 - u, r.entre(0.24, 0.45)); f.b(I.deco, pierre(), u + 0.006, u + e - 0.006, y + (y < 1.2 ? 0.14 : 0.006), y + 0.214, 0, 0.2 + r.pm(0.015), 0.025); u += e; }
    f.b(I.tole, peint('#0a0807', 0, 0.95), -0.55, 0.55, 0.02, 1.05, 0.015, 0.03); f.b(I.deco, deco('dalle', '#5a5048', { e: 1 }), -1.25, 1.25, 0, 0.06, 0.3, 0.86, 0.015);
    f.b(I.bois, bois(SOMBRE, 0.35), -1.32, 1.32, 1.2, 1.32, 0, 0.46, 0.02);
    // les bûches et les flammes
    f.dans(I.bois, l => { for (const [x, y, ry] of [[0, 0.1, 0.25], [0, 0.18, -0.3], [-0.12, 0.09, -0.15]]) { const c = Math.cos(ry) * 0.36, s = Math.sin(ry) * 0.36; l.style(bois('#3a2414', 0.2)).cylindre(V(x - c, y, 0.18 + s), V(x + c, y, 0.18 - s), 0.06, 0.055, 8); } });
    f.dans(I.lueur, l => { for (let i = 0; i < 9; i++) { const x = -0.3 + r() * 0.6, h = r.entre(0.16, 0.42); l.style(feu(r.choix(['#ff6a10', '#ff9420', '#ffc040']), 7, 0.5)).dans([x, 0.17, 0.17 + r.pm(0.07)], q => q.tour([[0, -0.02], [0.055, 0.05], [0.03, h * 0.6], [0, h]], 6, { vif: false })); } l.style(feu('#ff3a08', 3)).boite(0.5, 0.025, 0.2, { y: 0.07, z: 0.17, ch: 0 }); });
    lampes.push({ w: V(f.x, F + 0.4, f.z + 0.35), c: [2.4, 0.9, 0.25] });
    f.dur(-1.28, 1.28, 0, 0.42, 1.35); f.dur(-0.85, 0.85, 0, 0.22, HAUT);
    // sur le manteau : photos, vase, chandeliers
    for (const [u, c, w, h] of [[-0.72, 1, 0.24, 0.3], [-0.38, 2, 0.28, 0.22], [0.4, 0, 0.34, 0.26], [0.8, 8, 0.2, 0.24]]) cadre(P, c, W_(9.6 + u), F + 1.33 + h / 2 + 0.04, Z_(7.22), 0, w, h);
    bougie(W_(8.5), F + 1.32, Z_(7.25), 0.22); bougie(W_(10.75), F + 1.32, Z_(7.25), 0.22); bocal(W_(9.6), F + 1.32, Z_(7.2), 0.24, '#3a6a8a');
    trophee(W_(9.6), F + 1.88, Z_(7.33), 0);
    // le panier à bûches et le tisonnier
    { const g = meuble(W_(11.35), Z_(7.15), 0); for (let i = 0; i < 9; i++) g.dans(I.bois, l => { const y = 0.1 + (i / 3 | 0) * 0.11, x = -0.22 + (i % 3) * 0.17 + (i / 3 | 0) * 0.04; l.style(bois(null)).cylindre(V(x, y, -0.22), V(x, y, 0.2), 0.065, 0.06, 7); }); g.b(I.tole, peint('#2a2622', 0.3), -0.34, 0.3, 0, 0.04, -0.24, 0.22); for (const x of [-0.34, 0.27]) g.b(I.tole, peint('#2a2622', 0.3), x, x + 0.03, 0, 0.35, -0.24, 0.22); g.dur(-0.34, 0.3, -0.24, 0.22, 0.4); }
    // le coin du feu : tapis, peau de vache, canapé, fauteuils, table basse
    tapis(7.4, 11.6, 2.5, 6.5, '#8a2a22', '#3a2a1c', '#d8a850');
    { const x = W_(9.6), z = Z_(5.6); peau(x, F + 0.02, z, '#e8e0d0', [0.9, 0.59, 0.59, 0.9, 0.66, 0.57, 0.68, 0.87, 0.57, 0.63, 0.86, 0.55, 0.66, 0.59]); for (const [u, v, k] of [[-0.35, -0.12, 0.2], [0.25, 0.14, 0.24], [0.42, -0.2, 0.11], [-0.1, 0.26, 0.1], [0, -0.22, 0.09]]) peau(x + u, F + 0.024, z + v, '#3a2418', Array.from({ length: 9 }, () => k * r.entre(0.6, 1.25))); }
    { const g = meuble(W_(9.6), Z_(3.15), PI); modele('sofa_02', g.x, F, g.z, PI, { e: 1.12 }); g.dur(-1.02, 1.02, -0.5, 0.4, 0.85); g.b(I.tissu, toile('#c8a040'), -0.75, -0.35, 0.44, 0.76, -0.28, -0.14, 0.07); g.b(I.tissu, toile('#2a5a5a'), 0.38, 0.76, 0.44, 0.74, -0.28, -0.14, 0.07); g.b(I.tissu, toile('#9a2a24'), 0.72, 1.0, 0.3, 0.72, -0.18, 0.3, 0.05); }
    for (const [a, b, ry] of [[7.15, 4.9, PI / 2 + 0.25], [11.65, 4.6, -PI / 2 - 0.15]]) { modele('ArmChair_01', W_(a), F, Z_(b), ry, { e: 1.05 }); meuble(W_(a), Z_(b), ry).dur(-0.44, 0.44, -0.44, 0.38, 1.0); }
    modele('Rockingchair_01', W_(7.35), F - 0.1, Z_(6.5), 2.4); rond(W_(7.35), Z_(6.5), 0.36, 1.0);
    modele('WoodenTable_01', W_(9.6), F, Z_(4.6), 0, { e: 0.8 }); meuble(W_(9.6), Z_(4.6), 0).dur(-0.72, 0.72, -0.27, 0.27, 0.46);
    tasse(W_(9.15), F + 0.44, Z_(4.55)); tasse(W_(9.95), F + 0.44, Z_(4.72), '#2a4a6a'); assiette(W_(9.55), F + 0.44, Z_(4.62), 0.16, '#a87840'); for (let i = 0; i < 7; i++) tige(P.tissu, toile('#c89048'), [W_(9.55 + r.pm(0.08)), F + 0.46, Z_(4.62 + r.pm(0.08))], [W_(9.55 + r.pm(0.08)), F + 0.49, Z_(4.62 + r.pm(0.08))], 0.028); livres(P, W_(10.0), W_(10.2), F + 0.44, Z_(4.48));
    boite(P.tissu, toile('#e0d8c0'), 8.95, 9.35, F + 0.44, F + 0.452, 4.62, 4.88);
    // le mur de l'ouest : buffet, radio, tourne-disque ; bibliothèque
    { const g = meuble(W_(6.4), Z_(5.2), PI / 2); modele('painted_wooden_cabinet', g.x, F, g.z, PI / 2); g.dur(-0.6, 0.6, -0.3, 0.34, 1.2); modele('vintage_radio_transceiver', W_(6.42), F + 1.18, Z_(4.95), PI / 2); lampe(W_(6.4), F + 1.18, Z_(5.62)); cadre(P, 0, W_(6.24), F + 1.38, Z_(5.34), PI / 2, 0.22, 0.28); }
    { const g = meuble(W_(6.4), Z_(1.3), PI / 2); modele('wooden_bookshelf_worn', g.x, F, g.z, PI / 2); g.dur(-0.7, 0.7, -0.3, 0.3, 2.05);
      // les rayons du modèle, mesurés
      [0.11, 0.39, 0.67, 0.96, 1.28, 1.66].forEach((y, i) => { const u = i % 2 ? [-0.62, 0.22] : [-0.2, 0.62]; g.dans(P.tissu, () => livres(P, u[0], u[1], y, 0.02)); const [px, pz] = g.pt(i % 2 ? 0.45 : -0.45, 0.06), yy = F + y; if (i % 3 === 0) bocal(px, yy, pz, 0.2); else if (i % 3 === 1) cadre(P, i > 1 ? 2 : 0, px, yy + 0.12, pz, PI / 2, 0.18, 0.22); else { assiette(px, yy, pz, 0.1, '#d8a860'); tasse(px, yy + 0.02, pz, '#2a6a8a'); } }); }
    // l'horloge de parquet
    { const g = meuble(W_(12.08), Z_(6.5), -PI / 2); g.b(I.bois, bois('#6a3a1c', 0.5), -0.24, 0.24, 0, 0.35, -0.2, 0.18, 0.02); g.b(I.bois, bois('#6a3a1c', 0.5), -0.18, 0.18, 0.35, 1.55, -0.18, 0.13); g.b(I.bois, bois('#6a3a1c', 0.5), -0.26, 0.26, 1.55, 2.1, -0.2, 0.18, 0.02); g.b(I.bois, bois(SOMBRE, 0.5), -0.3, 0.3, 2.1, 2.18, -0.22, 0.22); const [x, z] = g.pt(0, 0.185); cadre(P, 9, x, F + 1.83, z, -PI / 2, 0.36, 0.36, '#c8a860'); g.b(I.tole, peint('#0c0a08', 0, 0.2, 0.4), -0.1, 0.1, 0.55, 1.35, 0.13, 0.14); g.b(P.tole, peint('#c8a040', 0.05, 0.25, 0.9), -0.008, 0.008, 0.72, 1.33, 0.14, 0.15); g.b(P.tole, peint('#c8a040', 0.05, 0.25, 0.9), -0.07, 0.07, 0.62, 0.76, 0.14, 0.155, 0.04); g.dur(-0.26, 0.26, -0.2, 0.2, 2.15); }
    // le râtelier et ses fusils, près de la porte
    { const g = meuble(W_(12.34), Z_(4.7), -PI / 2, F); g.b(I.bois, bois('#d8b080', 0.6), -0.68, 0.68, 1.15, 2.05, 0, 0.03); for (const y of [1.35, 1.62, 1.89]) fusil(g, y); }
    loot(W_(11.95), F + 0.02, Z_(4.6), 'balles', 10);
    // tableaux, photos de famille
    cadre(P, 3, W_(12.33), F + 1.65, Z_(1.05), -PI / 2, 0.9, 0.7, '#c8a050'); cadre(P, 4, W_(6.07), F + 1.75, Z_(4.35), PI / 2, 0.5, 0.4, '#c8a050');
    for (let i = 0; i < 7; i++) cadre(P, [0, 1, 2, 0, 2, 8, 1][i], W_(6.07), F + 1.35 + (i % 3) * 0.34 + (i > 3 ? 0.15 : 0), Z_(5.65 + (i % 4) * 0.36 + (i > 3 ? 0.18 : 0)), PI / 2, 0.22 + (i % 2) * 0.07, 0.26);
    modele('potted_plant_01', W_(11.9), F, Z_(0.65), 2); rond(W_(11.9), Z_(0.65), 0.26, 1.3);
    modele('potted_plant_02', W_(6.55), F, Z_(0.6), 1); rond(W_(6.55), Z_(0.6), 0.26, 0.9);
    // l'entrée : paillasson, bottes, patères
    boite(P.tissu, toile('#6a4a24'), 8.75, 9.65, F + 0.012, F + 0.03, 0.34, 0.86);
    modele('rubber_boots', W_(7.9), F, Z_(0.42), 0); for (let i = 0; i < 3; i++) chapeau(W_(8.05 + i * 0.2 - 0.9), F + 1.9 - (i % 2) * 0.12, Z_(0.25), ['#8a6a40', '#3a2a20', '#b89858'][i], -1);
    roue(W_(9.3), Z_(3.8), 0.66);
    loot(W_(10.2), F + 0.47, Z_(4.62), 'eau', 1); loot(W_(6.42), F + 1.2, Z_(5.35), 'argent', 40);
  }

  // ---------------------------------------------------------------- la salle à manger
  function manger() {
    const x = W_(3.0), z = Z_(3.1), h = F + 0.78, t = meuble(x, z, 0);
    tapis(1.0, 5.0, 1.4, 4.8, '#2a4a3a', '#8a2a22', '#c8a050');
    t.b(I.bois, bois('#9a6230', 0.35), -1.35, 1.35, 0.72, 0.78, -0.6, 0.6, 0.015); for (const i of [-1.2, 1.2]) for (const k of [-0.48, 0.48]) t.b(I.bois, bois(SOMBRE, 0.5), i - 0.05, i + 0.05, 0, 0.72, k - 0.05, k + 0.05, 0.01); t.b(I.bois, bois(SOMBRE, 0.5), -1.2, 1.2, 0.62, 0.72, -0.5, -0.46); t.b(I.bois, bois(SOMBRE, 0.5), -1.2, 1.2, 0.62, 0.72, 0.46, 0.5); t.dur(-1.35, 1.35, -0.6, 0.6, 0.8);
    // chemin de table à carreaux
    t.b(I.tissu, toile('#b8342a'), -1.38, 1.38, 0.78, 0.784, -0.24, 0.24); for (let i = -6; i <= 6; i++) t.b(P.tissu, toile('#e8dcc8'), i * 0.2 - 0.025, i * 0.2 + 0.025, 0.784, 0.786, -0.24, 0.24); for (const s of [-1.38, 1.36]) t.b(I.tissu, toile('#b8342a'), s, s + 0.02, 0.6, 0.784, -0.24, 0.24);
    // chaises et couverts
    for (const [u, v, ry] of [[-0.8, -0.86, 0], [0.05, -0.86, 0.1], [0.85, -0.9, -0.15], [-0.85, 0.88, PI + 0.1], [0, 0.86, PI], [0.8, 0.95, PI - 0.3], [-1.68, 0.02, PI / 2], [1.72, 0, -PI / 2]]) {
      modele('dining_chair_02', x + u, F, z + v, ry); rond(x + u, z + v, 0.24, 0.95);
      const s = Math.sin(ry), c = Math.cos(ry), px = x + u + s * (Math.abs(u) > 1.5 ? 0.55 : 0.5), pz = z + v + c * 0.5;
      assiette(px, h + 0.006, pz, 0.14); assiette(px, h + 0.02, pz, 0.09, '#c8d4e0'); verre(px + c * 0.2 + s * 0.1, h, pz - s * 0.2 + c * 0.1);
      for (const k of [-0.19, 0.19]) P.tole.style(peint('#c8ccd0', 0.05, 0.2, 0.9)).boite(0.018, 0.005, 0.2, { x: px + c * k, y: h + 0.008, z: pz - s * k, ry, ch: 0 });
    }
    // au milieu : la miche, la soupière, le pichet, la coupe de fruits
    P.tissu.style(toile('#b8783a')).dans([x - 0.55, h + 0.07, z], l => l.boite(0.34, 0.13, 0.18, { ch: 0.06 })); for (let i = 0; i < 3; i++) P.tissu.style(toile('#d8a060')).boite(0.02, 0.005, 0.17, { x: x - 0.62 + i * 0.08, y: h + 0.138, z, ry: 0.35, ch: 0 });
    P.tole.style(peint('#e0dccc', 0.05, 0.25)).dans([x + 0.05, h, z], l => l.tour([[0, 0], [0.1, 0], [0.17, 0.07], [0.16, 0.15], [0.11, 0.17], [0.04, 0.2], [0.03, 0.23], [0, 0.235]], 16));
    P.tole.style(peint('#2a5a8a', 0.05, 0.2, 0.2)).dans([x + 0.5, h, z + 0.08], l => l.tour([[0, 0], [0.07, 0], [0.1, 0.09], [0.055, 0.2], [0.068, 0.26]], 14));
    assiette(x + 0.85, h, z - 0.05, 0.19, '#a87840'); for (let i = 0; i < 9; i++) P.tole.style(peint(r.choix(['#b82a1c', '#c8a020', '#6a8a24', '#d86a18']), 0, 0.35)).dans([x + 0.85 + r.pm(0.09), h + 0.06 + (i > 6 ? 0.06 : 0), z - 0.05 + r.pm(0.09)], l => l.tour([[0, -0.042], [0.04, -0.02], [0.044, 0.015], [0.02, 0.042], [0, 0.038]], 8, { vif: false }));
    bougie(x - 0.25, h, z + 0.1, 0.2); bougie(x + 0.28, h, z - 0.12, 0.16);
    loot(x - 0.95, h + 0.02, z, 'repas', 1); loot(x + 1.1, h + 0.02, z + 0.1, 'eau', 1);
    suspension(x - 0.6, z, F + 2.05, '#a83020'); suspension(x + 0.6, z, F + 2.05, '#a83020');
    // le vaisselier, plein d'assiettes et de faïence
    { const g = meuble(W_(0.46), Z_(4.9), PI / 2); g.b(I.bois, bois('#8a5428', 0.5), -0.8, 0.8, 0, 0.92, -0.22, 0.24, 0.015); g.b(I.bois, bois(SOMBRE, 0.5), -0.84, 0.84, 0.92, 0.96, -0.24, 0.27); for (const x of [-0.76, -0.36, 0.04, 0.44]) { g.b(I.bois, bois('#8a5428', 0.85), x, x + 0.34, 0.1, 0.62, 0.24, 0.26); g.b(I.bois, bois('#8a5428', 0.85), x, x + 0.34, 0.66, 0.86, 0.24, 0.26); g.b(P.tole, peint('#c8a860', 0.1, 0.3, 0.8), x + 0.15, x + 0.19, 0.74, 0.78, 0.26, 0.29); }
      g.b(I.bois, bois('#8a5428', 0.4), -0.78, 0.78, 0.96, 2.1, -0.22, -0.2); for (const x of [-0.78, 0.74]) g.b(I.bois, bois('#8a5428', 0.6), x, x + 0.04, 0.96, 2.1, -0.2, 0.02); g.b(I.bois, bois(SOMBRE, 0.5), -0.84, 0.84, 2.1, 2.18, -0.24, 0.08);
      for (const y of [1.34, 1.72]) { g.b(I.bois, bois('#8a5428', 0.6), -0.76, 0.76, y, y + 0.03, -0.2, 0.02); g.b(I.bois, bois(SOMBRE, 0.6), -0.76, 0.76, y + 0.08, y + 0.1, 0.0, 0.02); }
      for (const y of [0.99, 1.37, 1.75]) for (let u = -0.6; u < 0.7; u += 0.3) { const [px, pz] = g.pt(u, -0.17); P.tole.style(peint(r.choix(['#e8e4d8', '#d8e0e8', '#e8dcc0']), 0, 0.2)).dans([px, F + y + 0.15, pz, PI / 2, PI / 2], l => l.tour([[0, 0], [0.09, 0.004], [0.13, 0.018], [0.13, 0.03]], 16)); P.tole.style(peint('#2a4a8a', 0, 0.2)).dans([px + 0.006, F + y + 0.15, pz, PI / 2, PI / 2], l => l.tour([[0.08, 0.008], [0.1, 0.018]], 16)); if (r() < 0.7) tasse(px + 0.1, F + y, pz + 0.12, r.choix(['#b8382a', '#2a4a6a', '#d8c890'])); }
      g.dur(-0.84, 0.84, -0.24, 0.27, 2.18); }
    // le buffet bas : bouteilles, cave, confitures
    { const g = meuble(W_(5.62), Z_(4.9), -PI / 2); modele('painted_wooden_cabinet', g.x, F, g.z, -PI / 2); g.dur(-0.6, 0.6, -0.3, 0.34, 1.2); for (const u of [-0.42, 0.18]) { const [px, pz] = g.pt(u, 0.02); modele('wine_bottles_01', px, F + 1.18, pz, -PI / 2, { e: 0.75 }); } for (let i = 0; i < 4; i++) { const [px, pz] = g.pt(-0.42 + i * 0.13, -0.18); bocal(px, F + 1.18, pz, 0.2); } }
    modele('wall_clock', W_(5.9), F + 2.25, Z_(4.9), -PI / 2, { e: 1.1 });
    cadre(P, 4, W_(1.2), F + 1.7, Z_(6.11), 0, 1.0, 0.7, '#c8a050'); cadre(P, 0, W_(4.15), F + 1.65, Z_(6.11), 0, 0.34, 0.42); cadre(P, 2, W_(4.65), F + 1.8, Z_(6.11), 0, 0.34, 0.42); cadre(P, 1, W_(5.15), F + 1.6, Z_(6.11), 0, 0.34, 0.42); cadre(P, 6, W_(5.92), F + 1.55, Z_(1.4), -PI / 2, 0.45, 0.55);
    cadre(P, 11, W_(5.92), F + 1.75, Z_(0.75), -PI / 2, 0.42, 0.55, null);
    modele('potted_plant_02', W_(0.6), F, Z_(0.65), 0); rond(W_(0.6), Z_(0.65), 0.28, 0.9);
    // le coffre sous la fenêtre
    { const g = meuble(W_(4.5), Z_(0.55), PI); g.b(I.bois, bois('#a8301e', 0.7), -0.65, 0.65, 0, 0.45, -0.22, 0.22, 0.02); g.b(I.bois, bois(SOMBRE, 0.6), -0.68, 0.68, 0.45, 0.52, -0.25, 0.25, 0.02); for (const u of [-0.5, 0, 0.5]) g.b(P.tole, peint('#2a2622', 0.3), u - 0.025, u + 0.025, 0, 0.47, 0.22, 0.235); g.b(I.tissu, toile('#d8a840'), -0.5, -0.05, 0.52, 0.64, -0.18, 0.16, 0.06); g.b(I.tissu, toile('#3a6a6a'), 0.08, 0.52, 0.52, 0.63, -0.18, 0.16, 0.06); g.dur(-0.68, 0.68, -0.25, 0.25, 0.55); }
    loot(W_(5.6), F + 1.2, Z_(4.5), 'conserve', 2);
  }

  // ---------------------------------------------------------------- la cuisine
  function cuisine() {
    const porte_ = '#6a8a6a';
    /** Meubles bas avec plan de travail, dos vers -z local. */
    const plan = (f, w) => { f.b(I.bois, bois(porte_, 0.8), -w / 2, w / 2, 0.1, 0.86, -0.3, 0.27); f.b(I.bois, bois(SOMBRE, 0.5), -w / 2, w / 2, 0, 0.1, -0.28, 0.2); f.b(I.bois, bois('#c89058', 0.25), -w / 2 - 0.02, w / 2 + 0.02, 0.86, 0.91, -0.31, 0.32); const n = Math.max(1, Math.round(w / 0.55)), p = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + i * p; f.b(I.bois, bois(porte_, 0.9), x + 0.03, x + p - 0.03, 0.16, 0.62, 0.27, 0.29); f.b(I.bois, bois(porte_, 0.9), x + 0.03, x + p - 0.03, 0.66, 0.82, 0.27, 0.29); f.b(P.tole, peint('#c8a860', 0.1, 0.3, 0.8), x + p / 2 - 0.05, x + p / 2 + 0.05, 0.73, 0.75, 0.29, 0.32); f.b(P.tole, peint('#c8a860', 0.1, 0.3, 0.8), x + p - 0.1, x + p - 0.07, 0.4, 0.46, 0.29, 0.32); } f.dur(-w / 2, w / 2, -0.31, 0.32, 0.93); };
    // le long du mur du fond (sous la fenêtre), et du mur de l'ouest
    const nord = meuble(W_(2.35), Z_(11.46), 0); plan(nord, 3.0);
    const ouest = meuble(W_(0.54), Z_(9.6), PI / 2); plan(ouest, 2.4);
    // l'évier de faïence sous la fenêtre
    nord.b(I.tole, peint('#e8e4da', 0.05, 0.2), -0.5, 0.25, 0.86, 0.93, -0.24, 0.26, 0.02); nord.b(I.tole, peint('#8a8e8a', 0.1, 0.25, 0.6), -0.44, 0.19, 0.93, 0.935, -0.18, 0.2); nord.b(P.tole, peint('#c8a860', 0.1, 0.25, 0.9), -0.14, -0.1, 0.93, 1.2, -0.23, -0.19); nord.b(P.tole, peint('#c8a860', 0.1, 0.25, 0.9), -0.14, -0.1, 1.17, 1.2, -0.23, -0.02);
    { const [x, z] = nord.pt(-0.9, 0.02); assiette(x, F + 0.91, z, 0.14); assiette(x, F + 0.93, z, 0.14); assiette(x, F + 0.95, z, 0.14); }
    { const [x, z] = nord.pt(0.85, -0.05); modele('pot_enamel_01', x, F + 0.91, z, 0.6); }
    for (let i = 0; i < 5; i++) { const [x, z] = nord.pt(1.02 + (i % 3) * 0.13, -0.18 + (i / 3 | 0) * 0.14); bocal(x, F + 0.91, z, 0.2); }
    // la planche à découper, le pain, les légumes
    ouest.b(P.bois, bois('#d8a868', 0.15), -0.7, -0.25, 0.91, 0.935, -0.15, 0.2); for (let i = 0; i < 4; i++) { const [x, z] = ouest.pt(-0.62 + i * 0.09, 0.02); tige(P.tissu, toile('#d86a18'), [x - 0.01, F + 0.955, z - 0.07], [x + 0.01, F + 0.955, z + 0.09], 0.022, 0.006, 7); }
    ouest.b(P.tole, peint('#b8bcc0', 0.05, 0.2, 0.9), -0.3, -0.26, 0.935, 0.945, -0.12, 0.14); ouest.b(P.bois, bois(SOMBRE, 0.3), -0.31, -0.25, 0.93, 0.955, 0.14, 0.24);
    for (let i = 0; i < 3; i++) { const [x, z] = ouest.pt(0.35 + i * 0.28, -0.12); P.tole.style(peint(r.choix(['#a8341c', '#e8e0cc', '#2a4a6a']), 0.05, 0.25)).dans([x, F + 0.91, z], l => l.tour([[0, 0], [0.09, 0], [0.11, 0.14 + i * 0.02], [0.095, 0.16], [0.02, 0.18], [0, 0.2]], 14)); }
    // étagères de conserves et casseroles pendues
    for (const [y, u0, u1] of [[1.5, 0.35, 1.35], [1.95, 0.35, 1.35], [1.5, 3.1, 3.85], [1.95, 3.1, 3.85]]) { boite(I.bois, bois(SOMBRE, 0.5), u0, u1, F + y, F + y + 0.035, D - EP - 0.25, D - EP); for (let a = u0 + 0.08; a < u1 - 0.05; a += 0.125) if (r() < 0.9) bocal(W_(a), F + y + 0.035, Z_(D - EP - 0.13), r.entre(0.14, 0.24)); }
    for (const [y] of [[1.55], [2.0]]) { boite(I.bois, bois(SOMBRE, 0.5), EP, EP + 0.25, F + y, F + y + 0.035, 10.0, 10.9); for (let b = 10.08; b < 10.85; b += 0.14) bocal(W_(EP + 0.13), F + y + 0.035, Z_(b), r.entre(0.14, 0.24)); }
    boite(I.tole, peint('#2a2622', 0.3), EP + 0.05, EP + 0.09, F + 2.1, F + 2.14, 6.6, 8.0);
    for (let i = 0; i < 5; i++) { const b = 6.75 + i * 0.28, k = 0.09 + (i % 3) * 0.025, x = W_(EP + 0.1), z = Z_(b), y = F + 1.75 - k; tige(P.tole, peint('#2a2622', 0.3), [x, F + 2.1, z], [x, y + k, z], 0.006); P.tole.style(peint(i % 2 ? '#b8682a' : '#2e2a28', 0.05, 0.3, 0.8)).dans([x, y, z, 0, 0, -PI / 2], l => l.tour([[0, 0], [k, 0], [k * 1.1, 0.05], [k * 1.15, 0.055]], 14)); }
    // la cuisinière à bois et son tuyau
    { const x = W_(4.75), z = Z_(11.35), f = meuble(x, z, 0); f.b(I.tole, peint('#23211f', 0.05, 0.4, 0.6), -0.55, 0.55, 0.12, 0.88, -0.38, 0.3, 0.02); f.b(I.tole, peint('#3a3836', 0.1, 0.3, 0.8), -0.58, 0.58, 0.88, 0.93, -0.4, 0.34, 0.01); for (const u of [-0.5, 0.44]) for (const v of [-0.34, 0.24]) f.b(I.tole, peint('#23211f', 0.05), u, u + 0.07, 0, 0.12, v, v + 0.07); f.b(I.tole, peint('#181614', 0.05), -0.46, -0.04, 0.3, 0.7, 0.3, 0.315); f.b(I.lueur, feu('#ff6a10', 4, 0.5), -0.38, -0.12, 0.34, 0.4, 0.315, 0.318); f.b(P.tole, peint('#c8a860', 0.1, 0.3, 0.9), 0.02, 0.5, 0.8, 0.825, 0.33, 0.36);
      for (const u of [-0.28, 0.24]) f.dans(I.tole, l => l.style(peint('#121010', 0.1, 0.5, 0.5)).dans([u, 0.93, -0.02], q => q.tour([[0.16, 0], [0.15, 0.012], [0, 0.012]], 18)));
      f.dans(P.tole, l => { l.style(peint('#b8682a', 0.05, 0.25, 0.9)).dans([-0.28, 0.945, -0.02], q => q.tour([[0, 0], [0.12, 0], [0.135, 0.09], [0.12, 0.14], [0.05, 0.17], [0.02, 0.19], [0, 0.19]], 14)); l.style(peint('#2a4a8a', 0.05, 0.25, 0.4)).dans([0.24, 0.945, -0.02], q => q.tour([[0, 0], [0.13, 0], [0.14, 0.16], [0.15, 0.165], [0.06, 0.19], [0, 0.21]], 14)); });
      tige(I.tole, peint('#23211f', 0.05, 0.5, 0.5), [x - 0.3, F + 0.93, z - 0.28], [x - 0.3, F + HAUT, z - 0.28], 0.08, 0.08, 10); f.dur(-0.58, 0.58, -0.4, 0.34, 0.95); }
    // le réfrigérateur et ses aimants
    { const f = meuble(W_(5.55), Z_(10.75), -PI / 2); const e = peint('#e8e4d4', 0.06, 0.3, 0.3); f.b(I.tole, e, -0.34, 0.34, 0.04, 1.72, -0.34, 0.3, 0.09); f.b(I.tole, peint('#8a8c86', 0.2), -0.34, 0.34, 1.18, 1.19, 0.3, 0.305); for (const [y0, y1] of [[0.72, 1.08], [1.28, 1.55]]) f.b(P.tole, peint('#c8ccd0', 0.05, 0.2, 0.9), -0.27, -0.23, y0, y1, 0.3, 0.35); for (let i = 0; i < 4; i++) { const [x, z] = f.pt(-0.05 + (i % 2) * 0.2, 0.31); cadre(P, [7, 8, 2, 7][i], x, F + 0.75 + (i / 2 | 0) * 0.28 + r.pm(0.04), z, -PI / 2, 0.15, 0.17, null); } f.dur(-0.34, 0.34, -0.34, 0.32, 1.75); }
    // la petite table de la cuisine, farine et rouleau
    { const f = meuble(W_(3.2), Z_(8.5), 0); f.b(I.bois, bois('#c89860', 0.2), -0.6, 0.6, 0.76, 0.82, -0.42, 0.42, 0.01); for (const u of [-0.52, 0.52]) for (const v of [-0.34, 0.34]) f.b(I.bois, bois('#e0d8c4', 0.8), u - 0.035, u + 0.035, 0, 0.76, v - 0.035, v + 0.035); f.b(P.tissu, toile('#f0ead8'), -0.35, 0.1, 0.82, 0.823, -0.2, 0.22); tige(P.bois, bois('#d8a868', 0.15), [f.x - 0.4, F + 0.86, f.z + 0.14], [f.x + 0.02, F + 0.86, f.z + 0.04], 0.035); for (let i = 0; i < 5; i++) P.tole.style(peint('#e8dcc0', 0, 0.6)).dans([f.x + 0.25 + (i % 3) * 0.08, F + 0.85, f.z - 0.18 + (i / 3 | 0) * 0.08], l => l.tour([[0, -0.035], [0.028, -0.02], [0.03, 0.005], [0.015, 0.032], [0, 0.036]], 8, { vif: false })); modele('russian_food_cans_01', f.x + 0.38, F + 0.82, f.z + 0.22, 0.3); f.dur(-0.6, 0.6, -0.42, 0.42, 0.85);
      for (const u of [-0.95, 0.95]) { modele('painted_wooden_chair_01', f.x + u, F, f.z, u < 0 ? PI / 2 : -PI / 2); rond(f.x + u, f.z, 0.24, 0.95); } }
    suspension(W_(3.0), Z_(9.0), F + 2.25, '#e0d8c4');
    // le garde-manger : sacs, cageots, tonneaux, jambons et ail pendus
    for (const [a, b, k] of [[5.55, 6.75, 1], [5.6, 7.4, 0.85]]) { P.tissu.style(toile('#b8a478')).dans([W_(a), F, Z_(b)], l => l.tour([[0, 0], [0.24 * k, 0.02], [0.27 * k, 0.3 * k], [0.18 * k, 0.55 * k], [0.08 * k, 0.6 * k], [0.13 * k, 0.68 * k]], 10, { vif: false })); rond(W_(a), Z_(b), 0.26 * k, 0.7); }
    for (const [a, b] of [[4.7, 6.65], [0.7, 6.7]]) { const f = meuble(W_(a), Z_(b), 0); f.b(I.bois, bois(null), -0.3, 0.3, 0, 0.32, -0.22, 0.22, 0.01); for (let i = 0; i < 14; i++) P.tole.style(peint(a > 2 ? r.choix(['#b82a1c', '#c86a18']) : r.choix(['#b89058', '#8a6a3a']), 0, 0.6)).dans([f.x + r.pm(0.22), F + 0.32 + r() * 0.07, f.z + r.pm(0.15)], l => l.tour([[0, -0.05], [0.05, -0.02], [0.05, 0.025], [0, 0.05]], 8, { vif: false })); f.dur(-0.3, 0.3, -0.22, 0.22, 0.4); }
    for (let i = 0; i < 3; i++) { const a = 1.1 + i * 0.45, x = W_(a), z = Z_(7.2); tige(P.tole, peint('#6a5a38', 0.1), [x, F + HAUT - 0.16, z], [x, F + 2.45, z], 0.006); P.tissu.style(toile('#9a4a38')).dans([x, F + 2.1, z], l => l.tour([[0, 0], [0.07, 0.04], [0.11, 0.14], [0.08, 0.26], [0.025, 0.34], [0, 0.36]], 10, { vif: false })); }
    for (let i = 0; i < 7; i++) P.tissu.style(toile(i % 3 ? '#e8e0cc' : '#a8341c')).dans([W_(4.2 + r.pm(0.05)), F + 2.72 - i * 0.085, Z_(7.2 + r.pm(0.04))], l => l.tour([[0, -0.045], [0.045, -0.015], [0.035, 0.03], [0, 0.055]], 8, { vif: false }));
    cadre(P, 10, W_(5.92), F + 1.6, Z_(8.1), -PI / 2, 0.55, 0.7); cadre(P, 6, W_(0.25), F + 1.6, Z_(11.2), PI / 2, 0.35, 0.45);
    loot(W_(2.0), F + 0.93, Z_(11.4), 'conserve', 3); loot(W_(0.55), F + 0.93, Z_(9.2), 'eau', 2); loot(W_(3.2), F + 0.84, Z_(8.6), 'repas', 1);
  }

  // ---------------------------------------------------------------- le bureau du fond : selles, bottes, carte, coupes
  function bureau() {
    tapis(7.2, 10.2, 8.6, 11.0, '#6a4a2a', '#2a3a4a', '#c8a050');
    { const f = meuble(W_(7.85), Z_(11.35), 0); f.b(I.bois, bois('#7a4a28', 0.45), -0.85, 0.85, 0.74, 0.8, -0.38, 0.38, 0.01); f.b(I.bois, bois('#7a4a28', 0.6), -0.83, -0.42, 0, 0.74, -0.34, 0.34); f.b(I.bois, bois('#7a4a28', 0.6), 0.76, 0.82, 0, 0.74, -0.34, 0.34); for (const y of [0.16, 0.4, 0.62]) f.b(P.tole, peint('#c8a860', 0.1, 0.3, 0.8), -0.68, -0.57, y, y + 0.025, 0.34, 0.37); f.b(P.tissu, toile('#2a5a3a'), -0.3, 0.45, 0.8, 0.805, -0.18, 0.22); f.b(P.tissu, toile('#e8e0c8'), -0.15, 0.2, 0.805, 0.812, -0.1, 0.18); f.b(P.tissu, toile('#6a2a22'), 0.5, 0.74, 0.8, 0.87, -0.05, 0.2); const [x, z] = f.pt(-0.6, -0.12); lampe(x, F + 0.8, z, '#90c890'); const [u, v] = f.pt(0.45, -0.2); modele('vintage_radio_transceiver', u, F + 0.8, v, 0, { e: 0.8 }); tige(P.tole, peint('#c8a040', 0.05, 0.3, 0.9), [f.x - 0.3, F + 0.8, f.z + 0.2], [f.x - 0.16, F + 0.81, f.z + 0.28], 0.006); tasse(f.x + 0.3, F + 0.8, f.z + 0.2, '#e8e0cc'); f.dur(-0.85, 0.85, -0.38, 0.38, 0.85); }
    modele('painted_wooden_chair_01', W_(7.9), F, Z_(10.55), 0.25); rond(W_(7.9), Z_(10.55), 0.24, 0.95);
    cadre(P, 5, W_(6.07), F + 1.65, Z_(8.35), PI / 2, 0.95, 0.75);
    // les coupes des comices
    boite(I.bois, bois(SOMBRE, 0.5), 6.06, 6.3, F + 2.05, F + 2.09, 10.4, 11.55);
    for (let i = 0; i < 5; i++) { const k = 0.8 + (i % 3) * 0.2; P.tole.style(peint(i === 3 ? '#b8bcc0' : '#d8a828', 0.05, 0.2, 0.95)).dans([W_(6.18), F + 2.09, Z_(10.52 + i * 0.23)], l => l.tour([[0, 0], [0.055 * k, 0], [0.05 * k, 0.02], [0.012, 0.04], [0.012, 0.1 * k], [0.045 * k, 0.13 * k], [0.07 * k, 0.22 * k], [0.062 * k, 0.225 * k], [0, 0.15 * k]], 12)); }
    { const x = W_(6.08), z = Z_(9.0), y = F + 2.25; for (const [k, u] of [['#c8a020', 0], ['#2a4a9a', 0.3], ['#a8201c', 0.6]]) { P.tissu.style(toile(k)).boite(0.01, 0.16, 0.16, { x, y, z: z - 1.35 - u, rx: PI / 4, ch: 0 }); P.tissu.boite(0.01, 0.24, 0.05, { x, y: y - 0.17, z: z - 1.31 - u, rx: 0.15, ch: 0 }); P.tissu.boite(0.01, 0.24, 0.05, { x, y: y - 0.17, z: z - 1.39 - u, rx: -0.15, ch: 0 }); } }
    // le porte-manteau, les bottes, le banc
    boite(I.bois, bois(SOMBRE, 0.5), 8.9, 10.45, F + 1.68, F + 1.8, D - EP - 0.04, D - EP);
    for (const [i, c] of ['#5a4a30', '#2a3a2a', '#8a2a20'].entries()) { const a = 9.1 + i * 0.48; P.tissu.style(toile(c)).boite(0.34, 0.75, 0.09, { x: W_(a), y: F + 1.3, z: Z_(D - EP - 0.1), ch: 0.04, rz: r.pm(0.05) }); for (const s of [-1, 1]) P.tissu.boite(0.09, 0.62, 0.08, { x: W_(a + s * 0.2), y: F + 1.3, z: Z_(D - EP - 0.1), rz: s * 0.16, ch: 0.03 }); chapeau(W_(a), F + 1.93, Z_(D - EP - 0.06), ['#8a6a40', '#b89858', '#3a2a20'][i]); }
    { const f = meuble(W_(9.6), Z_(D - 0.5), PI); f.b(I.bois, bois(MIEL, 0.35), -0.72, 0.72, 0.4, 0.46, -0.2, 0.2); for (const u of [-0.66, 0.6]) f.b(I.bois, bois(SOMBRE, 0.5), u, u + 0.06, 0, 0.4, -0.16, 0.16); f.dur(-0.72, 0.72, -0.2, 0.2, 0.46); modele('rubber_boots', W_(9.3), F, Z_(D - 0.5), PI); modele('rubber_boots', W_(9.95), F, Z_(D - 0.55), 2.9, { e: 0.7 }); }
    // les selles sur leur chevalet, les lassos
    { const f = meuble(W_(11.65), Z_(8.25), -PI / 2); for (const u of [-0.35, 0.29]) for (const v of [-0.22, 0.16]) f.b(I.bois, bois(SOMBRE, 0.5), u, u + 0.06, 0, 0.72, v, v + 0.06); f.b(I.bois, bois(SOMBRE, 0.5), -0.42, 0.42, 0.72, 0.84, -0.12, 0.12, 0.04); const cuir = toile('#7a3c1a'); f.b(I.tissu, toile('#b8342a'), -0.36, 0.36, 0.84, 0.87, -0.3, 0.3); f.b(I.tissu, cuir, -0.34, 0.34, 0.87, 0.95, -0.17, 0.17, 0.04); f.b(I.tissu, cuir, -0.36, -0.2, 0.93, 1.08, -0.1, 0.1, 0.05); f.b(I.tissu, cuir, 0.24, 0.34, 0.93, 1.12, -0.05, 0.05, 0.03); for (const v of [-0.3, 0.27]) { f.b(I.tissu, cuir, -0.14, 0.14, 0.52, 0.9, v, v + 0.03); f.b(P.tole, peint('#3a3632', 0.3, 0.4, 0.8), -0.06, 0.06, 0.4, 0.52, v, v + 0.04); } f.dur(-0.42, 0.42, -0.3, 0.3, 1.1); }
    for (const b of [10.5, 11.1]) P.tissu.style(toile('#c8b080')).tube(Array.from({ length: 12 }, (_, i) => V(W_(12.28), F + 1.7 + Math.sin(i / 12 * PI * 2) * 0.24, Z_(b) + Math.cos(i / 12 * PI * 2) * 0.24)), 0.014, { ferme: true, pas: 0.06, seg: 5 });
    trophee(W_(12.32), F + 2.15, Z_(8.1), -PI / 2, false); trophee(W_(6.09), F + 2.1, Z_(11.0), PI / 2, false);
    modele('vintage_suitcase', W_(6.35), F, Z_(8.25), PI / 2, { e: 0.7 }); meuble(W_(6.35), Z_(8.25), PI / 2).dur(-0.55, 0.55, -0.14, 0.14, 0.4);
    roue(W_(9.2), Z_(9.8), 0.42);
    loot(W_(8.35), F + 0.82, Z_(11.25), 'batterie', 1); loot(W_(9.55), F + 0.48, Z_(11.5), 'chevrotine', 8); loot(W_(11.3), F + 0.02, Z_(8.9), 'ferraille', 6);
  }

  // ---------------------------------------------------------------- la chambre des enfants
  function enfants() {
    // le lit superposé, contre le mur de l'est
    { const f = meuble(W_(17.22), Z_(4.55), 0), w = 0.95;
      lit(f, w, '#2a5a9a', ['#d8c040', '#c83a2a', '#3a8a5a', '#e8e0cc']);
      for (const x of [-w / 2 - 0.04, w / 2 - 0.04]) for (const z of [-1.08, 1.0]) f.b(I.bois, bois(SOMBRE, 0.65), x, x + 0.08, 0.6, 1.95, z, z + 0.08, 0.02);
      f.b(I.bois, bois(SOMBRE, 0.6), -w / 2, w / 2, 1.34, 1.46, -1, 1); f.b(I.tissu, toile('#e0d8c4'), -w / 2 + 0.03, w / 2 - 0.03, 1.46, 1.6, -0.99, 0.98, 0.05); f.b(I.tissu, toile('#c83a3a'), -w / 2, w / 2, 1.5, 1.625, -0.4, 0.99, 0.02); f.b(I.tissu, toile('#f0ead8'), -0.32, 0.32, 1.6, 1.72, -0.95, -0.6, 0.06);
      for (const x of [-w / 2 - 0.02, w / 2 - 0.02]) f.b(I.bois, bois('#c89858', 0.3), x, x + 0.04, 1.78, 1.86, -1.0, 0.45);
      for (const z of [0.62, 0.9]) f.b(I.bois, bois('#c89858', 0.3), -w / 2 - 0.1, -w / 2 - 0.06, 0, 1.86, z, z + 0.05); for (let y = 0.25; y < 1.5; y += 0.28) f.b(I.bois, bois('#c89858', 0.3), -w / 2 - 0.1, -w / 2 - 0.06, y, y + 0.04, 0.62, 0.95); }
    // le petit lit, sous la fenêtre
    lit(meuble(W_(13.65), Z_(1.22), PI / 2), 0.9, '#3a8a5a', ['#e8b830', '#e8e0cc', '#d85a8a', '#6ac0d8'], false);
    tapis(13.9, 16.4, 1.9, 4.2, '#d8a830', '#3a6a9a', '#c83a2a');
    // le coffre à jouets
    { const f = meuble(W_(17.4), Z_(1.5), -PI / 2); f.b(I.bois, bois('#c83a2a', 0.8), -0.55, 0.55, 0, 0.48, -0.3, 0.3, 0.02); f.b(I.bois, bois('#2a5a9a', 0.8), -0.58, 0.58, 0.48, 0.56, -0.38, -0.28); cadre(P, 8, f.pt(0, 0.31)[0], F + 0.25, f.pt(0, 0.31)[1], -PI / 2, 0.4, 0.28, null); for (const [u, c] of [[-0.3, '#e8b820'], [0, '#3a8a4a'], [0.25, '#e8e0cc']]) f.b(P.tissu, toile(c), u, u + 0.18, 0.48, 0.6 + r() * 0.1, -0.16, 0.12, 0.05); f.dur(-0.58, 0.58, -0.38, 0.3, 0.6); }
    // les cubes, le train de bois, la balle
    for (let i = 0; i < 16; i++) { const k = 0.09, x = W_(14.6 + (i < 12 ? r.pm(0.45) : 0.62)), z = Z_(2.7 + (i < 12 ? r.pm(0.4) : 0)), y = i < 12 ? F + k / 2 + 0.012 : F + 0.012 + k / 2 + (i - 12) * (k + 0.002); P.tissu.style(toile(['#c83a2a', '#2a6aa8', '#e8b820', '#3a8a4a'][i % 4])).boite(k, k, k, { x, y, z, ry: i < 12 ? r() * 3 : r.pm(0.2), ch: 0.008 }); P.tissu.style(toile('#f0e8d0')).boite(k * 0.5, k * 0.5, 0.004, { x, y, z: z + k / 2 + 0.002, ch: 0 }); }
    for (let i = 0; i < 4; i++) { const x = W_(15.4 + i * 0.24), z = Z_(2.05 + i * 0.05), c = toile(['#c83a2a', '#2a6aa8', '#e8b820', '#3a8a4a'][i]); P.tissu.style(c).boite(0.2, 0.08, 0.11, { x, y: F + 0.09, z, ry: 0.2, ch: 0.01 }); if (!i) { P.tissu.boite(0.07, 0.09, 0.1, { x: x - 0.05, y: F + 0.17, z, ry: 0.2, ch: 0.01 }); tige(P.tole, peint('#181614', 0.1), [x + 0.05, F + 0.13, z], [x + 0.05, F + 0.23, z], 0.022, 0.03); } else P.tissu.style(toile('#c89858')).boite(0.14, 0.07, 0.08, { x, y: F + 0.16, z, ry: 0.2, ch: 0.03 }); for (const u of [-0.06, 0.06]) for (const v of [-0.065, 0.065]) tige(P.tole, peint('#3a2a1c', 0.1), [x + u, F + 0.035, z + v - 0.012], [x + u, F + 0.035, z + v + 0.012], 0.033, 0.033, 10); }
    P.tole.style(peint('#d83a2a', 0, 0.3)).dans([W_(13.9), F + 0.14, Z_(3.6)], l => l.tour(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * PI - PI / 2; return [Math.cos(a) * 0.13, Math.sin(a) * 0.13]; }), 16, { vif: false }));
    modele('rubber_duck_toy', W_(16.2), F, Z_(3.3), 2.2, { e: 0.8 });
    // le cheval à bascule
    { const f = meuble(W_(15.5), Z_(4.5), -0.7); const robe = bois('#e0d8c4', 0.8), crin = toile('#5a2a14'); for (const v of [-0.14, 0.12]) { f.dans(I.bois, l => l.style(bois('#c83a2a', 0.8)).tube([V(-0.48, 0.16, v), V(-0.25, 0.045, v), V(0, 0.02, v), V(0.25, 0.045, v), V(0.48, 0.16, v)], 0.024, { seg: 6, pas: 0.08 })); f.b(I.bois, robe, -0.24, -0.17, 0.05, 0.42, v - 0.02, v + 0.02); f.b(I.bois, robe, 0.17, 0.24, 0.05, 0.42, v - 0.02, v + 0.02); } f.b(I.bois, robe, -0.32, 0.3, 0.38, 0.6, -0.12, 0.1, 0.07); f.dans(I.bois, l => { l.style(robe).boite(0.13, 0.36, 0.13, { x: 0.3, y: 0.7, rz: -0.45, ch: 0.04 }); l.boite(0.26, 0.13, 0.12, { x: 0.45, y: 0.84, rz: -0.25, ch: 0.04 }); }); f.b(I.tissu, crin, 0.24, 0.34, 0.6, 0.92, -0.025, 0.005, 0.01); f.b(I.tissu, crin, -0.42, -0.32, 0.25, 0.58, -0.035, 0.015, 0.02); for (const v of [-0.04, 0.02]) f.b(I.tissu, toile('#181410'), 0.38, 0.42, 0.84, 0.92, v, v + 0.02); f.b(I.tissu, toile('#c83a2a'), -0.12, 0.12, 0.6, 0.63, -0.13, 0.11); f.dur(-0.45, 0.45, -0.18, 0.16, 0.85); }
    // l'ourson sur le petit lit et la poupée
    const ourson = (x, y, z, k, c = '#a87038') => { const boule = (u, v, w, s, col = c) => P.tissu.style(toile(col)).dans([x + u * k, y + v * k, z + w * k], l => l.tour(Array.from({ length: 7 }, (_, i) => { const a = i / 6 * PI - PI / 2; return [Math.cos(a) * s * k, Math.sin(a) * s * k]; }), 9, { vif: false })); boule(0, 0.12, 0, 0.12); boule(0, 0.3, 0.01, 0.09); for (const s of [-1, 1]) { boule(s * 0.065, 0.375, 0, 0.032); boule(s * 0.12, 0.15, 0.04, 0.045); boule(s * 0.075, 0.04, 0.1, 0.052); boule(s * 0.032, 0.32, 0.085, 0.013, '#181410'); } boule(0, 0.28, 0.085, 0.035, '#d8b888'); boule(0, 0.29, 0.118, 0.012, '#181410'); };
    ourson(W_(13.0), F + 0.58, Z_(1.22), 1.1); ourson(W_(17.25), F + 1.62, Z_(4.9), 0.8, '#d8c8a8');
    // la petite table à dessin et ses tabourets
    { const f = meuble(W_(13.3), Z_(4.7), 0); f.b(I.bois, bois('#e8b820', 0.75), -0.45, 0.45, 0.5, 0.55, -0.32, 0.32, 0.01); for (const u of [-0.38, 0.38]) for (const v of [-0.25, 0.25]) f.b(I.bois, bois('#2a6aa8', 0.8), u - 0.025, u + 0.025, 0, 0.5, v - 0.025, v + 0.025); for (let i = 0; i < 3; i++) f.b(P.tissu, toile('#f0ead8'), -0.35 + i * 0.22, -0.15 + i * 0.22, 0.551 + i * 0.001, 0.553 + i * 0.001, -0.15 + r.pm(0.08), 0.1); for (let i = 0; i < 6; i++) tige(P.tole, peint(['#c83a2a', '#2a6aa8', '#e8b820', '#3a8a4a', '#8a3a8a', '#d86a18'][i], 0, 0.5), [f.x - 0.3 + i * 0.1, F + 0.56, f.z + 0.18], [f.x - 0.26 + i * 0.1 + r.pm(0.03), F + 0.56, f.z + 0.29], 0.008); f.dur(-0.45, 0.45, -0.32, 0.32, 0.6);
      for (const u of [-0.7, 0.68]) { const g = meuble(f.x + u, f.z, 0); g.b(I.bois, bois('#c83a2a', 0.8), -0.16, 0.16, 0.28, 0.32, -0.16, 0.16, 0.01); for (const a of [-0.12, 0.12]) for (const b of [-0.12, 0.12]) g.b(I.bois, bois('#c83a2a', 0.7), a - 0.02, a + 0.02, 0, 0.28, b - 0.02, b + 0.02); rond(g.x, g.z, 0.18, 0.4); } }
    // les dessins aux murs, l'étagère, la guirlande
    for (let i = 0; i < 6; i++) cadre(P, i % 2 ? 7 : 8, W_(12.47), F + 1.25 + (i % 2) * 0.45 + r.pm(0.05), Z_(3.6 + i * 0.32), PI / 2, 0.3, 0.3, null);
    boite(I.bois, bois('#2a6aa8', 0.7), 13.0, 14.6, F + 1.55, F + 1.59, 5.5, 5.74); livres(P, W_(13.05), W_(13.9), F + 1.59, Z_(5.62)); ourson(W_(14.25), F + 1.59, Z_(5.62), 0.7, '#6a4a2a'); bocal(W_(14.5), F + 1.59, Z_(5.62), 0.16, '#3a8ac8');
    for (let a = 12.8; a < 17.6; a += 0.28) { const y = F + 2.62 - Math.sin((a - 12.8) / 4.8 * PI * 2) ** 2 * 0.14; P.tissu.style(toile(r.choix(['#c83a2a', '#2a6aa8', '#e8b820', '#3a8a4a', '#d85a8a']))).boite(0.13, 0.13, 0.008, { x: W_(a), y: y - 0.09, z: Z_(5.66), rz: PI / 4, ch: 0 }); }
    tige(P.tole, peint('#e8e0cc', 0), [W_(12.7), F + 2.6, Z_(5.66)], [W_(17.7), F + 2.6, Z_(5.66)], 0.004);
    modele('painted_wooden_cabinet', W_(15.6), F, Z_(5.4), 0, { e: 0.85 }); meuble(W_(15.6), Z_(5.4), 0).dur(-0.5, 0.5, -0.26, 0.3, 1.0); lampe(W_(15.35), F + 1.0, Z_(5.4), '#f0b0a0'); cadre(P, 2, W_(15.85), F + 1.15, Z_(5.45), 0, 0.24, 0.3);
    suspension(W_(15.2), Z_(2.9), F + 2.35, '#2a6aa8');
    loot(W_(17.4), F + 0.62, Z_(1.5), 'bandage', 1); loot(W_(13.3), F + 0.57, Z_(4.7), 'conserve', 1);
  }

  // ---------------------------------------------------------------- la chambre des parents
  function parents() {
    tapis(14.0, 17.2, 7.6, 10.6, '#7a3a4a', '#c8a050', '#e8d8b0');
    lit(meuble(W_(16.62), Z_(9.0), -PI / 2), 1.7, '#7a2a28', ['#d8b878', '#a8342c', '#5a7a6a', '#e8dcc4', '#c87a38']);
    for (const b of [7.72, 10.32]) { const f = meuble(W_(17.45), Z_(b), -PI / 2); f.b(I.bois, bois('#7a4a28', 0.55), -0.24, 0.24, 0.06, 0.6, -0.2, 0.2, 0.01); f.b(I.bois, bois('#7a4a28', 0.4), -0.27, 0.27, 0.6, 0.64, -0.23, 0.23); f.b(P.tole, peint('#c8a860', 0.1, 0.3, 0.8), -0.05, 0.05, 0.42, 0.45, 0.2, 0.23); f.dur(-0.27, 0.27, -0.23, 0.23, 0.66); lampe(f.x + 0.04, F + 0.64, f.z - 0.05); cadre(P, b > 9 ? 1 : 2, f.x - 0.08, F + 0.76, f.z + 0.14, -PI / 2, 0.14, 0.18); }
    cadre(P, 1, W_(17.72), F + 1.75, Z_(9.0), -PI / 2, 0.75, 0.6, '#c8a050');
    armoire(meuble(W_(13.5), Z_(11.47), 0), 1.5);
    // le coffre au pied du lit
    { const f = meuble(W_(15.2), Z_(9.0), -PI / 2); f.b(I.bois, bois('#6a3a1c', 0.5), -0.6, 0.6, 0, 0.4, -0.22, 0.22, 0.02); f.b(I.bois, bois(SOMBRE, 0.5), -0.63, 0.63, 0.4, 0.47, -0.25, 0.25, 0.03); for (const u of [-0.4, 0.4]) f.b(P.tole, peint('#2a2622', 0.3), u - 0.025, u + 0.025, 0, 0.48, -0.26, 0.26); f.b(I.tissu, toile('#c8b898'), -0.3, 0.15, 0.47, 0.57, -0.16, 0.16, 0.03); f.dur(-0.63, 0.63, -0.25, 0.25, 0.5); }
    // la coiffeuse et son miroir
    { const f = meuble(W_(14.55), Z_(6.2), PI); f.b(I.bois, bois('#8a5a30', 0.5), -0.55, 0.55, 0.72, 0.8, -0.24, 0.24, 0.01); for (const u of [-0.5, 0.44]) for (const v of [-0.2, 0.14]) f.b(I.bois, bois('#8a5a30', 0.55), u, u + 0.06, 0, 0.72, v, v + 0.06); f.b(I.bois, bois('#8a5a30', 0.8), -0.4, 0.4, 0.6, 0.72, -0.2, 0.2); f.b(I.bois, bois(SOMBRE, 0.5), -0.36, 0.36, 0.86, 1.72, -0.23, -0.19, 0.01); f.b(I.tole, peint('#a8c0c8', 0, 0.04, 0.95), -0.3, 0.3, 0.92, 1.66, -0.19, -0.185); for (let i = 0; i < 6; i++) { const [x, z] = f.pt(-0.42 + i * 0.16, -0.02 + r.pm(0.1)); tige(P.tole, peint(r.choix(['#c86a8a', '#6a9ac8', '#d8a828', '#8a3a5a']), 0, 0.1, 0.5), [x, F + 0.8, z], [x, F + 0.86 + r() * 0.12, z], 0.03, 0.016, 8); } f.b(P.bois, bois('#c89858', 0.2), 0.2, 0.46, 0.8, 0.86, 0.02, 0.2); f.dur(-0.55, 0.55, -0.24, 0.24, 0.85); modele('painted_wooden_chair_01', f.x, F, f.z - 0.62, 0.2); rond(f.x, f.z - 0.62, 0.24, 0.95); }
    // le berceau
    { const f = meuble(W_(13.0), Z_(7.6), 0.15); for (const v of [-0.42, 0.42]) f.dans(I.bois, l => l.style(bois(MIEL, 0.4)).tube([V(-0.34, 0.1, v), V(-0.15, 0.03, v), V(0.15, 0.03, v), V(0.34, 0.1, v)], 0.022, { seg: 6, pas: 0.08 })); f.b(I.bois, bois(MIEL, 0.4), -0.26, 0.26, 0.18, 0.24, -0.46, 0.46); for (const u of [-0.28, 0.24]) f.b(I.bois, bois(MIEL, 0.5), u, u + 0.04, 0.2, 0.55, -0.46, 0.46); for (const v of [-0.48, 0.44]) f.b(I.bois, bois(MIEL, 0.5), -0.28, 0.28, 0.06, v < 0 ? 0.75 : 0.58, v, v + 0.04); f.b(I.tissu, toile('#f0ead8'), -0.24, 0.24, 0.24, 0.34, -0.44, 0.44, 0.04); f.b(I.tissu, toile('#8ab8d8'), -0.23, 0.23, 0.3, 0.38, -0.08, 0.43, 0.04); f.dur(-0.34, 0.34, -0.48, 0.48, 0.75); }
    modele('Rockingchair_01', W_(15.35), F - 0.1, Z_(11.05), PI - 0.4); rond(W_(15.35), Z_(11.05), 0.36, 1.0);
    modele('vintage_suitcase', W_(16.5), F, Z_(11.55), PI, { e: 0.7 }); meuble(W_(16.5), Z_(11.55), 0).dur(-0.55, 0.55, -0.1, 0.1, 0.4);
    modele('potted_plant_02', W_(17.35), F, Z_(6.35), 3); rond(W_(17.35), Z_(6.35), 0.28, 0.9);
    cadre(P, 4, W_(12.47), F + 1.65, Z_(7.4), PI / 2, 0.6, 0.45); cadre(P, 3, W_(16.6), F + 1.7, Z_(5.87), PI, 0.55, 0.45, '#c8a050');
    suspension(W_(14.9), Z_(9.0), F + 2.4, '#d8b0a4');
    loot(W_(17.45), F + 0.66, Z_(7.85), 'bandage', 2); loot(W_(15.2), F + 0.58, Z_(9.35), 'argent', 60); loot(W_(14.3), F + 0.82, Z_(6.2), 'cle', 1);
  }

  // ================================================================ la grange : rouge, toit brisé, grande porte ouverte à l'ouest
  function grange() {
    const { x0, x1, z0, z1 } = GRANGE, h = 3.9, e = 0.16, pw = 2.2, ph = 3.5;
    const planches = (axe, c, u0, u1, y0, y1, trous, dedans_ = '#8a5a30') => {
      for (const [p, q, a, b] of decoupe(u0, u1, y0, y1, trous)) { const B = axe === 'x' ? [p, q, c - e / 2, c + e / 2] : [c - e / 2, c + e / 2, p, q]; solide(blocs, ...B, a < 0.1 ? -1 : a, b); const m = axe === 'x' ? [p, q, c - e / 2 + 0.03, c + e / 2 - 0.03] : [c - e / 2 + 0.03, c + e / 2 - 0.03, p, q]; bx(X.bois, bois(dedans_, 0.25), m[0], m[1], a, b, m[2], m[3]); }
      const sens = axe === 'x' ? (c < 0 ? -1 : 1) : (c < (x0 + x1) / 2 ? -1 : 1);
      for (let u = u0; u < u1 - 0.01; u += 0.28) { const v = Math.min(u1, u + 0.28); for (const [p, q, a, b] of decoupe(u, v, y0, y1, trous)) { const d = c + sens * (e / 2), B = axe === 'x' ? [p + 0.008, q - 0.008, d - 0.02, d + 0.02] : [d - 0.02, d + 0.02, p + 0.008, q - 0.008]; bx(X.bois, bois(r() < 0.5 ? ROUGE : ROUGE2, r.entre(0.86, 0.93)), B[0], B[1], a - (a < 0.1 ? 0.15 : 0), b, B[2], B[3]); } }
    };
    planches('z', x0, z0, z1, 0, h, [[-pw, pw, 0, ph]]); planches('z', x1, z0, z1, 0, h, [[-4.6, -3.4, 1.3, 2.3], [3.4, 4.6, 1.3, 2.3]]);
    planches('x', z0, x0, x1, 0, h, [[133, 134.4, 1.3, 2.3], [136.4, 137.8, 1.3, 2.3]]); planches('x', z1, x0, x1, 0, h, [[133, 134.4, 1.3, 2.3], [136.4, 137.8, 1.3, 2.3]]);
    // le blanc : angles, linteaux, fenêtres, croix
    const blanc = () => bois(BLANC, 0.92);
    for (const x of [x0 - 0.13, x1 - 0.03]) for (const z of [z0 - 0.13, z1 - 0.03]) bx(X.bois, blanc(), x, x + 0.16, -0.1, h, z, z + 0.16);
    for (const s of [-1, 1]) bx(X.bois, blanc(), x0 - 0.14, x0 + 0.08, 0, ph + 0.18, s * pw - (s > 0 ? 0 : 0.18), s * pw + (s > 0 ? 0.18 : 0));
    bx(X.bois, blanc(), x0 - 0.15, x0 + 0.08, ph, ph + 0.2, -pw - 0.2, pw + 0.2); bx(X.bois, blanc(), x0 - 0.14, x0 - 0.08, h - 0.1, h + 0.06, z0, z1);
    for (const [axe, c, u0, u1] of [['x', z0, 133, 134.4], ['x', z0, 136.4, 137.8], ['x', z1, 133, 134.4], ['x', z1, 136.4, 137.8], ['z', x1, -4.6, -3.4], ['z', x1, 3.4, 4.6]]) {
      const s = axe === 'x' ? (c < 0 ? -1 : 1) : 1, d = c + s * 0.13, p = (lot, st, a, b, y0, y1) => axe === 'x' ? bx(lot, st, a, b, y0, y1, d - 0.03, d + 0.03) : bx(lot, st, d - 0.03, d + 0.03, y0, y1, a, b);
      for (const u of [u0 - 0.1, u1, (u0 + u1) / 2 - 0.03]) p(X.bois, blanc(), u, u + (Math.abs(u - (u0 + u1) / 2 + 0.03) < 0.01 ? 0.06 : 0.1), 1.3, 2.3); for (const y of [1.2, 1.77, 2.3]) p(X.bois, blanc(), u0 - 0.1, u1 + 0.1, y, y + (y === 1.77 ? 0.06 : 0.1));
      if (axe === 'x') vitre(u0, c, u1, c, 1.3, 2.3); else vitre(c, u0, c, u1, 1.3, 2.3);
    }
    // les deux vantaux ouverts, rabattus contre la façade, avec leur croix blanche
    for (const s of [-1, 1]) {
      const za = s * (pw + 0.22), zb = s * (pw + 0.22 + pw - 0.05), xa = x0 - 0.2, zm = (za + zb) / 2, l = Math.abs(zb - za);
      for (let z = Math.min(za, zb); z < Math.max(za, zb) - 0.01; z += 0.28) bx(X.bois, bois(ROUGE, 0.9), xa - 0.04, xa + 0.02, 0.06, ph, z + 0.006, Math.min(Math.max(za, zb), z + 0.28) - 0.006);
      for (const y of [0.18, ph / 2, ph - 0.2]) bx(X.bois, blanc(), xa - 0.08, xa - 0.04, y - 0.07, y + 0.07, zm - l / 2, zm + l / 2);
      for (const u of [za, zb]) bx(X.bois, blanc(), xa - 0.081, xa - 0.041, 0.1, ph - 0.12, u - 0.07, u + 0.07);
      for (const [ya, yb] of [[0.18, ph / 2], [ph / 2, ph - 0.2]]) for (const k of [-1, 1]) X.bois.style(blanc()).barre(V(xa - 0.063, ya, zm - k * l / 2), V(xa - 0.063, yb, zm + k * l / 2), 0.13, 0.035, { r });
      solide(blocs, xa - 0.08, xa + 0.02, Math.min(za, zb), Math.max(za, zb), -1, ph);
    }
    bx(X.tole, peint('#2a2622', 0.3), x0 - 0.22, x0 - 0.16, ph + 0.2, ph + 0.27, -pw * 2 - 0.2, pw * 2 + 0.2);
    // toit brisé : profil selon z
    const prof = [[z0 - 0.45, h - 0.15], [z0 + 2.4, h + 2.1], [0, h + 3.3], [z1 - 2.4, h + 2.1], [z1 + 0.45, h - 0.15]];
    const haut = z => { for (let i = 0; i < 4; i++) if (z <= prof[i + 1][0]) { const [a, ya] = prof[i], [b, yb] = prof[i + 1]; return ya + (yb - ya) * (z - a) / (b - a); } return h; };
    for (let i = 0; i < 4; i++) {
      const [za, ya] = prof[i], [zb, yb] = prof[i + 1], l = Math.hypot(zb - za, yb - ya), n = Math.ceil(l / 0.42), pente = V(0, yb - ya, zb - za).normalize(), dessus = V(0, Math.abs(zb - za), za < zb ? -(yb - ya) : yb - ya).normalize();
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, y = ya + (yb - ya) * t, z = za + (zb - za) * t; X.bois.style(bois('#3e3a38', r.entre(0.6, 0.85))).barre(V(x0 - 0.45, y + dessus.y * 0.05, z + dessus.z * 0.05), V(x1 + 0.45 + r.pm(0.03), y + dessus.y * 0.05, z + dessus.z * 0.05), l / n * 1.18, 0.045, { haut: pente, r, courbe: 0.004 }); }
      for (const x of [x0 - 0.42, x1 + 0.42]) X.bois.style(blanc()).barre(V(x, ya, za), V(x, yb, zb), 0.2, 0.06, { r });
    }
    for (let i = -3; i < 3; i++) solide(tabliers, x0, x1, i * 2.3, (i + 1) * 2.3, h + 2.1 - Math.max(0, Math.abs(i + 0.5) - 1) * 1.1, h + 2.4);
    // pignons : planches rouges suivant le toit, porte du fenil
    for (const [x, s] of [[x0, -1], [x1, 1]]) for (let z = z0; z < z1 - 0.01; z += 0.28) { const zc = Math.min(z1, z + 0.28), top = Math.min(haut(z), haut(zc)) - 0.03; const porte = s < 0 && zc > -0.9 && z < 0.9; for (const [a, b] of porte ? [[h, h + 0.3], [h + 1.9, top]] : [[h, top]]) if (b - a > 0.05) bx(X.bois, bois(r() < 0.5 ? ROUGE : ROUGE2, 0.9), x + s * 0.06, x + s * 0.11, a, b, z + 0.008, zc - 0.008); }
    for (const z of [-0.98, 0.9]) bx(X.bois, blanc(), x0 - 0.14, x0 - 0.05, h + 0.22, h + 1.98, z, z + 0.09); for (const y of [h + 0.22, h + 1.89]) bx(X.bois, blanc(), x0 - 0.14, x0 - 0.05, y, y + 0.09, -0.98, 0.98);
    for (const k of [-1, 1]) X.bois.style(blanc()).barre(V(x0 - 0.1, h + 0.3, -k * 0.9), V(x0 - 0.1, h + 1.9, k * 0.9), 0.09, 0.03, { r });
    bx(X.tole, peint('#0a0807', 0, 0.95), x0 + 0.02, x0 + 0.05, h + 0.28, h + 1.92, -0.9, 0.9);
    for (let i = 0; i < 30; i++) X.tissu.style(toile(r.choix(['#c8a040', '#b89030', '#d8b858']))).boite(r.entre(0.1, 0.5), 0.02, 0.02, { x: x0 - 0.08 + r.pm(0.06), y: h + 0.3 + r() * 0.12, z: r.pm(0.85), ry: r() * 3, rz: r.pm(0.4), ch: 0 });
    // potence à poulie, enseigne, girouette
    tige(X.tole, peint('#2a2622', 0.3), [x0 + 0.1, h + 2.4, 0], [x0 - 0.7, h + 2.4, 0], 0.04); tige(X.tissu, toile('#c8b080'), [x0 - 0.62, h + 2.4, 0], [x0 - 0.62, h + 1.2, 0], 0.012); X.tole.style(peint('#3a3632', 0.4)).boite(0.06, 0.2, 0.16, { x: x0 - 0.62, y: h + 2.3, z: 0, ch: 0.02 });
    cadre(X, 13, x0 - 0.28, h - 0.02, 0, -PI / 2, 2.6, 0.62, BLANC);
    { const y = h + 3.35, x = (x0 + x1) / 2; tige(X.tole, peint('#1a1816', 0.2), [x, y, 0], [x, y + 0.9, 0], 0.02); for (const [u, v] of [[0.4, 0], [0, 0.4]]) tige(X.tole, peint('#1a1816', 0.2), [x - u, y + 0.4, -v], [x + u, y + 0.4, v], 0.012); const coq = peint('#a8301e', 0.2, 0.5, 0.4); X.tole.style(coq).boite(0.34, 0.16, 0.02, { x, y: y + 0.95, z: 0, ch: 0 }); X.tole.boite(0.1, 0.14, 0.02, { x: x + 0.17, y: y + 1.08, z: 0, ch: 0 }); X.tole.boite(0.08, 0.28, 0.02, { x: x - 0.2, y: y + 1.04, z: 0, rz: 0.6, ch: 0 }); }
    emprises.push([x0, x1, z0, z1]);

    // ---- dedans : poteaux, poutres, fenil, stalles, foin, établi, outils
    const poutre = () => bois('#6a4424', 0.25);
    for (const x of [132.6, 136.4]) for (const z of [-3.6, 3.6]) { bx(X.bois, poutre(), x - 0.1, x + 0.1, -0.1, h, z - 0.1, z + 0.1); rond(x, z, 0.13, h); }
    for (const x of [132.6, 136.4, x1 - 0.2]) bx(X.bois, poutre(), x - 0.08, x + 0.08, h - 0.2, h, z0, z1);
    // le fenil, au fond
    for (let z = z0 + 0.1; z < z1 - 0.1; z += 0.3) bx(X.bois, poutre(), 136.4, x1 - 0.08, h, h + 0.06, z, z + 0.29);
    for (const x of [137.4, 138.65]) for (let z = -5.9; z < 6; z += 0.72) { const n = r() < 0.25 ? 0 : r() < 0.65 ? 1 : 2; for (let k = 0; k < n; k++) botte(x + r.pm(0.08), h + 0.285 + k * 0.45, z + r.pm(0.05), r.pm(0.15)); }
    // l'échelle du fenil
    for (const z of [-5.35, -4.85]) tige(X.bois, poutre(), [135.7, 0, z], [136.4, h + 0.5, z], 0.035); for (let y = 0.35; y < h; y += 0.32) tige(X.bois, poutre(), [135.7 + y / (h + 0.5) * 0.7, y, -5.35], [135.7 + y / (h + 0.5) * 0.7, y, -4.85], 0.02);
    // deux stalles à chevaux contre le mur de l'est
    const stalle = z => { for (const y of [0.35, 0.75, 1.15]) bx(X.bois, poutre(), 137.2, x1 - 0.1, y, y + 0.16, z - 0.05, z + 0.05); bx(X.bois, poutre(), 137.1, 137.26, -0.1, 1.5, z - 0.08, z + 0.08); solide(blocs, 137.1, x1 - 0.1, z - 0.07, z + 0.07, -1, 1.35); };
    for (const z of [-2.2, 1.0, 4.2]) stalle(z);
    for (const [z, k] of [[-0.6, 0], [2.6, 1]]) { bete(betes.zebre, 138.3, z, -PI / 2, 1.1, ROBES[k]); bx(X.bois, bois(SOMBRE, 0.4), x1 - 0.55, x1 - 0.1, 0.75, 1.05, z - 0.8, z + 0.8); for (let i = 0; i < 30; i++) X.tissu.style(toile('#c8a040')).boite(r.entre(0.1, 0.35), 0.015, 0.015, { x: x1 - 0.33 + r.pm(0.14), y: 1.07 + r() * 0.07, z: z + r.pm(0.7), ry: r() * 3, rz: r.pm(0.4), ch: 0 }); }
    // bottes de foin
    for (const [x, y, z, ry] of [[130.1, 0.25, 5.9, 0], [131.1, 0.25, 5.85, 0.05], [132.1, 0.25, 5.9, -0.04], [130.6, 0.71, 5.9, 0.08], [131.6, 0.71, 5.85, -0.06], [131.1, 1.17, 5.9, 0], [135.3, 0.25, 6.0, PI / 2 + 0.1], [135.4, 0.71, 5.9, PI / 2 - 0.1]]) botte(x, y, z, ry);
    solide(blocs, 129.6, 132.65, 5.4, z1, -1, 1.4); solide(blocs, 134.9, 135.75, 5.4, z1, -1, 0.95);
    // l'établi et le mur aux outils
    { const f = meuble(131.6, z0 + 0.52, 0, 0.06); f.b(X.bois, poutre(), -1.3, 1.3, 0.85, 0.94, -0.36, 0.36); for (const u of [-1.2, 1.12]) for (const v of [-0.3, 0.24]) f.b(X.bois, poutre(), u, u + 0.08, -0.1, 0.85, v, v + 0.08); f.b(X.bois, bois('#8a6a44', 0.3), -1.25, 1.25, 0.3, 0.36, -0.32, 0.3); f.dur(-1.3, 1.3, -0.36, 0.36, 0.95); dehorsModele('bench_vice_01', 130.6, 1.09, z0 + 0.72, 0); dehorsModele('metal_toolbox', 132.4, 1.0, z0 + 0.5, 0.2); dehorsModele('metal_jerrycan', 132.9, 0.42, z0 + 0.5, 0.4, { e: 0.8 }); loot(131.9, 1.02, z0 + 0.6, 'ferraille', 9); loot(131.0, 1.02, z0 + 0.65, 'planches', 12); }
    for (let i = 0; i < 6; i++) outil(130.2 + i * 0.5 + (i > 2 ? 2.3 : 0), z0 + 0.14, i);
    dehorsModele('wooden_barrels_01', 134.4, 0.05, -5.6, 0.4, { e: 0.7 }); solide(blocs, 133.5, 135.4, z0, -5.0, -1, 0.75);
    dehorsModele('wooden_crate_02', 130.0, 0.07, -4.4, 0.1); rond(130.0, -4.4, 0.45, 0.55); loot(130.0, 0.55, -4.4, 'essence', 2);
    // lanternes pendues
    for (const [x, z] of [[132.6, -1.8], [136.4, 1.8]]) { tige(X.tole, peint('#1a1816', 0.2), [x, h - 0.2, z], [x, 2.7, z], 0.008); X.lueur.style(feu('#ffb040', 6)).boite(0.12, 0.18, 0.12, { x, y: 2.56, z, ch: 0.03 }); X.tole.style(peint('#1a1816', 0.2)).boite(0.17, 0.04, 0.17, { x, y: 2.68, z, ch: 0.01 }); X.tole.boite(0.15, 0.04, 0.15, { x, y: 2.45, z, ch: 0.01 }); lampes.push({ w: V(x, 2.55, z), c: [1.6, 0.9, 0.35] }); }
    // paille au sol
    for (let i = 0; i < 900; i++) { const x = r.entre(x0 + 0.3, x1 - 0.3), z = r.entre(z0 + 0.3, z1 - 0.3); X.tissu.style(toile(r.choix(['#c8a040', '#a88830', '#d8b858', '#8a7028']))).boite(r.entre(0.12, 0.4), 0.006, 0.014, { x, y: H(x, z) + 0.012, z, ry: r() * 3.14, ch: 0 }); }
  }
  /** Un outil pendu au mur : fourche, pelle, râteau, faux, hache, scie. */
  function outil(x, z, k) {
    const m = bois('#b88a50', 0.15), fer = peint('#4a4640', 0.35, 0.4, 0.8);
    tige(X.bois, m, [x, 1.2, z], [x, 2.6, z], 0.022);
    if (k === 0) { bx(X.tole, fer, x - 0.14, x + 0.14, 1.16, 1.2, z - 0.015, z + 0.015); for (const u of [-0.13, -0.045, 0.045, 0.13]) bx(X.tole, fer, x + u - 0.008, x + u + 0.008, 0.82, 1.16, z - 0.01, z + 0.01); }
    else if (k === 1) bx(X.tole, fer, x - 0.12, x + 0.12, 0.88, 1.22, z - 0.012, z + 0.012, 0.01);
    else if (k === 2) { bx(X.tole, fer, x - 0.24, x + 0.24, 1.18, 1.22, z - 0.015, z + 0.015); for (let u = -0.22; u <= 0.22; u += 0.055) bx(X.tole, fer, x + u - 0.006, x + u + 0.006, 1.09, 1.18, z - 0.008, z + 0.008); }
    else if (k === 3) X.tole.style(fer).tube([V(x, 2.58, z + 0.02), V(x + 0.28, 2.64, z + 0.03), V(x + 0.52, 2.48, z + 0.03)], 0.016, { seg: 5, pas: 0.08 });
    else if (k === 4) { bx(X.tole, fer, x - 0.02, x + 0.17, 2.44, 2.58, z - 0.02, z + 0.02, 0.008); }
    else { bx(X.tole, peint('#8a8c86', 0.25, 0.3, 0.9), x + 0.1, x + 0.24, 1.3, 2.2, z - 0.004, z + 0.004); bx(X.bois, m, x + 0.08, x + 0.26, 2.2, 2.36, z - 0.02, z + 0.02, 0.02); }
  }
  /** Botte de foin rectangulaire et ses deux ficelles. */
  function botte(x, y, z, ry = 0) { X.tissu.style(toile(r.choix(['#c8a040', '#b8922c', '#d0ac4c']))).boite(0.96, 0.45, 0.55, { x, y, z, ry, ch: 0.07 }); for (const u of [-0.24, 0.24]) X.tissu.style(toile('#6a4a1c')).boite(0.022, 0.462, 0.562, { x: x + u * Math.cos(ry), y, z: z - u * Math.sin(ry), ry, ch: 0 }); for (let i = 0; i < 14; i++) X.tissu.style(toile('#d8b858')).boite(r.entre(0.08, 0.2), 0.008, 0.008, { x: x + r.pm(0.4), y: y + 0.23 + r() * 0.03, z: z + r.pm(0.25), ry: r() * 3, rz: r.pm(0.5), ch: 0 }); }

  // ================================================================ les bêtes
  const ROBES = [['#7a3a18', '#5a2a12', 0.8], ['#c8b8a0', '#5a3418', 0.52], ['#221a16', '#d8d0c0', 0.72], ['#e0d8c8', '#181412', 0.5]];
  /** Robe tachetée : fond, taches, seuil des taches (1 : unie). */
  function robe(a, b, t, k) {
    const u = { uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uT: { value: t }, uF: { value: k } };
    return equiper(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { nom: 'robe', uniforms: u, sommetDecl: 'varying vec3 vR;', sommet: 'vR = position;', decl: 'varying vec3 vR; uniform vec3 uA, uB; uniform float uT, uF;',
      surface: '{ vec3 p = vR; float n = texture2D(gBruit, p.zy * uF + p.x * 0.37).r * 0.7 + texture2D(gBruit, p.xz * uF * 1.7).g * 0.3; vec3 c = mix(uA, uB, smoothstep(uT - 0.02, uT + 0.02, n)); c *= 0.78 + 0.45 * texture2D(gBruit, p.zy * 7.0 + p.x * 3.0).b; c = mix(c, vec3(0.025, 0.02, 0.018), smoothstep(0.085, 0.07, p.y)); diffuseColor.rgb = c; }' });
  }
  const geos = new Map(), tetes = [];
  /** Une bête posée en (x, z), le museau vers ry. */
  function bete(q, x, z, ry, k, [a, b, t], { f = 1.1, r: rr = 0.42, long = 0.55 } = {}) {
    let g = geos.get(q); if (!g) { g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q.normal, 3)); const nb = q.index.length; /* les bêtes se regardent de loin : 7000 triangles chacune suffisent */ g.setIndex(new THREE.BufferAttribute(nb > 21000 ? MeshoptSimplifier.simplify(new Uint32Array(q.index), q.position, 3, 21000, 0.03)[0] : q.index, 1)); g.computeBoundingSphere(); geos.set(q, g); }
    const o = new THREE.Mesh(g, robe(a, b, t, f)); o.position.set(x, H(x, z) - 0.02, z); o.rotation.y = ry; o.scale.setScalar(k); o.castShadow = o.receiveShadow = true; o.name = 'bete'; groupe.add(o); tetes.push({ o, p: r() * 7, k });
    for (const s of [-long, long]) rond(x + Math.sin(ry) * s * k, z + Math.cos(ry) * s * k, rr * k, 1.4);
  }
  function poule(x, z, ry, c) {
    const y = H(x, z); X.tissu.style(toile(c)).dans([x, y, z, ry], l => { l.boite(0.17, 0.16, 0.26, { y: 0.19, ch: 0.07 }); l.boite(0.1, 0.14, 0.09, { y: 0.31, z: 0.11, ch: 0.04 }); l.boite(0.04, 0.16, 0.12, { y: 0.29, z: -0.16, rx: -0.6, ch: 0.015 }); for (const s of [-1, 1]) l.boite(0.03, 0.09, 0.17, { x: s * 0.095, y: 0.2, z: -0.01, ch: 0.012 }); });
    X.tole.style(peint('#d8901c', 0, 0.6)).dans([x, y, z, ry], l => { l.boite(0.025, 0.022, 0.05, { y: 0.32, z: 0.175, ch: 0.006 }); for (const s of [-1, 1]) { l.boite(0.016, 0.13, 0.016, { x: s * 0.045, y: 0.065, ch: 0 }); l.boite(0.05, 0.01, 0.07, { x: s * 0.045, y: 0.005, z: 0.015, ch: 0 }); } });
    X.tissu.style(toile('#b8201c')).dans([x, y, z, ry], l => l.boite(0.018, 0.045, 0.07, { y: 0.4, z: 0.11, ch: 0.006 }));
  }

  // ================================================================ le dehors
  function dehors_() {
    // le chemin qui prolonge la rue des Pommiers, et la terre battue de la cour
    const pose = (x, z, dy) => Math.max(H(x, z), H(x + 0.4, z), H(x - 0.4, z), H(x, z + 0.4), H(x, z - 0.4)) + dy;
    const terre = (c, o = {}) => deco('terre', c, { e: 0.55, rug: 0.95, sale: 0.35, ...o });
    {
      const pts = []; for (let i = 0; i < CHEMIN.length - 1; i++) { const [ax, az] = CHEMIN[i], [bX, bz] = CHEMIN[i + 1], n = Math.ceil(Math.hypot(bX - ax, bz - az)); for (let k = 0; k < n; k++) pts.push([ax + (bX - ax) * k / n, az + (bz - az) * k / n]); } pts.push(CHEMIN[CHEMIN.length - 1]);
      X.deco.style(terre('#b08a62')); let av = null;
      for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], q = Array.from({ length: 7 }, (_, k) => { const d = -1.5 + k * 0.5, x = pts[i][0] + n[0] * d, z = pts[i][1] + n[1] * d; return X.deco.sommet(V(x, pose(x, z, k === 0 || k === 6 ? 0.004 : 0.026), z), V(0, 1, 0), x, z); }); if (av) for (let k = 0; k < 6; k++) { X.deco.tri(av[k], av[k + 1], q[k + 1]); X.deco.tri(av[k], q[k + 1], q[k]); } av = q; }
    }
    const aire = (x0, x1, z0, z1, dy, st) => { const nx = Math.ceil((x1 - x0) / 0.8), nz = Math.ceil((z1 - z0) / 0.8); X.deco.style(st); const id = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx + (i && i < nx ? r.pm(0.12) : r.pm(0.3)), z = z0 + (z1 - z0) * j / nz + (j && j < nz ? r.pm(0.12) : r.pm(0.3)); id.push(X.deco.sommet(V(x, pose(x, z, i && i < nx && j && j < nz ? dy : 0.002), z), V(0, 1, 0), x, z)); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; X.deco.tri(id[a], id[a + 1], id[a + nx + 2]); X.deco.tri(id[a], id[a + nx + 2], id[a + nx + 1]); } };
    aire(107, 128.8, -7.2, 4.6, 0.014, terre('#a8845e'));
    // dalles jusqu'aux marches
    for (let z = -3.4; z > -7.4; z -= 0.6) bx(X.deco, deco('dalle', '#9a948a'), 116.6 + r.pm(0.05), 117.8 + r.pm(0.05), -0.02, H(117.2, z) + 0.05, z - 0.24, z + 0.24);

    // ---- la clôture de la ferme, son porche et son enseigne
    const Xa = RANCH.x0 + 0.4, Xb = RANCH.x1 - 0.4, Za = RANCH.z0 + 0.4, Zb = RANCH.z1 - 0.4;
    cloture([Xa, Za], [Xa, -12.4]); cloture([Xa, -7.4], [Xa, Zb]); cloture([Xa, Za], [Xb, Za]); cloture([Xb, Za], [Xb, Zb]); cloture([Xa, Zb], [Xb, Zb]);
    if (libre(Xa - 0.3, Xa + 0.3, -12.8, -7)) {
      for (const z of [-12.4, -7.4]) { bx(X.bois, bois(ROUGE2, 0.9), Xa - 0.17, Xa + 0.17, -0.2, 4.1, z - 0.17, z + 0.17, 0.03); bx(X.bois, bois(BLANC, 0.9), Xa - 0.2, Xa + 0.2, 4.1, 4.22, z - 0.2, z + 0.2); rond(Xa, z, 0.2, 4); }
      bx(X.bois, bois(ROUGE2, 0.9), Xa - 0.12, Xa + 0.12, 3.75, 3.98, -12.9, -6.9, 0.03); for (const z of [-11.4, -8.4]) tige(X.tole, peint('#1a1816', 0.2), [Xa, 3.75, z], [Xa, 3.52, z], 0.015);
      for (const ry of [-PI / 2, PI / 2]) cadre(X, 12, Xa + (ry < 0 ? -0.03 : 0.03), 3.1, -9.9, ry, 3.4, 0.85, null); bx(X.bois, bois(SOMBRE, 0.6), Xa - 0.03, Xa + 0.03, 2.64, 3.56, -11.65, -8.15);
      for (const s of [-1, 1]) X.tole.style(peint('#d8d0bc', 0.1, 0.7)).tube([V(Xa, 4.05, -9.9), V(Xa, 4.25, -9.9 + s * 0.35), V(Xa, 4.22, -9.9 + s * 0.8), V(Xa, 4.52, -9.9 + s * 1.05)], 0.035, { seg: 6, pas: 0.08 });
    }
    // boîte aux lettres
    { const x = 93.9, z = -7.0, y = H(x, z); bx(X.bois, bois(SOMBRE), x - 0.05, x + 0.05, y - 0.1, y + 1.05, z - 0.05, z + 0.05); X.tole.style(peint('#a8251c', 0.15, 0.4, 0.3)).boite(0.5, 0.3, 0.28, { x, y: y + 1.2, z, ch: 0.08 }); X.tole.style(peint('#e8b820', 0.1, 0.5)).boite(0.03, 0.22, 0.1, { x: x + 0.1, y: y + 1.36, z: z + 0.16, ch: 0 }); rond(x, z, 0.2, 1.4); }

    if (la('grange')) grange();
    // ---- le silo
    if (la('silo')) {
      const x = 137.4, z = -14, h = 8.4, y = H(x, z);
      X.tole.style(peint('#a8aca4', 0.3, 0.45, 0.6)).dans([x, y, z], l => { const prof = [[2.1, -0.1]]; for (let k = 0; k < 14; k++) { const a = k * h / 14; prof.push([2.1, a + 0.04], [2.16, a + 0.1], [2.1, a + 0.16]); } prof.push([2.1, h]); l.tour(prof, 32); });
      X.tole.style(peint('#a8251c', 0.25, 0.5, 0.4)).dans([x, y, z], l => l.tour([[2.28, h], [2.2, h + 0.25], [1.75, h + 0.9], [1.0, h + 1.35], [0.25, h + 1.55], [0.25, h + 1.8], [0, h + 1.85]], 32));
      for (const s of [-0.22, 0.22]) tige(X.tole, peint('#3a3632', 0.4), [x - 2.25, y, z + s], [x - 2.25, y + h, z + s], 0.025); for (let v = 0.4; v < h; v += 0.34) tige(X.tole, peint('#3a3632', 0.4), [x - 2.25, y + v, z - 0.22], [x - 2.25, y + v, z + 0.22], 0.016);
      rond(x, z, 2.2, h);
      loot(x - 2.7, y + 0.02, z + 1.4, 'bois', 6);
    }
    // ---- l'éolienne et son abreuvoir
    if (la('silo')) {
      const x = 134.5, z = -20.5, y = H(x, z), h = 8.5, fer = peint('#6a6e6a', 0.4, 0.45, 0.7);
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { tige(X.tole, fer, [x + u * 1.25, y - 0.1, z + v * 1.25], [x + u * 0.22, y + h, z + v * 0.22], 0.045); rond(x + u * 1.2, z + v * 1.2, 0.1, 2); }
      for (let i = 0; i < 4; i++) { const a = i / 4, b = (i + 1) / 4, k = t => 1.25 - t * 1.03, yy = t => y + t * h; for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { tige(X.tole, fer, [x + p[0] * k(b), yy(b), z + p[1] * k(b)], [x + q[0] * k(b), yy(b), z + q[1] * k(b)], 0.022, 0.022, 4); tige(X.tole, fer, [x + p[0] * k(a), yy(a), z + p[1] * k(a)], [x + q[0] * k(b), yy(b), z + q[1] * k(b)], 0.014, 0.014, 4); } }
      // la roue, qui tourne avec le vent, et sa queue
      const L = new Lot(); L.r = r; L.style(peint('#c8ccc4', 0.3, 0.4, 0.6)); for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; L.entrer(0, 0, 0, 0, 0, a); L.boite(0.26, 0.9, 0.015, { y: 0.88, ry: 0.5, ch: 0 }); L.boite(0.03, 0.5, 0.03, { y: 0.25, ch: 0 }); L.sortir(); } for (const k of [0.62, 1.28]) L.tube(Array.from({ length: 24 }, (_, i) => V(Math.cos(i / 24 * PI * 2) * k, Math.sin(i / 24 * PI * 2) * k, 0)), 0.014, { ferme: true, pas: 0.2, seg: 4 });
      helice = L.maillage(M.tole, 'helice'); helice.position.set(x - 0.5, y + h + 0.3, z); helice.rotation.order = 'YXZ'; helice.rotation.y = -PI / 2; groupe.add(helice);
      tige(X.tole, fer, [x - 0.5, y + h + 0.3, z], [x + 1.5, y + h + 0.3, z], 0.04); X.tole.style(peint('#a8251c', 0.2, 0.5, 0.3)).boite(0.8, 0.62, 0.02, { x: x + 1.7, y: y + h + 0.38, z, ch: 0 }); tige(X.tole, fer, [x, y + h - 0.1, z], [x, y + h + 0.35, z], 0.09);
      tige(X.tole, fer, [x, y, z], [x, y + h, z], 0.022);
      // la citerne
      X.bois.style(bois(ROUGE2, 0.7)).dans([x - 3.2, H(x - 3.2, z), z], l => l.tour([[0, 0.05], [1.0, 0.0], [1.08, 0.75], [0.98, 0.75], [0.94, 0.12]], 24)); X.tole.style(peint('#14201c', 0, 0.05, 0.6)).dans([x - 3.2, H(x - 3.2, z) + 0.6, z], l => l.tour([[0.97, 0], [0, 0]], 24)); for (const v of [0.18, 0.58]) X.tole.style(peint('#2a2622', 0.4)).dans([x - 3.2, H(x - 3.2, z) + v, z], l => l.tour([[1.035 + v * 0.07, 0], [1.05 + v * 0.07, 0.05]], 24)); rond(x - 3.2, z, 1.1, 0.8);
    }
    // ---- le potager
    if (la('potager')) {
      aire(98, 106, -22, -13.6, 0.022, terre('#74563a', { e: 1 }));
      cloture([97.2, -12.6], [101, -12.6], '#c8b898'); cloture([103, -12.6], [106.8, -12.6], '#c8b898'); cloture([106.8, -12.6], [106.8, -23.2], '#c8b898');
      for (let i = 0; i < 6; i++) { const z = -21.3 + i * 1.4; bx(X.deco, terre('#5c432e', { e: 1.2 }), 98.6, 105.4, -0.02, H(102, z) + 0.09, z - 0.22, z + 0.22);
        for (let x = 99; x < 105.3; x += i % 3 === 2 ? 0.8 : 0.52) { const y = H(x, z) + 0.08, u = x + r.pm(0.05);
          if (i % 3 === 0) { for (let k = 0; k < 6; k++) X.tissu.style(toile(k ? '#5a7a34' : '#7a9a48')).boite(0.2, 0.012, 0.14, { x: u + Math.cos(k) * 0.07, y: y + 0.07 + (k % 2) * 0.04, z: z + Math.sin(k) * 0.07, ry: -k, rz: 0.5, ch: 0 }); X.tissu.style(toile('#8aac5a')).boite(0.12, 0.11, 0.12, { x: u, y: y + 0.07, z, ch: 0.04 }); }
          else if (i % 3 === 1) { for (let k = 0; k < 5; k++) X.tissu.style(toile('#4a7a28')).boite(0.02, r.entre(0.16, 0.3), 0.05, { x: u + r.pm(0.03), y: y + 0.12, z: z + r.pm(0.03), rx: r.pm(0.5), rz: r.pm(0.5), ch: 0 }); X.tissu.style(toile('#d8701c')).boite(0.06, 0.05, 0.06, { x: u, y: y + 0.01, z, ch: 0.02 }); }
          else { tige(X.bois, bois('#8a6a44'), [u, y - 0.1, z], [u, y + 1.15, z], 0.016, 0.016, 5); for (let k = 0; k < 14; k++) X.tissu.style(toile(k < 10 ? '#3e6a24' : '#c8281c')).boite(k < 10 ? 0.16 : 0.07, k < 10 ? 0.012 : 0.07, k < 10 ? 0.11 : 0.07, { x: u + r.pm(0.13), y: y + 0.2 + r() * 0.75, z: z + r.pm(0.13), ry: r() * 6, rz: r.pm(0.6), ch: k < 10 ? 0 : 0.025 }); }
        } }
      dehorsModele('watering_can_metal_01', 101.4, H(101.4, -12.9), -13.2, 1.2); dehorsModele('rusted_spade_01', 105.9, H(105.9, -16) + 0.52, -16, 0.3, { rz: 0.12 });
      // l'épouvantail
      epouvantail(98.3, -17.5, PI / 2);
    }
    // ---- le poulailler
    if (la('poulailler')) {
      const x = 101, z = -5.6, y = H(x, z), f = meuble(x, z, 0, y);
      for (const u of [-0.75, 0.65]) for (const v of [-0.55, 0.45]) f.b(X.bois, bois(SOMBRE), u, u + 0.1, -0.1, 0.45, v, v + 0.1);
      f.b(X.bois, bois(ROUGE, 0.9), -0.85, 0.85, 0.45, 1.35, -0.62, 0.6); for (const s of [-1, 1]) f.dans(X.bois, l => l.style(bois('#3e3a38', 0.75)).boite(1.95, 0.06, 0.9, { y: 1.58, z: s * 0.36 - 0.01, rx: s * 0.55, ch: 0 })); for (const u of [-0.82, 0.78]) f.b(X.bois, bois(ROUGE2, 0.9), u, u + 0.04, 1.35, 1.6, -0.35, 0.33);
      f.b(X.tole, peint('#0c0a08', 0, 0.95), -0.2, 0.15, 0.52, 0.95, 0.6, 0.61); f.b(X.bois, bois(BLANC), -0.28, 0.23, 0.95, 1.02, 0.6, 0.63); for (const u of [-0.28, 0.17]) f.b(X.bois, bois(BLANC), u, u + 0.06, 0.48, 0.95, 0.6, 0.63);
      X.bois.style(bois(MIEL, 0.2)).barre(V(x - 0.02, y + 0.5, z + 0.62), V(x - 0.02, y + 0.03, z + 1.35), 0.28, 0.035, { haut: V(1, 0, 0), r });
      f.dur(-0.85, 0.85, -0.62, 0.6, 1.9, blocs);
      for (const [u, v, a, c] of [[99.7, -3.3, 0.4, '#e8e0cc'], [101.2, -2.6, 2.1, '#a8561c'], [102.6, -3.7, -1.2, '#e8e0cc'], [103.4, -5.4, 3.5, '#3a2a20'], [99.4, -6.8, 1.2, '#a8561c'], [102.4, -2.2, 5, '#c89040']]) poule(u, v, a, c);
      for (let i = 0; i < 40; i++) X.tole.style(peint('#d8b050', 0, 0.8)).boite(0.022, 0.012, 0.016, { x: 101.2 + r.pm(1.3), y: H(101, -3) + 0.01, z: -3.2 + r.pm(0.9), ry: r() * 3, ch: 0 });
      loot(101.9, y + 0.02, -4.5, 'conserve', 2);
    }
    // ---- la niche et le chien endormi devant
    { const x = 107.2, z = -6.6, y = H(x, z), f = meuble(x, z, PI / 2, y); f.b(X.bois, bois(ROUGE, 0.9), -0.42, 0.42, 0, 0.56, -0.5, 0.45); for (const s of [-1, 1]) f.dans(X.bois, l => l.style(bois('#3e3a38', 0.75)).boite(0.58, 0.05, 1.1, { x: s * 0.23, y: 0.7, rz: -s * 0.55, ch: 0 })); f.b(X.bois, bois(ROUGE2, 0.9), -0.26, 0.26, 0.56, 0.68, 0.42, 0.45); f.b(X.tole, peint('#0c0a08', 0, 0.95), -0.18, 0.18, 0, 0.4, 0.45, 0.46); f.dur(-0.45, 0.45, -0.55, 0.5, 0.85);
      const c = toile('#8a5a2a'); X.tissu.style(c).dans([108.5, H(108.5, -6.2), -6.2, 0.5], l => { l.boite(0.34, 0.24, 0.66, { y: 0.13, ch: 0.1 }); l.boite(0.22, 0.2, 0.24, { y: 0.17, z: 0.42, x: 0.04, ch: 0.08 }); l.boite(0.11, 0.09, 0.15, { y: 0.11, z: 0.58, x: 0.05, ch: 0.035 }); for (const s of [-1, 1]) { l.boite(0.07, 0.14, 0.04, { x: 0.04 + s * 0.12, y: 0.19, z: 0.4, rz: s * 0.5, ch: 0.015 }); l.boite(0.09, 0.08, 0.3, { x: s * 0.13, y: 0.04, z: 0.36, ch: 0.03 }); } l.boite(0.07, 0.07, 0.34, { x: -0.17, y: 0.05, z: -0.38, ry: 0.9, ch: 0.03 }); l.style(toile('#181410')).boite(0.045, 0.035, 0.03, { x: 0.05, y: 0.13, z: 0.66, ch: 0.01 }); }); rond(108.5, -6.2, 0.35, 0.35);
      assiette(108.9, H(108.9, -6.9) + 0.01, -6.9, 0.15, '#a8251c'); }
    // ---- le puits
    { const x = 103.5, z = 3.4, y = H(x, z); for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; for (let k = 0; k < 3; k++) { const b = a + k * 0.22; X.deco.style(deco('dalle', r.choix(['#9a8c7a', '#b0a08a', '#84766a']), { e: 1.4 })).boite(0.36, 0.23, 0.18, { x: x + Math.cos(b) * 0.75, y: y + 0.11 + k * 0.23, z: z + Math.sin(b) * 0.75, ry: -b - PI / 2, ch: 0.03 }); } } X.tole.style(peint('#0a1210', 0, 0.05, 0.6)).dans([x, y + 0.45, z], l => l.tour([[0.68, 0], [0, 0]], 18)); for (const s of [-1, 1]) bx(X.bois, bois(SOMBRE), x + s * 0.72 - 0.06, x + s * 0.72 + 0.06, y, y + 2.0, z - 0.06, z + 0.06); tige(X.bois, bois(SOMBRE), [x - 0.75, y + 1.55, z], [x + 0.75, y + 1.55, z], 0.05); for (const s of [-1, 1]) X.bois.style(bois(ROUGE, 0.9)).boite(1.8, 0.05, 0.7, { x, y: y + 2.18, z: z + s * 0.27, rx: s * 0.6, ch: 0 }); tige(X.tissu, toile('#c8b080'), [x + 0.1, y + 1.55, z], [x + 0.1, y + 1.05, z], 0.012); dehorsModele('wooden_bucket_01', x + 0.1, y + 0.5, z, 0.3); rond(x, z, 0.92, 1.0); loot(x - 1.25, y + 0.02, z, 'eau', 3); }
    // ---- la charrette, la réserve de bois, le billot, la table de pique-nique
    { const f = meuble(124, -4.6, 0.35, H(124, -4.6)); f.b(X.bois, bois(ROUGE, 0.75), -1.1, 1.1, 0.62, 0.7, -0.62, 0.62); for (const v of [-0.66, 0.6]) for (const y of [0.74, 0.94]) f.b(X.bois, bois(ROUGE, 0.8), -1.1, 1.1, y, y + 0.13, v, v + 0.05); for (const u of [-1.12, -0.05, 1.06]) for (const v of [-0.68, 0.62]) f.b(X.bois, bois(SOMBRE), u, u + 0.07, 0.62, 1.1, v, v + 0.06); for (const s of [-1, 1]) f.dans(X.bois, l => { l.style(bois(SOMBRE)).tube(Array.from({ length: 16 }, (_, i) => V(Math.cos(i / 16 * PI * 2) * 0.46, 0.47 + Math.sin(i / 16 * PI * 2) * 0.46, s * 0.75)), 0.045, { ferme: true, pas: 0.1, seg: 6 }); for (let i = 0; i < 6; i++) { const a = i / 6 * PI; l.cylindre(V(-Math.cos(a) * 0.45, 0.47 - Math.sin(a) * 0.45, s * 0.75), V(Math.cos(a) * 0.45, 0.47 + Math.sin(a) * 0.45, s * 0.75), 0.022, 0.022, 5); } }); f.dans(X.bois, l => { for (const s of [-0.35, 0.35]) l.style(bois(SOMBRE)).cylindre(V(1.1, 0.62, s), V(2.2, 0.15, s), 0.035, 0.03, 6); }); for (const [u, v] of [[-0.55, -0.2], [0.45, 0.1], [-0.05, 0.2]]) { const [x, z] = f.pt(u, v); botte(x, f.y + 0.92, z, 0.35 + r.pm(0.3)); } f.dur(-1.15, 1.15, -0.78, 0.78, 1.3, blocs); }
    { const x = 126.6, z = -8.6, y = H(x, z); for (let k = 0; k < 5; k++) for (let i = 0; i < 9 - (k > 2 ? k - 2 : 0); i++) { const u = x - 0.8 + i * 0.2 + (k > 2 ? (k - 2) * 0.1 : 0); tige(X.bois, bois(null), [u, y + 0.1 + k * 0.17, z - 0.35 + r.pm(0.03)], [u, y + 0.1 + k * 0.17, z + 0.35 + r.pm(0.03)], 0.095, 0.09, 8); } solide(blocs, x - 0.92, x + 0.92, z - 0.38, z + 0.38, -1, 0.95); X.bois.style(bois('#8a6a44', 0.2)).dans([124.8, H(124.8, -8.6), -8.6], l => l.tour([[0, 0], [0.32, 0], [0.28, 0.5], [0, 0.52]], 12)); tige(X.bois, bois('#b88a50', 0.15), [124.8, y + 0.56, -8.6], [125.25, y + 1.0, -8.5], 0.022); X.tole.style(peint('#4a4640', 0.3, 0.35, 0.85)).boite(0.06, 0.2, 0.16, { x: 124.8, y: y + 0.56, z: -8.6, rz: 0.8, ch: 0.01 }); rond(124.8, -8.6, 0.34, 0.55); loot(125.6, y + 0.02, -7.7, 'bois', 8); }
    dehorsModele('wooden_picnic_table', 112, H(112, -0.6), 2.2, PI / 2, { e: 0.9 }); solide(blocs, 110.8, 113.2, 1.25, 3.15, -1, 0.75); loot(112, H(112, 2.2) + 0.72, 2.2, 'conserve', 1);
    // tas de bottes rondes près de la grange
    for (const [x, z, y] of [[125.6, 7.6, 0.6], [126.9, 7.7, 0.6], [128.2, 7.6, 0.6], [126.25, 7.65, 1.65], [127.55, 7.65, 1.65]]) { X.tissu.style(toile(r.choix(['#c8a040', '#b8922c']))).dans([x, H(x, z) + y, z, 0, PI / 2], l => l.tour([[0, -0.55], [0.5, -0.55], [0.6, -0.45], [0.62, 0], [0.6, 0.45], [0.5, 0.55], [0, 0.55]], 16)); for (const k of [0.18, 0.4]) X.tissu.style(toile('#9a7424')).dans([x, H(x, z) + y, z - 0.562, 0, PI / 2], l => l.tour([[k, 0], [k + 0.025, 0]], 16)); }
    solide(blocs, 125.0, 128.8, 7.05, 8.25, -1, 1.9);
    // ---- l'enclos des bêtes
    if (la('enclos')) {
      cloture([99, 7.4], [108.4, 7.4]); cloture([112.4, 7.4], [121.6, 7.4]); cloture([99, 7.4], [99, 22]); cloture([121.6, 7.4], [121.6, 22]); cloture([99, 22], [121.6, 22]);
      // la barrière, restée ouverte
      for (const y of [0.35, 0.65, 0.95]) X.bois.style(bois(ROUGE, 0.85)).barre(V(108.4, y + 0.07, 7.4), V(106.0, y + 0.07, 9.8), 0.11, 0.035, { r });
      X.bois.barre(V(108.4, 0.4, 7.4), V(106.0, 1.05, 9.8), 0.09, 0.03, { r }); obstacles.push({ a: [108.4, 7.4], b: [106, 9.8], r: 0.07, y0: -0.5, y1: 1.15 });
      aire(106.5, 114.5, 6.4, 10.5, 0.018, terre('#8a6a4a'));
      // l'abreuvoir et le râtelier
      { const x = 101, z = 12, y = H(x, z); for (const [u0, u1, v0, v1] of [[-0.4, -0.32, -1.1, 1.1], [0.32, 0.4, -1.1, 1.1], [-0.32, 0.32, -1.1, -1.02], [-0.32, 0.32, 1.02, 1.1]]) bx(X.bois, bois(SOMBRE, 0.4), x + u0, x + u1, y + 0.1, y + 0.55, z + v0, z + v1); bx(X.tole, peint('#14201c', 0, 0.05, 0.6), x - 0.32, x + 0.32, y + 0.42, y + 0.44, z - 1.02, z + 1.02); solide(blocs, x - 0.4, x + 0.4, z - 1.1, z + 1.1, -1, y + 0.55); }
      { const x = 119.6, z = 18, y = H(x, z); for (const u of [-0.5, 0.5]) for (const v of [-1.1, 1.1]) bx(X.bois, bois(SOMBRE), x + u - 0.05, x + u + 0.05, y - 0.1, y + 1.5, z + v - 0.05, z + v + 0.05); for (const u of [-1, 1]) for (let v = -1; v <= 1.01; v += 0.2) tige(X.bois, bois(SOMBRE, 0.3), [x + u * 0.12, y + 0.55, z + v], [x + u * 0.5, y + 1.3, z + v], 0.018, 0.018, 5); for (let i = 0; i < 160; i++) X.tissu.style(toile(r.choix(['#c8a040', '#b89030', '#d8b858']))).boite(r.entre(0.15, 0.45), 0.014, 0.014, { x: x + r.pm(0.3), y: y + 0.85 + r() * 0.45, z: z + r.pm(1.0), ry: r() * 3, rz: r.pm(0.5), ch: 0 }); solide(blocs, x - 0.55, x + 0.55, z - 1.15, z + 1.15, -1, 1.3); }
      bete(betes.zebre, 103.4, 17.8, 2.4, 1.14, ROBES[2]); bete(betes.zebre, 111.6, 19.4, -1.9, 1.05, ROBES[1]); bete(betes.zebre, 104, 10.8, -1.2, 0.72, ROBES[0]);
      bete(betes.vache, 113.6, 12.6, 0.8, 1.06, ['#e4dccc', '#1c1612', 0.5], { f: 0.9, r: 0.48 }); bete(betes.vache, 117.4, 17.4, 2.1, 0.98, ['#e4dccc', '#6a3418', 0.53], { f: 1.0, r: 0.48 });
      for (const [x, z, a] of [[116.5, 10.4, -2.2], [118.8, 11.6, -0.6], [109.4, 15.4, 1.9], [117.6, 9.2, 2.9]]) bete(betes.mouton, x, z, a, 1.0, ['#d8ceb8', '#b0a68e', 0.55], { f: 3, r: 0.32, long: 0.3 });
    }
    // ---- le champ de maïs et de citrouilles
    if (la('champ')) {
      aire(124.6, 141, 10, 21.8, 0.02, terre('#7a5a3c', { e: 1 }));
      for (let z = 11; z < 17.5; z += 0.85) for (let x = 125.4; x < 140.6; x += 0.46) {
        if (r() < 0.07) continue; const u = x + r.pm(0.08), v = z + r.pm(0.06), y = H(u, v), h = r.entre(1.35, 1.95);
        tige(X.tissu, toile('#8a8a34'), [u, y - 0.05, v], [u + r.pm(0.06), y + h, v + r.pm(0.06)], 0.018, 0.008, 4);
        for (let k = 0; k < 4; k++) { const a = r() * 6.28, yy = y + 0.25 + k * h * 0.2; X.tissu.style(toile(r.choix(['#7a8a28', '#9a9438', '#b8a048', '#6a7a24']))).boite(0.48, 0.006, 0.07, { x: u + Math.cos(a) * 0.2, y: yy + 0.1, z: v - Math.sin(a) * 0.2, ry: a, rz: 0.45 - r() * 0.9, ch: 0 }); }
        if (r() < 0.5) tige(X.tissu, toile('#d8a828'), [u + 0.03, y + h * 0.55, v], [u + 0.09, y + h * 0.55 + 0.2, v + 0.02], 0.032, 0.014, 6);
        tige(X.tissu, toile('#c8b060'), [u, y + h, v], [u + r.pm(0.05), y + h + 0.22, v + r.pm(0.05)], 0.006, 0.003, 4);
      }
      for (let i = 0; i < 34; i++) { const x = r.entre(125.5, 140.2), z = r.entre(18.4, 21), y = H(x, z), k = r.entre(0.13, 0.3); X.tole.style(peint(r.choix(['#d8641a', '#c8541a', '#e08028']), 0, 0.55)).dans([x, y + k * 0.62, z, r() * 6], l => l.tour([[0, -k * 0.6], [k * 0.7, -k * 0.62], [k, -k * 0.15], [k * 0.92, k * 0.35], [k * 0.5, k * 0.6], [k * 0.12, k * 0.5], [0, k * 0.52]], 12, { vif: false })); tige(X.tissu, toile('#5a6a24'), [x, y + k * 1.1, z], [x + 0.04, y + k * 1.4, z], 0.022, 0.014, 5); for (let q = 0; q < 3; q++) X.tissu.style(toile('#4a6a24')).boite(0.24, 0.008, 0.2, { x: x + r.pm(0.35), y: y + 0.05 + r() * 0.06, z: z + r.pm(0.35), ry: r() * 6, rz: r.pm(0.4), ch: 0.002 }); if (k > 0.25) rond(x, z, k, 0.5); }
      epouvantail(132.5, 18.2, PI);
    }
    // quelques pommiers en tonneaux et des pneus
    for (const [x, z] of [[97.4, 3.2], [97.4, 6]]) { dehorsModele('Barrel_01', x, H(x, z), z, r() * 6); rond(x, z, 0.32, 0.9); }
    for (const [x, z, k] of [[139.6, 7.8, 0], [139.6, 7.8, 1], [139.4, 8.6, 0]]) dehorsModele('old_tyre', x, H(x, z) + 0.09 + k * 0.17, z, r() * 3, { rx: PI / 2 });
    rond(139.5, 8.2, 0.65, 0.5);
    // les morts de la ferme : les ouvriers qui ne sont jamais rentrés
    for (const [x, z, cap] of [[121, 2.5, -PI / 2], [134, 2.6, PI], [106, -17, 1.2], [131, 13, 0]]) morts.push([x, H(x, z), z, cap]);
  }
  function epouvantail(x, z, ry) {
    const y = H(x, z); tige(X.bois, bois(SOMBRE), [x, y - 0.1, z], [x, y + 1.75, z], 0.045);
    X.tissu.style(toile('#8a2a24')).dans([x, y, z, ry], l => { l.boite(0.42, 0.56, 0.22, { y: 1.22, ch: 0.07 }); for (const s of [-1, 1]) l.boite(0.5, 0.15, 0.15, { x: s * 0.42, y: 1.38, rz: -s * 0.12, ch: 0.04 }); l.style(toile('#2a3a5a')).boite(0.4, 0.34, 0.2, { y: 0.78, ch: 0.04 }); for (const s of [-1, 1]) l.boite(0.15, 0.4, 0.14, { x: s * 0.12, y: 0.48, rz: s * 0.08, ch: 0.03 }); l.style(toile('#c8a868')).boite(0.27, 0.3, 0.24, { y: 1.68, ch: 0.11 }); l.style(toile('#181410')); for (const s of [-1, 1]) l.boite(0.04, 0.04, 0.02, { x: s * 0.06, y: 1.72, z: 0.125, ch: 0 }); l.boite(0.12, 0.018, 0.02, { y: 1.61, z: 0.125, ch: 0 }); l.style(toile('#6a4a24')).boite(0.46, 0.03, 0.46, { y: 1.84, ch: 0.012 }); l.boite(0.24, 0.16, 0.24, { y: 1.92, ch: 0.07 }); l.style(toile('#d8b858')); for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1; l.boite(0.14, 0.01, 0.01, { x: s * (0.7 + r() * 0.05), y: 1.34 + r.pm(0.07), z: r.pm(0.06), rz: r.pm(0.8), ch: 0 }); } });
    rond(x, z, 0.14, 1.8);
  }

  let helice = null;
  if (la('logis')) logis();
  dehors_();

  // ================================================================ maillages : le dehors toujours, la maison de près, les bibelots de tout près
  const images = M.affiche(planche());
  const mailles = (L, g, nom, ombre) => { for (const [k, mat] of [['bois', M.bois], ['tole', M.tole], ['tissu', M.tissu], ['deco', M.deco], ['vitre', M.vitre], ['affiche', images], ['lueur', M.lueur]]) if (L[k].nb) { const m = L[k].maillage(mat, `${nom}-${k}`); m.castShadow = ombre && (k === 'bois' || k === 'tole' || k === 'tissu'); if (k === 'vitre') m.renderOrder = 6; g.add(m); } };
  const maisonD = new THREE.Group(), bibelots = new THREE.Group(), scannes = new THREE.Group(); maisonD.name = 'ranch-maison'; bibelots.name = 'ranch-bibelots'; scannes.name = 'ranch-meubles';
  groupe.add(murs.maillage(facade, 'ranch-murs'), maisonD, bibelots, scannes);
  mailles(X, groupe, 'ranch', true); mailles(I, maisonD, 'ranch-maison', false); mailles(P, bibelots, 'ranch-bibelots', false);

  const dansEmprise = (x, z, m) => emprises.some(([x0, x1, z0, z1]) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m);
  /** Écart entre un point et le rectangle de la maison. */
  const ecart = p => Math.hypot(Math.max(X0 - p.x, 0, p.x - X0 - W), Math.max(Z0 - D - p.z, 0, p.z - Z0 - 2.5));
  /** La pièce où l'on est : de quoi y mettre une lumière chaude. */
  const SALLE_LUX = [[6, 12.4, 0, 7.6, 9.3, 4.4, 70], [0, 6, 0, 6.2, 3.0, 3.1, 48], [0, 6, 6.2, 12, 3.0, 9.0, 48], [6, 12.4, 7.6, 12, 9.2, 9.8, 42], [12.4, 18, 0, 5.8, 15.2, 2.9, 44], [12.4, 18, 5.8, 12, 14.9, 9.0, 40]];
  return {
    groupe, scannes, butin, morts, entrees, portes, vides, lampes, emprises: emprises.map(([x0, x1, z0, z1]) => [x0 - VILLE.x, x1 - VILLE.x, z0 - VILLE.z, z1 - VILLE.z]), jeu: null, ancienne: !!sauve && !sauve.modules?.ranch, tracteur: null, t: 0,
    brancher(monde) { for (const [L, M2] of [[blocs, monde.blocs], [gardes, monde.gardes], [tabliers, monde.tabliers], [planchers, monde.planchers], [obstacles, monde.obstacles]]) for (const b of L) M2.push(b); },
    /** La lampe de la pièce où se tient le joueur : { x, y, z, force }, ou null. */
    lumiere(J) { const a = J.x - X0, b = Z0 - J.z; if (!la('logis') || a < 0 || a > W || b < 0 || b > D || J.y > 2 || J.y < -0.3) return null; const s = SALLE_LUX.find(q => a >= q[0] && a <= q[1] && b >= q[2] && b <= q[3]); return s && { x: X0 + s[4], y: F + HAUT - 0.55, z: Z0 - s[5], force: s[6] }; },
    /** Une partie d’avant la ferme : qui se trouvait là où elle s’est bâtie est reposé devant le porche. */
    degager() {
      const J = this.jeu, P1 = J.pickup;
      const bute = (x, z, k) => blocs.some(b => b.y1 > 0.3 && b.y0 < 1.5 && Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) < k) || gardes.some(b => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) < k) || obstacles.some(o => { let u = o.x, v = o.z; if (o.a) { const dx = o.b[0] - o.a[0], dz = o.b[1] - o.a[1], t = Math.max(0, Math.min(1, ((x - o.a[0]) * dx + (z - o.a[1]) * dz) / (dx * dx + dz * dz))); u = o.a[0] + dx * t; v = o.a[1] + dz * t; } return Math.hypot(x - u, z - v) < k + o.r; });
      const long = (x, z, cap, f) => [-2.2, -1.1, 0, 1.1, 2.2].some(v => f(x + v * Math.sin(cap), z + v * Math.cos(cap)));
      const ancien = (x, z, k) => deja.some(q => x > q.x0 - k && x < q.x1 + k && z > q.z0 - k && z < q.z1 + k);
      const place = f => { for (let i = 0; i < 80; i++) for (const z of [-9.8, -8.6, -11]) { const x = 92.5 + (i % 2 ? 0.4 : -0.4) * i; if (x > 89 && x < 106 && f(x, z)) return [x, z]; } return [91, -10]; };
      if (long(P1.x, P1.z, P1.cap, (x, z) => dansEmprise(x, z, 1.2) || bute(x, z, 1))) { const [x, z] = place((x, z) => !long(x, z, PI / 2, (a, b) => bute(a, b, 1.1) || ancien(a, b, 1.1))); Object.assign(P1, { x, z, cap: PI / 2, vx: 0, vz: 0, v: 0 }); P1.poser(true); P1.appliquer(0.016, { gaz: 0 }); }
      if (J.y < 2 && J.y > -0.4 && (dansEmprise(J.x, J.z, 0.5) || bute(J.x, J.z, 0.35))) { const [x, z] = place((x, z) => !bute(x, z, 0.45) && !ancien(x, z, 0.45) && !long(P1.x, P1.z, P1.cap, (a, b) => Math.hypot(a - x, b - z) < 1.5)); J.x = x; J.z = z; J.y = J.py = J.pivotY = J.monde.sol(x, z, 1); J.S.reset = true; }
    },
    maj(dt) {
      const J = this.jeu; this.t += dt; if (this.ancienne && J?.sauvegarde?.prete) { this.ancienne = false; this.degager(); }
      if (!groupe.visible) return; if (helice) helice.rotation.z = this.t * 1.7;
      for (const q of tetes) q.o.scale.y = q.k * (1 + Math.sin(this.t * 1.5 + q.p) * 0.006);
    },
    etat() { const T = this.tracteur; return { vides, deja, tracteur: T && [T.x, T.z, T.cap] }; },
    restaurer(e) { const T = this.tracteur, q = e?.tracteur; if (T && q && q.every(Number.isFinite)) { Object.assign(T, { x: q[0], z: q[1], cap: q[2], vx: 0, vz: 0, v: 0 }); T.poser(true); T.appliquer(0.016, { gaz: 0 }); } },
    /** dehors : faux sous terre ou au refuge. */
    voir(p, dehors) {
      const E = this.tracteur; if (E) E.o.visible = Math.hypot(E.x - p.x, E.z - p.z) < 90; /* où qu'il soit, même en ville : avant tout retour */
      groupe.visible = dehors && p.x < 240 && p.x > -60; if (!groupe.visible) { scannes.visible = false; return; }
      const d = ecart(p); for (const q of tetes) q.o.castShadow = Math.hypot(q.o.position.x - p.x, q.o.position.z - p.z) < 30; maisonD.visible = d < 45; scannes.visible = d < 30; bibelots.visible = d < 16;
    },
  };
}
