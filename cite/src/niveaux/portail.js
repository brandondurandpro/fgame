// La salle de l'anneau : volontairement vide. Dalle sombre, lignes de guidage vers l'emplacement de l'anneau,
// quatre bornes et de fines fentes dans les murs. L'anneau (cite/src/mondes/) apporte son estrade et son pupitre.
// decorer({ lot, monde, M, j, n, y, h }) : voir les autres niveaux.
import * as THREE from 'three';
import { EP, NOYAU, pan } from '../tour.js';

// où poser l'anneau : creerAnneau({ position: new THREE.Vector3(x, y, z), cap, rayon }) ; y est le sol de la salle
export const ANNEAU = { x: 0, y: 59, z: 13.5, cap: Math.PI, rayon: 4 };

const TAU = Math.PI * 2;
const boite = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);

export function decorer({ lot, monde, M, j, n, y, h }) {
  const { x, z } = ANNEAU, plat = (r0, r1, mat, alt = 0.006) => lot.add(mat, new THREE.RingGeometry(r0, r1, 128).rotateX(-Math.PI / 2).translate(x, y + alt, z));
  // l'aire réservée (rayon 6,6 m) : deux cercles et douze repères
  plat(6.6, 6.72, M.ambre); plat(7.1, 7.16, M.laiton);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; lot.add(M.laiton, boite(0.08, 0.008, 1.1, x + Math.sin(a) * 7.9, y + 0.006, z + Math.cos(a) * 7.9, a)); }
  // deux lignes depuis la porte du noyau
  const depart = NOYAU.z + NOYAU.rMur + 0.3, fin = z - 7.2;
  for (const s of [-1, 1]) lot.add(M.ambre, boite(0.05, 0.01, fin - depart, s * 1.25, y + 0.008, (depart + fin) / 2));
  // quatre bornes, loin de l'estrade
  for (const [bx, bz] of [[-12, 3], [12, 3], [-12, 23], [12, 23]]) {
    lot.add(M.bronze, boite(0.9, 3.4, 0.9, bx, y + 1.7, bz, Math.PI / 4));
    lot.add(M.ambre, new THREE.OctahedronGeometry(0.28).scale(1, 1.8, 1).translate(bx, y + 4.1, bz));
    lot.add(M.laiton, new THREE.TorusGeometry(0.72, 0.05, 6, 32).rotateX(Math.PI / 2).translate(bx, y + 3.45, bz));
    monde.obstacles[j].push({ x: bx, z: bz, r: 0.7, y1: y + 4.6 });
  }
  // fentes verticales dans les murs : le seul ornement
  for (let k = 0; k < 8; k++) {
    const f = pan(k, n.ap, EP), um = (f.u0 + f.u1) / 2, ry = Math.atan2(f.nx, f.nz), L = f.u1 - f.u0;
    for (const du of [-0.28, 0, 0.28]) {
      const q = f.point(um + du * L, y + n.salle / 2, 0.06);
      lot.add(M.noir, boite(0.7, n.salle - 1.6, 0.1, q.x, q.y, q.z, ry));
      const r = f.point(um + du * L, y + n.salle / 2, 0.13);
      lot.add(M.ambre, boite(0.07, n.salle - 2.4, 0.04, r.x, r.y, r.z, ry));
    }
  }
}
