// La coque, tirée du modèle cite/modeles/vaisseau.glb (« Puddle Jumper Stargate SG1 » par rossrobotics, CC BY 4.0,
// modifié : voir CREDITS.md). Le fichier est une simple surface d'imprimante 3D : on le recale (proue vers -z,
// plancher à 0,27 m), on sépare la trappe arrière et les deux coques de nacelle, on perce le pare-brise.
// Le fichier est chargé une fois par page ; precharger() doit avoir abouti avant creerAbysses().
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { triangles, decouper, plansBoite, souder } from './aretes.js';

const FICHIER = new URL('../../../modeles/vaisseau.glb', import.meta.url).href;
export const SOL = 0.27, MILIEU = 1.45;                    // plancher et mi-hauteur, en repère du modèle
export const CHARNIERE = [0, 0.25, 3.75], PENTE = 0.424;   // bas de la trappe, et son recul par mètre de hauteur
export const COUPE = 2.03;                                  // au-delà : les coques de nacelle
/** Contour intérieur du pare-brise, dans la paroi inclinée z = y − 5,12 (dehors) à y − 4,93 (dedans). */
export const BAIE = [[-1.2, 1.02], [1.2, 1.02], [1.12, 1.78], [0.6, 2.15], [-0.6, 2.15], [-1.12, 1.78]];

let source = null, attente = null;

/** Les plans d'un prisme d'axe z dont la base est un polygone convexe anti-horaire, borné par z − y. */
function prisme(poly, bas, haut) {
  const plans = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length], n = [b[1] - a[1], a[0] - b[0], 0], l = Math.hypot(n[0], n[1]);
    return [[n[0] / l, n[1] / l, 0], (n[0] * a[0] + n[1] * a[1]) / l];
  });
  plans.push([[0, -1, 1], haut], [[0, 1, -1], -bas]);
  return plans;
}

function analyser(geometrie) {
  geometrie.computeBoundingBox();
  const b = geometrie.boundingBox, c = b.getCenter(new THREE.Vector3());
  geometrie.translate(-c.x, -b.min.y, -c.z).rotateY(Math.PI);
  const liste = triangles(geometrie);
  // les pièces séparées du fichier
  const { ids, n } = souder(liste), parent = [...Array(n).keys()];
  const racine = x => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
  for (const t of ids) { parent[racine(t[0])] = racine(t[1]); parent[racine(t[1])] = racine(t[2]); }
  const groupes = new Map();
  liste.forEach((t, i) => { const k = racine(ids[i][0]); (groupes.get(k) ?? groupes.set(k, []).get(k)).push(t); });
  const pieces = [...groupes.values()].sort((a, b) => b.length - a.length);
  const boite = l => { const mi = [1e9, 1e9, 1e9], ma = [-1e9, -1e9, -1e9]; for (const t of l) for (const p of t) for (let a = 0; a < 3; a++) { mi[a] = Math.min(mi[a], p[a]); ma[a] = Math.max(ma[a], p[a]); } return { mi, ma }; };
  let corps = pieces[0];
  let trappe = null; const barres = [];
  for (const l of pieces.slice(1)) {
    const { mi, ma } = boite(l);
    if (!trappe && mi[2] > 3 && ma[1] > 2) trappe = l;
    else if (l.length > 100) barres.push(l);            // les barres des nacelles
    else corps = corps.concat(l);
  }
  if (!trappe || barres.length !== 2) throw new Error('vaisseau.glb : pièces inattendues');
  // les deux coques latérales
  const g = decouper(corps, [[[1, 0, 0], -COUPE]]), d = decouper(g.dehors, [[[-1, 0, 0], -COUPE]]);
  const nacelles = { [-1]: g.dedans.concat(barres.find(l => boite(l).ma[0] < 0)), [1]: d.dedans.concat(barres.find(l => boite(l).mi[0] > 0)) };
  corps = d.dehors;
  corps = decouper(corps, prisme(BAIE, -5.3, -4.86)).dehors;                                     // le pare-brise
  for (const s of [-1, 1]) corps = decouper(corps, plansBoite(Math.min(s * 0.42, s * 1.5), Math.max(s * 0.42, s * 1.5), SOL + 0.004, 0.8, 2.42, 3.72)).dehors;  // les blocs qui bouchaient la soute
  return { corps, trappe, nacelles, boites: { nacelle: boite(nacelles[1]), trappe: boite(trappe) } };
}

export function precharger() {
  return attente ??= new GLTFLoader().loadAsync(FICHIER).then(gltf => {
    gltf.scene.updateMatrixWorld(true);
    let g = null;
    gltf.scene.traverse(o => { if (o.isMesh && !g) g = o.geometry.clone().applyMatrix4(o.matrixWorld); o.geometry?.dispose(); o.material?.dispose(); });
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    source = analyser(g);
    return source;
  }).catch(e => { attente = null; throw e; });
}
export function coque() {
  if (!source) throw new Error('vaisseau : appeler et attendre precharger() avant creerAbysses()');
  return source;
}
