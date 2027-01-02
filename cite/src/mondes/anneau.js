// L'anneau de Néréide : un grand anneau debout sur son estrade, qui mène à d'autres planètes.
// Module autonome : aucune écoute d'événement, aucune lumière ajoutée à la scène (tout ce qui brille est émissif).
//
// API
//   const a = creerAnneau({ scene, position: Vector3 (le sol sous le centre), cap = 0 (la face avant regarde +z tourné de cap),
//                           rayon = 3.2 (extérieur, en m), destinations: [{ id, nom, teinte }], aniso = 8, pupitre = true, ombres = true })
//   a.actualiser(dt, posPieds)  → null, ou { destination } la frame où le personnage franchit l'anneau ouvert
//   a.touche(code, posPieds)    → true si la touche a servi (KeyE au pupitre, puis Digit1…9)
//   a.invite(posPieds)          → texte HTML à afficher, ou ''
//   a.composer(id) · a.ouvrir(id) (sans composition) · a.fermer() · a.reinitialiser() · a.etat ('repos' | 'composition' | 'ouvert')
//   Physique : a.envelopper(monde) → monde (sol, plafond, pousser, plein) augmenté de l'estrade et du métal.
//              Ou bien : a.disques et a.obstacles au format de monde.js (les obstacles sont `bas` : la caméra est
//              alors arrêtée par a.plein(q, pieds), à ajouter au test du monde).
//   La physique de l'anneau n'agit qu'entre son sol et son sommet (monde à étages). Avec a.disques / a.obstacles, les
//   ranger dans les listes du seul niveau qui porte l'anneau.
//   a.arrivee { x, y, z, yaw } : où poser un voyageur (devant l'anneau, dos à lui ; cap = yaw + π)
//   a.group · a.pupitrePos · a.centre · a.solY · a.estrade (Group) · a.dispose()
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../../src/util.js';
import { usure, pierre, toile, texture, liberer } from './textures.js';
import { alphabet, relief, peindre } from './glyphes.js';
import { creerPassage } from './passage.js';
import { MARCHE, pousserHors, dansObstacle, solDisques, TAILLE, RAYON } from './physique.js';

const TAU = Math.PI * 2, DEG = Math.PI / 180;
// cotes de l'anneau dessiné au rayon 3,2 m (mis à l'échelle ensuite)
const R = 3.2, RI = 2.34, DEMI_EP = 0.22, HAUT = 0.9, ENFONCE = 0.2;
export const CY = HAUT + RI - ENFONCE;            // hauteur du centre au-dessus du sol
const NOEUDS = 9, CASES = 36, TUILE = 1.1;
const angleNoeud = k => Math.PI / 2 - k * TAU / NOEUDS;
const angleCase = c => angleNoeud(c >> 2) - (9.5 + 7 * (c & 3)) * DEG;
const ORDRE = [1, 2, 3, 4, 5, 6, 7, 8, 0];        // les nœuds se verrouillent dans le sens des aiguilles, le sommet en dernier

// ------------------------------------------------------------------ géométrie
/** Point à la distance r du centre, à l'angle d (radians) de l'axe +y, positif vers +x. */
const P = (r, d) => new THREE.Vector2(r * Math.sin(d), r * Math.cos(d));
const forme = pts => new THREE.Shape(pts);

function uvPlan(g) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / TUILE + p.getZ(i) * 0.4; uv[i * 2 + 1] = p.getY(i) / TUILE + p.getZ(i) * 0.4; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
/** Relief chanfreiné posé à la hauteur z (le dessus est à z + h). */
function extrude(shape, z, h, chanfrein = 0.01) {
  const b = Math.min(chanfrein, h * 0.45);
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, h - b), curveSegments: 10, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3 });
  return uvPlan(toCreasedNormals(g.translate(0, 0, z), 38 * DEG));
}
/** Contour d'une case : côtés rayonnants, bouts arrondis. */
function contour(a, r0, r1, dehors, dedans) {
  const pts = [], N = 14;
  for (let i = 0; i <= N; i++) { const f = -Math.PI / 2 + Math.PI * i / N; pts.push(P(r1 - dehors * (1 - Math.cos(f)), a * Math.sin(f))); }
  for (let i = N; i >= 0; i--) { const f = -Math.PI / 2 + Math.PI * i / N; pts.push(P(r0 + dedans * (1 - Math.cos(f)), a * Math.sin(f))); }
  return pts;
}
/** Arche ouverte vers le centre : deux montants et un cintre. */
function cintre(a, ai, r0, r1, ri, dehors, dedans) {
  const haut = (demi, r, creux, s) => Array.from({ length: 15 }, (_, i) => { const f = s * (-Math.PI / 2 + Math.PI * i / 14); return P(r - creux * (1 - Math.cos(f)), demi * Math.sin(f)); });
  return forme([P(r0, -a), ...haut(a, r1, dehors, 1), P(r0, a), P(r0, ai), ...haut(ai, ri, dedans, -1), P(r0, -ai)]);
}
const cylindreZ = (r, z, h, x, y, n = 14) => uvPlan(new THREE.CylinderGeometry(r, r * 1.12, h, n).rotateX(Math.PI / 2).translate(x, y, z + h / 2).toNonIndexed());
const boite = (w, h, d) => new THREE.BoxGeometry(w, h, d).toNonIndexed();
const tube = (pts, r, n = 20) => uvPlan(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 8).toNonIndexed());

/** Géométrie symétrique par rapport au plan z = 0 (la face arrière). */
function miroir(g) {
  const m = g.clone().scale(1, 1, -1);
  for (const att of Object.values(m.attributes)) {
    const a = att.array, n = att.itemSize;
    for (let i = 0; i < att.count; i += 3) for (let k = 0; k < n; k++) { const x = a[(i + 1) * n + k]; a[(i + 1) * n + k] = a[(i + 2) * n + k]; a[(i + 2) * n + k] = x; }
  }
  return m;
}

/** Surface de révolution autour de z : segments [r0, z0, r1, z1, matière] à arêtes vives, lisses dans le tour. */
function tourner(lot, profil, n = 360) {
  let long = 0;
  for (const [r0, z0, r1, z1, mat] of profil) {
    const dr = r1 - r0, dz = z1 - z0, l = Math.hypot(dr, dz), nr = -dz / l, nz = dr / l;
    const rep = Math.max(1, Math.round(TAU * (r0 + r1) / 2 / TUILE)), pos = [], nor = [], uv = [];
    const v0 = long / TUILE, v1 = (long + l) / TUILE; long += l;
    const sommet = (r, z, i, v) => { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); pos.push(r * c, r * s, z); nor.push(nr * c, nr * s, nz); uv.push(i / n * rep, v); };
    for (let i = 0; i < n; i++) {
      sommet(r0, z0, i, v0); sommet(r1, z1, i, v1); sommet(r1, z1, i + 1, v1);
      sommet(r0, z0, i, v0); sommet(r1, z1, i + 1, v1); sommet(r0, z0, i + 1, v0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    lot.add(mat, g);
  }
}

function lotir() {
  const lots = new Map();
  return {
    add(mat, g) { (lots.get(mat) ?? lots.set(mat, []).get(mat)).push(g); },
    poser(groupe) {
      for (const [mat, l] of lots) { const g = mergeGeometries(l); l.forEach(x => x.dispose()); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; groupe.add(m); }
    },
  };
}
/** Numéro de case (ou de nœud) porté par chaque sommet, pour l'allumer. */
const numero = (g, n) => { g.setAttribute('aCase', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(n), 1)); return g; };

// ------------------------------------------------------------------ matières
/** Matière dont chaque case s'allume à part : uEclat[aCase] pondère la couleur de lumière. */
function allumable(params, eclats, { repos, teinte, gain, blanc = false }) {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = s => {
    s.uniforms.uEclat = { value: eclats };
    s.vertexShader = 'attribute float aCase; varying float vEclat; uniform float uEclat[45];\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEclat = uEclat[int(aCase + 0.5)];');
    const allume = blanc
      ? `totalEmissiveRadiance = mix(vec3(0.93, 0.96, 1.0), vec3(${teinte}), smoothstep(1.3, 2.2, vEclat)) * vEclat;`
      : `totalEmissiveRadiance = vec3(${repos}) + vec3(${teinte}) * vEclat * ${gain.toFixed(2)};`;
    s.fragmentShader = 'varying float vEclat;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', allume);
  };
  m.customProgramCacheKey = () => 'anneau' + repos + teinte + gain + blanc;
  return m;
}

function matieres(aniso, eclats) {
  const t = usure(aniso);
  const metal = (color, metalness, roughness, force = 0.55, o = {}) => new THREE.MeshStandardMaterial({
    color, metalness, roughness, ...t, normalScale: new THREE.Vector2(force, force), ...o,
  });
  return {
    acier: metal(0x8a909d, 0.74, 0.55, 0.35),
    clair: metal(0xb9c0cd, 0.76, 0.44, 0.35),
    sombre: metal(0x626873, 0.68, 0.62, 0.45),
    levre: metal(0x5a5f6b, 0.78, 0.36, 0.16),
    or: metal(0xd9a96a, 1, 0.4, 0.4),
    glyphe: allumable({ color: 0xc4cad4, metalness: 0.25, roughness: 0.42 }, eclats, { repos: '0.2, 0.22, 0.25', teinte: '0.45, 0.85, 1.0', gain: 2.6 }),
    fond: allumable({ color: 0x70767f, metalness: 0.65, roughness: 0.55, ...t, normalScale: new THREE.Vector2(0.5, 0.5) }, eclats, { repos: '0.0, 0.0, 0.0', teinte: '0.1, 0.42, 0.75', gain: 0.55 }),
    lumiere: allumable({ color: 0x2a2e36, metalness: 0.1, roughness: 0.35 }, eclats, { repos: '0.0, 0.0, 0.0', teinte: '0.55, 0.92, 1.0', gain: 1, blanc: true }),
  };
}

// ------------------------------------------------------------------ construction de l'anneau
function construire(M, signes) {
  const groupe = new THREE.Group(), lot = lotir(), face = lotir();   // lot : fait le tour ; face : recopiée à l'arrière

  // le corps : lèvre intérieure lisse, rainures, fond des cases, bandeau extérieur (face avant, z > 0)
  const profil = [
    [RI, 0, RI, 0.17, M.levre], [RI, 0.17, 2.38, 0.22, M.levre], [2.38, 0.22, 2.462, 0.22, M.levre], [2.462, 0.22, 2.478, 0.24, M.acier],
    [2.478, 0.24, 2.494, 0.24, M.clair], [2.494, 0.24, 2.506, 0.17, M.sombre], [2.506, 0.17, 2.522, 0.17, M.sombre], [2.522, 0.17, 2.536, 0.214, M.acier],
    [2.536, 0.214, 2.55, 0.214, M.clair], [2.55, 0.214, 2.56, 0.17, M.acier], [2.56, 0.17, 3.05, 0.17, M.sombre], [3.05, 0.17, 3.07, 0.232, M.acier],
    [3.07, 0.232, 3.09, 0.232, M.clair], [3.09, 0.232, 3.1, 0.212, M.acier], [3.1, 0.212, 3.175, 0.212, M.sombre], [3.175, 0.212, R, 0.185, M.clair],
    [R, 0.185, R, 0, M.acier],
  ];
  tourner(face, profil);

  // les 36 cases : arche saillante, dalle en creux, signe en relief
  const gArche = extrude(cintre(3.34 * DEG, 2.72 * DEG, 2.53, 3.045, 2.998, 0.2, 0.175), 0.17, 0.082, 0.014);
  const gDalle = extrude(forme(contour(2.2 * DEG, 2.58, 2.955, 0.115, 0.045)), 0.17, 0.038, 0.012);
  const liseuse = forme(contour(2.2 * DEG, 2.58, 2.955, 0.115, 0.045)); liseuse.holes.push(new THREE.Path(contour(1.9 * DEG, 2.594, 2.937, 0.1, 0.036)));
  const gLiseuse = extrude(liseuse, 0.2, 0.014, 0.004);
  for (let c = 0; c < CASES; c++) {
    const rz = angleCase(c) - Math.PI / 2, tourne = g => g.clone().rotateZ(rz);
    face.add(M.acier, tourne(gArche));
    face.add(M.fond, numero(tourne(gDalle), c));
    face.add(M.clair, tourne(gLiseuse));
    face.add(M.glyphe, numero(uvPlan(relief(signes[c])).scale(0.84, 0.84, 1).translate(0, 2.765, 0.208).rotateZ(rz), c));
  }

  // les 9 nœuds, dessinés au sommet puis tournés
  const pieces = lotir(), un = [];
  const ajouter = (mat, g, num) => un.push([mat, g, num]);
  const polaire = (liste, s = 1) => forme(liste.map(([r, d]) => P(r, s * d * DEG)));
  ajouter(M.sombre, extrude(polaire([[2.53, -5.7], [3.08, -5.7], [3.08, 5.7], [2.53, 5.7]]), 0.17, 0.045, 0.01));
  for (const s of [-1, 1]) {
    // joues courbes du creux
    ajouter(M.clair, tube([[2.56, 2.1], [2.63, 3.2], [2.72, 3.8], [2.81, 3.2], [2.88, 2.1]].map(([r, d]) => { const p = P(r, s * d * DEG); return new THREE.Vector3(p.x, p.y, 0.222); }), 0.016));
    ajouter(M.acier, tube([[2.55, 4.1], [2.66, 5.4], [2.78, 5.6], [2.9, 4.6]].map(([r, d]) => { const p = P(r, s * d * DEG); return new THREE.Vector3(p.x, p.y, 0.232); }), 0.022));
    // platine claire portant les barrettes
    ajouter(M.clair, extrude(polaire([[3.196, 3.5], [3.196, 7], [3.196, 11.6], [3.11, 11.9], [3.075, 10], [2.99, 7.6], [2.915, 5.4], [2.885, 2.3], [2.92, 1.25], [3.0, 1.75], [3.1, 2.65]], s), 0.17, 0.1, 0.016));
    for (const [r, d0, d1] of [[3.135, 5.4, 9.9], [3.047, 3.7, 7.0], [2.958, 2.5, 4.8]]) {
      ajouter(M.sombre, extrude(polaire([[r - 0.031, d0 - 0.25], [r + 0.031, d0 - 0.25], [r + 0.031, d1 + 0.25], [r - 0.031, d1 + 0.25]], s), 0.25, 0.026, 0.005));
      const pas = (d1 - d0) / 4;
      for (let i = 0; i < 4; i++) ajouter(M.lumiere, extrude(polaire([[r - 0.022, d0 + i * pas + 0.03], [r + 0.022, d0 + i * pas + 0.1], [r + 0.022, d0 + (i + 1) * pas - 0.03], [r - 0.022, d0 + (i + 1) * pas - 0.1]], s), 0.27, 0.012, 0.003), 'noeud');
    }
    // sangle en V et ses clous dorés
    const v = [P(3.2, s * 4.3 * DEG), P(3.2, s * 2.85 * DEG), P(2.872, 0), P(2.83, s * 0.6 * DEG)];
    ajouter(M.sombre, extrude(forme(v), 0.17, 0.112, 0.012));
    for (let i = 0; i < 5; i++) { const f = (i + 0.4) / 5, p = P(3.18 - f * 0.31, s * (3.55 * (1 - f) + 0.15) * DEG); ajouter(M.or, cylindreZ(0.0145, 0.28, 0.012, p.x, p.y)); }
    // fines nervures entre nœud et cases
    ajouter(M.clair, tube([[2.54, 5.75], [3.06, 5.9]].map(([r, d]) => { const p = P(r, s * d * DEG); return new THREE.Vector3(p.x, p.y, 0.19); }), 0.009, 2));
  }
  ajouter(M.clair, extrude(polaire([[3.19, -2.75], [3.19, 2.75], [2.905, 0]]), 0.17, 0.084, 0.008));
  ajouter(M.lumiere, extrude(polaire([[3.168, -2.25], [3.168, 2.25], [2.945, 0]]), 0.25, 0.022, 0.008), 'noeud');
  ajouter(M.clair, uvPlan(new THREE.CylinderGeometry(0.023, 0.023, 0.21, 12).translate(0, 2.775, 0.235).toNonIndexed()));
  for (const y of [2.69, 2.86]) ajouter(M.acier, uvPlan(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 12).translate(0, y, 0.232).toNonIndexed()));
  const V = (x, y) => new THREE.Vector2(x, y);
  ajouter(M.acier, extrude(forme([V(-0.165, 2.482), V(0.165, 2.482), V(0.165, 2.545), V(0.1, 2.575), V(-0.1, 2.575), V(-0.165, 2.545)]), 0.17, 0.095, 0.012));
  ajouter(M.clair, extrude(forme([V(-0.1, 2.482), V(0.1, 2.482), V(0.056, 2.7), V(-0.056, 2.7)]), 0.17, 0.118, 0.014));
  const pince = forme([V(-0.034, 2.505), V(0.034, 2.505), V(0.034, 2.578)]); pince.absarc(0, 2.578, 0.034, 0, Math.PI, false);
  ajouter(M.or, extrude(pince, 0.28, 0.022, 0.008));
  for (let k = 0; k < NOEUDS; k++) {
    const rz = angleNoeud(k) - Math.PI / 2;
    for (const [mat, g, num] of un) { const c = g.clone().rotateZ(rz); pieces.add(mat, num === 'noeud' ? numero(c, CASES + k) : c); }
    // treillis croisé du bandeau extérieur, entre deux nœuds
    for (let d = 12.4; d < 28; d += 1.55) for (const s of [-1, 1]) {
      const p = P(3.138, d * DEG);
      face.add(M.clair, uvPlan(boite(0.009, 0.105, 0.016).rotateZ(s * 42 * DEG).translate(p.x, p.y, 0.214).rotateZ(rz)));
    }
  }
  un.forEach(([, g]) => g.dispose());
  pieces.poser({ add: m => { face.add(m.material, m.geometry); } });
  for (let d = 0; d < 360; d += 10) face.add(M.sombre, uvPlan(boite(0.008, 0.084, 0.006).translate(0, 2.422, 0.222).rotateZ((d + 5) * DEG)));

  // la face avant, puis son reflet à l'arrière
  const avant = new THREE.Group(); face.poser(avant);
  for (const m of [...avant.children]) {
    lot.add(m.material, m.geometry.index ? m.geometry.toNonIndexed() : m.geometry);
    lot.add(m.material, miroir(m.geometry));
  }
  lot.poser(groupe);

  // tranche extérieure striée (hors des nœuds)
  const stries = [];
  for (let d = 0; d < 360; d += 1.25) {
    const ecart = (((d - 90) % 40) + 40) % 40;
    if (ecart < 6.5 || ecart > 33.5) continue;
    stries.push(uvPlan(boite(0.028, 0.03, 0.34).translate(0, R + 0.008, 0).rotateZ(d * DEG)));
  }
  for (const z of [-0.185, 0, 0.185]) stries.push(uvPlan(new THREE.TorusGeometry(R + 0.004, 0.014, 6, 300).translate(0, 0, z).toNonIndexed()));
  const tranche = new THREE.Mesh(mergeGeometries(stries), M.clair); tranche.castShadow = true; stries.forEach(g => g.dispose()); groupe.add(tranche);
  gArche.dispose(); gDalle.dispose(); gLiseuse.dispose();
  return groupe;
}

// ------------------------------------------------------------------ estrade et pupitre
const MARCHES = [[4.9, 0.3], [4.4, 0.6], [3.9, HAUT]];

function construireEstrade(aniso) {
  const t = pierre(aniso, false), g = new THREE.Group(), lot = lotir();
  const basalte = new THREE.MeshStandardMaterial({ color: 0x4a4e59, ...t, roughness: 0.72, metalness: 0.2 });
  const usureT = usure(aniso);
  const metal = new THREE.MeshStandardMaterial({ color: 0x7a818f, metalness: 0.85, roughness: 0.5, ...usureT });
  const filet = new THREE.MeshStandardMaterial({ color: 0x0a1418, emissive: 0x5fd4ff, emissiveIntensity: 1.3 });
  for (const [r, y] of MARCHES) {
    const c = new THREE.CylinderGeometry(r, r + 0.015, 0.3, 96).translate(0, y - 0.15, 0), uv = c.attributes.uv, p = c.attributes.position, n = c.attributes.normal;
    for (let i = 0; i < uv.count; i++) if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2); else uv.setXY(i, uv.getX(i) * Math.round(TAU * r / 2), uv.getY(i) * 0.15);
    lot.add(basalte, c.toNonIndexed());
    lot.add(metal, new THREE.TorusGeometry(r - 0.02, 0.025, 8, 128).rotateX(Math.PI / 2).translate(0, y, 0).toNonIndexed());
    lot.add(filet, new THREE.TorusGeometry(r - 0.11, 0.009, 6, 128).rotateX(Math.PI / 2).translate(0, y + 0.002, 0).toNonIndexed());
  }
  // berceaux qui enserrent le pied de l'anneau
  for (const s of [-1, 1]) {
    const berceau = new THREE.Shape([[1.5, 0], [2.6, 0], [2.6, 0.24], [2.35, 0.5], [1.85, 0.5], [1.5, 0.12]].map(([x, y]) => new THREE.Vector2(s * x, y)));
    lot.add(metal, extrude(berceau, -0.48, 0.96, 0.05).translate(0, HAUT, 0));
    for (const z of [-0.49, 0.49]) lot.add(filet, boite(0.5, 0.03, 0.02).translate(s * 2.1, HAUT + 0.22, z));
  }
  lot.poser(g);
  return g;
}

function construirePupitre(aniso, destinations, signes) {
  const g = new THREE.Group(), lot = lotir(), t = usure(aniso);
  const metal = new THREE.MeshStandardMaterial({ color: 0x737a88, metalness: 0.85, roughness: 0.5, ...t });
  const or = new THREE.MeshStandardMaterial({ color: 0xc79c62, metalness: 1, roughness: 0.35 });
  const profil = [[0.001, 0], [0.42, 0], [0.42, 0.07], [0.3, 0.12], [0.13, 0.22], [0.1, 0.75], [0.17, 0.92], [0.001, 0.92]].map(([r, y]) => new THREE.Vector2(r, y));
  lot.add(metal, toCreasedNormals(new THREE.LatheGeometry(profil, 10), 0.6));
  lot.add(metal, boite(0.86, 0.09, 0.66).rotateX(0.5).translate(0, 1.02, 0));
  lot.add(or, new THREE.TorusGeometry(0.11, 0.016, 8, 24).rotateX(Math.PI / 2).translate(0, 0.74, 0).toNonIndexed());
  lot.poser(g);
  const c = toile(1024, 768), x = c.getContext('2d'), tex = texture(c, { srgb: true, repete: false, aniso });
  const ecran = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  ecran.rotation.x = -Math.PI / 2 + 0.5; ecran.position.set(0, 1.02 + 0.047 * Math.cos(0.5), 0.047 * Math.sin(0.5)); g.add(ecran);
  function dessiner(choix, texte) {
    x.fillStyle = '#061018'; x.fillRect(0, 0, 1024, 768);
    x.strokeStyle = '#c79c62'; x.lineWidth = 6; x.strokeRect(14, 14, 996, 740);
    x.fillStyle = '#9fe6ff'; x.textAlign = 'center'; x.font = '54px Georgia, serif'; x.fillText(texte, 512, 90);
    destinations.forEach((d, i) => {
      const y = 190 + i * Math.min(150, 540 / destinations.length), sel = d.id === choix;
      x.fillStyle = sel ? '#12394a' : '#0b1c27'; x.fillRect(40, y - 62, 944, 124);
      x.fillStyle = sel ? '#ffffff' : '#cfeaf5'; x.textAlign = 'left'; x.font = 'bold 70px Georgia, serif'; x.fillText(String(i + 1), 74, y + 24);
      x.font = '50px Georgia, serif'; x.fillText(d.nom, 160, y + 16);
      x.fillStyle = sel ? '#9ff3ff' : '#6f98ab';
      d.adresse.slice(0, 5).forEach((n, k) => peindre(x, signes[n], 640 + k * 74, y, 320));
    });
    tex.needsUpdate = true;
  }
  return { group: g, dessiner };
}

// ------------------------------------------------------------------ l'anneau vivant
const grainer = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
/** Neuf cases différentes, propres à la destination. */
export function adresse(id) {
  const r = rng(grainer(id)), libres = Array.from({ length: CASES }, (_, i) => i);
  return Array.from({ length: NOEUDS }, () => libres.splice(r() * libres.length | 0, 1)[0]);
}

const PAS = 0.55;                     // secondes par signe composé

export function creerAnneau({ scene, position = new THREE.Vector3(), cap = 0, rayon = R, destinations = [], aniso = 8, pupitre = true, ombres = true } = {}) {
  const k = rayon / R, signes = alphabet(CASES);
  const dests = destinations.map(d => ({ teinte: 0x7fd8ff, ...d, adresse: adresse(d.id) }));
  const eclats = new Array(45).fill(0), M = matieres(aniso, eclats);
  for (let i = 0; i < NOEUDS; i++) eclats[CASES + i] = 1.2;

  const group = new THREE.Group(); group.position.copy(position); group.rotation.y = cap; group.scale.setScalar(k); scene.add(group);
  const anneau = construire(M, signes); anneau.position.y = CY; group.add(anneau);
  const passage = creerPassage(RI + 0.02); anneau.add(passage.mesh); passage.mesh.renderOrder = 2;
  // fine couronne de tirets dans la rainure : elle tourne pendant la composition
  const filament = new THREE.MeshStandardMaterial({ color: 0x0a1014, emissive: 0x8fe8ff, emissiveIntensity: 0 });
  const arcs = mergeGeometries(Array.from({ length: 18 }, (_, i) => new THREE.RingGeometry(2.508, 2.521, 8, 1, i / 18 * TAU, TAU / 18 * (i % 3 ? 0.35 : 0.72))));
  const couronnes = [0.173, -0.173].map(z => { const m = new THREE.Mesh(arcs, filament); m.position.z = z; if (z < 0) m.rotation.y = Math.PI; anneau.add(m); return m; });
  const estrade = construireEstrade(aniso); group.add(estrade);

  // --- repères et physique (monde) ---
  const c = Math.cos(cap), s = Math.sin(cap), y0 = position.y, solY = y0 + HAUT * k;
  const versMonde = (lx, lz) => ({ x: position.x + k * (lx * c + lz * s), z: position.z + k * (-lx * s + lz * c) });
  const versLocal = (x, z) => { const ex = (x - position.x) / k, ez = (z - position.z) / k; return { x: ex * c - ez * s, z: ex * s + ez * c }; };
  const disques = MARCHES.map(([r, y]) => ({ x: position.x, z: position.z, r: r * k, y: y0 + y * k }));
  // les deux montants ; l'ouverture reste libre (`bas` : la caméra est traitée par plein(), à la forme exacte)
  const obstacles = [-1, 1].map(cote => ({ ...versMonde(cote * 2.14, 0), hx: 1.09 * k, hz: 0.3 * k, a: -cap, y1: y0 + (CY + R) * k, bas: true }));
  const pupitrePos = new THREE.Vector3(), LP = { x: 3.55, z: 4.55 };
  let ecran = null;
  if (pupitre) {
    const w = versMonde(LP.x, LP.z); pupitrePos.set(w.x, y0, w.z);
    ecran = construirePupitre(aniso, dests, signes); group.add(ecran.group); ecran.group.position.set(LP.x, 0, LP.z); ecran.group.rotation.y = 0.35;
    obstacles.push({ x: w.x, z: w.z, r: 0.45 * k, y1: y0 + 1.15 * k });
  }
  group.traverse(o => { if (o.isMesh && !ombres) o.castShadow = o.receiveShadow = false; });

  // tout ceci ne vaut qu'à la hauteur de l'anneau : un monde à étages ne doit rien sentir dessus ni dessous
  const sommet = y0 + (CY + R) * k, ailleurs = pieds => pieds < y0 - 0.5 || pieds > sommet;
  function plein(q, pieds) {
    if (q.y < y0 - 0.1 || q.y > sommet + 0.3) return false;
    const l = versLocal(q.x, q.z), h = (q.y - y0) / k, d = Math.hypot(l.x, h - CY);
    if (Math.abs(l.z) < 0.4 && d > RI - 0.05 && d < R + 0.12) return true;
    if (disques.some(d2 => q.y < d2.y + 0.15 && Math.hypot(q.x - d2.x, q.z - d2.z) < d2.r)) return true;
    return obstacles.some(o => !o.bas && dansObstacle(q, o));
  }
  const sol = (x, z, pieds) => ailleurs(pieds) ? -Infinity : solDisques(x, z, pieds, disques);
  function plafond(x, z, pieds) {
    if (ailleurs(pieds)) return Infinity;
    const l = versLocal(x, z), corde = RI * RI - l.x * l.x;
    // sous le haut de l'anneau, on ne saute pas à travers le métal
    return Math.abs(l.z) < 0.4 && corde > 0 && pieds < y0 + CY * k ? y0 + (CY + Math.sqrt(corde)) * k : Infinity;
  }
  function pousser(p, pieds) {
    if (ailleurs(pieds)) return;
    pousserHors(p, pieds, obstacles);
    // dans l'épaisseur de l'anneau, la tête non plus ne traverse pas la courbe intérieure
    const l = versLocal(p.x, p.z), tete = (pieds - y0) / k + TAILLE / k, r = RAYON / k;
    if (Math.abs(l.z) < DEMI_EP + r && Math.abs(l.x) < RI && tete > CY) {
      const demi = Math.sqrt(Math.max(0, RI * RI - (tete - CY) ** 2)) - 0.1;
      if (Math.abs(l.x) > demi) { const w = versMonde(Math.sign(l.x) * demi, l.z); p.x = w.x; p.z = w.z; }
    }
  }

  // --- composition et passage ---
  let etat = 'repos', menu = false, dest = null, t = 0, horloge = 0, ouverture = 0, precedent = null, depart = 0, rot = 0, fin = 0;
  const titre = () => etat === 'composition' ? 'Composition…' : etat === 'ouvert' ? 'Passage ouvert' : 'Choisir une destination';
  const afficher = () => ecran?.dessiner(etat === 'repos' ? null : dest?.id, titre());
  function eteindre() { eclats.fill(0, 0, CASES); for (let i = 0; i < NOEUDS; i++) eclats[CASES + i] = etat === 'repos' ? 1.2 : 0.14; }
  function composer(id) {
    const d = dests.find(x => x.id === id); if (!d || etat !== 'repos') return false;
    dest = d; etat = 'composition'; menu = false; t = 0; depart = 0; passage.uniforms.uTeinte.value.set(d.teinte); filament.emissive.set(d.teinte); eteindre(); afficher();
    return true;
  }
  function ouvrir(id) {
    fermer(); if (!composer(id)) return false;
    t = NOEUDS * PAS + 0.4; actualiser(0, null); ouverture = 1; passage.actualiser(horloge, 1);
    return true;
  }
  function fermer() { if (etat === 'repos') return; etat = 'repos'; fin = ouverture; eteindre(); afficher(); }
  function reinitialiser() { etat = 'repos'; menu = false; ouverture = fin = 0; precedent = null; filament.emissiveIntensity = 0; eteindre(); passage.actualiser(horloge, 0); afficher(); }

  /** La lumière court de case en case et s'arrête sur chaque signe de l'adresse. */
  function composition() {
    const n = Math.min(NOEUDS, Math.floor(t / PAS)), f = (t - n * PAS) / PAS;
    eteindre();
    for (let i = 0; i < n; i++) { eclats[dest.adresse[i]] = 1; eclats[CASES + ORDRE[i]] = 2.6; }
    if (n < NOEUDS) {
      const de = n ? dest.adresse[n - 1] : depart, a = dest.adresse[n], sens = n % 2 ? -1 : 1;
      const chemin = ((sens * (a - de)) % CASES + CASES) % CASES || CASES;
      const e = Math.min(1, f / 0.85), tete = chemin * e * e * (3 - 2 * e);
      for (let q = 0; q < 6; q++) { const p = tete - q; if (p < 0) break; const cas = ((de + sens * Math.round(p)) % CASES + CASES) % CASES; eclats[cas] = Math.max(eclats[cas], (1 - q / 6) * 0.75); }
      rot += sens * Math.sin(Math.PI * e) * 0.05;
    } else if (t > NOEUDS * PAS + 0.35) { etat = 'ouvert'; t = 0; afficher(); }
  }

  function actualiser(dt, pos) {
    horloge += dt; t += dt;
    if (etat === 'composition') composition();
    if (etat === 'ouvert') {
      ouverture = Math.min(1, ouverture + dt / 1.5);
      for (let i = 0; i < NOEUDS; i++) { eclats[CASES + i] = 2.3 + Math.sin(horloge * 3 - i * 0.7) * 0.3; eclats[dest.adresse[i]] = 0.85 + Math.sin(horloge * 3 - i * 0.7) * 0.15; }
      rot += dt * 0.25;
      if (t > 60) fermer();
    } else if (etat === 'repos' && fin > 0) { fin = ouverture = Math.max(0, fin - dt / 0.6); }
    filament.emissiveIntensity = etat === 'repos' ? 2 * fin : 1.8;
    couronnes[0].rotation.z = rot; couronnes[1].rotation.z = rot;
    passage.actualiser(horloge, ouverture);
    if (!pos) return null;
    const l = versLocal(pos.x, pos.z), ici = { x: l.x, z: l.z, h: (pos.y - y0) / k + 1 / k };
    let res = null;
    // franchissement : le plan de l'anneau est traversé dans l'ouverture, d'un pas normal (pas d'une téléportation)
    if (precedent && etat === 'ouvert' && ouverture > 0.85 && Math.sign(precedent.z || 1e-9) !== Math.sign(ici.z || 1e-9) && Math.abs(precedent.z - ici.z) < 1.5
      && Math.hypot(ici.x, ici.h - CY) < RI) res = { destination: dest };
    precedent = ici;
    if (menu && distPupitre(pos) > 3) menu = false;
    return res;
  }

  const distPupitre = p => pupitre && Math.abs(p.y - y0) < 1.5 ? Math.hypot(p.x - pupitrePos.x, p.z - pupitrePos.z) : Infinity;
  function touche(code, pos) {
    if (distPupitre(pos) > 2.2 * Math.max(1, k)) return false;
    if (code === 'KeyE') { if (etat === 'repos') menu = !menu; else fermer(); return true; }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1];
    if (n && menu && dests[n - 1]) { composer(dests[n - 1].id); return true; }
    return false;
  }
  function invite(pos) {
    const pres = distPupitre(pos) <= 2.2 * Math.max(1, k);
    if (etat === 'composition') return `<b>Anneau</b> · composition vers ${dest.nom}… ${Math.min(NOEUDS, Math.floor(t / PAS))}/${NOEUDS}`;
    if (etat === 'ouvert') return pres || !ailleurs(pos.y) && Math.hypot(pos.x - position.x, pos.z - position.z) < 7 * k ? `Passage ouvert vers <b>${dest.nom}</b> : franchissez l'anneau${pres ? ' · <b>E</b> fermer' : ''}` : '';
    if (!pres) return '';
    return menu ? `Destination : ${dests.map((d, i) => `<b>${i + 1}</b> ${d.nom}`).join(' · ')} · <b>E</b> annuler` : '<b>E</b> : pupitre de l’anneau';
  }

  const arr = versMonde(0, 3.3);
  afficher(); eteindre(); actualiser(0, null);

  return {
    group, estrade, position: group.position, cap, rayon, destinations: dests, disques, obstacles, pupitrePos, solY,
    centre: new THREE.Vector3(position.x, y0 + CY * k, position.z),
    arrivee: { x: arr.x, y: solY, z: arr.z, yaw: cap + Math.PI },
    sol, plafond, pousser, plein, actualiser, touche, invite, composer, ouvrir, fermer, reinitialiser,
    get etat() { return etat; }, get menu() { return menu; },
    envelopper(monde) {
      return {
        ...monde,
        sol: (x, z, p) => Math.max(monde.sol(x, z, p), sol(x, z, p)),
        plafond: (x, z, p) => Math.min(monde.plafond(x, z, p), plafond(x, z, p)),
        pousser(p, y) { monde.pousser(p, y); pousser(p, y); },
        plein: (q, p) => monde.plein(q, p) || plein(q, p),
      };
    },
    dispose() { group.removeFromParent(); liberer(group); },
  };
}
