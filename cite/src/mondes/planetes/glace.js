// Vyrn : la nuit sur un monde gelé, aurores, deux lunes, un lac pris par la glace et des cristaux qui veillent.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { voute, grain, terrain, reliefZone, particules, semer, disperser, degage, fbm, rng, smoothstep, ZONE, TAU } from './commun.js';
import { caillou } from './desert.js';
import { pierre, bruit, normales, texture } from '../textures.js';

const LUNE = new THREE.Vector3(-0.52, 0.42, 0.74).normalize();
const LAC = { x: -19, z: 20, r: 13, y: -0.35 };

const CIEL = `
  vec3 lune(vec3 d, vec3 s, float r, vec3 teinte) {
    float c = dot(d, s), a = acos(clamp(c, -1.0, 1.0));
    if (a > r) return teinte * 0.16 * exp(-a * 14.0);          // le bruit de surface n'est calculé que sur l'astre
    float disque = smoothstep(r, r * 0.96, a);
    float relief = nuage(d * 55.0), mers = smoothstep(0.42, 0.62, nuage(d * 19.0 + 3.0));
    return teinte * (disque * (0.95 + (relief - 0.5) * 0.9 - mers * 0.32) + 0.16 * exp(-a * 14.0));
  }
  vec3 ciel(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(vec3(0.022, 0.055, 0.1), vec3(0.003, 0.006, 0.022), smoothstep(0.0, 0.55, h));
    vec3 g = d * 260.0; vec3 e = floor(g);
    float etoile = step(0.988, h31(e)) * smoothstep(0.35, 0.05, length(fract(g) - 0.5));
    c += vec3(0.8, 0.88, 1.0) * etoile * (0.4 + 1.6 * h31(e + 9.0)) * (0.8 + 0.2 * sin(uT * 2.0 + h31(e) * 40.0));
    c += vec3(0.05, 0.06, 0.11) * smoothstep(0.45, 0.75, nuage(d * 4.0 + 11.0)) * h;
    // rideaux d'aurore : des plis fins, empilés en hauteur (bruit à une octave : le ciel reste peu coûteux)
    if (d.y > 0.02) {
      vec3 feu = vec3(0.0);
      vec2 base = d.xz / (d.y + 0.22);
      float ondule = nuage(vec3(base * 0.6, uT * 0.025)) * 5.0;
      float zone = smoothstep(0.3, 0.62, nuage(vec3(base * 0.35 + 5.0, uT * 0.012)));
      for (int i = 0; i < 9; i++) {
        float f = float(i) / 9.0;
        vec2 p = base * (1.0 + f * 0.55);
        float pli = exp(-abs(sin(p.x * 1.1 + p.y * 0.55 + ondule + n3(vec3(p * 1.7, uT * 0.05)) * 1.2)) * 6.0);
        float rais = 0.25 + 1.5 * n3(vec3(p * 6.0, uT * 0.3));
        feu += mix(vec3(0.05, 1.0, 0.5), vec3(0.5, 0.16, 0.85), smoothstep(0.1, 0.9, f)) * pli * rais * (1.0 - f * 0.65);
      }
      c += feu * zone * 0.21 * smoothstep(0.02, 0.18, d.y);
    }
    c += lune(d, vec3(${LUNE.x.toFixed(4)}, ${LUNE.y.toFixed(4)}, ${LUNE.z.toFixed(4)}), 0.065, vec3(0.75, 0.86, 1.0));
    c += lune(d, normalize(vec3(0.6, 0.62, 0.35)), 0.018, vec3(1.0, 0.7, 0.55));
    return mix(c, vec3(0.012, 0.028, 0.055), smoothstep(0.02, -0.1, d.y));
  }`;

const doux = (x, z) => (fbm(x * 0.035 + 3, z * 0.035 + 8, 4) - 0.48) * 4.2 + (fbm(x * 0.11, z * 0.11, 3) - 0.5) * 0.5;
const hauteur = (x, z) => {
  const y = reliefZone(x, z, doux, (u, v) => {
    const a = 1 - Math.abs(fbm(u * 0.03 + 9, v * 0.03 + 2, 4) * 2 - 1);          // crêtes aiguës
    return a * a * 30 + fbm(u * 0.09, v * 0.09, 3) * 7 - 5;
  });
  const k = smoothstep(LAC.r + 4, LAC.r - 2, Math.hypot(x - LAC.x, z - LAC.z));
  return y + (LAC.y - 0.4 - y) * k;
};

/** Amas de prismes hexagonaux pointus. */
function amas(graine) {
  const r = rng(graine), l = [];
  for (let i = 0; i < 9; i++) {
    const h = i ? 0.35 + r() * 1.1 : 2.2, e = i ? 0.07 + r() * 0.13 : 0.26;
    const g = mergeGeometries([new THREE.CylinderGeometry(e, e * 0.8, h, 6, 1, true).translate(0, h / 2, 0), new THREE.ConeGeometry(e, e * 2.6, 6).translate(0, h + e * 1.3, 0)]);
    const a = r() * TAU, d = i ? 0.2 + r() * 0.55 : 0, penche = i ? 0.15 + r() * 0.6 : 0.06;
    l.push(g.rotateZ(-penche).rotateY(-a).translate(Math.cos(a) * d, -0.15, Math.sin(a) * d));
  }
  const g = mergeGeometries(l); l.forEach(x => x.dispose());
  return g;
}

export function decor({ scene, aniso }) {
  const r = rng(17);
  scene.fog = new THREE.FogExp2(0x0a1a2e, 0.0085);
  const t = terrain({
    hauteur, tuile: 5,
    matiere: new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.02, normalMap: grain(aniso, { freq: 6, force: 4, graine: 12 }), normalScale: new THREE.Vector2(0.5, 0.5) }),
    teinte: (x, z, y, pente, c) => {
      const n = fbm(x * 0.09, z * 0.09, 4);
      c.set(0xc3d6ee).multiplyScalar(0.82 + n * 0.3);
      if (pente > 0.7) c.lerp(new THREE.Color(0x2f4a6e).multiplyScalar(0.8 + n * 0.5), smoothstep(0.7, 1.5, pente));
    },
  });
  const sol = t.sol, obstacles = [];

  // le lac : glace sombre et polie, craquelures et givre
  const N = 1024, h = bruit(N, 6, 6, 44), fente = Float32Array.from(h, v => Math.max(0, 1 - Math.abs(v - 0.5) * 90));
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { const givre = smoothstep(0.52, 0.7, h[i]), f = fente[i]; img.data.set([30 + givre * 90 + f * 130, 80 + givre * 105 + f * 140, 108 + givre * 115 + f * 140, 255], i * 4); }
  g.putImageData(img, 0, 0);
  const glace = new THREE.MeshStandardMaterial({ map: texture(c, { srgb: true, aniso }), normalMap: texture(normales(N, Float32Array.from(h, (v, i) => v * 0.15 - fente[i] * 0.4), 2.5), { aniso }), roughness: 0.09, metalness: 0.45, envMapIntensity: 1.7 });
  const lac = new THREE.Mesh(new THREE.CircleGeometry(LAC.r + 0.6, 96).rotateX(-Math.PI / 2), glace);
  lac.position.set(LAC.x, LAC.y, LAC.z); lac.receiveShadow = true; scene.add(lac);
  const disques = [{ x: LAC.x, z: LAC.z, r: LAC.r + 0.6, y: LAC.y }];

  // cristaux
  const cristal = (couleur, lumiere) => new THREE.MeshStandardMaterial({ color: couleur, emissive: lumiere, emissiveIntensity: 0.75, roughness: 0.08, metalness: 0.35, flatShading: true, envMapIntensity: 2 });
  const teintes = [cristal(0x9fefff, 0x1f8fb8), cristal(0xd0b8ff, 0x5a32b0)];
  const pris = (x, z) => degage(x, z) || Math.hypot(x - LAC.x, z - LAC.z) < LAC.r + 2;
  const proches = [[7.5, 10], [-7, 14], [10, 22], [-9, 4], [6, 34], [-3, 40], [14, 6], [-26, 5], [-6, 28]].map(([x, z]) => ({ x, z }));
  const places = [...proches, ...disperser(r, 34, 14, ZONE + 14, pris)];
  teintes.forEach((mat, k) => {
    const liste = places.filter((_, i) => i % 2 === k).map((p, i) => {
      const s = 0.7 + r() ** 2 * 1.9;
      obstacles.push({ x: p.x, z: p.z, r: 0.55 * s, y1: sol(p.x, p.z) + 1.6 * s });
      return { x: p.x, y: sol(p.x, p.z), z: p.z, s, ry: r() * TAU };
    });
    scene.add(semer(amas(k * 7 + 3), mat, liste));
  });

  // flèches de glace et rochers coiffés de neige
  const matGlace = new THREE.MeshStandardMaterial({ color: 0x8fbfe8, roughness: 0.16, metalness: 0.4, flatShading: true });
  const fleches = disperser(r, 90, ZONE - 6, ZONE + 40).map(p => {
    const s = 0.6 + r() * 2;                                  // enfoncées selon leur largeur : pas de base en l'air sur les pentes
    return { x: p.x, y: sol(p.x, p.z) - 0.6 - 1.6 * s, z: p.z, s, sy: 1.4 + r() ** 2 * 5, ry: r() * TAU, rz: (r() - 0.5) * 0.35, rx: (r() - 0.5) * 0.35 };
  });
  scene.add(semer(new THREE.ConeGeometry(1, 4, 5).translate(0, 2, 0), matGlace, fleches));
  const matRoc = new THREE.MeshStandardMaterial({ color: 0x55657c, ...pierre(aniso, false), roughness: 0.85 });
  const rocs = disperser(r, 110, 9, ZONE + 20, pris).map(p => {
    const s = 0.15 + r() ** 3 * 1.4;
    if (s > 0.7) obstacles.push({ x: p.x, z: p.z, r: s * 0.85, y1: sol(p.x, p.z) + s * 0.7 });
    return { x: p.x, y: sol(p.x, p.z) + s * 0.08, z: p.z, s, ry: r() * TAU };
  });
  scene.add(semer(caillou(9), matRoc, rocs));
  scene.add(semer(caillou(9).scale(0.86, 0.55, 0.86).translate(0, 0.38, 0), new THREE.MeshStandardMaterial({ color: 0xcfe0f5, roughness: 0.7 }), rocs, { ombre: false }));

  const neige = particules({ n: 1800, boite: 34, haut: 16, taille: 0.075, couleur: 0xe8f4ff, vitesse: [0.35, -0.9, 0.15], errance: 0.6, opacite: 0.85 });
  const givre = particules({ n: 240, boite: 30, haut: 3, taille: 0.09, couleur: 0x7fffe0, vitesse: [0.1, 0.05, 0], errance: 1, opacite: 0.6, additif: true, graine: 31 });
  scene.add(neige.objet, givre.objet);
  scene.add(new THREE.HemisphereLight(0x5f8fd0, 0x1a2a4a, 0.85));
  const aurore = new THREE.DirectionalLight(0x3fffc0, 0.55); aurore.position.set(0.3, 1, -0.4); scene.add(aurore);

  return {
    ciel: voute(CIEL), terrain: t, obstacles, disques, exposition: 1.05, environnement: 1,
    soleil: { direction: LUNE, couleur: 0xa8c8ff, intensite: 1.7 },
    actualiser(temps, dt, pos) {
      neige.actualiser(temps, pos); givre.actualiser(temps, pos);
      teintes.forEach((m, i) => m.emissiveIntensity = 0.75 + Math.sin(temps * 0.8 + i * 2.5) * 0.22);
    },
  };
}
