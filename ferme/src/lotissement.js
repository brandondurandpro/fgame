// Le lotissement des Pommiers, à l’est de la cour : une rue, huit pavillons avec leurs jardins, et ce que les gens y ont laissé.
// Tout est bâti en repère monde, au carré ; l’emprise, la rue et les parcelles sont dans relief.js (la nature et les collisions les lisent).
// Une maison se décrit dans son repère : a le long de la façade (vers l’est), b en profondeur depuis la rue.
import * as THREE from 'three';
import { V, Lot, hasard, teinte } from './outils.js';
import { VILLE, RUE, PARCELLES } from './relief.js';
import { sty } from './immeuble.js';
import { Murs } from './ville.js';
import { CACHETTES, EPAVES } from './registre.js';

const PI = Math.PI, SOL = 0.16, E = 0.22, D = 7, ETAGE = 2.9, PLAFOND = 2.7, PENTE = 0.55, PLATRE = 0, BRIQUE = 2, BETON = 3;
const croise = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

/** Ce que le joueur a bâti dans une partie enregistrée : des rectangles au sol. */
export function batisAnciens(c) {
  const L = [];
  for (const [, i, j, , o] of c?.p || []) L.push(o === 'x' ? { x0: i * 3, x1: i * 3 + 3, z0: j * 3 - 0.1, z1: j * 3 + 0.1 } : o === 'z' ? { x0: i * 3 - 0.1, x1: i * 3 + 0.1, z0: j * 3, z1: j * 3 + 3 } : { x0: i * 3, x1: i * 3 + 3, z0: j * 3, z1: j * 3 + 3 });
  for (const [, x, , z, axe, l] of c?.b || []) { const X = axe === 'x', a = l / 2; L.push({ x0: x - (X ? a : 0.11), x1: x + (X ? a : 0.11), z0: z - (X ? 0.11 : a), z1: z + (X ? 0.11 : a) }); }
  return L;
}

/** Panneaux peints : une seule planche de huit bandes. */
const TEXTES = [['LOTISSEMENT DES POMMIERS', '#1e3a2a', '#f0e8c8'], ['RUE DES POMMIERS', '#20365a', '#e8e8e0'], ['À VENDRE  ·  06 12 48 77', '#e4d8b0', '#7a1a14'], ['CONDAMNÉE  ·  NE PAS ENTRER', '#c9bfa2', '#8c1d18'],
  ['N° 1    N° 3    N° 5    N° 7', '#d8d0ba', '#1a1a18'], ['N° 2    N° 4    N° 6    N° 8', '#d8d0ba', '#1a1a18']];
function planche() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  TEXTES.forEach(([s, fond, encre], i) => { const y = i * 128; g.fillStyle = fond; g.fillRect(0, y, 1024, 128); if (i > 3) { g.fillStyle = encre; g.font = 'bold 86px Georgia, "Liberation Serif", serif'; s.split(/ {2,}/).forEach((n, k) => g.fillText(n, 128 + k * 256, y + 66)); return; } let t = 88; g.strokeStyle = encre; g.lineWidth = 5; g.strokeRect(9, y + 9, 1006, 110); do { g.font = `bold ${t}px Georgia, "Liberation Serif", serif`; t -= 2; } while (g.measureText(s).width > 950 && t > 20); g.fillStyle = encre; g.fillText(s, 512, y + 67); });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx;
}

/**
 * M : les matières ; facade : la matière des murs de la ville ; hauteur(x, z) : le sol ; sauve : la partie enregistrée, lue avant de bâtir.
 * Renvoie le lotissement : groupe, butin, morts, entrees (portes extérieures), portes (intérieures), emprises (repère de la ville),
 * brancher(monde) pour les collisions, maj et etat pour le jeu, voir(oeil, dehors) pour l’affichage.
 */
export function creerLotissement({ M, facade, hauteur, sauve }) {
  const r = hasard(8123), H = hauteur, groupe = new THREE.Group(); groupe.name = 'lotissement';
  const blocs = [], gardes = [], tabliers = [], planchers = [], obstacles = [], butin = [], morts = [], entrees = [], portes = [], emprises = [], maisons = [];
  // les parcelles où le joueur avait déjà bâti restent nues
  // relevé une fois pour toutes, à la première partie qui découvre le lotissement : ce qu’on bâtit ensuite dans un jardin ne fait rien disparaître
  const memo = sauve?.modules?.lotissement, deja = memo ? memo.deja || [] : batisAnciens(sauve?.modules?.construction), vides = memo?.vides ?? PARCELLES.filter(p => deja.some(q => croise(p, q))).map(p => p.cle);
  const libre = (x0, x1, z0, z1) => !deja.some(q => croise({ x0, x1, z0, z1 }, q));

  // ---------------------------------------------------------------- styles
  const bois = (c, couvre = 0.8) => ({ c: c ? teinte(c) : [1, 1, 1], u: [c ? couvre : 0, 0.08, r(), 0.6], l: [0, 0, 0, 0] });
  const peint = (c, rouille = 0.12, rug = 0.5, met = 0.1) => ({ c: teinte(c), u: [rouille, 0.1, r(), 0], l: [met, rug, 0.15, 0] });
  const toile = c => ({ c: teinte(c), u: [0, 0, r(), 0], l: [0, 0, 0, 0] });
  const deco = (k, c, o = {}) => sty(k, c, { sale: 0.55, ...o }).style;
  const mac = (c, couche = PLATRE, eca = 0.25) => ({ c, couche, graine: r(), casse: 0.25, rdc: 0, d: [0, 0, 0, eca] });

  // ---------------------------------------------------------------- lots : dehors d'un seul tenant, chaque intérieur à part
  const lots = () => { const o = { bois: new Lot(), tole: new Lot(), tissu: new Lot(), deco: new Lot(), vitre: new Lot(), affiche: new Lot() }; for (const k in o) o[k].r = r; return o; };
  const X = lots(), murs = new Murs();
  /** Boîte d'un lot, donnée par ses bornes. */
  const bx = (lot, s, x0, x1, y0, y1, z0, z1, ch = 0) => { lot.style(s).boite(x1 - x0, y1 - y0, z1 - z0, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, ch: Math.min(ch, (x1 - x0) / 4, (y1 - y0) / 4, (z1 - z0) / 4) }); };
  const solide = (L, x0, x1, z0, z1, y0, y1) => L.push({ x0, x1, y0, y1, z0, z1 });
  const rond = (x, z, k, h = 1.2) => obstacles.push({ x, z, r: k, y0: -0.5, y1: h });
  const panneau = (i, x, y, z, ry, w, h = w / 8, u0 = 0, u1 = 1) => {
    const v0 = 1 - (i + 1) / 8, v1 = 1 - i / 8, N = V(0, 0, 1), a = X.affiche.style({ c: [1, 1, 1], u: [0, 0, r(), 0], l: [0, 0, 0, 0] }).entrer(x, y, z, ry), q = [a.sommet(V(-w / 2, -h / 2, 0.022), N, u0, v0), a.sommet(V(w / 2, -h / 2, 0.022), N, u1, v0), a.sommet(V(w / 2, h / 2, 0.022), N, u1, v1), a.sommet(V(-w / 2, h / 2, 0.022), N, u0, v1)]; a.tri(q[0], q[1], q[2]); a.tri(q[0], q[2], q[3]); a.sortir();
    X.bois.style(bois('#4a3a2a', 0.6)).boite(w + 0.05, h + 0.05, 0.02, { x, y, z, ry, ch: 0 });
  };
  /** Vitre sale : rectangle vertical entre deux points du sol. */
  const vitre = (x0, z0, x1, z1, y0, y1) => { const vit = X.vitre, nr = V(z1 - z0, 0, x0 - x1).normalize(), l = Math.hypot(x1 - x0, z1 - z0), a = r() * 7, q = [[x0, y0, z0, a, 0], [x1, y0, z1, a + l, 0], [x1, y1, z1, a + l, y1 - y0], [x0, y1, z0, a, y1 - y0]].map(([x, y, z, u, v]) => vit.sommet(V(x, y, z), nr, u, v)); vit.tri(q[0], q[1], q[2]); vit.tri(q[0], q[2], q[3]); };

  // ---------------------------------------------------------------- petits objets du dehors
  /** Voiture abandonnée, le long de z si ry = 0 : on la dépouille comme les autres épaves. */
  function auto(x, z, ry, hex) {
    const y = H(x, z), long = Math.abs(Math.sin(ry)) > 0.7, t = X.tole;
    t.style(peint(hex, 0.34, 0.4, 0.35)).entrer(x, y, z, ry).boite(1.72, 0.46, 4.05, { y: 0.60, ch: 0.16 }).boite(1.62, 0.16, 1.15, { y: 0.86, z: 1.35, ch: 0.07 }).boite(1.48, 0.08, 1.45, { y: 1.40, z: -0.35, ch: 0.03 });
    for (const a of [-0.72, 0.72]) for (const b of [0.55, -0.32, -1.22]) t.boite(0.06, 0.52, 0.09, { x: a, y: 1.12, z: b, rx: b > 0 ? -0.5 : b < -1 ? 0.35 : 0, ch: 0.01 });
    t.style(peint('#0c1012', 0, 0.12, 0.5)).boite(1.44, 0.46, 1.62, { y: 1.12, z: -0.38, ch: 0.12 });
    t.style(peint('#181816', 0.05, 0.85)).boite(1.74, 0.18, 0.14, { y: 0.46, z: 2.04, ch: 0.04 }).boite(1.74, 0.18, 0.14, { y: 0.46, z: -2.04, ch: 0.04 });
    for (const a of [-1, 1]) for (const b of [-1.28, 1.34]) { t.style(peint('#121210', 0.05, 0.95)).cylindre(V(a * 0.66, 0.31, b), V(a * 0.90, 0.31, b), 0.31, 0.31, 14); t.style(peint('#8a8f86', 0.4, 0.4, 0.7)).cylindre(V(a * 0.90, 0.31, b), V(a * 0.915, 0.31, b), 0.15, 0.15, 10); }
    t.style(peint('#d8d4c0', 0.1, 0.15, 0.6)).boite(0.32, 0.13, 0.05, { x: -0.55, y: 0.68, z: 2.03 }).boite(0.32, 0.13, 0.05, { x: 0.55, y: 0.68, z: 2.03 }); t.style(peint('#6a1410', 0.2, 0.3)).boite(0.3, 0.12, 0.05, { x: -0.58, y: 0.70, z: -2.03 }).boite(0.3, 0.12, 0.05, { x: 0.58, y: 0.70, z: -2.03 }); t.sortir();
    solide(blocs, x - (long ? 2.08 : 0.9), x + (long ? 2.08 : 0.9), z - (long ? 0.9 : 2.08), z + (long ? 0.9 : 2.08), -1, y + 1.42); EPAVES.push([x, z, 0.9, 2.08, ry]);
  }
  /** Clôture de a à b : 'piquets' blancs, 'lisses' de bois ou 'muret'. */
  function cloture(a, b, sorte, teinteBois) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.3 || !libre(Math.min(a[0], b[0]) - 0.05, Math.max(a[0], b[0]) + 0.05, Math.min(a[1], b[1]) - 0.05, Math.max(a[1], b[1]) + 0.05)) return;
    const P = t => [a[0] + dx * t, a[1] + dz * t], ry = Math.atan2(-dz, dx), y = H(...P(0.5)); obstacles.push({ a, b, r: sorte === 'muret' ? 0.12 : 0.06, y0: -0.5, y1: sorte === 'muret' ? 0.85 : 1.1 });
    if (sorte === 'muret') { const x0 = Math.min(a[0], b[0]) - 0.11, x1 = Math.max(a[0], b[0]) + 0.11, z0 = Math.min(a[1], b[1]) - 0.11, z1 = Math.max(a[1], b[1]) + 0.11; murs.boite(x0, x1, y - 0.1, y + 0.7, z0, z1, mac([0.92, 0.86, 0.76], BRIQUE), 'nseoh'); murs.boite(x0 - 0.04, x1 + 0.04, y + 0.7, y + 0.78, z0 - 0.04, z1 + 0.04, mac([0.8, 0.78, 0.72], BETON), 'nseohb'); solide(blocs, x0, x1, z0, z1, -1, y + 0.78); return; }
    const n = Math.max(1, Math.round(l / 1.8)); for (let i = 0; i <= n; i++) { const [x, z] = P(i / n); bx(X.bois, bois(teinteBois, 0.7), x - 0.05, x + 0.05, y - 0.1, y + 1.06, z - 0.05, z + 0.05); }
    const [mx, mz] = P(0.5); for (const h of sorte === 'lisses' ? [0.35, 0.65, 0.95] : [0.3, 0.76]) X.bois.style(bois(teinteBois, 0.6)).boite(l, sorte === 'lisses' ? 0.11 : 0.07, 0.035, { x: mx, y: y + h, z: mz, ry, rz: r.pm(0.008), ch: 0 });
    if (sorte === 'piquets') for (let i = 1, m = Math.floor(l / 0.19); i < m; i++) { if (r() < 0.04) continue; const [x, z] = P(i / m); X.bois.style(bois(teinteBois, r.entre(0.5, 0.85))).boite(0.085, r.entre(0.88, 0.96), 0.022, { x, y: y + 0.5, z, ry, rz: r.pm(0.03), ch: 0 }); }
  }
  function boiteLettres(x, z, num, ry) {
    const y = H(x, z); bx(X.tole, peint('#3a3a34', 0.4), x - 0.03, x + 0.03, y - 0.1, y + 1.05, z - 0.03, z + 0.03); X.tole.style(peint(r.choix(['#8c1d18', '#2a4a6a', '#3a5a3a', '#c8b060']), 0.3, 0.4, 0.3)).boite(0.4, 0.3, 0.26, { x, y: y + 1.18, z, ry, ch: 0.06 });
    panneau(num % 2 ? 4 : 5, x + Math.sin(ry) * 0.135, y + 1.18, z + Math.cos(ry) * 0.135, ry, 0.24, 0.12, ((num - 1) >> 1) * 0.25, ((num - 1) >> 1) * 0.25 + 0.25); rond(x, z, 0.17, 1.3);
  }
  function lampadaire(x, z, s) {
    if (!libre(x - 0.15, x + 0.15, z - 0.15, z + 0.15)) return; const y = H(x, z), t = X.tole.style(peint('#5d5a50', 0.36, 0.55, 0.2)); t.cylindre(V(x, y - 0.1, z), V(x, y + 4.6, z), 0.085, 0.055, 10); t.boite(0.07, 0.07, 1.1, { x, y: y + 4.6, z: z + s * 0.52, ch: 0 }); t.boite(0.26, 0.14, 0.5, { x, y: y + 4.55, z: z + s * 1.15, ch: 0.05 }); t.boite(0.22, 0.4, 0.22, { x, y: y + 0.25, z }); rond(x, z, 0.12, 4.5);
  }
  function buisson(x, z, k = 1) { const y = H(x, z); for (let i = 0; i < 5; i++) X.tissu.style(toile(r.choix(['#3a4420', '#2e3a1c', '#4a4a22', '#55441c']))).dans([x + r.pm(0.28 * k), y + 0.22 * k + r() * 0.22 * k, z + r.pm(0.28 * k), r() * 6, r.pm(0.4), r.pm(0.4)], l => l.tour([[0, -0.3 * k], [0.24 * k, -0.2 * k], [0.34 * k, 0.02], [0.2 * k, 0.26 * k], [0, 0.31 * k]], 7, { vif: false })); rond(x, z, 0.35 * k, 0.9); }

  // ---------------------------------------------------------------- les maisons
  function maison(P, o) {
    const { x: X0, w: W, zf, s, cle } = P, F = SOL, etages = o.etages || 1, HM = F + (etages > 1 ? ETAGE + 2.6 : 2.85), dedans = new THREE.Group(), I = lots(); dedans.name = 'lotissement-' + cle;
    const Z = b => zf - s * b, R = (a0, a1, b0, b1) => [X0 + a0, X0 + a1, Math.min(Z(b0), Z(b1)), Math.max(Z(b0), Z(b1))];
    const ext = mac(o.mur, o.couche ?? PLATRE), int = deco('enduit', o.papier, { e: 0.35, sale: 0.5 }), cadre = bois(o.cadre || '#ded6c0', 0.7), tuile = () => peint(o.tuile, r.entre(0.18, 0.42), 0.75, 0.05);
    const dur = (L, a0, a1, b0, b1, y0, y1) => { const [x0, x1, z0, z1] = R(a0, a1, b0, b1); solide(L, x0, x1, z0, z1, y0, y1); };
    const boite = (lot, st, a0, a1, y0, y1, b0, b1, ch) => { const [x0, x1, z0, z1] = R(a0, a1, b0, b1); bx(lot, st, x0, x1, y0, y1, z0, z1, ch); };
    const sol = (a0, a1, b0, b1, y, y2 = y) => { const [x0, x1, z0, z1] = R(a0, a1, b0, b1); /* en rampe : y en b0, y2 en b1 */ const renverse = y2 !== y && Z(b1) < Z(b0); planchers.push({ x0, x1, z0, z1, y: renverse ? y2 : y, y2: renverse ? y : y2, axe: 'z' }); };

    // ---- murs : u court le long de la face, d rentre depuis le nu extérieur
    const FACES = { av: [0, W, (u0, u1, d0, d1) => [u0, u1, d0, d1]], ar: [0, W, (u0, u1, d0, d1) => [u0, u1, D - d1, D - d0]], g: [E, D - E, (u0, u1, d0, d1) => [d0, d1, u0, u1]], d: [E, D - E, (u0, u1, d0, d1) => [W - d1, W - d0, u0, u1]] };
    /** trous : [u0, u1, y0, y1, genre] au-dessus du plancher ; genre : 'porte', 'fenetre'. */
    const face = (nom, trous) => {
      const [u0, u1, A] = FACES[nom], haut = HM - F, creux = o.condamnee ? [] : trous, U = [...new Set([u0, u1, ...creux.flatMap(q => [q[0], q[1]])])].sort((p, q) => p - q), Yv = [...new Set([0, haut, ...creux.flatMap(q => [q[2], q[3]])])].sort((p, q) => p - q);
      for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < Yv.length - 1;) {
        const plein = k => { const p = (U[i] + U[i + 1]) / 2, q = (Yv[k] + Yv[k + 1]) / 2; return !creux.some(t => p > t[0] && p < t[1] && q > t[2] && q < t[3]); }; if (!plein(j)) { j++; continue; } let e = j + 1; while (e < Yv.length - 1 && plein(e)) e++;
        const [a0, a1, b0, b1] = A(U[i], U[i + 1], 0, E), [x0, x1, z0, z1] = R(a0, a1, b0, b1); murs.boite(x0, x1, F + Yv[j], F + Yv[e], z0, z1, ext, 'nseohb'); solide(blocs, x0, x1, z0, z1, Yv[j] < 0.05 ? -1 : F + Yv[j], F + Yv[e]);
        const v0 = Math.max(U[i], E), v1 = Math.min(U[i + 1], (nom === 'av' || nom === 'ar' ? W : D) - E); if (v1 > v0 && !o.condamnee) boite(I.deco, int, ...((q) => [q[0], q[1], F + Yv[j], F + Yv[e], q[2], q[3]])(A(v0, v1, E, E + 0.012)));
        j = e;
      }
      for (const [p, q, y0, y1, genre] of trous) {
        const piece = (lot, st, a, b, h0, h1, d0, d1, ch) => { const [a0, a1, b0, b1] = A(a, b, d0, d1); boite(lot, st, a0, a1, F + h0, F + h1, b0, b1, ch); };
        if (o.condamnee) { // ouverture murée de planches, sur un fond noir
          piece(X.tole, peint('#0b0a08', 0, 0.95), p, q, y0, y1, -0.012, 0.01);
          for (let h = y0 + 0.08, k = 0; h < y1 - 0.05; h += 0.2 + r() * 0.04, k++) { const [a0, a1, b0, b1] = A(p - 0.1, q + 0.1, -0.06 - (k % 2) * 0.012, -0.018), [x0, x1, z0, z1] = R(a0, a1, b0, b1), long = x1 - x0 > z1 - z0; X.bois.style(bois(r.choix([null, '#8a6a44', '#6a5238']), 0.35)).boite(long ? x1 - x0 : z1 - z0, 0.15, long ? z1 - z0 : x1 - x0, { x: (x0 + x1) / 2, y: F + h, z: (z0 + z1) / 2, ry: long ? 0 : PI / 2, rz: r.pm(0.07), ch: 0 }); }
          continue;
        }
        for (const a of [p, q - 0.06]) piece(X.bois, cadre, a, a + 0.06, y0, y1, -0.02, E + 0.02); piece(X.bois, cadre, p - 0.06, q + 0.06, y1 - 0.02, y1 + 0.09, -0.04, E + 0.02);
        if (genre === 'porte') continue;
        piece(X.bois, cadre, p - 0.08, q + 0.08, y0 - 0.07, y0 + 0.02, -0.09, E + 0.04); piece(X.bois, cadre, (p + q) / 2 - 0.025, (p + q) / 2 + 0.025, y0, y1, 0.08, 0.14); piece(X.bois, cadre, p, q, y0 + (y1 - y0) * 0.6, y0 + (y1 - y0) * 0.6 + 0.04, 0.08, 0.14);
        for (const k of [0, 1]) if (r() < 0.6) { const [a0, , b0] = A(p + k * (q - p) / 2, p + (k + 1) * (q - p) / 2, 0.11, 0.12), [, a1, , b1] = A(p + k * (q - p) / 2, p + (k + 1) * (q - p) / 2, 0.11, 0.12); const long = nom === 'av' || nom === 'ar'; vitre(X0 + (long ? a0 : (a0 + a1) / 2), long ? Z((b0 + b1) / 2) : Z(b0), X0 + (long ? a1 : (a0 + a1) / 2), long ? Z((b0 + b1) / 2) : Z(b1), F + y0, F + y1); }
        if (o.volet) for (const [c, k] of [[p, -1], [q, 1]]) { const lv = (q - p) / 2; const a = c + (k < 0 ? -lv - 0.08 : 0.08); if (r() < 0.12 || a < u0 - E || a + lv > u1 + E || trous.some(t => t[0] !== p && a < t[1] && a + lv > t[0] && y0 < t[3] && y1 > t[2])) continue; piece(X.bois, bois(o.volet, 0.75), a, a + lv, y0, y1, -0.05, -0.008); for (const h of [y0 + 0.15, y1 - 0.22]) piece(X.bois, bois(o.volet, 0.5), a + 0.03, a + lv - 0.03, h, h + 0.07, -0.07, -0.05); }
      }
    };
    const porteA = o.porte, fen = (u, y = 0, l = 1.3) => [u, u + l, y + 0.95, y + 2.2, 'fenetre'], porte = (u, l = 1.1) => [u, u + l, 0, 2.28, 'porte'];
    face('av', [porte(porteA), ...o.av.map(a => fen(a)), ...(etages > 1 ? [fen(0.9, ETAGE), fen(3.5, ETAGE), fen(5.9, ETAGE, 1.1)] : [])]);
    face('ar', [...(o.derriere != null ? [porte(o.derriere)] : []), ...o.ar.map(a => fen(a)), ...(etages > 1 ? [fen(1.1, ETAGE), fen(5.2, ETAGE)] : [])]);
    face('g', [fen(1.5), fen(4.4), ...(etages > 1 ? [fen(1.2, ETAGE), fen(4.6, ETAGE)] : [])]);
    face('d', o.garage ? [] : etages > 1 ? [fen(5.2, ETAGE, 1.1)] : [fen(2.8)]);
    // soubassement et seuil
    { const [x0, x1, z0, z1] = R(-0.03, W + 0.03, -0.03, D + 0.03); murs.boite(x0, x1, -0.1, F - 0.006, z0, z1, mac([0.74, 0.72, 0.68], BETON, 0.5), 'nseoh'); }
    boite(X.deco, deco('dalle', '#9a948a'), porteA - 0.2, porteA + 1.3, -0.05, F * 0.55, -0.75, -0.03);

    // ---- toit à deux pans, faîtage le long de la rue : rangs de tuiles peintes, pignons, faîtière, cheminée, gouttières
    const mi = D / 2, montee = mi * PENTE, deb = 0.38, larg = Math.hypot(mi + deb, (mi + deb) * PENTE);
    for (const k of [0, 1]) {
      const dz = Z(mi) - Z(k ? D : 0), pente = V(0, montee, dz).normalize(), hy = Math.abs(pente.z) * 0.045, hz = -Math.sign(dz) * pente.y * 0.045, n = Math.ceil(larg / 0.34);
      for (let i = 0; i < n; i++) {
        const b = -deb + (i + 0.5) / n * (mi + deb), y = HM + b * PENTE + hy + (i % 2) * 0.012, z = Z(k ? D - b : b) + hz;
        X.bois.style(bois(o.tuile, r.entre(0.55, 0.82))).barre(V(X0 - 0.3, y, z), V(X0 + W + 0.3 + r.pm(0.04), y, z), larg / n * 1.22, 0.04, { haut: pente, r, courbe: 0.006, vrille: 0.008 });
      }
      for (const a of [-0.28, W + 0.28]) X.bois.style(bois('#4a3a2a', 0.6)).barre(V(X0 + a, HM - deb * PENTE - 0.03, Z(k ? D + deb : -deb)), V(X0 + a, HM + montee - 0.02, Z(mi)), 0.14, 0.05, { haut: pente, r });
      boite(X.tole, peint('#5a6058', 0.45), -0.32, W + 0.32, HM - deb * PENTE - 0.08, HM - deb * PENTE, k ? D + deb - 0.06 : -deb - 0.06, k ? D + deb + 0.06 : -deb + 0.06);
    }
    X.tole.style(peint(o.tuile, 0.3, 0.6)).cylindre(V(X0 - 0.34, HM + montee + 0.06, Z(mi)), V(X0 + W + 0.34, HM + montee + 0.06, Z(mi)), 0.09, 0.09, 8);
    for (const [a, est] of [[0.02, false], [W - 0.02, true]]) { const x = X0 + a, za = Math.min(Z(0), Z(D)), zb = Math.max(Z(0), Z(D)), zm = Z(mi), Q = est ? [[x, HM, zb], [x, HM, za], [x, HM + montee, zm], [x, HM + montee, zm]] : [[x, HM, za], [x, HM, zb], [x, HM + montee, zm], [x, HM + montee, zm]]; murs.quad(Q, [est ? 1 : -1, 0, 0], Q.map(p => [p[2], p[1], D, montee]), ext); }
    { const [x0, x1, z0, z1] = R(W - 1.5, W - 0.95, mi + 0.5, mi + 1.05); murs.boite(x0, x1, HM, HM + montee + 0.35, z0, z1, mac([1.1, 0.8, 0.66], BRIQUE), 'nseo'); bx(X.tole, peint('#3a3029', 0.4), x0 - 0.06, x1 + 0.06, HM + montee + 0.35, HM + montee + 0.44, z0 - 0.06, z1 + 0.06); }
    for (let k = 0; k < 3; k++) dur(tabliers, 0, W, k * mi / 3, D - k * mi / 3, k ? HM + montee * k / 3 : HM - 0.1, HM + montee * (k + 1) / 3);

    emprises.push([X0, X0 + W, Math.min(Z(0), Z(D)), Math.max(Z(0), Z(D))]);
    const fini = () => {
      for (const [k, mat] of [['bois', M.bois], ['tole', M.tole], ['tissu', M.tissu], ['deco', M.deco]]) if (I[k].nb) { const m = I[k].maillage(mat, `lotissement-${cle}-${k}`); m.castShadow = false; dedans.add(m); }
      if (dedans.children.length) { groupe.add(dedans); maisons.push({ g: dedans, x: X0 + W / 2, z: Z(mi) }); }
    };
    if (o.condamnee) { // porte clouée, croix à la bombe, écriteau
      for (const [y, rz] of [[0.75, 0.5], [1.3, -0.48], [1.75, 0.06]]) { const [x0, x1] = R(porteA - 0.1, porteA + 1.2, 0, 0.1); X.bois.style(bois('#8a6a44', 0.35)).boite(x1 - x0 + 0.25, 0.18, 0.04, { x: (x0 + x1) / 2, y: F + y, z: Z(-0.09), rz, ch: 0 }); }
      panneau(3, X0 + porteA + 0.55, F + 2.42, Z(-0.06), s > 0 ? 0 : PI, 2.1);
      fini(); return;
    }

    // ---- sol, plafond
    const [sa0, sa1] = [W - E - 1.15, W - E], [sb0, sb1] = [1.1, 4.9]; // l'escalier, le long du mur de droite
    boite(I.deco, deco('parquet', o.parquet || '#8a7458', { e: 0.4, rug: 0.75 }), E, o.cloison || W - E, F - 0.03, F, E, D - E);
    if (o.cloison) boite(I.deco, deco('parquet', '#6a5040', { e: 0.4, rug: 0.75 }), o.cloison, W - E, F - 0.03, F, E, D - E);
    boite(I.deco, deco('dalle', '#8a847a'), porteA, porteA + 1.1, F - 0.03, F, 0, E); if (o.derriere != null) boite(I.deco, deco('dalle', '#8a847a'), o.derriere, o.derriere + 1.1, F - 0.03, F, D - E, D);
    sol(0, W, 0, D, F);
    const dalleHaute = (a0, a1, b0, b1, y0, y1, st) => { boite(I.deco, st, a0, a1, y0, y1, b0, b1); };
    const plafond = deco('enduit', '#f4f0e4', { e: 0.3, sale: 0.15 }), morceaux = etages > 1 ? [[E, sa0, E, D - E], [sa0, sa1, sb1, D - E], [sa0, sa1, E, sb0]] : [[E, W - E, E, D - E]];
    for (const [a0, a1, b0, b1] of morceaux) { dalleHaute(a0, a1, b0, b1, F + PLAFOND, F + PLAFOND + 0.04, plafond); dur(tabliers, a0, a1, b0, b1, F + PLAFOND, F + ETAGE); }

    // ---- cloisons (repère : le long de b en a = c, ou le long de a en b = c), percées d'une porte [u0, u1]
    const cloison = (axe, c, u0, u1, trou, y = F, h = PLAFOND) => {
      for (const [p, q, y0, y1] of trou ? [[u0, trou[0], 0, h], [trou[1], u1, 0, h], [trou[0], trou[1], 2.25, h]] : [[u0, u1, 0, h]]) { if (q - p < 0.02) continue; const [a0, a1, b0, b1] = axe === 'b' ? [c - 0.05, c + 0.05, p, q] : [p, q, c - 0.05, c + 0.05]; boite(I.deco, int, a0, a1, y + y0, y + y1, b0, b1); dur(blocs, a0, a1, b0, b1, y + y0, y + y1); }
      if (trou) for (const p of trou) { const [a0, a1, b0, b1] = axe === 'b' ? [c - 0.07, c + 0.07, p - 0.03, p + 0.03] : [p - 0.03, p + 0.03, c - 0.07, c + 0.07]; boite(I.bois, cadre, a0, a1, y, y + 2.28, b0, b1); }
    };
    if (o.cloison) { cloison('b', o.cloison, E, D - E, [4.3, 5.3]); portes.push({ x: X0 + o.cloison, y: F, z: Z(4.8), nx: -1, nz: 0, l: 1.0, h: 2.22, c: '#7a6a52', lot: true }); }

    // ---- escalier et étage
    if (etages > 1) {
      const Hm = b => F + ETAGE * (b - sb0) / (sb1 - sb0), haut = F + ETAGE, n = 14, pas = (sb1 - sb0) / n;
      sol(sa0, sa1, sb0, sb1, F, haut);
      for (let i = 0; i < n; i++) { const y = F + ETAGE * (i + 1) / n; boite(I.bois, bois('#8a6a44', 0.5), sa0, sa1, y - 0.06, y - 0.01, sb0 + i * pas, sb0 + (i + 1) * pas + 0.04); boite(I.bois, bois('#d8d0b8', 0.7), sa0, sa1, y - ETAGE / n, y - 0.06, sb0 + (i + 1) * pas - 0.02, sb0 + (i + 1) * pas); }
      for (let b = sb0; b < sb1 - 0.01; b += 0.475) { // sous les marches : un coffrage ; côté pièce : une rampe
        const e = Math.min(sb1, b + 0.475), bas = Hm(b), h = Hm(e);
        if (bas > F + 0.46) { dur(gardes, sa0, sa1, b, e, -1, bas - 0.05); boite(I.deco, int, sa0, sa0 + 0.04, F, bas - 0.06, b, e); }
        if (h > F + 0.3) dur(gardes, sa0 - 0.08, sa0, b, e, bas + 0.5, h + 1.1);
        boite(I.bois, bois('#5a3a24', 0.6), sa0 - 0.03, sa0 + 0.03, bas - 0.1, bas + 1.0, b, b + 0.05);
      }
      I.bois.style(bois('#5a3a24', 0.6)).barre(V(X0 + sa0, F + 0.95, Z(sb0)), V(X0 + sa0, haut + 0.95, Z(sb1)), 0.07, 0.07, { r });
      boite(I.bois, bois('#3a2a1c', 0.5), sa1 - 0.02, sa1, F, F + 0.4, sb1 - 0.05, sb1); // la tranche du haut
      for (const [a0, a1, b0, b1] of morceaux) { dalleHaute(a0, a1, b0, b1, F + PLAFOND + 0.04, haut, deco('parquet', '#7a604a', { e: 0.4, rug: 0.75 })); sol(a0, a1 >= W - E ? W : a1, b0, b1, haut); dalleHaute(a0, a1, b0, b1, F + ETAGE + 2.5, F + ETAGE + 2.54, plafond); dur(tabliers, a0, a1, b0, b1, F + ETAGE + 2.5, HM); }
      dalleHaute(sa0, sa1, sb0, sb1, F + ETAGE + 2.5, F + ETAGE + 2.54, plafond);
      for (const [a0, a1, b0, b1] of [[sa0 - 0.08, sa0, sb0 - 0.08, sb1], [sa0 - 0.08, sa1, sb0 - 0.08, sb0]]) { dur(gardes, a0, a1, b0, b1, haut + 0.03, haut + 1.05); const long = a1 - a0 < b1 - b0, l = long ? b1 - b0 : a1 - a0; for (let i = 0; i <= Math.round(l / 0.32); i++) { const t = i / Math.round(l / 0.32); boite(I.bois, bois('#d8d0b8', 0.7), (long ? a0 + 0.02 : a0 + t * l - 0.015), (long ? a1 - 0.02 : a0 + t * l + 0.015), haut, haut + 0.98, (long ? b0 + t * l - 0.015 : b0 + 0.02), (long ? b0 + t * l + 0.015 : b1 - 0.02)); } boite(I.bois, bois('#5a3a24', 0.6), a0, a1, haut + 0.96, haut + 1.03, b0, b1); }
      cloison('a', 3.5, E, sa0 - 0.08, [4.4, 5.4], haut, 2.5);
    }

    // ---------------- meubles : posés en (a, b), l'avant tourné vers (da, db)
    const obj = (a, b, da, db, y = F) => {
      const u = X0 + a, v = Z(b), ry = Math.atan2(da, -s * db), c = Math.round(Math.cos(ry)), k = Math.round(Math.sin(ry));
      const B = (x0, x1, z0, z1) => { const p = u + x0 * c + z0 * k, q = u + x1 * c + z1 * k, e = v - x0 * k + z0 * c, g = v - x1 * k + z1 * c; return [Math.min(p, q), Math.max(p, q), Math.min(e, g), Math.max(e, g)]; };
      const f = (lot, st, x0, x1, y0, y1, z0, z1, ch = 0) => { const [p, q, e, g] = B(x0, x1, z0, z1); bx(lot, st, p, q, y + y0, y + y1, e, g, ch); };
      f.dur = (x0, x1, z0, z1, h) => { const [p, q, e, g] = B(x0, x1, z0, z1); solide(gardes, p, q, e, g, y - 0.3, y + h); }; Object.assign(f, { u, v, y, ry }); return f;
    };
    const B = I.bois, T = I.tissu, A = I.tole;
    const lit = (f, w = 1.4, couv = '#6a7488') => { CACHETTES.push({ type: 'lit', x: f.u, y: f.y, z: f.v, ry: f.ry, w, d: 2.1 }); f(B, bois('#5a4030', 0.7), -w / 2, w / 2, 0.1, 0.32, -1, 1); f(B, bois('#4a3224', 0.7), -w / 2 - 0.03, w / 2 + 0.03, 0, 0.95, -1.06, -1); f(B, bois('#4a3224', 0.7), -w / 2, w / 2, 0, 0.45, 1, 1.05); f(T, toile('#b8b2a0'), -w / 2 + 0.04, w / 2 - 0.04, 0.32, 0.47, -0.98, 0.98); f(T, toile(couv), -w / 2 + 0.01, w / 2 - 0.01, 0.47, 0.52, -0.3, 0.99); f(T, toile('#d8d4c4'), -w / 2 + 0.14, w / 2 - 0.14, 0.47, 0.6, -0.92, -0.58, 0.04); f.dur(-w / 2 - 0.03, w / 2 + 0.03, -1.06, 1.05, 0.55); };
    const armoire = (f, w = 1.1, c = '#5a3c26') => { CACHETTES.push({ type: 'armoire', x: f.u, y: f.y, z: f.v, ry: f.ry, w, d: 0.57 }); f(B, bois(c, 0.7), -w / 2, w / 2, 0.04, 1.94, -0.28, 0.26); f(B, bois(c, 0.5), -w / 2 - 0.03, w / 2 + 0.03, 1.94, 2, -0.3, 0.3); for (const g of [-1, 1]) { f(B, bois(c, 0.85), g < 0 ? -w / 2 + 0.04 : 0.015, g < 0 ? -0.015 : w / 2 - 0.04, 0.12, 1.86, 0.26, 0.285); f(A, peint('#b8a878', 0.2, 0.3, 0.8), g * 0.07 - 0.012, g * 0.07 + 0.012, 0.95, 1.12, 0.285, 0.31); } f.dur(-w / 2, w / 2, -0.28, 0.29, 2); };
    const canape = (f, w = 1.9, c = '#6a4a3a') => { f(T, toile(c), -w / 2, w / 2, 0.08, 0.42, -0.42, 0.42, 0.04); f(T, toile(c), -w / 2, w / 2, 0.42, 0.92, -0.42, -0.2, 0.05); for (const g of [-1, 1]) { f(T, toile(c), g * w / 2 - (g > 0 ? 0.18 : 0), g * w / 2 + (g > 0 ? 0 : 0.18), 0.42, 0.64, -0.2, 0.42, 0.04); f(T, toile(c), g < 0 ? -w / 2 + 0.2 : 0.01, g < 0 ? -0.01 : w / 2 - 0.2, 0.42, 0.52, -0.2, 0.4, 0.04); } f.dur(-w / 2, w / 2, -0.42, 0.42, 0.85); };
    const table = (f, w = 1.4, d = 0.9, h = 0.76) => { f(B, bois('#7a5a38', 0.5), -w / 2, w / 2, h - 0.05, h, -d / 2, d / 2); for (const i of [-1, 1]) for (const k of [-1, 1]) f(A, peint('#3a3029', 0.4), i * (w / 2 - 0.08) - 0.025, i * (w / 2 - 0.08) + 0.025, 0, h - 0.05, k * (d / 2 - 0.08) - 0.025, k * (d / 2 - 0.08) + 0.025); f.dur(-w / 2, w / 2, -d / 2, d / 2, h); };
    const chaise = f => { const st = bois('#5a3a24', 0.6); f(B, st, -0.21, 0.21, 0.43, 0.48, -0.21, 0.21); for (const i of [-0.18, 0.18]) for (const k of [-0.18, 0.18]) f(B, st, i - 0.022, i + 0.022, 0, 0.43, k - 0.022, k + 0.022); for (const i of [-0.18, 0.18]) f(B, st, i - 0.022, i + 0.022, 0.48, 0.95, -0.21, -0.17); f(B, st, -0.2, 0.2, 0.74, 0.9, -0.2, -0.18); f.dur(-0.21, 0.21, -0.21, 0.21, 0.9); };
    const commode = (f, w = 0.95, c = '#6a4a2c') => { f(B, bois(c, 0.7), -w / 2, w / 2, 0.06, 0.84, -0.23, 0.21); f(B, bois(c, 0.5), -w / 2 - 0.02, w / 2 + 0.02, 0.84, 0.88, -0.25, 0.25); for (let i = 0; i < 3; i++) { f(B, bois(c, 0.9), -w / 2 + 0.04, w / 2 - 0.04, 0.12 + i * 0.235, 0.32 + i * 0.235, 0.21, 0.23); f(A, peint('#b8a878', 0.2, 0.3, 0.8), -0.07, 0.07, 0.21 + i * 0.235, 0.235 + i * 0.235, 0.23, 0.25); } f.dur(-w / 2, w / 2, -0.25, 0.25, 0.88); };
    /** Plan de travail, évier, plaques et placards hauts, dos vers -z. */
    const cuisine = (f, w = 2.2) => { f(B, bois(o.placards || '#b8c0a8', 0.75), -w / 2, w / 2, 0.08, 0.86, -0.3, 0.28); f(A, peint('#8a8f86', 0.2, 0.3, 0.8), -w / 2 - 0.01, w / 2 + 0.01, 0.86, 0.9, -0.31, 0.31); f(A, peint('#23241f', 0.2, 0.3, 0.6), -w / 2 + 0.2, -w / 2 + 0.72, 0.9, 0.915, -0.2, 0.2); f(A, peint('#5a5c56', 0.3, 0.3, 0.8), 0.2, 0.75, 0.9, 0.92, -0.18, 0.2); f(A, peint('#b8bcb4', 0.2, 0.3, 0.8), 0.45, 0.49, 0.9, 1.18, -0.24, -0.2); for (let x = -w / 2 + 0.06; x < w / 2 - 0.4; x += 0.55) { f(B, bois(o.placards || '#b8c0a8', 0.9), x, x + 0.5, 0.14, 0.8, 0.28, 0.3); f(A, peint('#3a3029', 0.3), x + 0.18, x + 0.32, 0.72, 0.74, 0.3, 0.33); } f(B, bois(o.placards || '#b8c0a8', 0.75), w / 2 - 0.75, w / 2, 1.45, 2.05, -0.31, -0.02); f.dur(-w / 2, w / 2, -0.31, 0.31, 0.92); };
    const frigo = f => { const e = peint('#d8d6cc', 0.06, 0.35, 0.3), inox = peint('#8a8f86', 0.2, 0.3, 0.8); f(A, e, -0.34, 0.34, 0.03, 1.75, -0.32, 0.3, 0.04); f(A, peint('#5a5c56', 0.3), -0.34, 0.34, 1.2, 1.215, 0.3, 0.305); for (const [y0, y1] of [[0.75, 1.1], [1.32, 1.6]]) f(A, inox, -0.27, -0.23, y0, y1, 0.3, 0.35); f.dur(-0.34, 0.34, -0.32, 0.33, 1.75); };
    const etagere = (f, w = 1.2, h = 1.8) => { for (const x of [-w / 2, w / 2 - 0.035]) f(B, bois('#5a4028'), x, x + 0.035, 0, h, -0.17, 0.17); f(B, bois('#5a4028', 0.5), -w / 2, w / 2, 0, h, -0.18, -0.165); for (let y = 0.08; y < h; y += 0.42) { f(B, bois('#5a4028'), -w / 2, w / 2, y, y + 0.03, -0.17, 0.17); for (let x = -w / 2 + 0.08; x < w / 2 - 0.15; x += 0.1 + r() * 0.1) if (r() < 0.55) f(T, toile(r.choix(['#6a2a22', '#2a4a5a', '#5a6a3a', '#b8a878', '#3a3a4a'])), x, x + 0.05 + r() * 0.07, y + 0.03, y + 0.16 + r() * 0.17, -0.12, 0.08); } f.dur(-w / 2, w / 2, -0.18, 0.18, h); };
    const tele = f => { f(B, bois('#3a2a1c', 0.6), -0.7, 0.7, 0, 0.5, -0.24, 0.24); f(A, peint('#0e1012', 0, 0.15, 0.5), -0.5, 0.5, 0.56, 1.16, -0.06, -0.01); f(A, peint('#181816', 0.1), -0.12, 0.12, 0.5, 0.56, -0.12, 0.06); f.dur(-0.7, 0.7, -0.24, 0.24, 0.55); };
    const tapis = (a0, a1, b0, b1, c, y = F) => { boite(T, toile(c), a0, a1, y, y + 0.008, b0, b1); boite(T, toile('#c89a4a'), a0 + 0.12, a1 - 0.12, y + 0.008, y + 0.01, b0 + 0.12, b1 - 0.12); };
    const caisse = (f, w = 0.6, h = 0.5) => { f(B, bois(null), -w / 2, w / 2, 0, h, -w / 2, w / 2, 0.02); for (const y of [0.06, h - 0.1]) f(B, bois('#6a5238', 0.3), -w / 2 - 0.012, w / 2 + 0.012, y, y + 0.06, -w / 2 - 0.012, w / 2 + 0.012); f.dur(-w / 2, w / 2, -w / 2, w / 2, h); };
    const loot = (a, b, objet, n = 1, y = 0) => butin.push({ x: X0 + a, y: F + y, z: Z(b), objet, n });
    const mort = (a, b, cap = 0) => morts.push([X0 + a, F, Z(b), cap]);
    o.meubler({ obj, lit, armoire, canape, table, chaise, commode, cuisine, frigo, etagere, tele, tapis, caisse, loot, mort, W, F, I, boite, bx, dur, X0, Z });

    // les portes : la vraie (battante, qu'on ferme et que les morts enfoncent)
    entrees.push({ x: X0 + porteA + 0.55, y: F, z: Z(0), nx: 0, nz: s, l: 1.1, d: 0.11, h: 2.25, c: o.couleurPorte, lot: true });
    if (o.derriere != null) entrees.push({ x: X0 + o.derriere + 0.55, y: F, z: Z(D), nx: 0, nz: -s, l: 1.1, d: 0.11, h: 2.25, c: o.couleurPorte, lot: true });

    // ---- garage accolé : rideau de fer, toit plat, établi et voiture
    if (o.garage) {
      const g0 = W, g1 = W + 3.6, b0 = 1.2, b1 = 6.4, h = F + 2.6;
      for (const [a0, a1, c0, c1, y0] of [[g1 - E, g1, b0, b1, 0], [g0, g1 - E, b1 - E, b1, 0], [g0, g0 + 0.12, b0, b0 + E, 0], [g1 - E - 0.06, g1 - E, b0, b0 + E, 0], [g0, g1, b0, b0 + E, F + 2.3]]) { const [x0, x1, z0, z1] = R(a0, a1, c0, c1); murs.boite(x0, x1, y0, h, z0, z1, ext, 'nseohb'); solide(blocs, x0, x1, z0, z1, y0 || -1, h); }
      boite(X.tole, peint('#4a4c46', 0.4), g0, g1 + 0.12, h, h + 0.12, b0 - 0.12, b1 + 0.12); dur(tabliers, g0, g1, b0, b1, h - 0.05, h + 0.12);
      boite(I.deco, deco('dalle', '#6a665c', { hum: 0, rug: 0.9 }), g0, g1 - E, F - 0.05, F, b0, b1 - E); sol(g0, g1, b0, b1, F); { const [x0, x1, z0, z1] = R(g0, g1, b0, b1); murs.boite(x0, x1, -0.1, F - 0.006, z0, z1, mac([0.74, 0.72, 0.68], BETON, 0.5), 'nseoh'); emprises.push([x0, x1, z0, z1]); }
      entrees.push({ x: X0 + g0 + 0.12 + 1.6, y: F, z: Z(b0), nx: 0, nz: s, l: 3.22, d: 0.11, h: 2.3, c: '#5c5f5a', lot: true });
      o.garage({ obj, etagere, caisse, loot, W, F, B, A, X0, Z, auto });
    }
    fini();
  }

  // ---------------------------------------------------------------- les huit pavillons
  /** Plain-pied : séjour et cuisine à gauche, chambre à droite derrière sa cloison. */
  const plain = (variante, plus) => o => {
    const { obj, lit, armoire, canape, table, chaise, commode, cuisine, frigo, etagere, tele, tapis, caisse, loot, mort, W } = o;
    cuisine(obj(1.45, D - E - 0.32, 0, -1), 2.3); frigo(obj(2.95, D - E - 0.34, 0, -1));
    table(obj(2.6, 3.7, 0, -1)); chaise(obj(2.2, 3.05, 0, 1)); chaise(obj(3.0, 4.4, 0, -1)); chaise(obj(1.65, 3.7, 1, 0));
    if (variante) { canape(obj(E + 0.45, 2.0, 1, 0)); tele(obj(5.2, 2.0, -1, 0)); tapis(1.2, 3.4, 1.0, 2.9, '#5a2a22'); } else { canape(obj(5.05, 1.9, -1, 0), 1.9, '#3a5048'); tele(obj(E + 0.28, 2.1, 1, 0)); tapis(1.4, 3.8, 0.9, 2.8, '#2a3a5a'); }
    lit(obj(W - E - 1.1, D - E - 1.65, -1, 0), 1.4, variante ? '#7a3a3a' : '#4a6a5a'); armoire(obj(W - E - 0.32, 1.6, -1, 0)); commode(obj(6.5, E + 0.27, 0, 1));
    loot(1.0, D - E - 0.32, 'conserve', 2, 0.92); loot(2.35, 3.7, 'eau', 1, 0.78); loot(6.4, E + 0.27, 'bandage', 1, 0.9);
    plus?.(o);
  };
  /** À étage : cuisine au fond, séjour devant, deux chambres en haut. */
  const duplex = plus => o => {
    const { obj, lit, armoire, canape, table, chaise, commode, cuisine, frigo, etagere, tele, tapis, caisse, loot, mort, F } = o, haut = F + ETAGE;
    cuisine(obj(1.4, D - E - 0.32, 0, -1), 2.2); frigo(obj(2.9, D - E - 0.34, 0, -1));
    canape(obj(E + 0.45, 2.1, 1, 0), 2.0, '#5a4a6a'); tele(obj(5.4, 2.4, -1, 0)); table(obj(2.6, 4.4, 0, -1), 1.3, 0.85); chaise(obj(2.2, 3.75, 0, 1)); chaise(obj(3.0, 5.05, 0, -1)); tapis(1.3, 3.9, 1.1, 3.0, '#6a3a22');
    loot(1.0, D - E - 0.32, 'conserve', 1, 0.92); loot(2.9, 4.4, 'eau', 1, 0.78);
    lit(obj(E + 1.1, 1.65, 1, 0, haut), 1.4, '#3a4a6a'); armoire(obj(2.9, E + 0.32, 0, 1, haut), 1.2); commode(obj(5.0, E + 0.27, 0, 1, haut));
    lit(obj(E + 0.75, D - E - 1.1, 0, -1, haut), 0.9, '#8a6a2a'); etagere(obj(2.6, D - E - 0.2, 0, -1, haut)); caisse(obj(4.1, D - E - 0.4, 0, -1, haut));
    loot(5.0, E + 0.27, 'bandage', 2, ETAGE + 0.9); loot(3.6, 4.6, 'argent', 25, ETAGE);
    plus?.(o);
  };
  const COMMUNS = { porte: 2.1, derriere: 4.0, av: [0.6, 3.8, 6.6], ar: [0.8, 6.6], cloison: 5.6 };
  const ETAGES = { etages: 2, porte: 1.7, derriere: 4.2, av: [3.5, 5.7], ar: [0.9, 5.4] };
  const DEFS = {
    n1: { ...COMMUNS, num: 1, mur: [1.15, 0.82, 0.68], couche: BRIQUE, tuile: '#4a4e55', papier: '#b9b29c', volet: '#3a5a4a', couleurPorte: '#5a2a22', cloture: 'piquets', voiture: [10.4, '#4a6a8a'], meubler: plain(0) },
    n2: { ...ETAGES, num: 3, mur: [1.12, 1.04, 0.86], tuile: '#7a3a28', papier: '#a8b0a4', volet: '#6a2a22', couleurPorte: '#2f4a4a', cloture: 'muret', voiture: [10, '#7a2a22'], meubler: duplex(({ mort }) => mort(3.4, 2.7, PI)) },
    n3: { porte: 1.5, derriere: 3.6, av: [3.6, 6.2], ar: [0.8, 6.2], cloison: 5.2, num: 5, mur: [0.86, 0.93, 1.0], tuile: '#5a3428', papier: '#b8a890', volet: '#8a7a58', couleurPorte: '#6a5a3a', cloture: 'lisses',
      meubler: ({ obj, lit, armoire, canape, table, chaise, commode, cuisine, frigo, etagere, loot, mort, W }) => { cuisine(obj(1.4, D - E - 0.32, 0, -1), 2.2); table(obj(2.5, 3.4, 0, -1)); chaise(obj(1.5, 3.4, 1, 0)); chaise(obj(3.5, 3.4, -1, 0)); canape(obj(E + 0.45, 1.9, 1, 0)); etagere(obj(4.96, 2.4, -1, 0), 0.9); lit(obj(W - E - 0.75, D - E - 1.1, 0, -1), 0.9); armoire(obj(W - E - 0.32, 1.7, -1, 0)); loot(2.5, 3.4, 'conserve', 1, 0.78); loot(0.9, D - E - 0.32, 'eau', 2, 0.92); loot(5.7, 1.0, 'munitions', 18); mort(6.6, 2.6, -PI / 2); },
      garage: ({ obj, etagere, caisse, loot, W, X0, Z, auto }) => { etagere(obj(W + 1.0, 6.4 - E - 0.2, 0, -1), 1.4); caisse(obj(W + 0.4, 4.4, 1, 0), 0.6); loot(W + 0.4, 4.4, 'essence', 1, 0.5); loot(W + 0.45, 5.3, 'ferraille', 7); loot(W + 0.7, 2.6, 'planches', 10); auto(X0 + W + 2.35, Z(3.75), 0, '#5a6a4a'); } },
    n4: { porte: 2.1, av: [0.6, 3.8, 6.6], ar: [0.8, 6.6], num: 7, mur: [0.9, 0.86, 0.8], tuile: '#3a342e', papier: '#999', cadre: '#8a8272', couleurPorte: '#3a342e', cloture: 'lisses', condamnee: true },
    s1: { ...COMMUNS, num: 2, mur: [1.14, 0.96, 0.7], tuile: '#6a2e22', papier: '#c0ae94', volet: '#3a4a6a', couleurPorte: '#3a3a4a', cloture: 'piquets', meubler: plain(1, ({ loot }) => { loot(4.6, 5.6, 'planches', 8); loot(4.9, D - E - 0.5, 'chevrotine', 4); }) },
    s2: { porte: 1.7, av: [3.5, 5.7], ar: [0.9, 5.4], num: 4, mur: [0.98, 0.76, 0.66], couche: BRIQUE, tuile: '#44464a', papier: '#999', cadre: '#6a6254', couleurPorte: '#3a342e', cloture: 'muret', condamnee: true, vendre: true },
    s3: { ...ETAGES, num: 6, mur: [0.82, 0.98, 0.88], tuile: '#44404a', papier: '#b4a8a0', volet: '#7a5a2a', couleurPorte: '#5a4630', cloture: 'lisses', voiture: [9.6, '#c8c4b4'], meubler: duplex(({ loot, mort }) => { loot(4.4, 5.8, 'ferraille', 5); loot(4.8, E + 0.9, 'balles', 8, ETAGE); mort(4.2, 5.2, PI / 2); }) },
    s4: { ...COMMUNS, num: 8, mur: [1.05, 1.06, 1.08], tuile: '#7a4a2a', papier: '#a4aab4', volet: '#6a2a3a', couleurPorte: '#2a4a32', cloture: 'piquets', meubler: plain(0, ({ loot, caisse, obj, mort }) => { caisse(obj(4.9, D - E - 0.4, 0, -1)); loot(4.9, D - E - 0.4, 'batterie', 1, 0.5); loot(4.2, 1.0, 'carreaux', 5); mort(3.6, D + 1.6, 0); }) },
  };

  // ---------------------------------------------------------------- parcelles : maison, jardin, clôture, boîte aux lettres
  PARCELLES.forEach((P, i) => {
    const o = DEFS[P.cle]; if (!o || vides.includes(P.cle)) return; maison(P, o);
    const { x0, x1, z0, z1, s, x, zf } = P, devant = s > 0 ? z1 : z0, fond = s > 0 ? z0 : z1, porte = x + o.porte + 0.55, allee = o.voiture ? x + o.voiture[0] : o.garage ? x + P.w + 1.9 : null, trous = [[porte - 0.75, porte + 0.75], ...(allee ? [[allee - 1.45, allee + 1.45]] : [])].sort((a, b) => a[0] - b[0]);
    let a = x0; for (const [p, q] of trous) { if (p > a) cloture([a, devant], [p, devant], o.cloture, '#c8c0ac'); a = Math.max(a, q); } if (x1 > a) cloture([a, devant], [x1, devant], o.cloture, '#c8c0ac');
    cloture([x0, devant], [x0, fond], o.cloture === 'muret' ? 'lisses' : o.cloture, '#a89478'); cloture([x0, fond], [x1, fond], 'lisses', '#8a745a'); if (!PARCELLES.some(q => q.s === s && Math.abs(q.x0 - x1) < 0.1 && !vides.includes(q.cle))) cloture([x1, devant], [x1, fond], o.cloture === 'muret' ? 'lisses' : o.cloture, '#a89478');
    boiteLettres(porte + 1.0, devant + s * 0.22, o.num, s > 0 ? 0 : PI);
    // allée de dalles jusqu'à la porte, et la descente de voiture
    for (let b = devant - s * 0.4; s * (b - zf) > 0.8; b -= s * 0.62) bx(X.deco, deco('dalle', '#8a847a'), porte - 0.5 + r.pm(0.03), porte + 0.5, -0.02, H(porte, b) + 0.015, b - 0.25, b + 0.25);
    if (allee) bx(X.deco, deco('terre', '#6a6258'), allee - 1.3, allee + 1.3, -0.02, H(allee, devant - s * 3) + 0.012, Math.min(devant, devant - s * 6.5), Math.max(devant, devant - s * 6.5));
    if (o.voiture) auto(allee + r.pm(0.15), devant - s * 4.6, s > 0 ? PI + r.pm(0.06) : r.pm(0.06), o.voiture[1]);
    buisson(x0 + 0.9, devant - s * 0.9, r.entre(0.8, 1.2)); if (i % 2) buisson(x0 + 0.9, fond + s * 1.0, 1.3); else buisson(x1 - 1.0, fond + s * 0.9, 1.0);
    if (o.vendre) { const px = porte + 2.6, pz = devant - s * 1.0; for (const k of [-0.8, 0.8]) bx(X.bois, bois('#6a5238'), px + k - 0.04, px + k + 0.04, -0.1, 1.5, pz - s * 0.03 - 0.04, pz - s * 0.03 + 0.04); panneau(2, px, 1.35, pz + s * 0.05, s > 0 ? 0 : PI, 2.0); rond(px - 0.8, pz, 0.08); rond(px + 0.8, pz, 0.08); }
  });
  // quelques restes dans les jardins : corde à linge, balançoire, banc, pneus
  const occupee = cle => !vides.includes(cle);
  if (occupee('s1')) { // balançoire
    const x = 34, z = 5.6, y = H(x, z); for (const k of [-1.2, 1.2]) for (const d of [-0.55, 0.55]) X.tole.style(peint('#8a3a2a', 0.4)).cylindre(V(x + k, y - 0.1, z + d), V(x + k * 0.96, y + 2.1, z), 0.035, 0.035, 8); X.tole.cylindre(V(x - 1.2, y + 2.1, z), V(x + 1.2, y + 2.1, z), 0.04, 0.04, 8);
    for (const k of [-0.5, 0.5]) { for (const d of [-0.22, 0.22]) X.tole.style(peint('#3a3a34', 0.5)).cylindre(V(x + k + d, y + 2.1, z), V(x + k + d, y + 0.55, z + 0.1), 0.008, 0.008, 5); bx(X.bois, bois('#6a4a2c'), x + k - 0.24, x + k + 0.24, y + 0.52, y + 0.56, z + 0.02, z + 0.22); }
    for (const k of [-1.2, 1.2]) rond(x + k, z, 0.3, 1.8);
  }
  if (occupee('n1')) { // corde à linge
    const z = -24.5, x0 = 31.4, x1 = 37.8, y = H(x0, z); for (const x of [x0, x1]) { bx(X.bois, bois('#6a5238'), x - 0.05, x + 0.05, y - 0.1, y + 1.85, z - 0.05, z + 0.05); rond(x, z, 0.08, 1.9); } X.tole.style(peint('#1a1a18', 0.1)).cylindre(V(x0, y + 1.8, z), V(x1, y + 1.8, z), 0.008, 0.008, 5);
    for (let x = x0 + 0.5; x < x1 - 0.8; x += r.entre(0.9, 1.5)) X.tissu.style(toile(r.choix(['#c8c0ac', '#6a3a2a', '#3a4a6a', '#8a8a72']))).boite(r.entre(0.5, 0.8), r.entre(0.55, 0.9), 0.015, { x: x + 0.3, y: y + 1.38, z, ry: r.pm(0.06), ch: 0 });
  }
  if (occupee('s3')) { butin.push({ x: 62.2, y: 0.1, z: 5.6, objet: 'ferraille', n: 4 }); for (let i = 0; i < 3; i++) X.tole.style(peint('#121210', 0.05, 0.95)).dans([53.5 + r.pm(0.08), H(53.5, 5.8) + 0.1 + i * 0.17, 5.8 + r.pm(0.08)], l => l.tour([[0.16, -0.08], [0.29, -0.09], [0.32, 0], [0.29, 0.09], [0.16, 0.08]], 14)); rond(53.5, 5.8, 0.36, 0.6); }

  // ---------------------------------------------------------------- la rue : chaussée, trottoirs, lampadaires, panneaux
  {
    const pts = []; for (let i = 0; i < RUE.length - 1; i++) { const [ax, az] = RUE[i], [bX, bz] = RUE[i + 1], n = Math.ceil(Math.hypot(bX - ax, bz - az)); for (let k = 0; k < n; k++) pts.push([ax + (bX - ax) * k / n, az + (bz - az) * k / n]); } pts.push(RUE[RUE.length - 1]);
    const N = pts.map((p, i) => { const a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), haut = V(0, 1, 0);
    const ruban = (d0, d1, dy, st, i0 = 0, i1 = pts.length - 1) => { X.deco.style(st); let av = null; for (let i = i0; i <= i1; i++) { const m = Math.max(1, Math.ceil(Math.abs(d1 - d0) / 0.7)), q = Array.from({ length: m + 1 }, (_, k) => { const d = d0 + (d1 - d0) * k / m, x = pts[i][0] + N[i][0] * d, z = pts[i][1] + N[i][1] * d, y = Math.max(H(x, z), H(x + 0.4, z), H(x - 0.4, z), H(x, z + 0.4), H(x, z - 0.4)); return X.deco.sommet(V(x, y + dy, z), haut, x, z); }); if (av) for (let k = 0; k < m; k++) { X.deco.tri(av[k], av[k + 1], q[k + 1]); X.deco.tri(av[k], q[k + 1], q[k]); } av = q; } };
    ruban(-2.5, 2.5, 0.022, deco('enduit', '#3a3834', { e: 0.9, rug: 0.93, teint: 0.9, sale: 0.5 }));
    const debut = pts.findIndex(p => p[0] > 13); for (const k of [-1, 1]) { ruban(k * 2.5, k * 3.5, 0.034, deco('dalle', '#8a857a', { e: 0.6 }), debut, pts.findIndex(p => p[0] > 85)); ruban(k * 2.46, k * 2.56, 0.05, deco('enduit', '#b4ae9e', { e: 0.6 }), debut, pts.findIndex(p => p[0] > 85)); }
    for (let x = 36; x < 84; x += 4.2) if (r() < 0.85) bx(X.deco, deco('enduit', '#c8c2b0'), x, x + 2, -0.02, H(x, -10) + 0.03, -10.07, -9.93);
    for (const [x, z, s] of [[25, -4.6, -1], [43, -13.4, 1], [63.5, -6.6, -1], [82.8, -13.4, 1]]) lampadaire(x, z, s);
    const poteaux = (x, z, ry, i, w, y = 1.55) => { if (!libre(x - w / 2, x + w / 2, z - w / 2, z + w / 2)) return; const c = Math.cos(ry), sn = Math.sin(ry); for (const k of [-w / 2 + 0.12, w / 2 - 0.12]) { const px = x + k * c - sn * 0.07, pz = z - k * sn - c * 0.07; bx(X.bois, bois('#5a4630'), px - 0.05, px + 0.05, -0.1, y + w / 16, pz - 0.05, pz + 0.05); rond(x + k * c, z - k * sn, 0.09, 2); } panneau(i, x, y, z, ry, w); };
    poteaux(15.5, -8.4, -PI / 2, 0, 3.0); poteaux(27.2, -14.6, -PI / 2, 1, 1.7, 1.9);
    if (libre(65, 69.2, -12.8, -11)) auto(67, -11.9, PI / 2 + 0.04, '#8a6a3a');
    for (const [x, z] of [[46.5, -12.9], [47.4, -13.1], [58, -6.7]]) { X.tole.style(peint('#3a4a3a', 0.35)).dans([x, H(x, z), z], l => l.tour([[0, 0], [0.24, 0], [0.29, 0.86], [0.31, 0.9], [0, 0.94]], 12)); rond(x, z, 0.3, 0.95); }
  }
  for (const [x, z, cap] of [[73, -10.5, -PI / 2]]) morts.push([x, H(x, z), z, cap]);

  // ---------------------------------------------------------------- maillages
  groupe.add(murs.maillage(facade, 'lotissement-murs'));
  for (const [k, mat, ombre] of [['bois', M.bois, true], ['tole', M.tole, true], ['tissu', M.tissu, true], ['deco', M.deco, false], ['vitre', M.vitre, false], ['affiche', M.affiche(planche()), false]]) if (X[k].nb) { const q = X[k].maillage(mat, 'lotissement-' + k); q.castShadow = ombre; if (k === 'vitre') q.renderOrder = 6; groupe.add(q); }

  const baties = PARCELLES.filter(p => DEFS[p.cle] && !vides.includes(p.cle)), dans = (x, z, m) => baties.some(p => x > p.x0 - m && x < p.x1 + m && z > p.z0 - m && z < p.z1 + m);
  return {
    groupe, butin, morts, entrees, portes, vides, emprises: emprises.map(([x0, x1, z0, z1]) => [x0 - VILLE.x, x1 - VILLE.x, z0 - VILLE.z, z1 - VILLE.z]), jeu: null, ancienne: !!sauve && !sauve.modules?.lotissement,
    brancher(monde) { for (const [L, M2] of [[blocs, monde.blocs], [gardes, monde.gardes], [tabliers, monde.tabliers], [planchers, monde.planchers], [obstacles, monde.obstacles]]) for (const b of L) M2.push(b); },
    /** Une partie d’avant le lotissement : qui s’y trouvait est reposé dans la rue, jamais dans un mur ni contre une voiture. */
    degager() {
      const J = this.jeu, P = J.pickup;
      // un disque touche-t-il un mur, une épave, une clôture ou un poteau d’ici
      const bute = (x, z, k) => blocs.some(b => b.y1 > 0.3 && b.y0 < 1.5 && Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) < k) || obstacles.some(o => { let u = o.x, v = o.z; if (o.a) { const dx = o.b[0] - o.a[0], dz = o.b[1] - o.a[1], t = Math.max(0, Math.min(1, ((x - o.a[0]) * dx + (z - o.a[1]) * dz) / (dx * dx + dz * dz))); u = o.a[0] + dx * t; v = o.a[1] + dz * t; } return Math.hypot(x - u, z - v) < k + o.r; });
      const auPickup = (x, z, cap, f) => [-2.2, -1.1, 0, 1.1, 2.2].some(v => f(x + v * Math.sin(cap), z + v * Math.cos(cap)));
      const ancien = (x, z, k) => deja.some(q => x > q.x0 - k && x < q.x1 + k && z > q.z0 - k && z < q.z1 + k);
      /** La place libre de la rue la plus proche de x. */
      const place = (x, zs, f) => { const u = Math.min(82, Math.max(36, x)); for (let i = 0; i < 90; i++) { const a = u + (i % 2 ? 0.5 : -0.5) * i; if (a < 34 || a > 85) continue; for (const z of zs) if (f(a, z)) return [a, z]; } return [36, zs[0]]; };
      if (dans(P.x, P.z, 2.8) || auPickup(P.x, P.z, P.cap, (x, z) => bute(x, z, 1))) { const [x, z] = place(P.x, [-9.4, -10.6, -8.8], (x, z) => !auPickup(x, z, PI / 2, (a, b) => bute(a, b, 1.1) || ancien(a, b, 1.1))); Object.assign(P, { x, z, cap: PI / 2, vx: 0, vz: 0, v: 0 }); P.poser(true); P.appliquer(0.016, { gaz: 0 }); }
      if (J.y < 2 && J.y > -0.4 && (dans(J.x, J.z, 0.5) || bute(J.x, J.z, 0.35))) { const [x, z] = place(J.x - 3, [-11.8, -9.6, -8], (x, z) => !bute(x, z, 0.45) && !ancien(x, z, 0.45) && !auPickup(P.x, P.z, P.cap, (a, b) => Math.hypot(a - x, b - z) < 1.5)); J.x = x; J.z = z; J.y = J.py = J.pivotY = J.monde.sol(x, z, 1); J.S.reset = true; }
    },
    maj() { const J = this.jeu; if (this.ancienne && J?.sauvegarde?.prete) { this.ancienne = false; this.degager(); } },
    etat() { return { vides, deja }; },
    /** dehors : faux sous terre ou au refuge. Les intérieurs ne sont montrés que de près. */
    voir(p, dehors) { groupe.visible = dehors && p.x < 240 && p.x > -150; if (groupe.visible) for (const m of maisons) m.g.visible = (p.x - m.x) ** 2 + (p.z - m.z) ** 2 < 900; },
  };
}
