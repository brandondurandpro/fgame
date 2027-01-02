// Le Cauri, vaisseau d'exploration : mouillé au puits de lune sur son berceau, rampe arrière posée sur le quai.
// On monte à bord à pied ; aux commandes, la rampe se ferme, les nacelles se déploient, le berceau le met à l'eau.
// Modèle (navire/), manœuvres, pilotage, collisions et caméras. Repère : la proue vers -z (celle de la caméra).
import * as THREE from 'three';
import { clamp } from '../../../src/util.js';
import { SURFACE } from './eau.js';
import { PUITS, PIECES, ASCENSEUR, BEQUILLES, AMARRAGE, MILIEU } from './plan.js';
import { RAYON_MONDE, CENTRE } from './fonds.js';
import { precharger } from './navire/coque.js';
import { construire, OEIL, PHARES } from './navire/modele.js';
import { lot, boite, cyl, tige } from './outils.js';

export { AMARRAGE };
// le volume du vaisseau : des sphères [x, y, z, rayon] autour de son centre
export const SPHERES = [[0, 0, -3.35, 1.5], [0, 0, -1.15, 1.75], [0, 0, 1.2, 1.75], [0, 0, 3.4, 1.6], [2.85, 0.1, 2.4, 0.9], [-2.85, 0.1, 2.4, 0.9]];
const FLOTTAISON = -0.7;                  // hauteur du centre une fois mis à l'eau
const dansPuits = (x, z, m = 0) => x > PUITS.x0 - m && x < PUITS.x1 + m && z > PUITS.z0 - m && z < PUITS.z1 + m;
const doux = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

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
export function sortir(s, x, y, z, r) {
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

// ------------------------------------------------------------------ le berceau et le portillon du quai
function berceau(eau) {
  const groupe = new THREE.Group();
  const std = o => eau.mouiller(new THREE.MeshStandardMaterial(o), { interieur: true });
  const jaune = std({ color: 0xc99a1e, roughness: 0.5, metalness: 0.5 }), noir = std({ color: 0x17191b, roughness: 0.6, metalness: 0.5 }), acier = std({ color: 0x7d878d, roughness: 0.35, metalness: 0.9 });
  const bras = [];
  for (const s of [-1, 1]) for (const dz of [-1.9, 1.5]) {
    const g = new THREE.Group(), l = lot(), long = 4.9;
    l.add(jaune, boite(long, 0.2, 0.34, -s * long / 2, 0, 0)); l.add(noir, boite(long, 0.07, 0.2, -s * long / 2, -0.14, 0));
    l.add(noir, boite(0.85, 0.12, 0.5, -s * (long - 0.5), 0.15, 0)); l.add(acier, tige([-s * 0.1, -0.75, 0], [-s * long * 0.55, -0.1, 0], 0.08, 10));
    for (let x = 0.4; x < long - 1; x += 0.6) l.add(acier, cyl(0.035, 0.035, 0.05, -s * x, 0.12, 0.1, 8));
    l.poser(g); g.position.set(s * PUITS.x1, AMARRAGE.y - MILIEU - 0.22, AMARRAGE.z + dz); groupe.add(g);
    bras.push({ g, s });
  }
  const portillon = new THREE.Group(), l = lot();
  for (const y of [0.6, 1.05]) l.add(y > 1 ? jaune : acier, tige([-1.25, y, 0], [1.25, y, 0], y > 1 ? 0.05 : 0.03, 8));
  for (const x of [-1.2, 0, 1.2]) l.add(acier, cyl(0.035, 0.035, 1.05, x, 0.52, 0, 8));
  l.poser(portillon); portillon.position.set(0, 0, PUITS.z1 + 0.3); groupe.add(portillon);
  return {
    groupe,
    /** k : bras sortis (1) ou rentrés dans la paroi (0) ; ouvert : la rampe occupe le passage. */
    regler(k, ouvert) { for (const { g } of bras) g.scale.x = 0.08 + 0.92 * k; portillon.visible = !ouvert; },
  };
}

export function creerSousMarin({ scene, eau, atelier, relief, solides }) {
  const groupe = new THREE.Group(); groupe.rotation.order = 'YXZ'; scene.add(groupe);
  const quai = berceau(eau); scene.add(quai.groupe);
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

  // l'écran de bord
  const toile = document.createElement('canvas'); toile.width = 512; toile.height = 168;
  const tex = new THREE.CanvasTexture(toile); tex.colorSpace = THREE.SRGBColorSpace;

  // ------------------------------------------------ le modèle : tout de suite s'il est chargé, sinon à son arrivée
  let navire = null, matiere = null, cones = [], libere = false;
  function monter() {
    if (navire || libere) return;
    matiere = atelier.matiere('navire');
    navire = construire(matiere);
    navire.racine.position.y = -MILIEU;
    const vitre = new THREE.Mesh(navire.vitre, eau.verre(0x9fd8e0, 0.035)); vitre.renderOrder = 7; navire.racine.add(vitre);
    const ecran = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.282), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
    ecran.position.set(0, 1.165, -3.27); ecran.rotation.x = -0.42; navire.racine.add(ecran);
    cones = PHARES.map(([x, y, z]) => { const c = eau.faisceau(24, 0.3, 0xcffaff, 0.13); c.position.set(x, y, z - 0.1); c.rotation.x = Math.PI / 2; navire.racine.add(c); return c; });
    groupe.add(navire.racine);
  }
  let pret;
  try { monter(); pret = Promise.resolve(); } catch { pret = precharger().then(monter); }
  pret.catch(e => console.error('vaisseau :', e));

  const etat = {
    pos: new THREE.Vector3(AMARRAGE.x, AMARRAGE.y, AMARRAGE.z), vel: new THREE.Vector3(), yaw: AMARRAGE.yaw, pitch: 0, roulis: 0,
    vue: 'cockpit', projecteurs: true, pilote: false, chocs: 0, vitesse: 0,
    /** 'quai' | 'fermeture' | 'vol' | 'approche' | 'ouverture' ; rampe 1 = posée sur le quai ; nacelles 1 = déployées. */
    phase: 'quai', temps: 0, rampe: 1, nacelles: 0, cradle: 1,
    /** 'puits' (le berceau de la base) ou 'hangar' (la ville, voir envol.js). pose : à terre, en attente. */
    lieuQuai: 'puits', declivite: 0.06, pose: false,
  };
  // Le ciel au-dessus de la mer, quand l'hôte le fournit (envol.js) : { collisions(etat, avant), camPleine(q),
  // manoeuvrer(etat, dt, passer), amarrerDirect(etat), instruments() }. Sans lui, on reste sous l'eau.
  let dehors = null;
  const enAir = () => !!dehors && etat.pos.y > SURFACE + 0.4;
  const depart = new THREE.Vector3(), vitesseAvant = new THREE.Vector3(); let departYaw = 0, departPitch = 0, yawPrec = 0;
  const avant = new THREE.Vector3(), cible = new THREE.Vector3(), tmp = new THREE.Vector3(), cam = new THREE.Vector3(), camLisse = new THREE.Vector3(), rel = new THREE.Vector3();
  const versAvant = (yaw, pitch, v) => v.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  const plafondEn = p => dansPuits(p.x, p.z, 0.3) && p.y < 9 ? -0.25 : dehors ? Infinity : SURFACE - 2.6;
  function collisions(avantPas) {
    const p = etat.pos;
    let touche = false;
    euler.set(etat.pitch, etat.yaw, 0);
    for (let tour = 0; tour < 4 && p.y < SURFACE + 4; tour++) {
      let bouge = false;
      for (const [sx, sy, sz, r] of SPHERES) {
        rel.set(sx, sy, sz).applyEuler(euler);
        const x = p.x + rel.x, z = p.z + rel.z;
        for (const s of autour(x, z)) {
          const d = sortir(s, p.x + rel.x, p.y + rel.y, p.z + rel.z, r);
          if (!d) continue;
          // une nacelle repousse toujours vers l'axe : sinon un pilotis pourrait se coincer entre elle et la coque
          if (Math.abs(sx) > 2) {
            const lx = Math.cos(etat.yaw) * Math.sign(sx), lz = -Math.sin(etat.yaw) * Math.sign(sx), c = d.x * lx + d.z * lz;
            if (c > 0) { d.x -= 2 * c * lx; d.z -= 2 * c * lz; }
          }
          p.x += d.x; p.y += d.y; p.z += d.z; bouge = true;
        }
        const ax = p.x + rel.x, az = p.z + rel.z, h = r * 0.62;
        const fond = Math.max(relief(ax, az), relief(ax + h, az) - 0.25, relief(ax - h, az) - 0.25, relief(ax, az + h) - 0.25, relief(ax, az - h) - 0.25) + r * 0.92 - rel.y;
        if (p.y < fond) { p.y = fond; bouge = true; }
      }
      if (!bouge) break;
      touche = true;
    }
    if (p.y > plafondEn(p)) p.y = plafondEn(p);
    const dx = p.x - CENTRE.x, dz = p.z - CENTRE.z, d = Math.hypot(dx, dz);
    // qui est dans l'eau ne sort pas de la zone
    if (d > RAYON_MONDE && (!dehors || avantPas.y < SURFACE + 0.2)) { p.x = CENTRE.x + dx * RAYON_MONDE / d; p.z = CENTRE.z + dz * RAYON_MONDE / d; }
    if (dehors && p.y > SURFACE - 5 && dehors.collisions(etat, avantPas)) touche = true;
    return touche;
  }

  /** Un pas de pilotage. regard = { yaw, pitch } est modifié par les virages au clavier. */
  function piloter(dt, ctl, regard) {
    if (etat.phase === 'approche') {
      // la tête suit la coque qui pivote, et revient doucement vers l'avant
      regard.yaw += angle(etat.yaw - yawPrec); yawPrec = etat.yaw;
      const k = Math.min(1, dt * 1.6);
      regard.yaw += angle(etat.yaw - regard.yaw) * k; regard.pitch += (-0.04 - regard.pitch) * k;
    }
    if (etat.phase !== 'vol') return;
    regard.yaw -= (ctl.cote || 0) * 1.1 * dt;
    regard.pitch = clamp(regard.pitch, -1.05, 1.05);
    const dy = angle(regard.yaw - etat.yaw), k = Math.min(1, dt * 2.6);
    etat.yaw += dy * k; etat.pitch += (regard.pitch - etat.pitch) * k;
    etat.roulis += (clamp(dy * 0.5, -0.22, 0.22) - etat.roulis) * Math.min(1, dt * 3);
    const air = enAir(), av = ctl.av || 0;
    if (etat.pose) { if (ctl.haut > 0 || av > 0) etat.pose = false; else { etat.vel.set(0, 0, 0); etat.vitesse = 0; return; } }
    const v = av * (air ? (ctl.course ? 90 : 38) : (ctl.course ? 17 : 8.5)) * (av < 0 ? (air ? 0.25 : 0.55) : 1);
    versAvant(etat.yaw, etat.pitch, avant);
    cible.copy(avant).multiplyScalar(v); cible.y += (ctl.haut || 0) * (air ? (ctl.course ? 30 : 13) : (ctl.course ? 7 : 4.5));
    // en entrant dans l'eau lancé, elle freine fort
    etat.vel.lerp(cible, Math.min(1, dt * (air ? 1.3 : etat.vel.length() > 20 ? 3.5 : 1.6)));
    const n = Math.max(1, Math.ceil(etat.vel.length() * dt / (air ? 0.6 : 0.4)));
    let choc = false;
    for (let i = 0; i < n; i++) {
      tmp.copy(etat.pos); vitesseAvant.copy(etat.vel);
      etat.pos.addScaledVector(etat.vel, dt / n);
      if (collisions(tmp)) {
        choc = true;
        etat.vel.copy(cam.copy(etat.pos).sub(tmp).multiplyScalar(n / Math.max(dt, 1e-4))).clampLength(0, air ? 90 : 17);
        // près de la surface et au-dessus, un choc freine ou arrête, jamais ne lance : une marche franchie (la position
        // corrigée suffit) deviendrait sinon une vitesse de plusieurs dizaines de mètres par seconde
        if (dehors && etat.pos.y > SURFACE - 5) for (const k of ['x', 'y', 'z']) etat.vel[k] = clamp(etat.vel[k], Math.min(0, vitesseAvant[k]), Math.max(0, vitesseAvant[k]));
      }
    }
    if (choc) etat.chocs++;
    etat.vitesse = etat.vel.length();
  }

  // ------------------------------------------------ les manœuvres
  const passer = phase => { etat.phase = phase; etat.temps = 0; etat.vel.set(0, 0, 0); etat.vitesse = 0; etat.pose = false; depart.copy(etat.pos); departYaw = yawPrec = etat.yaw; departPitch = etat.pitch; };
  /** Le pilote s'assied. immediat : déjà en pleine eau (bancs d'essai). */
  function partir(immediat = false) {
    etat.pilote = true; passer(immediat ? 'vol' : 'fermeture');
    if (immediat) { etat.rampe = 0; etat.nacelles = 1; etat.cradle = 0; }
  }
  /** Remise au quai sans manœuvre. */
  function amarrerDirect() {
    etat.pilote = false; etat.pos.set(AMARRAGE.x, AMARRAGE.y, AMARRAGE.z); etat.yaw = AMARRAGE.yaw; etat.pitch = etat.roulis = 0;
    passer('quai'); etat.rampe = 1; etat.nacelles = 0; etat.cradle = 1; etat.declivite = 0.06;
    if (etat.lieuQuai === 'hangar') dehors.amarrerDirect(etat);
  }
  /** Change le vaisseau de poste, sans manœuvre. */
  function mouiller(lieu) { etat.lieuQuai = lieu; amarrerDirect(); }
  const amarrer = (lieu = 'puits') => { if (etat.phase === 'vol') { etat.lieuQuai = lieu; etat.declivite = 0.06; passer('approche'); } };

  /** Fait avancer la manœuvre en cours ; renvoie true à l'instant où le vaisseau est de nouveau au quai. */
  function manoeuvrer(dt) {
    const t = (etat.temps += dt), p = etat.pos;
    if (etat.phase === 'atterrissage' || (etat.lieuQuai === 'hangar' && etat.phase !== 'quai' && etat.phase !== 'vol')) return dehors.manoeuvrer(etat, dt, passer, { pos: depart, yaw: departYaw, pitch: departPitch });
    if (etat.phase === 'fermeture') {
      // la rampe, les nacelles, les bras du berceau rentrent, puis le vaisseau descend
      etat.rampe = 1 - doux(t / 1.8); etat.nacelles = doux((t - 1.3) / 1.3);
      etat.cradle = 1 - doux((t - 1.8) / 0.8); p.y = AMARRAGE.y + (FLOTTAISON - AMARRAGE.y) * doux((t - 2.6) / 1.8);
      if (t >= 4.5) passer('vol');
    } else if (etat.phase === 'approche') {
      // se recentrer et s'aligner (sous le plancher du hangar s'il le faut), monter tout droit, puis sortir le berceau
      const k = doux(t / 2.2), palier = depart.y < -5 ? depart.y : FLOTTAISON;
      p.x = depart.x + (AMARRAGE.x - depart.x) * k; p.z = depart.z + (AMARRAGE.z - depart.z) * k;
      p.y = t < 2.3 ? depart.y + (palier - depart.y) * k : palier + (AMARRAGE.y - palier) * doux((t - 2.3) / 2.4);
      etat.yaw = departYaw + angle(AMARRAGE.yaw - departYaw) * k; etat.pitch = departPitch * (1 - k); etat.roulis *= 1 - k;
      etat.cradle = doux((t - 4.5) / 0.7);
      if (t >= 5.3) passer('ouverture');
    } else if (etat.phase === 'ouverture') {
      etat.nacelles = 1 - doux(t / 1.3); etat.rampe = doux((t - 0.7) / 1.8);
      if (t >= 2.6) { passer('quai'); return true; }
    }
    return false;
  }

  /** La caméra ne doit pas traverser la base, le fond ni les rochers. */
  function camPleine(q) {
    if (dehors && q.y > SURFACE - 0.6) return dehors.camPleine(q);
    if (q.y < relief(q.x, q.z) + 0.5 || q.y > SURFACE - 0.6) return true;
    return autour(q.x, q.z).some(s => sortir(s, q.x, q.y, q.z, 0.35) !== null);
  }

  let premiere = true, lisseRelatif = false;
  function cadrer(camera, regard, dt = 1 / 60) {
    const p = etat.pos;
    camera.rotation.set(regard.pitch, regard.yaw, 0, 'YXZ');
    if (etat.vue === 'cockpit') {
      // le pilote suit le tangage et le roulis de la coque ; il tourne la tête avec le regard
      groupe.position.copy(p); groupe.rotation.set(etat.pitch, etat.yaw, etat.roulis); groupe.updateMatrixWorld(true);
      camera.position.set(OEIL[0], OEIL[1] - MILIEU, OEIL[2]).applyMatrix4(groupe.matrixWorld);
      premiere = true;
      return;
    }
    const puits = dansPuits(p.x, p.z, 0.8) && p.y > PUITS.fond - 0.5;
    if (puits) {                 // dans le bassin : une vue du hangar, au-dessus de l'eau
      versAvant(regard.yaw, 0, avant);
      cam.set(clamp(p.x - avant.x * 11 + avant.z * 4, -11.5, 11.5), 6.4, clamp(p.z - avant.z * 11 - avant.x * 4, -54.5, -33.5));
    } else {
      versAvant(regard.yaw, regard.pitch, avant);
      tmp.set(p.x, p.y + 1.9, p.z);
      let d = 1;
      for (; d < 14; d += 0.4) { cam.copy(tmp).addScaledVector(avant, -d); cam.y += d * 0.14; if (camPleine(cam)) { d -= 0.6; break; } }
      d = clamp(d, 0.5, 13.5);
      cam.copy(tmp).addScaledVector(avant, -d); cam.y += d * 0.14;
    }
    // en l'air, on lisse l'écart au vaisseau : à 300 km/h un lissage absolu le laisserait filer
    const relatif = enAir();
    if (relatif) cam.sub(p);
    if (premiere || relatif !== lisseRelatif || camLisse.distanceTo(cam) > 30) { camLisse.copy(cam); premiere = false; lisseRelatif = relatif; }
    else camLisse.lerp(cam, 1 - Math.exp(-dt * 9));
    camera.position.copy(camLisse); if (relatif) camera.position.add(p);
    // jamais à cheval sur la surface : on est d'un côté ou de l'autre
    if (dehors && Math.abs(camera.position.y - SURFACE) < 0.45) camera.position.y = SURFACE + (camera.position.y < SURFACE ? -0.45 : 0.45);
    if (puits) camera.lookAt(p.x, p.y + 0.4, p.z);
  }

  // ------------------------------------------------ l'écran de bord
  let dernier = -1;
  function instruments(t, decouverts, total) {
    if (t - dernier < 0.2 && t >= dernier) return;
    dernier = t;
    const g = toile.getContext('2d'), w = toile.width, h = toile.height;
    g.fillStyle = '#03181f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1c7a8a'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    const ligne = (titre, valeur, x) => { g.textAlign = 'center'; g.fillStyle = '#5fb8c8'; g.font = '22px system-ui, sans-serif'; g.fillText(titre, x, 40); g.fillStyle = '#c8fbff'; g.font = '46px system-ui, sans-serif'; g.fillText(valeur, x, 96, 146); };
    const ciel = dehors && (etat.lieuQuai === 'hangar' && etat.phase !== 'vol' || enAir()) ? dehors.instruments(etat) : null;
    const but = ciel ? ciel.but : AMARRAGE;
    ligne(ciel ? 'ALTITUDE' : 'PROFONDEUR', `${Math.max(0, ciel ? etat.pos.y - SURFACE : SURFACE - etat.pos.y).toFixed(0)} m`, 95);
    ligne('VITESSE', ciel ? `${(etat.vitesse * 3.6).toFixed(0)} km/h` : `${(etat.vitesse * 1.94).toFixed(0)} nd`, 255);
    ligne(ciel ? 'HANGAR' : 'BASE', `${Math.hypot(etat.pos.x - but.x, etat.pos.z - but.z).toFixed(0)} m`, 415);
    // la flèche vers le puits (ou le hangar), par rapport au cap
    const a = angle(Math.atan2(-(but.x - etat.pos.x), -(but.z - etat.pos.z)) - etat.yaw);
    g.save(); g.translate(415, 136); g.rotate(-a); g.fillStyle = '#7dffc0'; g.beginPath(); g.moveTo(0, -20); g.lineTo(13, 14); g.lineTo(0, 6); g.lineTo(-13, 14); g.fill(); g.restore();
    g.textAlign = 'left'; g.fillStyle = '#ffc870'; g.font = '22px system-ui, sans-serif';
    g.fillText(etat.phase === 'vol' || etat.phase === 'quai' ? `Découvertes ${decouverts}/${total}` : etat.phase === 'approche' ? 'Accostage…' : etat.phase === 'ouverture' ? 'Ouverture de la rampe…' : etat.phase === 'atterrissage' ? 'Atterrissage…' : etat.lieuQuai === 'hangar' ? 'Décollage…' : 'Mise à l’eau…', 22, 142);
    tex.needsUpdate = true;
  }

  const inverse = eau.uniforms.uNavireInv.value, noir = new THREE.Color(0), blanc = new THREE.Color(0xffffff).multiplyScalar(1.7);
  /** Renvoie true quand le vaisseau vient d'achever son retour au quai. */
  function actualiser(dt, t, decouverts, total) {
    const p = etat.pos;
    const arrive = manoeuvrer(dt);
    if (etat.phase === 'vol' && !etat.pose && !dansPuits(p.x, p.z) && etat.vitesse < 0.6) p.y += Math.sin(t * 1.1) * 0.12 * dt;
    groupe.position.copy(p); groupe.rotation.set(etat.pitch, etat.yaw, etat.roulis);
    if (etat.lieuQuai === 'hangar') quai.regler(0, false);      // parti : les bras du berceau sont rentrés
    else quai.regler(etat.cradle, etat.phase === 'quai' || (etat.phase === 'ouverture' && etat.rampe > 0.9) || (etat.phase === 'fermeture' && etat.rampe > 0.9));
    const allume = etat.projecteurs && etat.pilote && etat.phase !== 'ouverture';
    if (navire) {
      navire.rampe(etat.rampe, etat.declivite); navire.deployer(etat.nacelles);
      groupe.updateMatrixWorld(true);
      inverse.copy(navire.racine.matrixWorld).invert();
      eau.uniforms.uNavireOn.value = 1;
      const u = matiere.userData.u;
      u.uPhares.value = allume ? 1.6 : 0.12;
      // mouillé : dehors et sous la surface ; dans le hangar de la base, seulement les pieds dans le bassin
      const abri = Math.abs(p.x) < 13.2 && p.z > -56.2 && p.z < -31.8 && p.y > PUITS.fond && p.y < 10.5;
      u.uMouille.value = clamp(abri ? 0.6 - p.y : SURFACE + 0.5 - p.y, 0, 1);
      // son ombre sur le pont et sur le bassin, tant qu'il est au berceau
      eau.uniforms.uQuai.value = clamp(1.5 - Math.hypot(p.x - AMARRAGE.x, p.y - AMARRAGE.y, p.z - AMARRAGE.z) * 0.5, 0, 1);
      navire.halosPhares.forEach(h => h.visible = allume);
    }
    // les projecteurs : de la lumière calculée (aucune recompilation quand on les éteint)
    versAvant(etat.yaw, etat.pitch, avant);
    PHARES.forEach(([x, y, z], i) => {
      tmp.set(x, y - MILIEU, z - 0.1).applyMatrix4(groupe.matrixWorld);
      eau.projecteur(13 + i, tmp, avant, allume ? blanc : noir, 46, 0.42);
      if (cones[i]) cones[i].visible = allume;
    });
    if (etat.pilote || dernier < 0) instruments(t, decouverts, total);
    return arrive;
  }

  /** Vrai si l'accostage automatique peut prendre la main : sous le puits ou dedans, à peu près au droit du berceau. */
  const amarrable = () => etat.phase === 'vol' && Math.abs(etat.pos.x - AMARRAGE.x) < 4.5 && Math.abs(etat.pos.z - AMARRAGE.z) < 4.5 && etat.pos.y > -9.5 && etat.pos.y < 1;

  /** La prépasse de profondeur ne sert que de près, quand le vaisseau couvre l'écran. */
  const trier = oeil => { const pres = oeil.distanceTo(groupe.position) < 11; for (const p of navire?.prepasses ?? []) p.visible = pres; };

  return {
    trier, etat, groupe, pret, piloter, cadrer, actualiser, amarrable, amarrer, partir, amarrerDirect, mouiller, camPleine, passer,
    /** Le modèle monté (racine, trappe, nacelles…), pour en faire des copies. */
    get navire() { return navire; },
    get matiere() { return matiere; },
    brancher(d) { dehors = d; },
    recadrer() { premiere = true; },
    dansPuits: () => dansPuits(etat.pos.x, etat.pos.z) && etat.pos.y < 9,
    dispose() {
      libere = true;
      eau.uniforms.uNavireOn.value = 0;
      tex.dispose();
      for (const x of navire?.textures ?? []) x.dispose();
    },
  };
}
