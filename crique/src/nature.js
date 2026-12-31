// Relief, rochers, arbres, buissons, herbe et fleurs : tout est généré et instancié.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, shoreDist, isPaved, distToPath, CHURCH, QUAY, WORLD, HELIPAD, ISLETS, ISLETPAD } from './layout.js';
import { leafTexture } from './textures.js';
import { G, define } from './lighting.js';
import { rng, fbm, noise2, smoothstep, clamp } from '../../src/util.js';

/** Morceau de relief : altitude + mélange sable / herbe / pavés / roche par sommet. */
function patch(x0, x1, z0, z1, nx, nz, isle) {
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx - 1, nz - 1).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = geo.attributes.position, splat = new Float32Array(p.count * 4), heights = new Float32Array(p.count);
  const dx = (x1 - x0) / (nx - 1), dz = (z1 - z0) / (nz - 1);
  // devant le quai, le relief plonge derrière le mur de pierre
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), h = heightAt(x, z > 34.7 && z <= QUAY.z && Math.abs(x) < QUAY.x + 0.5 ? QUAY.z + 0.1 : z); p.setY(i, h); heights[i] = h; }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), h = heights[i], c = i % nx, l = i / nx | 0;
    const slope = Math.hypot((heights[i + (c < nx - 1 ? 1 : 0)] - heights[i - (c ? 1 : 0)]) / (2 * dx), (heights[i + (l < nz - 1 ? nx : 0)] - heights[i - (l ? nx : 0)]) / (2 * dz));
    const sd = isle ? h * 5 : shoreDist(x, z), paved = !isle && isPaved(x, z) ? 1 : 0;
    const rock = paved ? 0 : clamp(Math.max(smoothstep(isle ? 0.45 : 0.35, 0.85, slope), isle ? 0 : smoothstep(0.55, 0.72, noise2(x * 0.09, z * 0.09)) * smoothstep(12, 3, sd) * smoothstep(20, 50, Math.abs(x))), 0, 1);
    const sand = (1 - rock) * (1 - paved) * smoothstep(13, 7, sd + (fbm(x * 0.2, z * 0.2) - 0.5) * 6), cob = paved * (1 - rock);
    splat.set([sand, Math.max(0, 1 - sand - cob - rock), cob, rock], i * 4);
  }
  geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4)); geo.computeVertexNormals();
  return { geo, heights };
}

export function buildTerrain(scene, T) {
  const nx = 541, nz = 466, { geo, heights } = patch(WORLD.x0, WORLD.x1, WORLD.z0, WORLD.z1, nx, nz, false);
  const mat = new THREE.MeshStandardMaterial({ map: T.grass.map, normalMap: T.grass.nor, roughness: 0.93 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tS: { value: T.sand.map }, tC: { value: T.cobble.map }, tR: { value: T.rock.map }, nS: { value: T.sand.nor }, nC: { value: T.cobble.nor }, nR: { value: T.rock.nor } });
    s.vertexShader = 'attribute vec4 splat; varying vec4 vSplat; varying vec3 vWp, vWn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat; vWp = position; vWn = normal;');
    s.fragmentShader = `varying vec4 vSplat; varying vec3 vWp, vWn; uniform sampler2D tS, tC, tR, nS, nC, nR;
      float th(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(th(i), th(i + vec2(1, 0)), f.x), mix(th(i + vec2(0, 1)), th(i + 1.0), f.x), f.y); }
      float caustic(vec2 p, float t){ // réseau de lumière au fond de l'eau
        mat2 m = mat2(1.6, 1.2, -1.2, 1.6); float s = 1.0; for (int i = 0; i < 3; i++) { vec2 q = p + vec2(sin(p.y * 1.3 + t * (0.7 + float(i) * 0.2)), cos(p.x * 1.1 - t * 0.8)) * 0.7; vec2 f = fract(q) - 0.5; s = min(s, abs(length(f) - 0.42) + 0.04); p = m * p * 0.62; } return pow(0.075 / s, 1.6); }
      ` + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 xz = vWp.xz, uG = xz / 3.2, uS = xz / 4.0, uC = xz / 3.0, uR = xz / 5.0; vec3 wn = normalize(vWn);
        float cliff = smoothstep(0.75, 0.45, wn.y); vec2 uV = vec2(abs(wn.x) > abs(wn.z) ? vWp.z : vWp.x, vWp.y) / 5.0;
        vec4 mS = texture2D(nS, uS), mG = texture2D(normalMap, uG), mC = texture2D(nC, uC), mR = mix(texture2D(nR, uR), texture2D(nR, uV), cliff);
        // mélange par la hauteur : le sable et l'herbe s'installent d'abord entre les pierres
        vec4 hh = vec4(mS.a, mG.a, mC.a, mR.a), w = vSplat; float edge = (tn(xz * 1.7) + tn(xz * 5.3) * 0.5 - 0.75) * 0.45; w = clamp(w + (w * (1.0 - w)) * 4.0 * vec4(edge, -edge, edge * 0.5, -edge * 0.5), 0.0, 1.0);
        vec4 bl = (hh * 0.55 + 0.45) * w; float top = max(max(bl.x, bl.y), max(bl.z, bl.w)) - 0.16; bl = max(bl - top, 0.0); bl /= bl.x + bl.y + bl.z + bl.w;
        float macro = tn(xz * 0.045) * 0.6 + tn(xz * 0.17) * 0.4;
        vec3 gr = mix(texture2D(map, uG).rgb, texture2D(map, uG * 0.13 + 0.37).rgb, 0.45) * mix(vec3(0.72, 0.86, 0.66), vec3(1.22, 1.1, 0.85), macro);
        vec3 sa = mix(texture2D(tS, uS).rgb, texture2D(tS, uS * 0.17).rgb, 0.4) * (0.85 + macro * 0.3), ro = mix(texture2D(tR, uR).rgb, texture2D(tR, uV).rgb, cliff) * (0.75 + macro * 0.5);
        vec3 col = gr * bl.y + sa * bl.x + texture2D(tC, uC).rgb * bl.z * (0.82 + macro * 0.36) + ro * bl.w;
        float wet = smoothstep(0.75, 0.05, vWp.y + (tn(xz * 0.8) - 0.5) * 0.3) * (1.0 - bl.y); 
        // flaques dans les creux quand il pleut
        float pud = gWet * smoothstep(0.52, 0.66, tn(xz * 0.33) * 0.7 + tn(xz * 1.1) * 0.3) * smoothstep(0.96, 0.995, wn.y) * (1.0 - bl.w) * (0.35 + 0.65 * bl.z) ; pud *= smoothstep(1.0, 0.35, hh.z * bl.z);
        diffuseColor.rgb *= col * (1.0 - wet * 0.45) * (1.0 - pud * 0.55);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.93, 0.62, bl.z * hh.z), 0.4, wet * 0.8); roughnessFactor = mix(roughnessFactor, 0.06, pud);')
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = (mG.xyz * bl.y + mS.xyz * bl.x + mC.xyz * bl.z + mR.xyz * bl.w) * 2.0 - 1.0; vec2 rp = vec2(0.0);
        if (pud > 0.0) { vec2 c = xz * 2.6, i = floor(c), q = fract(c) - 0.5; float a = fract(gTime * 1.4 + th(i)), r = length(q); rp = q / max(r, 0.02) * sin((r - a * 0.45) * 50.0) * smoothstep(0.1, 0.0, abs(r - a * 0.45)) * (1.0 - a) * 0.25; }
        mapN = mix(mapN, vec3(rp, 1.0), pud); normal = normalize(tbn * normalize(mapN));`)
      .replace('#include <opaque_fragment>', `
        if (vWp.y < 0.05) outgoingLight += diffuseColor.rgb * gSunCol * caustic(xz * 0.55, gTime) * 0.32 * max(gSunDir.y, 0.0) * smoothstep(0.05, -0.35, vWp.y) * exp(vWp.y * 0.22);
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'relief';
  const put = g => { const m = new THREE.Mesh(g, mat); m.receiveShadow = m.castShadow = true; scene.add(m); return m; };
  put(geo);
  for (const s of ISLETS) { const e = s.r * 1.55, n = Math.round(e * 2 / 2.2); put(patch(s.x - e, s.x + e, s.z - e, s.z + e, n, n, true).geo); }
  const half = new Uint16Array(heights.length); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(heights[i]);
  // la première ligne de la géométrie est au nord (z0), comme attendu par le shader de l'océan
  const heightTex = new THREE.DataTexture(half, nx, nz, THREE.RedFormat, THREE.HalfFloatType);
  heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter; heightTex.needsUpdate = true;
  return { heightTex };
}

const wind = { uTime: { value: 0 }, uWind: { value: 1 } };
/** Vent + souffle du rotor. `tip` : dégradé sombre → clair de la base à la pointe (herbe). */
function sway(mat, amount, tip = 0) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, wind, { gWash: G.gWash });
    s.vertexShader = 'uniform float uTime, uWind; uniform vec4 gWash; varying float vTip;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3]); vTip = position.y;
      float gust = 0.6 + 0.8 * sin(uTime * 0.7 + ip.x * 0.05 + ip.z * 0.03) * sin(uTime * 0.43 - ip.z * 0.06), bend = max(position.y, 0.0) * ${amount.toFixed(3)} * uWind;
      transformed.x += (sin(uTime * 1.7 + ip.x * 0.4 + ip.z * 0.3 + position.x * 2.0) * 0.7 + gust * 0.6) * bend;
      transformed.z += cos(uTime * 1.3 + ip.z * 0.5 + position.z * 2.0) * bend * 0.7;
      if (gWash.w > 0.0) { vec2 q = ip.xz - gWash.xz; float r = length(q), k = gWash.w * exp(-pow(max(r - 3.0, 0.0) / 9.0, 2.0)) * smoothstep(14.0, 4.0, abs(ip.y - gWash.y)); vec2 dir = q / max(r, 0.5) * (0.75 + 0.45 * sin(uTime * 19.0 + r * 2.0 + ip.x * 3.0));
        vec2 o = transpose(mat2(instanceMatrix[0].xz, instanceMatrix[2].xz)) * dir; transformed.xz += o * k * max(position.y, 0.0) * ${(amount * 3.4).toFixed(3)}; transformed.y *= 1.0 - k * ${Math.min(0.55, amount * 2).toFixed(2)}; }`);
    s.fragmentShader = 'varying float vTip;\n' + s.fragmentShader;
    if (tip) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= mix(0.4, 1.35, clamp(vTip / ${tip.toFixed(2)}, 0.0, 1.0));`);
  };
  mat.customProgramCacheKey = () => `vent${amount}_${tip}`;
  return mat;
}

function instance(scene, geo, mat, list, { cast = true, tint } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), d = new THREE.Object3D(), c = new THREE.Color();
  list.forEach(([x, y, z, s, ry, sy = 1], i) => {
    d.position.set(x, y, z); d.rotation.set(0, ry, 0); d.scale.set(s, s * sy, s); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
    if (tint) m.setColorAt(i, c.setHSL(...tint(i)));
  });
  m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m);
  return m;
}

const outward = (g, n) => { const na = g.attributes.normal; for (let k = 0; k < na.count; k++) na.setXYZ(k, n.x, n.y, n.z); return g; };
/** Nuage de cartes de feuillage regroupées en touffes ; les normales pointent hors de la couronne pour un éclairage doux. */
function crown(r, count, rx, ry, cy, size, clumps = 0) {
  const cards = [], C = Array.from({ length: clumps }, (_, i) => { const a = i / clumps * 6.283 + r(), v = r() * 1.5 - 0.6; return new THREE.Vector3(Math.cos(a) * rx * 0.55, cy + v * ry * 0.6, Math.sin(a) * rx * 0.55); });
  if (clumps) C.push(new THREE.Vector3(0, cy + ry * 0.45, 0));
  for (let i = 0; i < count; i++) {
    const a = r() * 6.283, v = r() * 2 - 1, s = Math.sqrt(1 - v * v) * (0.6 + r() * 0.4), c = clumps ? C[i % C.length] : new THREE.Vector3(0, cy, 0), k = clumps ? 0.58 : 1;
    const p = new THREE.Vector3(Math.cos(a) * s * rx * k, v * ry * (0.6 + r() * 0.4) * k, Math.sin(a) * s * rx * k), g = new THREE.PlaneGeometry(size, size);
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.6, a, (r() - 0.5) * 1.2)));
    const n = p.clone().multiplyScalar(1 / Math.max(rx, ry)).addScaledVector(c.clone().sub(new THREE.Vector3(0, cy, 0)), 0.5 / rx).add(new THREE.Vector3(0, 0.3, 0)).normalize();
    g.translate(p.x + c.x, p.y + c.y, p.z + c.z); cards.push(outward(g, n));
  }
  return mergeGeometries(cards);
}
/** Conifère : étages de branches retombantes, de plus en plus courtes vers la cime. */
function conifer(r) {
  const cards = [], H = 7.4, N = 13;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), y = 1.25 + t * (H - 1.5), len = (2.35 * Math.pow(1 - t, 0.8) + 0.35) * (0.88 + r() * 0.24), m = Math.round(9 - t * 4);
    for (let j = 0; j < m; j++) {
      const a = (j + r() * 0.5) / m * 6.283 + i * 1.3, L = len * (0.82 + r() * 0.3), g = new THREE.PlaneGeometry(L * 0.78, L, 1, 2).translate(0, L / 2, 0), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) p.setZ(k, -0.16 * p.getY(k) ** 2 / L);
      g.rotateX(Math.PI / 2 - 0.12 - t * 0.75 + (r() - 0.5) * 0.2).rotateY(a).translate(0, y, 0); cards.push(outward(g, new THREE.Vector3(Math.sin(a) * 0.9, 0.5 + t * 0.5, Math.cos(a) * 0.9).normalize()));
    }
  }
  for (let j = 0; j < 3; j++) cards.push(outward(new THREE.PlaneGeometry(0.7, 1.4).translate(0, H + 0.1, 0).rotateY(j * 1.05), new THREE.Vector3(0, 1, 0)));
  return mergeGeometries(cards);
}

export function buildVegetation(scene, T, M, world, occupied, q) {
  const r = rng(7), k = { low: 0.35, med: 0.7, high: 1, ultra: 1.4 }[q];
  const card = (tex, color = 0xffffff) => {
    const m = define(define(new THREE.MeshStandardMaterial({ map: tex, color, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.78 }), 'FEUILLAGE'), 'SEC');
    // pas d'inversion de normale sur les faces arrière : la couronne reste éclairée de façon cohérente
    const s = sway(m, 0.012); const prev = s.onBeforeCompile; s.customProgramCacheKey = () => 'feuilles';
    s.onBeforeCompile = sh => { prev(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
      // bord net à toute distance, et densité conservée quand la texture rétrécit
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1.0 + max(0.0, log2(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 1024.0)) * 0.22;\n#include <alphatest_fragment>'); };
    return s;
  };
  const leaf = card(leafTexture('leaf', 3)), pine = card(leafTexture('branche', 4));
  const free = (x, z, m = 0) => !occupied.some(([a, b, c]) => Math.hypot(a - x, b - z) < c + m) && !isPaved(x, z) && distToPath(x, z) > m && !(Math.abs(x) < QUAY.x + 2 && z > 20);
  const scatter = (n, min, m, extra = () => true) => {
    const out = [];
    for (let i = 0; i < n * 25 && out.length < n; i++) {
      const x = -125 + r() * 250, z = -105 + r() * 185;
      if (shoreDist(x, z) > min && free(x, z, m) && extra(x, z)) out.push([x, heightAt(x, z) - 0.05, z, 0.75 + r() * 0.6, r() * 6.283]);
    }
    return out;
  };
  const trunk = mergeGeometries([new THREE.CylinderGeometry(0.12, 0.3, 3.4, 10).translate(0, 1.7, 0), ...[0, 2.1, 4.2].map(a => new THREE.CylinderGeometry(0.04, 0.1, 1.9, 6).translate(0, 0.95, 0).rotateX(0.75).rotateY(a).translate(0, 2.6 + a * 0.12, 0))]);
  const mast = new THREE.CylinderGeometry(0.03, 0.27, 7.3, 9).translate(0, 3.65, 0);
  const pines = scatter(190, 11, 2.2, (x, z) => z < -28 || Math.abs(x) > 68);
  const oaks = scatter(105, 12, 2.5, (x, z) => Math.hypot(x - CHURCH.x, z - CHURCH.z) > 15);
  for (const t of [...pines, ...oaks]) world.addBox(t[0], t[2], 0.25, 0.25, 0, t[1], t[1] + 2.5);
  instance(scene, trunk, M.ecorce, oaks); instance(scene, mast, M.ecorce, pines);
  // bosquets des îlots
  for (const s of ISLETS) {
    const list = []; for (let i = 0; i < 1500 && list.length < s.r * 0.55; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * s.r, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, h = heightAt(x, z); if (h > 3 && Math.abs(heightAt(x + 1.5, z) - h) < 1.3 && Math.abs(heightAt(x, z + 1.5) - h) < 1.3 && !(s.pad && Math.hypot(x - ISLETPAD.x, z - ISLETPAD.z) < 16)) list.push([x, h - 0.1, z, 0.8 + r() * 0.6, r() * 6.283]); }
    if (!list.length) continue; instance(scene, mast, M.ecorce, list); instance(scene, conifer(rng(s.r)), pine, list, { tint: () => [0.26 + r() * 0.08, 0.2, 0.68 + r() * 0.25] });
  }
  instance(scene, conifer(rng(1)), pine, pines, { tint: () => [0.27 + r() * 0.08, 0.2, 0.68 + r() * 0.25] });
  instance(scene, crown(rng(2), 170, 2.6, 2.1, 4.1, 1.25, 7), leaf, oaks, { tint: () => [0.18 + r() * 0.14, 0.3, 0.72 + r() * 0.22] });
  instance(scene, crown(rng(8), 22, 0.8, 0.6, 0.5, 0.8), leaf, scatter(Math.round(500 * k), 9, 0.6), { tint: () => [0.2 + r() * 0.12, 0.25, 0.65 + r() * 0.3] });
  for (let s = 0; s < 5; s++) {
    const beds = scatter(45, 11, 0.4, (x, z) => noise2(x * 0.11 + s * 7, z * 0.11) > 0.55);
    instance(scene, crown(rng(20 + s), 9, 0.5, 0.2, 0.22, 0.45), card(leafTexture('flower', s)), beds, { cast: false });
  }

  // touffes d'herbe : brins incurvés modélisés
  const blades = [], br = rng(5);
  for (let i = 0; i < 9; i++) {
    const g = new THREE.PlaneGeometry(0.038, 0.42, 1, 2).translate(0, 0.21, 0), p = g.attributes.position, lean = 0.1 + br() * 0.22;
    for (let j = 0; j < p.count; j++) { const t = p.getY(j) / 0.42; p.setX(j, p.getX(j) * (1 - t * 0.85)); p.setZ(j, lean * t * t); }
    g.rotateY(br() * 6.283); g.translate((br() - 0.5) * 0.3, 0, (br() - 0.5) * 0.3);
    const n = g.attributes.normal; for (let j = 0; j < n.count; j++) n.setXYZ(j, 0, 0.94, 0.34);
    blades.push(g);
  }
  const grassMat = sway(define(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, side: THREE.DoubleSide }), 'FEUILLAGE'), 0.25, 0.42);
  const grass = scatter(Math.round(34000 * k), 9, 0.15);
  // tuiles séparées pour que la caméra élimine ce qu'elle ne voit pas
  const tiles = new Map();
  for (const g of grass) { const key = `${Math.floor(g[0] / 40)},${Math.floor(g[2] / 40)}`; (tiles.get(key) ?? tiles.set(key, []).get(key)).push(g); }
  const blade = mergeGeometries(blades);
  const lawns = [...tiles.values()].map(list => instance(scene, blade, grassMat, list, { cast: false, tint: () => [0.2 + r() * 0.09, 0.45, 0.17 + r() * 0.13] }));

  // rochers
  const rock = new THREE.IcosahedronGeometry(1, 4), p = rock.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 0.65 + fbm(v.x * 2.1 + v.z * 1.3, v.y * 2.1 - v.z) * 0.7; p.setXYZ(i, v.x * n, v.y * n * 0.7, v.z * n); }
  rock.computeVertexNormals();
  const uv = rock.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 2);
  const rocks = [];
  for (let i = 0; i < 9000 && rocks.length < 460; i++) {
    const x = -130 + r() * 260, z = -115 + r() * 210, sd = shoreDist(x, z);
    if (sd < -3 || sd > 5 || (Math.abs(x) < QUAY.x + 2 && z > 20) || (Math.abs(x) < 48 && z > 0) || distToPath(x, z) < 1.5) continue;
    const s = 0.3 + Math.pow(r(), 3) * 2.2;
    rocks.push([x, heightAt(x, z), z, s, r() * 6.283, 0.6 + r() * 0.6]);
    if (s > 0.8) world.addBox(x, z, s * 0.65, s * 0.65, 0, -3, heightAt(x, z) + s * 0.5);
  }
  // brise-lames de l'anse
  for (const side of [-1, 1]) for (let i = 0; i < 70; i++) {
    const t = i / 70, x = side * (50 - t * 24) + (r() - 0.5) * 3, z = 62 + t * 30 + (r() - 0.5) * 3, s = 1.1 + r();
    rocks.push([x, -0.2 + r() * 0.5, z, s, r() * 6, 0.9]);
    world.addBox(x, z, s * 0.7, s * 0.7, 0, -5, 0.9);
  }
  instance(scene, rock, M.roc, rocks, { tint: () => [0.09, 0.06, 0.7 + r() * 0.3] });
  return { count: pines.length + oaks.length, lawns, update(t, w, cam) { wind.uTime.value = t; wind.uWind.value = w; for (const m of lawns) m.visible = m.boundingSphere.distanceToPoint(cam.position) < 95; } };
}
