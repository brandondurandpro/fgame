// Collisions : sols et escaliers, murs, meubles, portes, clôtures, arbres et pick-up.
import { clamp, lerp } from './calcul.js';
import { PUITS, versMaison, deMaison, village, hameau, versLotissement } from './relief.js';

import { BASSIN, etageDe } from './plan.js';

export const MARCHE = 0.44;
/** Les murs, sols et meubles du dehors ne sont lus que là où il y en a : la ville, les villages des bois, le lotissement. */
const batiIci = (x, z) => x > 190 || village(x, z, 6) || hameau(x, z, 6);
export class Monde {
  /** murs, sols, boites : repère de la maison ; obstacles, troncs : cercles et segments du monde. */
  constructor({ hauteur, murs, sols, boites, obstacles, troncs, camion, boitesCamion }) { Object.assign(this, { hauteur, murs, sols, obstacles, troncs, camion, boitesCamion }); this.volumes = boites.filter(b => !b.q && !b.meuble); this.camionSolide = true; /* ce qui roule : le pick-up, puis ce qu'on ajoute (le tracteur) */ this.engins = camion ? [{ v: camion, boites: boitesCamion }] : []; this.surface = 'terre'; this.blocs = []; this.tours = []; /* ce que le joueur bâtit, partout : volumes (plat : on ne s'y cogne pas) et sols */ this.poses = []; this.dalles = [];
    /* liaisons entre les toits, repère du monde : sols (plats ou en pente), garde-corps, tabliers pleins, passages où les murs des immeubles ne comptent plus */ this.planchers = []; this.gardes = []; this.tabliers = []; this.passages = [];
    /* bâtiments ronds, aux formes calculées : { sol(x, z, plafond), pousser(p, r, y0, y1), rayon(o, d, max), libre(o, d, max, marge, jour) } ; chacun écarte d'un coup ce qui est loin de lui */ this.spirales = []; }
  /** Collisions d'un seul immeuble (outils d'essai). */
  get tour() { return this.tours[0]; }
  set tour(t) { this.tours = t ? [t] : []; }
  /** Immeuble bâti dont l'emprise (à m près) contient le point. */
  chez(x, z, m = 0) { for (const T of this.tours) if (x > T.x0 - m && x < T.x1 + m && z > T.z0 - m && z < T.z1 + m) return T; return null; }
  /** Plus haut sol bâti par le joueur sous un point, sans grimper plus d'une marche au-dessus de y ; -1000 sinon. */
  dalle(x, z, y, pas = MARCHE) { let h = -1e3; for (const s of this.dalles) { if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue; const q = s.y2 === s.y ? s.y : s.axe === 'x' ? lerp(s.y, s.y2, (x - s.x0) / (s.x1 - s.x0)) : lerp(s.y, s.y2, (z - s.z0) / (s.z1 - s.z0)); if (q <= y + pas && q > h) h = q; } for (const s of this.spirales) h = Math.max(h, s.sol(x, z, y + pas)); return h; }
  /** Hauteur du sol sous un point, sans grimper plus d'une marche au-dessus de y. */
  sol(x, z, y, pas = MARCHE) {
    const [u, v] = versMaison(x, z); let h = -1e3, m = 'terre'; if (Math.abs(u) < 16 && v > -9 && v < 4) for (const s of this.sols) { if (s.off || u < s.x0 || u > s.x1 || v < s.z0 || v > s.z1) continue; const q = s.y2 === s.y ? s.y : s.axe === 'x' ? lerp(s.y, s.y2, (u - s.x0) / (s.x1 - s.x0)) : lerp(s.y, s.y2, (v - s.z0) / (s.z1 - s.z0)); if (q <= y + pas && q > h) { h = q; m = q > -0.1 ? 'bois' : q < -6.7 && q > -11.1 && !(u > -8.7 && v > -3.4) ? 'metal' : q < -11.5 ? 'eau' : 'beton'; } }
    const T = this.chez(x, z); if (T) { const a = x - T.x0, b = z - T.z0; for (const s of T.sols) { if (a < s.x0 || a > s.x1 || b < s.z0 || b > s.z1) continue; const q = s.f ? s.f(a, b) : s.y2 === s.y ? s.y : s.axe === 'x' ? lerp(s.y, s.y2, (a - s.x0) / (s.x1 - s.x0)) : lerp(s.y, s.y2, (b - s.z0) / (s.z1 - s.z0)); if (q <= y + pas && q > h) { h = q; const e = etageDe(x, q, z); m = e === 4 && T.bat.cle === 'sirocco' && q < BASSIN.eau - 0.05 && a > BASSIN.x0 && a < BASSIN.x1 && b > BASSIN.z0 && b < BASSIN.z1 ? 'eau' : T.bat.etages[e]?.son || 'beton'; } } }
    if (batiIci(x, z)) for (const s of this.planchers) { if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue; const q = s.y2 === s.y ? s.y : s.axe === 'z' ? lerp(s.y, s.y2, (z - s.z0) / (s.z1 - s.z0)) : lerp(s.y, s.y2, (x - s.x0) / (s.x1 - s.x0)); if (q <= y + pas && q > h) { h = q; m = 'bois'; } }
    { const q = this.dalle(x, z, y, pas); if (q > h) { h = q; m = this.spirales.some(s => s.sol(x, z, y + pas) === q) ? 'beton' : 'bois'; } }
    if (!(u > PUITS.x0 && u < PUITS.x1 && v > PUITS.z0 && v < PUITS.z1)) { const t = this.hauteur(x, z); if (y > t - 1.0 && t > h) { h = t; m = 'terre'; } } this.surface = m; return h;
  }
  /** Sort un cercle des obstacles entre les hauteurs y0 et y1. Modifie p, renvoie vrai s'il y a eu contact. camion : vrai, faux, ou l'engin qui se cogne (et s'ignore lui-même). */
  pousser(p, r, y0, y1, camion = this.camionSolide) {
    let touche = false; for (let it = 0; it < 3; it++) {
      let bouge = false; const boite = (u, v, b) => { if (b.off || b.y1 <= y0 || b.y0 >= y1 || u < b.x0 - r || u > b.x1 + r || v < b.z0 - r || v > b.z1 + r) return null; const cu = clamp(u, b.x0, b.x1), cv = clamp(v, b.z0, b.z1), du = u - cu, dv = v - cv, d2 = du * du + dv * dv; if (d2 >= r * r) return null; if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; return [u + du * k, v + dv * k]; } const e = [u - b.x0, b.x1 - u, v - b.z0, b.z1 - v], m = Math.min(...e); return m === e[0] ? [b.x0 - r, v] : m === e[1] ? [b.x1 + r, v] : m === e[2] ? [u, b.z0 - r] : [u, b.z1 + r]; };
      let [u, v] = versMaison(p.x, p.z); if (Math.abs(u) < 17 && v > -10 && v < 6) { let c = false; for (const b of this.murs) { const q = boite(u, v, b); if (q) { [u, v] = q; c = true; } } if (c) { [p.x, p.z] = deMaison(u, v); bouge = true; } }
      const T = this.chez(p.x, p.z, r); if (T && !this.passages.some(o => p.x > o.x0 && p.x < o.x1 && p.z > o.z0 && p.z < o.z1 && y0 > o.y0 && y0 < o.y1)) for (let n = Math.max(0, Math.floor(y0 / 2)), i = n; i <= Math.min(15, Math.floor(y1 / 2)); i++) for (const b of T.murs[i]) { if (i > n && b.y0 < i * 2) continue; const q = boite(p.x - T.x0, p.z - T.z0, b); if (q) { p.x = q[0] + T.x0; p.z = q[1] + T.z0; bouge = true; } }
      if (batiIci(p.x, p.z)) for (const L of [this.blocs, this.gardes]) for (const b of L) { if (p.x < b.x0 - r || p.x > b.x1 + r) continue; const q = boite(p.x, p.z, b); if (q) { [p.x, p.z] = q; bouge = true; } }
      for (const b of this.poses) { if (b.plat || p.x < b.x0 - r || p.x > b.x1 + r) continue; const q = boite(p.x, p.z, b); if (q) { [p.x, p.z] = q; bouge = true; } }
      if (y1 > -1) { for (const o of this.obstacles) { if (o.y1 <= y0 || o.y0 >= y1) continue; let ox = o.x, oz = o.z; if (o.a) { const dx = o.b[0] - o.a[0], dz = o.b[1] - o.a[1], t = clamp(((p.x - o.a[0]) * dx + (p.z - o.a[1]) * dz) / (dx * dx + dz * dz)); ox = o.a[0] + dx * t; oz = o.a[1] + dz * t; } const dx = p.x - ox, dz = p.z - oz, R = r + o.r, d2 = dx * dx + dz * dz; if (d2 < R * R && d2 > 1e-9) { const d = Math.sqrt(d2), k = (R - d) / d; p.x += dx * k; p.z += dz * k; bouge = true; } }
        for (const o of this.troncs) { const dx = p.x - o.x, dz = p.z - o.z, R = r + o.r; if (dx > R || dx < -R || dz > R || dz < -R) continue; const d2 = dx * dx + dz * dz; if (d2 < R * R && d2 > 1e-9) { const d = Math.sqrt(d2), k = (R - d) / d; p.x += dx * k; p.z += dz * k; bouge = true; } }
        if (camion) for (const { v: c, boites } of this.engins) { if (c === camion) continue; const s = Math.sin(c.cap), k = Math.cos(c.cap), dx = p.x - c.x, dz = p.z - c.z; let a = dx * k - dz * s, b = dx * s + dz * k; if (Math.abs(a) < 2 && Math.abs(b) < 4) { let t = false; const y = c.y; for (const q of boites) { if (q.y1 + y <= y0 || q.y0 + y >= y1) continue; const w = boite(a, b, { ...q, y0: -1e3, y1: 1e3 }); if (w) { [a, b] = w; t = true; } } if (t) { p.x = c.x + a * k + b * s; p.z = c.z - a * s + b * k; bouge = true; } } } }
      for (const s of this.spirales) if (s.pousser(p, r, y0, y1)) bouge = true;
      if (!bouge) break; touche = true;
    } return touche;
  }
  /** Premier mur, meuble ou sol touché par une balle : { t, n } ou null. */
  rayon(o, d, max) {
    let t = max, n = null; const tester = (L, O, D, sortir) => { for (const b of L) { if (b.off || b.oeil) continue; let a = 0, e = t, ax = -1; for (let i = 0; i < 3; i++) { const m = i === 0 ? b.x0 : i === 1 ? b.y0 : b.z0, M = i === 0 ? b.x1 : i === 1 ? b.y1 : b.z1; if (Math.abs(D[i]) < 1e-7) { if (O[i] < m || O[i] > M) { ax = -1; e = -1; break; } continue; } const p = (m - O[i]) / D[i], q = (M - O[i]) / D[i], u = Math.min(p, q); if (u > a) { a = u; ax = i; } e = Math.min(e, Math.max(p, q)); if (a > e) break; } if (ax >= 0 && a <= e && a < t) { t = a; const N = [0, 0, 0]; N[ax] = -Math.sign(D[ax]); n = sortir ? sortir(N) : N; } } };
    const [u, v] = versMaison(o.x, o.z), [u2, v2] = versMaison(o.x + d.x, o.z + d.z), [ox, oz] = deMaison(0, 0); if (Math.abs(u) < 40 && Math.abs(v) < 40) { const O = [u, o.y, v], D = [u2 - u, d.y, v2 - v], f = N => { const [x, z] = deMaison(N[0], N[2]); return [x - ox, N[1], z - oz]; }; tester(this.volumes, O, D, f); tester(this.portes, O, D, f); }
    const T = this.chez(o.x, o.z, 1), P = T && [o.x - T.x0, o.y, o.z - T.z0], Q = [d.x, d.y, d.z]; if (T && o.x > 150) { const a = Math.max(0, Math.min(15, Math.floor(Math.min(o.y, o.y + d.y * t) / 2))), b = Math.max(0, Math.min(15, Math.floor(Math.max(o.y, o.y + d.y * t) / 2))); for (let i = a; i <= b; i++) tester(T.vols[i], P, Q); } if (o.x > 190 || village(o.x, o.z, 6) || versLotissement(o, d, t)) { tester(this.blocs, [o.x, o.y, o.z], Q); tester(this.tabliers, [o.x, o.y, o.z], Q); } tester(this.poses, [o.x, o.y, o.z], Q);
    for (const { v: c, boites } of this.engins) { const s = Math.sin(c.cap), k = Math.cos(c.cap), dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz < (t + 4) ** 2) tester(boites, [dx * k - dz * s, o.y - c.y, dx * s + dz * k], [d.x * k - d.z * s, d.y, d.x * s + d.z * k], N => [N[0] * k + N[2] * s, N[1], -N[0] * s + N[2] * k]); }
    for (const s of this.spirales) { const q = s.rayon(o, d, t); if (q) ({ t, n } = q); }
    // sol et relief : marche le long du rayon puis dichotomie
    const dans = (x, z) => !!this.chez(x, z), sous = k => { const x = o.x + d.x * k, y = o.y + d.y * k, z = o.z + d.z * k; if (o.y < -0.3 && !dans(x, z)) return false; return dans(x, z) ? y < this.sol(x, z, y, 0.28) : y < this.hauteur(x, z); }; const pas = 0.3; for (let k = pas; k < t; k += Math.max(pas, k * 0.03)) if (sous(k)) { let a = Math.max(0, k - Math.max(pas, k * 0.03)), b = k; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (sous(m)) b = m; else a = m; } t = b; n = [0, 1, 0]; break; }
    return n ? { t, n } : null;
  }
  /** Distance libre depuis o dans la direction d, pour la caméra. */
  libre(o, d, max, marge = 0.16, jour = false) {
    const [u, v] = versMaison(o.x, o.z), [u2, v2] = versMaison(o.x + d.x, o.z + d.z), O = [u, o.y, v], D = [u2 - u, d.y, v2 - v]; let t = max; const tester = (L, O, D) => { for (const b of L) { if (b.off) continue; let a = 0, e = t, dedans = true; for (let i = 0; i < 3; i++) { const m = [b.x0, b.y0, b.z0][i] - marge, M = [b.x1, b.y1, b.z1][i] + marge; if (O[i] <= m || O[i] >= M) dedans = false; if (Math.abs(D[i]) < 1e-6) { if (O[i] < m || O[i] > M) { e = -1; break; } continue; } const p = (m - O[i]) / D[i], q = (M - O[i]) / D[i]; a = Math.max(a, Math.min(p, q)); e = Math.min(e, Math.max(p, q)); if (a > e) break; } if (!dedans && a <= e && e > 0 && a < t) t = a; } }; if (Math.abs(u) < 20 && Math.abs(v) < 14) { tester(this.volumes, O, D); tester(this.portes, O, D); }
    for (const T of this.tours) if (o.x > T.x0 - max && o.x < T.x1 + max && o.z > T.z0 - max && o.z < T.z1 + max) { const P = [o.x - T.x0, o.y, o.z - T.z0], Q = [d.x, d.y, d.z], a = Math.max(0, Math.floor((Math.min(o.y, o.y + d.y * max) - 0.3) / 2)), b = Math.min(15, Math.floor((Math.max(o.y, o.y + d.y * max) + 0.3) / 2)); for (let i = a; i <= b; i++) tester(T.vols[i], P, Q); }
    for (const L of o.x > 190 || village(o.x, o.z, 6) || versLotissement(o, d, max) ? [this.blocs, this.tabliers, this.poses] : [this.poses]) for (const b of L) { if (b.off || (jour && b.piece && !b.opaque)) continue; let a = 0, e = t; for (const [O1, D1, m, M] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) { if (Math.abs(D1) < 1e-6) { if (O1 < m - marge || O1 > M + marge) { e = -1; break; } continue; } const p = (m - marge - O1) / D1, q = (M + marge - O1) / D1; a = Math.max(a, Math.min(p, q)); e = Math.min(e, Math.max(p, q)); if (a > e) break; } if (a <= e && e > 0 && a > 0 && a < t) t = a; }
    for (const s of this.spirales) t = Math.min(t, s.libre(o, d, t, marge, jour));
    if (o.y > -0.3) for (let i = 1; i <= 10; i++) { const k = t * i / 10, x = o.x + d.x * k, z = o.z + d.z * k, [a, b] = versMaison(x, z); if (a > PUITS.x0 && a < PUITS.x1 && b > PUITS.z0 && b < PUITS.z1) continue; if (o.y + d.y * k < this.hauteur(x, z) + 0.18) return Math.max(0.05, t * (i - 1) / 10); } return Math.max(0.05, t);
  }
}
