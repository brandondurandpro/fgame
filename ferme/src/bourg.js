// Le bourg, la partie basse de la ville : station-service, épicerie, chapelle, place, snack, maisons, garage Bertin, et ce qu'on peut y ramasser.
// Repère local de la ville (u = x vers l'est, v = z vers le sud). Les rez-de-chaussée visitables sont de plain-pied avec le trottoir : murs et meubles arrêtent par les volumes de ville.blocs.
import * as THREE from 'three';
import { V, Lot, hasard, teinte, suite } from './outils.js';
import { VILLE, TROTTOIR } from './relief.js';
import { sty } from './immeuble.js';

const PI = Math.PI, SOL = TROTTOIR + 0.015, E = 0.24, PLATRE = 0, BRIQUE = 2;

/** Toutes les enseignes sur une seule planche : huit bandes de 1024 × 128. */
const TEXTES = [['STATION DE LA COUR', '#e8e0cc', '#8c1d18'], ['ÉPICERIE MOREL', '#24402f', '#e8dcb4'], ['CHEZ LULU · SNACK', '#7a1a18', '#f4e6c0'], ['GARAGE BERTIN', '#1e2c44', '#e4d8b0'],
  ['CHAPELLE SAINT-ROCH', '#d8d0ba', '#3a3026'], ['SANS PLOMB 1,89 · GAZOLE 1,74', '#1a1a18', '#f0b030'], ['BOULANGERIE', '#5a3a22', '#f0dcae'], ['PLACE DU MARCHÉ', '#20365a', '#e8e8e0']];
function planche() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  TEXTES.forEach(([s, fond, encre], i) => { const y = i * 128; let t = 88; g.fillStyle = fond; g.fillRect(0, y, 1024, 128); g.strokeStyle = encre; g.lineWidth = 5; g.strokeRect(9, y + 9, 1006, 110); do { g.font = `bold ${t}px Georgia, "Liberation Serif", serif`; t -= 2; } while (g.measureText(s).width > 950 && t > 20); g.fillStyle = encre; g.fillText(s, 512, y + 67); });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx;
}

/**
 * t, b, n, et : les lots de la ville (tôle, bois, toile, acier) ; solide, pose, plaque : les outils de ville.js.
 * Renvoie { butin : [{ x, y, z, objet, n }] en repère monde, emprises : [x0, x1, z0, z1] locales }.
 */
export function creerBourg({ M, Murs, F, g, t, b, n, et, solide, pose, plaque }) {
  const r = hasard(4177), m = new Murs(), de = new Lot(), lu = new Lot(), aff = new Lot(), vit = new Lot(), butin = [], emprises = []; for (const l of [de, lu, aff, vit]) l.r = r;

  // ---- styles
  const mac = (c, { couche = PLATRE, eca = 0.3, noir = 0 } = {}) => ({ c, couche, graine: r(), casse: 0, rdc: 0, d: [0, 0, noir, eca] });
  const bois = (c, couvre = 0.8) => ({ c: c ? teinte(c) : [1, 1, 1], u: [c ? couvre : 0, 0.08, r(), 0.6], l: [0, 0, 0, 0] });
  const peint = (c, rouille = 0.12, rug = 0.5, met = 0.1) => ({ c: teinte(c), u: [rouille, 0.1, r(), 0], l: [met, rug, 0.15, 0] });
  const toile = c => ({ c: teinte(c), u: [0, 0, r(), 0], l: [0, 0, 0, 0] });
  const lueur = (c, k) => ({ c: teinte(c), u: [k, 0, r(), 0] });

  // ---- volumes
  const bloc = (x0, x1, y0, y1, z0, z1, s, dur = true, faces = 'nseohb') => { m.boite(x0, x1, y0, y1, z0, z1, s, faces); if (dur) solide(x0, x1, z0, z1, y1, y0 <= 0.2 ? -1 : y0); };
  /** Boîte d'un lot, donnée par ses bornes. dur : arrête aussi le joueur. */
  const bx = (lot, s, x0, x1, y0, y1, z0, z1, dur = false, ch = 0.012) => { lot.style(s).boite(x1 - x0, y1 - y0, z1 - z0, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, ch: Math.min(ch, (x1 - x0) / 4, (y1 - y0) / 4, (z1 - z0) / 4) }); if (dur) solide(x0, x1, z0, z1, y1, y0 <= 0.6 ? -1 : y0); };
  const cyl = (lot, s, x, y0, z, R, h, seg = 12) => lot.style(s).cylindre(V(x, y0, z), V(x, y0 + h, z), R, R, seg);
  /** Mur percé. axe : direction de l'épaisseur (c0 à c1) ; il court de a0 à a1. trous : [début, fin, bas, haut]. int : crépi intérieur, du côté `vers`. */
  const mur = (axe, c0, c1, a0, a1, h, trous, s, int = null, vers = 1) => {
    const X = [...new Set([a0, a1, ...trous.flatMap(q => [q[0], q[1]])])].sort((p, q) => p - q), Y = [...new Set([0, h, ...trous.flatMap(q => [q[2], q[3]])])].filter(v => v <= h).sort((p, q) => p - q);
    for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1;) {
      const plein = k => { const p = (X[i] + X[i + 1]) / 2, q = (Y[k] + Y[k + 1]) / 2; return !trous.some(o => p > o[0] && p < o[1] && q > o[2] && q < o[3]); }; if (!plein(j)) { j++; continue; } let e = j + 1; while (e < Y.length - 1 && plein(e)) e++;
      const P = (d0, d1) => axe === 'x' ? [d0, d1, X[i], X[i + 1]] : [X[i], X[i + 1], d0, d1], [x0, x1, z0, z1] = P(c0, c1); bloc(x0, x1, Y[j], Y[e], z0, z1, s);
      if (int) { const [u0, u1, w0, w1] = vers > 0 ? P(c1, c1 + 0.012) : P(c0 - 0.012, c0); bx(de, int, u0, u1, Math.max(SOL, Y[j]), Y[e], w0, w1, false, 0); }
      j = e;
    }
  };
  /** Vitre sale : rectangle vertical entre deux points du sol. */
  const vitre = (x0, z0, x1, z1, y0, y1) => { const nr = V(z1 - z0, 0, x0 - x1).normalize(), l = Math.hypot(x1 - x0, z1 - z0), a = r() * 7, q = [[x0, y0, z0, a, 0], [x1, y0, z1, a + l, 0], [x1, y1, z1, a + l, y1 - y0], [x0, y1, z0, a, y1 - y0]].map(([x, y, z, u, v]) => vit.sommet(V(x, y, z), nr, u, v)); vit.tri(q[0], q[1], q[2]); vit.tri(q[0], q[2], q[3]); };
  const panneau = (i, x, y, z, ry, w, { lumiere = 0, sale = 0.4, ecaille = 0.05 } = {}) => {
    const h = w / 8, v0 = 1 - (i + 1) / 8, v1 = 1 - i / 8; aff.style({ c: [1, 1, 1], u: [lumiere, sale, r(), ecaille], l: [0, 0, 0, 0] }).entrer(x, y, z, ry); const N = V(0, 0, 1), q = [aff.sommet(V(-w / 2, -h / 2, 0), N, 0, v0), aff.sommet(V(w / 2, -h / 2, 0), N, 1, v0), aff.sommet(V(w / 2, h / 2, 0), N, 1, v1), aff.sommet(V(-w / 2, h / 2, 0), N, 0, v1)]; aff.tri(q[0], q[1], q[2]); aff.tri(q[0], q[2], q[3]); aff.sortir();
    et.style(peint('#2c2620', 0.4)).boite(w + 0.1, h + 0.1, 0.05, { x: x - Math.sin(ry) * 0.035, y, z: z - Math.cos(ry) * 0.035, ry, ch: 0.01 });
  };

  /**
   * Rez-de-chaussée visitable. Ouvertures par façade (n, s, o, e) : [début, fin, genre] ; genre 'porte', 'vitrine', 'fenetre' ou 'haute'.
   * Les huisseries, une partie des vitres et les vantaux ouverts sont posés avec.
   */
  const GENRES = { porte: [0, 2.6], vitrine: [0.75, 2.75], fenetre: [1.05, 2.35], haute: [1.3, 3.7] };
  function salle({ x0, x1, z0, z1, h, ext, int = '#b9b29c', sol = ['parquet', '#8a7458'], ouv = {}, cadre = '#4e4438', battant = '#5a4630', vitrail = false }) {
    const I = sty('enduit', int, { sale: 0.55, e: 0.35 }).style, O = k => (ouv[k] || []).map(([p, q, k2]) => [p, q, ...GENRES[k2]]);
    mur('z', z0, z0 + E, x0, x1, h, O('n'), ext, I, 1); mur('z', z1 - E, z1, x0, x1, h, O('s'), ext, I, -1); mur('x', x0, x0 + E, z0 + E, z1 - E, h, O('o'), ext, I, 1); mur('x', x1 - E, x1, z0 + E, z1 - E, h, O('e'), ext, I, -1);
    bx(de, sty(sol[0], sol[1], { sale: 0.7, e: sol[0] === 'damier' ? 0.55 : 0.4, rug: 0.75 }).style, x0 + E, x1 - E, TROTTOIR - 0.02, SOL, z0 + E, z1 - E, false, 0);
    // huisseries : (a le long de la façade, d en profondeur depuis le nu extérieur)
    for (const face of ['n', 's', 'o', 'e']) for (const [p, q, genre] of ouv[face] || []) {
      const [y0, y1] = GENRES[genre], P = (a, d) => face === 'n' ? [a, z0 + d] : face === 's' ? [a, z1 - d] : face === 'o' ? [x0 + d, a] : [x1 - d, a];
      const piece = (lot, s, a0, a1, h0, h1, d0, d1) => { const [u0, w0] = P(a0, d0), [u1, w1] = P(a1, d1); bx(lot, s, Math.min(u0, u1), Math.max(u0, u1), h0, h1, Math.min(w0, w1), Math.max(w0, w1)); };
      for (const a of [p, q - 0.07]) piece(b, bois(cadre), a, a + 0.07, Math.max(SOL, y0), y1, -0.02, E + 0.03); piece(b, bois(cadre), p - 0.06, q + 0.06, y1 - 0.02, y1 + 0.1, -0.05, E + 0.03);
      if (genre === 'porte') {
        const bat = Math.min(q - p - 0.16, 1.25), [hx, hz] = P(p + 0.09, E + 0.05), ry = { n: -1.75, s: 1.75, o: -0.18, e: PI + 0.18 }[face];
        b.style(bois(battant, 0.7)).dans([hx, SOL, hz, ry], l => { l.boite(bat, 2.34, 0.05, { x: bat / 2, y: 1.18, ch: 0.008 }); }); continue;
      }
      piece(b, bois(cadre), p - 0.08, q + 0.08, y0 - 0.07, y0 + 0.02, -0.09, E + 0.05);
      const nb = Math.max(1, Math.round((q - p) / (genre === 'vitrine' ? 1.5 : 0.75))), w = (q - p) / nb;
      for (let i = 1; i < nb; i++) piece(b, bois(cadre), p + i * w - 0.025, p + i * w + 0.025, y0, y1, 0.08, 0.15);
      for (let i = 0; i < nb; i++) { const [u0, w0] = P(p + i * w, 0.115), [u1, w1] = P(p + (i + 1) * w, 0.115); if (vitrail) { lu.style(lueur(r.choix(['#6a1c14', '#123a5c', '#6a4c10', '#1c4a2a']), r.entre(0.35, 0.8))); lu.boite(Math.max(0.02, Math.abs(u1 - u0) - 0.06), y1 - y0 - 0.06, Math.max(0.02, Math.abs(w1 - w0) - 0.06), { x: (u0 + u1) / 2, y: (y0 + y1) / 2, z: (w0 + w1) / 2, ch: 0 }); } else if (r() < 0.55) vitre(u0, w0, u1, w1, y0, y1); }
    }
    emprises.push([x0, x1, z0, z1]);
  }
  /** Dalle, acrotère et quelques caissons ; on ne traverse pas. */
  function toitPlat(x0, x1, z0, z1, h, s, liser = null) {
    bloc(x0 - 0.15, x1 + 0.15, h, h + 0.24, z0 - 0.15, z1 + 0.15, s);
    for (const [a, c, e, f] of [[x0, x1, z0, z0 + 0.18], [x0, x1, z1 - 0.18, z1], [x0, x0 + 0.18, z0 + 0.18, z1 - 0.18], [x1 - 0.18, x1, z0 + 0.18, z1 - 0.18]]) bloc(a, c, h + 0.24, h + 0.7, e, f, s, false);
    if (liser) for (const z of [z0 - 0.17, z1 + 0.17]) bx(et, peint(liser, 0.2), x0 - 0.17, x1 + 0.17, h + 0.04, h + 0.2, z - 0.025, z + 0.025);
    for (let i = 0; i < 2; i++) { const a = r.entre(x0 + 1, x1 - 2.4), c = r.entre(z0 + 1, z1 - 2.2); bx(et, peint('#7c7e76', 0.4), a, a + 1.3, h + 0.24, h + 0.9, c, c + 1); }
  }
  /** Toit de tôle à deux pans et pignons. axe : direction du faîtage. */
  function toitPente(x0, x1, z0, z1, h, f, axe, s, rouge = true, plafond = false) {
    const X = axe === 'x', demi = (X ? z1 - z0 : x1 - x0) / 2, pente = Math.atan2(f - h, demi), deb = 0.35, lon = Math.hypot(demi, f - h) + deb, a0 = (X ? x0 : z0) - 0.2, a1 = (X ? x1 : z1) + 0.2, nb = Math.round((a1 - a0) / 0.95), w = (a1 - a0) / nb;
    for (const sg of [-1, 1]) for (let i = 0; i < nb; i++) {
      const a = a0 + (i + 0.5) * w, bord = (sg < 0 ? (X ? z0 : x0) : (X ? z1 : x1)) + sg * deb * Math.cos(pente), y = h - deb * Math.sin(pente) + 0.08 + r() * 0.015;
      plaque(t, X ? [a, y, bord, sg < 0 ? 0 : PI, PI / 2 - pente, r.pm(0.006)] : [bord, y, a, sg < 0 ? PI / 2 : -PI / 2, PI / 2 - pente, r.pm(0.006)], w + 0.1, lon, r, { rouge, plie: false, fin: 2, nv: 2 });
    }
    const mi = X ? (z0 + z1) / 2 : (x0 + x1) / 2; if (X) bx(et, peint('#4a3428', 0.5), a0, a1, f + 0.04, f + 0.16, mi - 0.14, mi + 0.14); else bx(et, peint('#4a3428', 0.5), mi - 0.14, mi + 0.14, f + 0.04, f + 0.16, a0, a1);
    for (const [c, sg] of X ? [[x0 + 0.02, -1], [x1 - 0.02, 1]] : [[z0 + 0.02, -1], [z1 - 0.02, 1]]) {
      const P = X ? [[c, h, sg > 0 ? z1 : z0], [c, h, sg > 0 ? z0 : z1], [c, f, mi], [c, f, mi]] : [[sg > 0 ? x0 : x1, h, c], [sg > 0 ? x1 : x0, h, c], [mi, f, c], [mi, f, c]], uv = P.map(p => [X ? p[2] : p[0], p[1], demi * 2, f - h]); m.quad(P, X ? [sg, 0, 0] : [0, 0, sg], uv, s);
    }
    if (plafond) bx(b, bois(null), x0 + E, x1 - E, h - 0.1, h - 0.02, z0 + E, z1 - E);
    solide(x0, x1, z0, z1, f, h - 0.1);
  }
  /** Maison close : fenêtres creusées par la matière des façades, porte, toit à deux pans, cheminée. face : côté de la porte. */
  function maison(x0, x1, z0, z1, h, c, face, { couche = PLATRE, rouge = r() < 0.6, axe = x1 - x0 >= z1 - z0 ? 'x' : 'z', enseigne = null } = {}) {
    const s = { c, couche, graine: r(), casse: r.entre(0.25, 0.55), rdc: 0, g: [2.5, 2.85, 1.05, 1.35], d: [0, 0, 0, r.entre(0.2, 0.5)] }, plein = { ...s, g: null };
    m.boite(x0, x1, 0, h, z0, z1, s, 'nseo'); m.boite(x0 - 0.07, x1 + 0.07, h - 0.14, h, z0 - 0.07, z1 + 0.07, plein, 'nseohb'); m.boite(x0 - 0.04, x1 + 0.04, 0, 0.42, z0 - 0.04, z1 + 0.04, { ...plein, d: [0, 0, 0.5, 0.5] }, 'nseoh'); solide(x0, x1, z0, z1, h);
    toitPente(x0, x1, z0, z1, h, h + Math.min(x1 - x0, z1 - z0) * 0.27, axe, plein, rouge);
    const porte = face === 'n' || face === 's', a = porte ? (x0 + x1) / 2 + r.pm((x1 - x0) * 0.2) : (z0 + z1) / 2 + r.pm((z1 - z0) * 0.2), d = face === 'n' ? z0 : face === 's' ? z1 : face === 'o' ? x0 : x1, sg = face === 'n' || face === 'o' ? -1 : 1;
    const plat = (lot, st, w, y0, y1, ep, da = 0) => porte ? bx(lot, st, a + da - w / 2, a + da + w / 2, y0, y1, d - ep, d + ep) : bx(lot, st, d - ep, d + ep, y0, y1, a + da - w / 2, a + da + w / 2);
    plat(b, bois('#d8d0b8', 0.6), 1.32, 0.14, 2.42, 0.07); plat(b, bois(r.choix(['#5a2a22', '#2f4a4a', '#6a5a3a', '#3a3a4a']), 0.75), 1.05, 0.15, 2.3, 0.1); plat(et, peint('#b8a878', 0.2, 0.3, 0.8), 0.07, 1.14, 1.19, 0.13, 0.34);
    if (porte) bx(b, bois('#6a5038'), a - 0.9, a + 0.9, 2.5, 2.6, Math.min(d, d + sg * 0.6), Math.max(d, d + sg * 0.6)); else bx(b, bois('#6a5038'), Math.min(d, d + sg * 0.6), Math.max(d, d + sg * 0.6), 2.5, 2.6, a - 0.9, a + 0.9);
    if (enseigne != null) panneau(enseigne, porte ? a : d + sg * 0.14, 2.95, porte ? d + sg * 0.14 : a, face === 'n' ? PI : face === 's' ? 0 : face === 'o' ? -PI / 2 : PI / 2, 3.6);
    { const cx = r.entre(x0 + 0.8, x1 - 1.4), cz = r.entre(z0 + 0.8, z1 - 1.4); bloc(cx, cx + 0.6, h, h + Math.min(x1 - x0, z1 - z0) * 0.27 + 0.6, cz, cz + 0.6, mac([1.4, 0.9, 0.7], { couche: BRIQUE }), false); }
    emprises.push([x0, x1, z0, z1]);
  }
  /** Clôture de piquets de a à c le long de x (axe 'x') ou de z, au droit de `o`. */
  function cloture(axe, o, a, c) {
    const P = (u, y) => axe === 'x' ? V(u, y, o) : V(o, y, u);
    for (let u = a; u <= c; u += 0.17) if (r() > 0.07) b.style(bois(r() < 0.75 ? '#c8c0a8' : null, 0.55)).barre(P(u, TROTTOIR - 0.03), P(u + r.pm(0.03), 0.95 + r() * 0.14), 0.085, 0.022, { haut: axe === 'x' ? V(1, 0, 0) : V(0, 0, 1) });
    for (const y of [0.4, 0.82]) b.style(bois(null)).barre(P(a, y), P(c, y), 0.07, 0.035);
    if (axe === 'x') solide(a, c, o - 0.07, o + 0.07, 1.1); else solide(o - 0.07, o + 0.07, a, c, 1.1);
  }

  // ---- mobilier
  const loot = (u, v, objet, y = SOL, nb = 1) => butin.push({ x: u + VILLE.x, y, z: v + VILLE.z, objet, n: nb });
  const comptoir = (x0, x1, z0, z1, corps, dessus = '#2e2620', h = 1.05) => { bx(b, bois(corps), x0, x1, SOL, SOL + h - 0.05, z0, z1, true); bx(b, bois(dessus, 0.6), x0 - 0.06, x1 + 0.06, SOL + h - 0.05, SOL + h, z0 - 0.06, z1 + 0.06); };
  const table = (x, z, w, d, h = 0.76, c = null) => { bx(b, bois(c), x - w / 2, x + w / 2, SOL + h - 0.05, SOL + h, z - d / 2, z + d / 2); for (const i of [-1, 1]) for (const k of [-1, 1]) bx(et, peint('#3a3029', 0.4), x + i * (w / 2 - 0.08) - 0.025, x + i * (w / 2 - 0.08) + 0.025, SOL, SOL + h - 0.05, z + k * (d / 2 - 0.08) - 0.025, z + k * (d / 2 - 0.08) + 0.025); solide(x - w / 2, x + w / 2, z - d / 2, z + d / 2, SOL + h); };
  /** Étagère de magasin le long de x, garnie de boîtes et de bocaux ; la plupart des planches sont pillées. */
  const rayon = (x0, x1, z, d = 0.5, h = 1.7, plein = 0.45) => {
    for (const x of [x0, x1 - 0.04]) bx(et, peint('#8a8f86', 0.25), x, x + 0.04, SOL, SOL + h, z - d / 2, z + d / 2);
    for (let i = 0; i < 4; i++) { const y = SOL + 0.12 + i * (h - 0.2) / 3; bx(et, peint('#b4b6ac', 0.2), x0, x1, y, y + 0.03, z - d / 2, z + d / 2);
      if (i < 3) for (let x = x0 + 0.14; x < x1 - 0.1; x += r.entre(0.13, 0.28)) if (r() < plein) { const c = r.choix(['#8a2a1c', '#c8b070', '#3a5a34', '#a8a294', '#2c4a6a']); if (r() < 0.6) cyl(et, peint(c, 0.2, 0.35, 0.5), x, y + 0.03, z + r.pm(d * 0.2), 0.045, r.entre(0.1, 0.17), 8); else bx(b, bois(c), x - 0.07, x + 0.07, y + 0.03, y + 0.03 + r.entre(0.14, 0.28), z - 0.09, z + 0.09); } }
    solide(x0, x1, z - d / 2, z + d / 2, SOL + h);
  };
  /** Objet scanné posé de plain-pied, avec son emprise (demi-largeur, demi-profondeur, hauteur) s'il arrête. */
  const meuble = (nom, x, z, ry = 0, [a, c, h] = [0, 0, 0], o = {}) => { pose(nom, x, z, ry, { y: SOL, crasse: 0.65, ...o }); if (h) solide(x - a, x + a, z - c, z + c, SOL + h); };
  const ampoule = (x, y, z, h) => { bx(et, peint('#2f2a24', 0.4), x - 0.008, x + 0.008, y, h, z - 0.008, z + 0.008); et.style(peint('#3a4a3c')).entrer(x, y, z).tour([[0.2, 0], [0.16, 0.08], [0.02, 0.16]], 14).sortir(); lu.style(lueur('#ffc47a', 5)).entrer(x, y + 0.01, z).tour([[0, -0.07], [0.05, -0.03], [0.04, 0.02], [0, 0.03]], 10).sortir(); };
  const caisse = (x, z, w = 0.6, h = 0.55, d = 0.6, y = SOL) => bx(b, bois(null), x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, y === SOL, 0.02);
  const banc = (x, z, w, dos = 1) => { bx(b, bois('#6a4a2c', 0.5), x - w / 2, x + w / 2, SOL + 0.43, SOL + 0.48, z - 0.22, z + 0.22); bx(b, bois('#6a4a2c', 0.5), x - w / 2, x + w / 2, SOL + 0.55, SOL + 0.95, z + dos * 0.2, z + dos * 0.26); for (const i of [-1, 1]) bx(b, bois('#3a2a1c', 0.5), x + i * (w / 2 - 0.08) - 0.04, x + i * (w / 2 - 0.08) + 0.04, SOL, SOL + 0.45, z - 0.22, z + 0.26); solide(x - w / 2, x + w / 2, z - 0.24, z + 0.28, SOL + 0.9); };

  // ------------------------------------------------------------ entrée ouest : la station-service
  {
    const R = mac([1.35, 0.55, 0.45], { eca: 0.5 }), C = mac([1.02, 0.98, 0.9]);
    // auvent sur deux poteaux, pompes sur leurs îlots
    for (const x of [-84.6, -73.4]) bx(et, peint('#d4d0c4', 0.3), x - 0.16, x + 0.16, TROTTOIR - 0.05, 4.3, -16.7, -16.3, true);
    bloc(-86, -72, 4.3, 4.72, -21, -12, C); for (const z of [-21.04, -11.96]) bx(et, peint('#a82a1c', 0.25), -86.05, -71.95, 4.34, 4.68, z - 0.04, z + 0.04); for (const x of [-86.04, -71.96]) bx(et, peint('#a82a1c', 0.25), x - 0.04, x + 0.04, 4.34, 4.68, -21, -12);
    panneau(0, -79, 4.51, -11.88, 0, 2.9, { lumiere: 0.3 }); for (const x of [-82.5, -75.5]) bx(lu, lueur('#e8f0d8', 2.2), x - 0.7, x + 0.7, 4.27, 4.3, -16.6, -16.4);
    for (const x of [-81.5, -76.5]) {
      bx(de, sty('dalle', '#9a9488', { sale: 0.9 }).style, x - 0.55, x + 0.55, TROTTOIR - 0.03, TROTTOIR + 0.1, -17.6, -15.4);
      bx(et, peint('#b8331f', 0.35), x - 0.28, x + 0.28, 0.25, 1.55, -16.85, -16.15, true); bx(et, peint('#e4ded0', 0.25), x - 0.31, x + 0.31, 1.55, 1.9, -16.88, -16.12);
      for (const z of [-16.89, -16.11]) bx(et, peint('#20241e', 0), x - 0.2, x + 0.2, 1.08, 1.42, z - 0.005, z + 0.005);
      et.style(peint('#151412', 0, 0.8, 0)).tube([V(x + 0.29, 1.1, -16.4), V(x + 0.62, 0.45, -16.2), V(x + 0.5, 0.3, -15.9), V(x + 0.33, 0.95, -16.25)], 0.028, { seg: 5, pas: 0.12 });
    }
    // totem des prix au bord de la route
    bx(et, peint('#5a5c58', 0.5), -69.12, -68.88, TROTTOIR - 0.05, 4.9, -12.12, -11.88, true);
    for (const [i, y, w] of [[0, 4.6, 3.2], [5, 3.9, 3.2]]) { panneau(i, -69.13, y, -12, -PI / 2, w); panneau(i, -68.87, y, -12, PI / 2, w); }
    // boutique
    salle({ x0: -86, x1: -74, z0: -32, z1: -23.5, h: 3.4, ext: C, int: '#b4c0b0', sol: ['damier', '#b8b4a4'], ouv: { s: [[-85.3, -81.9, 'vitrine'], [-80.7, -79.2, 'porte'], [-78.1, -74.7, 'vitrine']], e: [[-29, -27.4, 'fenetre']] }, cadre: '#6a2a1e', battant: '#7a2a1c' });
    toitPlat(-86, -74, -32, -23.5, 3.4, R, '#d4d0c4'); panneau(0, -80, 3.05, -23.42, 0, 4.2);
    comptoir(-77.6, -75.3, -26.4, -25.7, '#8a2a1c'); meuble('CashRegister_01', -76, -26.05, 0.1, undefined, { y: SOL + 1.05, e: 0.8 });
    rayon(-85, -81.5, -28.2); rayon(-85, -81.5, -30.2, 0.5, 1.7, 0.3); rayon(-79.5, -76.5, -31.4, 0.46, 1.9, 0.3);
    for (const x of [-85.4, -84.5]) { bx(et, peint('#c8ccc4', 0.3), x - 0.4, x + 0.4, SOL, SOL + 1.9, -26.6, -25.8, true); bx(et, peint('#1c2628', 0, 0.15, 0.5), x - 0.32, x + 0.32, SOL + 0.5, SOL + 1.75, -25.8, -25.78); }
    meuble('metal_jerrycan', -74.9, -30.6, 0.4); meuble('wooden_crate_02', -75.2, -29.5, 0.1, [0.3, 0.6, 0.46]); caisse(-75.2, -28.4, 0.45, 0.35, 0.45); ampoule(-80, 2.75, -27.8, 3.4);
    loot(-76.9, -26.05, 'argent', SOL + 1.05, 12); loot(-82.4, -29.2, 'eau', SOL, 2); loot(-77.35, -26.05, 'batterie', SOL + 1.05); loot(-74.9, -31.1, 'essence'); loot(-80.4, -15.2, 'essence', TROTTOIR);
    // cour de la station
    meuble('Barrel_02', -87.2, -22.6, 1, [0.26, 0.26, 0.88], { y: TROTTOIR, teinte: '#a08a78' }); for (const [x, z, y] of [[-72.6, -24.4, 0], [-72.5, -24.5, 0.16], [-73.1, -25.6, 0]]) pose('old_tyre', x, z, r() * 6, { y: TROTTOIR + 0.09 + y, rx: PI / 2 });
    pose('trashbag', -73, -23, 2, { y: TROTTOIR }); emprises.push([-86, -72, -21, -12]);
  }

  // ------------------------------------------------------------ chapelle Saint-Roch, face à la rue qui descend
  {
    const P = mac([1.06, 1.02, 0.94], { eca: 0.45 }), S = mac([0.86, 0.80, 0.70], { eca: 0.6 }), x0 = -0.5, x1 = 8.5, z0 = -28, z1 = -14, h = 4.6, f = 7.6, cx = 4;
    salle({ x0, x1, z0, z1, h, ext: P, int: '#c4bca4', sol: ['dalle', '#8c8474'], ouv: { s: [[cx - 1, cx + 1, 'porte']], o: [[-25.5, -24.5, 'haute'], [-21.5, -20.5, 'haute'], [-17.5, -16.5, 'haute']], e: [[-25.5, -24.5, 'haute'], [-21.5, -20.5, 'haute'], [-17.5, -16.5, 'haute']] }, cadre: '#6a6254', battant: '#4a2a1c', vitrail: true });
    toitPente(x0, x1, z0, z1, h, f, 'z', P, false, true);
    // contreforts, clocher, flèche et croix
    for (const z of [-27.6, -23, -19, -14.4]) for (const x of [x0 - 0.25, x1 + 0.25]) bloc(x - 0.25, x + 0.25, 0, 3.6, z - 0.28, z + 0.28, S);
    bloc(cx - 1.3, cx + 1.3, h, 10.2, -16.4, -14, P, false); m.boite(cx - 1.45, cx + 1.45, 10.2, 10.45, -16.55, -13.85, S, 'nseohb');
    for (const [x, z, w, d] of [[cx, -13.97, 0.9, 0.06], [cx, -16.43, 0.9, 0.06], [cx - 1.33, -15.2, 0.06, 0.9], [cx + 1.33, -15.2, 0.06, 0.9]]) { bx(et, peint('#14110e', 0), x - w / 2, x + w / 2, 8.2, 9.6, z - d / 2, z + d / 2); for (let y = 8.4; y < 9.5; y += 0.3) bx(b, bois(null), x - w / 2 - 0.02, x + w / 2 + 0.02, y, y + 0.08, z - d / 2 - 0.03, z + d / 2 + 0.03); }
    et.style(peint('#4c5a54', 0.35, 0.5, 0.4)).entrer(cx, 10.45, -15.2, PI / 4).tour([[2.05, 0], [0.9, 1.5], [0.06, 3.6], [0, 3.65]], 4).sortir();
    bx(et, peint('#2c2620', 0.6), cx - 0.05, cx + 0.05, 14, 15.2, -15.25, -15.15); bx(et, peint('#2c2620', 0.6), cx - 0.4, cx + 0.4, 14.65, 14.75, -15.25, -15.15);
    panneau(4, cx, 3.35, -13.9, 0, 3.6); bx(b, bois('#5a4630'), cx - 1.4, cx + 1.4, 2.75, 2.9, -14, -13.4);
    // nef : deux rangées de bancs, autel, croix
    for (let i = 0; i < 5; i++) for (const [x, k] of [[1.35, 0], [6.65, 1]]) banc(x + r.pm(0.06), -22.6 + i * 1.5 + r.pm(0.08) + k * 0.05, 2.6);
    comptoir(cx - 1.2, cx + 1.2, -26.2, -25.4, '#7a6248', '#d8d0bc', 0.95); bx(b, bois('#4a2e1a'), cx - 0.09, cx + 0.09, 1.5, 3.9, z0 + E, z0 + E + 0.1); bx(b, bois('#4a2e1a'), cx - 0.7, cx + 0.7, 2.95, 3.13, z0 + E, z0 + E + 0.1);
    for (const x of [cx - 1, cx + 1]) { meuble('vintage_oil_lamp', x, -25.8, 0, undefined, { y: SOL + 0.95, e: 0.75 }); lu.style(lueur('#ffb45e', 7)).entrer(x, SOL + 1.38, -25.8).tour([[0, 0], [0.018, 0.02], [0, 0.07]], 8).sortir(); }
    loot(cx, -25.75, 'argent', SOL + 0.95, 8); loot(1.9, -19.6, 'bandage', SOL + 0.48); loot(1.2, -27, 'cle'); ampoule(cx, 3.6, -20, h - 0.1);
    for (const x of [-1.5, 9.6]) { bx(b, bois('#6a5038'), x - 0.6, x + 0.6, TROTTOIR, 0.55, -12.62, -12.18, true); bx(de, sty('dalle', '#3a2c1c', { sale: 1 }).style, x - 0.54, x + 0.54, 0.55, 0.57, -12.56, -12.24); }
  }

  // ------------------------------------------------------------ épicerie Morel
  {
    const P = mac([0.74, 0.9, 0.72], { eca: 0.4 }), B = mac([1.3, 0.85, 0.65], { couche: BRIQUE }), x0 = 12, x1 = 25.5, z0 = -22, z1 = -12;
    salle({ x0, x1, z0, z1, h: 3.5, ext: P, int: '#c0b694', sol: ['parquet', '#8a6a48'], ouv: { s: [[12.8, 17.2, 'vitrine'], [18, 19.6, 'porte'], [20.4, 24.7, 'vitrine']], o: [[-18, -16.4, 'fenetre']] }, cadre: '#24402f', battant: '#2c4a34' });
    toitPlat(x0, x1, z0, z1, 3.5, B, '#24402f'); panneau(1, 18.8, 3.2, z1 + 0.09, 0, 4.2);
    for (const [a, c] of [[12.6, 17.4], [20.2, 24.9]]) n.nappe(suite(a, c, 20), suite(0, 1, 4), (u, v) => V(u, 2.88 - v * 0.5 - 0.06 * Math.sin((u - a) / (c - a) * PI) * v, z1 + v * 1.05), { usure: (u, v) => [0, 0, null, (Math.floor((u - a) / 0.4) % 2 ? [0.07, 0.2, 0.12] : [0.6, 0.55, 0.4]).map(k => k * (0.75 + 0.3 * v))], uv: (u, v) => [u, v] });
    comptoir(21.4, 23.8, -15.6, -14.9, '#5a4430'); meuble('CashRegister_01', 23.2, -15.25, -0.1, undefined, { y: SOL + 1.05, e: 0.8 });
    rayon(12.5, 16.5, -21.45, 0.5, 2.1, 0.4); rayon(17, 21, -21.45, 0.5, 2.1, 0.4); rayon(13, 17.4, -18.6); rayon(19, 23.4, -18.6); rayon(13, 16.8, -16, 0.6, 1.25, 0.35);
    caisse(13.2, -13.2, 0.8, 0.35, 0.42); meuble('wooden_crate_02', 24.6, -20.4, 0, [0.28, 0.6, 0.46]); cyl(b, bois(null), 24.7, SOL, -13, 0.2, 0.5); solide(24.5, 24.9, -13.2, -12.8, SOL + 0.5);
    caisse(24.6, -18.2); caisse(24.6, -18.2, 0.45, 0.4, 0.45, SOL + 0.55); meuble('cardboard_box_01', 20.6, -20.2, 0.6); ampoule(16, 2.8, -17.3, 3.5); ampoule(21.5, 2.8, -17.3, 3.5);
    loot(14.2, -17.6, 'conserve', SOL, 2); loot(22, -15.25, 'argent', SOL + 1.05, 6); loot(13.2, -13.2, 'conserve', SOL + 0.35); loot(21.6, -17.5, 'eau', SOL, 2);
    pose('metal_trash_can', 27, -12.4, 0.1, { y: TROTTOIR, c: 0.3 });
  }

  // ------------------------------------------------------------ place du Marché
  {
    const P = sty('dalle', '#a49a88', { sale: 0.85, e: 0.45 }).style, x = 34, z = -18;
    bx(de, P, 27.5, 40.5, TROTTOIR - 0.03, SOL - 0.005, -26, -11.2, false, 0);
    // fontaine à sec
    de.style(sty('dalle', '#b4ac9a', { sale: 0.9 }).style).entrer(x, TROTTOIR, z).tour([[1.7, 0], [1.72, 0.5], [1.8, 0.55], [1.8, 0.66], [1.48, 0.66], [1.45, 0.14], [0.3, 0.14], [0.24, 0.9], [0.62, 1.2], [0.66, 1.3], [0.16, 1.32], [0.12, 1.9], [0, 2]], 8, { vif: 0.99 }).sortir(); solide(x - 1.6, x + 1.6, z - 1.6, z + 1.6, 0.85);
    for (const [u, w, d] of [[29.6, -15.2, -1], [38.4, -15.2, -1], [29.6, -23, -1], [38.4, -23, -1]]) banc(u, w, 1.9, d < 0 && w < -20 ? -1 : 1);
    for (const [u, w] of [[28.6, -12.6], [39.4, -12.6], [28.6, -25], [39.4, -25]]) { bx(b, bois('#6a5038'), u - 0.55, u + 0.55, TROTTOIR, 0.62, w - 0.55, w + 0.55, true); pose('potted_plant_02', u, w, r() * 6, { y: 0.58, e: 1.5, teinte: '#b0a078' }); }
    bx(et, peint('#4a4c48', 0.6), 27.9, 28.0, TROTTOIR, 2.6, -11.75, -11.65, true); panneau(7, 27.95, 2.75, -11.7, 0, 2.6);
    for (const u of [31.4, 36.6]) { bx(b, bois(null), u - 0.9, u + 0.9, 0.86, 0.92, -25.4, -24.6, true); for (const i of [-0.85, 0.85]) bx(b, bois(null), u + i - 0.04, u + i + 0.04, TROTTOIR, 2.3, -25.4, -25.32); bx(n, toile(u < 34 ? '#8a3a28' : '#2c4a5a'), u - 1.1, u + 1.1, 2.28, 2.34, -25.7, -24.2); }
    caisse(32, -24.1, 0.5, 0.35, 0.5); loot(29.6, -15.2, 'eau', SOL + 0.48);
    maison(28, 40, -35, -28, 6.3, [1.2, 0.98, 0.72], 's', { enseigne: 6 });
  }

  // ------------------------------------------------------------ snack « Chez Lulu »
  {
    const P = mac([0.72, 0.92, 0.94], { eca: 0.3 }), C = mac([1.25, 0.5, 0.4], { eca: 0.4 }), x0 = 43, x1 = 57, z0 = -22.5, z1 = -12;
    salle({ x0, x1, z0, z1, h: 3.4, ext: P, int: '#c8c0a8', sol: ['damier', '#c4bcac'], ouv: { s: [[43.8, 48.4, 'vitrine'], [49.2, 50.8, 'porte'], [51.6, 56.2, 'vitrine']], e: [[-17, -14.5, 'vitrine']], o: [[-17, -14.5, 'vitrine']] }, cadre: '#8a8e88', battant: '#8a2a20' });
    toitPlat(x0, x1, z0, z1, 3.4, C, '#c8ccc4'); for (const y of [0.35, 0.55]) for (const [a, c] of [[x0 - 0.02, 49.1], [50.9, x1 + 0.02]]) bx(et, peint('#b8bcb4', 0.2, 0.3, 0.8), a, c, y, y + 0.06, z1 - 0.01, z1 + 0.035);
    panneau(2, 50, 4.55, z1 - 0.3, 0, 7.5, { lumiere: 0.9 }); for (const x of [47, 53]) bx(et, peint('#3a3a36', 0.4), x - 0.06, x + 0.06, 3.6, 4.15, z1 - 0.44, z1 - 0.36);
    // comptoir et tabourets, cuisine derrière, banquettes contre les vitrines
    comptoir(45, 54, -19.4, -18.7, '#8a2a20', '#b8bcb4'); for (let x = 45.7; x < 53.8; x += 1.3) { const z = -18.05 + r.pm(0.1); cyl(et, peint('#b8bcb4', 0.2, 0.3, 0.8), x, SOL, z, 0.035, 0.7, 8); cyl(et, peint('#b8bcb4', 0.3, 0.35, 0.7), x, SOL, z, 0.19, 0.03); cyl(n, toile('#8a241c'), x, SOL + 0.7, z, 0.18, 0.09); solide(x - 0.18, x + 0.18, z - 0.18, z + 0.18, SOL + 0.8); }
    for (const x of [45.6, 47, 48.4]) { bx(et, peint('#d8d4c8', 0.3, 0.35, 0.3), x - 0.3, x + 0.3, SOL, SOL + 0.9, -22.2, -21.55, true); bx(et, peint('#1a1a18', 0, 0.3, 0.5), x - 0.27, x + 0.27, SOL + 0.9, SOL + 0.93, -22.17, -21.58); bx(et, peint('#20241e', 0, 0.2, 0.5), x - 0.22, x + 0.22, SOL + 0.2, SOL + 0.65, -21.55, -21.535); } meuble('worn_metal_rack', 52.2, -21.85, 0, [0.46, 0.3, 1.9]); cyl(et, peint('#c8c4b8', 0.35), 50.2, SOL, -21.9, 0.17, 0.55); solide(50, 50.4, -22.1, -21.7, SOL + 0.55);
    bx(et, peint('#b8bcb4', 0.25, 0.3, 0.6), 53.2, 55.6, SOL, SOL + 0.9, -22.2, -21.5, true); cyl(et, peint('#d8d4c8', 0.2, 0.3, 0.3), 54, SOL + 0.9, -21.85, 0.13, 0.18);
    for (const x of [44.9, 47.5, 52.5, 55.1]) {
      table(x, -13.6, 0.66, 1.0, 0.76, '#b8b0a0');
      for (const s of [-1, 1]) { const u = x + s * 0.72; bx(n, toile('#8a241c'), u - 0.23, u + 0.23, SOL + 0.3, SOL + 0.48, -14.2, -12.75, false, 0.05); bx(n, toile('#8a241c'), u + s * 0.17 - 0.07, u + s * 0.17 + 0.07, SOL + 0.46, SOL + 1.15, -14.2, -12.75, false, 0.05); bx(et, peint('#3a3a36', 0.4), u - 0.2, u + 0.2, SOL, SOL + 0.3, -14.15, -12.8); solide(u - 0.25, u + 0.25, -14.2, -12.75, SOL + 1.1); }
    }
    for (const x of [46.5, 50, 53.5]) ampoule(x, 2.75, -16.4, 3.4);
    loot(46.4, -19.05, 'argent', SOL + 1.05, 5); loot(44, -21.3, 'conserve'); loot(54.8, -21.85, 'munitions', SOL + 0.9, 2);
  }

  // ------------------------------------------------------------ maisons de la rive nord
  maison(61, 69, -23, -13, 6.3, [1.06, 0.80, 0.62], 's', { couche: BRIQUE }); cloture('x', -11.4, 61, 64); cloture('x', -11.4, 66, 69);
  maison(72.5, 81.5, -22, -13.5, 3.4, [0.76, 0.86, 0.96], 's');
  maison(85, 94, -23, -13, 6.3, [1.1, 0.96, 0.70], 's'); cloture('x', -11.4, 84.5, 88); cloture('x', -11.4, 91, 94.5);
  maison(98, 108, -22, -13.5, 3.4, [1.02, 0.76, 0.66], 's'); maison(113, 122, -23, -13, 6.3, [0.9, 0.94, 0.8], 's', { couche: BRIQUE }); maison(127, 136, -22, -13.5, 3.4, [1.08, 1.0, 0.86], 's');

  // ------------------------------------------------------------ entrée ouest, rive sud : une maison ouverte et deux closes
  {
    const P = mac([1.1, 0.98, 0.72], { eca: 0.5 }), x0 = -82, x1 = -71, z0 = 13.5, z1 = 22, h = 3.1;
    salle({ x0, x1, z0, z1, h, ext: P, int: '#aab49a', ouv: { n: [[-80.9, -79.2, 'fenetre'], [-77.4, -75.8, 'porte'], [-74, -72.3, 'fenetre']], o: [[16.5, 18.2, 'fenetre']], e: [[16.5, 18.2, 'fenetre']], s: [[-79, -77.4, 'fenetre']] } });
    mur('x', -75, -74.86, z0 + E, z1 - E, h, [[15.3, 16.8, 0, 2.6]], P, sty('enduit', '#b8a890', { sale: 0.6 }).style, -1);
    toitPente(x0, x1, z0, z1, h, 5.4, 'x', P, true, true);
    table(-78.6, 19, 1.4, 0.9); meuble('painted_wooden_chair_01', -78.6, 18, 0, [0.22, 0.27, 0.9]); meuble('painted_wooden_chair_01', -79.8, 19.2, PI / 2, [0.27, 0.22, 0.9]); meuble('electric_stove', -81.35, 20.8, PI / 2, [0.33, 0.25, 0.86]); meuble('painted_wooden_cabinet', -81.35, 15, PI / 2, [0.31, 0.6, 1.18]);
    meuble('old_bed_frame', -72, 20.2, 0, [0.46, 1.0, 0.5]); bx(n, toile('#8a8670'), -72.42, -71.58, SOL + 0.34, SOL + 0.5, 19.3, 21.1, false, 0.05); caisse(-71.6, 17.5, 0.42, 0.35, 0.8);
    ampoule(-78.5, 2.4, 17.5, h - 0.1); ampoule(-73, 2.4, 17.5, h - 0.1);
    loot(-78.3, 19, 'conserve', SOL + 0.76); loot(-72, 20, 'bandage', SOL + 0.5); loot(-71.6, 17.5, 'munitions', SOL + 0.35, 2);
    cloture('x', 10.6, -83, -77.6); cloture('x', 10.6, -75.6, -70);
    maison(-96, -87, 13.5, 22, 6.3, [0.96, 0.78, 0.68], 'n', { couche: BRIQUE }); maison(-67, -60, 13.5, 21, 3.4, [0.84, 0.92, 0.9], 'n');
    cloture('x', 10.6, -96, -93); cloture('x', 10.6, -91, -87);
  }

  // ------------------------------------------------------------ derrière le Sirocco : la maison des Vasseur et ses voisines
  {
    const P = mac([0.80, 0.90, 1.0], { eca: 0.55 }), x0 = -27, x1 = -17, z0 = 40, z1 = 49.5, h = 3.1;
    salle({ x0, x1, z0, z1, h, ext: P, int: '#c0ac90', ouv: { e: [[41.2, 42.9, 'fenetre'], [44.2, 45.8, 'porte'], [46.9, 48.6, 'fenetre']], n: [[-23, -21.4, 'fenetre']], s: [[-23, -21.4, 'fenetre']] }, battant: '#2f4a4a' });
    toitPente(x0, x1, z0, z1, h, 5.5, 'z', P, true, true);
    meuble('sofa_02', -24.4, 40.75, 0, [0.9, 0.41, 0.71]); table(-24.4, 42.3, 1.6, 0.65, 0.55); bx(et, peint('#3a342c', 0.15), -20.8, -20.2, SOL + 0.5, SOL + 0.95, 40.4, 40.8); bx(et, peint('#0e1410', 0, 0.1, 0.5), -20.74, -20.36, SOL + 0.56, SOL + 0.9, 40.8, 40.815); caisse(-20.5, 40.6, 0.7, 0.5, 0.5);
    meuble('wooden_bookshelf_worn', -26.4, 44.5, PI / 2, [0.29, 0.69, 2.06]);
    meuble('old_bed_frame', -26.1, 47.8, PI / 2, [1.0, 0.46, 0.5]); bx(n, toile('#6a7488'), -27 + E + 0.1, -25.2, SOL + 0.34, SOL + 0.5, 47.4, 48.2, false, 0.05);
    table(-20, 47.6, 1.3, 0.8); meuble('painted_wooden_chair_01', -20, 46.6, 0.2, [0.22, 0.27, 0.9]); ampoule(-22, 2.4, 44.5, h - 0.1);
    loot(-24.2, 42.3, 'cle', SOL + 0.55); loot(-24, 40.8, 'bandage', SOL + 0.4); loot(-20, 47.6, 'eau', SOL + 0.76, 2); loot(-26, 46.4, 'munitions', SOL, 2);
    cloture('z', -13.4, 39, 44); cloture('z', -13.4, 46, 50.5);
    maison(-27, -17.5, 55, 63, 6.3, [1.08, 0.92, 0.72], 'e'); maison(-26, -17, 68, 76, 3.4, [0.82, 0.94, 0.76], 'e'); maison(-27, -17, 82, 92, 6.3, [1.1, 0.80, 0.66], 'e', { couche: BRIQUE });
    cloture('z', -13.4, 54, 58); cloture('z', -13.4, 61, 64); cloture('z', -13.4, 81, 86); cloture('z', -13.4, 89, 93);
  }

  // ------------------------------------------------------------ à l'est de la tour et au sud des grands musées
  maison(69, 78, 13, 21, 3.4, [1.04, 0.92, 0.8], 'n'); maison(82, 91, 13, 22, 6.3, [0.9, 0.78, 0.7], 'o', { couche: BRIQUE }); maison(69, 79, 27, 36, 6.3, [0.84, 0.9, 1.0], 'o');
  maison(65, 74, 60, 69, 6.3, [1.1, 0.94, 0.68], 'o'); maison(65, 74, 74, 82, 3.4, [0.78, 0.9, 0.86], 'o'); maison(81, 91, 61, 70, 3.4, [1.06, 0.82, 0.74], 'o');

  // ------------------------------------------------------------ garage Bertin, dans le hangar de tôle (les tôles sont posées par ville.js)
  {
    const x0 = 11, x1 = 34, z0 = 14, z1 = 38, e = 0.12;
    // volumes des murs : la porte de côté (ouest) et celle de la façade nord restent ouvertes
    for (const [a, c] of [[x0, 15.6], [18.5, x1]]) solide(a, c, z0 - e, z0 + e, 4.7); solide(15.6, 18.5, z0 - e, z0 + e, 4.7, 3.4);
    for (const [a, c] of [[z0, 16.8], [21.4, z1]]) solide(x0 - e, x0 + e, a, c, 4.7); solide(x0 - e, x0 + e, 16.8, 21.4, 4.7, 3.0);
    solide(x0, x1, z1 - e, z1 + e, 4.7); solide(x1 - e, x1 + e, z0, z1, 4.7);
    bx(de, sty('dalle', '#746e62', { sale: 1, e: 0.35, hum: 0 }).style, x0, x1, TROTTOIR - 0.02, SOL, z0, z1, false, 0);
    panneau(3, x0 - 0.17, 3.75, 19.1, -PI / 2, 4.4); panneau(3, 22, 4.05, z0 - 0.17, PI, 5);
    // établi, outillage, ponts et pièces
    bx(b, bois(null), 14, 22, SOL + 0.86, SOL + 0.93, 36.6, 37.5); for (const x of [14.1, 18, 21.9]) bx(et, peint('#3a3a36', 0.5), x - 0.05, x + 0.05, SOL, SOL + 0.86, 36.7, 37.4); solide(14, 22, 36.6, 37.5, SOL + 0.93);
    for (const [x, c, w, h] of [[15, '#a82a1c', 0.45, 0.22], [17.4, '#3a4a5a', 0.3, 0.6], [20.9, '#b8861c', 0.5, 0.25]]) bx(et, peint(c, 0.35), x - w / 2, x + w / 2, SOL + 0.93, SOL + 0.93 + h, 36.9, 37.25);
    meuble('metal_tool_chest', 23.4, 37.2, PI, [0.35, 0.21, 0.65]);
    for (const [x, c] of [[25.4, '#2c5a3a'], [25.9, '#8a2a1c']]) { cyl(et, peint(c, 0.4), x, SOL, 37.3, 0.15, 1.35); solide(x - 0.16, x + 0.16, 37.14, 37.46, SOL + 1.35); }
    bx(et, peint('#b8861c', 0.5), 27, 28, SOL, SOL + 0.65, 36.6, 37.3, true);
    // au milieu : fûts, palettes et chariot de pièces
    for (const [x, z] of [[14.2, 24.4], [14.9, 24.1], [14.4, 25.1], [30.2, 33]]) meuble(r() < 0.5 ? 'Barrel_01' : 'Barrel_02', x, z, r() * 6, [0.27, 0.27, 0.88]);
    for (const [x, z] of [[25, 33.5], [26.4, 33.4], [25.1, 34.9]]) { caisse(x, z, 1.1, 0.16, 1.1); caisse(x, z, 0.7, 0.5, 0.6, SOL + 0.16); solide(x - 0.55, x + 0.55, z - 0.55, z + 0.55, SOL + 0.66); }
    bx(et, peint('#a82a1c', 0.4), 17.6, 18.8, SOL + 0.3, SOL + 0.86, 24.6, 25.3, true); for (let y = SOL + 0.42; y < SOL + 0.8; y += 0.15) bx(et, peint('#c8c4b8', 0.1, 0.3, 0.8), 17.8, 18.6, y, y + 0.02, 25.3, 25.315);
    for (const x of [17.7, 18.7]) for (const z of [24.7, 25.2]) cyl(et, peint('#151412', 0, 0.8, 0), x, SOL, z, 0.06, 0.3, 8);
    for (const z of [18, 21, 24, 27]) meuble('worn_metal_rack', 33.4, z, -PI / 2, [0.3, 0.46, 1.9]);
    meuble('covered_car', 27, 24.5, 0.04, [0.9, 2.2, 1.4]); meuble('covered_car', 15.6, 31.2, PI - 0.06, [0.9, 2.2, 1.4]);
    for (const x of [19.1, 21.9]) { bx(et, peint('#b8861c', 0.45), x - 0.12, x + 0.12, SOL, SOL + 2.5, 28.6, 28.9, true); bx(et, peint('#3a3a36', 0.5), x - 0.08, x + 0.08, SOL + 0.25, SOL + 0.4, 26.4, 31); }
    for (const [x, z] of [[12, 36.4], [12.1, 35], [30.6, 36.6]]) for (let i = 0; i < 4 - (x > 20 ? 2 : 0); i++) pose('old_tyre', x + r.pm(0.05), z + r.pm(0.05), r() * 6, { y: SOL + 0.09 + i * 0.17, rx: PI / 2 });
    for (const [x, z] of [[12, 36.4], [12.1, 35], [30.6, 36.6]]) solide(x - 0.32, x + 0.32, z - 0.32, z + 0.32, SOL + 0.7);
    meuble('Barrel_02', 31.6, 15.4, 1, [0.28, 0.28, 0.88]); meuble('Barrel_01', 32.5, 15.6, 2, [0.28, 0.28, 0.88]); caisse(13, 31, 0.52, 0.46, 1.24); meuble('metal_jerrycan', 31, 16, 0.3);
    for (const [x, z] of [[17, 21], [27, 21], [17, 31], [27, 31]]) { bx(et, peint('#2f2a24', 0.4), x - 0.7, x + 0.7, 4.05, 4.14, z - 0.1, z + 0.1); bx(lu, lueur('#e8f0d8', 2.5), x - 0.62, x + 0.62, 4.02, 4.05, z - 0.06, z + 0.06); bx(et, peint('#2f2a24', 0.4), x - 0.01, x + 0.01, 4.14, 5.2, z - 0.01, z + 0.01); }
    loot(30.4, 15.4, 'essence'); loot(15.9, 36.95, 'batterie', SOL + 0.93); loot(19.4, 36.95, 'batterie', SOL + 0.93); loot(18.4, 36.85, 'cle', SOL + 0.93); loot(13, 31, 'munitions', SOL + 0.46, 3); loot(24, 22, 'essence');
  }

  // ------------------------------------------------------------ le bord nord : terrain vague, murs de fond, remises
  {
    const sol = mac([0.9, 0.8, 0.64], { noir: 0.15, eca: 0.8 }); m.quad([[-115, -0.03, -39.6], [185, -0.03, -39.6], [185, -0.03, -105], [-115, -0.03, -105]], [0, 1, 0], [[-115, 39.6, 300, 65], [185, 39.6, 300, 65], [185, 105, 300, 65], [-115, 105, 300, 65]], sol);
    for (const [a, c] of [[-100, -62.2], [-2.8, 175]]) for (let x = a; x < c - 0.1;) { const l = Math.min(c - x, r.entre(5, 11)), h = r.entre(2.3, 3.3), s = mac(r.choix([[1.35, 0.9, 0.7], [1.05, 1.0, 0.9], [1.1, 0.8, 0.68]]), { couche: r() < 0.6 ? BRIQUE : PLATRE, eca: 0.6 }); bloc(x, x + l, 0, h, -37.5, -37.2, s); bloc(x - 0.05, x + 0.35, 0, h + 0.25, -37.58, -37.12, s, false); x += l; }
    for (const [x, w, h] of [[-96, 7, 3.1], [-66, 3.6, 2.8], [10, 6, 3.4], [22, 4.5, 2.9], [47, 8, 3.6], [64, 6, 3.0], [88, 7, 3.4], [106, 5, 2.9], [142, 9, 3.4], [158, 7, 3.0]]) { const s = mac(r.choix([[1.2, 0.85, 0.7], [0.9, 0.95, 0.85], [1.0, 0.92, 0.8]]), { couche: r() < 0.5 ? BRIQUE : PLATRE }); bloc(x, x + w, 0, h, -37.2, -31.5, s); m.boite(x - 0.15, x + w + 0.15, h, h + 0.15, -37.3, -31.3, mac([0.5, 0.45, 0.4], { noir: 0.4 }), 'nseohb'); bx(b, bois('#5a4a3a'), x + w / 2 - 0.9, x + w / 2 + 0.9, 0.15, 2.3, -31.5, -31.42); }
    // quelques maisons au fond, pour que la rangée ne se découpe pas sur le vide
    for (const [x, c] of [[-94, [0.9, 0.96, 0.9]], [-8, [1.0, 0.9, 0.8]], [36, [0.86, 0.9, 1.0]], [74, [1.1, 0.92, 0.72]], [112, [0.96, 0.8, 0.7]], [146, [1.0, 1.0, 0.9]]]) maison(x, x + 9, -52, -43, 6.3, c, 's');
  }

  // ---- maillages
  g.add(m.maillage(F, 'bourg'));
  for (const [l, mat, nom, ombre] of [[de, M.deco, 'bourg-sols', false], [lu, M.lueur, 'bourg-lueurs', false], [aff, M.affiche(planche()), 'bourg-enseignes', false], [vit, M.vitre, 'bourg-vitres', false]]) if (l.nb) { const q = l.maillage(mat, nom); q.castShadow = ombre; if (nom === 'bourg-vitres') q.renderOrder = 6; g.add(q); }
  return { butin, emprises };
}
