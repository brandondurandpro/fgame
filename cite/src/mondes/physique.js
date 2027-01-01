// Monde physique générique pour les salles d'essai et les planètes. Même interface que creerMonde (monde.js),
// celle qu'attend creerJoueur : sol, plafond, pousser, plein, dansCabine, ascenseur, devantPorte.
// obstacles : { x, z, r, y1 } ou { x, z, hx, hz, a, y1, bas? } ; disques (planchers) : { x, z, r, y }.
import { clamp } from '../../../src/util.js';

export const MARCHE = 0.5, RAYON = 0.35, TAILLE = 1.8;

/** Repousse p (x, z) hors des obstacles plus hauts que les pieds. */
export function pousserHors(p, pieds, obstacles) {
  for (let tour = 0; tour < 3; tour++) for (const o of obstacles) {
    if (pieds >= o.y1 - 0.05) continue;
    if (o.r !== undefined) {
      const ex = p.x - o.x, ez = p.z - o.z, l = Math.hypot(ex, ez), min = o.r + RAYON;
      if (l < min) { p.x = o.x + (l > 1e-6 ? ex / l : 1) * min; p.z = o.z + (l > 1e-6 ? ez / l : 0) * min; }
    } else {
      const c = Math.cos(o.a || 0), s = Math.sin(o.a || 0), ex = p.x - o.x, ez = p.z - o.z;
      let u = ex * c + ez * s, v = -ex * s + ez * c;
      const cu = clamp(u, -o.hx, o.hx), cv = clamp(v, -o.hz, o.hz), l = Math.hypot(u - cu, v - cv);
      if (l >= RAYON) continue;
      if (l > 1e-6) { u = cu + (u - cu) / l * RAYON; v = cv + (v - cv) / l * RAYON; }
      else if (o.hx - Math.abs(u) < o.hz - Math.abs(v)) u = Math.sign(u || 1) * (o.hx + RAYON); else v = Math.sign(v || 1) * (o.hz + RAYON);
      p.x = o.x + u * c - v * s; p.z = o.z + u * s + v * c;
    }
  }
}

export function dansObstacle(q, o, marge = 0.15) {
  if (q.y > o.y1 || o.bas) return false;
  if (o.r !== undefined) return Math.hypot(q.x - o.x, q.z - o.z) < o.r + marge;
  const c = Math.cos(o.a || 0), s = Math.sin(o.a || 0), ex = q.x - o.x, ez = q.z - o.z;
  return Math.abs(ex * c + ez * s) < o.hx + marge && Math.abs(-ex * s + ez * c) < o.hz + marge;
}

/** Le plus haut plancher rond accessible depuis `pieds`, ou -Infinity. */
export function solDisques(x, z, pieds, disques) {
  let y = -Infinity;
  for (const d of disques) if (d.y <= pieds + MARCHE && d.y > y && Math.hypot(x - d.x, z - d.z) < d.r) y = d.y;
  return y;
}

/** relief(x, z) : hauteur du terrain ; borner(p) : garde le personnage dans la zone ; toit : plafond. */
export function creerPhysique({ relief = () => 0, borner = null, toit = 1e4, murs = null } = {}) {
  const obstacles = [], disques = [];
  return {
    obstacles, disques, relief,
    sol: (x, z, pieds) => Math.max(relief(x, z), solDisques(x, z, pieds, disques)),
    plafond: () => toit,
    pousser(p, pieds) { pousserHors(p, pieds, obstacles); borner?.(p); },
    plein: (q, pieds) => q.y < relief(q.x, q.z) + 0.25 || q.y > toit - 0.2 || !!murs?.(q) || obstacles.some(o => dansObstacle(q, o))
      || disques.some(d => q.y < d.y + 0.1 && Math.hypot(q.x - d.x, q.z - d.z) < d.r),
    dansCabine: () => false, ascenseur: () => 0, devantPorte: () => false,
  };
}

/** creerJoueur garde le monde reçu : ce relais permet d'en changer sans reconstruire le personnage. */
export function creerRelais(monde) {
  const r = {
    actuel: monde,
    sol: (x, z, p) => r.actuel.sol(x, z, p),
    plafond: (x, z, p) => r.actuel.plafond(x, z, p),
    pousser: (p, y) => r.actuel.pousser(p, y),
    plein: (q, p) => r.actuel.plein(q, p),
    dansCabine: p => r.actuel.dansCabine?.(p) ?? false,
    ascenseur: (h, p) => r.actuel.ascenseur?.(h, p) ?? 0,
    devantPorte: p => r.actuel.devantPorte?.(p) ?? false,
  };
  return r;
}
