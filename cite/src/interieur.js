// L'intérieur de la flèche : salles, vitraux vus du dedans, escalier, ascenseur. Même profil que la coque (tour.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NIVEAUX, EP, SOMMET, NOYAU, VITRAUX, polygone, pan, murs, embrasures, verre, meneaux } from './tour.js';
import { creerMonde, DEMI, BASE, NB_TOURS, rampe } from './monde.js';
import { creerBronzes } from './bronze.js';
import { decorerHall, gardeCorps } from './hall.js';
import * as machines from './niveaux/machines.js';
import * as bibliotheque from './niveaux/bibliotheque.js';
import * as jardin from './niveaux/jardin.js';
import * as quartiers from './niveaux/quartiers.js';
import * as nef from './niveaux/nef.js';
import * as controle from './niveaux/controle.js';
import * as belvedere from './niveaux/belvedere.js';

const TAU = Math.PI * 2, { x: CX, z: CZ } = NOYAU;
// un module par niveau au-dessus du hall (niveau 0)
const DECORS = [null, machines, bibliotheque, jardin, quartiers, nef, controle, belvedere];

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

export function creerInterieur(renderer, vitraux, q) {
  const scene = new THREE.Scene(), monde = creerMonde(), M = creerBronzes(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const FOND = new THREE.Color(0x0b0704);
  scene.background = FOND; scene.fog = new THREE.FogExp2(0x150d07, 0.0065);

  // environnement chaud et sombre : sans lui le métal resterait noir
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 12), new THREE.MeshBasicMaterial({ color: 0x24160b, side: THREE.BackSide })));
  const panneau = (w, h, rgb, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.material.color.setRGB(...rgb); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; panneau(3.5, 12, [3.4, 1.9, 0.75], Math.cos(a) * 22, 1 + (i % 3) * 3, Math.sin(a) * 22); }
  panneau(16, 16, [1.5, 1.35, 1.15], 4, 24, 3); panneau(30, 30, [0.22, 0.13, 0.07], 0, -22, 0);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(env, 0.03).texture; scene.environmentIntensity = 0.85; pmrem.dispose();

  // très peu de vraies lampes, en nombre fixe : on les déplace d'un niveau à l'autre
  scene.add(new THREE.HemisphereLight(0xffc98a, 0x24160c, 0.75));
  const lampes = Array.from({ length: 4 }, (_, i) => { const l = new THREE.PointLight(i ? 0xffa858 : 0xffd9ae, 0, 46, 1.6); scene.add(l); return l; });

  // ------------------------------------------------------------ les salles
  const salles = NIVEAUX.map(() => new THREE.Group()); salles.forEach(g => scene.add(g));
  const animations = [];   // par niveau : fonction (secondes, position) renvoyée par le décor
  const matVerre = vitraux.map(t => new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, fog: false, color: 0xe8e8e8 }));
  const tableau = M.bronze.clone(); tableau.side = THREE.DoubleSide;
  NIVEAUX.forEach((n, j) => {
    const lot = lotisseur(), y = n.y, h = y + n.salle, dernier = j === NIVEAUX.length - 1, ep = dernier ? 0 : EP, P = polygone(n.ap, ep);
    const plan = (signe, alt) => {
      const s = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, signe * z))), trou = new THREE.Path();
      trou.absarc(CX, signe * CZ, NOYAU.rMur - 0.02, 0, TAU, true); s.holes.push(trou);
      return new THREE.ShapeGeometry(s, 48).rotateX(signe * Math.PI / 2).translate(0, alt, 0);
    };
    lot.add(M.dalles, plan(-1, y), 4); lot.add(M.plafond, plan(1, h), 5);
    if (!dernier) lot.add(M.mur, murs(y, h, n.ap, true), 6);
    // plinthe lumineuse, corniches et pilastres d'angle
    for (let k = 0; k < 8; k++) {
      const f = pan(k, n.ap, ep), L = f.u1 - f.u0, ry = Math.atan2(f.nx, f.nz), au = (alt, prof) => f.point((f.u0 + f.u1) / 2, alt, prof);
      const barre = (mat, w, hh, d, alt, prof) => { const p = au(alt, prof); lot.add(mat, boite(w, hh, d, p.x, p.y, p.z, ry)); };
      if (j && !dernier) barre(M.ambre, L - 1.4, 0.07, 0.06, y + 0.12, 0.05);
      barre(M.laiton, L, 0.18, 0.3, h - 0.5, 0.15);
      for (let a = y + 12; a < h - 2 && !dernier; a += 12) {
        if (VITRAUX.some(v => v.niveau === j && v.face === k && a > v.y0 - 0.5 && a < v.y1 + 0.5)) continue;
        barre(M.laiton, L, 0.4, 0.45, a, 0.2); barre(M.ambre, L - 1, 0.07, 0.06, a - 0.34, 0.1);
      }
    }
    for (const [x, z] of P) monde.obstacles[j].push(dernier ? { x: x * 0.955, z: z * 0.955, r: 0.85, y1: h } : { x: x * 0.975, z: z * 0.975, r: 0.75, y1: h });
    for (const [x, z] of P) if (dernier) lot.add(M.bronze, boite(1.3, n.salle, 1.3, x * 0.955, y + n.salle / 2, z * 0.955, Math.atan2(x, z))); else { lot.add(M.bronze, boite(0.9, n.salle, 0.9, x * 0.985, y + n.salle / 2, z * 0.985, Math.atan2(x, z))); lot.add(M.ambre, boite(0.06, n.salle - 2, 0.06, x * 0.963, y + n.salle / 2, z * 0.963)); }
    // plafonniers en anneaux
    for (const [r, x, z] of [[5, 0, 9], [2.2, 12, -4], [2.2, -12, -4]]) { lot.add(M.blanc, new THREE.TorusGeometry(r, 0.07, 6, 48).rotateX(Math.PI / 2).translate(x, h - 0.15, z)); lot.add(M.laiton, new THREE.TorusGeometry(r + 0.35, 0.14, 6, 48).rotateX(Math.PI / 2).translate(x, h - 0.1, z)); }

    if (j === 0) decorerHall(lot, monde, M, y, n);
    else {
      // belvédère : loggia à l'air libre, garde-corps au bord du vide
      if (dernier) for (let k = 0; k < 8; k++) { const f = pan(k, n.ap, 0.55); gardeCorps(lot, monde, j, M, f.point(f.u0 + 0.05, y, 0), f.point(f.u1 - 0.05, y, 0), y); }
      const anime = DECORS[j].decorer({ lot, monde, M, j, n, y, h, groupe: salles[j], q });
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
    if (plombs.length) salles[j].add(new THREE.Mesh(mergeGeometries(plombs), M.laiton));
  });

  // ------------------------------------------------------------ le noyau : escalier en hélice autour de l'ascenseur
  const dehors = M.mur, dedans = M.mur.clone(); dedans.side = THREE.BackSide;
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
    g.userData.y = y; segments.push(g); scene.add(g);
    lot.add(M.dalles, secteur(NOYAU.rMin, NOYAU.rEsc, -DEMI, DEMI, y - 0.45, y).translate(CX, 0, CZ), 4);
    lot.add(M.laiton, secteur(NOYAU.rMin, NOYAU.rMin + 0.12, -DEMI, DEMI, y, y + 0.012).translate(CX, 0, CZ));
    // parois, percées à la hauteur des niveaux
    const porte = j >= 0, hp = y + 3.3;
    for (const [r, mat, large] of [[NOYAU.rEsc, dedans, NOYAU.porte], [NOYAU.rMur, dehors, NOYAU.porte], [2.45, gaine, NOYAU.porteCab]]) {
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
      lot.add(M.dalles, secteur(NOYAU.rEsc - 0.02, NOYAU.rMur - 0.01, -av, av, y - 0.45, y).translate(CX, 0, CZ), 4);
      lot.add(M.dalles, secteur(2.23, NOYAU.rMin + 0.01, -ac, ac, y - 0.2, y).translate(CX, 0, CZ), 4);
      lot.add(M.laiton, boite(2 * NOYAU.porteCab + 0.2, 0.2, 0.3, CX, y + 3.38, CZ + 2.45));
      const panneau = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.5), new THREE.MeshBasicMaterial({ map: enseigne(NIVEAUX[j].nom, j ? `niveau ${j} · ${y - BASE} m` : 'niveau 0 · départ'), toneMapped: false, color: 0xbbbbbb }));
      panneau.position.set(CX, y + 3.85, CZ + 2.5); g.add(panneau);
      const vantaux = [-1, 1].map(s => { const m = new THREE.Mesh(uvMonde(new THREE.BoxGeometry(NOYAU.porteCab, 3.3, 0.07).toNonIndexed(), 3), M.mur); m.position.set(CX, y + 1.65, CZ + 2.46); m.userData.s = s; g.add(m); return m; });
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

  /** Suit le personnage (ou la caméra de photo) : niveaux proches affichés, lampes, portes. */
  function actualiser(pos, oeil) {
    const y = oeil.y, j = NIVEAUX.reduce((b, n, i) => n.y - 1 <= y ? i : b, 0), n = NIVEAUX[j];
    salles.forEach((g, i) => { const m = NIVEAUX[i]; g.visible = y > m.y - 2.5 && y < m.y + m.salle + 2.5; });
    segments.forEach(g => { const s = g.userData.y; g.visible = (y > s - 36 && y < s + 36) || (s >= n.y && s < n.y + n.salle); });   // 36 m : en deçà on voyait le vide en regardant dans la cage ; dans une salle haute, tout le noyau reste visible
    animations.forEach((f, i) => { if (salles[i].visible) f(performance.now() / 1000, pos); });
    const cab = monde.cab;
    cabine.position.y = cab.y; cabine.visible = Math.abs(cab.y - y) < 30;
    coulisser(vantauxCab, cab.porte, 0);
    for (const p of portes) coulisser(p.vantaux, cab.v === 0 && Math.abs(cab.y - NIVEAUX[p.j].y) < 0.01 ? cab.porte : 0, CX);
    const h = n.y + Math.min(n.salle * 0.7, 9), dansNoyau = Math.hypot(pos.x - CX, pos.z - CZ) < NOYAU.rMur, fort = j === 0 ? 1 : 2.2;
    lampes[1].position.set(9, h - 2.5, 3); lampes[2].position.set(-9, h - 2.5, 3); lampes[3].position.set(0, h, 13);
    lampes[1].intensity = 60 * fort; lampes[2].intensity = 60 * fort; lampes[3].intensity = j === 0 ? 45 : 110;
    if (dansNoyau) { lampes[0].position.set(pos.x, pos.y + 2.6, pos.z); lampes[0].intensity = 11; lampes[0].color.set(0xffc98a); }
    else if (j === 0) { lampes[0].position.set(0, n.y + 5, 9); lampes[0].intensity = 55; lampes[0].color.set(0xdff2ff); }
    else { lampes[0].position.set(0, h + 2, 2); lampes[0].intensity = 120; lampes[0].color.set(0xffd9ae); }
    tache.position.set(pos.x, monde.sol(pos.x, pos.z, pos.y) + 0.03, pos.z);
    tache.visible = tache.position.y > pos.y - 1.5;
  }

  return { scene, monde, actualiser, tache, FOND };
}
