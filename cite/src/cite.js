// La cité : jetées extrudées, tours instanciées, flèche centrale et ailerons. Tout est généré ici.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, lerp } from '../../src/util.js';
import { toles } from './textures.js';
import { BRAS, LIENS, PLATEFORMES, TERRASSES, TOUR, pol, decale, dedans, bord } from './plan.js';

const UP = new THREE.Vector3(0, 1, 0);

/** Matériau métal avec bandes d'étages, montants et rares fenêtres allumées, calculés en coordonnées monde. */
function facade(color) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.46, metalness: 0.45 });
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vWp; varying vec3 vWn;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * (wn / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
      #endif
      vWp = (modelMatrix * wp).xyz; vWn = normalize(mat3(modelMatrix) * wn);`);
    s.fragmentShader = `varying vec3 vWp; varying vec3 vWn;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 nw = normalize(vWn);
        float mur = 1.0 - smoothstep(0.55, 0.8, abs(nw.y));
        float u = dot(vWp.xz, normalize(vec2(-nw.z, nw.x) + 1e-5));
        vec2 cell = vec2(u / 5.5, vWp.y / 6.5);
        float net = clamp(1.4 - 2.2 * max(fwidth(cell.x), fwidth(cell.y)), 0.0, 1.0);
        float vitre = step(0.42, fract(cell.y)) * step(0.22, fract(cell.x));
        diffuseColor.rgb *= mix(1.0, mix(0.85, mix(1.12, 0.55, vitre), net), mur);
        diffuseColor.rgb *= 1.0 - mur * 0.35 * step(0.86, fract(u / 23.0)) - mur * 0.25 * step(0.9, fract(vWp.y / 41.0));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float allume = step(0.982, h21(floor(cell))) * vitre * mur * net;
        totalEmissiveRadiance += allume * vec3(0.5, 0.75, 0.9) * 0.55;`);
  };
  return m;
}

/** Prisme à pans coupés passant par des sections {y, w, d, c, x, z, pente}. */
function profil(sections) {
  const pts = sections.map(({ y, w, d = w, c = 0.22, x = 0, z = 0, pente = 0 }) => {
    const a = w / 2, b = d / 2, k = Math.min(w, d) * c;
    return [[a - k, b], [a, b - k], [a, -b + k], [a - k, -b], [-a + k, -b], [-a, -b + k], [-a, b - k], [-a + k, b]].map(([u, v]) => [u + x, y + pente * u, v + z]);
  });
  const pos = [], tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let s = 0; s + 1 < pts.length; s++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, A = pts[s], B = pts[s + 1]; tri(A[i], A[j], B[j]); tri(A[i], B[j], B[i]); }
  const top = pts[pts.length - 1];
  for (let i = 1; i < 7; i++) tri(top[0], top[i], top[i + 1]);
  for (let i = 1; i < 7; i++) tri(pts[0][0], pts[0][i + 1], pts[0][i]);   // dessous
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
const S = (y, w, o = {}) => ({ y, w, ...o });

// silhouettes de tours, hauteur 1 et largeur 1
function archetypes() {
  const m = list => mergeGeometries(list);
  return [
    m([profil([S(0, 1), S(0.1, 0.92), S(0.78, 0.7), S(0.86, 0.4)]), profil([S(0.86, 0.08), S(1, 0.02)])]),                                                   // fût biseauté
    m([profil([S(0, 0.5, { d: 0.75, x: -0.28 }), S(0.9, 0.34, { d: 0.5, x: -0.24 }), S(1, 0.06, { d: 0.3, x: -0.15 })]), profil([S(0, 0.46, { d: 0.65, x: 0.28 }), S(0.74, 0.3, { d: 0.45, x: 0.24, pente: -0.25 })]), profil([S(0.52, 0.5, { d: 0.16 }), S(0.56, 0.5, { d: 0.16 })])]), // lames jumelles
    m([profil([S(0, 1.25), S(0.42, 1.2)]), profil([S(0.42, 0.88), S(0.68, 0.84)]), profil([S(0.68, 0.58), S(0.87, 0.5)]), profil([S(0.87, 0.16), S(1, 0.03)])]),   // retraits
    m([profil([S(0, 0.8, { c: 0.3 }), S(0.3, 0.46), S(0.72, 0.3), S(1, 0.015)]), profil([S(0.55, 0.62), S(0.58, 0.62)]), profil([S(0.68, 0.48), S(0.7, 0.48)])]), // aiguille annelée
    profil([S(0, 0.9, { d: 0.55 }), S(0.6, 0.82, { d: 0.5 }), S(0.82, 0.62, { d: 0.4, pente: 0.5 })]),                                                            // biseau
    m([profil([S(0, 0.62, { c: 0.3 }), S(0.93, 0.44, { c: 0.3 }), S(1, 0.14)]), ...[[0.42, 0], [-0.42, 0]].map(([x]) => profil([S(0, 0.3, { d: 0.1, x }), S(0.8, 0.12, { d: 0.08, x: x * 0.55 })])), ...[0.42, -0.42].map(z => profil([S(0, 0.1, { d: 0.3, z }), S(0.66, 0.08, { d: 0.1, z: z * 0.55 })]))]), // noyau à ailettes
  ];
}

export function batirCite(scene, q, aniso) {
  const r = rng(2042), groupe = new THREE.Group(); scene.add(groupe);
  const tex = toles(q === 'low' ? 512 : 1024, aniso); tex.repeat.set(1 / 190, 1 / 190);
  const metal = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.38, ...o });
  const ajoute = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; groupe.add(m); return m; };

  // --- jetées : quai bas, coque, liseré épais et gradin ---
  const lots = { pont: [], flanc: [], lisere: [], quai: [], gradin: [], fosse: [] };
  const forme = poly => new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  function prisme(poly, y0, y1, dessus, cote, trou) {
    const shape = forme(poly); if (trou) shape.holes.push(new THREE.Path(trou.map(([x, z]) => new THREE.Vector2(x, -z))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
    for (const { start, count, materialIndex } of g.groups) {
      const part = new THREE.BufferGeometry();
      for (const n of ['position', 'normal', 'uv']) { const a = g.attributes[n]; part.setAttribute(n, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize)); }
      lots[materialIndex ? cote : dessus].push(part);
    }
  }
  const jetees = [...BRAS, ...LIENS, ...PLATEFORMES];
  const sols = [];
  const sol = (x, z) => sols.reduce((h, s) => s.h > h && dedans(x, z, s.poly) ? s.h : h, -1);
  jetees.forEach((j, i) => {
    const quai = 2.4 + i * 0.22;
    prisme(decale(j.poly, -13), -8, quai, 'quai', 'flanc');
    prisme(j.poly, -6 - i * 0.05, j.h, 'pont', 'flanc');
    prisme(j.poly, j.h, j.h + 2.6, 'lisere', 'lisere', decale(j.poly, 7));
    const haut = decale(j.poly, Math.min(23, j.h + 6));
    prisme(haut, j.h, j.h + 3.4, 'gradin', 'flanc');
    sols.push({ poly: j.poly, h: j.h }, { poly: haut, h: j.h + 3.4 });
  });
  TERRASSES.forEach(t => {
    prisme(t.poly, 20, t.h, 'gradin', 'flanc');
    prisme(t.poly, t.h, t.h + 2.2, 'lisere', 'lisere', decale(t.poly, 6));
    sols.push({ poly: t.poly, h: t.h });
  });
  // tranchées le long des bras
  const fosses = [];
  for (const b of BRAS) for (const [rr, s, long, large] of [[420, 18, 130, 12], [420, -22, 130, 7], [610, -45, 70, 34], [255, 0, 90, 16]]) {
    const pts = [[rr - long / 2, s - large / 2], [rr + long / 2, s - large / 2], [rr + long / 2, s + large / 2], [rr - long / 2, s + large / 2]].map(([u, v]) => pol(b.a, u, v));
    if (pts.every(([x, z]) => dedans(x, z, b.poly) && sol(x, z) < 24)) fosses.push(pts);
  }
  fosses.forEach(pts => { const y = Math.max(...pts.map(([x, z]) => sol(x, z))); prisme(pts, y - 2, y + 0.35, 'fosse', 'fosse'); });
  const mats = { fosse: metal(0x252c35, { map: tex }), pont: metal(0x646d76, { map: tex }), gradin: metal(0x858d93, { map: tex }), flanc: facade(0x424b56), lisere: metal(0x757e87), quai: metal(0x3c444d, { map: tex }) };
  for (const k in lots) ajoute(mergeGeometries(lots[k]), mats[k]);

  // --- pièces instanciées ---
  const inst = (geo, mat, list, ombre = true) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((e, i) => {
      o.position.set(e.x, e.y, e.z); o.rotation.set(0, e.ry, 0); o.scale.set(e.sx, e.sy, e.sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setScalar(e.t));
    });
    m.castShadow = ombre; m.receiveShadow = true; m.computeBoundingSphere(); groupe.add(m); return m;
  };

  // --- tours : amas central dense puis amas secondaires sur les bras ---
  const formes = archetypes(), tours = formes.map(() => []), prises = [];
  function amas(cx, cz, rayon, nb, hMax, hMin, { creux = 0, axe = null, etire = 1 } = {}) {
    for (let essai = 0, n = 0; essai < nb * 30 && n < nb; essai++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rayon;
      let u = Math.cos(a) * d, v = Math.sin(a) * d;
      if (axe !== null) { const p = pol(axe, u * etire, v); u = p[0]; v = p[1]; }
      const x = cx + u, z = cz + v;
      const h = lerp(hMax, hMin, Math.pow(d / rayon, 0.7)) * (0.55 + r() * 0.55);
      const w = Math.max(9, h * (0.1 + r() * 0.07));
      if (Math.hypot(x, z) < creux) continue;
      if (prises.some(p => Math.hypot(p.x - x, p.z - z) < (p.w + w) * 0.62)) continue;
      const y = Math.min(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, k]) => sol(x + i * w * 0.6, z + k * w * 0.6)));
      if (y < 0) continue;
      const k = r(), type = k < 0.24 ? 0 : k < 0.42 ? 1 : k < 0.57 ? 2 : k < 0.72 ? 3 : k < 0.86 ? 4 : 5;
      tours[type].push({ x, y: y - 0.5, z, ry: Math.floor(r() * 4) * Math.PI / 4 + (axe === null ? 0 : axe + TOUR) * -Math.PI / 180, sx: w, sy: h, sz: w, t: 0.7 + r() * 0.55 });
      prises.push({ x, z, w }); n++;
    }
  }
  amas(0, 0, 110, 46, 245, 150, { creux: 68 });
  amas(0, -5, 232, 130, 165, 45, { creux: 100 });
  amas(...pol(204, 460), 110, 44, 150, 45, { axe: 204, etire: 1.25 });
  amas(...pol(94, 355), 80, 30, 135, 40, { axe: 94, etire: 1.5 });
  amas(...pol(29, 520), 100, 34, 125, 35, { axe: 29, etire: 1.4 });
  amas(...pol(320, 470), 110, 34, 140, 45, { axe: 320, etire: 1.3 });
  amas(...pol(262, 500), 100, 26, 130, 50, { axe: 262 });
  amas(...pol(153, 690), 70, 8, 62, 25, { axe: 153 });
  const peau = facade(0x5c6874);
  formes.forEach((g, i) => inst(g, peau, tours[i]));

  // --- petit bâti : caissons, conduites et socles qui donnent l'échelle ---
  const caissons = [], cuves = [];
  for (const j of [...jetees, TERRASSES[0]]) {
    const xs = j.poly.map(p => p[0]), zs = j.poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const axe = j.a !== undefined ? -(j.a + TOUR) * Math.PI / 180 : 0;
    const nb = Math.round((x1 - x0) * (z1 - z0) / 620);
    for (let i = 0; i < nb; i++) {
      const x = lerp(x0, x1, r()), z = lerp(z0, z1, r());
      if (!dedans(x, z, j.poly) || bord(x, z, j.poly) < 13) continue;
      const long = r() < 0.18, w = long ? 24 + r() * 40 : 4 + r() * 13, d = long ? 2.5 + r() * 3 : 4 + r() * 13, h = long ? 1.5 + r() * 2 : 1.5 + r() ** 3 * 15;
      const ry = axe + (r() < 0.5 ? 0 : Math.PI / 2), c = Math.cos(ry), s = Math.sin(ry);
      const y = sol(x, z);
      if ([[w, d], [w, -d], [-w, d], [-w, -d]].some(([a, b]) => Math.abs(sol(x + (a * c + b * s) / 2, z + (-a * s + b * c) / 2) - y) > 0.1)) continue;
      (r() < 0.9 || long ? caissons : cuves).push({ x, y: y - 0.3, z, ry, sx: w, sy: h, sz: d, t: 0.6 + r() * 0.6 });
    }
  }
  const boite = profil([S(0, 1, { c: 0.08 }), S(0.8, 1, { c: 0.08 }), S(1, 0.86, { c: 0.08 })]);
  inst(boite, facade(0x59626c), caissons);
  inst(new THREE.CylinderGeometry(0.5, 0.5, 1, 16).translate(0, 0.5, 0), metal(0x6f777f), cuves);

  // --- ailerons : grandes lames dressées près des bords avant ---
  const lame = (() => {
    const s = new THREE.Shape([[-0.5, 0], [0.5, 0], [0.42, 0.62], [0.12, 1], [-0.16, 0.93], [-0.3, 0.45]].map(p => new THREE.Vector2(...p)));
    return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  })();
  const ailerons = [];
  const aileron = (a, rr, s, h, large, ep) => { const [x, z] = pol(a, rr, s), y = sol(x, z); if (y > 0) ailerons.push({ x, y: y - 1, z, ry: -(a + TOUR) * Math.PI / 180 + 0.25, sx: large, sy: h, sz: ep, t: 0.85 }); };
  aileron(29, 775, 28, 118, 34, 11); aileron(29, 735, -48, 96, 30, 10); aileron(29, 660, 62, 74, 26, 9);
  aileron(94, 735, -35, 92, 24, 9); aileron(94, 690, 95, 66, 22, 8);
  aileron(153, 790, 5, 52, 22, 8); aileron(320, 765, 25, 80, 24, 9);
  inst(lame, facade(0x525c68), ailerons);

  fleche(ajoute, peau);

  // héliports et bassins techniques : anneaux posés sur les plateformes
  const anneau = (a, rr, R, h) => { const [x, z] = pol(a, rr), y = sol(x, z); const m = ajoute(new THREE.TorusGeometry(R, h, 6, 40), mats.lisere); m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.6, z); };
  anneau(131, 636, 42, 3); anneau(131, 636, 22, 2); anneau(181, 606, 38, 5); anneau(181, 606, 20, 3);

  return { tours: tours.reduce((n, l) => n + l.length, 0), caissons: caissons.length };
}

/** La flèche : trois contreforts effilés autour d'un fût, une couronne en losange et une longue antenne. */
function fleche(ajoute, peau) {
  const parts = [
    profil([S(46, 124), S(62, 116), S(74, 84)]),
    profil([S(70, 66, { c: 0.29 }), S(190, 40, { c: 0.29 }), S(286, 24, { c: 0.29 })]),
    profil([S(150, 46), S(160, 46), S(164, 34)]),
    profil([S(276, 22), S(312, 52, { c: 0.29 }), S(322, 52, { c: 0.29 }), S(352, 20)]),
    profil([S(352, 13), S(378, 10)]),
    profil([S(378, 20), S(384, 18), S(392, 5)]),
    profil([S(388, 4), S(452, 0.8)]),
  ];
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.5;
    const blade = profil([S(46, 40, { d: 13, x: 62, c: 0.1 }), S(130, 26, { d: 11, x: 42, c: 0.1 }), S(228, 13, { d: 8, x: 24, c: 0.1 }), S(262, 2, { d: 3, x: 20, c: 0.1 })]);
    const pointe = profil([S(314, 9, { d: 5, x: 21 }), S(350, 5, { d: 4, x: 28 }), S(372, 0.6, { x: 30 })]);
    parts.push(blade.applyMatrix4(new THREE.Matrix4().makeRotationAxis(UP, a)), pointe.applyMatrix4(new THREE.Matrix4().makeRotationAxis(UP, a)));
  }
  ajoute(mergeGeometries(parts), peau);
  const feu = new THREE.MeshStandardMaterial({ color: 0x223844, emissive: 0x9fdcff, emissiveIntensity: 1.1 });
  ajoute(profil([S(313, 53.5, { c: 0.29 }), S(318, 53.5, { c: 0.29 })]), feu);
}
