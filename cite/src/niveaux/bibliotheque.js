// La bibliothèque : hautes travées de livres et d'archives à cristaux, tables de lecture, galerie praticable
// desservie par un grand escalier en demi-lune, et la « colonne de mémoire » au milieu de la salle.
// decorer({ lot, monde, M, j, n, y, h, groupe, q }) : lot.add(matiere, geometrie, tuile) ; monde.obstacles[j] / monde.disques[j] ;
// y = sol, h = plafond ; peut renvoyer une fonction (secondes, position) appelée tant que le niveau est affiché.
// Attention (monde.js) : un obstacle n'a pas de dessous, il arrête tout ce qui a les pieds plus bas que son y1.
import * as THREE from 'three';
import { EP, NOYAU, pan } from '../tour.js';
import { gardeCorps } from '../hall.js';
import { rng } from '../../../src/util.js';

const TAU = Math.PI * 2;
const GALERIE = 4;                       // hauteur du plancher de la galerie
const FOND = 4;                          // profondeur de la galerie
const boite = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cyl = (r0, r1, h, x, y, z, n = 24) => new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y + h / 2, z);
const anneau = (r, e, x, y, z, n = 40) => new THREE.TorusGeometry(r, e, 6, n).rotateX(Math.PI / 2).translate(x, y, z);

/** Repère local posé dans la salle : x le long du meuble, +z vers l'avant. */
function repere(x, z, ry) {
  const c = Math.cos(ry), s = Math.sin(ry);
  return {
    x, z, ry,
    au: (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c],
    poser: (g, y) => g.rotateY(ry).translate(x, y, z),
  };
}

/** Quadrilatères accumulés dans une seule géométrie (livres, cristaux) : bien plus léger que des milliers de boîtes. */
function amas() {
  const pos = [], uv = [];
  return {
    quad(a, b, c, d, ua, ub, uc, ud) { pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud); },
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals(); return g;
    },
    get vide() { return !pos.length; },
  };
}

function toile(w, h, peindre) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; peindre(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const CUIRS = ['#7c2f22', '#23503f', '#243a5e', '#8a5a1e', '#4d2746', '#6b4426', '#2f5a63', '#9a7b45', '#5a1f28', '#36482a', '#1f2c44', '#a0662c', '#713a1c', '#44556a', '#86361f', '#b08d5a'];

/** Seize dos de reliure côte à côte : cuir, nerfs dorés, étiquette. */
function dos(r) {
  return toile(512, 256, g => {
    CUIRS.forEach((c, i) => {
      const x = i * 32;
      g.fillStyle = c; g.fillRect(x, 0, 32, 256);
      const d = g.createLinearGradient(x, 0, x + 32, 0); d.addColorStop(0, 'rgba(0,0,0,.55)'); d.addColorStop(0.35, 'rgba(255,230,190,.16)'); d.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = d; g.fillRect(x, 0, 32, 256);
      g.fillStyle = '#d9ab55';
      for (const y of [16, 30, 206, 232]) if (r() < 0.85) g.fillRect(x + 3, y, 26, 3 + (r() * 3 | 0));
      const ye = 52 + r() * 50;
      g.fillStyle = r() < 0.5 ? '#e4c88a' : '#1c1009'; g.fillRect(x + 5, ye, 22, 44);
      g.fillStyle = r() < 0.5 ? '#7a4a16' : '#e0b566';
      for (let k = 0; k < 4; k++) g.fillRect(x + 9 + r() * 4, ye + 7 + k * 9, 8 + r() * 7, 3);
      if (r() < 0.6) { g.strokeStyle = '#d9ab55'; g.lineWidth = 2; g.beginPath(); g.arc(x + 16, 170, 7, 0, TAU); g.stroke(); }
    });
  });
}

/** Rayonnages peints pour les étages hauts : cinq tablettes de reliures, quelques cases à cristaux. */
function lointain(r) {
  const t = toile(512, 512, (g, w) => {
    g.fillStyle = '#100a06'; g.fillRect(0, 0, w, w);
    for (let j = 0; j < 5; j++) {
      const bas = (j + 1) * 102.4 - 8;
      for (let x = 2; x < w - 8;) {
        const l = 6 + r() * 12, hh = 58 + r() * 30;
        if (r() < 0.035) { x += 14 + r() * 20; continue; }
        g.fillStyle = CUIRS[r() * CUIRS.length | 0]; g.fillRect(x, bas - hh, l - 1, hh);
        g.fillStyle = 'rgba(230,185,100,.8)'; g.fillRect(x + 1, bas - hh + 8, l - 3, 3); g.fillRect(x + 1, bas - 14, l - 3, 3);
        x += l;
      }
      if (r() < 0.7) {
        const x = 30 + r() * 380; g.fillStyle = '#0a1416'; g.fillRect(x, bas - 88, 80, 88);
        for (let k = 0; k < 5; k++) { g.fillStyle = r() < 0.75 ? '#7af0e6' : '#ffc676'; const cx = x + 8 + k * 15, hh = 34 + r() * 40; g.beginPath(); g.moveTo(cx, bas); g.lineTo(cx, bas - hh); g.lineTo(cx + 4, bas - hh - 9); g.lineTo(cx + 8, bas - hh); g.lineTo(cx + 8, bas); g.fill(); }
      }
      g.fillStyle = '#5c3318'; g.fillRect(0, bas, w, 8); g.fillStyle = '#a8803f'; g.fillRect(0, bas, w, 2);
    }
    for (let x = 0; x < w; x += 170) { g.fillStyle = '#3b2a1a'; g.fillRect(x, 0, 12, w); g.fillStyle = '#b08d50'; g.fillRect(x + 4, 0, 3, w); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function decorer({ lot, monde, M, j, n, y, h, groupe }) {
  const r = rng(2031), obstacles = monde.obstacles[j], disques = monde.disques[j];
  const F = k => pan(k, n.ap, EP);

  const texDos = dos(r), texLoin = lointain(r);
  const reliure = new THREE.MeshStandardMaterial({ map: texDos, emissive: 0xffffff, emissiveMap: texDos, emissiveIntensity: 0.09, roughness: 0.55, metalness: 0.15 });
  const etages = new THREE.MeshStandardMaterial({ map: texLoin, emissive: 0xffffff, emissiveMap: texLoin, emissiveIntensity: 0.2, roughness: 0.7, metalness: 0.1 });
  const lueur = (c, i) => new THREE.MeshStandardMaterial({ color: 0x0c1a1c, emissive: c, emissiveIntensity: i, roughness: 0.2, metalness: 0.1 });
  const turquoise = lueur(0x3fe0d2, 1.35), opale = lueur(0xbfefff, 1.05), miel = lueur(0xffb45a, 1.15);
  const coeur = lueur(0x52d8e0, 1.1);
  const parchemin = new THREE.MeshStandardMaterial({ color: 0xcdb98c, emissive: 0x4a3a1c, roughness: 0.8, metalness: 0 });

  const livres = amas();

  /** Une reliure debout dans le repère R : face avant en zf (côté `sens`), posée à la hauteur yb. */
  function reliureDebout(R, x0, w, yb, hb, zf, zb, sens) {
    const c = r() * 16 | 0, u0 = c / 16 + 0.002, u1 = (c + 1) / 16 - 0.002, um = c / 16 + 0.006;
    const P = (lx, ly, lz) => { const [px, pz] = R.au(lx, lz * sens); return [px, ly, pz]; };
    const xa = sens > 0 ? x0 : x0 + w, xb = sens > 0 ? x0 + w : x0;
    livres.quad(P(xa, yb, zf), P(xb, yb, zf), P(xb, yb + hb, zf), P(xa, yb + hb, zf), [u0, 0], [u1, 0], [u1, 1], [u0, 1]);
    const nu = [um, 0.55];
    livres.quad(P(xa, yb, zb), P(xa, yb, zf), P(xa, yb + hb, zf), P(xa, yb + hb, zb), nu, nu, nu, nu);
    livres.quad(P(xb, yb, zf), P(xb, yb, zb), P(xb, yb + hb, zb), P(xb, yb + hb, zf), nu, nu, nu, nu);
    livres.quad(P(xa, yb + hb, zf), P(xb, yb + hb, zf), P(xb, yb + hb, zb), P(xa, yb + hb, zb), nu, nu, nu, nu);
  }

  /** Une case d'archives : des cristaux taillés dressés sur leur socle. */
  function cristaux(R, x0, w, yb, haut, z, sens) {
    const mat = r() < 0.62 ? turquoise : r() < 0.6 ? opale : miel;
    const nb = Math.max(2, Math.floor(w / 0.24)), pas = w / nb;
    for (let i = 0; i < nb; i++) {
      const [px, pz] = R.au(x0 + (i + 0.5) * pas, z * sens), hc = haut * (0.38 + r() * 0.3), ray = 0.055 + r() * 0.03;
      lot.add(M.laiton, cyl(ray * 1.5, ray * 1.7, 0.08, px, yb, pz, 6));
      lot.add(mat, new THREE.OctahedronGeometry(ray).scale(1, hc / ray / 2, 1).rotateY(r() * 3).translate(px, yb + 0.08 + hc / 2, pz));
    }
  }

  /**
   * Rayonnage droit : largeur w, hauteur H, profondeur d, garni sur sa face avant (et arrière si `double`).
   * `base` est l'altitude du pied. La collision est ajoutée par l'appelant.
   */
  function rayonnage(R, w, H, d, base, { double = false, archives = 0.14 } = {}) {
    const local = (mat, g, tuile) => lot.add(mat, R.poser(g, base), tuile);
    const B = (mat, bw, bh, bd, lx, ly, lz) => local(mat, new THREE.BoxGeometry(bw, bh, bd).translate(lx, ly, lz));
    const nt = Math.max(1, Math.round(w / 2.4)), travee = w / nt, ne = Math.max(1, Math.floor((H - 0.55) / 0.92)), pas = (H - 0.55) / ne;
    B(M.noir, w, H - 0.3, double ? 0.12 : 0.06, 0, (H - 0.3) / 2, double ? 0 : -d / 2 + 0.03);
    B(M.bronze, w + 0.16, 0.24, d + 0.14, 0, 0.12, 0);                       // socle
    B(M.bronze, w + 0.2, 0.26, d + 0.18, 0, H - 0.17, 0);                    // couronnement
    B(M.laiton, w + 0.24, 0.05, d + 0.22, 0, H - 0.02, 0);
    for (let i = 0; i <= nt; i++) {
      const x = -w / 2 + i * travee;
      B(M.bronze, 0.14, H - 0.3, d + 0.04, x, (H - 0.3) / 2, 0);
      for (const s of double ? [-1, 1] : [1]) B(M.laiton, 0.05, H - 0.6, 0.03, x, H / 2 - 0.1, s * (d / 2 + 0.035));
    }
    for (let e = 0; e < ne; e++) B(M.bois, w, 0.06, d - 0.02, 0, 0.25 + e * pas, 0);
    for (const sens of double ? [1, -1] : [1]) {
      B(M.ambre, w - 0.3, 0.035, 0.035, 0, H - 0.34, sens * (d / 2 + 0.05));
      const zf = d / 2 - 0.05, zb = double ? 0.08 : -d / 2 + 0.07;
      for (let i = 0; i < nt; i++) for (let e = 0; e < ne; e++) {
        const x0 = -w / 2 + i * travee + 0.09, large = travee - 0.18, yb = base + 0.28 + e * pas, dispo = pas - 0.1;
        // le repère vu de derrière est retourné : x0 reste dans l'espace du meuble
        if (r() < archives) {
          B(turquoise, large - 0.1, 0.02, 0.02, x0 + large / 2, yb - base + dispo - 0.01, sens * zf);
          cristaux(R, x0, large, yb, dispo, (zf + zb) / 2 + 0.03, sens);
          continue;
        }
        for (let x = x0; x < x0 + large - 0.08;) {
          if (r() < 0.035) { x += 0.12 + r() * 0.25; continue; }
          const lg = Math.min(0.075 + r() * 0.12, x0 + large - x);
          reliureDebout(R, x, lg * 0.93, yb, dispo * (0.6 + r() * 0.36), zf - r() * 0.05, zb, sens);
          x += lg;
        }
      }
    }
  }
  const bloc = (R, hx, hz, y1, o = {}) => obstacles.push({ x: R.x, z: R.z, hx, hz, a: -R.ry, y1, ...o });
  /** Repère collé au pan k : centre en u, à `prof` devant le mur intérieur, tourné vers la salle. */
  const auMur = (k, u, prof) => { const f = F(k), p = f.point(u, 0, prof); return repere(p.x, p.z, Math.atan2(-f.nx, -f.nz)); };

  /** Échelle de laiton appuyée contre un rayonnage (le pied avancé de `recul`). */
  function echelle(R, lx, recul, haut, face = 0.4) {
    const L = Math.hypot(recul, haut), a = Math.atan2(recul, haut);
    const pose = g => R.poser(g.rotateX(-a).translate(lx, haut / 2, recul / 2 + face), y);
    for (const s of [-1, 1]) lot.add(M.laiton, pose(new THREE.BoxGeometry(0.07, L, 0.09).translate(s * 0.32, 0, 0)));
    for (let t = -L / 2 + 0.3; t < L / 2 - 0.1; t += 0.32) lot.add(M.bois, pose(new THREE.BoxGeometry(0.62, 0.045, 0.07).translate(0, t, 0)));
    const [px, pz] = R.au(lx, recul + 0.25);
    obstacles.push({ x: px, z: pz, r: 0.45, y1: y + 2.6, bas: true });
  }

  // ------------------------------------------------------------ les travées au sol (double face)
  for (const s of [-1, 1]) {
    for (const [z, x0, x1] of [[-16.5, 9.4, 16.8], [-10.2, 9.2, 17.2], [-3.9, 6.4, 15.6], [8.6, 6.4, 15.6], [13.6, 6.4, 13.6]]) {
      const R = repere(s * (x0 + x1) / 2, z, 0), w = x1 - x0;
      rayonnage(R, w, 7.4, 1.1, y, { double: true });
      bloc(R, w / 2 + 0.1, 0.62, y + 7.5);
      // joues aux deux bouts : un écran ajouré dans son cadre de laiton, coiffé d'un cristal
      for (const [xj, dehors] of [[x0 - 0.12, -1], [x1 + 0.12, 1]]) {
        const xi = s * xj, face = s * dehors;
        lot.add(M.bronze, boite(0.16, 7.5, 1.24, xi, y + 3.75, z));
        lot.add(M.ajoure, new THREE.PlaneGeometry(0.72, 3.4).rotateY(face * Math.PI / 2).translate(xi + face * 0.09, y + 3.2, z));
        for (const a of [1.35, 5.05]) lot.add(M.laiton, boite(0.2, 0.08, 0.9, xi, y + a, z));
        for (const e of [-1, 1]) lot.add(M.laiton, boite(0.2, 3.7, 0.07, xi, y + 3.2, z + e * 0.4));
        lot.add(turquoise, new THREE.OctahedronGeometry(0.16).scale(1, 2, 1).translate(xi, y + 7.85, z));
      }
    }
  }
  echelle(repere(-13, 8.6, Math.PI), 0, 1.4, 6.4, 0.62);
  echelle(repere(13, -3.9, 0), 0, 1.3, 6.4, 0.62);

  // ------------------------------------------------------------ les murs sans galerie : rayonnages jusqu'à la corniche
  for (const [k, ua, ub] of [[2, -8.8, null], [3, null, null], [4, null, null], [5, null, null], [6, null, null]]) {
    const f = F(k), a = ua ?? f.u0 + 1.4, b = ub ?? f.u1 - 1.4, R = auMur(k, (a + b) / 2, 0.34);
    rayonnage(R, b - a, 11.4, 0.62, y, { archives: 0.2 });
    bloc(R, (b - a) / 2 + 0.1, 0.4, y + 11.5);
    if (k === 6 || k === 2) echelle(R, k === 6 ? 2.5 : -2, 1.7, 7.6);
  }

  // ------------------------------------------------------------ la galerie, sur les pans 7, 0 et 1
  const G = y + GALERIE, dF = F(0).d - FOND;                              // distance de la façade de la galerie à l'axe
  const coin = dF * Math.tan(Math.PI / 8), bout = F(0).u1;
  for (const k of [7, 0, 1]) {
    const f = F(k), R = auMur(k, 0, FOND / 2);
    obstacles.push({ x: R.x, z: R.z, hx: bout, hz: FOND / 2, a: -R.ry, y1: G });   // la masse pleine sous le plancher
    // le plancher praticable : des disques le long du milieu de la bande
    for (let u = -bout + 1.2; u <= bout - 1.2 + 1e-6; u += (2 * bout - 2.4) / 13) { const p = f.point(u, 0, FOND / 2); disques.push({ x: p.x, z: p.z, r: 2, y: G }); }
  }
  // raccords des deux angles intérieurs
  for (const [a, b] of [[7, 0], [0, 1]]) { const p = F(a).point(coin + 0.6, 0, FOND / 2), q = F(b).point(-coin - 0.6, 0, FOND / 2); disques.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, r: 2.2, y: G }); }

  // dessus du plancher
  const pt = (k, u, prof) => { const p = F(k).point(u, 0, prof); return new THREE.Vector2(p.x, -p.z); };
  const contour = [pt(7, -bout, FOND), pt(0, -coin, FOND), pt(0, coin, FOND), pt(1, bout, FOND), pt(1, bout, 0), pt(0, bout, 0), pt(0, -bout, 0), pt(7, -bout, 0)];
  lot.add(M.dalles, new THREE.ShapeGeometry(new THREE.Shape(contour)).rotateX(-Math.PI / 2).translate(0, G + 0.004, 0), 4);

  // façade : rayonnages sous la galerie, rive moulurée, garde-corps
  const V = (k, u, prof) => F(k).point(u, G, prof);
  for (const [k, a, b] of [[7, -bout, coin], [0, -coin, -5], [0, 5, coin], [1, -coin, bout]]) {
    const R = auMur(k, (a + b) / 2, FOND - 0.25);
    rayonnage(R, b - a - 0.3, GALERIE - 0.2, 0.5, y, { archives: 0.22 });
  }
  {  // derrière l'escalier, un fond de bronze ; les deux bouts de la galerie, des panneaux ajourés
    const R = auMur(0, 0, FOND - 0.05);
    lot.add(M.bronze, R.poser(new THREE.BoxGeometry(10, GALERIE - 0.05, 0.1).translate(0, GALERIE / 2, 0), y));
    for (const [k, u, s] of [[7, -bout, -1], [1, bout, 1]]) {
      const f = F(k), p = f.point(u, 0, FOND / 2), ry = Math.atan2(s * f.tx, s * f.tz), B = repere(p.x, p.z, ry);
      lot.add(M.mur, B.poser(new THREE.BoxGeometry(FOND, GALERIE, 0.12).translate(0, GALERIE / 2, -0.06), y), 6);
      for (const x of [-0.9, 0.9]) {
        lot.add(M.ajoure, B.poser(new THREE.PlaneGeometry(1.3, 2.6).translate(x, 2, 0.01), y));
        for (const e of [-1, 1]) lot.add(M.laiton, B.poser(new THREE.BoxGeometry(0.09, 2.8, 0.1).translate(x + e * 0.7, 2, 0.02), y));
        for (const a of [0.62, 3.38]) lot.add(M.laiton, B.poser(new THREE.BoxGeometry(1.5, 0.09, 0.1).translate(x, a, 0.02), y));
      }
    }
  }
  for (const [k, a, b] of [[7, -bout, coin], [0, -coin, coin], [1, -coin, bout]]) {
    const R = auMur(k, (a + b) / 2, FOND);
    lot.add(M.laiton, R.poser(new THREE.BoxGeometry(b - a, 0.16, 0.22).translate(0, -0.07, 0.02), G));
    lot.add(M.ambre, R.poser(new THREE.BoxGeometry(b - a - 0.4, 0.05, 0.05).translate(0, -0.2, 0.06), G));
  }
  const rambarde = (p, q) => gardeCorps(lot, monde, j, M, p, q, G);
  rambarde(V(7, -bout + 0.05, FOND - 0.06), V(7, coin, FOND - 0.06));
  rambarde(V(0, -coin, FOND - 0.06), V(0, -1.45, FOND - 0.06));
  rambarde(V(0, 1.45, FOND - 0.06), V(0, coin, FOND - 0.06));
  rambarde(V(1, -coin, FOND - 0.06), V(1, bout - 0.05, FOND - 0.06));
  rambarde(V(7, -bout + 0.06, 0.1), V(7, -bout + 0.06, FOND - 0.1));
  rambarde(V(1, bout - 0.06, 0.1), V(1, bout - 0.06, FOND - 0.1));

  // au fond de la galerie : hauts rayonnages, et au centre le grand reliquaire de cristaux
  for (const [k, a, b] of [[7, -8.8, 8.8], [0, -9, -3.4], [0, 3.4, 9], [1, -8.8, 8.8]]) {
    const R = auMur(k, (a + b) / 2, 0.3);
    rayonnage(R, b - a, 7.4, 0.52, G, { archives: 0.16 });
    bloc(R, (b - a) / 2 + 0.1, 0.34, y + 11.5);
  }
  {
    const R = auMur(0, 0, 0.16), L = (mat, g, tuile) => lot.add(mat, R.poser(g, G), tuile);
    L(M.bronze, new THREE.BoxGeometry(6.2, 7.5, 0.2).translate(0, 3.75, -0.06));
    L(M.cristal, new THREE.CircleGeometry(2.1, 48).translate(0, 4.6, 0.07));
    for (const ray of [2.15, 2.6]) L(M.laiton, new THREE.TorusGeometry(ray, 0.09, 8, 64).translate(0, 4.6, 0.1));
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; L(M.laiton, new THREE.BoxGeometry(0.07, 0.75, 0.08).translate(0, 2.4, 0.11).rotateZ(a).translate(0, 4.6, 0)); L(i % 2 ? turquoise : miel, new THREE.OctahedronGeometry(0.11).scale(1, 2.2, 0.6).translate(0, 2.4, 0.2).rotateZ(a + TAU / 32).translate(0, 4.6, 0)); }
    L(turquoise, new THREE.OctahedronGeometry(0.55).scale(1, 1.6, 0.5).translate(0, 4.6, 0.22));
    for (const x of [-2.7, 2.7]) { L(M.tube, new THREE.CylinderGeometry(0.17, 0.17, 6.6, 16).translate(x, 3.7, 0.22)); for (const a of [0.4, 2.5, 4.9, 7]) L(M.laiton, new THREE.CylinderGeometry(0.26, 0.26, 0.16, 16).translate(x, a, 0.22)); }
    L(M.ajoure, new THREE.PlaneGeometry(4.6, 1.3).translate(0, 1.15, 0.07));
    for (const a of [0.42, 1.88]) L(M.laiton, new THREE.BoxGeometry(4.8, 0.1, 0.12).translate(0, a, 0.08));
    bloc(R, 3.2, 0.34, y + 11.5);
  }

  // ------------------------------------------------------------ le grand escalier en demi-lune : un disque par marche
  const centre = F(0).point(0, 0, FOND);
  for (let i = 0; i < 10; i++) {
    const ray = 1.3 + 0.4 * (9 - i), haut = 0.4 * (i + 1);
    disques.push({ x: centre.x, z: centre.z, r: ray, y: y + haut });
    lot.add(M.dalles, new THREE.CylinderGeometry(ray - 0.02, ray - 0.02, 0.4, 48, 1, false, Math.PI / 2, Math.PI).translate(centre.x, y + haut - 0.2, centre.z), 4);
    lot.add(M.laiton, new THREE.TorusGeometry(ray - 0.03, 0.028, 6, 48, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI).translate(centre.x, y + haut, centre.z));
    lot.add(M.ambre, new THREE.TorusGeometry(ray - 0.01, 0.014, 4, 48, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI).translate(centre.x, y + haut - 0.09, centre.z));
  }
  // deux bornes lumineuses au pied de l'escalier
  for (const s of [-1, 1]) borne(s * 6.1, centre.z - 2.6, 4.4);

  function borne(x, z, haut) {
    lot.add(M.bronze, cyl(0.42, 0.52, 0.5, x, y, z, 12));
    const t = new THREE.CylinderGeometry(0.24, 0.24, haut, 20, 1, true), u = t.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2, u.getY(i) * haut / 4);
    lot.add(M.tube, t.translate(x, y + 0.5 + haut / 2, z));
    for (let a = 1.2; a < haut; a += 1.1) { lot.add(M.noir, cyl(0.3, 0.3, 0.14, x, y + a, z, 16)); lot.add(M.laiton, anneau(0.31, 0.02, x, y + a + 0.14, z, 20)); }
    lot.add(M.bronze, cyl(0.38, 0.3, 0.32, x, y + 0.5 + haut, z, 12));
    lot.add(turquoise, new THREE.OctahedronGeometry(0.2).scale(1, 1.8, 1).translate(x, y + haut + 1.18, z));
    obstacles.push({ x, z, r: 0.55, y1: y + haut + 1.5 });
  }

  // ------------------------------------------------------------ la colonne de mémoire
  const cx = 0, cz = 7;
  lot.add(M.bronze, cyl(2.0, 2.15, 0.4, cx, y, cz, 12)); lot.add(M.laiton, cyl(1.65, 1.75, 0.35, cx, y + 0.4, cz, 12)); lot.add(M.bronze, cyl(1.1, 1.45, 0.7, cx, y + 0.75, cz, 12));
  lot.add(turquoise, anneau(2.08, 0.035, cx, y + 0.3, cz, 64)); lot.add(turquoise, anneau(1.45, 0.03, cx, y + 0.8, cz, 48));
  obstacles.push({ x: cx, z: cz, r: 2.1, y1: y + 23 });
  const TETE = 21;
  lot.add(coeur, cyl(0.16, 0.36, TETE - 1.4, cx, y + 1.4, cz, 8));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, x = cx + Math.sin(a) * 0.98, z = cz + Math.cos(a) * 0.98;
    lot.add(M.laiton, cyl(0.045, 0.07, TETE - 1.4, x, y + 1.4, z, 8));
  }
  for (let a = 3.2, e = 0; a < TETE - 1; a += 2.5, e++) {
    lot.add(M.bronze, anneau(1.04, 0.09, cx, y + a, cz, 40)); lot.add(M.laiton, anneau(1.04, 0.035, cx, y + a + 0.12, cz, 40));
    const nb = 9;
    for (let i = 0; i < nb; i++) {            // gerbe de cristaux plantée dans chaque anneau
      const b = i / nb * TAU + e * 0.5, long = 0.5 + r() * 0.75, mat = (i + e) % 5 === 0 ? miel : i % 2 ? turquoise : opale;
      lot.add(M.laiton, boite(0.08, 0.08, 0.8, cx + Math.sin(b) * 0.62, y + a, cz + Math.cos(b) * 0.62, b));
      lot.add(mat, new THREE.OctahedronGeometry(0.15).scale(1, long / 0.15 / 1.6, 1).rotateX(0.35).translate(0, long * 0.35, 0.55).rotateY(b).translate(cx, y + a, cz));
    }
  }
  lot.add(M.laiton, cyl(0.5, 1.15, 0.5, cx, y + TETE, cz)); lot.add(opale, new THREE.OctahedronGeometry(0.8).scale(1, 2.4, 1).translate(cx, y + TETE + 2.3, cz));
  for (const a of [0, Math.PI / 2]) lot.add(M.laiton, new THREE.TorusGeometry(1.5, 0.05, 6, 48).scale(1, 1.5, 1).rotateY(a).translate(cx, y + TETE + 2.3, cz));
  lot.add(M.laiton, cyl(0.06, 0.06, h - y - TETE - 4.4, cx, y + TETE + 4.4, cz, 8));   // tige jusqu'au plafond

  // anneaux tournants, portés par des rayons depuis un collier
  const tournants = [[5.2, 2.7, 1], [10.2, 2.2, -0.7]].map(([alt, ray, sens]) => {
    const g = new THREE.Group(); g.position.set(cx, y + alt, cz); g.userData.sens = sens;
    g.add(new THREE.Mesh(anneau(ray, 0.07, 0, 0, 0, 72), M.laiton), new THREE.Mesh(anneau(ray - 0.16, 0.02, 0, 0, 0, 72), turquoise), new THREE.Mesh(anneau(1.14, 0.1, 0, 0, 0, 40), M.bronze));
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU, ra = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, ray - 1.1).translate(0, 0, (ray + 1.1) / 2).rotateY(a), M.laiton);
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.2).scale(1, 1.8, 1).translate(Math.sin(a) * ray, 0, Math.cos(a) * ray), i % 2 ? miel : turquoise);
      g.add(ra, c);
    }
    groupe.add(g); return g;
  });

  // incrustations au sol
  for (const ray of [2.7, 2.95, 4.3]) lot.add(M.laiton, new THREE.RingGeometry(ray, ray + 0.07, 96).rotateX(-Math.PI / 2).translate(cx, y + 0.007, cz));
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; lot.add(M.laiton, boite(0.05, 0.004, 1.25, cx + Math.sin(a) * 3.6, y + 0.006, cz + Math.cos(a) * 3.6, a)); }
  for (const x of [-5.4, 5.4]) { lot.add(M.laiton, boite(0.08, 0.004, 19, x, y + 0.006, 6.5)); lot.add(turquoise, boite(0.04, 0.004, 19, x - Math.sign(x) * 0.18, y + 0.006, 6.5)); }

  // ------------------------------------------------------------ tables de lecture
  function table(x, z) {
    lot.add(M.bois, boite(3.1, 0.09, 1.15, x, y + 0.88, z)); lot.add(M.laiton, boite(3.18, 0.03, 1.23, x, y + 0.855, z));
    for (const s of [-1.25, 1.25]) { lot.add(M.bronze, boite(0.14, 0.82, 0.8, x + s, y + 0.43, z)); lot.add(M.laiton, boite(0.2, 0.06, 0.95, x + s, y + 0.04, z)); }
    lot.add(M.bronze, boite(2.4, 0.08, 0.08, x, y + 0.28, z));
    obstacles.push({ x, z, hx: 1.6, hz: 0.62, a: 0, y1: y + 1.4, bas: true });
    // lampe de lecture à deux globes
    lot.add(M.laiton, cyl(0.16, 0.2, 0.05, x, y + 0.925, z, 12)); lot.add(M.laiton, cyl(0.025, 0.025, 0.42, x, y + 0.96, z, 8));
    lot.add(M.laiton, boite(0.62, 0.035, 0.035, x, y + 1.38, z));
    for (const s of [-0.3, 0.3]) { lot.add(M.bronze, cyl(0.04, 0.15, 0.1, x + s, y + 1.3, z, 12)); lot.add(turquoise, new THREE.SphereGeometry(0.07, 10, 8).translate(x + s, y + 1.29, z)); }
    // livres ouverts, pile, lecteur à cristal
    for (const s of [-0.85, 0.9]) {
      const a = (r() - 0.5) * 0.5;
      for (const c of [-1, 1]) lot.add(parchemin, new THREE.BoxGeometry(0.28, 0.02, 0.38).rotateZ(c * 0.1).translate(c * 0.14, 0.02, 0).rotateY(a).translate(x + s, y + 0.93, z + 0.18 * Math.sign(s)));
      lot.add(M.bois, boite(0.62, 0.015, 0.42, x + s, y + 0.932, z + 0.18 * Math.sign(s), a));
    }
    for (let k = 0; k < 3; k++) lot.add(k === 1 ? M.noir : M.bronze, boite(0.36 - k * 0.03, 0.07, 0.26, x + 0.5, y + 0.965 + k * 0.072, z - 0.32, r() * 0.7));
    lot.add(M.laiton, cyl(0.09, 0.11, 0.07, x - 0.42, y + 0.925, z - 0.3, 10)); lot.add(miel, new THREE.OctahedronGeometry(0.09).scale(1, 1.8, 1).translate(x - 0.42, y + 1.16, z - 0.3));
  }
  function tabouret(x, z) {
    lot.add(M.laiton, cyl(0.06, 0.09, 0.46, x, y + 0.03, z, 10)); lot.add(M.noir, cyl(0.26, 0.3, 0.04, x, y, z, 16));
    lot.add(M.bois, cyl(0.27, 0.27, 0.08, x, y + 0.49, z, 20)); lot.add(M.laiton, anneau(0.27, 0.018, x, y + 0.53, z, 24));
    obstacles.push({ x, z, r: 0.28, y1: y + 1.3, bas: true });
  }
  for (const s of [-1, 1]) for (const z of [0.5, 4.5]) { table(s * 10, z); for (const dx of [-0.75, 0.75]) tabouret(s * 10 + dx, z + (z < 2 ? -1.05 : 1.05)); }

  // globe planétaire et pupitre d'index près de l'entrée de l'allée
  for (const s of [-1, 1]) {
    const x = s * 5.6, z = 2.5;
    lot.add(M.bronze, cyl(0.4, 0.55, 0.9, x, y, z, 10));
    if (s < 0) {
      lot.add(opale, new THREE.IcosahedronGeometry(0.34, 1).translate(x, y + 1.5, z));
      lot.add(M.laiton, cyl(0.06, 0.11, 0.35, x, y + 0.9, z, 10)); lot.add(M.laiton, cyl(0.022, 0.022, 1.14, x, y + 0.93, z, 8));   // pied et axe qui portent le globe
      lot.add(M.laiton, anneau(0.55, 0.022, x, y + 1.5, z, 40));
      for (const e of [0, Math.PI / 2]) lot.add(M.laiton, boite(1.1, 0.025, 0.025, x, y + 1.5, z, e));
      for (const [a, b] of [[0.4, 0], [-0.5, 1.2], [1.2, 0.5]]) lot.add(M.laiton, new THREE.TorusGeometry(0.55, 0.018, 6, 40).rotateX(a).rotateZ(b).translate(x, y + 1.5, z));
    } else {
      lot.add(M.laiton, new THREE.BoxGeometry(1.1, 0.07, 0.75).rotateX(-0.3).translate(x, y + 1.06, z));
      lot.add(M.cristal, new THREE.PlaneGeometry(0.9, 0.55).rotateX(-Math.PI / 2 - 0.3).translate(x, y + 1.105, z + 0.012));
    }
    obstacles.push({ x, z, r: 0.62, y1: y + 2, bas: true });
  }

  // ------------------------------------------------------------ autour du noyau : niches d'archives (sauf la porte)
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU + TAU / 24;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.4) continue;
    const ray = NOYAU.rMur + 0.015, B = repere(NOYAU.x + Math.sin(a) * ray, NOYAU.z + Math.cos(a) * ray, a);
    const L = (mat, g) => lot.add(mat, B.poser(g, y));
    L(M.bronze, new THREE.BoxGeometry(1.75, 8.6, 0.04).translate(0, 4.6, 0));
    for (const s of [-1, 1]) L(M.laiton, new THREE.BoxGeometry(0.09, 8.6, 0.09).translate(s * 0.9, 4.6, 0.03));
    for (let e = 0; e < 7; e++) {
      L(M.laiton, new THREE.BoxGeometry(1.8, 0.05, 0.1).translate(0, 0.75 + e * 1.15, 0.03));
      for (let k = 0; k < 6; k++) if (r() < 0.86) L(r() < 0.65 ? turquoise : r() < 0.5 ? opale : miel, new THREE.OctahedronGeometry(0.07).scale(1, 3 + r() * 3, 0.5).translate(-0.62 + k * 0.25, 1.3 + e * 1.15, 0.045));
    }
    L(M.laiton, new THREE.TorusGeometry(0.9, 0.07, 6, 24, Math.PI).translate(0, 8.9, 0.03));
  }

  // plus haut, le noyau porte des lames de cristal entre des ceintures de laiton (au-dessus des têtes)
  // (la fin du noyau est doublée un rien en retrait : interieur.js ne montre pas encore ce tronçon vu du sol)
  for (const alt of [10.4, 22, 34]) { lot.add(M.laiton, anneau(NOYAU.rMur + 0.08, 0.13, NOYAU.x, y + alt, NOYAU.z, 96)); lot.add(M.ambre, anneau(NOYAU.rMur + 0.05, 0.03, NOYAU.x, y + alt - 0.3, NOYAU.z, 96)); }
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU, B = repere(NOYAU.x + Math.sin(a) * (NOYAU.rMur + 0.04), NOYAU.z + Math.cos(a) * (NOYAU.rMur + 0.04), a);
    for (const [bas, haut] of [[11.2, 21.2], [22.8, 33.2]]) {
      lot.add(M.bronze, B.poser(new THREE.BoxGeometry(0.5, haut - bas, 0.08).translate(0, (haut - bas) / 2, 0), y + bas));
      for (let e = 0.6; e < haut - bas - 0.5; e += 1.05) lot.add((i + Math.round(e)) % 4 === 0 ? opale : turquoise, B.poser(new THREE.OctahedronGeometry(0.09).scale(1, 4.2, 0.5).translate(0, e, 0.07), y + bas));
    }
  }

  // ------------------------------------------------------------ les étages hauts : la tour de livres continue
  for (let k = 0; k < 8; k++) {
    const f = F(k), a = f.u0 + 1.2, b = f.u1 - 1.2, L = b - a;
    for (const [bas, haut] of [[12.35, 23.35], [24.35, 33.6]]) {
      const R = auMur(k, (a + b) / 2, 0.12), H = haut - bas;
      const g = new THREE.PlaneGeometry(L, H), u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * L / 6, u.getY(i) * H / 5.5);
      lot.add(etages, R.poser(g.translate(0, H / 2, 0), y + bas));
      for (let e = 0; e <= H; e += 2.2) lot.add(M.bois, R.poser(new THREE.BoxGeometry(L, 0.08, 0.22).translate(0, e + 0.05, 0.02), y + bas));
      const nt = Math.round(L / 4);
      for (let i = 0; i <= nt; i++) {
        const x = -L / 2 + i * L / nt;
        lot.add(M.bronze, R.poser(new THREE.BoxGeometry(0.26, H + 0.2, 0.34).translate(x, H / 2, 0.06), y + bas));
        if (i % 2 === 0) lot.add(turquoise, R.poser(new THREE.OctahedronGeometry(0.14).scale(1, 3, 0.6).translate(x, H * 0.5, 0.3), y + bas));
        else lot.add(M.ambre, R.poser(new THREE.BoxGeometry(0.05, H * 0.6, 0.03).translate(x, H / 2, 0.25), y + bas));
      }
    }
  }

  if (!livres.vide) lot.add(reliure, livres.geo());

  return t => {
    for (const g of tournants) g.rotation.y = t * 0.18 * g.userData.sens;
    coeur.emissiveIntensity = 1.05 + Math.sin(t * 1.3) * 0.3;
    turquoise.emissiveIntensity = 1.3 + Math.sin(t * 0.7) * 0.12;
  };
}
