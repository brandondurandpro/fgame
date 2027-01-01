// « Le Sirocco », immeuble visitable de la cave au toit : murs percés, cage d'escalier, escalator, verrière. Les décors des étages sont dans etages.js.
import * as THREE from 'three';
import { V, Lot, teinte, suite, bruit } from './outils.js';
import { Chantier } from './chantier.js';
import { TOUR, IMMEUBLES, CAGE, BASSIN, VERRIERE, ESCALATOR } from './plan.js';
import { creerEnseignes, creerFresque } from './enseignes.js';
import { commerces, casino, cinema, savane, piscine, toit } from './etages.js';

const PI = Math.PI, { F, H, TOIT } = TOUR, E = 0.35;
/** Styles de la matière « deco » : couche, couleur, puis saleté, motif, échelle, rugosité, humidité, part de teinte. */
export const DECO = { damier: 0, blanc: 1, mosaique: 2, moquette: 3, velours: 4, terre: 5, sable: 6, parquet: 7, dalle: 8, enduit: 9 };
export const sty = (k, c, { sale = 0.6, motif = 0, e = 0.5, rug = 0.88, hum = 0, teint = 0, a = null, f = 1 } = {}) => ({ lot: 'deco', style: { c: typeof c === 'string' ? teinte(c, f) : c, u: [DECO[k], sale, 0.37, motif], l: [e, rug, hum, teint] }, a: a || [0.35, 0.31, 0.26] });
export const ACIER = (r, u = 0.45, c = '#4a4038') => ({ c: teinte(c), u: [u * 0.55, 0.1, r(), 0], l: [0.5, 0.6, 0.1, 0] }), PEINTURE = (r, c, u = 0.25, rug = 0.5, met = 0.1) => ({ c: teinte(c), u: [u * 0.42, 0.1, r(), 0], l: [met, rug, 0.1, 0] }), BOIS = (r, c = null, u = 0.72, b = 0.7) => c ? { c: teinte(c), u: [u, 0.05, r(), b] } : { c: [1, 1, 1], u: [0, 0.1, r(), b] };

/** Outils partagés par les étages. */
export class Kit {
  constructor(C, A, k, U) { Object.assign(this, { C, A, k, U, r: C.r, F: F[k] ?? TOIT, H: H[k] ?? 99 }); this.morts = []; this.extra = []; this.herbes = []; this.munitions = []; this.maj = []; }
  /** Rectangle plein en maçonnerie, percé ; axe = direction de l'épaisseur. */
  cloison(axe, c0, c1, a0, a1, y0, y1, trous, s, { mur = true } = {}) {
    const X = [...new Set([a0, a1, ...trous.flatMap(t => [t[0], t[1]])])].filter(v => v >= a0 && v <= a1).sort((p, q) => p - q), Y = [...new Set([y0, y1, ...trous.flatMap(t => [t[2], t[3]])])].filter(v => v >= y0 && v <= y1).sort((p, q) => p - q);
    for (let i = 0; i < X.length - 1; i++) { let j = 0; while (j < Y.length - 1) { const plein = n => { const p = (X[i] + X[i + 1]) / 2, q = (Y[n] + Y[n + 1]) / 2; return !trous.some(t => p > t[0] && p < t[1] && q > t[2] && q < t[3]); }; if (!plein(j)) { j++; continue; } let e = j + 1; while (e < Y.length - 1 && plein(e)) e++; const [x0, x1, z0, z1] = axe === 'x' ? [c0, c1, X[i], X[i + 1]] : [X[i], X[i + 1], c0, c1]; this.C.bloc(x0, x1, Y[j], Y[e], z0, z1, { ...s, ch: 0, mur }); j = e; } } return this;
  }
  /** Meuble : arrête le joueur et la lumière, pas la caméra. */
  meuble(x0, x1, y0, y1, z0, z1, a = [0.22, 0.17, 0.13], mur = true) { const b = { x0, x1, y0, y1, z0, z1, a, meuble: 1 }; if (a) this.C.boites.push(b); if (mur) this.C.murs.push(b); return this; }
  /** Obstacle invisible. */
  bute(x0, x1, y0, y1, z0, z1) { this.C.murs.push({ x0, x1, y0, y1, z0, z1, meuble: 1 }); return this; }
  lot(n) { return this.C.lot(n); }
  /** Boîte de munitions, en repère local de l'immeuble. */
  munition(x, z, y = this.F, ry = this.r() * 6) { this.munitions.push({ x: x + this.bat.x, y, z: z + this.bat.z, ry, k: this.k, bat: this.bat }); return this; }
  /** Dessin de la planche, centré en p, tourné de ry, hauteur h. */
  panneau(nom, x, y, z, ry, h, { lueur = 0, sale = 0.5, cli = 0.3, ecaille = 0, rx = 0, rz = 0, w = null, c = [1, 1, 1], lot = 'affiche' } = {}) { const [u0, v0, u1, v1, q] = this.U[nom], L = this.lot(lot), a = (w || h * q) / 2, b = h / 2; L.style({ c, u: [lueur, sale, cli, ecaille], l: [0, 0, 0, 0] }).entrer(x, y, z, ry, rx, rz); const n = V(0, 0, 1), i = [L.sommet(V(-a, -b, 0), n, u0, v0), L.sommet(V(a, -b, 0), n, u1, v0), L.sommet(V(a, b, 0), n, u1, v1), L.sommet(V(-a, b, 0), n, u0, v1)]; L.tri(i[0], i[1], i[2]); L.tri(i[0], i[2], i[3]); L.sortir(); return this; }
  /** Caisson lumineux : boîte de tôle et dessin sur la face avant. */
  caisson(nom, x, y, z, ry, h, o = {}) { const w = o.w || h * this.U[nom][4]; this.lot('tole').style(PEINTURE(this.r, o.cadre || '#2a2622', 0.3)).dans([x, y, z, ry], l => l.boite(w + 0.08, h + 0.08, 0.14, { z: -0.08, ch: 0.012 })); return this.panneau(nom, x + Math.sin(ry) * 0.002, y, z + Math.cos(ry) * 0.002, ry, h, { lueur: 1.6, ...o }); }
  /** Tube lumineux entre deux points. */
  tube(a, b, c, { k = 7, r = 0.014, cli = 0 } = {}) { this.lot('lueur').style({ c: teinte(c), u: [k, cli, this.r(), 0] }).cylindre(V(...a), V(...b), r, r, 8, { ch: 0 }); return this; }
  neon(pts, c, { k = 6, r = 0.012, cli = 0 } = {}) { this.lot('lueur').style({ c: teinte(c), u: [k, cli, this.r(), 0] }).tube(pts.map(p => V(...p)), r, { seg: 6, pas: 0.07 }); return this; }
  lampe(x, y, z, c, k, r = 0.10) { this.C.lampe([x, y, z], teinte(c, k), r, 0); return this; }
  poser(nom, x, z, ry = 0, o = {}) { this.A.poser(nom, x, (o.y ?? this.F), z, ry, { etage: this.k, crasse: 0.6, ...o }); return this; }
  /** Feuilles, billets, cartes éparpillés au sol. */
  papiers(noms, n, x0, x1, z0, z1, h, y = this.F) { for (let i = 0; i < n; i++) this.panneau(this.r.choix(noms), this.r.entre(x0, x1), y + 0.006 + this.r() * 0.008, this.r.entre(z0, z1), this.r() * 6.28, h, { rx: -PI / 2 + this.r.pm(0.05), sale: 0.9 }); return this; }
  /** Gravats : petits blocs irréguliers. */
  debris(n, x0, x1, z0, z1, t = 0.12, y = this.F) { const r = this.r; for (let i = 0; i < n; i++) { const e = t * (0.2 + r() ** 3 * 1.3); this.lot('deco').style(sty('enduit', r() < 0.4 ? '#a9a294' : '#8a8172', { sale: 0.9, motif: 7 }).style).boite(e * r.entre(0.7, 1.6), e * r.entre(0.4, 0.8), e * r.entre(0.7, 1.4), { x: r.entre(x0, x1), y: y + e * 0.18, z: r.entre(z0, z1), rx: r.pm(0.4), ry: r() * 6, rz: r.pm(0.4), ch: e * 0.12 }); } return this; }
}

/** Lueur derrière les fenêtres d'un étage masqué : un maillage par étage (0 à 4). */
export function creerBouchons(M, bat, couleurs, forces = [0.5, 0.7, 0.5, 0.8, 0.6], r = null) {
  const LX = bat.L, BAIES = bat.baies;
  return [0, 1, 2, 3, 4].map(k => { const l = new Lot(); l.r = r; for (const [L2, cote] of [[BAIES.nord[k], 0], [BAIES.est[k], 1]]) for (const [a1, b1, c1, d1] of L2) { const m = k ? 0.45 : 0, a = a1 - m, b = b1 + m, c = c1 - m, d = d1 + m, P = cote ? [[LX - E, c, a], [LX - E, c, b], [LX - E, d, b], [LX - E, d, a]] : [[a, c, E], [b, c, E], [b, d, E], [a, d, E]], i = P.map(q => l.sommet(V(...q), cote ? V(1, 0, 0) : V(0, 0, -1), 0, 0)); l.tri(i[0], i[1], i[2]); l.tri(i[0], i[2], i[3]); } const m = l.maillage(M.simple(0x15110d, { emissive: couleurs[k], emissiveIntensity: forces[k] }), 'bouchon'); m.castShadow = false; return m; });
}

/**
 * Bâtit un immeuble par petits morceaux (un `yield` entre chaque) et renvoie les groupes par étage, les collisions et ce que main.js doit brancher.
 * def : décors de l'immeuble { habits, cage, sansPlanches, trousBas, trousHaut, atlas(), decor: [6 fonctions], bouchons }.
 */
export function* batir(bat, def, M, A, ctx = {}) {
  const { x: BX, z: BZ, L: LX, P: LZ, baies: BAIES, cage: C0 } = bat, oz = LZ - 24;
  const ens = def.atlas(), G = new THREE.Group(), mats = { ...M, affiche: M.affiche(ens.t), affiche2: M.affiche(ens.t, true), ...(ens.fresque && { fresque: M.affiche(ens.fresque) }) }, S = new Chantier(61), coque = new Kit(S, A, 0, ens.U), K = bat.etages.map((_, k) => new Kit(new Chantier(70 + k), A, k, ens.U)); G.name = 'immeuble-' + bat.cle; G.position.set(BX, 0, BZ); coque.bat = bat; for (const d of K) d.bat = bat;
  const gE = bat.etages.map((e, k) => { const g = new THREE.Group(); g.name = 'etage-' + e.cle; G.add(g); return g; }), gC = new THREE.Group(); gC.name = 'coque'; G.add(gC); const r = S.r;
  // ---- étages : sol, murs, plafond et baies
  const habits = def.habits;
  const cage = [C0.x0, C0.x1, C0.pal, C0.z1];
  for (let k = 0; k < 5; k++) { const h = habits[k], C = K[k].C, ep = (k < 4 ? F[k + 1] : TOIT) - H[k] - 0.02, neutre = sty('enduit', '#c8b48c', { e: 0.4, a: [0.45, 0.33, 0.18] }), m = h.mur || neutre; C.piece({ x0: E, x1: LX - E, y0: F[k], y1: H[k], z0: E, z1: LZ - E, ep: E, trous: { 'z-': BAIES.nord[k], 'x+': BAIES.est[k], 'y-': [...(k ? [cage] : []), ...(def.trousBas?.[k] || [])], 'y+': [cage, ...(def.trousHaut?.[k] || [])] }, faces: { 'x-': h.mur ? m : null, 'x+': m, 'z-': m, 'z+': h.mur ? m : null, 'y-': h.sol ? { ...h.sol, ep: 0.02 } : null, 'y+': { ...h.haut, ep } }, lot: 'deco' });
    if (!h.mur) { C.plein(0, E, F[k], H[k], E, LZ - E, [0.5, 0.33, 0.16]); C.plein(E, LX - E, F[k], H[k], LZ - E, LZ, [0.5, 0.33, 0.16]); } if (!h.sol) { for (const [a, b, c, d] of [[E, LX - E, E, C0.pal], [C0.x1, LX - E, C0.pal, LZ - E]]) { C.plein(a, b, F[k] - 0.02, F[k], c, d, [0.36, 0.24, 0.12], false); C.sol(a, b, c, d, F[k]); } }
    // ébrasements, châssis, vitres ; l'ouverture reste infranchissable
    const nord = BAIES.nord[k].map(b => [...b, 0]), est = BAIES.est[k].map(b => [...b, 1]); for (const [a0, a1, y0, y1, cote] of [...nord, ...est]) { const porte = y0 === 0, yb = porte ? F[0] : y0, pose = cote ? [LX - E / 2, 0, 0, PI / 2] : [0, 0, E / 2, PI], sg = -1, D = C.lot('deco'), am = (a0 + a1) / 2, w = a1 - a0, hh = y1 - yb; D.style(sty('enduit', '#a89c86', { e: 0.4, sale: 0.9 }).style); const X = x => cote ? -x : -x; // repère local : x le long du mur, +z vers l'extérieur
      D.dans(pose, l => { for (const x of [a0, a1]) l.boite(0.02, hh + 0.04, E, { x: X(x) * 1 + (x === a0 ? 0.01 : -0.01) * -sg * -1, y: yb + hh / 2, ch: 0 }); l.boite(w, 0.02, E, { x: X(am), y: y1 - 0.01, ch: 0 }); if (!porte) l.boite(w, 0.03, E + 0.06, { x: X(am), y: y0 + 0.005, z: -0.03, ch: 0.005 }); });
      if (porte) { for (const x of [a0 + 0.9, a1 - 0.9]) C.lot('tole').style(ACIER(r, 0.4)).dans(pose, l => l.boite(0.10, hh, 0.12, { x: X(x), y: yb + hh / 2, ch: 0.01 })); C.lot('tole').dans(pose, l => l.boite(w, 0.12, 0.12, { x: X(am), y: 2.75, ch: 0.01 })); K[k].bute(a0, a0 + 0.95, 0, 4, 0.05, E); K[k].bute(a1 - 0.95, a1, 0, 4, 0.05, E); continue; }
      const nx = k ? 2 : 3, ny = k ? 2 : 1, st = k ? BOIS(r, '#8d8672', 0.55, 0.3) : ACIER(r, 0.42), lot = k ? 'bois' : 'tole', ou = k ? r() : 0.5; C.lot(lot).style(st).dans(pose, l => { const e = k ? 0.055 : 0.07; for (let i = 0; i <= nx; i++) l.boite(e, hh, 0.06, { x: X(a0 + i * w / nx) + (i === 0 ? -e / 2 : i === nx ? e / 2 : 0), y: y0 + hh / 2, z: 0.04, ch: 0.005 }); for (let j = 0; j <= ny; j++) l.boite(w, e, 0.055, { x: X(am), y: y0 + j * hh / ny + (j === 0 ? e / 2 : j === ny ? -e / 2 : 0), z: 0.042, ch: 0.005 }); if (k) for (const u of [0.25, 0.75]) l.boite(0.022, hh, 0.03, { x: X(a0 + u * w), y: y0 + hh / 2, z: 0.04, ch: 0 }); });
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = r(); if (q < (k ? 0.30 : 0.45)) { // vitre brisée : éclats restés dans le châssis
          const g = C.lot('vitre').style({ c: [1, 1, 1], u: [0, 0, 0, 0], l: [0, 0, 0, 0] }), cw = w / nx, ch = hh / ny, cx = a0 + (i + 0.5) * cw, cy = y0 + (j + 0.5) * ch; g.dans(pose, l => { const n = V(0, 0, 1), P = (x, y) => l.sommet(V(X(cx + x * cw / 2), cy + y * ch / 2, 0.045), n, cx + x * cw / 2, cy + y * ch / 2); for (let z = 0; z < 7; z++) { const b = r.choix([0, 1, 2, 3]), t = r.entre(-0.9, 0.5), e = r.entre(0.25, 0.6), d = 1 - r.entre(0.25, 0.9); const f = (u, v) => b === 0 ? P(u, -v) : b === 1 ? P(u, v) : b === 2 ? P(-v, u) : P(v, u); l.tri(f(t, 1), f(t + e, 1), f(t + e * r(), d)); } }); continue; }
        const g = C.lot('vitre'), cw = w / nx, ch = hh / ny, x0 = a0 + i * cw, yy = y0 + j * ch; g.dans(pose, l => { const n = V(0, 0, 1), id = [[x0, yy], [x0 + cw, yy], [x0 + cw, yy + ch], [x0, yy + ch]].map(([x, y]) => l.sommet(V(X(x), y, 0.045), n, x + k * 3.1, y)); l.tri(id[0], id[1], id[2]); l.tri(id[0], id[2], id[3]); }); }
      if (k && k !== def.sansPlanches && ou < 0.22) { for (let j = 0; j < 4; j++) C.lot('bois').style(BOIS(r, null, 0, r())).dans(pose, l => l.barre(V(X(a0) + 0.05, y0 + 0.3 + j * 0.5 + r.pm(0.07), -0.19), V(X(a1) - 0.05, y0 + 0.3 + j * 0.5 + r.pm(0.12), -0.19), 0.2, 0.025)); }
      if (cote) K[k].bute(LX - E, LX, y0, y1, a0, a1); else K[k].bute(a0, a1, y0, y1, 0, E); } yield; }

  // ---- noyau : cage d'escalier et ascenseur en panne
  const beton = (a = [0.30, 0.28, 0.25]) => ({ lot: 'beton', style: { c: teinte('#5f7470'), u: [0.62, 0.6, r(), -99], l: [0, 3, 0, 0] }, a }), yh = TOIT + 2.75, portes = [...F, TOIT].map(y => [17.15 + oz, 18.25 + oz, y - 0.01, y + 2.15]);
  for (let k = 0; k < 6; k++) { const y0 = k < 5 ? F[k] : TOIT, y1 = k < 5 ? F[k + 1] || TOIT : yh, bo = { lot: 'beton', style: { c: teinte(def.cage[k]), u: [0.72, 0.6, r(), y0 + 1.3], l: [y0, y1, 0, 0] }, a: [0.30, 0.28, 0.25] }, h = k < 5 ? habits[k].mur || sty('enduit', '#c8a468', { e: 0.4 }) : beton(); coque.cloison('x', C0.x1, C0.x1 + 0.10, C0.z0, C0.z1, y0, y1, portes, bo); S.bloc(C0.x0 - 0.05, C0.x0, y0, y1, C0.z0, C0.z1, { ...bo, ch: 0 }); S.bloc(C0.x0, C0.x1, y0, y1, C0.z1, C0.z1 + 0.05, { ...bo, ch: 0 }); S.bloc(C0.x0, C0.x1, y0, y1, C0.z0 - 0.10, C0.z0, { ...bo, ch: 0 });
    const d = K[k]; if (k < 5) { d.cloison('x', C0.x1 + 0.10, C0.x1 + 0.20, 14.3 + oz, C0.z1, F[k], H[k], [portes[k], [14.85 + oz, 16.15 + oz, F[k], F[k] + 2.2]], h); d.C.bloc(E, C0.x1 + 0.10, F[k], H[k], 14.3 + oz, 14.4 + oz, { ...h, ch: 0 });
      // ascenseur : portes de laiton entrouvertes sur le vide, voyant d'étage
      const t = d.lot('tole'), en = [0.12, 0.34, 0.20, 0.5, 0.16][k]; t.style(PEINTURE(r, '#a98a55', 0.18, 0.34, 0.85)); t.boite(0.03, 2.18, 0.65 - en / 2, { x: 3.60, y: F[k] + 1.09, z: 14.85 + oz + (0.65 - en / 2) / 2 }); t.boite(0.03, 2.18, 0.65 - en / 2, { x: 3.60, y: F[k] + 1.09, z: 16.15 + oz - (0.65 - en / 2) / 2 }); t.style(PEINTURE(r, '#7d6238', 0.2, 0.4, 0.8)); for (const z of [14.80 + oz, 16.20 + oz]) t.boite(0.05, 2.3, 0.10, { x: 3.67, y: F[k] + 1.15, z }); t.boite(0.05, 0.14, 1.5, { x: 3.67, y: F[k] + 2.27, z: 15.5 + oz }); d.lot('noir').boite(0.02, 2.2, 1.3, { x: 3.40, y: F[k] + 1.1, z: 15.5 + oz, ch: 0 }); d.bute(3.4, 3.66, F[k], F[k] + 2.2, 14.8 + oz, 16.2 + oz); d.panneau('n' + k, 3.663, F[k] + 1.72, 18.72 + oz, PI / 2, 0.62, { sale: 0.6, ecaille: 0.3 }).caisson('sortie', 3.79, F[k] + 2.42, 17.7 + oz, PI / 2, 0.20, { lueur: 1.5 }); t.style(PEINTURE(r, '#5a5148', 0.3)); for (const z of [17.10 + oz, 18.30 + oz]) t.boite(0.24, 2.2, 0.06, { x: 3.56, y: F[k] + 1.1, z, ch: 0.006 }); t.boite(0.24, 0.06, 1.26, { x: 3.56, y: F[k] + 2.18, z: 17.7 + oz, ch: 0.006 });
      // vantail coupe-feu ouvert contre le mur de la cage
      S.lot('tole').style(PEINTURE(r, '#7a2c22', 0.4)).boite(1.0, 2.1, 0.05, { x: 2.93, y: F[k] + 1.06, z: 17.07 + oz, ry: 0.05 }).style(ACIER(r, 0.2, '#b0a890')).boite(0.5, 0.05, 0.05, { x: 2.9, y: F[k] + 1.05, z: 17.13 + oz }); } }
  const sb = { c: [1, 1, 1], u: [0, 0.7, 0.3, -99], l: [0, 1, 0, 0] }; for (let k = 0; k < 5; k++) { const y0 = F[k], y1 = F[k + 1] || TOIT, ym = (y0 + y1) / 2, n = Math.round((ym - y0) / 0.174), m = a => (x0, x1, y, i, h) => { S.lot('beton').style(sb).boite(1.45, h + 0.10, x1 - x0 + 0.02, { x: a, y: y - (h + 0.10) / 2, z: (x0 + x1) / 2, ch: 0.008 }); S.lot('tole').style(ACIER(r, 0.5)).boite(1.45, 0.012, 0.04, { x: a, y: y + 0.004, z: a < 1.5 ? x0 + 0.02 : x1 - 0.02, ch: 0 }); };
    S.escalier({ axe: 'z', d0: C0.pal, d1: C0.mi, c0: C0.x0, c1: 1.80, y0, y1: ym, n, marche: m(1.075) }); S.escalier({ axe: 'z', d0: C0.mi, d1: C0.pal, c0: 2.0, c1: C0.x1, y0: ym, y1, n, marche: m(2.725) }); S.bloc(C0.x0, C0.x1, ym - 0.18, ym, C0.mi, C0.z1, { lot: 'beton', style: sb, mur: false, sol: true });
    // paillasse sous chaque volée et rampe
    for (const [x, a, b, ya, yb] of [[1.075, C0.pal, C0.mi, y0, ym], [2.725, C0.mi, C0.pal, ym, y1]]) { S.lot('beton').style(sb).barre(V(x, ya - 0.10, a), V(x, yb - 0.10, b), 0.14, 1.45, { courbe: 0, vrille: 0, bout: 0, uv: false }); const xr = x < 2 ? 1.84 : 1.96, T2 = S.lot('tole'); T2.style(ACIER(r, 0.4, '#3c4a46')); for (const h of [0.45, 0.92]) T2.tube([V(xr, ya + h, a), V(xr, yb + h, b)], h > 0.5 ? 0.022 : 0.012, { seg: 6, pas: 2 }); for (let i = 0; i <= 5; i++) { const t = i / 5, z = a + (b - a) * t, y = ya + (yb - ya) * t; T2.boite(0.022, 0.92, 0.022, { x: xr, y: y + 0.46, z, ch: 0 }); } } S.murs.push({ x0: 1.86, x1: 1.94, z0: C0.pal, z1: C0.mi, y0, y1: y1 - 0.02, meuble: 1 });
    // palier : dalle, néon, graffiti
    if (k) S.bloc(C0.x0, C0.x1, y0 - 0.20, y0 - 0.01, C0.z0, C0.pal, { lot: 'beton', style: sb, mur: false }); coque.tube([0.55, ym + 2.0, 23.55 + oz], [1.75, ym + 2.0, 23.55 + oz], k % 2 ? '#dfe8c8' : '#d6f0e0', { k: 9, r: 0.018, cli: k === 2 ? 1 : 0 }); S.lot('tole').boite(1.3, 0.06, 0.09, { x: 1.15, y: ym + 2.05, z: 23.6 + oz }); coque.lampe(1.15, ym + 1.95, 23.35 + oz, '#dcecc8', 2.6, 0.06); coque.panneau('n' + k, 0.362, y0 + 1.75, 17.72 + oz, PI / 2, 0.66, { sale: 0.8, ecaille: 0.5 }); coque.lampe(3.2, y0 + 2.5, 17.5 + oz, '#4cff9a', 0.35, 0.05); }
  for (const [n, x, y, z, ry, h] of [['graf0', 0.364, 2.3, 20.3 + oz, PI / 2, 0.62], ['graf1', 0.364, 7.6, 20.4 + oz, PI / 2, 0.6], ['graf2', 1.9, 12.2, 23.642 + oz, PI, 0.55]]) coque.panneau(n, x, y, z, ry, h, { lot: 'affiche2', sale: 0.3 });
  coque.bute(C0.x0, 1.84, TOIT, TOIT + 1.1, C0.pal, C0.pal + 0.08); S.lot('tole').style(ACIER(r, 0.4, '#3c4a46')); for (const h of [0.5, 1.0]) S.lot('tole').tube([V(C0.x0, TOIT + h, C0.pal + 0.03), V(1.86, TOIT + h, C0.pal + 0.03)], 0.022, { seg: 6, pas: 1 });
  // édicule du toit
  S.bloc(C0.x0 - 0.15, C0.x1 + 0.35, yh, yh + 0.18, C0.z0 - 0.3, LZ - 0.1, { lot: 'deco', style: sty('enduit', '#8f887a').style, mur: false, ch: 0 }); for (const [a, b, c, d] of [[C0.x0 - 0.15, C0.x0 - 0.05, C0.z0 - 0.2, LZ - 0.15], [C0.x0 - 0.15, C0.x1 + 0.2, C0.z0 - 0.2, C0.z0 - 0.1], [C0.x0 - 0.15, C0.x1 + 0.2, LZ - 0.28, LZ - 0.18]]) S.bloc(a, b, TOIT, yh, c, d, { ...sty('enduit', '#a59c88', { sale: 0.9, e: 0.35 }), ch: 0 }); coque.cloison('x', C0.x1 + 0.10, C0.x1 + 0.20, C0.z0 - 0.2, LZ - 0.2, TOIT, yh, [portes[5]], sty('enduit', '#a59c88', { sale: 0.9, e: 0.35 }));

  // enseigne au-dessus de l'entrée, lampes de marquise
  { const [a, b] = BAIES.nord[0][1], m = (a + b) / 2; if (def.enseigne) coque.caisson(def.enseigne, m, 4.52, -0.36, PI, 0.92, { lueur: 1.7, w: 6.2 }); [-2.4, -0.8, 0.8, 2.4].forEach((x, i) => S.lot('lueur').style({ c: teinte('#ffcf8a'), u: [i === 2 ? 0.1 : 7, 0, r(), 0] }).entrer(m + x, 3.99, -0.20).geo(new THREE.SphereGeometry(0.05, 10, 8)).sortir()); }
  yield;

  // ---- décors
  for (let k = 0; k < 6; k++) { def.decor[k](K[k], { ...ctx, M, groupe: gE[k], bat, ens }); yield; }
  // ---- maillages : la coque porte l'ombre du soleil, les décors non
  const ombre = (g, v) => g.traverse(o => { if (o.isMesh) o.castShadow = v && !o.material.transparent; });
  const boites = [S, ...K.map(d => d.C)].flatMap(c => c.boites); S.monter(gC, mats); yield; for (const [k, d] of K.entries()) { d.C.monter(gE[k], mats); for (const o of d.extra) gE[k].add(o); ombre(gE[k], k === 5); yield; } ombre(gC, false);
  { const B = boites.filter(b => !b.meuble && b.y1 - b.y0 > 0.1 && (b.x0 <= 0.01 || b.x1 >= LX - 0.01 || b.z0 <= 0.01 || b.z1 >= LZ - 0.01 || (b.x1 - b.x0) * (b.z1 - b.z0) > 6)), o = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), B.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(); B.forEach((b, i) => o.setMatrixAt(i, m.compose(V((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2), q, V(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0)))); o.castShadow = true; o.name = 'masse'; o.computeBoundingSphere(); G.add(o); }
  // vus de la rue, les étages masqués gardent une lueur derrière leurs fenêtres
  const bouchons = creerBouchons(M, bat, def.bouchons, def.forces, r); for (const m of bouchons) G.add(m);
  for (const g of [gC, ...gE]) g.traverse(o => { if (o.material === mats.vitre) o.renderOrder = 7; });
  /** À appeler quand les modèles scannés sont posés : collisions définitives. */
  const collisions = () => { const C = [S, ...K.map(d => d.C)], murs = C.flatMap(c => c.murs), sols = C.flatMap(c => c.sols), vols = C.flatMap(c => c.boites).filter(b => !b.meuble), casier = L => { const t = Array.from({ length: 16 }, () => []); for (const b of L) for (let i = Math.max(0, Math.floor(b.y0 / 2)); i <= Math.min(15, Math.floor(b.y1 / 2)); i++) t[i].push(b); return t; }; return { bat, x0: BX, x1: BX + LX, z0: BZ, z1: BZ + LZ, murs: casier(murs), vols: casier(vols), sols }; };
  return { bat, def, bouchons, groupe: G, etages: gE, coque: gC, kits: K, chantiers: [S, ...K.map(d => d.C)], collisions, morts: K.flatMap(d => d.morts.map(([x, z, c]) => [x + BX, d.ym ?? d.F, z + BZ, c])), munitions: K.flatMap(d => d.munitions), lampes: [S, ...K.map(d => d.C)].flatMap((c, i) => c.lampes.map(l => ({ ...l, k: i - 1, w: V(l.p[0] + BX, l.p[1], l.p[2] + BZ) }))), maj: dt => K.forEach(d => d.maj.forEach(f => f(dt))) };
}

// ---------------------------------------------------------------- le Sirocco
const SIROCCO = (M, uni, sculptures) => {
  const escal = [ESCALATOR.x0, ESCALATOR.x1, ESCALATOR.z0, ESCALATOR.z1], verr = [VERRIERE.x0, VERRIERE.x1, VERRIERE.z0, VERRIERE.z1]; let fresque;
  return {
    atlas: () => { const e = creerEnseignes(); fresque = creerFresque(); return { ...e, fresque }; }, enseigne: 'sirocco', sansPlanches: 3, trousBas: { 1: [escal] }, trousHaut: { 0: [escal], 4: [verr] },
    cage: ['#4f6f74', '#7a3b34', '#57507a', '#8a6b3a', '#3f7a80', '#6b6b62'], bouchons: [0x4a4436, 0x5a1a10, 0x10131f, 0x7a4414, 0x1f5a58],
    habits: [
      { sol: sty('damier', '#d8d2c6', { e: 0.42, rug: 0.34, hum: 0.55, sale: 0.75, a: [0.33, 0.30, 0.27] }), mur: sty('enduit', '#cfc3a6', { motif: 3, e: 0.4 }), haut: sty('enduit', '#d9d4c6', { e: 0.35, sale: 0.7 }) },
      { sol: sty('moquette', '#ffffff', { motif: 1, e: 0.7, rug: 0.97, sale: 0.45, a: [0.12, 0.04, 0.03] }), mur: sty('enduit', '#4a0d14', { motif: 2, e: 0.5, sale: 0.5, teint: 0.8, a: [0.16, 0.05, 0.04] }), haut: sty('enduit', '#3a1c18', { e: 0.4, teint: 0.7, sale: 0.5, a: [0.12, 0.06, 0.05] }) },
      { sol: sty('moquette', '#ffffff', { motif: 5, e: 0.7, rug: 0.97, sale: 0.5, a: [0.07, 0.05, 0.07] }), mur: sty('enduit', '#2c2346', { motif: 2, e: 0.5, sale: 0.5, teint: 0.8, a: [0.08, 0.06, 0.10] }), haut: sty('enduit', '#17141f', { e: 0.4, teint: 0.8, a: [0.05, 0.05, 0.06] }) },
      { sol: null, mur: null, haut: sty('enduit', '#c9a777', { e: 0.3, teint: 0.7, sale: 0.5, a: [0.42, 0.32, 0.20] }) },
      { sol: sty('blanc', '#b9c4c0', { e: 0.5, rug: 0.42, hum: 0.7, sale: 0.7, a: [0.38, 0.38, 0.35] }), mur: sty('blanc', '#dfe7e2', { e: 0.5, rug: 0.35, sale: 0.65, a: [0.5, 0.52, 0.49] }), haut: sty('enduit', '#c9d2cc', { e: 0.35, sale: 0.8, a: [0.45, 0.46, 0.43] }) }],
    decor: [commerces, casino, (K, c) => cinema(K, M, fresque, c.groupe), (K, c) => savane(K, M, uni, c.groupe, sculptures), (K, c) => piscine(K, M, uni, c.groupe), K => toit(K, M)],
  };
};
/** Le Sirocco, bâti d'un trait au démarrage. */
export function creerImmeuble(M, T, A, uni, sculptures) {
  const g = batir(IMMEUBLES[0], SIROCCO(M, uni, sculptures), M, A); let q = g.next(); while (!q.done) q = g.next(); return q.value;
}
void bruit; void suite; void BASSIN; void CAGE;
