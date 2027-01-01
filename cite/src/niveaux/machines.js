// La salle des machines : le cœur à marée (réacteur à anneaux), deux turbines, le banc de pistons, les chaudières,
// le mur des cadrans, la coursive suspendue et le pont roulant.
// decorer({ lot, monde, M, j, n, y, h, groupe, q }) : lot.add(matiere, geometrie, tuile) ; monde.obstacles[j] / monde.disques[j] ;
// y = sol, h = plafond ; peut renvoyer une fonction (secondes, position) appelée tant que le niveau est affiché.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EP, NOYAU, pan, polygone } from '../tour.js';
import { rng } from '../../../src/util.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z), HAUT = V(0, 1, 0);
const boite = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cyl = (r0, r1, h, x = 0, y = 0, z = 0, n = 24, ouvert = false) => new THREE.CylinderGeometry(r0, r1, h, n, 1, ouvert).translate(x, y + h / 2, z);
const anneau = (r, e, x = 0, y = 0, z = 0, n = 40) => new THREE.TorusGeometry(r, e, 8, n).rotateX(Math.PI / 2).translate(x, y, z);
/** Retourne les faces : l'intérieur d'un tube ouvert. */
function envers(g) {
  const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; }
  const n = g.attributes.normal.array; for (let k = 0; k < n.length; k++) n[k] = -n[k];
  return g;
}
const fusion = l => mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g));

/** Barre de section carrée (ou ronde) tendue entre deux points. */
function tige(a, b, e, rond = 0) {
  const d = b.clone().sub(a), L = d.length();
  const g = rond ? new THREE.CylinderGeometry(e / 2, e / 2, L, rond) : new THREE.BoxGeometry(e, L, e);
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(HAUT, d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
/** Tracé à coudes arrondis passant par les points. */
function trace(pts, rc) {
  const c = new THREE.CurvePath(); let de = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], u = pts[i - 1].clone().sub(p), v = pts[i + 1].clone().sub(p);
    const a = p.clone().addScaledVector(u.clone().normalize(), Math.min(rc, u.length() * 0.45)), b = p.clone().addScaledVector(v.clone().normalize(), Math.min(rc, v.length() * 0.45));
    c.add(new THREE.LineCurve3(de, a)); c.add(new THREE.QuadraticBezierCurve3(a, p, b)); de = b;
  }
  c.add(new THREE.LineCurve3(de, pts.at(-1)));
  return c;
}
/** Conduite avec ses brides. */
function conduite(lot, mat, bride, pts, r, { coude = r * 4, pas = 4 } = {}) {
  const c = trace(pts, coude), L = c.getLength();
  lot.add(mat, new THREE.TubeGeometry(c, Math.max(8, Math.ceil(L / 0.45)), r, 12));
  const n = Math.max(1, Math.round(L / pas));
  for (let i = 0; i <= n; i++) {
    const e = r * 0.36 / L, t = Math.min(1 - e, Math.max(e, i / n)), p = c.getPointAt(t), d = c.getTangentAt(t);   // la bride reste en deçà du bout
    lot.add(bride, new THREE.CylinderGeometry(r * 1.35, r * 1.35, r * 0.7, 14).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(HAUT, d)).translate(p.x, p.y, p.z));
  }
}
const toile = (w, h, peindre) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; peindre(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
};

function matieres() {
  const r = rng(311);
  const uni = (color, roughness, metalness, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
  const image = (t, i, o = {}) => new THREE.MeshStandardMaterial({ color: 0x1c1108, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: i, roughness: 0.5, metalness: 0.5, ...o });
  return {
    cuivre: uni(0xa35c32, 0.34, 0.85), vert: uni(0x3f7262, 0.5, 0.7), rouge: uni(0x7c2416, 0.4, 0.5),
    // caillebotis : barreaux devant la lueur du sous-sol
    caillebotis: image(toile(128, 128, g => {
      const d = g.createRadialGradient(64, 64, 8, 64, 64, 90); d.addColorStop(0, '#d98a2c'); d.addColorStop(1, '#5a2a08'); g.fillStyle = d; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#120b05'; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 11, 128); for (let y = 0; y < 128; y += 64) g.fillRect(0, y, 128, 9);
    }), 0.85),
    // plasma : filaments montants
    plasma: image(toile(256, 256, g => {
      g.fillStyle = '#7a2a00'; g.fillRect(0, 0, 256, 256);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 90; i++) {
        const x = r() * 256, ph = r() * TAU, a = 3 + r() * 16, k = 1 + (r() * 3 | 0);
        g.strokeStyle = `rgba(${200 + r() * 55 | 0},${90 + r() * 110 | 0},${r() * 40 | 0},${0.12 + r() * 0.4})`; g.lineWidth = 1 + r() ** 3 * 9;
        for (const dx of [-256, 0, 256]) { g.beginPath(); for (let y = -8; y <= 264; y += 8) g.lineTo(x + dx + Math.sin(y / 256 * TAU * k + ph) * a, y); g.stroke(); }
      }
    }), 1.15, { color: 0x100500, roughness: 0.2, metalness: 0 }),
    cadran: image(toile(256, 256, g => {
      g.fillStyle = '#e9d3a4'; g.beginPath(); g.arc(128, 128, 128, 0, TAU); g.fill();
      g.strokeStyle = '#a3331c'; g.lineWidth = 16; g.beginPath(); g.arc(128, 128, 98, -0.35, 0.65); g.stroke();
      g.strokeStyle = '#2a1a0c';
      for (let i = 0; i <= 40; i++) { const a = Math.PI * 0.75 + i / 40 * Math.PI * 1.5, k = i % 5 ? 104 : 92; g.lineWidth = i % 5 ? 2 : 6; g.beginPath(); g.moveTo(128 + Math.cos(a) * k, 128 + Math.sin(a) * k); g.lineTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118); g.stroke(); }
      g.fillStyle = '#2a1a0c'; g.textAlign = 'center'; g.font = 'bold 24px Georgia, serif';
      for (let i = 0; i <= 8; i++) { const a = Math.PI * 0.75 + i / 8 * Math.PI * 1.5; g.fillText(String(i * 10), 128 + Math.cos(a) * 72, 136 + Math.sin(a) * 72); }
      g.font = '22px Georgia, serif'; g.fillText('MARÉE · bar', 128, 196);
    }), 0.55, { color: 0x2a1c10, roughness: 0.25, metalness: 0.1 }),
  };
}

export function decorer({ lot, monde, M, j, n, y, h, groupe }) {
  const P = matieres(), obstacles = monde.obstacles[j], r = rng(12);
  const bloc = (x, z, hx, hz, haut, a = 0, bas = false) => obstacles.push({ x, z, hx, hz, a, y1: y + haut, bas });
  const rond = (x, z, rayon, haut, bas = false) => obstacles.push({ x, z, r: rayon, y1: y + haut, bas });
  /** Repère du pan k, vu de la salle : u le long du mur (depuis son milieu), p vers l'intérieur. */
  const paroi = k => {
    const f = pan(k, n.ap, EP), um = (f.u0 + f.u1) / 2;
    return { ry: Math.atan2(-f.nx, -f.nz), L: f.u1 - f.u0, au: (u, alt, p) => f.point(um + u, alt, p) };
  };
  const mobile = (geo, mat, x = 0, alt = 0, z = 0, parent = groupe) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, alt, z); parent.add(m); return m; };
  const serie = (geo, mat, nb) => { const m = new THREE.InstancedMesh(geo, mat, nb); m.frustumCulled = false; groupe.add(m); return m; };

  // --- cadrans (faces fixes, aiguilles animées) et voyants qui clignotent ---
  const aiguilles = [], voyants = [];
  function cadran(x, alt, z, ry, R) {
    const nx = Math.sin(ry), nz = Math.cos(ry);
    lot.add(M.laiton, new THREE.TorusGeometry(R, R * 0.13, 8, 32).rotateY(ry).translate(x, alt, z));
    lot.add(M.bronze, new THREE.CylinderGeometry(R * 1.08, R * 1.08, 0.08, 24).rotateX(Math.PI / 2).rotateY(ry).translate(x - nx * 0.05, alt, z - nz * 0.05));
    lot.add(P.cadran, new THREE.CircleGeometry(R * 0.97, 32).rotateY(ry).translate(x + nx * 0.004, alt, z + nz * 0.004));
    lot.add(M.laiton, new THREE.SphereGeometry(R * 0.09, 10, 8).translate(x + nx * 0.06, alt, z + nz * 0.06));
    aiguilles.push({ pos: V(x + nx * 0.03, alt, z + nz * 0.03), ry, R, base: -2 + r() * 3, f: 0.3 + r() * 1.4, ph: r() * 9 });
  }
  const voyant = (x, alt, z, couleur, taille = 0.07) => voyants.push({ x, y: alt, z, couleur, taille, f: 0.4 + r() * 2.2, ph: r() * 9 });

  // =============================================================== le cœur à marée (réacteur), face à la porte du noyau
  const RZ = 9;
  for (const [x, z, w, d] of [[-9.75, RZ, 9.5, 1.5], [9.75, RZ, 9.5, 1.5], [0, 18.9, 1.5, 9.4]]) {
    lot.add(P.caillebotis, boite(w, 0.02, d, x, y + 0.012, z), 1.2);
    const le = w > d;
    for (const s of [-1, 1]) lot.add(M.laiton, boite(le ? w : 0.09, 0.05, le ? 0.09 : d, x + (le ? 0 : s * w / 2), y + 0.028, z + (le ? s * d / 2 : 0)));
  }
  lot.add(P.caillebotis, new THREE.RingGeometry(3.6, 5.0, 64).rotateX(-Math.PI / 2).translate(0, y + 0.016, RZ), 1.2);
  for (const R of [3.6, 5.0]) lot.add(M.laiton, anneau(R, 0.06, 0, y + 0.03, RZ, 72));
  // socle et tambour à hublots
  lot.add(M.bronze, cyl(3.3, 3.5, 0.45, 0, y, RZ, 40));
  lot.add(M.mur, cyl(2.95, 3.05, 1.15, 0, y + 0.45, RZ, 40, true), 3);
  lot.add(M.bronze, cyl(3.15, 3.05, 0.2, 0, y + 1.6, RZ, 40));
  for (const a of [0.5, 1.6, 1.8]) lot.add(M.laiton, anneau(a === 0.5 ? 3.08 : 3.12, 0.07, 0, y + a, RZ, 64));
  for (let i = 0; i < 16; i++) {
    const a = (i + 0.5) / 16 * TAU, s = Math.sin(a), c = Math.cos(a);
    lot.add(M.ajoure, new THREE.PlaneGeometry(0.8, 0.72).rotateY(a).translate(s * 3.06, y + 1.05, RZ + c * 3.06));
    lot.add(M.laiton, boite(0.12, 1.1, 0.14, Math.sin(a + TAU / 32) * 3.05, y + 1.02, RZ + Math.cos(a + TAU / 32) * 3.05, a + TAU / 32));
  }
  rond(0, RZ, 3.5, 7);
  // la colonne de plasma dans sa cage
  lot.add(M.bronze, cyl(1.75, 2.4, 0.5, 0, y + 1.8, RZ, 32)); lot.add(M.laiton, cyl(1.5, 1.75, 0.35, 0, y + 2.3, RZ, 32));
  const plasma = cyl(1.05, 1.05, 5, 0, y + 2.6, RZ, 40, true), uv = plasma.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 2);
  lot.add(P.plasma, plasma);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.13; lot.add(M.laiton, boite(0.07, 5, 0.09, Math.sin(a) * 1.1, y + 5.1, RZ + Math.cos(a) * 1.1, a)); }
  for (const a of [2.65, 3.9, 6.3, 7.55]) lot.add(M.laiton, anneau(1.14, 0.09, 0, y + a, RZ, 48));
  lot.add(M.bronze, cyl(1.25, 1.25, 0.24, 0, y + 4.96, RZ, 32, true));
  // huit membrures en cloche
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * TAU, au = (rr, alt) => V(Math.sin(a) * rr, y + alt, RZ + Math.cos(a) * rr);
    const c = new THREE.CatmullRomCurve3([au(2.8, 1.7), au(3.15, 3.2), au(3.25, 4.8), au(2.9, 6.5), au(2.15, 7.9), au(1.6, 8.5)]);
    lot.add(M.bronze, new THREE.TubeGeometry(c, 40, 0.2, 8));
    for (const t of [0.12, 0.45, 0.8]) { const p = c.getPointAt(t), d = c.getTangentAt(t); lot.add(M.laiton, new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(HAUT, d)).translate(p.x, p.y, p.z)); }
    const p = au(3.48, 4.8); lot.add(M.ambre, new THREE.SphereGeometry(0.13, 10, 8).translate(p.x, p.y, p.z));
    lot.add(M.laiton, tige(au(3.22, 4.8), p, 0.08));
  }
  // chapiteau, dôme et colonne jusqu'au plafond
  lot.add(M.bronze, cyl(1.9, 1.3, 0.8, 0, y + 7.6, RZ, 32));
  lot.add(M.laiton, anneau(1.9, 0.12, 0, y + 8.4, RZ, 48)); lot.add(M.ambre, anneau(1.96, 0.035, 0, y + 8.22, RZ, 48));
  lot.add(P.cuivre, new THREE.SphereGeometry(1.85, 32, 12, 0, TAU, 0, Math.PI / 2).translate(0, y + 8.4, RZ));
  lot.add(M.bronze, cyl(0.85, 0.85, h - y - 10, 0, y + 10, RZ, 24));
  for (let a = 10.4; a < h - y - 0.6; a += 2.4) { lot.add(M.laiton, cyl(1.05, 1.05, 0.22, 0, y + a, RZ, 24)); lot.add(M.ambre, anneau(0.9, 0.035, 0, y + a + 0.5, RZ, 32)); }
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) / 6 * TAU, au = (rr, alt) => V(Math.sin(a) * rr, alt, RZ + Math.cos(a) * rr);
    conduite(lot, i % 2 ? P.cuivre : P.vert, M.laiton, [au(1.3, y + 9.3), au(4.8, y + 11.8), au(4.8, h)], 0.28, { coude: 1.6, pas: 3.4 });
  }
  // trois anneaux gyroscopiques
  const gyros = [1.75, 2.1, 2.45].map((R, k) => {
    const l = [new THREE.TorusGeometry(R, 0.085, 8, 64)];
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; l.push(new THREE.BoxGeometry(0.22, 0.3, 0.26).rotateZ(a).translate(Math.cos(a) * R, Math.sin(a) * R, 0)); }
    const axe = new THREE.Group(); axe.position.set(0, y + 5.05, RZ); groupe.add(axe);
    return { axe, mesh: mobile(fusion(l), k === 1 ? P.cuivre : M.laiton, 0, 0, 0, axe), v: [0.55, -0.38, 0.27][k] };
  });

  // =============================================================== les deux turbines
  const ventilos = [];
  for (const s of [-1, 1]) {
    const x = s * 17, z = 8, cy = y + 2.9, couche = g => g.rotateX(Math.PI / 2).translate(x, cy, z);
    const tube = (R, L, dz, mat, tuile) => lot.add(mat, couche(new THREE.CylinderGeometry(R, R, L, 36, 1, true)).translate(0, 0, dz), tuile);
    tube(2.1, 9, 0, M.bronze); tube(2.3, 3.4, 0, M.mur, 3);
    for (const dz of [-4.4, -1.75, 1.75, 4.4]) lot.add(M.laiton, new THREE.TorusGeometry(Math.abs(dz) > 3 ? 2.14 : 2.32, 0.15, 10, 48).translate(x, cy, z + dz));
    for (const dz of [-3.6, -2.6, 2.6, 3.6]) lot.add(P.cuivre, new THREE.TorusGeometry(2.12, 0.1, 8, 48).translate(x, cy, z + dz));
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; for (const dz of [-1.75, 1.75]) lot.add(M.noir, new THREE.SphereGeometry(0.09, 8, 6).translate(x + Math.cos(a) * 2.44, cy + Math.sin(a) * 2.44, z + dz)); }
    // hublots allumés le long du flanc tourné vers le cœur
    for (let i = -2; i <= 2; i++) {
      const hx = x - s * 2.33, hz = z + i * 0.66;
      lot.add(M.ambre, boite(0.04, 0.7, 0.22, hx, cy, hz)); lot.add(M.laiton, boite(0.06, 0.82, 0.07, hx - s * 0.01, cy, hz - 0.17)); lot.add(M.laiton, boite(0.06, 0.82, 0.07, hx - s * 0.01, cy, hz + 0.17));
    }
    for (const bout of [-1, 1]) {
      lot.add(M.bronze, couche(envers(new THREE.CylinderGeometry(2.09, 2.09, 0.8, 36, 1, true))).translate(0, 0, bout * 4.1));
      lot.add(M.noir, new THREE.CircleGeometry(2.1, 36).rotateY(bout < 0 ? Math.PI : 0).translate(x, cy, z + bout * 3.7));
      lot.add(M.ambre, new THREE.TorusGeometry(1.75, 0.05, 6, 48).translate(x, cy, z + bout * 3.76));
      const l = [new THREE.CylinderGeometry(0.42, 0.42, 0.4, 20).rotateX(Math.PI / 2), new THREE.ConeGeometry(0.4, 0.55, 20).rotateX(bout * Math.PI / 2).translate(0, 0, bout * 0.46)];
      for (let i = 0; i < 11; i++) l.push(new THREE.BoxGeometry(1.5, 0.5, 0.06).rotateX(0.6 * bout).translate(1.12, 0, 0).rotateZ(i / 11 * TAU));
      lot.add(M.bronze, couche(new THREE.CylinderGeometry(0.2, 0.2, 0.45, 12)).translate(0, 0, bout * 3.9));
      ventilos.push({ mesh: mobile(fusion(l), M.laiton, x, cy, z + bout * 4.08), v: s * bout * 2.4 });
    }
    // berceaux
    for (const dz of [-3.2, 0, 3.2]) {
      lot.add(M.bronze, boite(4.2, 0.35, 0.9, x, y + 0.17, z + dz)); lot.add(M.noir, boite(2.9, 0.75, 0.6, x, y + 0.7, z + dz));
      lot.add(M.laiton, boite(3.1, 0.12, 0.72, x, y + 1.08, z + dz));
      for (const u of [-1.75, 1.75]) { lot.add(M.bronze, tige(V(x + u, y + 0.3, z + dz), V(x + u * 0.74, y + 1.5, z + dz), 0.3)); lot.add(M.blanc, new THREE.SphereGeometry(0.06, 8, 6).translate(x + u, y + 0.42, z + dz + 0.46)); }
    }
    // échappement vers le dôme du cœur, et retour dans le sol
    conduite(lot, P.cuivre, M.laiton, [V(x, cy + 2.15, z), V(x, y + 10.4, z), V(s * 6, y + 10.4, z + 0.5), V(s * 0.85, y + 10.4, RZ)], 0.55, { coude: 2, pas: 3.6 });
    conduite(lot, P.vert, M.laiton, [V(x + s * 1.9, cy + 0.2, z - 2.4), V(x + s * 3.4, cy + 0.2, z - 2.4), V(x + s * 3.4, y, z - 2.4)], 0.34, { coude: 1, pas: 1.6 });
    rond(x + s * 3.4, z - 2.4, 0.5, 4);
    bloc(x, z, 2.45, 4.75, 5.6);
    cadran(x - s * 2.47, y + 3.2, z + 2.6, -s * Math.PI / 2, 0.5); cadran(x - s * 2.47, y + 3.2, z - 2.6, -s * Math.PI / 2, 0.5);
    for (const dz of [-2.6, 2.6]) lot.add(M.bronze, new THREE.CylinderGeometry(0.22, 0.3, 0.5, 16).rotateZ(Math.PI / 2).translate(x - s * 2.2, y + 3.2, z + dz));
    for (let i = -3; i <= 3; i++) voyant(x - s * 1.93, y + 4.2, z + i * 0.35, i % 2 ? 0x58d6d0 : 0xffb040);
  }

  // =============================================================== le banc de pistons, contre le mur du fond
  const PZ = 25.6, AXE = y + 7, xs = [-9.5, -7.4, -5.3, 5.3, 7.4, 9.5];
  for (const s of [-1, 1]) {
    lot.add(M.bronze, boite(7.6, 0.5, 2.9, s * 7.8, y + 0.25, PZ + 0.2));
    lot.add(M.laiton, boite(7.7, 0.08, 3.0, s * 7.8, y + 0.54, PZ + 0.2));
    lot.add(M.ambre, boite(7.2, 0.07, 0.05, s * 7.8, y + 0.3, PZ - 1.27));
    for (const x of [s * 4.2, s * 11.2]) {          // chevalets du vilebrequin
      for (const dz of [-1.15, 1.15]) lot.add(M.bronze, tige(V(x, y + 0.5, PZ + dz), V(x, AXE, PZ + dz * 0.15), 0.34));
      lot.add(M.laiton, tige(V(x, y + 3.2, PZ - 0.72), V(x, y + 3.2, PZ + 0.72), 0.2));
      lot.add(M.laiton, new THREE.CylinderGeometry(0.5, 0.5, 0.5, 20).rotateZ(Math.PI / 2).translate(x, AXE, PZ));
    }
    bloc(s * 8.4, 26.2, 4.6, 1.95, 7.5);
  }
  for (const x of xs) {
    lot.add(M.mur, cyl(0.72, 0.72, 2.6, x, y + 0.55, PZ, 20), 2);
    for (const a of [0.7, 1.7, 2.95]) lot.add(M.laiton, cyl(0.84, 0.84, 0.16, x, y + a, PZ, 20));
    lot.add(P.cuivre, cyl(0.38, 0.55, 0.3, x, y + 3.15, PZ, 16));
    conduite(lot, P.vert, M.laiton, [V(x, y + 1.3, PZ + 0.6), V(x, y + 1.3, 27.5), V(x, y + 4.4, 27.5), V(x, y + 4.4, 28)], 0.18, { coude: 0.4, pas: 1.8 });
    cadran(x, y + 2.25, PZ - 0.8, Math.PI, 0.34);
  }
  lot.add(M.laiton, new THREE.CylinderGeometry(0.17, 0.17, 23.6, 12).rotateZ(Math.PI / 2).translate(0, AXE, PZ));
  const manivelles = serie(new THREE.BoxGeometry(0.42, 1, 0.34), M.bronze, 6), bielles = serie(new THREE.BoxGeometry(0.17, 1, 0.17), M.laiton, 6);
  const crosses = serie(fusion([cyl(0.2, 0.2, 2.6, 0, -2.6, 0, 12), boite(0.6, 0.34, 0.5), new THREE.CylinderGeometry(0.13, 0.13, 0.56, 10).rotateZ(Math.PI / 2)]), M.laiton, 6);
  const volants = [-1, 1].map(s => {
    const l = [new THREE.TorusGeometry(1.7, 0.17, 10, 48).rotateY(Math.PI / 2), new THREE.TorusGeometry(1.35, 0.06, 8, 48).rotateY(Math.PI / 2), new THREE.CylinderGeometry(0.36, 0.36, 0.5, 16).rotateZ(Math.PI / 2)];
    for (let i = 0; i < 6; i++) l.push(new THREE.BoxGeometry(0.14, 1.7, 0.16).translate(0, 0.85, 0).rotateX(i / 6 * TAU));
    return mobile(fusion(l), P.cuivre, s * 11.8, AXE, PZ);
  });

  // =============================================================== le mur des cadrans (milieu du mur du fond)
  lot.add(M.bronze, boite(7.4, 6.2, 0.4, 0, y + 3.1, 27.8));
  for (const x of [-3.75, -1.65, 1.65, 3.75]) lot.add(M.laiton, boite(0.16, 6.4, 0.5, x, y + 3.2, 27.75));
  lot.add(M.laiton, boite(7.7, 0.2, 0.55, 0, y + 6.3, 27.75)); lot.add(M.ambre, boite(7.2, 0.07, 0.07, 0, y + 6.12, 27.52));
  cadran(0, y + 4.1, 27.55, Math.PI, 1.35);
  for (const s of [-1, 1]) for (const [u, a] of [[2.25, 4.9], [3.1, 4.9], [2.7, 3.5], [2.25, 2.1], [3.1, 2.1]]) cadran(s * u, y + a, 27.55, Math.PI, 0.38);
  lot.add(M.mur, boite(7.4, 0.95, 0.9, 0, y + 0.47, 27.1), 3);
  lot.add(M.laiton, new THREE.BoxGeometry(7.5, 0.08, 1.05).rotateX(-0.22).translate(0, y + 1.05, 27.05));
  for (let i = -10; i <= 10; i++) {
    const x = i * 0.33;
    voyant(x, y + 2.5, 27.52, [0xffb040, 0x58d6d0, 0xff5030][(i + 12) % 3], 0.08);
    lot.add(i % 4 ? M.noir : P.rouge, new THREE.BoxGeometry(0.06, 0.34, 0.06).translate(0, 0.17, 0).rotateX(i % 3 * 0.3 - 0.2).translate(x, y + 1.08, 27.0));
    lot.add(M.laiton, new THREE.SphereGeometry(0.07, 8, 6).translate(0, 0.36, 0).rotateX(i % 3 * 0.3 - 0.2).translate(x, y + 1.08, 27.0));
  }
  bloc(0, 27.25, 3.8, 0.75, 2, 0, true); bloc(0, 27.8, 3.85, 0.25, 6.5);

  // =============================================================== les chaudières, derrière le noyau
  for (const [x, z] of [[-13.5, -23], [-7, -25.5], [7, -25.5], [13.5, -23]]) {
    lot.add(M.bronze, cyl(2.15, 2.15, 0.4, x, y, z, 32));
    lot.add(M.mur, cyl(1.9, 1.9, 6.2, x, y + 0.4, z, 32, true), 3);
    lot.add(P.cuivre, new THREE.SphereGeometry(1.9, 32, 10, 0, TAU, 0, Math.PI / 2).scale(1, 0.6, 1).translate(x, y + 6.6, z));
    for (const a of [0.7, 2.5, 4.4, 6.55]) lot.add(M.laiton, anneau(1.94, 0.09, x, y + a, z, 48));
    const a = Math.atan2(NOYAU.x - x, NOYAU.z - z), s = Math.sin(a), c = Math.cos(a), devant = d => V(x + s * d, 0, z + c * d);
    // porte de foyer rougeoyante, tournée vers le noyau
    const p = devant(1.93);
    lot.add(M.bronze, new THREE.CylinderGeometry(0.72, 0.72, 0.14, 24).rotateX(Math.PI / 2).rotateY(a).translate(p.x, y + 1.6, p.z));
    const p2 = devant(2.01);
    lot.add(M.grille, new THREE.CircleGeometry(0.55, 24).rotateY(a).translate(p2.x, y + 1.6, p2.z));
    lot.add(M.laiton, new THREE.TorusGeometry(0.6, 0.08, 8, 32).rotateY(a).translate(p2.x, y + 1.6, p2.z));
    const p3 = devant(1.96); cadran(p3.x, y + 3.5, p3.z, a, 0.6);
    conduite(lot, P.cuivre, M.laiton, [V(x, y + 7.6, z), V(x, h, z)], 0.36, { pas: 3.2 });
    // vers la paroi du noyau : la bride s'arrête contre elle
    const dist = Math.hypot(NOYAU.x - x, NOYAU.z - z), bout = devant(dist - NOYAU.rMur - 0.3);
    conduite(lot, P.vert, M.laiton, [devant(1.8).setY(y + 5.3), bout.setY(y + 5.3)], 0.3, { pas: 2.6 });
    rond(x, z, 2.15, 8);
  }
  // tableau électrique au milieu du mur arrière (pan 4)
  {
    const m = paroi(4), au = (u, a, p) => m.au(u, y + a, p);
    const pose = (mat, w, hh, d, u, a, p, tuile) => { const q = au(u, a, p); lot.add(mat, boite(w, hh, d, q.x, q.y, q.z, m.ry), tuile); };
    pose(M.bronze, 6.4, 4.4, 0.45, 0, 2.2, 0.22);
    for (const u of [-2.4, 2.4]) { const q = au(u, 2.4, 0.47); lot.add(M.ajoure, new THREE.PlaneGeometry(1.3, 3.2).rotateY(m.ry).translate(q.x, q.y, q.z)); }
    for (const u of [-3.25, -1.6, 1.6, 3.25]) pose(M.laiton, 0.14, 4.6, 0.55, u, 2.3, 0.28);
    pose(M.laiton, 6.6, 0.16, 0.6, 0, 4.5, 0.3);
    for (const [u, a, R] of [[-0.7, 3.5, 0.55], [0.7, 3.5, 0.55], [0, 2.2, 0.4]]) { const q = au(u, a, 0.5); cadran(q.x, q.y, q.z, m.ry, R); }
    for (let i = -5; i <= 5; i++) for (const a of [0.8, 1.15]) { const q = au(i * 0.24, a, 0.47); voyant(q.x, q.y, q.z, r() < 0.5 ? 0xffb040 : 0x58d6d0, 0.06); }
    const c = au(0, 0, 0.35); bloc(c.x, c.z, 3.35, 0.35, 4.6, -m.ry);
  }

  // =============================================================== les parois : résilles, grilles, colonnes, conduites
  function resille(m, u, a0, w, hh) {
    const pose = (mat, ww, h2, d, du, a, p) => { const q = m.au(u + du, y + a, p); lot.add(mat, boite(ww, h2, d, q.x, q.y, q.z, m.ry)); };
    const q = m.au(u, y + a0 + hh / 2, 0.08); lot.add(M.ajoure, new THREE.PlaneGeometry(w, hh).rotateY(m.ry).translate(q.x, q.y, q.z));
    for (const s of [-1, 1]) pose(M.laiton, 0.14, hh + 0.28, 0.16, s * (w / 2 + 0.07), a0 + hh / 2, 0.08);
    for (const a of [a0 - 0.07, a0 + hh + 0.07]) pose(M.laiton, w + 0.28, 0.14, 0.16, 0, a, 0.08);
  }
  for (const k of [1, 2, 3, 5, 6, 7]) {
    const m = paroi(k), w = m.L - 5;
    for (const u of [-0.34, -0.17, 0.17, 0.34]) resille(m, u * m.L, 1.25, 1.7, 3.2);
    // grille inclinée au pied du mur
    const nb = Math.round(w / 2.2), pas = w / nb;
    const local = (g, u, a, p) => { const q = m.au(u, y + a, p); return g.rotateY(m.ry).translate(q.x, q.y, q.z); };
    for (let i = 0; i < nb; i++) lot.add(M.grille, local(new THREE.PlaneGeometry(pas - 0.22, 0.88).rotateX(-0.68), -w / 2 + (i + 0.5) * pas, 0.4, 0.33));
    for (let i = 0; i <= nb; i++) lot.add(M.bronze, local(new THREE.BoxGeometry(0.2, 0.16, 1.0).rotateX(0.89), -w / 2 + i * pas, 0.41, 0.33));
    lot.add(M.laiton, local(new THREE.BoxGeometry(w, 0.1, 0.16), 0, 0.76, 0.06)); lot.add(M.laiton, local(new THREE.BoxGeometry(w, 0.09, 0.14), 0, 0.05, 0.66));
    const c = m.au(0, y, 0.34); bloc(c.x, c.z, w / 2, 0.38, 1.4, -m.ry, true);
    // colonne d'ambre segmentée au milieu du pan
    const q = m.au(0, y, 0.55), H = 6.4, t = cyl(0.32, 0.32, H, q.x, y + 0.9, q.z, 16, true), u = t.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2, u.getY(i) * H / 4);
    lot.add(M.tube, t); lot.add(M.bronze, cyl(0.46, 0.55, 0.9, q.x, y, q.z, 16)); lot.add(M.bronze, cyl(0.52, 0.4, 0.4, q.x, y + 7.3, q.z, 16));
    for (let a = 2; a < 7; a += 1.15) lot.add(M.noir, cyl(0.38, 0.38, 0.18, q.x, y + a, q.z, 16));
    rond(q.x, q.z, 0.56, 7.8);
    // lames verticales dans la hauteur
    for (let i = -3; i <= 3; i++) {
      const u2 = i * m.L / 7.4, p = m.au(u2, y + 17.4, 0.1), a = m.au(u2, y + 17.4, 0.16);
      lot.add(M.bronze, boite(0.5, 7.6, 0.2, p.x, p.y, p.z, m.ry)); lot.add(i % 2 ? M.ambre : M.laiton, boite(0.08, 6.4, 0.14, a.x, a.y, a.z, m.ry));
    }
  }
  const Q = prof => polygone(n.ap, EP + prof).map(([x, z]) => V(x, 0, z));
  for (const [alt, R, mat] of [[5.6, 0.26, P.cuivre], [6.35, 0.18, P.vert], [13.2, 0.4, M.bronze]]) {
    const ring = Q(R + 0.2);                           // ring[k] : angle entre les pans k et k+1
    conduite(lot, mat, M.laiton, ring.map(p => p.clone().setY(y + alt)), R, { coude: 1.2, pas: 3.5 });
  }

  // =============================================================== la coursive suspendue et sa traverse
  const DALLE = y + 9.2, LARGE = 1.7, mur = Q(0), bord = Q(LARGE);
  const prisme = (pts, y0, y1) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.z))), { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0);
  function rambarde(a, b, coupe = () => false) {
    const L = a.distanceTo(b), nb = Math.max(1, Math.round(L / 1.5));
    for (let i = 0; i < nb; i++) {
      const p = a.clone().lerp(b, i / nb), s = a.clone().lerp(b, (i + 1) / nb);
      if (coupe(p.clone().lerp(s, 0.5))) continue;
      for (const q of [p, s]) lot.add(M.bronze, tige(q.clone().setY(DALLE), q.clone().setY(DALLE + 1.12), 0.09));
      lot.add(M.laiton, tige(p.clone().setY(DALLE + 1.12), s.clone().setY(DALLE + 1.12), 0.1));
      lot.add(M.laiton, tige(p.clone().setY(DALLE + 0.55), s.clone().setY(DALLE + 0.55), 0.05));
    }
  }
  for (let k = 1; k < 8; k++) {
    const a = k - 1, b = k % 8;
    lot.add(M.bronze, prisme([mur[a], mur[b], bord[b], bord[a]], DALLE - 0.18, DALLE));
    lot.add(M.ambre, tige(bord[a].clone().setY(DALLE - 0.2), bord[b].clone().setY(DALLE - 0.2), 0.06));
    rambarde(bord[a], bord[b], (k === 1 || k === 7) ? p => p.z > 17.4 && p.z < 20.6 : undefined);
    const m = paroi(k), nb = Math.floor(m.L / 4.5);
    for (let i = 0; i <= nb; i++) {
      const u = (i - nb / 2) * 4.2;
      lot.add(M.bronze, tige(m.au(u, DALLE - 1.5, 0.1), m.au(u, DALLE - 0.2, LARGE - 0.25), 0.2));
      lot.add(M.laiton, tige(m.au(u, DALLE - 0.24, 0), m.au(u, DALLE - 0.24, LARGE), 0.14));
    }
  }
  for (const [a, b] of [[mur[0], bord[0]], [mur[7], bord[7]]]) rambarde(a, b);
  // la traverse, pendue au plafond
  const X = z => (n.ap - EP - LARGE) * Math.SQRT2 - z, Z0 = 18, Z1 = 20;
  lot.add(M.bronze, prisme([V(-X(Z0), 0, Z0), V(X(Z0), 0, Z0), V(X(Z1), 0, Z1), V(-X(Z1), 0, Z1)], DALLE - 0.17, DALLE + 0.001));
  for (const z of [Z0, Z1]) { rambarde(V(-X(z), 0, z), V(X(z), 0, z)); lot.add(M.laiton, boite(2 * X(z), 0.3, 0.14, 0, DALLE - 0.25, z)); lot.add(M.ambre, boite(2 * X(z) - 1, 0.05, 0.05, 0, DALLE - 0.43, z)); }
  for (const x of [-13, -6.5, 0, 6.5, 13]) for (const z of [Z0 - 0.08, Z1 + 0.08]) lot.add(M.laiton, tige(V(x, DALLE - 0.3, z), V(x, h, z), 0.1, 8));

  // =============================================================== le pont roulant
  const RAIL = y + 15.6;
  for (const k of [2, 6]) {
    const m = paroi(k), w = Math.min(15, m.L - 1), q = m.au(0, RAIL, 0.35);
    lot.add(M.bronze, boite(w, 0.45, 0.7, q.x, q.y, q.z, m.ry));
    for (let u = -w / 2 + 0.6; u <= w / 2; u += 3.4) lot.add(M.bronze, tige(m.au(u, RAIL - 1.6, 0.14), m.au(u, RAIL - 0.2, 0.6), 0.26));
  }
  const xa = -(n.ap + 3 - EP) + 0.4, xb = (n.ap - EP) - 0.4, cx = (xa + xb) / 2;
  const poutre = new THREE.Group(); poutre.position.y = RAIL + 0.55; groupe.add(poutre);
  mobile(fusion([boite(xb - xa, 0.18, 0.75, cx, 0.35), boite(xb - xa, 0.18, 0.75, cx, -0.35), boite(xb - xa, 0.55, 0.16, cx, 0), boite(0.8, 0.9, 1.5, xa + 0.4, 0), boite(0.8, 0.9, 1.5, xb - 0.4, 0)]), M.bronze, 0, 0, 0, poutre);
  const chariot = new THREE.Group(); poutre.add(chariot);
  mobile(fusion([boite(1.4, 0.7, 1.2, 0, -0.7), cyl(0.04, 0.04, 2, 0, -3, 0, 6), cyl(0.22, 0.22, 0.4, 0, -3.3, 0, 12), new THREE.TorusGeometry(0.28, 0.07, 8, 20, Math.PI * 1.4).rotateZ(-1.9).translate(0, -3.55, 0)]), M.laiton, 0, 0, 0, chariot);
  const dents = [new THREE.TorusGeometry(0.75, 0.2, 8, 32), new THREE.TorusGeometry(0.22, 0.12, 8, 16)];
  for (let i = 0; i < 4; i++) dents.push(new THREE.BoxGeometry(0.14, 1.4, 0.16).rotateZ(i / 4 * Math.PI));
  for (let i = 0; i < 16; i++) dents.push(new THREE.BoxGeometry(0.2, 0.22, 0.3).translate(0, 1.0, 0).rotateZ(i / 16 * TAU));
  mobile(fusion(dents), P.cuivre, 0, -4.95, 0, chariot);
  mobile(fusion([tige(V(0, -3.6, 0), V(-0.6, -4.4, 0), 0.04), tige(V(0, -3.6, 0), V(0.6, -4.4, 0), 0.04)]), M.noir, 0, 0, 0, chariot);

  // =============================================================== le collecteur autour du noyau, et son grand manomètre
  {
    const au = (a, rr, alt) => V(NOYAU.x + Math.sin(a) * rr, y + alt, NOYAU.z + Math.cos(a) * rr);
    for (const [alt, e, mat, rr] of [[5.3, 0.24, P.cuivre, NOYAU.rMur + 0.36], [11, 0.18, P.vert, NOYAU.rMur + 0.3]]) {
      lot.add(mat, anneau(rr, e, NOYAU.x, y + alt, NOYAU.z, 96));
      for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU; lot.add(M.laiton, tige(au(a, NOYAU.rMur + 0.01, alt), au(a, rr, alt), 0.12)); lot.add(M.laiton, new THREE.TorusGeometry(e * 1.25, 0.05, 6, 16).rotateY(a + Math.PI / 2).translate(...au(a, rr, alt).toArray())); }
    }
    for (const a of [-2.4, -1.2, 1.2, 2.4]) conduite(lot, P.cuivre, M.laiton, [au(a, NOYAU.rMur + 0.36, 5.3), au(a, NOYAU.rMur + 0.36, h - y)], 0.15, { pas: 3 });
    const q = au(0, NOYAU.rMur + 0.22, 7.6);
    for (const s of [-1, 1]) for (const a of [6.9, 8.3]) lot.add(M.bronze, tige(au(s * 0.14, NOYAU.rMur + 0.01, a), V(q.x + s * 0.8, y + a, q.z - 0.05), 0.14));
    cadran(q.x, q.y, q.z, 0, 1.25);
    for (const s of [-1, 1]) { const p = au(s * 0.37, NOYAU.rMur + 0.1, 6.6); cadran(p.x, p.y, p.z, s * 0.37, 0.42); }
  }

  // =============================================================== deux pupitres de conduite, face au cœur
  for (const s of [-1, 1]) {
    const x = s * 6.4, z = 2.2, ry = -s * 0.75, local = g => g.rotateY(ry).translate(x, y, z);
    lot.add(M.mur, local(new THREE.BoxGeometry(2.2, 0.95, 0.75).translate(0, 0.48, 0)), 3);
    lot.add(M.bronze, local(new THREE.BoxGeometry(2.4, 0.1, 0.95).translate(0, 0.02, 0)));
    lot.add(M.laiton, local(new THREE.BoxGeometry(2.3, 0.07, 0.9).rotateX(-0.24).translate(0, 1.05, 0)));
    lot.add(M.ambre, local(new THREE.BoxGeometry(2.0, 0.05, 0.04).translate(0, 0.8, -0.39)));
    for (let i = -3; i <= 3; i++) {
      const g = new THREE.BoxGeometry(0.06, 0.3, 0.06).translate(0, 0.15, 0).rotateX(0.35 * ((i * i) % 3 - 1));
      lot.add(M.noir, local(g.translate(i * 0.27, 1.02, -0.18)));
      lot.add(P.rouge, local(new THREE.SphereGeometry(0.065, 8, 6).translate(0, 0.32, 0).rotateX(0.35 * ((i * i) % 3 - 1)).translate(i * 0.27, 1.02, -0.18)));
      const v = V(i * 0.27, 1.17, 0.2).applyAxisAngle(HAUT, ry).add(V(x, y, z)); voyant(v.x, v.y, v.z, i % 2 ? 0x58d6d0 : 0xffb040, 0.05);
    }
    // petit pupitre vertical à deux cadrans
    lot.add(M.bronze, local(new THREE.BoxGeometry(2.2, 0.7, 0.14).translate(0, 1.5, 0.42)));
    for (const u of [-0.55, 0.55]) { const v = V(u, 1.52, 0.33).applyAxisAngle(HAUT, ry).add(V(x, y, z)); cadran(v.x, v.y, v.z, ry + Math.PI, 0.28); }
    bloc(x, z, 1.2, 0.5, 2, -ry);
  }

  // =============================================================== les pièces animées
  const aigGeo = fusion([boite(0.055, 0.82, 0.012, 0, 0.3, 0), boite(0.12, 0.16, 0.012, 0, -0.08, 0)]);
  const aig = serie(aigGeo, new THREE.MeshBasicMaterial({ color: 0x4a0f06 }), aiguilles.length);
  const lampions = serie(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), voyants.length);
  const o = new THREE.Object3D(), couleur = new THREE.Color(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), Z = V(0, 0, 1), a = V(0, 0, 0), b = V(0, 0, 0);
  voyants.forEach((v, i) => { o.position.set(v.x, v.y, v.z); o.scale.setScalar(v.taille); o.updateMatrix(); lampions.setMatrixAt(i, o.matrix); lampions.setColorAt(i, couleur.set(v.couleur)); });
  const pose = (inst, i, p, q, sx, sy, sz) => { o.position.copy(p); o.quaternion.copy(q); o.scale.set(sx, sy, sz); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); };
  const identite = new THREE.Quaternion();
  let clin = -1;

  function animer(t) {
    gyros.forEach((g, k) => { g.axe.rotation.set(k === 0 ? 1.15 : 0.35 * k, t * g.v, k === 2 ? 0.5 : 0); g.mesh.rotation.x = t * (0.5 - k * 0.22) + k; });
    P.plasma.emissiveMap.offset.set((t * 0.012) % 1, -(t * 0.22) % 1);
    P.plasma.emissiveIntensity = 1.1 + 0.12 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 7.1);
    for (const v of ventilos) v.mesh.rotation.z = t * v.v;
    for (let i = 0; i < 6; i++) {
      const th = t * 1.5 + i * TAU / 3 + (i > 2 ? Math.PI : 0), dy = 0.7 * Math.cos(th), dz = 0.7 * Math.sin(th), x = xs[i];
      const pied = AXE + dy - Math.sqrt(4 - dz * dz);
      a.set(x, AXE + dy / 2, PZ + dz / 2); q1.setFromUnitVectors(HAUT, b.set(0, dy, dz).normalize()); pose(manivelles, i, a, q1, 1, 0.95, 1);
      a.set(x, pied, PZ); pose(crosses, i, a, identite, 1, 1, 1);
      b.set(0, AXE + dy - pied, dz); const L = b.length(); q1.setFromUnitVectors(HAUT, b.normalize()); a.set(x, (pied + AXE + dy) / 2, PZ + dz / 2); pose(bielles, i, a, q1, 1, L, 1);
    }
    manivelles.instanceMatrix.needsUpdate = crosses.instanceMatrix.needsUpdate = bielles.instanceMatrix.needsUpdate = true;
    for (const v of volants) v.rotation.x = t * 1.5;
    aiguilles.forEach((g, i) => {
      q1.setFromAxisAngle(HAUT, g.ry); q2.setFromAxisAngle(Z, -(g.base + 0.5 * Math.sin(t * g.f + g.ph) * 0.5 + 0.05 * Math.sin(t * 9 + g.ph)));
      pose(aig, i, g.pos, q1.multiply(q2), g.R, g.R, g.R);
    });
    aig.instanceMatrix.needsUpdate = true;
    const tic = Math.floor(t * 4);
    if (tic !== clin) {
      clin = tic;
      voyants.forEach((v, i) => lampions.setColorAt(i, couleur.set(v.couleur).multiplyScalar(Math.sin(t * v.f + v.ph) > -0.25 ? 1.25 : 0.14)));
      lampions.instanceColor.needsUpdate = true;
    }
    poutre.position.z = 0.5 + 2.4 * Math.sin(t * 0.11);
    chariot.position.x = 13 + 7 * Math.sin(t * 0.17);
  }
  animer(0);
  return animer;
}
