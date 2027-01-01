// Les balcons de la salle de contrôle, vus du dedans : la baie dans le mur, le plateau sur le vide, son garde-corps
// de verre et une lunette. La ville est dessinée dessous par la passe extérieure (voir main.js).
// La physique (où l'on peut marcher) est dans monde.js, à partir de la même liste BALCONS.
import * as THREE from 'three';
import { EP, NIVEAUX, BALCONS, balcon, murs } from '../tour.js';

export function balcons({ lot, monde, M, j, y, groupe }) {
  const n = NIVEAUX[j];
  // La façade, invisible mais opaque à la profondeur : depuis un balcon, elle empêche de voir la salle à travers le
  // mur (l'intérieur est redessiné par-dessus l'image de la ville). Elle passe avant tout le reste.
  const masque = new THREE.Mesh(murs(y, NIVEAUX[j + 1].y, n.ap, false, []), new THREE.MeshBasicMaterial({ colorWrite: false }));
  masque.renderOrder = -10; groupe.add(masque);

  const verre = new THREE.MeshStandardMaterial({ color: 0xa8dcf2, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.5, depthWrite: false });
  const tableau = M.mur.clone(); tableau.side = THREE.DoubleSide;
  for (const b of BALCONS) {
    const p = balcon(b), { bloc, point } = p, W = b.w / 2, L = b.large / 2;
    lot.add(M.dalles, p.plateau, 4); lot.add(M.bronze, p.consoles); lot.add(tableau, p.tableaux, 4);
    lot.add(M.bronze, p.encadrement, 3); lot.add(M.ambre, p.liseres); lot.add(M.laiton, p.montants); lot.add(M.laiton, p.rampes);
    groupe.add(new THREE.Mesh(p.verre, verre));
    // encadrement côté salle, auvent dehors, chemins lumineux au sol
    for (const s of [-1, 1]) {
      lot.add(M.bronze, bloc(s * W + (s > 0 ? 0 : -0.5), s * W + (s > 0 ? 0.5 : 0), 0, b.haut - b.biais, EP, EP + 0.25));
      lot.add(M.ambre, bloc(s * W + (s > 0 ? 0.1 : -0.17), s * W + (s > 0 ? 0.17 : -0.1), 0.2, b.haut - b.biais, EP + 0.25, EP + 0.28));
      lot.add(M.ambre, bloc(s * (W - 0.25) - 0.025, s * (W - 0.25) + 0.025, 0, 0.012, -0.4, EP + 1.5));
    }
    lot.add(M.bronze, bloc(-W + b.biais, W - b.biais, b.haut, b.haut + 0.45, EP, EP + 0.25));
    lot.add(M.bronze, bloc(-L, L, b.haut + 1.2, b.haut + 1.38, -1.5, 0));
    lot.add(M.blanc, bloc(-W, W, b.haut + 1.16, b.haut + 1.2, -1.2, -1.05));
    lot.add(M.ambre, bloc(-L + 0.3, L - 0.3, 0, 0.012, -b.prof + 0.45, -b.prof + 0.5));
    // une lunette de veille et un banc
    const pied = point(3.6, 1.35, -3.4), avant = point(3.9, 1.75, -4.15), arriere = point(3.4, 1.15, -2.85);
    const tube = (a, c, r, mat) => { const d = c.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), 12); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const m = a.clone().add(c).multiplyScalar(0.5); lot.add(mat, g.translate(m.x, m.y, m.z)); };
    tube(arriere, avant, 0.1, M.laiton);
    for (const [du, dp] of [[-0.35, -0.25], [0.35, -0.25], [0, 0.4]]) tube(pied, point(3.6 + du, 0, -3.4 + dp), 0.035, M.bois);
    const o = point(3.6, 0, -3.4); monde.obstacles[j].push({ x: o.x, z: o.z, r: 0.5, y1: y + 2, bas: true });
    lot.add(M.laiton, bloc(-4.7, -2.5, 0.45, 0.55, -3.55, -2.95)); lot.add(M.bronze, bloc(-4.5, -4.3, 0, 0.45, -3.45, -3.05)); lot.add(M.bronze, bloc(-2.9, -2.7, 0, 0.45, -3.45, -3.05));
    const a = point(-3.6, 0, -3.25); monde.obstacles[j].push({ x: a.x, z: a.z, hx: 1.1, hz: 0.32, a: -p.ry, y1: y + 0.55, bas: true });
  }
}
