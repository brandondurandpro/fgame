// Ce que partagent les planètes : ciel, terrain (le sol marché est exactement le sol dessiné), lumière, particules,
// et l'assemblage { scene, monde, anneau, arrivee, actualiser, dispose }.
import * as THREE from 'three';
import { clamp, rng, fbm, smoothstep } from '../../../../src/util.js';
import { creerAnneau } from '../anneau.js';
import { PROFILS } from '../../qualite.js';
import { creerPhysique } from '../physique.js';
import { liberer, pastille, bruit, normales, toile, texture } from '../textures.js';

export const ZONE = 55;                 // rayon praticable (m) autour de l'anneau
export const TAU = Math.PI * 2;

/** Voûte peinte par un shader : corps GLSL de `vec3 ciel(vec3 d)` ; uT est le temps. Suit la caméra. */
export function voute(corps, uniforms = {}) {
  const u = { uT: { value: 0 }, ...uniforms };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(450, 48, 32), new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; varying vec3 vD;
      float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }   // sans sinus : pas de pavés
      float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float nuage(vec3 p) { return 0.5 * n3(p) + 0.27 * n3(p * 2.1) + 0.15 * n3(p * 4.3) + 0.08 * n3(p * 8.7); }
      ${corps}
      void main() { gl_FragColor = vec4(ciel(normalize(vD)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 1;        // après le décor : seuls les pixels de ciel sont peints
  return mesh;
}

/** Relief de détail répété sur le terrain. */
let finesseSol = 1;                     // 2 en ultra, fixé par l'assemblage
export function grain(aniso, { freq = 8, oct = 6, force = 5, graine = 5, forme = (v) => v } = {}) {
  const N = 512 * finesseSol, h = bruit(N, freq, oct, graine);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = forme(h[j * N + i], i / N, j / N);
  return texture(normales(N, h, force * finesseSol), { aniso });
}

/**
 * Terrain en grille. hauteur(x, z) → y ; teinte(x, z, y, pente, couleur) remplit la couleur du sommet.
 * sol(x, z) interpole les mêmes triangles que le maillage : les pieds reposent sur ce qu'on voit.
 */
export function terrain({ hauteur, teinte, matiere, taille = 380, pas = 1.25, tuile = 6 }) {
  const n = Math.round(taille / pas), m = n + 1, x0 = -taille / 2;
  const H = new Float32Array(m * m), pos = new Float32Array(m * m * 3), col = new Float32Array(m * m * 3), uv = new Float32Array(m * m * 2);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) H[j * m + i] = hauteur(x0 + i * pas, x0 + j * pas);
  const c = new THREE.Color();
  for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < m; i++, k++) {
    const x = x0 + i * pas, z = x0 + j * pas, y = H[k];
    const dx = H[j * m + Math.min(n, i + 1)] - H[j * m + Math.max(0, i - 1)], dz = H[Math.min(n, j + 1) * m + i] - H[Math.max(0, j - 1) * m + i];
    teinte(x, z, y, Math.hypot(dx, dz) / (2 * pas), c);
    pos.set([x, y, z], k * 3); col.set([c.r, c.g, c.b], k * 3); uv.set([x / tuile, -z / tuile], k * 2);
  }
  const idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * m + i, b = a + m, d = a + 1, e = b + 1; idx.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  matiere.vertexColors = true;
  const mesh = new THREE.Mesh(g, matiere); mesh.receiveShadow = true; mesh.name = 'terrain';
  function sol(x, z) {
    const u = clamp((x - x0) / pas, 0, n - 1e-4), v = clamp((z - x0) / pas, 0, n - 1e-4), i = u | 0, j = v | 0, fu = u - i, fv = v - j;
    const a = H[j * m + i], d = H[j * m + i + 1], b = H[(j + 1) * m + i], e = H[(j + 1) * m + i + 1];
    return fu + fv <= 1 ? a + (d - a) * fu + (b - a) * fv : e + (b - e) * (1 - fu) + (d - e) * (1 - fv);
  }
  return { mesh, sol };
}

/** Relief doux près de l'anneau (aire plate), puis ondulé, puis murailles au-delà de la zone. */
export function reliefZone(x, z, doux, bord) {
  const r = Math.hypot(x, z);
  return doux(x, z) * smoothstep(9, 24, r) + (r > ZONE - 3 ? bord(x, z, r) * smoothstep(ZONE - 3, ZONE + 45, r) : 0);
}

/** Particules qui dérivent dans une boîte autour de la caméra. */
export function particules({ n, boite = 40, haut = 20, taille = 0.1, couleur = 0xffffff, vitesse = [0, -1, 0], errance = 0.4, opacite = 0.8, additif = false, graine = 2 }) {
  const r = rng(graine), base = Float32Array.from({ length: n * 4 }, () => r()), pos = new Float32Array(n * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: taille, map: pastille(), color: couleur, transparent: true, opacity: opacite, depthWrite: false, blending: additif ? THREE.AdditiveBlending : THREE.NormalBlending }));
  pts.frustumCulled = false;
  const mod = (v, l) => ((v % l) + l) % l;
  return {
    objet: pts,
    actualiser(t, centre) {
      for (let i = 0; i < n; i++) {
        const a = base[i * 4], b = base[i * 4 + 1], c = base[i * 4 + 2], d = base[i * 4 + 3];
        const x = a * boite + vitesse[0] * t * (0.7 + d * 0.6) + Math.sin(t * 0.5 + d * 20) * errance;
        const y = b * haut + vitesse[1] * t * (0.7 + d * 0.6) + Math.sin(t * 0.8 + a * 30) * errance * 0.5;
        const z = c * boite + vitesse[2] * t * (0.7 + d * 0.6) + Math.cos(t * 0.4 + b * 20) * errance;
        pos[i * 3] = centre.x + mod(x - centre.x, boite) - boite / 2;
        pos[i * 3 + 1] = mod(y, haut) + 0.05;
        pos[i * 3 + 2] = centre.z + mod(z - centre.z, boite) - boite / 2;
      }
      g.attributes.position.needsUpdate = true;
    },
  };
}

/** Instances posées d'un coup : placements = [{x, y, z, ry, rx, rz, s, sy, couleur}]. */
export function semer(geometrie, matiere, placements, { ombre = true } = {}) {
  const m = new THREE.InstancedMesh(geometrie, matiere, placements.length), o = new THREE.Object3D();
  placements.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); o.scale.set(p.s ?? 1, p.sy ?? p.s ?? 1, p.s ?? 1); o.updateMatrix();
    m.setMatrixAt(i, o.matrix); if (p.couleur) m.setColorAt(i, p.couleur);
  });
  m.castShadow = ombre; m.receiveShadow = true; m.computeBoundingSphere();
  return m;
}

/** Points d'une couronne, hors des endroits refusés. */
export function disperser(r, n, rMin, rMax, refuser = () => false) {
  const l = [];
  for (let i = 0; l.length < n && i < n * 8; i++) {
    const a = r() * TAU, d = Math.sqrt(rMin * rMin + r() * (rMax * rMax - rMin * rMin)), x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (!refuser(x, z)) l.push({ x, z, d });
  }
  return l;
}
/** L'aire de l'anneau et l'allée vers l'arrivée restent dégagées. */
export const degage = (x, z, marge = 0) => Math.hypot(x, z) < 8 + marge || (Math.abs(x) < 3.5 + marge && z > 0 && z < 22);

export { fbm, rng, clamp, smoothstep };

// ------------------------------------------------------------------ assemblage d'une planète
export function assembler(fiche, decor, destinations, { renderer, q = 'high', aniso }) {
  const profil = PROFILS[q];
  aniso ??= Math.min(profil.aniso, renderer.capabilities.getMaxAnisotropy()); finesseSol = profil.finesse;
  const scene = new THREE.Scene();
  const d = decor({ scene, q, aniso });
  scene.add(d.ciel, d.terrain.mesh);

  // le ciel sert d'environnement : le métal le reflète
  const pmrem = new THREE.PMREMGenerator(renderer), env = new THREE.Scene(), copie = new THREE.Mesh(d.ciel.geometry, d.ciel.material);
  env.add(copie);
  const cible = pmrem.fromScene(env, 0, 1, 1000); pmrem.dispose();
  scene.environment = cible.texture; scene.environmentIntensity = d.environnement ?? 1;

  const ombres = profil.ombres;
  const soleil = new THREE.DirectionalLight(d.soleil.couleur, d.soleil.intensite), dir = d.soleil.direction.clone().normalize();
  soleil.castShadow = ombres;
  Object.assign(soleil.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 220 });
  soleil.shadow.mapSize.setScalar(profil.ombrePlanete); soleil.shadow.bias = -0.0004; soleil.shadow.normalBias = 0.05;
  if (q === 'ultra') soleil.shadow.radius = 2.5;
  scene.add(soleil, soleil.target);

  const anneau = creerAnneau({ scene, position: new THREE.Vector3(0, d.terrain.sol(0, 0), 0), cap: 0, destinations, aniso, ombres });
  const physique = creerPhysique({
    relief: d.terrain.sol,
    borner: p => { const r = Math.hypot(p.x, p.z); if (r > ZONE) { p.x *= ZONE / r; p.z *= ZONE / r; } },
  });
  physique.obstacles.push(...(d.obstacles ?? []));
  physique.disques.push(...(d.disques ?? []));
  const monde = anneau.envelopper(physique);

  const u = new THREE.Vector3(), v = new THREE.Vector3(), foyer = new THREE.Vector3();
  u.crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(); v.crossVectors(dir, u);
  function suivre(p) {                       // l'ombre suit le personnage, calée au texel pour ne pas scintiller
    const pas = 68 / soleil.shadow.mapSize.x, a = Math.round(p.dot(u) / pas) * pas, b = Math.round(p.dot(v) / pas) * pas;
    foyer.copy(u).multiplyScalar(a).addScaledVector(v, b).addScaledVector(dir, p.dot(dir));
    soleil.target.position.copy(foyer); soleil.position.copy(foyer).addScaledVector(dir, 110);
  }

  let t = 0;
  function actualiser(dt, pos, camera) {
    t += dt;
    d.ciel.material.uniforms.uT.value = t;
    d.ciel.position.copy(camera.position);
    suivre(pos);
    d.actualiser?.(t, dt, pos, camera);
  }
  suivre(anneau.group.position);

  return {
    id: fiche.id, nom: fiche.nom, teinte: fiche.teinte, scene, monde, physique, anneau, terrain: d.terrain, arrivee: anneau.arrivee,
    exposition: d.exposition ?? 1, actualiser,
    dispose() {
      anneau.dispose();
      liberer(scene);
      soleil.shadow.map?.dispose();
      cible.dispose();
      scene.environment = null; scene.clear();
    },
  };
}
