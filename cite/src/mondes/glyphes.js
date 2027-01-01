// L'écriture de l'anneau, inventée pour Néréide : points, cercles et traits alignés le long d'un rayon.
// Chaque signe est une suite de 3 à 5 éléments ; u : en travers de l'alignement, v : le long.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../../src/util.js';

// élément : longueur occupée (m) et dessin dans le plan (u, v)
const rond = (r, u = 0) => { const s = new THREE.Shape(); s.absarc(u, 0, r, 0, Math.PI * 2, false); return s; };
const anneau = (r0, r1) => { const s = rond(r1), t = new THREE.Path(); t.absarc(0, 0, r0, 0, Math.PI * 2, true); s.holes.push(t); return s; };
const barre = (w, h) => new THREE.Shape([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => new THREE.Vector2(x, y)));
function onde() {
  const a = [], b = [];
  for (let i = 0; i <= 16; i++) { const v = -0.045 + 0.09 * i / 16, u = Math.sin(i / 16 * Math.PI * 2) * 0.018; a.push(new THREE.Vector2(u - 0.007, v)); b.push(new THREE.Vector2(u + 0.007, v)); }
  return new THREE.Shape([...b, ...a.reverse()]);
}
export const ELEMENTS = {
  point: { l: 0.044, formes: () => [rond(0.021)] },
  cercle: { l: 0.06, formes: () => [anneau(0.016, 0.029)] },
  oeil: { l: 0.072, formes: () => [anneau(0.025, 0.035), rond(0.012)] },
  barre: { l: 0.017, formes: () => [barre(0.08, 0.015)] },
  trait: { l: 0.074, formes: () => [barre(0.015, 0.074)] },
  onde: { l: 0.09, formes: () => [onde()] },
  paire: { l: 0.034, formes: () => [rond(0.016, -0.026), rond(0.016, 0.026)] },
  tiret: { l: 0.03, formes: () => [barre(0.014, 0.03)] },
};
const NOMS = Object.keys(ELEMENTS), ECART = 0.018, MAX = 0.33;

/** `n` signes tous différents, tirés d'une graine. */
export function alphabet(n = 36, graine = 1213) {
  const r = rng(graine), vus = new Set(), signes = [];
  while (signes.length < n) {
    const s = [], k = 3 + (r() * 3 | 0); let l = -ECART;
    for (let i = 0; i < 12 && s.length < k; i++) {
      const e = NOMS[r() * NOMS.length | 0];
      if (l + ECART + ELEMENTS[e].l > MAX || (e === s.at(-1) && e !== 'point')) continue;
      s.push(e); l += ECART + ELEMENTS[e].l;
    }
    const cle = s.join(), envers = [...s].reverse().join();
    if (s.length < 3 || !s.some(e => ELEMENTS[e].l >= 0.044 && e !== 'trait' && e !== 'onde') || vus.has(cle) || vus.has(envers)) continue;
    vus.add(cle); signes.push(s);
  }
  return signes;
}

const longueur = s => s.reduce((l, e) => l + ELEMENTS[e].l + ECART, -ECART);

/** Le signe en relief, centré sur l'origine, aligné sur l'axe y. */
export function relief(signe, epaisseur = 0.007) {
  let v = -longueur(signe) / 2; const parts = [];
  for (const e of signe) {
    const { l, formes } = ELEMENTS[e];
    parts.push(new THREE.ExtrudeGeometry(formes(), { depth: epaisseur, bevelEnabled: false, curveSegments: 14 }).translate(0, v + l / 2, 0));
    v += l + ECART;
  }
  return mergeGeometries(parts);
}

/** Le signe peint sur une toile (pupitre), axe v vers le haut, à `px` pixels par mètre. */
export function peindre(g, signe, x, y, px) {
  let v = -longueur(signe) / 2;
  g.save(); g.translate(x, y); g.scale(px, -px);
  for (const e of signe) {
    const { l, formes } = ELEMENTS[e];
    for (const f of formes()) {
      g.beginPath();
      for (const chemin of [f, ...f.holes]) { chemin.getPoints(20).forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x, p.y + v + l / 2)); g.closePath(); }
      g.fill('evenodd');
    }
    v += l + ECART;
  }
  g.restore();
}
