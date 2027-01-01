// Akhra : un désert à deux soleils, des dunes et les ruines d'une avenue à colonnes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { voute, grain, terrain, reliefZone, particules, semer, disperser, degage, fbm, rng, smoothstep, ZONE, TAU } from './commun.js';
import { pierre } from '../textures.js';
import { alphabet, relief as signe } from '../glyphes.js';

const SOLEIL_A = new THREE.Vector3(0.62, 0.3, 0.73).normalize(), SOLEIL_B = new THREE.Vector3(0.2, 0.47, 0.86).normalize();
const v3 = v => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

const CIEL = `
  vec3 soleil(vec3 d, vec3 s, float r, vec3 teinte, float halo) {
    float a = acos(clamp(dot(d, s), -1.0, 1.0));
    float disque = smoothstep(r, r * 0.94, a) * (1.0 - 0.25 * smoothstep(0.0, r, a));
    return teinte * (disque * 3.2 + halo * exp(-a * 9.0) + halo * 0.45 * exp(-a * 2.6));
  }
  vec3 ciel(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(vec3(0.80, 0.42, 0.22), vec3(0.46, 0.22, 0.27), smoothstep(0.0, 0.22, h));
    c = mix(c, vec3(0.045, 0.085, 0.22), smoothstep(0.16, 0.75, h));
    float voile = nuage(vec3(d.x * 3.0 + uT * 0.004, d.y * 22.0, d.z * 3.0));
    c += vec3(0.55, 0.22, 0.12) * smoothstep(0.52, 0.78, voile) * smoothstep(0.03, 0.12, h) * smoothstep(0.5, 0.2, h);
    c += soleil(d, ${v3(SOLEIL_A)}, 0.062, vec3(1.0, 0.45, 0.14), 0.5);
    c += soleil(d, ${v3(SOLEIL_B)}, 0.022, vec3(1.0, 0.92, 0.78), 0.28);
    return mix(c, vec3(0.62, 0.31, 0.17), smoothstep(0.035, -0.08, d.y));
  }`;

const dune = (x, z) => {
  const pli = fbm(x * 0.021 + 7, z * 0.021 + 3, 4) * 7;
  const s = Math.sin(x * 0.105 + z * 0.052 + pli);
  return (1 - Math.sqrt(s * s + 0.06)) * 2.1 + (fbm(x * 0.028 + 20, z * 0.028 + 9, 4) - 0.5) * 3.4;
};
const hauteur = (x, z) => reliefZone(x, z, dune, (u, v) => {
  const mesa = smoothstep(0.47, 0.6, fbm(u * 0.018 + 4, v * 0.018 + 11, 4));      // tables rocheuses au loin
  return mesa * (17 + fbm(u * 0.1, v * 0.1, 3) * 7) + fbm(u * 0.04, v * 0.04, 4) * 9 + dune(u, v);
});

/** Colonne cannelée, au besoin brisée en biseau irrégulier. */
function colonne(r, h, brisee, graine) {
  const g = new THREE.CylinderGeometry(r * 0.86, r, h, 64, Math.max(2, Math.round(h * 2)), false), p = g.attributes.position, uv = g.attributes.uv, alea = rng(graine);
  const dent = Array.from({ length: 12 }, () => alea() - 0.5);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), d = Math.hypot(x, z);
    if (d > 1e-3) {
      const cannelure = 1 - 0.09 * Math.sqrt(Math.abs(Math.sin(a * 8))) * Math.min(1, d / r);
      const tambour = Math.abs(((y + h / 2) % 1.1) - 0.55) > 0.525 ? 0.955 : 1;
      p.setX(i, x * cannelure * tambour); p.setZ(i, z * cannelure * tambour);
    }
    if (brisee && y > h / 2 - 1e-3) { const k = (a + Math.PI) / TAU * 12, i0 = k | 0; p.setY(i, y + (dent[i0 % 12] * (1 - k + i0) + dent[(i0 + 1) % 12] * (k - i0)) * 1.1 * Math.min(1, d / r)); }
    uv.setXY(i, uv.getX(i) * 3, (y + h / 2) / 2.5);
  }
  g.computeVertexNormals();
  return g.translate(0, h / 2, 0);
}
function bloc(w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const a = Math.abs(n.getX(i)) > 0.5 ? d : w, b = Math.abs(n.getY(i)) > 0.5 ? d : h;
    uv.setXY(i, uv.getX(i) * a / 2.5 + x * 0.13, uv.getY(i) * b / 2.5 + y * 0.125);
  }
  return g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z);
}
export function caillou(graine, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.65 + fbm(v.x * 1.7 + graine, v.y * 1.7 + v.z * 1.3, 3) * 0.75;
    p.setXYZ(i, v.x * k, v.y * k * 0.62, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

export function decor({ scene, aniso }) {
  const r = rng(91);
  scene.fog = new THREE.FogExp2(0xb86c48, 0.0048);
  const t = terrain({
    hauteur, tuile: 7,
    matiere: new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0, normalMap: grain(aniso, { freq: 4, force: 7, forme: (v, x, y) => v * 0.16 + Math.sin((y * 18 + v * 2.2 + Math.sin(x * TAU * 2) * 0.35) * TAU) * 0.028 }), normalScale: new THREE.Vector2(0.75, 0.75) }),
    teinte: (x, z, y, pente, c) => {
      const n = fbm(x * 0.06, z * 0.06, 4);
      c.set(0xc7844a).lerp(new THREE.Color(0xe0a868), smoothstep(-0.8, 1.8, y)).multiplyScalar(0.82 + n * 0.36);
      if (pente > 0.55) c.lerp(new THREE.Color(0x8a4632).multiplyScalar(0.75 + 0.5 * Math.abs(Math.sin(y * 0.9 + n * 3))), smoothstep(0.55, 1.1, pente));
    },
  });

  const grainPierre = pierre(aniso), matPierre = new THREE.MeshStandardMaterial({ color: 0xd9b48a, ...grainPierre, roughness: 0.9, metalness: 0, normalScale: new THREE.Vector2(1.1, 1.1) });
  const ruines = [], obstacles = [], sol = t.sol;
  const dresser = (x, z, h, brisee, rayon = 0.75, cime = null) => {
    const y = sol(x, z) - 0.15;
    if (cime !== null) h = cime - y;                         // deux colonnes qui portent un linteau finissent au même niveau
    ruines.push(colonne(rayon, h, brisee, Math.round(x * 31 + z * 7)).translate(x, y, z), bloc(rayon * 2.6, 0.5, rayon * 2.6, x, y + 0.2, z));
    if (!brisee) ruines.push(bloc(rayon * 2.2, 0.28, rayon * 2.2, x, y + h + 0.12, z), bloc(rayon * 2.6, 0.3, rayon * 2.6, x, y + h + 0.4, z));
    obstacles.push({ x, z, r: rayon * 1.15, y1: y + h });
  };
  // l'avenue : deux rangs de colonnes, beaucoup rompues
  const debout = [[1, 0], [0, 0], [1, 1], [0, 1], [1, 0], [0, 0]];
  const linteau = Math.max(sol(6.2, 23), sol(6.2, 29)) + 7.05;
  [11, 17, 23, 29, 35, 41].forEach((z, i) => [-1, 1].forEach((s, j) => {
    const entiere = debout[i][j];
    dresser(s * 6.2, z, entiere ? 7.2 : 1.6 + r() * 3.8, !entiere, 0.75, s > 0 && (z === 23 || z === 29) ? linteau : null);
  }));
  ruines.push(bloc(1.5, 0.7, 7.4, 6.2, linteau + 0.9, 26, 0.02));
  // la grande arche au bout de l'avenue
  const za = 47, ya = sol(0, za) - 0.4;
  for (const s of [-1, 1]) {
    ruines.push(bloc(2.6, 11, 2.4, s * 5.3, ya + 2.5, za), bloc(3.1, 3.8, 2.9, s * 5.3, ya - 1.1, za), bloc(3.1, 0.5, 2.9, s * 5.3, ya + 8.2, za));
    obstacles.push({ x: s * 5.3, z: za, hx: 1.55, hz: 1.45, a: 0, y1: ya + 9 });
  }
  for (let i = 0; i < 13; i++) {
    if (i === 9) continue;                                         // une pierre est tombée
    const a = (i + 0.5) / 13 * Math.PI;
    ruines.push(bloc(1.5, 1.5, 2.2, -Math.cos(a) * 5.3, ya + 8.4 + Math.sin(a) * 4.6, za, 0, 0, Math.PI / 2 - a));
  }
  ruines.push(bloc(1.5, 1.5, 2.1, 5.6, sol(5.6, 43) + 0.4, 43, 0.6, 0.3, 0.5));
  obstacles.push({ x: 5.6, z: 43, r: 1.1, y1: sol(5.6, 43) + 1.3 });
  // tambours couchés et obélisque renversé
  for (const [x, z, a, h] of [[-9.5, 20, 0.5, 2.4], [9.8, 31, -0.9, 1.5], [-10, 37, 1.9, 2]]) {
    ruines.push(colonne(0.72, h, false, 5).translate(0, -h / 2, 0).rotateZ(Math.PI / 2).rotateY(a).translate(x, sol(x, z) + 0.5, z));
    obstacles.push({ x, z, hx: h / 2, hz: 0.75, a: -a, y1: sol(x, z) + 1.25 });
  }
  const aiguille = new THREE.CylinderGeometry(0.55, 0.9, 11, 4, 1).rotateY(Math.PI / 4);
  const ox = -15, oz = 10, du = 5.4 * Math.cos(0.7), dw = 5.4 * Math.sin(0.7);
  const bout0 = sol(ox - du, oz - dw), bout1 = sol(ox + du, oz + dw), oy = (bout0 + bout1) / 2;      // couché suivant la pente
  ruines.push(aiguille.clone().rotateZ(Math.PI / 2).rotateZ(Math.atan2(bout1 - bout0, 10.8)).rotateY(-0.7).translate(ox, oy + 0.4, oz));
  obstacles.push({ x: ox, z: oz, hx: 5.4, hz: 0.75, a: 0.7, y1: Math.max(bout0, bout1) + 1.2 });
  // l'obélisque gravé, encore debout
  const gx = 11.5, gz = 9, gy = sol(gx, gz);
  ruines.push(aiguille.translate(gx, gy + 5.3, gz), new THREE.ConeGeometry(0.78, 1.2, 4).rotateY(Math.PI / 4).translate(gx, gy + 11.4, gz), bloc(2.4, 0.8, 2.4, gx, gy + 0.2, gz));
  obstacles.push({ x: gx, z: gz, r: 1.35, y1: gy + 11 });
  // la pyramide à degrés, au loin
  for (let i = 0; i < 9; i++) ruines.push(bloc(34 - i * 3.5, i ? 2.6 : 9, 34 - i * 3.5, -62, sol(-62, 74) + (i ? i * 2.6 : -3.2), 74, 0.35));

  const monument = new THREE.Mesh(mergeGeometries(ruines.map(g => g.index ? g.toNonIndexed() : g)), matPierre);
  ruines.forEach(g => g.dispose()); monument.castShadow = monument.receiveShadow = true; scene.add(monument);

  // signes qui luisent encore sur l'obélisque
  const lueur = new THREE.MeshStandardMaterial({ color: 0x3a2410, emissive: 0xffa640, emissiveIntensity: 1.5 });
  const graves = alphabet(36).slice(4, 10).map((s, i) => signe(s, 0.03).scale(1.7, 1.7, 1).translate(0, gy + 2.2 + i * 1.15, 0));
  const inscription = new THREE.Mesh(mergeGeometries(graves), lueur); graves.forEach(g => g.dispose());
  inscription.position.set(gx, 0, gz - 0.62); inscription.rotation.y = Math.PI; scene.add(inscription);

  // éboulis et rochers
  const matRoc = new THREE.MeshStandardMaterial({ color: 0xa8704c, ...pierre(aniso, false), roughness: 0.95 });
  const rocs = disperser(r, 150, 9, ZONE + 30, (x, z) => degage(x, z)).map(p => {
    const s = 0.12 + r() ** 3 * 1.5;
    if (s > 0.7) obstacles.push({ x: p.x, z: p.z, r: s * 0.85, y1: sol(p.x, p.z) + s * 0.7 });
    return { x: p.x, y: sol(p.x, p.z) + s * 0.12, z: p.z, s, ry: r() * TAU, rx: r() * 0.3 };
  });
  scene.add(semer(caillou(3), matRoc, rocs));
  const debris = disperser(r, 260, 5.5, 48).map(p => ({ x: p.x, y: sol(p.x, p.z), z: p.z, s: 0.05 + r() * 0.16, ry: r() * TAU, rx: r(), rz: r() }));
  scene.add(semer(new THREE.BoxGeometry(1.4, 0.8, 1), matPierre.clone(), debris, { ombre: false }));

  const sable = particules({ n: 700, boite: 36, haut: 7, taille: 0.06, couleur: 0xffd9a0, vitesse: [1.6, 0.02, 0.5], errance: 0.5, opacite: 0.55 });
  scene.add(sable.objet);

  // la lumière chaude du grand soleil, le contre-jour pâle du petit
  scene.add(new THREE.HemisphereLight(0x8f9fd0, 0x9a5a36, 0.75));
  const pale = new THREE.DirectionalLight(0xfff0d8, 0.7); pale.position.copy(SOLEIL_B).multiplyScalar(50); scene.add(pale);

  return {
    ciel: voute(CIEL), terrain: t, obstacles, exposition: 0.92, environnement: 0.55,
    soleil: { direction: SOLEIL_A, couleur: 0xffa860, intensite: 3.4 },
    actualiser(temps, dt, pos) { sable.actualiser(temps, pos); },
  };
}
