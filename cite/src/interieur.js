// L'intérieur de la flèche : salles, vitraux vus du dedans, escalier, ascenseur. Même profil que la coque (tour.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NIVEAUX, EP, SOMMET, NOYAU, VITRAUX, BALCONS, NORMALE, distances, indice, polygone, pan, murs, embrasures, verre, meneaux } from './tour.js';
import { creerMonde, DEMI, BASE, NB_TOURS, rampe } from './monde.js';
import { creerBronzes } from './bronze.js';
import { THEMES, creerMatieres, creerReflets } from './themes.js';
import { SOLEIL } from './ciel.js';
import { PROFILS } from './qualite.js';
import * as portail from './niveaux/portail.js';
import { decorerHall, gardeCorps } from './hall.js';
import * as machines from './niveaux/machines.js';
import * as bibliotheque from './niveaux/bibliotheque.js';
import * as jardin from './niveaux/jardin.js';
import * as quartiers from './niveaux/quartiers.js';
import * as nef from './niveaux/nef.js';
import * as controle from './niveaux/controle.js';
import * as belvedere from './niveaux/belvedere.js';

const TAU = Math.PI * 2, { x: CX, z: CZ } = NOYAU;
// un module de décor par niveau au-dessus du hall
const DECORS = { anneau: portail, machines, bibliotheque, jardin, quartiers, nef, controle, belvedere };

/** Coordonnées de texture en mètres, face par face. */
export function uvMonde(g, tuile) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    const h = Math.abs(n.y) > 0.7, l = Math.hypot(n.x, n.z) || 1;
    [a, b, c].forEach((q, k) => { uv[(i + k) * 2] = (h ? q.x : (q.x * n.z - q.z * n.x) / l) / tuile; uv[(i + k) * 2 + 1] = (h ? q.z : q.y) / tuile; });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Rassemble les géométries par matière : un seul maillage par matière. */
export function lotisseur() {
  const lots = new Map();
  return {
    add(mat, g, tuile) {
      if (g.index) g = g.toNonIndexed();
      if (tuile) uvMonde(g, tuile); else if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      (lots.get(mat) ?? lots.set(mat, []).get(mat)).push(g);
    },
    poser(groupe) { for (const [mat, l] of lots) groupe.add(new THREE.Mesh(mergeGeometries(l), mat)); return groupe; },
  };
}

/** Bloc en secteur d'anneau autour de l'axe du noyau (centré sur l'origine). */
function secteur(r0, r1, a0, a1, y0, y1) {
  const n = Math.max(1, Math.ceil((a1 - a0) / 0.12)), pos = [], P = (r, a, y) => [r * Math.sin(a), y, r * Math.cos(a)];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n;
    quad(P(r0, a, y1), P(r1, a, y1), P(r1, b, y1), P(r0, b, y1)); quad(P(r0, a, y0), P(r0, b, y0), P(r1, b, y0), P(r1, a, y0));
    quad(P(r1, a, y0), P(r1, b, y0), P(r1, b, y1), P(r1, a, y1)); quad(P(r0, b, y0), P(r0, a, y0), P(r0, a, y1), P(r0, b, y1));
  }
  quad(P(r0, a0, y0), P(r1, a0, y0), P(r1, a0, y1), P(r0, a0, y1)); quad(P(r1, a1, y0), P(r0, a1, y0), P(r0, a1, y1), P(r1, a1, y1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}

/** Paroi courbe du noyau, avec au besoin une porte face à +z. */
function cylindre(r, y0, y1, porte = 0) {
  const vide = porte ? Math.asin(porte / r) : 0, l = TAU - 2 * vide;
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, 56, 1, true, vide, l), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * l * r / 6, uv.getY(i) * (y1 - y0) / 6 + y0 / 6);
  return g.translate(CX, (y0 + y1) / 2, CZ);
}

const boite = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);

function enseigne(texte, sous) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d');
  g.fillStyle = '#1a1109'; g.fillRect(0, 0, 512, 112); g.strokeStyle = '#b8934f'; g.lineWidth = 5; g.strokeRect(6, 6, 500, 100);
  g.fillStyle = '#ffd9a0'; g.textAlign = 'center'; g.font = '40px Georgia, serif'; g.fillText(texte, 256, 58); g.font = '22px Georgia, serif'; g.fillStyle = '#b8934f'; g.fillText(sous, 256, 90);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Vitrail flouté et fondu : la lumière colorée qu'il jette au sol. */
function halo(tex) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256); g.filter = 'blur(7px) saturate(1.5)'; g.drawImage(tex.image, 12, 14, 104, 228); g.filter = 'none';
  g.globalCompositeOperation = 'multiply';
  const d = g.createLinearGradient(0, 256, 0, 0); d.addColorStop(0, '#fff'); d.addColorStop(0.55, '#bbb'); d.addColorStop(1, '#000'); g.fillStyle = d; g.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Coupe ce qui tombe à l'intérieur du noyau. */
function horsNoyau(s) {
  s.vertexShader = 'varying vec2 vNoyau;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vNoyau = (modelMatrix * vec4(transformed, 1.0)).xz - vec2(${CX.toFixed(2)}, ${CZ.toFixed(2)});`);
  s.fragmentShader = 'varying vec2 vNoyau;\n' + s.fragmentShader.replace('void main() {', `void main() {
  if (length(vNoyau) < ${NOYAU.rMur.toFixed(2)}) discard;`);
}

/** Habillage d'un angle (sommet x, z de l'octogone) ; la collision est la même partout. */
function pilastre(style, lot, M, x, z, y, h, dernier) {
  const ry = Math.atan2(x, z), en = (k, alt) => [x * k, y + alt, z * k], bloc = (mat, w, hh, d, k, alt, tuile) => lot.add(mat, boite(w, hh, d, ...en(k, alt), ry), tuile);
  if (dernier) return bloc(M.bronze, 1.3, h, 1.3, 0.955, h / 2);
  const fut = (mat, r0, r1, hh, alt, n, tuile) => lot.add(mat, new THREE.CylinderGeometry(r0, r1, hh, n).translate(...en(0.975, alt)), tuile);
  if (style === 'bronze') { bloc(M.bronze, 0.9, h, 0.9, 0.985, h / 2); bloc(M.ambre, 0.06, h - 2, 0.06, 0.963, h / 2); }
  else if (style === 'mince') { bloc(M.noir, 0.7, h, 0.5, 0.985, h / 2); bloc(M.ambre, 0.1, h - 1, 0.05, 0.967, h / 2); }
  else if (style === 'acier') {          // poutrelle en I et éclisses boulonnées
    bloc(M.bronze, 1.1, h, 0.14, 0.965, h / 2); bloc(M.bronze, 0.2, h, 0.6, 0.978, h / 2); bloc(M.bronze, 1.1, h, 0.14, 0.992, h / 2);
    for (let a = 1.5; a < h; a += 3.5) { bloc(M.laiton, 1.2, 0.35, 0.18, 0.964, a); for (const s of [-0.4, 0, 0.4]) lot.add(M.noir, new THREE.SphereGeometry(0.06, 8, 6).translate(x * 0.961 + Math.cos(ry) * s, y + a, z * 0.961 - Math.sin(ry) * s)); }
  } else if (style === 'bois') {
    bloc(M.bronze, 1.1, h, 0.5, 0.985, h / 2, 3); bloc(M.bois, 0.5, h - 2.4, 0.12, 0.972, h / 2);
    for (const a of [0.5, h - 0.7]) { bloc(M.bois, 1.4, 0.9, 0.75, 0.982, a); bloc(M.laiton, 1.46, 0.08, 0.8, 0.982, a + 0.5); }
  } else if (style === 'colonne') {
    fut(M.bronze, 0.46, 0.55, h, h / 2, 16, 3);
    for (const a of [0.25, h - 0.3]) fut(M.bronze, 0.75, 0.75, 0.5, a, 16);
    for (const a of [0.62, h - 0.75]) fut(M.laiton, 0.62, 0.62, 0.14, a, 16);
  } else { fut(M.mur, 0.62, 0.62, h, h / 2, 20, 4); fut(M.bois, 0.66, 0.66, 0.5, 0.25, 20); fut(M.laiton, 0.66, 0.66, 0.1, 2.9, 20); }
}

const TISSUS = [0xb5562f, 0xd9a441, 0x2f7570, 0xe8dcc2];
/** Ce qui pend ou court au plafond : c'est surtout là que les salles changent de volume. */
function plafonnier(genre, lot, M, y, h, groupe) {
  const tore = (mat, r, e, x, alt, z, n = 48) => lot.add(mat, new THREE.TorusGeometry(r, e, 6, n).rotateX(Math.PI / 2).translate(x, alt, z));
  const poutre = (mat, w, hh, d, x, alt, z, tuile) => lot.add(mat, boite(w, hh, d, x, alt, z), tuile);
  if (genre === 'anneaux') for (const [r, x, z] of [[5, 0, 9], [2.2, 12, -4], [2.2, -12, -4]]) { tore(M.blanc, r, 0.07, x, h - 0.15, z); tore(M.laiton, r + 0.35, 0.14, x, h - 0.1, z); }
  else if (genre === 'coupole') { for (const [r, e] of [[9.5, 0.35], [7, 0.18]]) tore(M.bronze, r, e, 0, h - 0.2, 13.5, 96); tore(M.ambre, 8.2, 0.04, 0, h - 0.12, 13.5, 96); }
  else if (genre === 'hexagones') for (const [x, z] of [[0, 6], [-9, 12], [9, 12], [-9, 0], [9, 0], [0, 17]]) { tore(M.blanc, 2.6, 0.08, x, h - 0.2, z, 6); tore(M.bronze, 3, 0.2, x, h - 0.15, z, 6); }
  else if (genre === 'poutres') {
    for (const x of [-16, -8, 8, 16]) poutre(M.bois, 0.6, 0.8, 34, x, h - 0.4, 2, 3);
    for (const z of [-19, 0, 9, 18]) poutre(M.bois, 38, 0.5, 0.45, 0, h - 0.65, z, 3);
  } else if (genre === 'verriere') {
    for (const x of [-14, -7, 7, 14]) poutre(M.bronze, 0.4, 0.5, 40, x, h - 0.25, 2, 3);
    for (const z of [-19, -1, 8, 17]) poutre(M.bronze, 40, 0.35, 0.35, 0, h - 0.4, z, 3);
    for (const x of [-10.5, 10.5]) for (const z of [-10, 3.5, 12.5]) poutre(M.blanc, 5.6, 0.04, 6.4, x, h - 0.06, z);
  } else if (genre === 'charpente') {
    for (const z of [-19, -1, 8, 17]) { poutre(M.bronze, 44, 0.9, 0.35, 0, h - 0.55, z, 3); poutre(M.laiton, 44, 0.08, 0.5, 0, h - 1.02, z); }
    // passerelles de service (hors d'atteinte) et grosses conduites
    const platelage = (w, d, x, z) => {
      poutre(M.dalles, w, 0.12, d, x, y + 10.4, z, 4);
      const long = w > d, L = long ? w : d, l = long ? d : w;
      for (const s of [-1, 1]) {
        poutre(M.laiton, long ? L : 0.08, 0.08, long ? 0.08 : L, x + (long ? 0 : s * l / 2), y + 11.5, z + (long ? s * l / 2 : 0));
        poutre(M.bronze, long ? L : 0.18, 0.3, long ? 0.18 : L, x + (long ? 0 : s * l / 2), y + 10.25, z + (long ? s * l / 2 : 0));
        for (let u = -L / 2; u <= L / 2 + 0.01; u += L / Math.round(L / 2.4)) poutre(M.laiton, 0.08, 1.1, 0.08, x + (long ? u : s * l / 2), y + 10.95, z + (long ? s * l / 2 : u));
      }
    };
    platelage(2.2, 32, -13, 2); platelage(2.2, 32, 13, 2); platelage(23.8, 2.2, 0, 7);
    for (const [x, alt, r] of [[-17.5, 13.5, 0.75], [17.5, 13.5, 0.75], [-9, 15, 0.45], [9, 15, 0.45]]) {
      lot.add(M.laiton, new THREE.CylinderGeometry(r, r, 36, 14).rotateX(Math.PI / 2).translate(x, y + alt, 1));
      for (let z = -16; z <= 18; z += 5.6) { lot.add(M.noir, new THREE.CylinderGeometry(r + 0.14, r + 0.14, 0.35, 14).rotateX(Math.PI / 2).translate(x, y + alt, z)); poutre(M.bronze, 0.12, h - y - alt, 0.12, x, (h + y + alt) / 2, z); }
    }
  } else if (genre === 'voiles') {       // des vélums tendus qui ramènent la salle à hauteur d'habitation
    const toiles = TISSUS.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.12 }));
    [[-19.5, 30], [1.5, 38], [8.5, 40], [15.5, 38], [22, 24]].forEach(([z, L], i) => {
      const g = new THREE.PlaneGeometry(L, 3.6, 48, 1).rotateX(-Math.PI / 2), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const u = (p.getX(k) / L + 0.5) * 3; p.setY(k, -0.9 * Math.sin((u % 1) * Math.PI)); }
      g.computeVertexNormals(); const voile = new THREE.Mesh(g.translate(0, y + 8.2, z), toiles[i % 4]); voile.userData.sansOmbre = true; groupe.add(voile);
      for (let k = 0; k <= 3; k++) { const x = -L / 2 + k * L / 3; poutre(M.bois, 0.14, 0.14, 4.2, x, y + 8.22, z); poutre(M.noir, 0.03, h - y - 8.2, 0.03, x, (h + y + 8.2) / 2, z); }
    });
    for (const [x, z] of [[-9, 5], [9, 5], [0, 12], [-9, 18.5], [9, 18.5]]) { poutre(M.noir, 0.03, h - y - 6.2, 0.03, x, (h + y + 6.2) / 2, z); lot.add(M.ambre, new THREE.SphereGeometry(0.5, 20, 14).scale(1, 0.75, 1).translate(x, y + 6, z)); }
  }
}

export function creerInterieur(renderer, vitraux, q) {
  const profil = PROFILS[q], aniso = Math.min(profil.aniso, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene(), monde = creerMonde(), M = creerBronzes(aniso);
  const FOND = new THREE.Color(0x0b0704);
  scene.background = FOND; scene.fog = new THREE.FogExp2(0x150d07, 0.0065);
  // des reflets par ambiance : sans eux le métal resterait noir
  const reflets = creerReflets(renderer); scene.environment = reflets.chaud; scene.environmentIntensity = 0.85;
  const jeux = creerMatieres(M, aniso);

  // très peu de vraies lampes, en nombre fixe : on les déplace et on les reteinte d'un niveau à l'autre
  const ambiante = new THREE.HemisphereLight(0xffc98a, 0x24160c, 0.75); scene.add(ambiante);
  const lampes = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffd9ae, 0, 46, 1.6); scene.add(l); return l; });
  // en haute et ultra, une ou deux d'entre elles portent des ombres douces (nombre fixe : pas de recompilation)
  for (const i of profil.salles?.lampes ?? []) {
    const l = lampes[i]; l.castShadow = true;
    l.shadow.mapSize.setScalar(profil.salles.taille); l.shadow.camera.near = 0.4;
    Object.assign(l.shadow, { radius: 5, bias: -0.002, normalBias: 0.04, intensity: 0.75 });
  }
  // le jour qui entre (jardin, balcons) : même direction que le soleil de la ville, sans ombres
  const soleil = new THREE.DirectionalLight(0xfff0d8, 0); soleil.position.copy(SOLEIL).multiplyScalar(50); scene.add(soleil);

  // ------------------------------------------------------------ les salles
  const salles = NIVEAUX.map(() => new THREE.Group()); salles.forEach(g => scene.add(g));
  const animations = [];   // par niveau : fonction (secondes, position) renvoyée par le décor
  const matVerre = vitraux.map(t => new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, fog: false, color: 0xe8e8e8 }));
  NIVEAUX.forEach((n, j) => {
    const Mn = jeux[n.id], theme = THEMES[n.id], tableau = Mn.bronze.clone(); tableau.side = THREE.DoubleSide;
    const lot = lotisseur(), y = n.y, h = y + n.salle, dernier = j === NIVEAUX.length - 1, ep = dernier ? 0 : EP, P = polygone(n.ap, ep);
    const plan = (signe, alt) => {
      const s = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, signe * z))), trou = new THREE.Path();
      trou.absarc(CX, signe * CZ, NOYAU.rMur - 0.02, 0, TAU, true); s.holes.push(trou);
      return new THREE.ShapeGeometry(s, 48).rotateX(signe * Math.PI / 2).translate(0, alt, 0);
    };
    lot.add(Mn.dalles, plan(-1, y), 4); lot.add(Mn.plafond, plan(1, h), 5);
    if (!dernier) lot.add(Mn.mur, murs(y, h, n.ap, true), 6);
    // plinthe lumineuse, corniches et bandeaux selon le thème
    for (let k = 0; k < 8; k++) {
      const f = pan(k, n.ap, ep), L = f.u1 - f.u0, um = (f.u0 + f.u1) / 2, ry = Math.atan2(f.nx, f.nz), au = (alt, prof, du = 0) => f.point(um + du, alt, prof);
      const barre = (mat, w, hh, d, alt, prof, du = 0) => { const p = au(alt, prof, du); lot.add(mat, boite(w, hh, d, p.x, p.y, p.z, ry)); };
      if (theme.plinthe && !dernier) {
        const baie = BALCONS.find(b => b.face === k && b.y === y);
        if (!baie) barre(Mn.ambre, L - 1.4, 0.07, 0.06, y + 0.12, 0.05);
        else for (const [a, c] of [[f.u0 + 0.7, baie.u - baie.w / 2 - 0.5], [baie.u + baie.w / 2 + 0.5, f.u1 - 0.7]]) barre(Mn.ambre, c - a, 0.07, 0.06, y + 0.12, 0.05, (a + c) / 2 - um);
      }
      if (theme.bandes) barre(Mn.laiton, L, 0.18, 0.3, h - 0.5, 0.15);
      for (let a = y + 12; a < h - 2 && !dernier && theme.bandes; a += 12) {
        if (VITRAUX.some(v => v.niveau === j && v.face === k && a > v.y0 - 0.5 && a < v.y1 + 0.5)) continue;
        if (theme.bandes === 'laiton') { barre(Mn.laiton, L, 0.4, 0.45, a, 0.2); barre(Mn.ambre, L - 1, 0.07, 0.06, a - 0.34, 0.1); }
        else if (theme.bandes === 'corniche') { barre(Mn.bronze, L, 0.55, 0.5, a, 0.25); barre(Mn.laiton, L, 0.1, 0.58, a + 0.3, 0.29); }
        else if (theme.bandes === 'filet') barre(Mn.ambre, L - 1, 0.08, 0.08, a, 0.06);
        else for (const [alt, prof, r] of [[a, 0.55, 0.32], [a - 0.75, 0.35, 0.16]]) { const p = au(alt, prof); lot.add(Mn.laiton, new THREE.CylinderGeometry(r, r, L - 0.6, 10).rotateZ(Math.PI / 2).rotateY(ry).translate(p.x, p.y, p.z)); for (const du of [-0.3, 0, 0.3]) barre(Mn.bronze, 0.22, r * 2.6, prof + r, alt, (prof + r) / 2, du * L); }
      }
    }
    for (const [x, z] of P) monde.obstacles[j].push(dernier ? { x: x * 0.955, z: z * 0.955, r: 0.85, y1: h } : { x: x * 0.975, z: z * 0.975, r: 0.75, y1: h });
    for (const [x, z] of P) pilastre(theme.pilastre, lot, Mn, x, z, y, n.salle, dernier);
    if (!dernier || theme.plafond) plafonnier(theme.plafond, lot, Mn, y, h, salles[j]);

    if (j === 0) decorerHall(lot, monde, Mn, y, n);
    else {
      // belvédère : loggia à l'air libre, garde-corps au bord du vide
      if (dernier) for (let k = 0; k < 8; k++) { const f = pan(k, n.ap, 0.55); gardeCorps(lot, monde, j, Mn, f.point(f.u0 + 0.05, y, 0), f.point(f.u1 - 0.05, y, 0), y); }
      const anime = DECORS[n.id].decorer({ lot, monde, M: Mn, j, n, y, h, groupe: salles[j], q });
      if (anime) animations[j] = anime;
    }
    lot.poser(salles[j]);

    // vitraux : même verre et mêmes meneaux que dehors
    const plombs = [];
    VITRAUX.forEach((v, i) => {
      if (v.niveau !== j) return;
      salles[j].add(new THREE.Mesh(verre(v), matVerre[i]), new THREE.Mesh(embrasures(v, true), tableau));
      plombs.push(meneaux(v, EP));
      // la tache de lumière colorée au sol, et un faisceau à peine visible
      const f = pan(v.face, n.ap), L = Math.min((v.y1 - v.y0) * 0.75, 22), d0 = EP + 0.4, t = halo(vitraux[i]);
      const coin = (u, alt, d) => f.point(u, alt, d), a = v.w * 0.55, b = v.w * 0.8;
      const feuille = (pts, uvs, opacite) => {
        const g = new THREE.BufferGeometry(), idx = [0, 1, 2, 0, 2, 3];
        g.setAttribute('position', new THREE.Float32BufferAttribute(idx.flatMap(k => pts[k].toArray()), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(idx.flatMap(k => uvs[k]), 2));
        const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: opacite, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
        mat.onBeforeCompile = horsNoyau;   // la lumière ne traverse pas la cage d'escalier
        salles[j].add(new THREE.Mesh(g, mat));
      };
      const sol = [coin(v.u - a, y + 0.06, d0), coin(v.u + a, y + 0.06, d0), coin(v.u + b, y + 0.06, d0 + L), coin(v.u - b, y + 0.06, d0 + L)];
      feuille(sol, [[0, 0], [1, 0], [1, 1], [0, 1]], 0.85);
      const haut = [coin(v.u - v.w / 2, v.y1, EP), coin(v.u + v.w / 2, v.y1, EP)], bas = [coin(v.u - v.w / 2, v.y0, EP), coin(v.u + v.w / 2, v.y0, EP)];
      feuille([haut[0], haut[1], sol[2], sol[3]], [[0, 0.7], [1, 0.7], [1, 0.3], [0, 0.3]], 0.09);
      feuille([bas[0], haut[0], sol[3], sol[0]], [[0.2, 0.2], [0.2, 0.7], [0.5, 0.5], [0.5, 0.2]], 0.06);
      feuille([bas[1], haut[1], sol[2], sol[1]], [[0.8, 0.2], [0.8, 0.7], [0.5, 0.5], [0.5, 0.2]], 0.06);
    });
    if (plombs.length) salles[j].add(new THREE.Mesh(mergeGeometries(plombs), Mn.laiton));
  });

  // ------------------------------------------------------------ le noyau : escalier en hélice autour de l'ascenseur
  const dedans = M.mur.clone(); dedans.side = THREE.BackSide;
  const gaine = M.mur.clone(); gaine.side = THREE.DoubleSide;
  const NB = 60, pasA = (TAU - 2 * DEMI) / NB;
  const marche = uvMonde(secteur(NOYAU.rMin, NOYAU.rEsc, -0.004, pasA + 0.004, -0.42, 0), 4), nez = uvMonde(secteur(NOYAU.rMin, NOYAU.rEsc, 0, 0.012, -0.03, 0.004), 4);
  const segments = [], portes = [];
  class Helice extends THREE.Curve {
    constructor(r, y, dy) { super(); this.r = r; this.y = y; this.dy = dy; }
    getPoint(t, o = new THREE.Vector3()) { const a = DEMI + t * (TAU - 2 * DEMI); return o.set(CX + this.r * Math.sin(a), this.y + 12 * t + this.dy, CZ + this.r * Math.cos(a)); }
  }
  for (let k = 0; k <= NB_TOURS; k++) {
    const y = BASE + 12 * k, haut = k === NB_TOURS ? SOMMET : y + 12, j = NIVEAUX.findIndex(n => n.y === y), lot = lotisseur(), g = new THREE.Group();
    const Mn = jeux[NIVEAUX[NIVEAUX.reduce((b, n, i) => n.y <= y ? i : b, 0)].id];
    g.userData.y = y; segments.push(g); scene.add(g);
    lot.add(M.dalles, secteur(NOYAU.rMin, NOYAU.rEsc, -DEMI, DEMI, y - 0.45, y).translate(CX, 0, CZ), 4);
    lot.add(M.laiton, secteur(NOYAU.rMin, NOYAU.rMin + 0.12, -DEMI, DEMI, y, y + 0.012).translate(CX, 0, CZ));
    // parois, percées à la hauteur des niveaux
    const porte = j >= 0, hp = y + 3.3;
    for (const [r, mat, large] of [[NOYAU.rEsc, dedans, NOYAU.porte], [NOYAU.rMur, Mn.mur, NOYAU.porte], [2.45, gaine, NOYAU.porteCab]]) {
      if (porte) { lot.add(mat, cylindre(r, y, hp, large)); lot.add(mat, cylindre(r, hp, haut)); } else lot.add(mat, cylindre(r, y, haut));
    }
    if (porte) {
      for (const s of [-1, 1]) {
        lot.add(M.laiton, boite(0.14, 3.3, 0.5, CX + s * (NOYAU.porte + 0.05), y + 1.65, CZ + NOYAU.rMur - 0.25));
        lot.add(M.laiton, boite(0.1, 3.3, 0.2, CX + s * (NOYAU.porteCab + 0.04), y + 1.65, CZ + 2.4));
      }
      lot.add(M.laiton, boite(2 * NOYAU.porte + 0.24, 0.22, 0.55, CX, y + 3.38, CZ + NOYAU.rMur - 0.24));
      lot.add(M.ambre, boite(2 * NOYAU.porte - 0.3, 0.06, 0.1, CX, y + 3.24, CZ + NOYAU.rMur - 0.24));
      // les deux seuils, au ras du sol : entre palier et salle (2 cm plus bas, la contremarche du palier faisait un trait
      // sombre), et entre cabine et palier (il n'y avait rien : on voyait dans la gaine)
      const av = Math.asin(NOYAU.porte / NOYAU.rEsc) + 0.02, ac = Math.asin(NOYAU.porteCab / 2.23);
      lot.add(Mn.dalles, secteur(NOYAU.rEsc - 0.02, NOYAU.rMur - 0.01, -av, av, y - 0.45, y).translate(CX, 0, CZ), 4);
      lot.add(M.dalles, secteur(2.23, NOYAU.rMin + 0.01, -ac, ac, y - 0.2, y).translate(CX, 0, CZ), 4);
      lot.add(M.laiton, boite(2 * NOYAU.porteCab + 0.2, 0.2, 0.3, CX, y + 3.38, CZ + 2.45));
      const panneau = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.5), new THREE.MeshBasicMaterial({ map: enseigne(NIVEAUX[j].nom, j ? `niveau ${j} · ${y - BASE} m` : 'niveau 0 · départ'), toneMapped: false, color: 0xbbbbbb }));
      panneau.position.set(CX, y + 3.85, CZ + 2.5); g.add(panneau);
      const vantaux = [-1, 1].map(s => { const m = new THREE.Mesh(uvMonde(new THREE.BoxGeometry(NOYAU.porteCab, 3.3, 0.07).toNonIndexed(), 3), Mn.mur); m.position.set(CX, y + 1.65, CZ + 2.46); m.userData.s = s; g.add(m); return m; });
      portes.push({ j, vantaux });
    }
    if (k < NB_TOURS) {
      const marches = new THREE.InstancedMesh(marche, M.dalles, NB), nezs = new THREE.InstancedMesh(nez, M.laiton, NB), o = new THREE.Object3D();
      for (let i = 0; i < NB; i++) {
        const a = DEMI + i * pasA, alt = y + rampe(a + pasA / 2 + DEMI);
        o.position.set(CX, alt, CZ); o.rotation.set(0, a, 0); o.updateMatrix(); marches.setMatrixAt(i, o.matrix); nezs.setMatrixAt(i, o.matrix);
      }
      g.add(marches, nezs);
      for (const [r, dy, e, mat] of [[NOYAU.rMin + 0.07, 0.95, 0.045, M.bois], [NOYAU.rEsc - 0.07, 0.95, 0.055, M.bois], [NOYAU.rEsc - 0.06, 0.14, 0.035, M.ambre]]) lot.add(mat, new THREE.TubeGeometry(new Helice(r, y, dy), 96, e, 6));
    }
    // veilleuses du palier
    for (const a of [-0.4, 0.4]) lot.add(M.blanc, boite(0.06, 0.9, 0.06, CX + Math.sin(a) * (NOYAU.rEsc - 0.04), y + 2.1, CZ + Math.cos(a) * (NOYAU.rEsc - 0.04), a));
    const bout = (a, h, mat) => {
      const r = (NOYAU.rMin + NOYAU.rEsc) / 2, l = NOYAU.rEsc - NOYAU.rMin;
      lot.add(mat, boite(0.1, h, l, CX + Math.sin(a) * r, y + h / 2, CZ + Math.cos(a) * r, a));
      lot.add(M.bois, boite(0.2, 0.09, l, CX + Math.sin(a) * r, y + h + 0.04, CZ + Math.cos(a) * r, a));
    };
    if (k === 0) { bout(-DEMI - 0.01, 3.4, M.ajoure); lot.add(M.dalles, new THREE.CircleGeometry(NOYAU.rMur, 40).rotateX(-Math.PI / 2).translate(CX, y - 0.03, CZ), 4); }
    if (k === NB_TOURS) { bout(DEMI + 0.01, 1.05, M.bronze); lot.add(M.plafond, new THREE.CircleGeometry(NOYAU.rMur, 40).rotateX(Math.PI / 2).translate(CX, SOMMET, CZ), 5); }
    lot.poser(g);
  }

  // ------------------------------------------------------------ la cabine
  const cabine = new THREE.Group(); cabine.position.set(CX, BASE, CZ); scene.add(cabine);
  {
    const lot = lotisseur(), vide = Math.asin(NOYAU.porteCab / 2.2);
    lot.add(M.dalles, new THREE.CircleGeometry(2.24, 40).rotateX(-Math.PI / 2).translate(0, 0.005, 0), 4);
    lot.add(M.plafond, new THREE.CircleGeometry(2.24, 40).rotateX(Math.PI / 2).translate(0, 2.95, 0), 5);
    lot.add(M.blanc, new THREE.TorusGeometry(1.25, 0.06, 6, 40).rotateX(Math.PI / 2).translate(0, 2.9, 0));
    lot.add(M.laiton, new THREE.TorusGeometry(0.6, 0.05, 6, 32).rotateX(Math.PI / 2).translate(0, 2.9, 0));
    for (let i = 0; i <= 8; i++) { const a = vide + i / 8 * (TAU - 2 * vide); lot.add(M.laiton, boite(0.09, 2.95, 0.09, Math.sin(a) * 2.17, 1.47, Math.cos(a) * 2.17, a)); }
    lot.add(M.bois, new THREE.TorusGeometry(2.08, 0.04, 6, 60, TAU - 2 * vide - 0.1).rotateX(Math.PI / 2).rotateY(vide + 0.05 - Math.PI / 2 + (TAU - 2 * vide - 0.1)).translate(0, 1.0, 0));
    lot.poser(cabine);
    const parois = new THREE.CylinderGeometry(2.2, 2.2, 2.95, 48, 1, true, vide, TAU - 2 * vide), uv = parois.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 8);
    const resille = M.ajoure.clone(); resille.side = THREE.BackSide; resille.emissiveIntensity = 0.55;
    cabine.add(new THREE.Mesh(parois.translate(0, 1.47, 0), resille));
  }
  const vantauxCab = [-1, 1].map(s => { const m = new THREE.Mesh(uvMonde(new THREE.BoxGeometry(NOYAU.porteCab, 2.95, 0.06).toNonIndexed(), 2), M.bronze); m.position.set(0, 1.47, 2.0); m.userData.s = s; cabine.add(m); return m; });

  // ombre de contact sous le personnage
  const tache = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    d.addColorStop(0, 'rgba(0,0,0,.75)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.renderOrder = 1; scene.add(m); return m;
  })();

  const coulisser = (vantaux, o, base) => vantaux.forEach(m => { const l = NOYAU.porteCab * (1 - o * 0.97); m.scale.x = l / NOYAU.porteCab; m.position.x = base + m.userData.s * (NOYAU.porteCab - l / 2); });

  const CONTROLE = indice('controle'), murControle = distances(NIVEAUX[CONTROLE].ap, EP);
  /** Suit le personnage (ou la caméra de photo) : niveaux proches affichés, lampes, portes. */
  function actualiser(pos, oeil) {
    const y = oeil.y, j = NIVEAUX.reduce((b, n, i) => n.y - 1 <= y ? i : b, 0), n = NIVEAUX[j];
    // Sorti sur un balcon (au-delà du mur de la salle de contrôle), on ne dessine que cet étage : les autres sont plus
    // larges ou dépassent du masque de façade, et apparaissaient à travers la tour.
    const dehors = j === CONTROLE && NORMALE.some(([nx, nz], k) => nx * oeil.x + nz * oeil.z > murControle[k]);
    salles.forEach((g, i) => {
      const m = NIVEAUX[i]; g.visible = y > m.y - 2.5 && y < m.y + m.salle + 2.5;
      if (dehors) g.visible = i === CONTROLE;
      else if (i === CONTROLE && y > NIVEAUX.at(-1).y - 1) g.visible = false;      // au belvédère, ses balcons sont ceux de la ville
    });
    // 36 m : en deçà on voyait le vide en regardant dans la cage ; dans une salle haute, tout le noyau reste visible
    segments.forEach(g => {
      const s = g.userData.y; g.visible = (y > s - 36 && y < s + 36) || (s >= n.y && s < n.y + n.salle);
      if (dehors) g.visible = s >= n.y && s < n.y + n.salle;
    });
    animations.forEach((f, i) => { if (salles[i].visible) f(performance.now() / 1000, pos); });
    const cab = monde.cab;
    cabine.position.y = cab.y; cabine.visible = Math.abs(cab.y - y) < 30 && (!dehors || (cab.y >= n.y - 0.1 && cab.y < n.y + n.salle));
    coulisser(vantauxCab, cab.porte, 0);
    for (const p of portes) coulisser(p.vantaux, cab.v === 0 && Math.abs(cab.y - NIVEAUX[p.j].y) < 0.01 ? cab.porte : 0, CX);
    const h = n.y + Math.min(n.salle * 0.7, 9), dansNoyau = Math.hypot(pos.x - CX, pos.z - CZ) < NOYAU.rMur;
    const t = THEMES[n.id], [centre, autour] = t.lampes, [i0, i1, i3] = t.force;
    scene.environment = reflets[t.env]; scene.environmentIntensity = t.reflets;
    scene.fog.color.setHex(t.air[0]); scene.fog.density = t.air[1]; FOND.setHex(t.fond);
    ambiante.color.setHex(t.hemi[0]); ambiante.groundColor.setHex(t.hemi[1]); ambiante.intensity = t.hemi[2];
    soleil.intensity = t.soleil;
    lampes[1].position.set(9, h - 2.5, 3); lampes[2].position.set(-9, h - 2.5, 3); lampes[3].position.set(0, h, 13);
    lampes[1].color.setHex(autour); lampes[2].color.setHex(autour); lampes[3].color.setHex(autour);
    lampes[1].intensity = lampes[2].intensity = i1; lampes[3].intensity = i3;
    if (dansNoyau) { lampes[0].position.set(pos.x, pos.y + 2.6, pos.z); lampes[0].intensity = 11; lampes[0].color.set(0xffc98a); }
    else if (j === 0) { lampes[0].position.set(0, n.y + 5, 9); lampes[0].intensity = i0; lampes[0].color.set(0xdff2ff); }
    else { lampes[0].position.set(0, h + 2, 2); lampes[0].intensity = i0; lampes[0].color.setHex(centre); }
    tache.position.set(pos.x, monde.sol(pos.x, pos.z, pos.y) + 0.03, pos.z);
    tache.visible = tache.position.y > pos.y - 1.5;
  }

  /** Qui porte et reçoit les ombres des salles : meubles, colonnes, garde-corps, marches ; ni les murs, ni les sols, ni les plafonds. */
  function ombrer() {
    const enveloppe = new Set([dedans, gaine]);
    for (const jeu of Object.values(jeux)) for (const nom of ['mur', 'plafond', 'dalles']) enveloppe.add(jeu[nom]);
    scene.traverse(o => {
      if (!o.isMesh || o.isSkinnedMesh || !o.material.isMeshStandardMaterial || o.material.transparent) return;
      o.receiveShadow = true;
      if (!o.userData.sansOmbre && (o.isInstancedMesh || !enveloppe.has(o.material))) o.castShadow = true;
    });
    tache.material.opacity = 0.55;
  }
  // les dallages qui peuvent luire (voir reflets-sol.js)
  const POLIS = ['hall', 'anneau', 'bibliotheque', 'nef', 'controle', 'belvedere'];      // le belvédère a le dallage du hall
  const solsPolis = new Set(POLIS.map(id => jeux[id].dalles));

  return { scene, monde, actualiser, tache, FOND, ombrer, solsPolis, estPoli: id => POLIS.includes(id), /** Le groupe d'un niveau : ce qu'on y ajoute n'est affiché que là. */ salle: id => salles[indice(id)] };
}
