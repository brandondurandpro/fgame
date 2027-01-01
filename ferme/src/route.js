// La route de la ferme à la ville : le sol entre la cour et les rues, le terrain d'ensemble et les bords que le pick-up ne franchit pas.
import { clamp, lerp, doux } from './calcul.js';
import { relief, colline, enVille, axe, ROUTE, PASSAGE, VILLE, DEMI } from './relief.js';
import { creerSol } from './terrain.js';

/** Bande de sol entre la grille de la cour (x = DEMI) et celle de la ville : cousue à la hauteur affichée de chacune. */
export function creerPassage(T, N, sol, solV) {
  const { x0, x1, z0, z1 } = PASSAGE, ax = Float32Array.from({ length: 31 }, (_, i) => lerp(x0, x1, i / 30));
  // les lignes de la cour, pour que les deux bords se touchent, et d'autres plus serrées le long de la chaussée
  const az = Float32Array.from([...new Set([...axe(N), ...Array.from({ length: 61 }, (_, i) => -57 + i * 0.5), z0, z1])].filter(z => z >= z0 && z <= z1).sort((a, b) => a - b));
  const d = new Float32Array(ax.length * az.length * 5);
  az.forEach((z, j) => ax.forEach((x, i) => { const k = (j * ax.length + i) * 5; d.set(relief(x, z), k); d[k] = lerp(sol.userData.hauteur(x0, z), d[k], doux(x0, x0 + 6, x)); if (solV && enVille(x1 + 0.01, z)) d[k] = lerp(d[k], solV.userData.hauteur(x1 + 0.01, z), doux(x1 - 10, x1, x)); }));
  const o = creerSol(T, { ax, az, d, passage: true }, sol.userData.uni); o.material.dispose(); o.material = sol.material; o.name = 'passage'; return o;
}

/** Hauteur et nature du sol partout : la ville, la cour, le passage entre les deux, et les collines autour. */
export function terrainEnsemble(sol, passage, solV) {
  const { x0, x1, z0, z1 } = PASSAGE, qui = (x, z) => solV && enVille(x, z) ? solV : Math.abs(x) <= DEMI && Math.abs(z) <= DEMI ? sol : x > x0 && x <= x1 && z >= z0 && z <= z1 ? passage : null;
  const hauteur = (x, z) => { const s = qui(x, z); return s ? s.userData.hauteur(x, z) : colline(x, z); };
  /* brut reste le sol intact quand main.js ajoute les trous à hauteur ; qui : la grille affichée en ce point */
  return { hauteur, brut: hauteur, qui, nature: (x, z) => (qui(x, z) || sol).userData.nature(x, z) };
}

// Le pick-up reste dans la cour, sur la route ou dans les rues.
const DISQUE = 172, DEMIE = 18, RUES = { x0: VILLE.x + VILLE.u0, x1: VILLE.x + VILLE.u1 - 6, z0: VILLE.z + VILLE.v0 + 6, z1: VILLE.z + VILLE.v1 - 6 };
/** Ramène p (x, z, vx, vz) dans la zone roulante la plus proche et ne lui retire que la vitesse qui l'en éloigne. */
export function borner(p) {
  const { x, z } = p, loin = Math.hypot(x, z); if (loin <= DISQUE || (x >= RUES.x0 && x <= RUES.x1 && z >= RUES.z0 && z <= RUES.z1)) return;
  let m = 1e9, qx = 0, qz = 0; for (let i = 0; i < ROUTE.length - 1; i++) { const [ax, az] = ROUTE[i], dx = ROUTE[i + 1][0] - ax, dz = ROUTE[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < m) { m = d; qx = ax + dx * t; qz = az + dz * t; } }
  if (m <= DEMIE) return;
  const [cx, cz] = [[x * DISQUE / loin, z * DISQUE / loin], [qx + (x - qx) * DEMIE / m, qz + (z - qz) * DEMIE / m], [clamp(x, RUES.x0, RUES.x1), clamp(z, RUES.z0, RUES.z1)]].sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0];
  const l = Math.hypot(x - cx, z - cz) || 1, nx = (x - cx) / l, nz = (z - cz) / l, v = p.vx * nx + p.vz * nz; p.x = cx; p.z = cz; if (v > 0) { p.vx -= nx * v; p.vz -= nz * v; }
}
