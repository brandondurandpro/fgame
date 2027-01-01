// La faune : bancs de poissons, méduses, raies à voiles et, au loin, les léviathans aux flancs lumineux.
// Les nageoires battent dans le nuanceur ; seuls les trajets sont calculés ici.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp } from '../../../src/util.js';
import { TAU } from './outils.js';

/** Poisson d'un mètre, la tête vers -z, avec une teinte par sommet (dos sombre, ventre clair). */
function poisson(long = 1, haut = 0.34, large = 0.16) {
  const corps = new THREE.SphereGeometry(0.5, 10, 8).scale(large, haut, long * 0.9);
  const p = corps.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = clamp(1 - Math.max(0, p.getZ(i) / (long * 0.45)) * 0.8, 0.15, 1); p.setX(i, p.getX(i) * k); p.setY(i, p.getY(i) * k); }
  const lame = pts => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pts.length * 2), 2)); g.computeVertexNormals(); return g; };
  const queue = lame([[0, 0, long * 0.38], [0, haut * 0.62, long * 0.68], [0, 0, long * 0.56], [0, 0, long * 0.38], [0, 0, long * 0.56], [0, -haut * 0.62, long * 0.68]]);
  const dos = lame([[0, haut * 0.46, -long * 0.1], [0, haut * 0.75, long * 0.12], [0, haut * 0.3, long * 0.24]]);
  const l = [corps.toNonIndexed(), queue, dos];
  corps.dispose();
  const g = mergeGeometries(l); l.forEach(x => x.dispose());
  const q = g.attributes.position, col = new Float32Array(q.count * 3);
  for (let i = 0; i < q.count; i++) {
    const y = q.getY(i) / haut, z = q.getZ(i), k = y > 0.18 ? 0.5 : y < -0.18 ? 1.25 : 1, oeil = z < -long * 0.3 && z > -long * 0.38 && y > 0 && y < 0.28 ? 0.1 : 1;
    col.set([k * oeil, k * oeil, k * oeil], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Raie à voiles : deux grandes ailes, une longue queue fouet. */
function raie() {
  const U = 26, V = 12, pos = [], col = [], idx = [];
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
    const u = i / U * 2 - 1, v = j / V, a = Math.abs(u);
    const avant = -1.5 + a ** 1.35 * 2.1, arriere = 1.5 - a ** 0.6 * 0.65;
    const x = u * 4.6, z = avant + (Math.max(arriere, avant + 0.04) - avant) * v, y = Math.sin(v * Math.PI) * (1 - a) ** 2 * 0.55;
    pos.push(x, y, z);
    const t = 0.32 + 0.14 * Math.sin(u * 9) * Math.sin(v * 7);
    col.push(0.09 * t * 3, 0.2 * t * 3, 0.3 * t * 3);
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const ailes = new THREE.BufferGeometry();
  ailes.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ailes.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); ailes.setIndex(idx); ailes.computeVertexNormals();
  const queue = new THREE.CylinderGeometry(0.015, 0.14, 4.6, 6, 10).rotateX(Math.PI / 2).translate(0, 0.05, 3.4);
  const cornes = [-1, 1].map(s => new THREE.ConeGeometry(0.14, 0.8, 6).rotateX(-Math.PI / 2).rotateY(s * 0.25).translate(s * 0.55, 0, -1.6));
  const autres = [queue, ...cornes];
  for (const g of autres) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.12), 3));
  const l = [ailes, ...autres].map(g => { g.deleteAttribute('uv'); return g; });
  const g = mergeGeometries(l); l.forEach(x => x.dispose());
  return g;
}

/** Léviathan : un fuseau de 30 m, une caudale à plat, deux longues pectorales. */
function leviathan() {
  const prof = [[-15, 0.05], [-14, 1.1], [-11, 2.2], [-6, 2.8], [0, 2.6], [6, 1.7], [11, 0.8], [15, 0.3], [16, 0.15]];
  const corps = new THREE.LatheGeometry(prof.map(([z, r]) => new THREE.Vector2(r, z)), 20).rotateX(Math.PI / 2).scale(1, 0.85, 1);
  const aile = (pts) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: false }).rotateX(Math.PI / 2); return g; };
  const parts = [corps, aile([[0, 14], [5.5, 18], [2, 17], [0, 16.4], [-2, 17], [-5.5, 18]]),
    aile([[1.8, -8], [8.5, -2], [7, -1.5], [2.2, -4]]).translate(0, -0.7, 0), aile([[-1.8, -8], [-2.2, -4], [-7, -1.5], [-8.5, -2]]).translate(0, -0.7, 0),
    new THREE.ExtrudeGeometry(new THREE.Shape([[1, 2.1], [3.4, 2.7], [5, 3.3], [6.6, 3.9], [6.5, 2.9], [7.4, 1.9]].map(q => new THREE.Vector2(...q))), { depth: 0.14, bevelEnabled: false }).rotateY(-Math.PI / 2)];
  const l = parts.map(g => { const h = g.index ? g.toNonIndexed() : g; if (h !== g) g.dispose(); h.deleteAttribute('uv'); return h; });
  const g = mergeGeometries(l); l.forEach(x => x.dispose());
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), s = Math.sin(p.getZ(i) * 0.9) * Math.sin(p.getX(i) * 2.1); const k = y < -1 ? 0.55 : 0.16 + (s > 0.4 ? 0.07 : 0); col.set([k * 0.55, k * 0.85, k], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export function batirFaune({ scene, eau, q }) {
  const groupe = new THREE.Group(); scene.add(groupe);
  const r = rng(13), std = o => new THREE.MeshStandardMaterial(o), fin = q === 'low' ? 0.5 : q === 'med' ? 0.75 : 1;
  const o = new THREE.Object3D(), cible = new THREE.Vector3(), anims = [];

  // ------------------------------------------------------------ les bancs
  const nage = `
    #ifdef USE_INSTANCING
    transformed.x += sin(uT * 10.0 + float(gl_InstanceID) * 1.7 - position.z * 5.0) * 0.12 * smoothstep(-0.15, 0.6, position.z);
    #endif`;
  const ecailles = eau.mouiller(std({ color: 0xffffff, vertexColors: true, roughness: 0.34, metalness: 0.35, side: THREE.DoubleSide, emissive: 0x0c1c20 }), { local: nage });
  const forme = poisson();
  // centre, rayons de la boucle, hauteur, vitesse, effectif, taille, étalement, couleur
  const BANCS = [
    [0, 0, 19, 16, 15.5, 0.16, 150, 0.42, [3.5, 1.4], 0xffc23a],
    [-48, 0, 9, 17, 3.5, -0.2, 90, 0.5, [3, 1.5], 0x59d8ff],
    [47, -2, 9, 17, 5.5, 0.18, 110, 0.45, [3, 1.8], 0xff7a4a],
    [0, -44, 26, 24, -9.5, -0.13, 180, 0.55, [4.5, 2], 0xcfe8ff],
    [0, 20, 11, 13, 15, 0.26, 70, 0.34, [2, 1], 0xff5fa0],
    [62, -40, 30, 26, -8, 0.1, 140, 0.8, [6, 2.6], 0x9dffcf],
    [-60, -55, 34, 28, -5, -0.09, 130, 0.9, [6, 2.6], 0xb8a8ff],
    [40, 60, 30, 26, -6, 0.11, 120, 0.7, [5, 2], 0xffe08a],
    [-62, 18, 16, 30, -4, 0.12, 90, 1.1, [6, 2.4], 0x7ab8ff],
  ];
  for (const [cx, cz, rx, rz, h, v, n0, taille, [el, eh], couleur] of BANCS) {
    const n = Math.round(n0 * fin), banc = new THREE.InstancedMesh(forme, ecailles, n), c = new THREE.Color(), base = new THREE.Color(couleur);
    const propre = Array.from({ length: n }, () => ({ a: (r() + r() - 1) * el, b: (r() + r() - 1) * eh, c: (r() + r() - 1) * el * 1.8, s: taille * (0.7 + r() * 0.6), p: r() * TAU }));
    propre.forEach((_, i) => banc.setColorAt(i, c.copy(base).multiplyScalar(0.75 + r() * 0.5)));
    banc.frustumCulled = false; groupe.add(banc);
    const phase = r() * TAU;
    anims.push(t => {
      for (let i = 0; i < n; i++) {
        const f = propre[i], a = phase + t * v - f.c / Math.max(rx, rz) * Math.sign(v);
        const co = Math.cos(a), si = Math.sin(a), tx = -si * rx * Math.sign(v), tz = co * rz * Math.sign(v), l = Math.hypot(tx, tz);
        const lat = f.a + Math.sin(t * 0.9 + f.p) * 0.45;
        o.position.set(cx + co * rx - tz / l * lat, h + Math.sin(a * 2 + phase) * 1.6 + f.b + Math.sin(t * 1.3 + f.p * 2) * 0.22, cz + si * rz + tx / l * lat);
        o.rotation.set(0, Math.atan2(-tx, -tz) + Math.sin(t * 0.8 + f.p) * 0.12, 0); o.scale.setScalar(f.s); o.updateMatrix();
        banc.setMatrixAt(i, o.matrix);
      }
      banc.instanceMatrix.needsUpdate = true;
    });
  }

  // ------------------------------------------------------------ les raies à voiles
  const vol = `{ float a = abs(position.x) / 4.6; transformed.y += sin(uT * 1.35 - a * 2.2 + modelMatrix[3].x * 0.07) * a * a * 1.35;
      if (position.z > 1.4) transformed.x += sin(uT * 1.1 - position.z) * (position.z - 1.4) * 0.07; }`;
  const peau = eau.mouiller(std({ vertexColors: true, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide }), { local: vol });
  const geoRaie = raie();
  for (const [cx, cz, R, h, v, s] of [[0, -14, 61, 15, 0.06, 1.25], [30, 20, 44, 17, -0.075, 0.85], [-40, -30, 58, 19, 0.052, 1.6], [64, -50, 40, -2, 0.085, 0.7], [-10, 30, 36, 20, -0.07, 1]]) {
    const m = new THREE.Mesh(geoRaie, peau); m.scale.setScalar(s); m.frustumCulled = false; m.userData.envergure = 4.6 * s; groupe.add(m);
    const phase = r() * TAU;
    anims.push(t => {
      const a = phase + t * v, sens = Math.sign(v);
      m.position.set(cx + Math.cos(a) * R, h + Math.sin(t * 0.17 + phase) * 2.4, cz + Math.sin(a) * R);
      m.rotation.set(0, Math.atan2(Math.sin(a) * sens, -Math.cos(a) * sens), sens * 0.22, 'YXZ');
    });
  }

  // ------------------------------------------------------------ les léviathans
  const onde = `transformed.y += sin(uT * 0.75 - position.z * 0.17 + modelMatrix[3].z * 0.05) * smoothstep(-9.0, 18.0, position.z) * 2.1;`;
  const cuir = eau.mouiller(std({ vertexColors: true, roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide }), { local: onde, caustiques: 0.7 });
  const feux = eau.mouiller(new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8ffff0).multiplyScalar(2.4) }), { local: onde });
  const geoL = leviathan();
  const points = [];
  for (const s of [-1, 1]) for (let z = -11; z <= 9; z += 1.5) {
    const rayon = z < -6 ? 2.6 : z < 2 ? 2.72 : 2.72 - (z - 2) * 0.16;
    points.push(new THREE.SphereGeometry(0.17 + (z % 3 ? 0 : 0.08), 8, 6).translate(s * (rayon + 0.05), 0.15 * Math.sin(z), z));
  }
  const geoFeux = mergeGeometries(points); points.forEach(x => x.dispose());
  for (const [R, h, v, s, phase] of [[102, 12, 0.021, 1.25, 4.1], [128, 3, -0.016, 1.7, 1.2]]) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(geoL, cuir), new THREE.Mesh(geoFeux, feux)); g.scale.setScalar(s); g.userData.envergure = 17 * s; groupe.add(g);
    g.children.forEach(c => c.frustumCulled = false);
    anims.push(t => {
      const a = phase + t * v, sens = Math.sign(v);
      g.position.set(Math.cos(a) * R, h + Math.sin(t * 0.07 + phase) * 4, -12 + Math.sin(a) * R);
      g.rotation.set(Math.sin(t * 0.09 + phase) * 0.06, Math.atan2(Math.sin(a) * sens, -Math.cos(a) * sens), 0, 'YXZ');
    });
  }

  // ------------------------------------------------------------ les méduses, en nuées qui montent et descendent
  {
    const cloche = new THREE.SphereGeometry(0.5, 20, 12, 0, TAU, 0, Math.PI * 0.55);
    const bras = [];
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU;
      bras.push(new THREE.CylinderGeometry(0.012, 0.003, 1.7, 4, 8, true).translate(Math.cos(a) * 0.36, -0.9, Math.sin(a) * 0.36));
    }
    bras.push(new THREE.CylinderGeometry(0.09, 0.02, 0.9, 7, 6, true).translate(0, -0.35, 0));
    const geoBras = mergeGeometries(bras); bras.forEach(x => x.dispose());
    const pouls = `
      #ifdef USE_INSTANCING
      { float ph = uT * 1.9 + float(gl_InstanceID) * 2.3;
        if (position.y > -0.12) transformed.xz *= 1.0 + sin(ph) * 0.17;
        else { transformed.x += sin(ph - position.y * 3.5) * -position.y * 0.14; transformed.z += cos(ph * 0.8 - position.y * 3.0) * -position.y * 0.12; } }
      #endif`;
    const gelee = eau.mouiller(std({ color: 0xffffff, emissive: 0x2a3a58, emissiveIntensity: 1.6, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), { local: pouls, caustiques: 0 });
    const n = Math.round(90 * fin), foyers = [[-49, -2, 5], [49, 8, 3], [10, -82, -2], [-88, 66, -2], [-20, 58, 4], [78, -30, 0]];
    const a = new THREE.InstancedMesh(cloche, gelee, n), b = new THREE.InstancedMesh(geoBras, gelee, n), c = new THREE.Color();
    const propre = Array.from({ length: n }, (_, i) => { const [fx, fz, fy] = foyers[i % foyers.length]; return { x: fx + (r() - 0.5) * 16, y: fy + (r() - 0.5) * 11, z: fz + (r() - 0.5) * 16, s: 0.35 + r() ** 2 * 1.2, p: r() * TAU }; });
    propre.forEach((_, i) => { c.setHSL([0.52, 0.86, 0.76, 0.12][r() * 4 | 0], 0.85, 0.68); a.setColorAt(i, c); b.setColorAt(i, c); });
    for (const m of [a, b]) { m.frustumCulled = false; m.renderOrder = 6; groupe.add(m); }
    anims.push(t => {
      propre.forEach((f, i) => {
        o.position.set(f.x + Math.sin(t * 0.11 + f.p) * 2.4, f.y + Math.sin(t * 0.2 + f.p * 2) * 2 + Math.sin(t * 1.9 + i * 2.3) * 0.12, f.z + Math.cos(t * 0.09 + f.p) * 2.4);
        o.rotation.set(Math.sin(t * 0.3 + f.p) * 0.2, f.p, Math.cos(t * 0.25 + f.p) * 0.2); o.scale.setScalar(f.s); o.updateMatrix();
        a.setMatrixAt(i, o.matrix); b.setMatrixAt(i, o.matrix);
      });
      a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
    });
  }

  return { groupe, actualiser(t) { for (const f of anims) f(t); } };
}
