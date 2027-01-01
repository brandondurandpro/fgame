// Volumes de base : profils extrudés par sections, silhouettes de tours et flèche centrale.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Volume fermé passant par des sections {y, w, d, c, x, z, pente, rot, n} : octogone à pans coupés, ou polygone à n côtés. */
export function profil(sections) {
  const pts = sections.map(({ y, w, d = w, c = 0.22, x = 0, z = 0, pente = 0, rot = 0, n }) => {
    const a = w / 2, b = d / 2, k = Math.min(w, d) * c, co = Math.cos(rot), si = Math.sin(rot);
    const plat = n ? Array.from({ length: n }, (_, i) => [Math.cos(-i / n * Math.PI * 2 + Math.PI / 2) * a, Math.sin(-i / n * Math.PI * 2 + Math.PI / 2) * b])
      : [[a - k, b], [a, b - k], [a, -b + k], [a - k, -b], [-a + k, -b], [-a, -b + k], [-a, b - k], [-a + k, b]];
    return plat.map(([u, v]) => [u * co - v * si + x, y + pente * u, u * si + v * co + z]);
  });
  const pos = [], tri = (a, b, c) => pos.push(...a, ...b, ...c), M = pts[0].length;
  for (let s = 0; s + 1 < pts.length; s++) for (let i = 0; i < M; i++) { const j = (i + 1) % M, A = pts[s], B = pts[s + 1]; tri(A[i], A[j], B[j]); tri(A[i], B[j], B[i]); }
  const top = pts[pts.length - 1];
  for (let i = 1; i < M - 1; i++) tri(top[0], top[i], top[i + 1]);
  for (let i = 1; i < M - 1; i++) tri(pts[0][0], pts[0][i + 1], pts[0][i]);   // dessous
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
export const S = (y, w, o = {}) => ({ y, w, ...o });

// silhouettes de tours, hauteur 1 et largeur 1
export function archetypes() {
  const m = list => mergeGeometries(list), rond = (y, w) => S(y, w, { n: 16 });
  return [
    m([profil([S(0, 1), S(0.1, 0.92), S(0.78, 0.7), S(0.86, 0.4)]), profil([S(0.86, 0.08), S(1, 0.02)])]),                                                   // 0 fût biseauté
    m([profil([S(0, 0.5, { d: 0.75, x: -0.28 }), S(0.9, 0.34, { d: 0.5, x: -0.24 }), S(1, 0.06, { d: 0.3, x: -0.15 })]), profil([S(0, 0.46, { d: 0.65, x: 0.28 }), S(0.74, 0.3, { d: 0.45, x: 0.24, pente: -0.25 })]), profil([S(0.52, 0.5, { d: 0.16 }), S(0.56, 0.5, { d: 0.16 })])]), // 1 lames jumelles
    m([profil([S(0, 1.25), S(0.42, 1.2)]), profil([S(0.42, 0.88), S(0.68, 0.84)]), profil([S(0.68, 0.58), S(0.87, 0.5)]), profil([S(0.87, 0.16), S(1, 0.03)])]),   // 2 retraits
    m([profil([S(0, 0.8, { c: 0.3 }), S(0.3, 0.46), S(0.72, 0.3), S(1, 0.015)]), profil([S(0.55, 0.62), S(0.58, 0.62)]), profil([S(0.68, 0.48), S(0.7, 0.48)])]), // 3 aiguille annelée
    profil([S(0, 0.9, { d: 0.55 }), S(0.6, 0.82, { d: 0.5 }), S(0.82, 0.62, { d: 0.4, pente: 0.5 })]),                                                            // 4 biseau
    m([profil([S(0, 0.62, { c: 0.3 }), S(0.93, 0.44, { c: 0.3 }), S(1, 0.14)]), ...[0.42, -0.42].map(x => profil([S(0, 0.3, { d: 0.1, x }), S(0.8, 0.12, { d: 0.08, x: x * 0.55 })])), ...[0.42, -0.42].map(z => profil([S(0, 0.1, { d: 0.3, z }), S(0.66, 0.08, { d: 0.1, z: z * 0.55 })]))]), // 5 noyau à ailettes
    m([profil([rond(0, 0.92), rond(0.76, 0.86), rond(0.82, 0.6), rond(0.87, 0.24)]), ...[0.2, 0.5, 0.74].map(y => profil([rond(y, 1.08), rond(y + 0.022, 1.08)])), profil([S(0.86, 0.05), S(1, 0.015)])]), // 6 ronde à collerettes
    profil(Array.from({ length: 9 }, (_, i) => S(i / 8 * 0.94, 0.98 - i * 0.055, { c: 0.16, rot: i * 0.13 }))),                                                    // 7 torsadée
    m([[0, 0.2, 1], [0.27, -0.14, 0.72], [-0.26, -0.15, 0.55]].map(([x, z, h]) => profil([S(0, 0.5, { x, z, n: 6 }), S(h * 0.9, 0.42, { x, z, n: 6 }), S(h, 0.08, { x, z, n: 6 })]))), // 8 faisceau
  ];
}
/** Silhouettes à noyau plein et sans vide au centre : elles peuvent recevoir une passerelle. */
export const PORTEUSES = new Set([0, 2, 6, 7]);

/** La flèche : trois contreforts effilés autour d'un fût, une couronne en losange et une longue antenne. */
export function fleche() {
  const fut = [
    profil([S(46, 124), S(62, 116), S(74, 84)]),
    profil([S(70, 66, { c: 0.29 }), S(190, 40, { c: 0.29 }), S(286, 24, { c: 0.29 })]),
  ];
  const clair = [
    profil([S(150, 48), S(160, 48), S(164, 34)]),
    profil([S(276, 22), S(312, 52, { c: 0.29 }), S(322, 52, { c: 0.29 }), S(352, 20)]),
    profil([S(352, 13), S(378, 10)]), profil([S(378, 20), S(384, 18), S(392, 5)]), profil([S(388, 4), S(452, 0.8)]),
  ];
  const lames = [];
  for (let i = 0; i < 3; i++) {
    const tour = new THREE.Matrix4().makeRotationY(i * Math.PI * 2 / 3 + 0.5);
    lames.push(profil([S(46, 40, { d: 13, x: 62, c: 0.1 }), S(130, 26, { d: 11, x: 42, c: 0.1 }), S(228, 13, { d: 8, x: 24, c: 0.1 }), S(262, 2, { d: 3, x: 20, c: 0.1 })]).applyMatrix4(tour));
    lames.push(profil([S(314, 9, { d: 5, x: 21 }), S(350, 5, { d: 4, x: 28 }), S(372, 0.6, { x: 30 })]).applyMatrix4(tour));
  }
  return { fut: mergeGeometries(fut), clair: mergeGeometries(clair), lames: mergeGeometries(lames), feu: profil([S(313, 53.5, { c: 0.29 }), S(318, 53.5, { c: 0.29 })]) };
}
