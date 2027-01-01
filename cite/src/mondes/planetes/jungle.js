// Oumbé : une forêt de champignons géants sous un ciel violet, une géante annelée à l'horizon, des spores qui luisent.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { voute, grain, terrain, reliefZone, particules, semer, disperser, degage, fbm, rng, smoothstep, ZONE, TAU } from './commun.js';
import { toile, texture } from '../textures.js';

const LUMIERE = new THREE.Vector3(-0.45, 0.72, 0.4).normalize();
const MARE = { x: 14, z: 25, r: 8, y: -0.25 };

const CIEL = `
  vec3 ciel(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(vec3(0.55, 0.2, 0.42), vec3(0.2, 0.07, 0.34), smoothstep(0.0, 0.25, h));
    c = mix(c, vec3(0.035, 0.012, 0.11), smoothstep(0.2, 0.85, h));
    vec3 g = d * 240.0; vec3 e = floor(g);
    c += vec3(0.9, 0.8, 1.0) * step(0.993, h31(e)) * smoothstep(0.3, 0.05, length(fract(g) - 0.5)) * smoothstep(0.2, 0.6, h);
    float n = nuage(d * vec3(2.5, 9.0, 2.5) + uT * 0.006);
    c += vec3(0.4, 0.12, 0.38) * smoothstep(0.5, 0.8, n) * smoothstep(0.55, 0.05, h);
    // la géante et son anneau
    vec3 s = normalize(vec3(0.34, 0.4, 0.86)), u = normalize(cross(vec3(0.0, 1.0, 0.0), s)), v = cross(s, u);
    if (dot(d, s) > 0.5) {
      vec2 p = vec2(dot(d, u), dot(d, v)) / 0.17;
      p = mat2(0.94, -0.34, 0.34, 0.94) * p;
      float r = length(p), disque = smoothstep(1.0, 0.985, r);
      vec2 q = vec2(p.x, p.y / 0.26); float ra = length(q);
      float anneau = smoothstep(1.3, 1.36, ra) * smoothstep(2.15, 2.05, ra) * (0.35 + 0.65 * n3(vec3(ra * 22.0, 0.0, 0.0)));
      float jour = clamp(0.25 + 0.75 * dot(normalize(vec3(p, sqrt(max(0.0, 1.0 - r * r)))), normalize(vec3(-0.6, 0.35, 0.55))), 0.04, 1.0);
      float bandes = nuage(vec3(p.x * 0.7, p.y * 6.0 + nuage(vec3(p * 2.0, 1.0)) * 2.0, 3.0));
      vec3 astre = mix(vec3(0.85, 0.42, 0.42), vec3(0.98, 0.78, 0.62), smoothstep(0.35, 0.65, bandes)) * jour;
      c = mix(c, astre * 0.85 + c * 0.25, disque);
      c = mix(c, vec3(0.88, 0.72, 0.85) * 0.75, anneau * (p.y < 0.0 ? 1.0 : 1.0 - disque) * 0.85);
    }
    return mix(c, vec3(0.2, 0.07, 0.24), smoothstep(0.03, -0.12, d.y));
  }`;

const doux = (x, z) => (fbm(x * 0.04 + 12, z * 0.04 + 1, 4) - 0.48) * 3.8 + (fbm(x * 0.14, z * 0.14, 3) - 0.5) * 0.45;
const hauteur = (x, z) => {
  const y = reliefZone(x, z, doux, (u, v) => 6 + fbm(u * 0.03 + 5, v * 0.03 + 7, 4) * 22);
  const k = smoothstep(MARE.r + 5, MARE.r - 2, Math.hypot(x - MARE.x, z - MARE.z));
  return y + (MARE.y - 0.3 - y) * k;
};

function peinture(w, h, dessin, aniso, o = {}) { const c = toile(w, h); dessin(c.getContext('2d'), w, h); return texture(c, { srgb: true, aniso, ...o }); }

/** Chapeau, lamelles et pied d'un champignon de 1 m de rayon, haut de 2,4 m. */
function formeChampignon(aplati, n = 48) {
  const v = (x, y) => new THREE.Vector2(x, y);
  const pied = new THREE.LatheGeometry([v(0.24, 0), v(0.17, 0.2), v(0.12, 0.7), v(0.11, 1.4), v(0.13, 2.0), v(0.17, 2.4)], n > 20 ? 20 : 7);
  const p = pied.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.sin(p.getY(i) / 2.4 * Math.PI) * 0.16);
  pied.computeVertexNormals();
  const h = aplati;
  const chapeau = new THREE.LatheGeometry([v(1, 2.2), v(1.03, 2.26), v(0.97, 2.4), v(0.82, 2.4 + h * 0.5), v(0.55, 2.4 + h * 0.82), v(0.28, 2.4 + h * 0.97), v(0.001, 2.4 + h)], n);
  const dessous = new THREE.LatheGeometry([v(0.14, 2.36), v(0.4, 2.36), v(0.75, 2.29), v(1, 2.2)], n);
  return { pied, chapeau, dessous };
}

/** Touffe : des palmes courbes autour d'un centre. */
function touffe(n, longueur, largeur, dresse) {
  const l = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(largeur, longueur, 1, 6).translate(0, longueur / 2, 0), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const f = p.getY(k) / longueur; p.setXYZ(k, p.getX(k), longueur * (f * dresse - f * f * (dresse - 0.45)), longueur * f * f * 0.75); }
    l.push(g.rotateY(i / n * TAU + (i % 2) * 0.3));
  }
  const g = mergeGeometries(l); l.forEach(x => x.dispose());
  const nor = g.attributes.normal; for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);      // éclairées par le dessus
  return g;
}

export function decor({ scene, aniso }) {
  const r = rng(63);
  scene.fog = new THREE.FogExp2(0x3a1850, 0.013);
  const t = terrain({
    hauteur, tuile: 4,
    matiere: new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, normalMap: grain(aniso, { freq: 12, force: 6, graine: 27 }) }),
    teinte: (x, z, y, pente, c) => {
      const n = fbm(x * 0.12, z * 0.12, 4), m = fbm(x * 0.35 + 30, z * 0.35, 3);
      c.set(0x1f5a4c).lerp(new THREE.Color(0x4a2a5e), smoothstep(0.42, 0.62, n)).multiplyScalar(0.7 + m * 0.75);
      if (m > 0.66) c.lerp(new THREE.Color(0x6fae5a), smoothstep(0.66, 0.78, m) * 0.6);
    },
  });
  const sol = t.sol, obstacles = [];
  const pris = (x, z) => degage(x, z) || Math.hypot(x - MARE.x, z - MARE.z) < MARE.r + 1;

  // --- champignons : trois espèces ---
  const taches = (fond, clair, graine) => {
    const a = rng(graine);
    const dessin = lueur => (g, w, h) => {
      g.fillStyle = lueur ? '#000' : fond; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i++) { g.fillStyle = lueur ? 'rgba(0,0,0,0)' : `rgba(0,0,0,${a() * 0.18})`; g.fillRect(a() * w, a() * h, 2, 6 + a() * 30); }
      const b = rng(graine + 1);
      for (let i = 0; i < 70; i++) { g.fillStyle = clair; g.beginPath(); g.ellipse(b() * w, b() * h * 0.82, 3 + b() ** 2 * 17, 2 + b() ** 2 * 11, 0, 0, 7); g.fill(); }
    };
    return new THREE.MeshStandardMaterial({ map: peinture(512, 256, dessin(false), aniso), emissiveMap: peinture(512, 256, dessin(true), aniso), emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.45, metalness: 0.05 });
  };
  const lamelles = (a, b) => {
    const t = peinture(1024, 64, (g, w, h) => {
      g.fillStyle = a; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 8) { g.fillStyle = b; g.fillRect(x, 0, 3, h); }
    }, aniso);
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.8, side: THREE.DoubleSide });
  };
  const chair = new THREE.MeshStandardMaterial({
    map: peinture(256, 512, (g, w, h) => { g.fillStyle = '#b9a8c8'; g.fillRect(0, 0, w, h); const a = rng(4); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${a() < 0.5 ? '70,40,90' : '240,230,250'},${a() * 0.3})`; g.fillRect(a() * w, a() * h, 1 + a() * 3, 10 + a() * 60); } }, aniso),
    roughness: 0.75,
  });
  const ESPECES = [
    { aplati: 0.75, forme: formeChampignon(0.75), chapeau: taches('#7a1f5c', '#ffb0e8', 3), dessous: lamelles('#c8508f', '#4a1238') },
    { aplati: 0.42, forme: formeChampignon(0.42), chapeau: taches('#11505c', '#8ffff0', 8), dessous: lamelles('#2fa8a0', '#06343a') },
    { aplati: 1.25, forme: formeChampignon(1.25), chapeau: taches('#a8461c', '#ffd27a', 14), dessous: lamelles('#d8934a', '#5a2608') },
  ];
  // les géants près de l'allée, puis la forêt
  const grands = [[-7.5, 12, 3.4], [8.5, 15, 2.5], [-9, 27, 4.6], [7, 38, 3], [-6.5, 44, 2.2], [13, 6, 2], [-13, 3, 2.6], [1.5, 51, 5.2], [-24, 30, 4], [24, 12, 3.6]].map(([x, z, s]) => ({ x, z, s }));
  const foret = [...grands, ...disperser(r, 80, 13, ZONE + 45, pris).map(p => ({ x: p.x, z: p.z, s: 0.7 + r() ** 2 * 3.4 }))];
  const petits = disperser(r, 420, 5.6, 46, (x, z) => Math.abs(x) < 2 && z > 0 && z < 18).map(p => ({ x: p.x, z: p.z, s: 0.07 + r() ** 2 * 0.3 }));
  // les grands projettent une ombre ; les petits, plus simples, n'en ont pas
  ESPECES.forEach((e, k) => {
    for (const [lot, forme, ombre] of [[foret, e.forme, true], [petits, formeChampignon(e.aplati, 14), false]]) {
      const liste = lot.filter((_, i) => i % 3 === k).map(p => {
        const y = sol(p.x, p.z) - 0.08 * p.s, ry = r() * TAU;
        if (p.s > 0.6) obstacles.push({ x: p.x + Math.cos(ry) * 0.08 * p.s, z: p.z - Math.sin(ry) * 0.08 * p.s, r: 0.24 * p.s, y1: y + 2.4 * p.s });
        return { x: p.x, y, z: p.z, s: p.s, sy: p.s * (0.8 + r() * 0.5), ry, rz: (r() - 0.5) * 0.1 };
      });
      for (const [nom, mat] of [['pied', chair], ['chapeau', e.chapeau], ['dessous', e.dessous]]) scene.add(semer(forme[nom], mat, liste, { ombre }));
    }
  });

  // --- végétation basse ---
  const feuille = (c1, c2, brin) => new THREE.MeshStandardMaterial({
    map: peinture(256, 512, (g, w, h) => {
      const d = g.createLinearGradient(0, h, 0, 0); d.addColorStop(0, c1); d.addColorStop(1, c2); g.fillStyle = d; g.strokeStyle = d;
      if (brin) for (let i = 0; i < 7; i++) { const x = 30 + i * 32, x2 = x + (i - 3) * 14; g.beginPath(); g.moveTo(x - 11, h); g.quadraticCurveTo(x, h * 0.5, x2, 20 + (i % 3) * 60); g.quadraticCurveTo(x + 5, h * 0.5, x + 11, h); g.fill(); }
      else {
        g.lineWidth = 9; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 8); g.stroke();
        for (let y = 30; y < h - 30; y += 27) { const l = 118 * Math.sin((y / h) * Math.PI * 0.86 + 0.12); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2, y + 30); g.quadraticCurveTo(w / 2 + s * l * 0.6, y + 2, w / 2 + s * l, y - 14); g.quadraticCurveTo(w / 2 + s * l * 0.55, y + 24, w / 2, y + 45); g.fill(); } }
      }
    }, aniso, { repete: false }),
    alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7, emissive: 0x0c2a28, emissiveIntensity: 0.6,
  });
  const poser = (n, rMin, rMax, s0, s1, refus) => disperser(r, n, rMin, rMax, refus).map(p => ({ x: p.x, y: sol(p.x, p.z) - 0.05, z: p.z, s: s0 + r() * (s1 - s0), ry: r() * TAU }));
  scene.add(semer(touffe(8, 1.5, 0.6, 1.5), feuille('#12453c', '#4fd0a0'), poser(420, 5.5, ZONE + 8, 0.5, 1.5, (x, z) => pris(x, z) && Math.hypot(x, z) < 12), { ombre: false }));
  scene.add(semer(touffe(7, 2.4, 1.0, 1.2), feuille('#2a1248', '#b058d8'), poser(130, 11, ZONE + 20, 0.7, 1.6, pris), { ombre: false }));
  scene.add(semer(touffe(3, 0.45, 0.42, 1.1), feuille('#1a5a48', '#9fe86a', true), poser(2400, 5.2, 42, 0.5, 1.3, (x, z) => Math.hypot(x - MARE.x, z - MARE.z) < MARE.r - 1), { ombre: false }));

  // lianes en arches
  const lianes = [[-12, 18, -4, 20, 7], [9, 44, -2, 46, 9], [18, -6, 10, -14, 6], [-22, -8, -12, -18, 8]].map(([x1, z1, x2, z2, h]) => {
    const a = new THREE.Vector3(x1, sol(x1, z1) - 0.4, z1), b = new THREE.Vector3(x2, sol(x2, z2) - 0.4, z2), m = a.clone().lerp(b, 0.5); m.y += h;
    for (const p of [a, b]) obstacles.push({ x: p.x, z: p.z, r: 0.45, y1: p.y + 3 });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, a.clone().lerp(m, 0.45).setY(a.y + h * 0.75), m, b.clone().lerp(m, 0.45).setY(b.y + h * 0.75), b]), 80, 0.28, 10);
  });
  const bois = new THREE.Mesh(mergeGeometries(lianes), chair.clone()); bois.material.color.set(0x6a4a7a); bois.castShadow = true; lianes.forEach(g => g.dispose()); scene.add(bois);

  // la mare luisante
  const eau = new THREE.Mesh(new THREE.CircleGeometry(MARE.r + 1.5, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0c3a48, emissive: 0x0a6a6a, emissiveIntensity: 0.55, roughness: 0.05, metalness: 0.7, transparent: true, opacity: 0.86, normalMap: grain(aniso, { freq: 4, force: 1.5, graine: 51 }), envMapIntensity: 1.8 }));
  eau.position.set(MARE.x, MARE.y, MARE.z); scene.add(eau);

  const spores = particules({ n: 900, boite: 32, haut: 8, taille: 0.09, couleur: 0x8fffd8, vitesse: [0.15, 0.22, 0.08], errance: 0.9, opacite: 0.85, additif: true });
  const pollen = particules({ n: 400, boite: 40, haut: 12, taille: 0.13, couleur: 0xff9ae8, vitesse: [-0.1, -0.12, 0.05], errance: 1.2, opacite: 0.7, additif: true, graine: 77 });
  scene.add(spores.objet, pollen.objet);
  scene.add(new THREE.HemisphereLight(0xb890ff, 0x1c4a40, 1.25));
  const rasante = new THREE.DirectionalLight(0x40e0d0, 0.8); rasante.position.set(0.7, 0.3, -0.6); scene.add(rasante);

  return {
    ciel: voute(CIEL), terrain: t, obstacles, exposition: 1.05, environnement: 0.9,
    soleil: { direction: LUMIERE, couleur: 0xffc8e8, intensite: 2.1 },
    actualiser(temps, dt, pos) {
      spores.actualiser(temps, pos); pollen.actualiser(temps, pos);
      eau.material.normalMap.offset.set(temps * 0.012, temps * 0.007);
    },
  };
}
