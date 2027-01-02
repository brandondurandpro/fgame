// Le Cauri hors de l'eau : son double à l'air libre et la flotte du hangar (géométries partagées avec le modèle des
// abysses), les collisions avec la ville, les manœuvres au hangar, l'atterrissage, le franchissement de la surface
// et le rendu vu de la ville. Chargé avec les abysses, à la première visite. L'état du vaisseau reste celui du
// sous-marin (repère des abysses) ; on passe dans la ville en ajoutant DECALAGE.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SURFACE } from './abysses/eau.js';
import { SPHERES, sortir } from './abysses/sousmarin.js';
import { DECALAGE, ZONE, PILOTIS, ASCENSEUR } from './raccord.js';
import { RANGEES, SOL, ASSIETTE, DECLIVITE } from './hangar.js';
import { dedans } from './plan.js';
import { OCCLUSION } from './rendu.js';

const D = new THREE.Vector3(DECALAGE.x, DECALAGE.y, DECALAGE.z);
const ZX = ZONE.x + DECALAGE.x, ZZ = ZONE.z + DECALAGE.z;
const PRES = 120;                          // au-delà de cette distance du hangar, des silhouettes remplacent la flotte
const FLOTTE = 0.75;                       // hauteur (ville) du centre quand il flotte là où l'eau est trop peu profonde
const doux = k => { k = THREE.MathUtils.clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const $ = id => document.getElementById(id);

/**
 * ville : { scene, camera, rendre(cam), volumes (cite.volumes) } ; hote : { auHangar(), auxAbysses() } pose le
 * personnage quand il quitte le siège à l'un ou l'autre poste.
 */
export function creerEnvol({ renderer, rendu, carte, joueur, hangar, ville, hote }) {
  const sous = carte.sousmarin, etat = sous.etat, { scene, camera } = ville;
  const poste = new THREE.Vector3(hangar.poste.x, hangar.poste.y, hangar.poste.z).sub(D);   // le poste du hangar, vu des abysses
  const groupe = new THREE.Group(); groupe.rotation.order = 'YXZ'; groupe.visible = false; scene.add(groupe);
  const flotte = new THREE.Group(), silhouettes = new THREE.Group(); hangar.groupe.add(flotte, silhouettes);
  let chauffe = false;
  let air = null, copie = null, message = '', finMessage = 0, t = 0;

  // ------------------------------------------------------------------ les volumes pleins de la ville
  const CASE = 24, grille = new Map(), VIDE = [];
  const autour = (x, z) => grille.get(Math.floor(x / CASE) * 4096 + Math.floor(z / CASE)) ?? VIDE;
  function ranger(s) {
    let x0, x1, z0, z1;
    if (s.t === 'prisme') { const xs = s.poly.map(q => q[0]), zs = s.poly.map(q => q[1]); x0 = Math.min(...xs); x1 = Math.max(...xs); z0 = Math.min(...zs); z1 = Math.max(...zs); }
    else { x0 = s.x - s.r; x1 = s.x + s.r; z0 = s.z - s.r; z1 = s.z + s.r; }
    for (let i = Math.floor((x0 - 4) / CASE); i <= Math.floor((x1 + 4) / CASE); i++) for (let j = Math.floor((z0 - 4) / CASE); j <= Math.floor((z1 + 4) / CASE); j++) {
      const k = i * 4096 + j; (grille.get(k) ?? grille.set(k, []).get(k)).push(s);
    }
  }
  /** Une géométrie en tranches horizontales, chacune réduite à son enveloppe convexe (repère de l'objet). */
  function tranches(geo, N = 24) {
    geo.computeBoundingBox();
    const y0 = geo.boundingBox.min.y, h = (geo.boundingBox.max.y - y0) / N, pts = Array.from({ length: N }, () => []);
    const p = geo.attributes.position, idx = geo.index, n = idx ? idx.count : p.count;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, idx ? idx.getX(i + k) : i + k);
      const bas = Math.min(v[0].y, v[1].y, v[2].y), haut = Math.max(v[0].y, v[1].y, v[2].y);
      for (let s = Math.max(0, Math.floor((bas - y0) / h)); s <= Math.min(N - 1, Math.floor((haut - y0) / h)); s++) {
        const lo = y0 + s * h, hi = lo + h;
        for (let k = 0; k < 3; k++) {
          const a = v[k], b = v[(k + 1) % 3];
          if (a.y >= lo && a.y <= hi) pts[s].push([a.x, a.z]);
          for (const y of [lo, hi]) if ((a.y - y) * (b.y - y) < 0) { const u = (y - a.y) / (b.y - a.y); pts[s].push([a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u]); }
        }
      }
    }
    return pts.map((l, s) => ({ y0: y0 + s * h, y1: y0 + (s + 1) * h, poly: enveloppe(l) })).filter(s => s.poly.length > 2);
  }
  function enveloppe(l) {
    if (l.length < 3) return l;
    l.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const tour = pts => {
      const h = [];
      for (const q of pts) {
        while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 1e-9) break; h.pop(); }
        h.push(q);
      }
      h.pop(); return h;
    };
    return [...tour(l), ...tour(l.slice().reverse())];
  }
  function recenser() {
    const V = ville.volumes, formes = new Map(), q = new THREE.Vector3();
    for (const o of V.temoins) {                                   // tours, ailerons, flèche
      const g = o.mesh.geometry, m = o.mesh.matrixWorld;
      let f = formes.get(g); if (!f) formes.set(g, f = tranches(g, o.fleche ? 48 : 24));
      for (const s of f) ranger({ t: 'prisme', poly: s.poly.map(([x, z]) => { q.set(x, s.y0, z).applyMatrix4(m); return [q.x, q.z]; }), y0: q.set(0, s.y0, 0).applyMatrix4(m).y, y1: q.set(0, s.y1, 0).applyMatrix4(m).y });
    }
    for (const p of V.ponts) {
      const w = p.w / 2 + 0.7, coin = (u, v) => [p.milieu.x + p.dir.x * u - p.dir.z * v, p.milieu.z + p.dir.z * u + p.dir.x * v];
      ranger({ t: 'prisme', poly: [coin(-p.a.loin, -w), coin(p.b.loin, -w), coin(p.b.loin, w), coin(-p.a.loin, w)], y0: p.y - 5.6, y1: p.y + 4.8 });
    }
    for (const e of V.bati) {
      const c = Math.cos(e.ry), s = Math.sin(e.ry), coin = (a, b) => [e.x + a * e.sx / 2 * c + b * e.sz / 2 * s, e.z - a * e.sx / 2 * s + b * e.sz / 2 * c];
      ranger({ t: 'prisme', poly: [coin(-1, -1), coin(1, -1), coin(1, 1), coin(-1, 1)], y0: e.y, y1: e.y + e.sy });
    }
    for (const [x, z] of PILOTIS) ranger({ t: 'cyl', x: x + D.x, z: z + D.z, r: 13, y0: -1, y1: 1.15 });
    ranger({ t: 'cyl', x: ASCENSEUR.x + D.x, z: ASCENSEUR.z + D.z, r: 1.4, y0: -2, y1: 3.4 });
    for (let i = 0; i < 30; i++) ranger({ t: 'cyl', x: ZX + Math.cos(i / 30 * Math.PI * 2) * ZONE.r, z: ZZ + Math.sin(i / 30 * Math.PI * 2) * ZONE.r, r: 1.4, y0: -1, y1: 2.9 });
    hangar.volumes.forEach(ranger);
  }
  // les ponts des jetées : un relief en gradins, dont les contours sont souvent concaves
  const boite = s => { const xs = s.poly.map(q => q[0]), zs = s.poly.map(q => q[1]); return { ...s, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; };
  const reliefs = [...ville.volumes.sols, ...ville.volumes.quais, ...ville.volumes.lisieres].map(boite);
  /** Hauteur du bâti sous (x, z), ou -Infinity en pleine mer. */
  function hauteur(x, z) {
    let h = hangar.solVol(x, z);
    for (const s of reliefs) if (s.h > h && x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && dedans(x, z, s.poly) && !(s.trou && dedans(x, z, s.trou))) h = s.h;
    return h;
  }

  // ------------------------------------------------------------------ collisions en vol (repère ville)
  const c = new THREE.Vector3(), avant = new THREE.Vector3(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const rel = SPHERES.map(() => new THREE.Vector3());
  /** De combien il faut monter en (x, z) pour que rien ne rentre dans le bâti. */
  function enfoncement(x, y, z) {
    let m = 0;
    for (let i = 0; i < SPHERES.length; i++) {
      const r = SPHERES[i][3], sx = x + rel[i].x, sz = z + rel[i].z, bas = y + rel[i].y - r * 0.92, h = r * 0.7;
      m = Math.max(m, Math.max(hauteur(sx, sz), hauteur(sx + h, sz), hauteur(sx - h, sz), hauteur(sx, sz + h), hauteur(sx, sz - h)) - bas);
    }
    return m;
  }
  function collisions(e, avantPas) {
    c.copy(e.pos).add(D); avant.copy(avantPas).add(D);
    euler.set(e.pitch, e.yaw, 0);
    SPHERES.forEach(([x, y, z], i) => rel[i].set(x, y, z).applyEuler(euler));
    let touche = false;
    for (let tour = 0; tour < 4; tour++) {
      let bouge = false;
      for (let i = 0; i < SPHERES.length; i++) {
        const [sx, , , r] = SPHERES[i], x = c.x + rel[i].x, z = c.z + rel[i].z;
        for (const s of autour(x, z)) {
          const d = sortir(s, c.x + rel[i].x, c.y + rel[i].y, c.z + rel[i].z, r);
          if (!d) continue;
          if (Math.abs(sx) > 2) {       // une nacelle repousse toujours vers l'axe, comme sous l'eau
            const lx = Math.cos(e.yaw) * Math.sign(sx), lz = -Math.sin(e.yaw) * Math.sign(sx), k = d.x * lx + d.z * lz;
            if (k > 0) { d.x -= 2 * k * lx; d.z -= 2 * k * lz; }
          }
          c.x += d.x; c.y += d.y; c.z += d.z; bouge = true;
        }
      }
      if (!bouge) break;
      touche = true;
    }
    let m = enfoncement(c.x, c.y, c.z);
    if (m > 0) {
      touche = true;
      // une marche ou un atterrissage : on monte ; un flanc de jetée : on glisse le long, sans l'escalader
      if (m > Math.max(1.5, avant.y - c.y + 0.6)) {
        for (const [x, z] of [[c.x, avant.z], [avant.x, c.z], [avant.x, avant.z]]) {
          const n = enfoncement(x, c.y, z);
          c.x = x; c.z = z; m = n;
          if (n <= 1.5) break;
        }
      }
      c.y += Math.max(0, m);
    }
    // hors de la zone, la mer est trop peu profonde : on flotte
    if (avant.y >= 0.2 && c.y < FLOTTE && Math.hypot(c.x - ZX, c.z - ZZ) > ZONE.r - 3) { c.y = FLOTTE; if (e.vel.y < 0) e.vel.y = 0; }
    c.y = Math.min(c.y, 900);
    const l = Math.hypot(c.x, c.z);
    if (l > 2600) { c.x *= 2600 / l; c.z *= 2600 / l; }
    e.pos.copy(c).sub(D);
    return touche;
  }
  const q = new THREE.Vector3();
  function camPleine(p) {
    q.copy(p).add(D);
    return hauteur(q.x, q.z) > q.y - 0.4 || autour(q.x, q.z).some(s => sortir(s, q.x, q.y, q.z, 0.35) !== null);
  }

  // ------------------------------------------------------------------ manœuvres : hangar et atterrissage
  const ville_ = () => c.copy(etat.pos).add(D);
  const presDuHangar = () => { ville_(); return Math.hypot(c.x - hangar.centre.x, c.z - hangar.centre.z) < 110 && c.y < hangar.toit + 45; };
  /** La dalle plane sous le vaisseau, assez large pour s'y poser, ou null. */
  function terrain() {
    ville_();
    const h = hauteur(c.x, c.z);
    if (h === -Infinity || c.y - h > 16) return null;
    for (const [dx, dz] of [[4.5, 0], [-4.5, 0], [0, 4.5], [0, -4.5], [3, 3], [-3, -3], [3, -3], [-3, 3]]) if (Math.abs(hauteur(c.x + dx, c.z + dz) - h) > 0.3) return null;
    for (const dy of [1.4, 4, 8]) if (dy < c.y - h && autour(c.x, c.z).some(s => sortir(s, c.x, h + dy, c.z, 2.6) !== null)) return null;
    return h;
  }
  let trajet = null, sol = 0;
  /** E aux commandes, à l'air libre : rentrer au hangar s'il est proche, sinon se poser là. */
  function accoster() {
    if (etat.pos.y < SURFACE - 0.5 || etat.phase !== 'vol') return false;
    if (presDuHangar()) { sous.amarrer('hangar'); etat.declivite = DECLIVITE; trajet = null; return true; }
    const h = terrain();
    if (h === null) { message = 'Impossible de se poser ici : il faut une dalle plane'; finMessage = t + 3; return true; }
    if (etat.pose) return true;
    sol = h; sous.passer('atterrissage');
    return true;
  }
  function manoeuvrer(e, dt, passer, depart) {
    const T = e.temps, p = e.pos;
    if (e.phase === 'fermeture') {                     // la rampe se ferme, les nacelles sortent, il décolle
      e.rampe = 1 - doux(T / 1.8); e.nacelles = doux((T - 1.3) / 1.3);
      p.y = poste.y + 1.7 * doux((T - 2.4) / 1.4);
      if (T >= 3.9) passer('vol');
    } else if (e.phase === 'atterrissage') {
      const k = doux(T / 1.5), y = sol + ASSIETTE + 0.05 - D.y;
      p.y = depart.pos.y + (y - depart.pos.y) * k; e.pitch = depart.pitch * (1 - k); e.roulis *= 1 - k;
      if (T >= 1.5) { passer('vol'); e.pose = true; }
    } else if (e.phase === 'approche') {
      trajet ??= chemin(depart.pos);
      let reste = T, i = 0;
      while (i < trajet.durees.length - 1 && reste > trajet.durees[i]) reste -= trajet.durees[i++];
      const k = doux(reste / trajet.durees[i]);
      p.lerpVectors(trajet.points[i], trajet.points[i + 1], k);
      const a = doux(T / trajet.durees[0]);
      e.yaw = depart.yaw + angle(hangar.poste.yaw - depart.yaw) * a; e.pitch = depart.pitch * (1 - a); e.roulis *= 1 - a;
      if (T >= trajet.total) { trajet = null; passer('ouverture'); }
    } else if (e.phase === 'ouverture') {
      e.nacelles = 1 - doux(T / 1.3); e.rampe = doux((T - 0.7) / 1.8);
      if (T >= 2.6) { passer('quai'); return true; }
    }
    return false;
  }
  /** Les points du retour : par la porte si l'on est devant, sinon par-dessus et par la fente du toit. */
  function chemin(depart) {
    const de = depart.clone().add(D), [u, v] = hangar.local(de.x, de.z), au = (x, y, z) => { const [a, b] = hangar.enMonde(x, z); return new THREE.Vector3(a, y, b).sub(D); };
    const bz = hangar.local(hangar.poste.x, hangar.poste.z)[1];
    const dedansNef = Math.abs(u) < 22 && v > -31 && v < 31 && de.y < SOL + 11;
    const points = [depart.clone()];
    if (!dedansNef) {
      if (v < -34 && Math.abs(u) < Math.abs(v + 31) + 10 && de.y < SOL + 25) points.push(au(0, SOL + 4, -46));
      else points.push(au(0, hangar.toit + 7, bz));
    }
    points.push(au(0, SOL + 3.4, bz), poste.clone());
    const durees = points.slice(1).map((p, i) => i === points.length - 2 ? 1.5 : THREE.MathUtils.clamp(p.distanceTo(points[i]) / 20, 1.6, 6));
    return { points, durees, total: durees.reduce((a, b) => a + b) };
  }
  function amarrerDirect(e) {
    trajet = null; e.pos.copy(poste); e.yaw = hangar.poste.yaw; e.declivite = DECLIVITE;
  }

  // ------------------------------------------------------------------ les copies du vaisseau
  function copier() {
    const n = sous.navire, mat = sous.matiere;
    air = carte.matiere('air');
    const u = air.userData.u;
    hangar.lampes.pos.forEach((p, i) => u.uHgPos.value[i].copy(p)); hangar.lampes.col.forEach((k, i) => u.uHgCol.value[i].copy(k));
    const verre = new THREE.MeshStandardMaterial({ color: 0x0c2730, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.22, depthWrite: false });
    const verreFerme = new THREE.MeshStandardMaterial({ color: 0x0a2029, roughness: 0.12, metalness: 0.7 });
    n.trappe.name = 'trappe'; n.nacelles.forEach((g, i) => { g.name = 'nacelle' + i; }); n.halosPhares.forEach((h, i) => { h.name = 'phare' + i; });
    const cloner = () => {
      const k = n.racine.clone(true), jeter = [];
      k.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = false;
        if (o.material === mat) { o.material = air; o.receiveShadow = true; }
        else if (o.geometry === n.vitre) { o.material = verre; o.userData.vitre = true; }
        else if (o.material.isShaderMaterial) jeter.push(o);             // les faisceaux sous-marins
      });
      jeter.forEach(o => o.removeFromParent());
      return k;
    };
    const k = cloner(), prepasses = [];
    k.traverse(o => { o.layers.set(4); if (o.isMesh && o.material.colorWrite === false) prepasses.push(o); });
    groupe.add(k);
    copie = { racine: k, trappe: k.getObjectByName('trappe'), nacelles: [0, 1].map(i => k.getObjectByName('nacelle' + i)), phares: [0, 1].map(i => k.getObjectByName('phare' + i)), prepasses };

    // la flotte : portes closes, nacelles repliées, une instance par place ; une série par rangée (pour le tri à l'écran)
    const ferme = cloner(); ferme.getObjectByName('trappe').rotation.set(0, 0, 0);
    for (const i of [0, 1]) { const g = ferme.getObjectByName('nacelle' + i); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); }
    ferme.updateMatrixWorld(true);
    const pieces = [];
    ferme.traverse(o => { if (o.isMesh && (o.material === air || o.userData.vitre)) pieces.push(o); });
    const m = new THREE.Matrix4(), rangees = [RANGEES.filter(p => p[0] < 0), RANGEES.filter(p => p[0] > 0)];
    for (const places of rangees) for (const piece of pieces) {
      const inst = new THREE.InstancedMesh(piece.geometry, piece.userData.vitre ? verreFerme : air, places.length);
      places.forEach(([x, z], i) => inst.setMatrixAt(i, m.makeTranslation(x, SOL + ASSIETTE, z).multiply(piece.matrixWorld)));
      inst.receiveShadow = true; inst.computeBoundingSphere(); inst.layers.set(5); flotte.add(inst);
    }
    // leurs ombres de contact, sur la dalle
    const ombres = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), matOmbre, RANGEES.length + 1);
    [...RANGEES, hangar.local(hangar.poste.x, hangar.poste.z)].forEach(([x, z], i) => ombres.setMatrixAt(i, m.makeScale(7.4, 1, 12.5).setPosition(x, SOL + 0.03, z)));
    ombres.computeBoundingSphere(); flotte.add(ombres);
    // de loin, une silhouette de quelques centaines de triangles : la flotte complète en compte 1,7 million
    const coque = new THREE.CylinderGeometry(1.5, 1.6, 7.6, 12).rotateX(Math.PI / 2).scale(1.1, 0.88, 1);
    const blocs = [-1, 1].map(s => new THREE.BoxGeometry(0.9, 1, 3.2).translate(s * 2.15, 0, 2.4));
    const proxy = new THREE.InstancedMesh(mergeGeometries([coque, ...blocs]), new THREE.MeshStandardMaterial({ color: 0x4c4b40, roughness: 0.7, metalness: 0.3 }), RANGEES.length);
    RANGEES.forEach(([x, z], i) => proxy.setMatrixAt(i, m.makeTranslation(x, SOL + ASSIETTE, z)));
    proxy.computeBoundingSphere(); proxy.receiveShadow = true; proxy.layers.set(5); silhouettes.add(proxy);
    silhouettes.visible = false;
    for (const l of scene.children) if (l.isLight) { l.layers.enable(4); l.layers.enable(5); }
  }

  // ------------------------------------------------------------------ l'eau : éclaboussures, bulles, ruissellement
  const rond = (() => {
    const k = document.createElement('canvas'); k.width = k.height = 64;
    const g = k.getContext('2d'), d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.45, 'rgba(255,255,255,0.75)'); d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(k);
  })();
  const matOmbre = new THREE.MeshBasicMaterial({ map: rond, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false });
  const ombre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), matOmbre.clone()); ombre.visible = false; scene.add(ombre);
  /** Un essaim de particules : naitre(x, y, z, vx, vy, vz, durée) ; pesanteur > 0 retombe, < 0 remonte. */
  function essaim(dans, n, taille, couleur, opacite, pesanteur, borne) {
    const pos = new Float32Array(n * 3), vit = new Float32Array(n * 3), vie = new Float32Array(n), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: taille, map: rond, color: couleur, transparent: true, opacity: opacite, depthWrite: false, fog: false }));
    pts.frustumCulled = false; pts.visible = false; dans.add(pts);
    let tete = 0, vivants = 0;
    return {
      points: pts,
      naitre(x, y, z, vx, vy, vz, duree) { const i = tete++ % n; pos.set([x, y, z], i * 3); vit.set([vx, vy, vz], i * 3); vie[i] = duree; pts.visible = true; vivants = Math.max(vivants, duree); },
      avancer(dt) {
        if (!pts.visible) return;
        vivants -= dt;
        for (let i = 0; i < n; i++) {
          if (vie[i] <= 0) { pos[i * 3 + 1] = -1e5; continue; }
          vie[i] -= dt; vit[i * 3 + 1] -= pesanteur * dt;
          for (let k = 0; k < 3; k++) pos[i * 3 + k] += vit[i * 3 + k] * dt;
          if (borne(pos[i * 3 + 1], vit[i * 3 + 1])) vie[i] = 0;
        }
        geo.attributes.position.needsUpdate = true;
        if (vivants <= 0) pts.visible = false;
      },
      vider() { vie.fill(0); pts.visible = false; },
    };
  }
  const gerbes = essaim(scene, 1400, 0.5, 0xeaf6ff, 0.8, 13, (y, vy) => y < -0.3 && vy < 0);
  const gouttes = essaim(scene, 500, 0.16, 0xd8f0ff, 0.8, 12, y => y < 0);
  const bulles = essaim(carte.scene, 700, 0.22, 0xcfffff, 0.55, -2.2, y => y > SURFACE - 0.2);
  const anneaux = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xdff2ff, transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false; m.userData.age = 9; scene.add(m); return m;
  });
  function eclabousser(x, z, force, entree) {
    const n = Math.round(260 + force * 22);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 2.6, v = (0.25 + Math.random()) * (2 + force * 0.28);
      gerbes.naitre(x + Math.cos(a) * r, 0.1, z + Math.sin(a) * r, Math.cos(a) * v * 0.75, (0.4 + Math.random() * 0.9) * (4 + force * 0.5), Math.sin(a) * v * 0.75, 2.6);
    }
    const m = anneaux[entree ? 0 : 1]; m.position.set(x, 0.25, z); m.userData.age = 0; m.visible = true;
  }
  function bouillonner(p) {
    for (let i = 0; i < 420; i++) bulles.naitre(p.x + (Math.random() - 0.5) * 5, p.y + (Math.random() - 0.7) * 3, p.z + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2, 1 + Math.random() * 2.4);
  }
  // l'eau à l'écran : un voile quand la caméra traverse, des gouttes qui filent sur le pare-brise
  let ruis = 0, yPrec = null, camPrec = null, perles = [];
  const ecran = $('mouille'), toile = $('gouttes'), g2 = toile?.getContext('2d');
  function voiler() { if (!ecran) return; ecran.classList.remove('actif'); void ecran.offsetWidth; ecran.classList.add('actif'); }
  function perler(dt, voir) {
    if (!g2) return;
    if (!voir || ruis <= 0.02) { if (!toile.hidden) { toile.hidden = true; perles = []; } return; }
    const w = innerWidth >> 1, h = innerHeight >> 1;
    if (toile.width !== w || toile.height !== h || toile.hidden) { toile.width = w; toile.height = h; toile.hidden = false; }
    while (perles.length < 110 * ruis) perles.push({ x: Math.random() * w, y: Math.random() * h * 0.8, r: 1.2 + Math.random() ** 2 * 5, v: 0, trait: 0 });
    g2.clearRect(0, 0, w, h);
    for (const p of perles) {
      if (p.r > 2.6 && Math.random() < dt * 1.6) p.v = 40 + p.r * 22;
      p.y += p.v * dt; p.trait = p.v ? Math.min(p.trait + p.v * dt, 70) : 0; p.v *= 1 - dt * 0.5;
      if (p.trait > 2) { g2.strokeStyle = `rgba(210,240,255,${0.16 * ruis})`; g2.lineWidth = p.r * 0.9; g2.beginPath(); g2.moveTo(p.x, p.y - p.trait); g2.lineTo(p.x, p.y); g2.stroke(); }
      g2.fillStyle = `rgba(200,235,255,${0.2 * ruis})`; g2.beginPath(); g2.arc(p.x, p.y, p.r, 0, 7); g2.fill();
      g2.fillStyle = `rgba(255,255,255,${0.55 * ruis})`; g2.beginPath(); g2.arc(p.x - p.r * 0.3, p.y - p.r * 0.35, p.r * 0.28, 0, 7); g2.fill();
    }
    perles = perles.filter(p => p.y < h + 10);
  }

  /** À appeler à chaque image tant qu'on est au hangar ou aux commandes. */
  function actualiser(dt) {
    t += dt;
    if (!copie) return;
    ville_();
    const aBord = carte.pilotage, y = c.y;
    groupe.position.copy(c); groupe.rotation.set(etat.pitch, etat.yaw, etat.roulis);
    groupe.visible = etat.lieuQuai === 'hangar' || y > -6;
    const n = sous.navire;
    copie.trappe.rotation.x = n.trappe.rotation.x;
    copie.nacelles.forEach((g, i) => { g.position.copy(n.nacelles[i].position); g.rotation.copy(n.nacelles[i].rotation); });
    copie.phares.forEach((h, i) => { h.visible = n.halosPhares[i].visible; });
    const u = air.userData.u;
    // la surface franchie
    if (yPrec !== null && (yPrec < 0) !== (y < 0) && Math.abs(y - yPrec) < 12) {
      const force = Math.min(60, etat.vitesse);
      eclabousser(c.x, c.z, force, y < 0);
      if (y < 0) { bouillonner(etat.pos); ruis = 0; } else ruis = 1;
    }
    yPrec = y;
    ruis = y > 0 ? Math.max(0, ruis - dt / 7) : ruis;
    u.uRuis.value = ruis; u.uTAir.value = t;
    u.uPhares.value = etat.projecteurs && aBord ? 1.6 : 0.12;
    if (ruis > 0.05 && y > 1) for (let i = 0; i < Math.ceil(ruis * 5); i++) gouttes.naitre(c.x + (Math.random() - 0.5) * 5, c.y - 0.6 - Math.random(), c.z + (Math.random() - 0.5) * 6, etat.vel.x * 0.6, etat.vel.y * 0.6 - 1, etat.vel.z * 0.6, 1.4);
    // un sillage quand il file au ras de l'eau
    if (y > 0 && y < 3.5 && etat.vitesse > 12 && hauteur(c.x, c.z) === -Infinity) for (let i = 0; i < 6; i++) gerbes.naitre(c.x + (Math.random() - 0.5) * 6, 0.1, c.z + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 5, 2 + Math.random() * 4, (Math.random() - 0.5) * 5, 1.2);
    // l'ombre portée, là où il y a un sol (ou la mer tout près)
    const h = Math.max(hauteur(c.x, c.z), 0.15), d = y - h;
    ombre.visible = groupe.visible && y > 0.5 && d < 45 && !(etat.phase === 'quai');
    if (ombre.visible) {
      ombre.position.set(c.x, h + 0.06, c.z); ombre.rotation.y = etat.yaw;
      ombre.scale.set(7 + d * 0.12, 1, 11 + d * 0.12); ombre.material.opacity = 0.6 * Math.max(0, 1 - d / 45);
    }
    for (const e of [gerbes, gouttes, bulles]) e.avancer(dt);
    for (const m of anneaux) {
      if (!m.visible) continue;
      const a = (m.userData.age += dt);
      m.scale.setScalar(3 + a * 8); m.material.opacity = Math.max(0, 0.45 - a * 0.3); m.visible = m.material.opacity > 0;
    }
    perler(dt, aBord && etat.vue === 'cockpit' && y > 0.3);
  }

  /** Selon la distance de la caméra (en repère de la ville) : la flotte, ou ses silhouettes. */
  function trier(p) {
    if (chauffe) return;
    const pres = Math.hypot(p.x - hangar.centre.x, p.y - SOL, p.z - hangar.centre.z) < PRES;
    flotte.visible = pres; silhouettes.visible = !pres;
  }

  /** La caméra vient-elle de traverser la surface ? aAir : de quel côté elle est maintenant. */
  function traverser(aAir) { if (camPrec !== null && camPrec !== aAir) voiler(); camPrec = aAir; }

  const pose = new THREE.Vector3();
  /** Dessine la ville vue par `oeil` (en repère des abysses si aux commandes, de la ville à pied au hangar). */
  function dessiner(oeil) {
    const aBord = carte.pilotage, cockpit = aBord && etat.vue === 'cockpit';
    pose.copy(oeil.position); if (aBord) pose.add(D);
    camera.position.copy(pose); camera.quaternion.copy(oeil.quaternion);
    // au ras de l'eau, un plan proche trop loin fausse le miroir de la mer
    camera.fov = oeil.fov; camera.near = aBord ? THREE.MathUtils.clamp(pose.y * 0.3, 0.12, 1) : 0.3; camera.updateProjectionMatrix();
    for (const k of [1, 2, 3, 5]) camera.layers.enable(k);
    if (cockpit) camera.layers.disable(4); else camera.layers.enable(4);
    const pres = pose.distanceTo(groupe.position) < 11;
    for (const p of copie?.prepasses ?? []) p.visible = pres;
    rendu.image(() => {
      ville.rendre(camera);
      if (!cockpit) return;
      // le cockpit : le vaisseau seul, par-dessus, avec un plan proche très court
      const masque = camera.layers.mask;
      renderer.autoClear = false; renderer.clearDepth();
      camera.layers.set(4); camera.near = 0.08; camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      camera.layers.mask = masque; renderer.autoClear = true;
    }, camera, cockpit || !aBord ? OCCLUSION.planete : OCCLUSION.ville);
  }

  /** Dessine une fois ce qui n'a encore jamais paru, pour que la première visite ne saccade pas. Deux temps
   *  (le vaisseau, puis la flotte instanciée : un nuanceur chacun), pour ne pas figer d'un seul bloc. */
  function chauffer(oeil, etape) {
    chauffe = true; flotte.visible = etape > 0; silhouettes.visible = etape > 0;
    const vus = [groupe, ombre, gerbes.points, gouttes.points, bulles.points, ...anneaux], etats = vus.map(o => o.visible);
    vus.forEach(o => { o.visible = true; });
    const a = hangar.arrivee(), avantOeil = [oeil.position.clone(), oeil.quaternion.clone()];
    groupe.position.set(hangar.poste.x, hangar.poste.y, hangar.poste.z); groupe.rotation.set(0, hangar.poste.yaw, 0);
    oeil.position.set(a.x, a.y + 3, a.z); oeil.rotation.set(-0.1, a.yaw, 0, 'YXZ');
    dessiner(oeil);
    oeil.position.copy(avantOeil[0]); oeil.quaternion.copy(avantOeil[1]);
    vus.forEach((o, i) => { o.visible = etats[i]; });
    chauffe = false; flotte.visible = true; silhouettes.visible = false;
  }

  /** Ce qu'affiche le pilote quand il est à l'air (ou au hangar) ; null sous l'eau. */
  function invite() {
    if (!carte.pilotage) return null;
    const auHangar = etat.lieuQuai === 'hangar' && etat.phase !== 'vol';
    if (etat.pos.y < SURFACE - 0.5 && !auHangar) return null;
    ville_();
    const loin = Math.hypot(c.x - hangar.centre.x, c.z - hangar.centre.z);
    const l = [`<b>Le Cauri</b> · altitude ${Math.max(0, c.y).toFixed(0)} m · hangar à ${loin.toFixed(0)} m`];
    if (t < finMessage) l.push(message);
    const enZone = Math.hypot(c.x - ZX, c.z - ZZ) < ZONE.r - 3, h = hauteur(c.x, c.z);
    if (etat.phase === 'fermeture') l.push('Fermeture de la rampe, décollage…');
    else if (etat.phase === 'approche') l.push('Retour au hangar…');
    else if (etat.phase === 'ouverture') l.push('Ouverture de la rampe…');
    else if (etat.phase === 'atterrissage') l.push('Atterrissage…');
    else if (etat.pose) l.push('<b>Posé</b> · Espace : décoller');
    else if (presDuHangar()) l.push('<b>E</b> : rentrer au hangar');
    else if (enZone && c.y < 60) l.push('<b>C</b> : plonger ici vers la base (ou piquer du nez)');
    else if (terrain() !== null) l.push('<b>E</b> : se poser');
    else if (h === -Infinity && c.y < 1.5) l.push('Trop peu de fond ici : plongez entre les bouées');
    l.push(`<b>F</b> feux · <b>V</b> ${etat.vue === 'cockpit' ? 'vue extérieure' : 'vue cockpit'}`);
    return l.join('<br>');
  }

  const dehors = {
    collisions, camPleine, manoeuvrer, amarrerDirect, accoster, invite,
    instruments: () => ({ but: poste }),
    debarquer() {
      if (etat.lieuQuai === 'hangar') { hote.auHangar(); return true; }
      hote.auxAbysses(); return false;
    },
  };

  return {
    dehors, actualiser, dessiner, chauffer, traverser, trier, invite, poste, hauteur,
    /** Bâtit les copies et recense la ville ; `souffler` est attendu entre les deux. */
    async preparer(souffler) {
      await carte.pret;
      copier(); await souffler();
      recenser(); await souffler();
      carte.brancher(dehors);
    },
    /** Position du vaisseau dans la ville (pour les essais et la reprise). */
    position: () => ville_().toArray(),
    /** On quitte le hangar ou le vol : plus d'effets à l'écran. */
    quitter() {
      for (const e of [gerbes, gouttes, bulles]) e.vider();
      anneaux.forEach(m => { m.visible = false; });
      ombre.visible = false; ruis = 0; yPrec = camPrec = null; perler(0, false);
      if (copie) {
        air.userData.u.uRuis.value = 0;
        groupe.visible = etat.lieuQuai === 'hangar';
        if (groupe.visible) { groupe.position.copy(ville_()); groupe.rotation.set(0, etat.yaw, 0); }
      }
    },
  };
}
