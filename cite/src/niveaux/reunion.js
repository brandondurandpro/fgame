// La salle de réunion : une pièce dans la salle de contrôle, côté ouest, avec sa porte à deux vantaux qui s'écartent
// à l'approche (état dans monde.portes), la table, les sièges, le grand écran et son plafond bas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// cloison à l'est (x), murs nord et sud, fond = la façade ouest de la tour
export const REUNION = { x: -11, z0: -8, z1: 7, porte: -0.5, demi: 1.6, haut: 3.8, plafond: 6 };
const TAU = Math.PI * 2;
const boite = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cyl = (r0, r1, h, x, y, z, n = 20) => new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y + h / 2, z);
/** Forme (z relatif à la porte, y) extrudée en épaisseur le long de x. */
const dalle = (pts, ep) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y))), { depth: ep, bevelEnabled: false }).translate(0, 0, -ep / 2).rotateY(Math.PI / 2);

export function reunion({ lot, monde, M, j, y, groupe, E, vif, voyant, teinte, mobile }) {
  const { x: X, z0, z1, porte: Z, demi: D, haut: H, plafond: P } = REUNION, obstacles = monde.obstacles[j];
  const verre = new THREE.MeshStandardMaterial({ color: 0x9fd6ee, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.6, depthWrite: false });
  const bloc = (x, z, hx, hz, h, bas = false) => { const o = { x, z, hx, hz, a: 0, y1: y + h, bas }; obstacles.push(o); return o; };

  // ---- la cloison et sa porte ----
  for (const [a, b] of [[z0, Z - D], [Z + D, z1]]) {
    lot.add(M.mur, boite(0.4, P, b - a, X, y + P / 2, (a + b) / 2), 4);
    for (const alt of [0.08, P - 0.08]) lot.add(M.laiton, boite(0.5, 0.16, b - a, X, y + alt, (a + b) / 2));
    lot.add(M.ambre, boite(0.44, 0.05, b - a, X, y + 4.6, (a + b) / 2));
    bloc(X, (a + b) / 2, 0.22, (b - a) / 2, P);
  }
  lot.add(M.mur, boite(0.4, P - H, 2 * D, X, y + (H + P) / 2, Z), 4);
  // encadrement à pans coupés, en saillie des deux côtés, et ses filets de lumière
  const cadre = [[-2.5, 0], [-2.5, 3.5], [-1.5, 4.7], [1.5, 4.7], [2.5, 3.5], [2.5, 0], [D, 0], [D, 3.1], [D - 0.65, H], [-D + 0.65, H], [-D, 3.1], [-D, 0]];
  lot.add(M.bronze, dalle(cadre, 0.72).translate(X, y, Z), 2);
  for (const s of [-1, 1]) {
    const x = X + s * 0.38, trait = (z1_, y1_, z2, y2) => lot.add(M.ambre, boite(0.04, 0.07, Math.hypot(z2 - z1_, y2 - y1_), 0, 0, 0).rotateX(-Math.atan2(y2 - y1_, z2 - z1_)).translate(x, y + (y1_ + y2) / 2, Z + (z1_ + z2) / 2));
    trait(-2.25, 0.1, -2.25, 3.4); trait(-2.25, 3.4, -1.4, 4.45); trait(-1.4, 4.45, 1.4, 4.45); trait(1.4, 4.45, 2.25, 3.4); trait(2.25, 3.4, 2.25, 0.1);
  }
  lot.add(M.laiton, boite(0.9, 0.04, 2 * D, X, y + 0.02, Z));
  // les deux vantaux : métal, nervures obliques, hublot hexagonal partagé
  const lueur = new THREE.MeshStandardMaterial({ color: 0x05121a, emissive: 0xffa030, emissiveIntensity: 1.8 });
  const vantaux = [-1, 1].map(s => {
    const g = new THREE.Group(); groupe.add(g);
    const corps = [[0, 0], [s * D, 0], [s * D, 3.1], [s * (D - 0.65), H], [0, H]];
    g.add(new THREE.Mesh(dalle(corps, 0.16), M.laiton));
    const traits = [], lumiere = [];
    for (const f of [-1, 1]) {
      // z du vantail : de 0 (le joint) à s × D
      for (const alt of [0.75, 2.9]) traits.push(boite(0.05, 0.18, 1.3, f * 0.09, alt, s * D / 2));
      // moitié d'un hexagone lumineux autour du joint, filet vertical et plinthe
      const hex = i => { const a = i * Math.PI / 3 - Math.PI / 2; return [s * Math.cos(a) * 0.62, 1.85 + Math.sin(a) * 0.62]; };
      for (let i = 0; i < 3; i++) { const [za, ya] = hex(i), [zb, yb] = hex(i + 1); lumiere.push(boite(0.04, 0.06, Math.hypot(zb - za, yb - ya), 0, 0, 0).rotateX(-Math.atan2(yb - ya, zb - za)).translate(f * 0.095, (ya + yb) / 2, (za + zb) / 2)); }
      lumiere.push(boite(0.04, H - 0.2, 0.04, f * 0.09, H / 2, s * 0.06), boite(0.04, 0.05, D - 0.25, f * 0.09, 0.35, s * D / 2));
    }
    g.add(new THREE.Mesh(mergeGeometries(traits), M.bronze), new THREE.Mesh(mergeGeometries(lumiere), lueur));
    g.position.set(X, y, Z);
    return { g, s, o: bloc(X, Z + s * D / 2, 0.12, D / 2, P) };   // s = +1 : vantail côté z croissant
  });
  const etat = {
    x: X, z: Z, y, ouverture: 0, voulue: 0,
    avancer(dt, p) {
      const d = Math.abs(p.y - y) < 3 ? Math.hypot(p.x - X, p.z - Z) : Infinity;
      // on ouvre à 4,2 m, on ne referme qu'au-delà de 5,2 m : les vantaux ne se rabattent jamais sur quelqu'un
      if (d < 4.2) etat.voulue = 1; else if (d > 5.2) etat.voulue = 0;
      const pas = dt / 0.55;
      etat.ouverture += Math.max(-pas, Math.min(pas, etat.voulue - etat.ouverture));
      for (const v of vantaux) v.o.z = Z + v.s * (D / 2 + etat.ouverture * (D - 0.05));
    },
  };
  monde.portes.push(etat);

  // ---- murs nord et sud : soubassement, glaces, bandeau ; ils s'arrêtent sur la façade en biais ----
  for (const [z, x0] of [[z0, -21.7], [z1, -21.3]]) {
    const L = X - x0, mx = (X + x0) / 2;
    lot.add(M.mur, boite(L, 1.0, 0.3, mx, y + 0.5, z), 3); lot.add(M.mur, boite(L, P - 3.8, 0.3, mx, y + (P + 3.8) / 2, z), 3);
    for (const alt of [1.0, 3.8]) lot.add(M.laiton, boite(L, 0.1, 0.36, mx, y + alt, z));
    for (let i = 0; i <= 5; i++) lot.add(M.laiton, boite(0.12, 2.8, 0.36, x0 + L * i / 5, y + 2.4, z));
    groupe.add(new THREE.Mesh(boite(L, 2.8, 0.04, mx, y + 2.4, z), verre));
    bloc(mx, z, L / 2, 0.18, P);
  }
  // ---- plafond bas à rampes lumineuses, et moquette ----
  const contour = [[X + 0.2, z0 - 0.2], [-21.9, z0 - 0.2], [-23.1, -6.8], [-23.1, 5.4], [-21.5, z1 + 0.2], [X + 0.2, z1 + 0.2]];
  const forme = new THREE.Shape(contour.map(([x, z]) => new THREE.Vector2(x, -z)));
  lot.add(M.plafond, new THREE.ExtrudeGeometry(forme, { depth: 0.4, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y + P, 0), 4);
  for (const z of [-5, -0.5, 4]) lot.add(M.blanc, boite(9, 0.05, 0.16, -16.5, y + P - 0.03, z));
  monde.toits[j].push(q => q.y > y + P - 0.3 && q.y < y + P + 0.7 && q.x < X + 0.3 && q.x > -23.5 && q.z > z0 - 0.3 && q.z < z1 + 0.3);
  monde.toits[j].push(q => q.y > y + H - 0.15 && q.y < y + P && Math.abs(q.x - X) < 0.5 && Math.abs(q.z - Z) < D + 0.1);   // le linteau
  const tapis = new THREE.MeshStandardMaterial({ color: 0x15283c, roughness: 0.95, metalness: 0 });
  lot.add(tapis, boite(9.4, 0.016, 7.4, -17, y + 0.008, Z));
  lot.add(M.ambre, boite(9.6, 0.012, 0.05, -17, y + 0.012, Z - 3.8)); lot.add(M.ambre, boite(9.6, 0.012, 0.05, -17, y + 0.012, Z + 3.8));

  // ---- la table, son projecteur et les neuf sièges ----
  const TX = -17, LT = 6.4;
  const plateau = new THREE.Shape([[-LT / 2, -0.7], [-LT / 2 + 0.8, -1.05], [LT / 2 - 0.8, -1.05], [LT / 2, -0.7], [LT / 2, 0.7], [LT / 2 - 0.8, 1.05], [-LT / 2 + 0.8, 1.05], [-LT / 2, 0.7]].map(p => new THREE.Vector2(...p)));
  lot.add(M.bronze, new THREE.ExtrudeGeometry(plateau, { depth: 0.12, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(TX, y + 0.78, Z), 2);
  lot.add(M.ambre, boite(LT - 1.8, 0.03, 2.14, TX, y + 0.8, Z)); lot.add(M.noir, boite(LT - 2.2, 0.02, 0.5, TX, y + 0.905, Z));
  for (const dx of [-2, 2]) { lot.add(M.laiton, boite(0.3, 0.78, 1.2, TX + dx, y + 0.39, Z)); lot.add(M.noir, boite(0.8, 0.06, 1.5, TX + dx, y + 0.03, Z)); }
  bloc(TX, Z, LT / 2, 1.08, 0.92, true);
  const cuir = new THREE.MeshStandardMaterial({ color: 0x22384c, roughness: 0.6, metalness: 0.15 });
  const siege = (x, z, a) => {          // a : direction du regard une fois assis
    const local = g => g.rotateY(a).translate(x, y, z);
    lot.add(M.noir, cyl(0.3, 0.36, 0.06, x, y, z)); lot.add(M.laiton, cyl(0.06, 0.09, 0.42, x, y + 0.06, z, 10));
    lot.add(cuir, local(new THREE.BoxGeometry(0.6, 0.12, 0.56).translate(0, 0.54, 0)));
    lot.add(cuir, local(new THREE.BoxGeometry(0.56, 0.8, 0.1).translate(0, 1.06, -0.3)));
    lot.add(M.laiton, local(new THREE.BoxGeometry(0.6, 0.06, 0.14).translate(0, 1.49, -0.3)));
    obstacles.push({ x, z, r: 0.36, y1: y + 1.2, bas: true });
  };
  for (let i = 0; i < 4; i++) { const x = TX - 2.25 + i * 1.5; siege(x, Z - 1.6, 0); siege(x, Z + 1.6, Math.PI); }
  siege(TX - LT / 2 - 0.6, Z, Math.PI / 2);
  const globe = mobile(new THREE.IcosahedronGeometry(0.5, 2), new THREE.MeshBasicMaterial({ color: 0x58d8ff, wireframe: true, transparent: true, opacity: 0.7, fog: false }), TX, y + 1.75, Z);
  lot.add(M.laiton, new THREE.TorusGeometry(0.4, 0.04, 6, 32).rotateX(Math.PI / 2).translate(TX, y + 0.93, Z));

  // ---- le grand écran au fond, sur la façade ouest (x = -23), et ceux de la cloison ----
  const FX = -23, plan = (w, h, x, alt, z, ry, mat, [u0, v0, u1, v1]) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
    lot.add(mat, g.rotateY(ry).translate(x, y + alt, z));
  };
  lot.add(M.bronze, boite(0.14, 3.9, 7.4, FX + 0.08, y + 3, Z)); plan(7, 3.5, FX + 0.17, 3, Z, Math.PI / 2, E.atlas, [0.5, 0.5, 1, 1]);
  for (const s of [-1, 1]) { plan(1.6, 1.1, FX + 0.17, 3, Z + s * 4.7, Math.PI / 2, vif, s > 0 ? [0, 0, 0.5, 1] : [0.5, 0, 1, 1]); lot.add(M.bronze, boite(0.1, 1.35, 1.85, FX + 0.07, y + 3, Z + s * 4.7)); }
  bloc(FX + 0.15, Z, 0.15, 3.8, 5);
  // côté salle de contrôle : le synoptique de l'énergie, et le tableau de commande
  const zs = (Z + D + z1) / 2 + 0.25, zc = (z0 + Z - D) / 2 - 0.25;
  lot.add(M.bronze, boite(0.1, 2.95, 4.5, X + 0.22, y + 2.55, zs)); plan(4.3, 2.75, X + 0.28, 2.55, zs, Math.PI / 2, E.atlas, [0.5, 0, 1, 0.5]);
  lot.add(M.bronze, boite(0.1, 3.0, 4.4, X + 0.22, y + 2.6, zc));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) {
    const z = zc - 1.9 + c * 0.345, alt = y + 1.5 + r * 0.5;
    lot.add(M.noir, boite(0.05, 0.3, 0.2, X + 0.29, alt, z)); lot.add(M.laiton, boite(0.08, 0.13, 0.05, X + 0.33, alt + ((r * 7 + c * 5) % 3 - 1) * 0.06, z));
    voyant(X + 0.31, alt + 0.23, z, teinte(), 0.032);
  }
  lot.add(M.bronze, boite(0.7, 0.12, 4.4, X + 0.5, y + 1.02, zc));
  bloc(X + 0.5, zc, 0.4, 2.25, 1.1, true);

  // ---- animation ----
  const animer = t => {
    const o = etat.ouverture;
    for (const v of vantaux) v.g.position.z = Z + v.s * o * (D - 0.05);
    lueur.emissive.setRGB(1 - 0.75 * o, 0.38 + 0.5 * o, 0.03 + 0.97 * o);
    globe.rotation.y = t * 0.5; globe.rotation.x = Math.sin(t * 0.3) * 0.2;
  };
  animer(0);
  return animer;
}
