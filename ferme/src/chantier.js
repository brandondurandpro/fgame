// Chantier : décrit les pièces d'un bâtiment une seule fois et en tire les murs affichés, les collisions, les sols et la scène simplifiée du calcul de lumière.
import * as THREE from 'three';
import { V, Lot, hasard } from './outils.js';

export class Chantier {
  constructor(graine = 5) { this.r = hasard(graine); this.boites = []; this.murs = []; this.sols = []; this.lampes = []; this.lots = {}; this.actions = []; this.lieux = []; }
  /** Lot de pièces d'une matière, créé à la demande. */
  lot(nom) { if (!this.lots[nom]) { this.lots[nom] = new Lot(); this.lots[nom].r = this.r; } return this.lots[nom]; }
  /** Volume opaque pour la lumière ; `mur` ajoute aussi une collision. */
  plein(x0, x1, y0, y1, z0, z1, a = [0.4, 0.36, 0.3], mur = true) { const b = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0, y1, z0: Math.min(z0, z1), z1: Math.max(z0, z1), a }; if (a) this.boites.push(b); if (mur) this.murs.push(b); return this; }
  sol(x0, x1, z0, z1, y, y2 = y, axe = 'x') { this.sols.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y, y2, axe }); return this; }
  /**
   * Pièce creuse. trous : { 'x-': [[a0, a1, b0, b1], ...] } avec a le long du mur (z ou x) et b en hauteur (ou z pour sol et plafond).
   * faces : matière et style par face ; null = face non dessinée ; ep : épaisseur des parois pour la lumière et les collisions.
   */
  piece({ x0, x1, y0, y1, z0, z1, trous = {}, lot = 'beton', style = {}, faces = {}, ep = 0.14, a = [0.34, 0.32, 0.28], murs = true, sol = true }) {
    const F = { 'x-': ['x', x0, 1, z0, z1, y0, y1], 'x+': ['x', x1, -1, z0, z1, y0, y1], 'z-': ['z', z0, 1, x0, x1, y0, y1], 'z+': ['z', z1, -1, x0, x1, y0, y1], 'y-': ['y', y0, 1, x0, x1, z0, z1], 'y+': ['y', y1, -1, x0, x1, z0, z1] };
    for (const k in F) {
      const [ax, c, s, a0, a1, b0, b1] = F[k], T = trous[k] || [], f = faces[k], U = [...new Set([a0, a1, ...T.flatMap(t => [t[0], t[1]])].filter(v => v >= a0 - 1e-6 && v <= a1 + 1e-6))].sort((p, q) => p - q), W = [...new Set([b0, b1, ...T.flatMap(t => [t[2], t[3]])].filter(v => v >= b0 - 1e-6 && v <= b1 + 1e-6))].sort((p, q) => p - q);
      const alb = f?.a || a, st = { c: [1, 1, 1], u: [0, 0.3, this.r(), -99], l: [y0, y1, 0, 0], ...style, ...(f?.style || {}) }, L = f === null ? null : this.lot(f?.lot || lot);
      for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < W.length - 1; j++) {
        const p = (U[i] + U[i + 1]) / 2, q = (W[j] + W[j + 1]) / 2; if (T.some(t => p > t[0] && p < t[1] && q > t[2] && q < t[3])) continue; const [u0, u1, w0, w1] = [U[i], U[i + 1], W[j], W[j + 1]], e = c - s * (f?.ep ?? ep);
        if (L) { L.style(st); const P = ax === 'x' ? (u, w) => V(c, w, u) : ax === 'z' ? (u, w) => V(u, w, c) : (u, w) => V(u, c, w), N = V(ax === 'x' ? s : 0, ax === 'y' ? s : 0, ax === 'z' ? s : 0), id = [[u0, w0], [u1, w0], [u1, w1], [u0, w1]].map(([u, w]) => L.sommet(P(u, w), N, u, w)); L.tri(id[0], id[1], id[2]); L.tri(id[0], id[2], id[3]); }
        if (ax === 'x') this.plein(c, e, w0, w1, u0, u1, alb, murs); else if (ax === 'z') this.plein(u0, u1, w0, w1, c, e, alb, murs); else { this.plein(u0, u1, Math.min(c, e), Math.max(c, e), w0, w1, alb, false); if (k === 'y-' && sol) this.sol(u0, u1, w0, w1, y0); }
      }
    }
    return this;
  }
  /** Bloc plein dessiné, avec lumière et collision. */
  bloc(x0, x1, y0, y1, z0, z1, { lot = 'beton', style = {}, a = [0.3, 0.28, 0.25], mur = true, sol = false, ch = 0.012 } = {}) { this.lot(lot).style({ c: [1, 1, 1], u: [0, 0.3, this.r(), -99], l: [y0, y1, 0, 0], ...style }).boite(x1 - x0, y1 - y0, z1 - z0, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, ch, arete: 0 }); this.plein(x0, x1, y0, y1, z0, z1, a, mur); if (sol) this.sol(x0, x1, z0, z1, y1); return this; }
  /** Escalier droit le long de x (ou z) de (d0, y0) à (d1, y1). Renvoie la rampe suivie par les pieds. */
  escalier({ axe = 'x', d0, d1, c0, c1, y0, y1, n, marche }) {
    const pas = (d1 - d0) / (n - 1), h = (y1 - y0) / n; for (let i = 0; i < n - 1; i++) { const a = d0 + i * pas, b = a + pas, y = y0 + (i + 1) * h; marche(Math.min(a, b), Math.max(a, b), y, i, Math.abs(h)); }
    const g = 5; for (let i = 0; i < g; i++) { const a = d0 + (d1 - d0) * i / g, b = d0 + (d1 - d0) * (i + 1) / g, y = Math.min(y0 + (y1 - y0) * i / g, y0 + (y1 - y0) * (i + 1) / g); if (axe === 'x') this.plein(a, b, y - 0.35, y, c0, c1, [0.28, 0.26, 0.23], false); else this.plein(c0, c1, y - 0.35, y, a, b, [0.28, 0.26, 0.23], false); }
    const [m, M, ym, yM] = d0 < d1 ? [d0 - Math.abs(pas) * 0.4, d1, y0, y1] : [d1, d0 + Math.abs(pas) * 0.4, y1, y0]; if (axe === 'x') this.sol(m, M, c0, c1, ym, yM, 'x'); else this.sol(c0, c1, m, M, ym, yM, 'z'); return this;
  }
  lampe(p, couleur, r = 0.05, groupe = 0) { this.lampes.push({ p, c: couleur, r, groupe }); return this; }
  action(o) { this.actions.push(o); return this; }
  lieu(nom, x0, x1, y0, y1, z0, z1) { this.lieux.push({ nom, x0, x1, y0, y1, z0, z1 }); return this; }
  /** Transforme les lots en maillages. */
  monter(g, mats) { for (const k in this.lots) if (this.lots[k].nb) { const m = this.lots[k].maillage(mats[k], k); g.add(m); } this.lots = {}; return g; }
}
