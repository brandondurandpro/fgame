// Le Cauri, petit submersible d'exploration : coque en goutte, bulle avant, deux propulseurs carénés, projecteurs.
// Modèle, pilotage, collisions et caméras. Repère local : la proue vers -z (même convention que la caméra).
import * as THREE from 'three';
import { clamp } from '../../../src/util.js';
import { usure } from '../mondes/textures.js';
import { lot, boite, cyl, boule, tige, TAU } from './outils.js';
import { SURFACE } from './eau.js';
import { PUITS, PIECES, ASCENSEUR, BEQUILLES } from './plan.js';
import { RAYON_MONDE, CENTRE } from './fonds.js';

export const AMARRAGE = { x: 0, y: -0.75, z: -44.5, yaw: Math.PI / 2 };
const RAYON = 1.35, DEMI = 1.15;          // deux sphères, à l'avant et à l'arrière
const dansPuits = (x, z, m = 0) => x > PUITS.x0 - m && x < PUITS.x1 + m && z > PUITS.z0 - m && z < PUITS.z1 + m;

// ------------------------------------------------------------------ volumes pleins de la base
function volumesBase() {
  const l = [];
  const prisme = (poly, y0, y1) => l.push({ t: 'prisme', poly, y0, y1 });
  for (const p of PIECES) if (p.id !== 'hangar') prisme(p.poly, p.couloir || p.id === 'galerie' || p.id === 'salon' ? -0.8 : -2.6, (p.dome ?? p.voute ?? p.h) + 0.4);
  const r = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  // le hangar entoure le puits : quatre blocs, et le toit loin au-dessus du bassin
  const { x0, x1, z0, z1 } = PUITS, Y0 = PUITS.fond, Y1 = 10.5;
  prisme(r(-13.2, -56.2, x0, -31.8), Y0, Y1); prisme(r(x1, -56.2, 13.2, -31.8), Y0, Y1);
  prisme(r(x0, z1, x1, -31.8), Y0, Y1); prisme(r(x0, -56.2, x1, z0), Y0, Y1);
  prisme(r(x0, z0, x1, z1), 9.6, Y1);
  l.push({ t: 'cyl', x: ASCENSEUR.x, z: ASCENSEUR.z, r: ASCENSEUR.r + 0.1, y0: 0, y1: SURFACE });
  for (const [x, z] of BEQUILLES) l.push({ t: 'cyl', x, z, r: 0.55, y0: -24, y1: -0.7 });
  return l;
}

const n2 = { x: 0, y: 0, z: 0 };
/** Si la sphère (p, r) mord le volume, renvoie le déplacement qui l'en sort, sinon null. */
function sortir(s, x, y, z, r) {
  if (s.t === 'sphere') {
    const dx = x - s.x, dy = y - s.y, dz = z - s.z, m = r + s.r, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= m * m) return null;
    const d = Math.sqrt(d2) || 1e-4, k = (m - d) / d; n2.x = dx * k; n2.y = (dy || 1e-4) * k; n2.z = dz * k; return n2;
  }
  if (y < s.y0 - r || y > s.y1 + r) return null;
  const haut = s.y1 + r - y, bas = y - (s.y0 - r);
  let pen, nx, nz;
  if (s.t === 'cyl') {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz) || 1e-4;
    pen = s.r + r - d; if (pen <= 0) return null; nx = dx / d; nz = dz / d;
  } else {
    const poly = s.poly; let cx = 0, cz = 0, max = -Infinity;
    for (const q of poly) { cx += q[0]; cz += q[1]; } cx /= poly.length; cz /= poly.length;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      let ex = b[1] - a[1], ez = a[0] - b[0]; const L = Math.hypot(ex, ez); ex /= L; ez /= L;
      if ((cx - a[0]) * ex + (cz - a[1]) * ez > 0) { ex = -ex; ez = -ez; }
      const d = (x - a[0]) * ex + (z - a[1]) * ez;
      if (d > max) { max = d; nx = ex; nz = ez; }
    }
    pen = r - max; if (pen <= 0) return null;
  }
  if (pen <= haut && pen <= bas) { n2.x = nx * pen; n2.y = 0; n2.z = nz * pen; }
  else { n2.x = 0; n2.z = 0; n2.y = haut < bas ? haut : -bas; }
  return n2;
}

// ------------------------------------------------------------------ modèle
function modele(eau, aniso) {
  const groupe = new THREE.Group(), u = usure(aniso);
  const std = o => eau.mouiller(new THREE.MeshStandardMaterial(o), { caustiques: 0.5 });
  const feu = (c, k) => eau.mouiller(new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
  const M = {
    coque: std({ color: 0xf2a81c, roughness: 0.34, metalness: 0.45, ...u, side: THREE.DoubleSide }), ventre: std({ color: 0x14525c, roughness: 0.4, metalness: 0.65, ...u }),
    acier: std({ color: 0xa8bcc4, roughness: 0.3, metalness: 0.9, ...u }), noir: std({ color: 0x101619, roughness: 0.55, metalness: 0.5 }),
    cyan: feu(0x5ff0ff, 1.8), blanc: feu(0xffffff, 3), rouge: feu(0xff4030, 2),
    verre: eau.verre(0xbdf4ff, 0.02),
  };
  const ext = new THREE.Group(), interieur = new THREE.Group(); groupe.add(ext, interieur);
  const L = lot(), V = lot();
  /** Surface de révolution autour de l'axe z : [[z, rayon]], sur l'arc [a0, a0 + arc] (0 = dessus). */
  const tour = (profil, a0 = 0, arc = TAU, n = 32) => new THREE.LatheGeometry(profil.map(([z, r]) => new THREE.Vector2(r, z)), Math.max(6, n * arc / TAU | 0), a0, arc).rotateX(Math.PI / 2);
  const coque = [[-1.22, 1.0], [-0.95, 1.08], [-0.3, 1.17], [0.4, 1.14], [1.1, 0.95], [1.8, 0.62], [2.4, 0.34], [2.62, 0.18], [2.68, 0.02]];
  // après la rotation, l'angle 0 du tour pointe vers -y : le dos jaune couvre les trois quarts supérieurs
  L.add(M.coque, tour(coque, Math.PI * 0.34, Math.PI * 1.32, 40));
  L.add(M.ventre, tour(coque, -Math.PI * 0.34, Math.PI * 0.68, 20));
  for (const [z, r, mat] of [[-1.22, 1.01, M.acier], [-0.32, 1.17, M.noir], [1.12, 0.955, M.noir], [2.4, 0.35, M.acier]]) L.add(mat, new THREE.TorusGeometry(r, z < -1 ? 0.075 : 0.028, 8, 48).translate(0, 0, z));
  // la bulle et ses arceaux
  V.add(M.verre, new THREE.SphereGeometry(1.0, 36, 24, Math.PI, Math.PI).translate(0, 0, -1.22));
  // écoutille, antenne, dérives
  L.add(M.acier, cyl(0.46, 0.52, 0.22, 0, 1.16, 0.15, 24)); L.add(M.noir, new THREE.TorusGeometry(0.33, 0.035, 6, 24).rotateX(Math.PI / 2).translate(0, 1.3, 0.15));
  L.add(M.noir, tige([0.25, 1.1, 0.75], [0.25, 1.75, 0.95], 0.02)); L.add(M.rouge, boule(0.06, 0.25, 1.77, 0.96, 8));
  const derive = (pts) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: 0.08, bevelEnabled: false });
  L.add(M.coque, derive([[1.5, 0.5], [2.75, 1.25], [2.85, 0.2], [2.4, 0.15]]).rotateY(-Math.PI / 2).translate(0.04, 0, 0));
  for (const s of [-1, 1]) L.add(M.ventre, derive([[1.6, 0.2], [2.8, 1.15], [2.9, 0.9], [2.5, 0.1]]).rotateY(-Math.PI / 2).rotateZ(-s * Math.PI * 0.55).translate(0, -0.1, 0));
  // propulseurs carénés et leurs bras
  const helices = [];
  for (const s of [-1, 1]) {
    L.add(M.ventre, tige([s * 1.0, -0.1, 0.5], [s * 1.5, -0.12, 0.7], 0.11, 10));
    L.add(M.coque, new THREE.CylinderGeometry(0.46, 0.4, 0.75, 24, 1, true).rotateX(Math.PI / 2).translate(s * 1.5, -0.12, 0.75));
    for (const z of [0.38, 1.12]) L.add(M.acier, new THREE.TorusGeometry(z < 0.5 ? 0.46 : 0.4, 0.045, 8, 28).translate(s * 1.5, -0.12, z));
    L.add(M.cyan, new THREE.TorusGeometry(0.38, 0.018, 5, 28).translate(s * 1.5, -0.12, 1.13));
    L.add(M.noir, new THREE.SphereGeometry(0.13, 12, 8).scale(1, 1, 2.2).translate(s * 1.5, -0.12, 0.72));
    const h = new THREE.Group(), l = lot();
    for (let k = 0; k < 4; k++) l.add(M.acier, new THREE.BoxGeometry(0.13, 0.36, 0.025).rotateY(0.6).translate(0, 0.22, 0).rotateZ(k * TAU / 4));
    l.poser(h); h.position.set(s * 1.5, -0.12, 0.9); ext.add(h); helices.push(h);
    // patins
    L.add(M.acier, tige([s * 0.75, -1.38, -1.1], [s * 0.75, -1.38, 1.3], 0.07, 10));
    L.add(M.acier, tige([s * 0.75, -1.38, -1.1], [s * 0.75, -1.15, -1.4], 0.07, 10));
    for (const z of [-0.6, 0.8]) L.add(M.ventre, tige([s * 0.6, -0.85, z], [s * 0.75, -1.38, z], 0.06));
    // bras manipulateurs repliés
    L.add(M.acier, tige([s * 0.55, -0.9, -0.7], [s * 0.72, -1.05, -1.4], 0.065)); L.add(M.acier, tige([s * 0.72, -1.05, -1.4], [s * 0.45, -0.98, -1.85], 0.05));
    L.add(M.noir, boule(0.1, s * 0.72, -1.05, -1.4, 8));
    for (const d of [-0.06, 0.06]) L.add(M.noir, tige([s * 0.45, -0.98, -1.85], [s * 0.42 + d, -0.98, -2.1], 0.022));
    // projecteurs au menton
    L.add(M.noir, new THREE.CylinderGeometry(0.17, 0.12, 0.3, 16).rotateX(-Math.PI / 2).translate(s * 0.8, -0.72, -1.2));
    L.add(M.blanc, new THREE.CircleGeometry(0.14, 20).rotateY(Math.PI).translate(s * 0.8, -0.72, -1.36));
    // feux de position
    L.add(s < 0 ? M.rouge : M.cyan, boule(0.07, s * 1.96, -0.12, 0.75, 8));
    L.add(M.cyan, boite(0.03, 0.05, 1.5, s * 1.17, 0.18, 0.05));
  }
  L.poser(ext); V.poser(ext, 7);

  // ------------------------------------------------ le poste de pilotage, visible seulement en vue cockpit
  const I = lot();
  const cab = std({ color: 0x1d2d33, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide });
  I.add(cab, boite(1.5, 0.05, 0.62, 0, -0.43, -1.72));
  I.add(M.cyan, boite(1.5, 0.008, 0.008, 0, -0.402, -2.03));
  I.add(cab, boite(1.5, 0.34, 0.06, 0, -0.6, -2.02));
  I.add(M.acier, new THREE.TorusGeometry(0.975, 0.03, 6, 40, Math.PI * 1.3).rotateZ(-Math.PI * 0.15).translate(0, 0, -1.3));
  for (const s of [-1, 1]) {
    // les deux montants de la bulle, de part et d'autre du regard
    const arc = Array.from({ length: 14 }, (_, i) => { const el = -0.5 + i * 0.145, az = s * 0.85; return new THREE.Vector3(Math.sin(az) * Math.cos(el) * 0.985, Math.sin(el) * 0.985, -1.22 - Math.cos(az) * Math.cos(el) * 0.985); });
    I.add(cab, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 32, 0.022, 6));
    I.add(M.cyan, boite(0.34, 0.012, 0.012, s * 0.5, -0.385, -1.42));
  }
  for (let i = 0; i < 9; i++) I.add(i % 3 ? M.cyan : M.rouge, boite(0.035, 0.012, 0.025, -0.28 + i * 0.07, -0.385, -1.46));
  // cadrans ronds de part et d'autre de l'écran, et voyants en rangée
  for (const s of [-1, 1]) for (const k of [0, 1]) {
    const x = s * (0.48 + k * 0.17), pose = g => g.rotateX(-0.75).translate(x, -0.355, -1.8 + k * 0.02);
    I.add(M.noir, pose(new THREE.CircleGeometry(0.068, 24)));
    I.add(M.acier, pose(new THREE.TorusGeometry(0.068, 0.008, 6, 28)));
    I.add(k ? M.rouge : M.cyan, pose(new THREE.BoxGeometry(0.006, 0.052, 0.004).translate(0, 0.022, 0.004).rotateZ(s * (k ? 1.1 : -0.7))));
  }
  I.poser(interieur);
  const toile = document.createElement('canvas'); toile.width = 512; toile.height = 168;
  const tex = new THREE.CanvasTexture(toile); tex.colorSpace = THREE.SRGBColorSpace;
  const ecran = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.256), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
  ecran.position.set(0, -0.258, -1.9); ecran.rotation.x = -0.36; interieur.add(ecran);
  interieur.visible = false;

  return { groupe, ext, interieur, helices, toile, tex };
}

export function creerSousMarin({ scene, eau, aniso, relief, solides }) {
  const m = modele(eau, aniso); scene.add(m.groupe); m.groupe.rotation.order = 'YXZ';
  const plein = [...volumesBase(), ...solides];
  // grille des volumes : seuls ceux du voisinage sont testés
  const CASE = 12, grille = new Map();
  for (const s of plein) {
    let x0, x1, z0, z1;
    if (s.t === 'prisme') { const xs = s.poly.map(q => q[0]), zs = s.poly.map(q => q[1]); x0 = Math.min(...xs); x1 = Math.max(...xs); z0 = Math.min(...zs); z1 = Math.max(...zs); }
    else { x0 = s.x - s.r; x1 = s.x + s.r; z0 = s.z - s.r; z1 = s.z + s.r; }
    for (let i = Math.floor((x0 - 3) / CASE); i <= Math.floor((x1 + 3) / CASE); i++) for (let j = Math.floor((z0 - 3) / CASE); j <= Math.floor((z1 + 3) / CASE); j++) {
      const k = i * 1000 + j; (grille.get(k) ?? grille.set(k, []).get(k)).push(s);
    }
  }
  const autour = (x, z) => grille.get(Math.floor(x / CASE) * 1000 + Math.floor(z / CASE)) ?? [];

  // faisceaux et lumière des projecteurs
  const cones = [-1, 1].map(s => {
    const c = eau.faisceau(24, 0.3, 0xcffaff, 0.13);
    c.position.set(s * 0.8, -0.72, -1.45); c.rotation.x = Math.PI / 2; m.groupe.add(c);
    return c;
  });

  const etat = {
    pos: new THREE.Vector3(AMARRAGE.x, AMARRAGE.y, AMARRAGE.z), vel: new THREE.Vector3(), yaw: AMARRAGE.yaw, pitch: 0, roulis: 0,
    vue: 'cockpit', projecteurs: true, pilote: false, chocs: 0, vitesse: 0,
  };
  const avant = new THREE.Vector3(), cible = new THREE.Vector3(), tmp = new THREE.Vector3(), cam = new THREE.Vector3(), camLisse = new THREE.Vector3();
  const versAvant = (yaw, pitch, v) => v.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

  function collisions() {
    const p = etat.pos;
    let touche = false;
    for (let tour = 0; tour < 4; tour++) {
      let bouge = false;
      versAvant(etat.yaw, etat.pitch, avant);
      for (const k of [DEMI, -DEMI]) {
        const x = p.x + avant.x * k, y = p.y + avant.y * k, z = p.z + avant.z * k;
        for (const s of autour(x, z)) {
          const d = sortir(s, p.x + avant.x * k, p.y + avant.y * k, p.z + avant.z * k, RAYON);
          if (d) { p.x += d.x; p.y += d.y; p.z += d.z; bouge = true; }
        }
        const sx = p.x + avant.x * k, sz = p.z + avant.z * k;
        const fond = Math.max(relief(sx, sz), relief(sx + 1, sz) - 0.3, relief(sx - 1, sz) - 0.3, relief(sx, sz + 1) - 0.3, relief(sx, sz - 1) - 0.3) + 1.45 - avant.y * k;
        if (p.y < fond) { p.y = fond; bouge = true; }
      }
      if (!bouge) break;
      touche = true;
    }
    const plafond = dansPuits(p.x, p.z, 0.3) && p.y < 9 ? -0.6 : SURFACE - 2.2;
    if (p.y > plafond) p.y = plafond;
    const dx = p.x - CENTRE.x, dz = p.z - CENTRE.z, d = Math.hypot(dx, dz);
    if (d > RAYON_MONDE) { p.x = CENTRE.x + dx * RAYON_MONDE / d; p.z = CENTRE.z + dz * RAYON_MONDE / d; }
    return touche;
  }

  /** Un pas de pilotage. regard = { yaw, pitch } est modifié par les virages au clavier. */
  function piloter(dt, ctl, regard) {
    regard.yaw -= (ctl.cote || 0) * 1.35 * dt;
    regard.pitch = clamp(regard.pitch, -1.05, 1.05);
    const dy = angle(regard.yaw - etat.yaw), k = Math.min(1, dt * 3.2);
    etat.yaw += dy * k; etat.pitch += (regard.pitch - etat.pitch) * k;
    etat.roulis += (clamp(dy * 0.6, -0.28, 0.28) - etat.roulis) * Math.min(1, dt * 3);
    const v = (ctl.av || 0) * (ctl.course ? 17 : 8.5) * ((ctl.av || 0) < 0 ? 0.55 : 1);
    versAvant(etat.yaw, etat.pitch, avant);
    cible.copy(avant).multiplyScalar(v); cible.y += (ctl.haut || 0) * (ctl.course ? 7 : 4.5);
    etat.vel.lerp(cible, Math.min(1, dt * 1.7));
    const n = Math.max(1, Math.ceil(etat.vel.length() * dt / 0.4));
    let choc = false;
    for (let i = 0; i < n; i++) {
      tmp.copy(etat.pos);
      etat.pos.addScaledVector(etat.vel, dt / n);
      if (collisions()) {
        choc = true;
        etat.vel.copy(cam.copy(etat.pos).sub(tmp).multiplyScalar(n / Math.max(dt, 1e-4))).clampLength(0, 17);
      }
    }
    if (choc) etat.chocs++;
    etat.vitesse = etat.vel.length();
  }

  /** La caméra ne doit pas traverser la base, le fond ni les rochers. */
  function camPleine(q) {
    if (q.y < relief(q.x, q.z) + 0.5 || q.y > SURFACE - 0.6) return true;
    return autour(q.x, q.z).some(s => sortir(s, q.x, q.y, q.z, 0.35) !== null);
  }

  let premiere = true, relacher = true;
  function cadrer(camera, regard, dt = 1 / 60) {
    const p = etat.pos;
    camera.rotation.set(regard.pitch, regard.yaw, 0, 'YXZ');
    if (etat.vue === 'cockpit') {
      m.groupe.updateMatrixWorld();
      camera.position.set(0, -0.02, -1.08).applyMatrix4(m.groupe.matrixWorld);
      premiere = true;
      return;
    }
    versAvant(regard.yaw, regard.pitch, avant);
    const puits = dansPuits(p.x, p.z, 0.8) && p.y > PUITS.fond - 0.5;
    if (puits) {                 // dans le bassin : une vue du hangar, au-dessus de l'eau
      cam.set(clamp(p.x - avant.x * 9, -11.5, 11.5), 4.6, clamp(p.z - avant.z * 9, -54.5, -33.5));
    } else {
      tmp.set(p.x, p.y + 1.1, p.z);
      let d = 0.5;
      for (; d < 9.5; d += 0.35) { cam.copy(tmp).addScaledVector(avant, -d); cam.y += d * 0.13; if (camPleine(cam)) { d -= 0.5; break; } }
      d = clamp(d, 0.3, 9);
      cam.copy(tmp).addScaledVector(avant, -d); cam.y += d * 0.13;
    }
    if (premiere || camLisse.distanceTo(cam) > 25) { camLisse.copy(cam); premiere = false; }
    else camLisse.lerp(cam, 1 - Math.exp(-dt * 9));
    camera.position.copy(camLisse);
    if (puits) camera.lookAt(p.x, p.y, p.z);
  }

  // ------------------------------------------------ l'écran de bord
  let dernier = -1;
  function instruments(t, decouverts, total) {
    if (t - dernier < 0.2) return;
    dernier = t;
    const g = m.toile.getContext('2d'), w = m.toile.width, h = m.toile.height;
    g.fillStyle = '#03181f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1c7a8a'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    const ligne = (titre, valeur, x) => { g.textAlign = 'center'; g.fillStyle = '#5fb8c8'; g.font = '22px system-ui, sans-serif'; g.fillText(titre, x, 40); g.fillStyle = '#c8fbff'; g.font = '46px system-ui, sans-serif'; g.fillText(valeur, x, 96); };
    ligne('PROFONDEUR', `${Math.max(0, SURFACE - etat.pos.y).toFixed(0)} m`, 95);
    ligne('VITESSE', `${(etat.vitesse * 1.94).toFixed(0)} nd`, 255);
    ligne('BASE', `${Math.hypot(etat.pos.x - AMARRAGE.x, etat.pos.z - AMARRAGE.z).toFixed(0)} m`, 415);
    // la flèche vers le puits, par rapport au cap
    const a = angle(Math.atan2(-(AMARRAGE.x - etat.pos.x), -(AMARRAGE.z - etat.pos.z)) - etat.yaw);
    g.save(); g.translate(415, 136); g.rotate(-a); g.fillStyle = '#7dffc0'; g.beginPath(); g.moveTo(0, -20); g.lineTo(13, 14); g.lineTo(0, 6); g.lineTo(-13, 14); g.fill(); g.restore();
    g.textAlign = 'left'; g.fillStyle = '#ffc870'; g.font = '22px system-ui, sans-serif'; g.fillText(`Découvertes ${decouverts}/${total}`, 22, 142);
    m.tex.needsUpdate = true;
  }

  let tour = 0;
  function actualiser(dt, t, decouverts, total) {
    const p = etat.pos;
    if (!etat.pilote) {                    // au mouillage : il revient à sa place et se balance
      const k = Math.min(1, dt * 2.5);
      p.x += (AMARRAGE.x - p.x) * k; p.z += (AMARRAGE.z - p.z) * k; p.y += (AMARRAGE.y + Math.sin(t * 1.3) * 0.05 - p.y) * k;
      etat.yaw += angle(AMARRAGE.yaw - etat.yaw) * k; etat.pitch *= 1 - k; etat.roulis = Math.sin(t * 0.9) * 0.015;
      etat.vel.set(0, 0, 0); etat.vitesse = 0;
    } else if (!dansPuits(p.x, p.z) && etat.vitesse < 0.6) { p.y += Math.sin(t * 1.1) * 0.12 * dt; }
    m.groupe.position.copy(p); m.groupe.rotation.set(etat.pitch, etat.yaw, etat.roulis);
    m.interieur.visible = etat.pilote && etat.vue === 'cockpit';
    m.ext.visible = true;
    tour += dt * (etat.pilote ? 3 + etat.vitesse * 2.4 : 0);
    m.helices.forEach((h, i) => h.rotation.z = tour * (i ? 1 : -1));
    // les projecteurs : de la lumière calculée (aucune recompilation quand on les éteint)
    const allume = etat.projecteurs && etat.pilote;
    m.groupe.updateMatrixWorld();
    versAvant(etat.yaw, etat.pitch, avant);
    [-1, 1].forEach((s, i) => {
      tmp.set(s * 0.8, -0.72, -1.5).applyMatrix4(m.groupe.matrixWorld);
      eau.projecteur(13 + i, tmp, avant, allume ? new THREE.Color(0xffffff).multiplyScalar(1.7) : 0x000000, 42, 0.42);
      cones[i].visible = allume;
    });
    if (etat.pilote && etat.vue === 'cockpit') instruments(t, decouverts, total);
  }

  /** Vrai si l'amarrage est possible d'ici : dans le puits, près de la surface du bassin. */
  const amarrable = () => dansPuits(etat.pos.x, etat.pos.z, 0.2) && etat.pos.y > -2.4 && etat.pos.y < 0.2;

  return { etat, groupe: m.groupe, piloter, cadrer, actualiser, amarrable, camPleine, dansPuits: () => dansPuits(etat.pos.x, etat.pos.z) };
}
