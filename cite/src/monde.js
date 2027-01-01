// L'intérieur de la flèche vu par la physique : sols, plafonds, murs, escalier et ascenseur. Aucun rendu ici.
import { clamp } from '../../src/util.js';
import { NIVEAUX, NOYAU, EP, SOMMET, NORMALE, BALCONS, distances, indice } from './tour.js';

export const MARCHE = 0.5, RAYON = 0.35, TAILLE = 1.8;
export const DEMI = Math.PI / 6;                    // demi-ouverture du palier de l'escalier
export const BASE = NIVEAUX[0].y, HAUT = NIVEAUX.at(-1).y;
export const NB_TOURS = (HAUT - BASE) / 12;         // l'escalier monte de 12 m par tour
const TAU = Math.PI * 2, mod = a => ((a % TAU) + TAU) % TAU;

/** Angle dans le noyau, compté depuis le début du palier. */
export const psiDe = (dx, dz) => mod(Math.atan2(dx, dz) + DEMI);
/** Hauteur gagnée dans le tour : plate sur le palier, puis régulière jusqu'au palier suivant. */
export const rampe = psi => psi < 2 * DEMI ? 0 : 12 * (psi - 2 * DEMI) / (TAU - 2 * DEMI);
/** Toutes les hauteurs de l'escalier à cet angle. */
function hauteurs(psi) {
  const h = rampe(psi), l = [];
  for (let k = 0; k <= NB_TOURS; k++) { const y = BASE + 12 * k + h; if (y <= HAUT + 1e-3) l.push(y); }
  return l;
}
export const niveauA = pieds => NIVEAUX.reduce((j, n, i) => n.y <= pieds + MARCHE ? i : j, 0);
export const palierA = pieds => NIVEAUX.find(n => Math.abs(pieds - n.y) < 0.8);

// Un balcon ajoute au plancher deux rectangles, en repère de son pan (u le long du mur, d depuis l'axe) :
// le passage à travers le mur, puis le plateau entre l'encadrement et le garde-corps.
const ZONES = BALCONS.flatMap(b => {
  const [nx, nz] = NORMALE[b.face], d = distances(b.ap)[b.face];
  const zone = (demi, d0, d1) => ({ b, nx, nz, tx: nz, tz: -nx, u0: b.u - demi, u1: b.u + demi, d0, d1 });
  return [zone(b.w / 2 - RAYON, d - EP - 1.5, d + 0.9), zone(b.large / 2 - 0.15 - RAYON, d + 0.12 + RAYON, d + b.prof - 0.2 - RAYON)];
});
const dansZone = (z, x, y) => { const u = x * z.tx + y * z.tz, d = x * z.nx + y * z.nz; return u >= z.u0 && u <= z.u1 && d >= z.d0 && d <= z.d1; };

export function creerMonde() {
  const obstacles = NIVEAUX.map(() => []), disques = NIVEAUX.map(() => []);
  // portes coulissantes (avancées par la physique), plafonds bas pour la caméra, objets branchés par d'autres modules
  const portes = [], toits = NIVEAUX.map(() => []), extras = NIVEAUX.map(() => []);
  const balcons = indice('controle');
  const cab = { y: BASE, niveau: 0, porte: 1, v: 0 };
  // bande libre le long des murs (grilles) ; le belvédère va jusqu'au garde-corps, au bord de la façade
  const recul = j => j === NIVEAUX.length - 1 ? 0.55 : EP + (j === 0 ? 0.7 : 0.2);
  const porteOuverte = pieds => cab.porte > 0.8 && cab.v === 0 && Math.abs(cab.y - pieds) < 0.85;

  function sol(x, z, pieds) {
    const dx = x - NOYAU.x, dz = z - NOYAU.z, rc = Math.hypot(dx, dz);
    if (rc < NOYAU.rCage) return cab.y;
    if (rc < NOYAU.rMur) {
      let y = -Infinity; for (const c of hauteurs(psiDe(dx, dz))) if (c <= pieds + MARCHE && c > y) y = c;
      if (rc < NOYAU.rMin && Math.abs(cab.y - pieds) < MARCHE) y = Math.max(y, cab.y);
      return y === -Infinity ? BASE : y;
    }
    const j = niveauA(pieds); let y = NIVEAUX[j].y;
    for (const d of disques[j]) if (d.y <= pieds + MARCHE && d.y > y && Math.hypot(x - d.x, z - d.z) < d.r) y = d.y;
    for (const e of extras[j]) y = Math.max(y, e.sol(x, z, pieds));
    return y;
  }

  function plafond(x, z, pieds) {
    const dx = x - NOYAU.x, dz = z - NOYAU.z, rc = Math.hypot(dx, dz);
    if (rc < NOYAU.rCage) return cab.y + 2.9;
    if (rc < NOYAU.rMur) {
      if (rc > NOYAU.rEsc && palierA(pieds)) return palierA(pieds).y + 3.4;
      let y = SOMMET; for (const c of hauteurs(psiDe(dx, dz))) if (c > pieds + 1.5 && c - 0.45 < y) y = c - 0.45;
      return y;
    }
    const j = niveauA(pieds), n = NIVEAUX[j];
    return extras[j].reduce((y, e) => Math.min(y, e.plafond(x, z, pieds)), n.y + n.salle);
  }

  /** Garde p dans la salle : l'octogone, ou sur la salle de contrôle la plus proche des zones de balcon. */
  function enclore(p, j, d, marge) {
    let x = p.x, z = p.z;
    NORMALE.forEach(([nx, nz], k) => { const s = nx * x + nz * z - (d[k] - marge); if (s > 0) { x -= s * nx; z -= s * nz; } });
    if (j === balcons && (x !== p.x || z !== p.z)) {
      let loin = Math.hypot(x - p.x, z - p.z);
      for (const o of ZONES) {
        const u = clamp(p.x * o.tx + p.z * o.tz, o.u0, o.u1), v = clamp(p.x * o.nx + p.z * o.nz, o.d0, o.d1);
        const cx = o.tx * u + o.nx * v, cz = o.tz * u + o.nz * v, l = Math.hypot(cx - p.x, cz - p.z);
        if (l < loin) { loin = l; x = cx; z = cz; }
      }
    }
    p.x = x; p.z = z;
  }

  /** Repousse un point (x, z) hors de tout ce qui est plein à la hauteur des pieds. */
  function pousser(p, pieds) {
    let dx = p.x - NOYAU.x, dz = p.z - NOYAU.z, rc = Math.hypot(dx, dz) || 1e-6;
    // paroi de la gaine
    const dedans = 2.2 - RAYON, dehors = NOYAU.rMin + RAYON;
    if (rc > dedans && rc < dehors) {
      if (porteOuverte(pieds) && dz > 0 && Math.abs(dx) < NOYAU.porteCab) dx = clamp(dx, -(NOYAU.porteCab - RAYON), NOYAU.porteCab - RAYON);
      else { const k = (rc < 2.4 ? dedans : dehors) / rc; dx *= k; dz *= k; }
      rc = Math.hypot(dx, dz);
    }
    // mur de l'escalier, percé d'une porte à chaque niveau
    const a = NOYAU.rEsc - RAYON, b = NOYAU.rMur + RAYON + 0.06;   // 6 cm pour les cadres plaqués dehors
    if (rc > a && rc < b) {
      if (palierA(pieds) && dz > 0 && Math.abs(dx) < NOYAU.porte) dx = clamp(dx, -(NOYAU.porte - RAYON), NOYAU.porte - RAYON);
      else { const k = (rc < (NOYAU.rEsc + NOYAU.rMur) / 2 ? a : b) / rc; dx *= k; dz *= k; }
      rc = Math.hypot(dx, dz);
    }
    // les deux bouts de l'escalier : sous la première volée et au bord du dernier palier
    if (rc > NOYAU.rCage + 0.2 && rc < NOYAU.rEsc) {
      const psi = psiDe(dx, dz), m = RAYON / rc; let n = psi;
      if (pieds < BASE + 0.6 && (psi > Math.PI || psi < m)) n = m;
      if (pieds > HAUT - 0.6 && psi > 2 * DEMI - m && psi < Math.PI) n = 2 * DEMI - m;
      if (n !== psi) { dx = rc * Math.sin(n - DEMI); dz = rc * Math.cos(n - DEMI); }
    }
    p.x = NOYAU.x + dx; p.z = NOYAU.z + dz;
    if (rc < NOYAU.rMur) return;
    const j = niveauA(pieds), d = distances(NIVEAUX[j].ap), marge = recul(j) + RAYON;
    // un meuble près d'un mur : repoussé par l'un on peut entrer dans l'autre, on alterne donc quelques fois
    for (let tour = 0; tour < 5; tour++) {
      for (const o of obstacles[j]) {
        if (pieds >= o.y1 - 0.05) continue;
        if (o.r !== undefined) {
          const ex = p.x - o.x, ez = p.z - o.z, l = Math.hypot(ex, ez), min = o.r + RAYON;
          if (l < min) { p.x = o.x + (l > 1e-6 ? ex / l : 1) * min; p.z = o.z + (l > 1e-6 ? ez / l : 0) * min; }
        } else {
          const c = Math.cos(o.a), s = Math.sin(o.a), ex = p.x - o.x, ez = p.z - o.z;
          let u = ex * c + ez * s, v = -ex * s + ez * c;
          const cu = clamp(u, -o.hx, o.hx), cv = clamp(v, -o.hz, o.hz), l = Math.hypot(u - cu, v - cv);
          if (l >= RAYON) continue;
          if (l > 1e-6) { u = cu + (u - cu) / l * RAYON; v = cv + (v - cv) / l * RAYON; }
          else if (o.hx - Math.abs(u) < o.hz - Math.abs(v)) u = Math.sign(u || 1) * (o.hx + RAYON); else v = Math.sign(v || 1) * (o.hz + RAYON);
          p.x = o.x + u * c - v * s; p.z = o.z + u * s + v * c;
        }
      }
      // les murs en dernier : le noyau, puis la façade
      const ex = p.x - NOYAU.x, ez = p.z - NOYAU.z, l = Math.hypot(ex, ez);
      if (l < b && !(palierA(pieds) && ez > 0 && Math.abs(ex) < NOYAU.porte)) { p.x = NOYAU.x + ex / l * b; p.z = NOYAU.z + ez / l * b; }
      enclore(p, j, d, marge);
    }
    for (const e of extras[j]) e.pousser(p, pieds);
  }

  /** Vrai si la caméra ne doit pas aller là ; `pieds` est la hauteur du personnage. */
  function plein(q, pieds) {
    const dx = q.x - NOYAU.x, dz = q.z - NOYAU.z, rc = Math.hypot(dx, dz), face = dz > 0 && Math.abs(dx) < NOYAU.porteCab;
    const dansCab = q.y > cab.y + 0.15 && q.y < cab.y + 2.75;
    if (rc < 2.0) return !dansCab;
    if (rc < NOYAU.rMin + 0.15) return !(porteOuverte(cab.y) && face && dansCab);
    if (rc < NOYAU.rEsc - 0.15) {
      for (const c of hauteurs(psiDe(dx, dz))) if (q.y > c - 0.6 && q.y < c + 0.15) return true;
      return q.y < BASE + 0.15 || q.y > SOMMET - 0.2;
    }
    if (rc < NOYAU.rMur + 0.15) { const n = palierA(pieds); return !(n && dz > 0 && Math.abs(dx) < NOYAU.porte - 0.15 && q.y > n.y + 0.15 && q.y < n.y + 3.25); }
    const j = niveauA(pieds), n = NIVEAUX[j];
    if (q.y < n.y + 0.2 || q.y > n.y + n.salle - 0.2) return true;
    const d = distances(n.ap);
    const bord = j === NIVEAUX.length - 1 ? 0.2 : EP + 0.25;
    if (NORMALE.some(([nx, nz], k) => nx * q.x + nz * q.z > d[k] - bord) && !(j === balcons && auBalcon(q, n.y))) return true;
    if (toits[j].some(f => f(q)) || extras[j].some(e => e.plein(q, pieds))) return true;
    // sous une marche ou un plancher (escalier de la galerie) : la caméra n'y entre pas
    if (disques[j].some(s => q.y < s.y + 0.15 && Math.hypot(q.x - s.x, q.z - s.z) < s.r)) return true;
    return obstacles[j].some(o => {
      if (q.y > o.y1 || o.bas) return false;
      if (o.r !== undefined) return Math.hypot(q.x - o.x, q.z - o.z) < o.r + 0.15;
      const c = Math.cos(o.a), s = Math.sin(o.a), ex = q.x - o.x, ez = q.z - o.z;
      return Math.abs(ex * c + ez * s) < o.hx + 0.15 && Math.abs(-ex * s + ez * c) < o.hz + 0.15;
    });
  }

  /** La caméra peut passer par la baie, et flotter à l'air libre au droit d'un balcon. */
  function auBalcon(q, y) {
    return BALCONS.some(b => {
      const [nx, nz] = NORMALE[b.face], u = q.x * nz - q.z * nx - b.u, v = q.x * nx + q.z * nz - distances(b.ap)[b.face];
      if (v > 0.25) return v < 9 && Math.abs(u) < b.large / 2 + 3 && q.y < y + b.haut + 1 && (v > 1.5 || Math.abs(u) < b.large / 2);
      return v > -EP - 2 && Math.abs(u) < b.w / 2 - 0.15 && q.y < y + b.haut - 0.4;
    });
  }

  /** Fait avancer l'ascenseur ; renvoie le déplacement vertical de la cabine pendant ce pas. */
  function ascenseur(dt, joueur) {
    // les portes suivent la physique (et non l'image) : leurs collisions restent justes quand rien n'est dessiné
    if (joueur) for (const porte of portes) porte.avancer(dt, joueur);
    const but = NIVEAUX[cab.niveau].y, d = but - cab.y;
    const rc = joueur ? Math.hypot(joueur.x - NOYAU.x, joueur.z - NOYAU.z) : 99;
    const enTravers = rc > 2.2 - RAYON - 0.05 && rc < NOYAU.rMin + RAYON - 0.05 && Math.abs(joueur.y - cab.y) < 0.8;
    if (Math.abs(d) < 1e-4) { cab.porte = Math.min(1, cab.porte + dt / 0.7); return 0; }
    if (cab.porte > 0) { cab.porte = clamp(cab.porte + (enTravers ? dt : -dt) / 0.7, 0, 1); return 0; }   // la porte attend qu'on soit passé
    cab.v = Math.min(cab.v + 7 * dt, Math.sqrt(2 * 7 * Math.abs(d)) + 0.3, 16);
    const pas = Math.sign(d) * Math.min(cab.v * dt, Math.abs(d));
    cab.y += pas;
    if (Math.abs(but - cab.y) < 1e-4) { cab.y = but; cab.v = 0; }
    return pas;
  }

  return {
    cab, obstacles, disques, portes, toits, sol, plafond, pousser, plein, ascenseur,
    /**
     * Ajoute à UN niveau un objet de même interface (sol, plafond, pousser, plein), par exemple l'anneau.
     * sol renvoie -Infinity et plafond Infinity là où il n'y a rien ; les autres étages ne le voient pas.
     */
    brancher(id, objet) { extras[indice(id)].push(objet); },
    appeler(j) { cab.niveau = clamp(j, 0, NIVEAUX.length - 1); },
    dansCabine: p => Math.hypot(p.x - NOYAU.x, p.z - NOYAU.z) < 2.2 && Math.abs(p.y - cab.y) < 1.0,
    devantPorte: p => { const dz = p.z - NOYAU.z, dx = p.x - NOYAU.x, rc = Math.hypot(dx, dz); return rc >= 2.2 && rc < NOYAU.rMur + 0.5 && dz > 0 && Math.abs(dx) < 2 && palierA(p.y); },
  };
}
