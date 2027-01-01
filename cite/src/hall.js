// Le hall d'accueil : colonne de cristal sous son anneau, tubes d'ambre, résilles rétroéclairées, grilles inclinées,
// piliers à bagues, garde-corps découpés. Motifs d'inspiration marine, propres à Néréide.
import * as THREE from 'three';
import { EP, NOYAU, pan, VITRAUX } from './tour.js';

const TAU = Math.PI * 2;
const boite = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cyl = (r0, r1, h, x, y, z, n = 24) => new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y + h / 2, z);
const anneau = (r, e, x, y, z, n = 40) => new THREE.TorusGeometry(r, e, 8, n).rotateX(Math.PI / 2).translate(x, y, z);

export function pilier(lot, monde, j, M, x, z, y, h, r) {
  lot.add(M.bronze, boite(r * 2.5, 0.35, r * 2.5, x, y + 0.17, z, Math.PI / 4));
  lot.add(M.mur, cyl(r * 0.78, r * 0.78, h, x, y, z, 12), 3);
  for (const a of [0.6, 1.0, 2.6, 2.85, 5.2, h - 2.4, h - 0.9]) if (a < h) { lot.add(M.laiton, cyl(r, r, 0.16, x, y + a, z)); lot.add(M.noir, cyl(r * 0.9, r * 0.9, 0.12, x, y + a + 0.16, z)); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; lot.add(M.ambre, boite(0.07, 1.9, 0.07, x + Math.sin(a) * r * 0.8, y + 3.9, z + Math.cos(a) * r * 0.8, a)); }
  lot.add(M.bronze, cyl(r * 1.5, r * 0.8, 0.9, x, y + h - 0.9, z, 12));
  monde.obstacles[j].push({ x, z, r: r * 1.6, y1: y + h });   // le socle carré déborde du fût
}

// plaque de garde-corps percée de gouttes et de hublots
const plaque = (() => {
  const s = new THREE.Shape(); s.moveTo(-0.46, 0.1); s.lineTo(0.46, 0.1); s.lineTo(0.46, 0.92); s.lineTo(-0.46, 0.92); s.closePath();
  const goutte = (x, y, k) => { const p = new THREE.Path(); p.moveTo(x, y + 0.3 * k); p.quadraticCurveTo(x + 0.17 * k, y + 0.02 * k, x + 0.11 * k, y - 0.1 * k); p.quadraticCurveTo(x, y - 0.22 * k, x - 0.11 * k, y - 0.1 * k); p.quadraticCurveTo(x - 0.17 * k, y + 0.02 * k, x, y + 0.3 * k); s.holes.push(p); };
  goutte(0, 0.5, 1.15); goutte(-0.27, 0.36, 0.7); goutte(0.27, 0.36, 0.7);
  for (const x of [-0.29, 0.29]) { const p = new THREE.Path(); p.absarc(x, 0.7, 0.09, 0, TAU, true); s.holes.push(p); }
  return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.025);
})();

export function gardeCorps(lot, monde, j, M, a, b, y) {
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), n = Math.max(1, Math.round(L)), w = L / n;
  for (let i = 0; i <= n; i++) { const x = a.x + dx * i / n, z = a.z + dz * i / n; lot.add(M.laiton, boite(0.09, 1.08, 0.12, x, y + 0.54, z, ry)); lot.add(M.laiton, new THREE.SphereGeometry(0.07, 10, 8).translate(x, y + 1.17, z)); }
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; lot.add(M.bronze, plaque.clone().scale(w, 1, 1).rotateY(ry).translate(a.x + dx * t, y, a.z + dz * t)); }
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
  lot.add(M.bois, new THREE.CylinderGeometry(0.062, 0.062, L, 10).rotateZ(Math.PI / 2).rotateY(ry).translate(mx, y + 1.08, mz));
  monde.obstacles[j].push({ x: mx, z: mz, hx: L / 2, hz: 0.09, a: Math.atan2(dz, dx), y1: y + 1.5, bas: true });
}

/** Panneau ajouré dans son cadre de laiton, tourné vers ry. */
function resille(lot, M, x, y, z, ry, w, h) {
  const n = [Math.sin(ry), Math.cos(ry)], t = [n[1], -n[0]], au = (u, alt, p) => [x + t[0] * u + n[0] * p, alt, z + t[1] * u + n[1] * p];
  const g = new THREE.PlaneGeometry(w, h).rotateY(ry).translate(...au(0, y + h / 2, 0.06)); lot.add(M.ajoure, g);
  for (const s of [-1, 1]) lot.add(M.laiton, boite(0.14, h + 0.28, 0.18, ...au(s * (w / 2 + 0.07), y + h / 2, 0.06), ry));
  for (const alt of [y - 0.07, y + h + 0.07]) lot.add(M.laiton, boite(w + 0.28, 0.14, 0.18, ...au(0, alt, 0.06), ry));
  lot.add(M.bronze, boite(w + 0.5, h + 0.5, 0.08, ...au(0, y + h / 2, -0.02), ry));
  for (let i = -2; i <= 2; i++) lot.add(M.blanc, new THREE.SphereGeometry(0.05, 8, 6).translate(...au(i * w / 6, y + h + 0.32, 0.12)));
}

/** Grille lumineuse inclinée au pied d'un mur : `ry` regarde vers la salle, (x, z) est au ras du mur. */
function grilleInclinee(lot, M, x, y, z, ry, w) {
  const local = g => g.rotateY(ry).translate(x, y, z), n = Math.max(1, Math.round(w / 2.2)), pas = w / n;
  for (let i = 0; i < n; i++) {
    const u = -w / 2 + (i + 0.5) * pas;
    lot.add(M.grille, local(new THREE.PlaneGeometry(pas - 0.22, 0.88).rotateX(-0.68).translate(u, 0.4, 0.33)));
  }
  for (let i = 0; i <= n; i++) lot.add(M.bronze, local(new THREE.BoxGeometry(0.2, 0.16, 1.0).rotateX(0.89).translate(-w / 2 + i * pas, 0.41, 0.33)));
  lot.add(M.laiton, local(new THREE.BoxGeometry(w, 0.1, 0.16).translate(0, 0.76, 0.06)));
  lot.add(M.laiton, local(new THREE.BoxGeometry(w, 0.09, 0.14).translate(0, 0.05, 0.66)));
}

export function decorerHall(lot, monde, M, y, n) {
  const obstacles = monde.obstacles[0], cx = 0, cz = 6;
  // --- le socle et la colonne de cristal ---
  lot.add(M.bronze, cyl(2.3, 2.4, 0.18, cx, y, cz, 48)); lot.add(M.dalles, cyl(1.7, 1.75, 0.18, cx, y + 0.18, cz, 48), 4);
  lot.add(M.ambre, anneau(2.32, 0.025, cx, y + 0.1, cz, 64)); lot.add(M.laiton, anneau(1.7, 0.035, cx, y + 0.37, cz, 64));
  monde.disques[0].push({ x: cx, z: cz, r: 2.35, y: y + 0.18 }, { x: cx, z: cz, r: 1.72, y: y + 0.36 });
  lot.add(M.laiton, cyl(0.98, 1.12, 0.32, cx, y + 0.36, cz));
  const futs = new THREE.CylinderGeometry(0.8, 0.8, 4.7, 40, 1, true), uv = futs.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 1.9);
  lot.add(M.cristal, futs.translate(cx, y + 0.68 + 2.35, cz));
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; lot.add(M.laiton, boite(0.08, 4.7, 0.11, cx + Math.sin(a) * 0.84, y + 3.03, cz + Math.cos(a) * 0.84, a)); }
  for (const h of [0.72, 2.1, 3.9, 5.36]) lot.add(M.laiton, anneau(0.86, 0.07, cx, y + h, cz));
  lot.add(M.laiton, cyl(1.08, 0.92, 0.34, cx, y + 5.38, cz)); lot.add(M.bronze, cyl(0.4, 0.75, 0.6, cx, y + 5.72, cz)); lot.add(M.laiton, cyl(0.12, 0.12, 3.7, cx, y + 6.3, cz, 10));
  obstacles.push({ x: cx, z: cz, r: 1.12, y1: y + 6 });
  // l'anneau ouvragé : deux cercles, coquilles rayonnantes et perles de lumière
  lot.add(M.bronze, anneau(2.55, 0.2, cx, y + 6.5, cz, 72)); lot.add(M.laiton, anneau(2.55, 0.06, cx, y + 6.75, cz, 72)); lot.add(M.laiton, anneau(1.85, 0.08, cx, y + 6.35, cz, 64));
  lot.add(M.ambre, anneau(2.2, 0.03, cx, y + 6.32, cz, 64));
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * TAU, s = Math.sin(a), c = Math.cos(a), au = r => [cx + s * r, cz + c * r];
    const [x1, z1] = au(2.85); lot.add(M.laiton, new THREE.ConeGeometry(0.17, i % 2 ? 0.5 : 0.85, 4).rotateX(Math.PI / 2).rotateY(a).translate(x1, y + 6.5, z1));
    const [x2, z2] = au(2.2); lot.add(M.bronze, boite(0.07, 0.1, 0.72, x2, y + 6.42, z2, a));
    if (i % 2 === 0) { const [x3, z3] = au(2.55); lot.add(M.blanc, new THREE.SphereGeometry(0.09, 10, 8).translate(x3, y + 6.24, z3)); }
  }
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; lot.add(M.laiton, cyl(0.05, 0.05, n.salle - 6.5, cx + Math.sin(a) * 2.55, y + 6.5, cz + Math.cos(a) * 2.55, 8)); }
  // incrustations au sol
  for (const r of [3.3, 3.55, 6.2]) lot.add(M.laiton, new THREE.RingGeometry(r, r + 0.07, 96).rotateX(-Math.PI / 2).translate(cx, y + 0.006, cz));
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; lot.add(M.laiton, boite(0.05, 0.004, 2.5, cx + Math.sin(a) * 4.85, y + 0.006, cz + Math.cos(a) * 4.85, a)); }

  // --- les tubes d'ambre segmentés ---
  for (const [x, z, h] of [[-6.4, -0.6, 7.6], [6.4, -0.6, 7.6], [-8.1, -2.4, 6.2], [8.1, -2.4, 6.2]]) {
    const t = new THREE.CylinderGeometry(0.36, 0.36, h, 24, 1, true), u = t.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2, u.getY(i) * h / 4);
    lot.add(M.tube, t.translate(x, y + 0.5 + h / 2, z));
    lot.add(M.bronze, cyl(0.52, 0.62, 0.5, x, y, z)); lot.add(M.bronze, cyl(0.58, 0.44, 0.45, x, y + 0.5 + h, z));
    for (let a = 1.35; a < h; a += 1.15) { lot.add(M.noir, cyl(0.43, 0.43, 0.2, x, y + a, z)); lot.add(M.laiton, anneau(0.44, 0.022, x, y + a + 0.2, z, 24)); }
    lot.add(M.laiton, cyl(0.07, 0.07, Math.max(0.05, n.salle - h - 0.9), x, y + 0.9 + h, z, 8));
    obstacles.push({ x, z, r: 0.62, y1: y + h + 1 });
  }

  // --- le fond : le noyau et deux écrans à résilles ---
  const zm = -8;
  for (const s of [-1, 1]) {
    const x0 = 5.5, x1 = 13.4, mx = s * (x0 + x1) / 2;   // rien ne doit entrer dans la cage d'escalier
    lot.add(M.mur, boite(x1 - x0, 6.4, 0.4, mx, y + 3.2, zm), 6);
    for (const x of [6.4, 9.2, 12.0]) resille(lot, M, s * x, y + 1.15, zm + 0.2, 0, 1.9, 4.2);
    for (const x of [x0 + 0.1, 7.8, 10.6, x1]) { lot.add(M.bronze, boite(0.42, 6.8, 0.62, s * x, y + 3.4, zm + 0.1)); for (const a of [0.9, 3.3, 5.7]) lot.add(M.laiton, boite(0.56, 0.14, 0.76, s * x, y + a, zm + 0.1)); lot.add(M.ambre, boite(0.06, 1.5, 0.06, s * x, y + 4.3, zm + 0.43)); }
    lot.add(M.bronze, boite(x1 - x0 + 0.5, 0.45, 0.85, mx, y + 6.6, zm)); lot.add(M.ambre, boite(x1 - x0, 0.07, 0.07, mx, y + 6.3, zm + 0.42));
    grilleInclinee(lot, M, mx, y, zm + 0.2, 0, x1 - x0 - 0.3);
    obstacles.push({ x: mx, z: zm + 0.35, hx: (x1 - x0) / 2 + 0.25, hz: 0.65, a: 0, y1: y + 7 });
  }
  // résilles posées sur la courbe du noyau, de part et d'autre de la porte
  for (const s of [-1, 1]) for (const a of [0.44, 0.74]) {
    const r = NOYAU.rMur + 0.02;
    resille(lot, M, NOYAU.x + Math.sin(s * a) * r, y + 1.15, NOYAU.z + Math.cos(s * a) * r, s * a, 1.35, 4.2);
  }
  for (const s of [-1, 1]) {
    const x = s * 1.75, z = NOYAU.z + NOYAU.rMur + 0.12;
    lot.add(M.bronze, boite(0.5, 4.6, 0.5, x, y + 2.3, z - 0.1)); lot.add(M.tube, cyl(0.12, 0.12, 3.2, x, y + 0.7, z + 0.2, 12));
    for (const a of [0.6, 2.3, 4.0]) lot.add(M.laiton, cyl(0.22, 0.22, 0.14, x, y + a, z + 0.2, 16));
    obstacles.push({ x, z: z + 0.05, r: 0.3, y1: y + 5 });
  }
  lot.add(M.laiton, new THREE.TorusGeometry(1.75, 0.13, 8, 32, Math.PI).translate(0, y + 4.6, NOYAU.z + NOYAU.rMur + 0.2));
  lot.add(M.ambre, new THREE.TorusGeometry(1.5, 0.04, 6, 32, Math.PI).translate(0, y + 4.6, NOYAU.z + NOYAU.rMur + 0.22));

  // --- grilles au pied des murs du tour (sauf derrière l'ascenseur et sous les vitraux) ---
  for (let k = 0; k < 8; k++) {
    const f = pan(k, n.ap, EP), ry = Math.atan2(-f.nx, -f.nz), um = (f.u0 + f.u1) / 2, p = f.point(um, y, 0.02), L = f.u1 - f.u0 - 2.4;
    grilleInclinee(lot, M, p.x, y, p.z, ry, L);
    if (!VITRAUX.some(v => v.niveau === 0 && v.face === k)) for (const du of [-0.3, 0, 0.3]) { const q = f.point(um + du * L, y, 0.08); resille(lot, M, q.x, y + 1.5, q.z, ry, 2.2, 5); }
  }

  // --- piliers à bagues : deux au premier plan, six autour ---
  for (const s of [-1, 1]) pilier(lot, monde, 0, M, s * 6.2, 14, y, n.salle, 0.68);
  for (const [x, z] of [[-17, 10], [17, 10], [-18, -5], [18, -5], [-9, -20], [9, -20]]) pilier(lot, monde, 0, M, x, z, y, n.salle, 0.8);

  // --- garde-corps découpés, au premier plan et sur les côtés ---
  const P = (x, z) => new THREE.Vector3(x, y, z);
  for (const s of [-1, 1]) {
    gardeCorps(lot, monde, 0, M, P(s * 2.9, 14), P(s * 5.45, 14), y);
    gardeCorps(lot, monde, 0, M, P(s * 6.95, 14), P(s * 12.5, 14), y);
    gardeCorps(lot, monde, 0, M, P(s * 11.5, 10.5), P(s * 11.5, 1.5), y);
  }

  // --- la petite table ronde sur un pied, et deux pupitres ---
  const tx = 3.9, tz = 10.3;
  lot.add(M.noir, cyl(0.36, 0.42, 0.06, tx, y, tz)); lot.add(M.laiton, cyl(0.06, 0.09, 0.86, tx, y + 0.06, tz, 12));
  lot.add(M.bois, cyl(0.68, 0.68, 0.07, tx, y + 0.9, tz, 40)); lot.add(M.laiton, anneau(0.68, 0.025, tx, y + 0.94, tz));
  lot.add(M.laiton, cyl(0.1, 0.13, 0.08, tx - 0.2, y + 0.97, tz + 0.1, 12)); lot.add(M.eau, new THREE.OctahedronGeometry(0.14).scale(1, 1.6, 1).translate(tx - 0.2, y + 1.24, tz + 0.1));
  lot.add(M.bronze, boite(0.42, 0.04, 0.3, tx + 0.18, y + 0.99, tz - 0.12, 0.5)); lot.add(M.eau, boite(0.34, 0.01, 0.22, tx + 0.18, y + 1.015, tz - 0.12, 0.5));
  obstacles.push({ x: tx, z: tz, r: 0.7, y1: y + 1.4, bas: true });
  for (const s of [-1, 1]) {
    const x = s * 9.4, z = 5, ry = -s * 1.1;
    lot.add(M.bronze, boite(2.2, 0.95, 0.8, x, y + 0.48, z, ry));
    lot.add(M.laiton, new THREE.BoxGeometry(2.3, 0.07, 0.86).rotateX(0.24).rotateY(ry).translate(x, y + 1.04, z));
    for (let i = -4; i <= 4; i++) lot.add(i % 3 ? M.ambre : M.eau, new THREE.BoxGeometry(0.13, 0.035, 0.1).translate(i * 0.22, 0.05, (i % 2) * 0.13).rotateX(0.24).rotateY(ry).translate(x, y + 1.04, z));
    obstacles.push({ x, z, hx: 1.15, hz: 0.43, a: -ry, y1: y + 1.4, bas: true });
  }

  // --- au plafond : caisson central et rayons de lumière ---
  const h = y + n.salle;
  for (const r of [3.4, 7.5]) { lot.add(M.bronze, anneau(r, 0.24, cx, h - 0.15, cz, 72)); lot.add(M.ambre, anneau(r - 0.3, 0.035, cx, h - 0.22, cz, 72)); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; lot.add(M.bronze, boite(0.3, 0.3, 4, cx + Math.sin(a) * 5.4, h - 0.15, cz + Math.cos(a) * 5.4, a)); lot.add(M.ambre, boite(0.05, 0.03, 3.4, cx + Math.sin(a) * 5.4, h - 0.31, cz + Math.cos(a) * 5.4, a)); }
}
