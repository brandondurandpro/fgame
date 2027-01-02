// Petits outils de construction partagés par les modules des abysses : fusion par matière, volumes, enseignes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

export const TAU = Math.PI * 2;

/** Rassemble les géométries par matière : un seul maillage par matière (peu d'appels de dessin). */
export function lot() {
  const lots = new Map();
  return {
    add(mat, g, tuile) {
      let h = g.index ? g.toNonIndexed() : g;
      if (h !== g) g.dispose();
      if (!h.attributes.normal) h.computeVertexNormals();
      if (tuile) uvMetres(h, tuile);
      else if (!h.attributes.uv) h.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(h.attributes.position.count * 2), 2));
      for (const k of Object.keys(h.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') h.deleteAttribute(k);
      (lots.get(mat) ?? lots.set(mat, []).get(mat)).push(h);
      return h;
    },
    poser(groupe, ordre = 0) {
      for (const [mat, l] of lots) {
        const g = mergeGeometries(l); l.forEach(x => x.dispose());
        const m = new THREE.Mesh(g, mat); m.renderOrder = ordre; groupe.add(m);
      }
      lots.clear();
      return groupe;
    },
  };
}

/** Coordonnées de texture en mètres, face par face (géométrie non indexée). */
export function uvMetres(g, tuile) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(e.subVectors(a, b)).normalize();
    const plat = Math.abs(n.y) > 0.7, l = Math.hypot(n.x, n.z) || 1;
    [a, b, c].forEach((q, k) => { uv[(i + k) * 2] = (plat ? q.x : (q.x * n.z - q.z * n.x) / l) / tuile; uv[(i + k) * 2 + 1] = (plat ? q.z : q.y) / tuile; });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Pavé aux arêtes cassées : le chanfrein accroche la lumière (les plaques minces restent de simples boîtes). */
export function boite(w, h, d, x = 0, y = 0, z = 0, ry = 0) {
  const c = Math.min(0.025, w * 0.2, h * 0.2, d * 0.2);
  if (c < 0.008) return new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
  const pts = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
    pts.push(new THREE.Vector3(sx * w / 2, sy * (h / 2 - c), sz * (d / 2 - c)), new THREE.Vector3(sx * (w / 2 - c), sy * h / 2, sz * (d / 2 - c)), new THREE.Vector3(sx * (w / 2 - c), sy * (h / 2 - c), sz * d / 2));
  return new ConvexGeometry(pts).rotateY(ry).translate(x, y, z);
}
export const cyl = (r0, r1, h, x = 0, y = 0, z = 0, n = 16, ouvert = false) => new THREE.CylinderGeometry(r0, r1, h, n, 1, ouvert).translate(x, y, z);
export const boule = (r, x = 0, y = 0, z = 0, n = 14) => new THREE.SphereGeometry(r, n, Math.max(6, n * 0.7 | 0)).translate(x, y, z);
/** Tore à plat (dans le plan horizontal). */
export const tore = (R, r, x = 0, y = 0, z = 0, n = 48, arc = TAU) => new THREE.TorusGeometry(R, r, 6, n, arc).rotateX(Math.PI / 2).translate(x, y, z);

const HAUT = new THREE.Vector3(0, 1, 0);
/** Barreau cylindrique d'un point à un autre. */
export function tige(a, b, r, n = 7) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length();
  const g = new THREE.CylinderGeometry(r, r, l, n, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(HAUT, d.normalize()));
  return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
}

/** Polygone horizontal (liste de [x, z]) à la hauteur y, face vers le haut ou le bas, avec d'éventuels trous. */
export function dalle(poly, y, dessus = true, trous = []) {
  const v = ([x, z]) => new THREE.Vector2(x, dessus ? -z : z);
  const s = new THREE.Shape(poly.map(v));
  for (const t of trous) s.holes.push(new THREE.Path(t.map(v)));
  return new THREE.ShapeGeometry(s).rotateX(dessus ? -Math.PI / 2 : Math.PI / 2).translate(0, y, 0);
}

/** Polygone convexe rétréci (d > 0) ou élargi (d < 0) autour de son centre. */
export function retrait(poly, d) {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  return poly.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz); return [x - (x - cx) / l * d, z - (z - cz) / l * d]; });
}

/** Texte peint sur une toile (enseignes, écrans). */
export function enseigne(lignes, { w = 512, h = 128, fond = '#04222c', trait = '#3fe0ff', texte = '#dffbff' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = fond; g.fillRect(0, 0, w, h);
  g.strokeStyle = trait; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lignes.forEach((l, i) => {
    g.fillStyle = i ? trait : texte;
    g.font = `${i ? h * 0.2 : h * 0.34}px system-ui, sans-serif`;
    g.fillText(l, w / 2, lignes.length > 1 ? h * (i ? 0.72 : 0.38) : h / 2, w - 30);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Matière lumineuse sans éclairage ; k > 1 brille franchement après le tone mapping. */
export function lueur(couleur, k = 1.6) {
  const m = new THREE.MeshBasicMaterial({ color: couleur, fog: false });
  m.color.multiplyScalar(k);
  return m;
}
