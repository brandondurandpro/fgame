// Végétation : jardins en anneau, parcs, arbres, massifs, terrasses plantées et lianes. Vraie géométrie, sans transparence.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, lerp } from '../../src/util.js';
import { sousPont } from './ponts.js';

/** Houppier : un cœur bosselé et des centaines de feuilles, éclairés comme un volume (normales rayonnantes). */
function houppier(r, lobes, nb, taille, noyau = 0.62) {
  const pos = [], nor = [], col = [], v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const pousse = (p, nn, c) => { pos.push(p.x, p.y, p.z); nor.push(nn.x, nn.y, nn.z); col.push(c, c, c * 0.92); };
  for (const [x, y, z, rx, ry] of lobes) {
    const coeur = new THREE.IcosahedronGeometry(noyau, 1), cp = coeur.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      v.fromBufferAttribute(cp, i);
      const k = 1 + 0.3 * Math.sin(v.x * 7.1 + v.y * 3.3) * Math.sin(v.z * 6.4);
      n.set(v.x / rx, v.y / ry, v.z / rx).normalize();
      pousse(a.set(x + v.x * rx * k, y + v.y * ry * k, z + v.z * rx * k), n, 0.45 + 0.25 * Math.max(0, v.y));
    }
    for (let i = 0; i < nb; i++) {
      const u = r() * 2 - 1, t = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), d = 0.72 + r() * 0.34;
      v.set(s * Math.cos(t), u, s * Math.sin(t));
      const centre = new THREE.Vector3(x + v.x * rx * d, y + v.y * ry * d, z + v.z * rx * d);
      n.set(v.x / rx, v.y / ry + 0.5, v.z / rx).normalize();
      a.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(taille);
      b.crossVectors(a, v).normalize().multiplyScalar(taille * 0.55);
      const clarte = lerp(0.65, 1.35, (v.y + 1) / 2) * (0.85 + r() * 0.3);
      const q = [centre.clone().add(a), centre.clone().add(b), centre.clone().sub(a), centre.clone().sub(b)];
      for (const i2 of [0, 1, 2, 0, 2, 3]) pousse(q[i2], n, clarte);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Touffe de lierre : des feuilles à plat contre la paroi (plan xy, vers +z), sans volume intérieur. */
function rideau(r, nb) {
  const pos = [], nor = [], col = [], n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < nb; i++) {
    const ang = r() * 7, d = Math.sqrt(r());
    c.set(Math.cos(ang) * d * 0.9, Math.sin(ang) * d * 1.15, 0.04 + r() * 0.24);
    n.set((r() - 0.5) * 0.9, (r() - 0.2) * 0.9, 1).normalize();
    a.set(r() - 0.5, r() - 0.5, 0).normalize().multiplyScalar(0.34);
    b.crossVectors(n, a).normalize().multiplyScalar(0.21);
    const q = [c.clone().add(a), c.clone().add(b), c.clone().sub(a), c.clone().sub(b)], clarte = 0.7 + r() * 0.65;
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k].x, q[k].y, q[k].z); nor.push(n.x, n.y, n.z); col.push(clarte, clarte, clarte * 0.92); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const VERTS = [0x5f9a36, 0x78b040, 0x3f8040, 0x94b84a, 0x4c8c30, 0x2f6e44];

export function batirJardins(scene, M, jardins, tours, q, ponts) {
  const r = rng(613), dense = q === 'low' ? 0.45 : 1;
  const feuilles = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.8 });
  // les deux faces d'une feuille gardent la même normale, sinon le revers vire au noir
  feuilles.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;'); };
  const n = v => Math.round(v * dense);
  const formes = {
    feuillu: houppier(r, [[0, 0, 0, 0.82, 0.72], [0.5, -0.2, 0.15, 0.55, 0.5], [-0.4, -0.12, -0.35, 0.6, 0.52]], n(150), 0.17),
    cypres: houppier(r, [[0, 0, 0, 0.42, 1.25], [0, 0.65, 0, 0.26, 0.75]], n(190), 0.14),
    parasol: houppier(r, [[0, 0, 0, 0.95, 0.3], [0.35, 0.14, -0.2, 0.55, 0.22]], n(190), 0.15),
    buisson: houppier(r, [[0, 0, 0, 0.9, 0.7]], n(110), 0.25, 0.44),
    lierre: rideau(r, n(46)),
  };
  const lots = { feuillu: [], cypres: [], parasol: [], buisson: [], lierre: [], tronc: [], lampe: [] };
  const plante = (lot, x, y, z, sx, sy = sx, sz = sx, c = VERTS[r() * VERTS.length | 0]) => lots[lot].push({ x, y, z, sx, sy, sz, ry: r() * 7, c });
  function arbre(x, sol, z, H) {
    const k = r(), type = k < 0.55 ? 'feuillu' : k < 0.78 ? 'cypres' : 'parasol';
    while (H >= 5 && sousPont(ponts, x, z, sol, sol + H * 1.12, H * 0.76)) H *= 0.85;   // taillé sous les ponts
    if (H < 5) return;
    const tronc = type === 'feuillu' ? H * 0.5 : type === 'cypres' ? H * 0.2 : H * 0.8;
    lots.tronc.push({ x, y: sol - 0.2, z, sx: H * 0.07, sy: tronc + 0.2, sz: H * 0.07, ry: 0, c: 0x6a5240 });
    if (type === 'feuillu') plante(type, x, sol + H * 0.66, z, H * 0.4);
    else if (type === 'cypres') plante(type, x, sol + H * 0.6, z, H * 0.38, H * 0.33, H * 0.38, 0x2f6a34);
    else plante(type, x, sol + H * 0.86, z, H * 0.52);
  }

  // --- massifs en anneau autour des tours, parcs à bassin ---
  const murs = [], margelles = [], herbes = [], allees = [], eaux = [];
  for (const j of jardins) {
    const { x, z, y, R } = j, coeur = j.tour ? j.tour.w * 0.68 + 1 : R * 0.2, sol = y + 1.5;
    murs.push(new THREE.CylinderGeometry(R, R + 0.5, 2.3, 56, 1, true).translate(x, y + 0.75, z));
    margelles.push(new THREE.RingGeometry(R - 1.6, R, 56).rotateX(-Math.PI / 2).translate(x, y + 1.9, z), new THREE.CylinderGeometry(R - 1.6, R - 1.6, 0.4, 56, 1, true).translate(x, y + 1.7, z));
    const g = new THREE.CircleGeometry(R - 1.5, 56); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * R / 9, uv.getY(i) * R / 9);
    herbes.push(g.rotateX(-Math.PI / 2).translate(x, sol, z));
    const anneau = R * 0.62, a0 = r() * 7;
    allees.push(new THREE.RingGeometry(anneau - 1.3, anneau + 1.3, 56).rotateX(-Math.PI / 2).translate(x, sol + 0.08, z));
    for (let i = 0; i < 4; i++) allees.push(new THREE.PlaneGeometry(R - 1.6 - coeur, 2.4).rotateX(-Math.PI / 2).translate((R - 1.6 + coeur) / 2, 0, 0).rotateY(a0 + i * Math.PI / 2).translate(x, sol + 0.1, z));
    if (!j.tour) eaux.push(new THREE.CircleGeometry(coeur, 40).rotateX(-Math.PI / 2).translate(x, sol + 0.15, z), new THREE.TorusGeometry(coeur, 0.5, 6, 40).rotateX(Math.PI / 2).translate(x, sol + 0.2, z));
    const libre = (px, pz) => { const d = Math.hypot(px - x, pz - z), ang = Math.atan2(-(pz - z), px - x) - a0, q4 = ang - Math.round(ang / (Math.PI / 2)) * Math.PI / 2; return Math.abs(d - anneau) > 3 && d * Math.abs(Math.sin(q4)) > 3; };
    const poses = [];
    for (let essai = 0; essai < 900 && poses.length < R * R / 30; essai++) {
      const a = r() * 7, d = lerp(coeur + 3.5, R - 5, Math.sqrt(r())), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (d < coeur + 3 || !libre(px, pz) || poses.some(p => Math.hypot(p[0] - px, p[1] - pz) < 5.2)) continue;
      poses.push([px, pz]); arbre(px, sol, pz, 7 + r() * r() * 11);
    }
    for (let i = 0, k = Math.floor(R * 2 * Math.PI / 3); i < k; i++) { const a = i / k * Math.PI * 2, d = R - 3, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (libre(px, pz)) { const s = 1.3 + r() * 1.1; plante('buisson', px, sol + s * 0.35, pz, s); } }
    for (let i = 0; i < R * 2.4; i++) { const a = r() * 7, d = coeur + r() * (R - coeur - 4), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (libre(px, pz)) { const s = 0.7 + r() * 1.2; plante('buisson', px, sol + s * 0.3, pz, s, s * 0.7, s); } }
    for (let i = 0; i < 8; i++) { const a = a0 + (i + 0.5) * Math.PI / 4; lots.lampe.push({ x: x + Math.cos(a) * (anneau + 1.8), y: sol + 2.4, z: z - Math.sin(a) * (anneau + 1.8), sx: 0.7, sy: 0.7, sz: 0.7, ry: 0, c: 0xffffff }); lots.tronc.push({ x: x + Math.cos(a) * (anneau + 1.8), y: sol, z: z - Math.sin(a) * (anneau + 1.8), sx: 0.3, sy: 2.4, sz: 0.3, ry: 0, c: 0x333a42 }); }
  }

  // --- terrasses des tours à retraits et lianes : posées sur la paroi trouvée par lancer de rayon ---
  const rayon = new THREE.Raycaster(), p = new THREE.Vector3(), bas = new THREE.Vector3(0, -1, 0);
  let terrasses = 0, lianes = 0;
  for (const t of tours) {
    const jardin = jardins.some(j => j.tour === t);
    if (t.type === 2 && (jardin || r() < 0.4)) {
      for (const [hr, e] of [[0.42, 0.52], [0.68, 0.355]]) for (let face = 0; face < 4; face++) for (const u of [-0.24, 0, 0.24]) {
        const a = face * Math.PI / 2;
        p.set(Math.sin(a) * e + Math.cos(a) * u * e * 1.7, hr, Math.cos(a) * e - Math.sin(a) * u * e * 1.7).applyMatrix4(t.matrice);
        rayon.set(p.setY(p.y + 3), bas);
        const hit = rayon.intersectObject(t.mesh, false)[0];
        if (!hit || Math.abs(hit.point.y - (t.y + hr * t.h)) > 0.6) continue;
        const s = t.w * (0.07 + r() * 0.05);
        const sy = s * (0.8 + r() * 0.7);
        if (sousPont(ponts, hit.point.x, hit.point.z, hit.point.y, hit.point.y + s * 0.45 + sy * 1.1, s * 1.15)) continue;
        plante('buisson', hit.point.x, hit.point.y + s * 0.45, hit.point.z, s, sy, s); terrasses++;
      }
    }
    if (!(jardin || (t.porte && r() < 0.1))) continue;
    for (let brin = 0, nb = jardin ? 6 : 3; brin < nb; brin++) {
      let a = r() * 7;
      for (let y = t.y + 1.2, fin = t.y + t.h * (0.16 + r() * (jardin ? 0.36 : 0.2)), i = 0; y < fin; y += 0.85, i++) {
        a += (r() - 0.5) * 0.13;
        const b = a + (r() - 0.5) * 0.28, o = new THREE.Vector3(t.x + Math.cos(b) * (t.w + 6), y, t.z + Math.sin(b) * (t.w + 6));
        rayon.set(o, new THREE.Vector3(-Math.cos(b), 0, -Math.sin(b)));
        const hit = rayon.intersectObject(t.mesh, false)[0];
        if (!hit) continue;
        const s = (1 - (y - t.y) / (fin - t.y) * 0.6) * (0.7 + r() * r() * 2.4);
        if (sousPont(ponts, hit.point.x, hit.point.z, y - s * 1.6, y + s * 1.6, s * 1.3)) continue;
        const nm = hit.face.normal.clone().transformDirection(t.mesh.matrixWorld);
        lots.lierre.push({ x: hit.point.x, y, z: hit.point.z, sx: s, sy: s, sz: s * 0.8, ry: Math.atan2(nm.x, nm.z), c: r() < 0.5 ? 0x5a9a38 : 0x468a44 }); lianes++;
      }
    }
  }

  const pose = (geo, mat, calque = 0, ombre = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = ombre; m.receiveShadow = true; m.layers.set(calque); scene.add(m); };
  const fusion = l => mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g));
  pose(fusion(murs), M.pierre); pose(fusion(margelles), M.clair); pose(fusion(herbes), M.gazon); pose(fusion(allees), M.allee, 0, false);
  if (eaux.length) pose(fusion(eaux), new THREE.MeshStandardMaterial({ color: 0x1d5c74, roughness: 0.05, metalness: 0.7 }), 0, false);
  const inst = (geo, mat, l, calque) => {
    if (!l.length) return;
    const m = new THREE.InstancedMesh(geo, mat, l.length), o = new THREE.Object3D(), c = new THREE.Color();
    l.forEach((e, i) => { o.position.set(e.x, e.y, e.z); o.rotation.set(0, e.ry, 0); o.scale.set(e.sx, e.sy, e.sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(e.c).multiplyScalar(0.85 + r() * 0.3)); });
    m.castShadow = m.receiveShadow = true; m.userData.decor = true; m.layers.set(calque); m.computeBoundingSphere(); scene.add(m);
  };
  for (const k in formes) inst(formes[k], feuilles, lots[k], 1);
  inst(new THREE.CylinderGeometry(0.35, 0.55, 1, 7).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.9 }), lots.tronc, 1);
  inst(new THREE.SphereGeometry(0.6, 8, 6), M.ambre, lots.lampe, 1);
  return { jardins: jardins.length, arbres: lots.feuillu.length + lots.cypres.length + lots.parasol.length, massifs: lots.buisson.length, terrasses, lianes };
}
