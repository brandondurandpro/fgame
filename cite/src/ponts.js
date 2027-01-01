// Passerelles entre tours : les extrémités sont mesurées par lancer de rayons sur les volumes eux-mêmes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp, distSeg } from '../../src/util.js';

const LARGE = 6.4, GRANDE = 9, SOUS = -5.4, TOIT = 4.6, UP = new THREE.Vector3(0, 1, 0);

/** Vérifie qu'un pont tient entre les tours A et B à l'altitude y ; renvoie ses deux extrémités, ou null. */
function ancrer(A, B, y, tours, rayon, large) {
  const dir = new THREE.Vector3(B.x - A.x, 0, B.z - A.z), dist = dir.length(); dir.divideScalar(dist);
  const cote = new THREE.Vector3(-dir.z, 0, dir.x);
  const milieu = new THREE.Vector3(A.x, y, A.z).addScaledVector(dir, (dist + (A.w - B.w) / 2) / 2);
  // aucune autre tour sur le passage
  for (const t of tours) {
    if (t === A || t === B || t.y + t.h < y + SOUS - 2) continue;
    const u = clamp((t.x - A.x) * dir.x + (t.z - A.z) * dir.z, 0, dist);
    if (Math.hypot(t.x - A.x - dir.x * u, t.z - A.z - dir.z * u) < t.w * 0.66 + large / 2 + 1.5) return null;
  }
  const maillages = [...new Set(tours.filter(t => Math.hypot(t.x - milieu.x, t.z - milieu.z) < dist / 2 + t.w + 20).map(t => t.mesh))];
  const bout = (tour, sens) => {
    let pres = 1e9, loin = 0;
    for (const s of [-large / 2 - 0.6, 0, large / 2 + 0.6]) for (const v of [SOUS, 0, TOIT]) {
      const o = milieu.clone().addScaledVector(cote, s); o.y += v;
      rayon.set(o, dir.clone().multiplyScalar(sens));
      const hit = rayon.intersectObjects(maillages, false)[0];
      if (!hit || hit.object !== tour.mesh) return null;
      pres = Math.min(pres, hit.distance); loin = Math.max(loin, hit.distance);
    }
    const axe = Math.abs((tour.x - milieu.x) * dir.x + (tour.z - milieu.z) * dir.z);
    return loin - pres > 9 || loin > axe + tour.w * 0.3 ? null : { pres, loin: loin + 0.8 };
  };
  const a = bout(A, -1), b = bout(B, 1);
  if (!a || !b || a.pres + b.pres < 9 || a.pres + b.pres > 95) return null;
  return { A, B, y, dir, milieu, a, b, w: large };
}

/** Vrai si un objet (disque de rayon `ray` entre les altitudes y0 et y1) touche le volume d'un pont. */
export function sousPont(ponts, x, z, y0, y1, ray) {
  return ponts.some(p => {
    if (y1 < p.y - 6.2 || y0 > p.y + 6) return false;
    const dx = x - p.milieu.x, dz = z - p.milieu.z, u = dx * p.dir.x + dz * p.dir.z;
    return u > -p.a.loin - ray && u < p.b.loin + ray && Math.abs(-dx * p.dir.z + dz * p.dir.x) < p.w / 2 + 0.7 + ray;
  });
}

/** Deux ponts se gênent si leurs parties libres se coupent en plan à moins de 11 m d'écart en hauteur. */
function secroisent(p, n) {
  if (Math.abs(p.y - n.y) >= 11) return false;
  const bouts = q => [-q.a.pres, q.b.pres].map(t => [q.milieu.x + q.dir.x * t, q.milieu.z + q.dir.z * t]);
  const [a, b] = bouts(p), [c, d] = bouts(n);
  const cote = (u, v, w) => Math.sign((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]));
  const coupe = cote(a, b, c) !== cote(a, b, d) && cote(c, d, a) !== cote(c, d, b);
  return coupe || Math.min(distSeg(...a, c, d), distSeg(...b, c, d), distSeg(...c, a, b), distSeg(...d, a, b)) < (p.w + n.w) / 2 + 1.4;
}

/** Contrôles sur la géométrie réelle : ancrages dans les façades, et rien qui traverse un pont. */
export function verifier(ponts, obstacles = [], racine = null) {
  const rayon = new THREE.Raycaster(), mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), haut = new THREE.Vector3(0.0131, 1, 0.0073).normalize();
  const dedans = (tour, q) => {
    const avant = tour.mesh.material; tour.mesh.material = mat; rayon.set(q, haut); rayon.far = Infinity;
    // somme orientée : +1 en sortant d'un volume, -1 en y entrant
    const n = rayon.intersectObject(tour.mesh, false).reduce((s, h) => s + Math.sign(h.face.normal.clone().transformDirection(tour.mesh.matrixWorld).dot(haut)), 0);
    tour.mesh.material = avant; return n > 0;
  };
  const point = (p, x, s, v) => p.milieu.clone().addScaledVector(p.dir, x).add(new THREE.Vector3(-p.dir.z * s, v, p.dir.x * s));
  const bilan = { ponts: ponts.length, coins: 0, dehors: 0, tours: 0, croisements: 0, decor: 0 };
  ponts.forEach((p, i) => {
    for (const [tour, x] of [[p.A, -p.a.loin], [p.B, p.b.loin]]) for (const s of [-p.w / 2, 0, p.w / 2]) for (const v of [-0.5, 2]) { bilan.coins++; if (!dedans(tour, point(p, x, s, v))) bilan.dehors++; }
    // tours étrangères au travers de la portée libre
    const autres = obstacles.filter(t => t.mesh !== p.A.mesh && t.mesh !== p.B.mesh).map(t => t.mesh);
    for (const s of [-p.w / 2, 0, p.w / 2]) for (const v of [-1, 2, 4]) for (const sens of [1, -1]) {
      rayon.set(point(p, sens > 0 ? -p.a.pres + 0.3 : p.b.pres - 0.3, s, v), p.dir.clone().multiplyScalar(sens)); rayon.far = p.a.pres + p.b.pres - 0.6;
      if (rayon.intersectObjects(autres, false).length) bilan.tours++;
    }
    for (let k = i + 1; k < ponts.length; k++) if (secroisent(p, ponts[k])) bilan.croisements++;
  });
  // chaque sommet de la végétation et du petit bâti est testé contre le gabarit des ponts (tablier, arc, verrière)
  const q = new THREE.Vector3(), m = new THREE.Matrix4(), c = new THREE.Vector3();
  racine?.traverse(o => {
    if (!o.isInstancedMesh || !o.userData.decor) return;
    const sommets = o.geometry.attributes.position; o.geometry.computeBoundingSphere();
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m); c.copy(o.geometry.boundingSphere.center).applyMatrix4(m);
      const ray = o.geometry.boundingSphere.radius * m.getMaxScaleOnAxis();
      for (const p of ponts) {
        if (Math.hypot(c.x - p.milieu.x, c.z - p.milieu.z) > ray + Math.max(p.a.loin, p.b.loin) + p.w || Math.abs(c.y - p.y) > ray + 7) continue;
        const L = p.a.loin + p.b.loin;
        for (let k = 0; k < sommets.count; k++) {
          q.fromBufferAttribute(sommets, k).applyMatrix4(m);
          const dx = q.x - p.milieu.x, dz = q.z - p.milieu.z, u = dx * p.dir.x + dz * p.dir.z, t = (u + p.a.loin) / L, v = q.y - p.y;
          if (u < -p.a.pres + 0.5 || u > p.b.pres - 0.5 || Math.abs(-dx * p.dir.z + dz * p.dir.x) > p.w / 2) continue;
          const arc = -4.8 * ((1 - t) ** 2 + t * t) + 6.4 * t * (1 - t);
          if (v > Math.min(arc - 0.5, -1.25) && v < 5.4) { bilan.decor++; return; }
        }
      }
    }
  });
  return bilan;
}

const boite = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Géométrie d'un pont dans son repère : x le long du pont, 0 au milieu, dessus du tablier en y = 0. */
function construire(p, verriere, lots) {
  const x0 = -p.a.loin, x1 = p.b.loin, L = x1 - x0, cx = (x0 + x1) / 2, w = p.w;
  const m = new THREE.Matrix4().makeBasis(p.dir, UP, new THREE.Vector3(-p.dir.z, 0, p.dir.x)).setPosition(p.milieu);
  const ajoute = (lot, ...g) => g.forEach(e => lots[lot].push(e.applyMatrix4(m)));
  ajoute('tablier', boite(L, 1, w, cx, -0.5, 0));
  ajoute('structure', boite(L, 0.7, 0.4, cx, -0.9, w / 2 - 0.3), boite(L, 0.7, 0.4, cx, -0.9, -w / 2 + 0.3));
  ajoute('feu', boite(L, 0.18, 0.18, cx, -0.9, w / 2 - 0.02), boite(L, 0.18, 0.18, cx, -0.9, -w / 2 + 0.02));
  // arc sous le tablier : il plonge vers les appuis
  const courbe = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, SOUS + 0.6, 0), new THREE.Vector3(cx, 3.2, 0), new THREE.Vector3(x1, SOUS + 0.6, 0));
  for (const z of [w / 2 - 0.9, -w / 2 + 0.9]) ajoute('structure', new THREE.TubeGeometry(courbe, 24, 0.5, 6).translate(0, 0, z));
  for (let i = 1; i < L / 6; i++) {
    const t = i / (L / 6), q = courbe.getPoint(t);
    if (q.y < -1.4) for (const z of [w / 2 - 0.9, -w / 2 + 0.9]) ajoute('structure', boite(0.35, -q.y - 0.8, 0.35, q.x, (q.y - 0.8) / 2, z));
  }
  if (verriere) {
    ajoute('verre', new THREE.CylinderGeometry(w / 2 - 0.25, w / 2 - 0.25, L, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).translate(cx, 1.1, 0));
    for (const s of [1, -1]) { ajoute('verre', new THREE.PlaneGeometry(L, 1.1).translate(cx, 0.55, s * (w / 2 - 0.25))); ajoute('garde', boite(L, 0.2, 0.25, cx, 1.1, s * (w / 2 - 0.25))); }
    ajoute('garde', boite(L, 0.4, w * 0.34, cx, 1.1 + w / 2 - 0.3, 0));
    for (let x = x0 + 2; x < x1; x += 5.5) ajoute('garde', new THREE.TorusGeometry(w / 2 - 0.2, 0.2, 4, 14, Math.PI).rotateY(Math.PI / 2).translate(x, 1.1, 0), boite(0.4, 1.1, 0.3, x, 0.55, w / 2 - 0.2), boite(0.4, 1.1, 0.3, x, 0.55, -w / 2 + 0.2));
  } else {
    for (const s of [1, -1]) {
      const z = s * (w / 2 - 0.2);
      ajoute('garde', boite(L, 0.18, 0.3, cx, 1.35, z), boite(L, 0.45, 0.25, cx, 0.22, z));
      for (let x = x0 + 1; x < x1; x += 2.6) ajoute('garde', boite(0.18, 1.35, 0.18, x, 0.67, z));
    }
  }
  // portails qui couvrent la jonction avec la façade
  for (const [e, sens] of [[p.a, -1], [p.b, 1]]) {
    const d0 = e.pres - 1.6, d1 = e.loin, x = sens * (d0 + d1) / 2, d = d1 - d0, h = verriere ? 5.6 : 4.2;
    ajoute('portail', boite(d, h, 0.8, x, h / 2 - 1.2, w / 2 + 0.3), boite(d, h, 0.8, x, h / 2 - 1.2, -w / 2 - 0.3), boite(d, 0.9, w + 1.4, x, h - 1.1, 0), boite(d, 1.2, w + 1.4, x, -1.1, 0));
    ajoute('lueur', boite(0.3, 0.3, w - 0.4, sens * (d0 - 0.05), h - 1.7, 0));
  }
}

/** Place les ponts : d'abord les paires imposées, puis des paires au hasard jusqu'au nombre voulu. */
export function batirPonts(scene, tours, autres, imposees, M) {
  const r = rng(914), rayon = new THREE.Raycaster(), ponts = [], tous = [...tours, ...autres];
  const lots = { tablier: [], structure: [], garde: [], portail: [], verre: [], feu: [], lueur: [] };
  const usage = new Map();
  const essayer = (A, B, hauteurs, force) => {
    if (!force && ((usage.get(A) || 0) >= 2 || (usage.get(B) || 0) >= 2)) return false;
    for (const k of hauteurs) {
      const bas = Math.max(A.y, B.y), y = bas + Math.max(17, k * Math.min(A.h, B.h));
      if (y - A.y > A.h * 0.66 || y - B.y > B.h * 0.66) continue;
      const p = ancrer(A, B, y, tous, rayon, force ? GRANDE : LARGE) || (force ? ancrer(A, B, y, tous, rayon, LARGE) : null);
      if (!p || verifier([p]).dehors || ponts.some(o => secroisent(o, p)) || p.A.refus?.(p)) continue;
      construire(p, (ponts.length % 2) === 0, lots); ponts.push(p);
      usage.set(A, (usage.get(A) || 0) + 1); usage.set(B, (usage.get(B) || 0) + 1);
      return true;
    }
    return false;
  };
  for (const [A, B] of imposees) essayer(A, B, [0.42, 0.34, 0.5, 0.26, 0.58], true);
  const paires = [];
  for (let i = 0; i < tours.length; i++) for (let j = i + 1; j < tours.length; j++) {
    const A = tours[i], B = tours[j];
    if (!A.porte || !B.porte || Math.min(A.h, B.h) < 40) continue;
    const libre = Math.hypot(A.x - B.x, A.z - B.z) - (A.w + B.w) / 2;
    if (libre < 12 || libre > 78) continue;
    // on privilégie les ponts longs, loin du cœur et tournés vers le spectateur : ils se voient
    paires.push({ A, B, score: r() * 1.2 + libre / 70 + Math.hypot(A.x, A.z) / 600 + Math.max(0, A.z) / 900 });
  }
  paires.sort((a, b) => b.score - a.score);
  for (const { A, B } of paires) { if (ponts.length >= 44) break; essayer(A, B, [0.3 + r() * 0.2, 0.22, 0.55]); }
  // trois grandes liaisons entre la flèche et les tours voisines
  let vers = 0;
  for (const t of [...tours].filter(t => t.porte && t.h > 100).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z) - (a.z - b.z) * 0.4)) {
    if (vers >= 3) break;
    for (const F of autres.filter(a => a.fleche)) if (essayer(F, t, [(70 + vers * 22) / Math.min(F.h, t.h), 0.5, 0.36, 0.6], true)) { vers++; break; }
  }
  const pose = (lot, mat, ombre, calque) => {
    if (!lots[lot].length) return;
    const g = mergeGeometries(lots[lot].map(e => e.index ? e.toNonIndexed() : e));
    const mesh = new THREE.Mesh(g, mat); mesh.castShadow = ombre; mesh.receiveShadow = true; mesh.layers.set(calque); scene.add(mesh);
  };
  pose('tablier', M.lisere, true, 0); pose('structure', M.clair, true, 0); pose('garde', M.clair, true, 1); pose('portail', M.metal, true, 0);
  pose('verre', M.verre, false, 1); pose('feu', M.cyan, false, 1); pose('lueur', M.ambre, false, 1);
  return ponts;
}
