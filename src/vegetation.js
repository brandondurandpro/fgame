// Trees (instanced, two LODs per cell), shrubs, marsh and dune grasses, and a grass carpet around the camera.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORLD, LOTS, heightAt, shoreDist, distToRoad, isBuilt, marshFactor, inRect, HELIPAD, LIGHTHOUSE, BEACH_WALK_Z, BASE } from './layout.js';
import { modelParts, centerGeometry, loadTex } from './assets.js';
import { rng, fbm, smoothstep } from './util.js';

export const wind = { uTime: { value: 0 }, uWind: { value: 0.3 } };

function sway(mat, height, amp, flatNormals) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, wind);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
        #endif
        float hk = clamp(position.y / ${height.toFixed(2)}, 0.0, 1.2); hk *= hk;
        float ph = ip.x * 0.11 + ip.z * 0.17;
        float g = sin(uTime * (1.3 + uWind) + ph) + 0.5 * sin(uTime * 3.1 + ph * 2.0 + position.x * 1.7);
        transformed.x += (g + uWind * 1.2) * uWind * hk * ${amp.toFixed(3)};
        transformed.z += (g * 0.6 + uWind * 1.6) * uWind * hk * ${amp.toFixed(3)};
        transformed.y += sin(uTime * 5.0 + position.x * 3.0 + position.z * 2.0) * uWind * hk * ${(amp * 0.12).toFixed(3)};`);
    // cards are lit from their authored normals on both faces
    if (flatNormals) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  mat.customProgramCacheKey = () => `sway${height}_${amp}_${flatNormals}`;
  return mat;
}

const cardMat = (map, height, amp, color = 0xffffff) => sway(new THREE.MeshStandardMaterial({
  map, color, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.88, envMapIntensity: 0.9, alphaToCoverage: true,
}), height, amp, true);

/** Quad from `base` along `dir` (length L, width W); normals point away from `centre`. */
function card(base, dir, side, L, W, centre, out) {
  const d = dir.clone().multiplyScalar(L), s = side.clone().multiplyScalar(W / 2);
  const p = [base.clone().sub(s), base.clone().add(s), base.clone().add(d).add(s), base.clone().add(d).sub(s)];
  const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const i of [0, 1, 2, 0, 2, 3]) {
    out.pos.push(p[i].x, p[i].y, p[i].z); out.uv.push(...uv[i]);
    const n = p[i].clone().sub(centre).normalize(); n.y += 0.55; n.normalize();
    out.nor.push(n.x, n.y, n.z);
  }
}
function toGeo(o) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3));
  return g;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function pine(seed, far) {
  const r = rng(seed), H = 14;
  const trunk = new THREE.CylinderGeometry(0.05, 0.27, H * 0.96, far ? 5 : 10, far ? 1 : 6).translate(0, H * 0.48, 0);
  const uv = trunk.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 7);
  const o = { pos: [], uv: [], nor: [] };
  const n = far ? 22 : 92;
  const first = 0.34 + r() * 0.14;
  for (let i = 0; i < n; i++) {
    const t = (i + r() * 0.6) / n;
    const y = H * (first + (0.97 - first) * t);
    const a = i * 2.39996 + r() * 0.5;
    const len = (3.9 * (1 - t * t) + 0.7) * (0.75 + r() * 0.45);
    const pitch = -0.18 + t * 0.55 + (r() - 0.5) * 0.25;
    const dir = V(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch));
    const side = V(-Math.sin(a), (r() - 0.5) * 0.9, Math.cos(a)).normalize();
    card(V(0, y, 0), dir, side, len, len * (far ? 1.15 : 0.82), V(0, y - 1.2, 0), o);
    if (!far && i % 3 === 0) card(V(0, y, 0), dir, side.clone().applyAxisAngle(dir, 1.45), len * 0.85, len * 0.6, V(0, y - 1.2, 0), o);
  }
  for (let k = 0; k < 3; k++) { const a = k * 1.05; card(V(0, H * 0.9, 0), V(0, 1, 0), V(Math.cos(a), 0, Math.sin(a)), H * 0.12, H * 0.09, V(0, H * 0.85, 0), o); }
  return { wood: trunk, leaves: toGeo(o), height: H };
}

function oak(seed, far) {
  const r = rng(seed), H = 9;
  const wood = [new THREE.CylinderGeometry(0.2, 0.36, 3.4, far ? 6 : 10).translate(0, 1.7, 0)];
  const limbs = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + r(), end = V(Math.cos(a) * (1.6 + r() * 1.6), 4.6 + r() * 2.4, Math.sin(a) * (1.6 + r() * 1.6));
    limbs.push(end);
    if (far && i % 2) continue;
    const from = V(0, 2.6 + r() * 0.7, 0), dir = end.clone().sub(from);
    const g = new THREE.CylinderGeometry(0.05, 0.15, dir.length(), 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()));
    g.translate(...from.add(dir.multiplyScalar(0.5)).toArray());
    wood.push(g);
  }
  const o = { pos: [], uv: [], nor: [] };
  const centre = V(0, 5.6, 0), n = far ? 34 : 150;
  for (let i = 0; i < n; i++) {
    let p;
    if (i < n * 0.6) p = limbs[i % limbs.length].clone().add(V((r() - 0.5) * 2.4, (r() - 0.4) * 1.9, (r() - 0.5) * 2.4));
    else { const u = r() * 2 - 1, a = r() * 6.283, k = Math.cbrt(r()); p = V(Math.sqrt(1 - u * u) * Math.cos(a) * 3.8 * k, 6 + u * 2.7 * k, Math.sqrt(1 - u * u) * Math.sin(a) * 3.8 * k); }
    const size = (far ? 2.9 : 1.55) * (0.75 + r() * 0.5);
    const dir = V(r() - 0.5, (r() - 0.5) * 0.9, r() - 0.5).normalize();
    const side = dir.clone().cross(V(r() - 0.5, 1, r() - 0.5)).normalize();
    card(p.clone().addScaledVector(dir, -size / 2), dir, side, size, size, centre, o);
  }
  return { wood: mergeGeometries(wood), leaves: toGeo(o), height: H };
}

function inHouseZone(x, z) {
  return x > -36 && x < 228 && [-112, -141, -184, -215.5].some(c => Math.abs(z - c) < 11.5);
}
function free(x, z, road = 4.5, m = 4) {
  if (distToRoad(x, z) < road || isBuilt(x, z, m) || inHouseZone(x, z)) return false;
  if (LOTS.some(r => inRect(x, z, r, m * 0.5))) return false;
  if (Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < 40) return false;
  if (Math.hypot(x - 300, z + 150) < 13 || Math.hypot(x - HELIPAD.x, z - HELIPAD.z) < 32) return false;
  return true;
}

function instanced(geo, mat, list, shadow) {
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  list.forEach((t, i) => {
    q.setFromEuler(new THREE.Euler(t.lean || 0, t.ry, 0));
    m.compose(p.set(t.x, t.y, t.z), q, s.set(t.s, t.s * (t.sy || 1), t.s));
    mesh.setMatrixAt(i, m);
    if (t.tint !== undefined) mesh.setColorAt(i, c.setRGB(t.tint, t.tint * (t.warm || 1), t.tint * 0.95));
  });
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export async function buildVegetation(scene, assets, world, quality) {
  const bark = new THREE.MeshStandardMaterial({ map: assets.bark.map, normalMap: assets.bark.nor, roughness: 0.95 });
  sway(bark, 14, 0.05, false);
  const pineMat = cardMat(assets.foliage.pine, 14, 0.14, 0xd5dcc4);
  const oakMat = cardMat(assets.foliage.leaf, 9, 0.1, 0xcfd8bd);
  const species = [
    { near: pine(1, false), far: pine(1, true), mat: pineMat },
    { near: pine(2, false), far: pine(2, true), mat: pineMat },
    { near: oak(3, false), far: oak(3, true), mat: oakMat },
    { near: oak(4, false), far: oak(4, true), mat: oakMat },
  ];

  // ---- placement
  const r = rng(99), trees = [];
  const add = (x, z, kind, s) => trees.push({ x, y: heightAt(x, z) - 0.15, z, kind, s, ry: r() * 6.283, tint: 0.82 + r() * 0.3, warm: 0.94 + r() * 0.14, lean: (r() - 0.5) * 0.05 });
  // inland forest belt to the north and west
  for (let z = WORLD.z0; z < 200; z += 6.6) for (let x = WORLD.x0; x < 440; x += 6.6) {
    const px = x + (r() - 0.5) * 5.4, pz = z + (r() - 0.5) * 5.4;
    const north = smoothstep(-245, -300, pz), west = smoothstep(-505, -590, px) * smoothstep(130, 60, pz);
    const east = smoothstep(262, 300, px) * smoothstep(-225, -260, pz);
    let p = Math.max(north, west, east) * smoothstep(0.24, 0.5, fbm(px * 0.012, pz * 0.012));
    if (px > 330) p *= smoothstep(70, 120, shoreDist(px, pz));
    if (r() > p || shoreDist(px, pz) < 30 || !free(px, pz)) continue;
    const isPine = fbm(px * 0.007 + 5, pz * 0.007) + (r() - 0.5) * 0.3 > 0.42;
    add(px, pz, isPine ? r() * 2 | 0 : 2 + (r() * 2 | 0), 0.75 + r() * 0.55);
  }
  // scattered specimen trees: yards, road verges, base landscaping
  for (let i = 0; i < 4200; i++) {
    const x = -520 + r() * 900, z = -245 + r() * 440;
    if (shoreDist(x, z) < 22 || !free(x, z, 6, 6)) continue;
    if (x > BASE.x0 - 5 && x < BASE.x1 && z > BASE.z0 - 5 && !(x > -140 || z < -8)) continue;
    if (x > 330 && shoreDist(x, z) < 100) continue;
    if (fbm(x * 0.03, z * 0.03) < 0.47) continue;
    add(x, z, r() < 0.45 ? r() * 2 | 0 : 2 + (r() * 2 | 0), 0.55 + r() * 0.5);
  }
  for (const z of [-163, -235, -92, -70]) for (let x = -32; x < 225; x += 12.5) {
    const px = x + r() * 7, pz = z + (r() - 0.5) * 7;
    if (r() < 0.55 && distToRoad(px, pz) > 4.5) add(px, pz, 2 + (r() * 2 | 0), 0.5 + r() * 0.4);
  }
  // distant forest beyond the walkable map
  for (let z = WORLD.z0 - 700; z < 40; z += 13) for (let x = WORLD.x0 - 700; x < 430; x += 13) {
    if (x > WORLD.x0 && z > WORLD.z0) continue;
    const px = x + (r() - 0.5) * 10, pz = z + (r() - 0.5) * 10;
    if (fbm(px * 0.012, pz * 0.012) < 0.34 || shoreDist(px, pz) < 40 || distToRoad(px, pz) < 8) continue;
    add(px, pz, r() * 4 | 0, 1.1 + r() * 0.6);
  }
  for (const t of trees) if (distToRoad(t.x, t.z) < 40 && t.z > -260) world.addBox(t.x, t.z, 0.25 * t.s, 0.25 * t.s, 0, t.y, t.y + 3);

  // ---- cells with two levels of detail
  const CELL = 220, cells = new Map();
  for (const t of trees) {
    const k = `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(t);
  }
  const lods = [];
  // far trunks are bare four-sided stubs; one mesh each for all pines and all oaks
  const stubPine = new THREE.CylinderGeometry(0.06, 0.27, 9, 4, 1, true).translate(0, 4.5, 0);
  const stubOak = new THREE.CylinderGeometry(0.2, 0.36, 4.4, 4, 1, true).translate(0, 2.2, 0);
  for (const list of cells.values()) {
    const near = new THREE.Group(), far = new THREE.Group(), stubs = new THREE.Group();
    species.forEach((sp, kind) => {
      const sub = list.filter(t => t.kind === kind);
      if (sub.length) near.add(instanced(sp.near.wood, bark, sub, true), instanced(sp.near.leaves, sp.mat, sub, true));
    });
    for (const [first, stub] of [[0, stubPine], [2, stubOak]]) {
      const sub = list.filter(t => t.kind === first || t.kind === first + 1);
      if (!sub.length) continue;
      stubs.add(instanced(stub, bark, sub, false));
      far.add(instanced(species[first].far.leaves, species[first].mat, sub, true));
    }
    scene.add(stubs);
    scene.add(near, far);
    const cx = list.reduce((a, t) => a + t.x, 0) / list.length, cz = list.reduce((a, t) => a + t.z, 0) / list.length;
    lods.push({ near, far, stubs, cx, cz });
  }

  // ---- grass cards
  const tuft = (w, h) => {
    const o = { pos: [], uv: [], nor: [] };
    for (let i = 0; i < 3; i++) {
      const a = i * 1.047;
      // the reed card has its roots at v = 1
      card(V(0, h, 0), V(0, -1, 0), V(Math.cos(a), 0, Math.sin(a)), h, w, V(0, -30, 0), o);
    }
    return toGeo(o);
  };
  const reedMat = cardMat(assets.foliage.reed, 1.8, 0.16, 0xaaa982);
  const duneMat = cardMat(assets.foliage.reed, 0.9, 0.12, 0xc9c3a0);
  const lawnMat = cardMat(assets.foliage.reed, 0.42, 0.05, 0x86a552);
  const scatter = (count, sampler) => {
    const byCell = new Map(); let n = 0, tries = 0;
    while (n < count && tries++ < count * 30) {
      const t = sampler();
      if (!t) continue;
      const k = `${Math.floor(t.x / 90)},${Math.floor(t.z / 90)}`;
      if (!byCell.has(k)) byCell.set(k, []);
      byCell.get(k).push(t); n++;
    }
    return byCell;
  };
  const statics = [];
  const addStatic = (cellsMap, geo, mat, far) => {
    for (const list of cellsMap.values()) {
      const mesh = instanced(geo, mat, list, false);
      scene.add(mesh);
      statics.push({ mesh, cx: list[0].x, cz: list[0].z, far });
    }
  };
  const t0 = (x, z, s) => ({ x, y: heightAt(x, z) - 0.04, z, s, ry: r() * 6.283, tint: 0.55 + fbm(x * 0.06, z * 0.06) * 0.5 + r() * 0.3, warm: 0.84 + fbm(x * 0.03 + 7, z * 0.03) * 0.34 });
  addStatic(scatter(quality === 'low' ? 6000 : 16000, () => {
    const x = -860 + r() * 420, z = 40 + r() * 230;
    if (marshFactor(x, z) < 0.3 || fbm(x * 0.05, z * 0.05) < 0.46) return null;
    const t = t0(x, z, 0.3 + fbm(x * 0.11, z * 0.11) * r() * 1.8);
    return t.y > -0.35 ? t : null;
  }), tuft(1.3, 1.7), reedMat, 420);
  addStatic(scatter(quality === 'low' ? 8000 : 22000, () => {
    const z = -520 + r() * 800, x = 405 + r() * 70;
    const d = shoreDist(x, z);
    if (d < 20 + r() * 14 || d > 100 || fbm(x * 0.09, z * 0.09) < 0.5 || distToRoad(x, z) < 1.5 || isBuilt(x, z, 1)) return null;
    if (BEACH_WALK_Z.some(w => Math.abs(z - w) < 2)) return null;
    return t0(x, z, 0.35 + r() * r() * 1.3);
  }), tuft(1.0, 0.75), duneMat, 300);

  // ---- scanned shrubs, ferns and grass clumps
  const scanned = async (name, count, filter, sampler, scale, far, shadow, tint) => {
    const parts = await modelParts(name, filter);
    const lite = await modelParts(name, filter, parts.length * (name === 'shrub_02' ? 1800 : 500));
    parts.forEach((p, i) => { p.geometry = lite[i].geometry; });
    const per = Math.ceil(count / parts.length);
    for (const part of parts) {
      centerGeometry(part.geometry);
      const mat = part.material.clone();
      if (name.startsWith('grass')) {
        mat.alphaMap = await loadTex(`assets/models/${name}/alpha.png`);
        mat.alphaMap.flipY = false; mat.alphaTest = 0.4; mat.transparent = false;
      }
      if (mat.transparent) { mat.transparent = false; mat.alphaTest = 0.4; }
      mat.side = THREE.DoubleSide;
      if (tint) mat.color.set(tint);
      const h = (part.geometry.computeBoundingBox(), part.geometry.boundingBox.max.y);
      sway(mat, Math.max(h, 0.2), h * 0.05, false);
      for (const list of scatter(per, () => sampler()).values()) {
        for (const t of list) t.s *= scale;
        const mesh = instanced(part.geometry, mat, list, shadow);
        scene.add(mesh);
        statics.push({ mesh, cx: list[0].x, cz: list[0].z, far });
      }
    }
  };
  const nearRoads = () => {
    const x = -520 + r() * 920, z = -330 + r() * 530;
    if (!free(x, z, 2.5, 1.5) || shoreDist(x, z) < 8 || (x > BASE.x0 && x < BASE.x1 && z > 36)) return null;
    if (fbm(x * 0.04 + 9, z * 0.04) < 0.55) return null;
    return t0(x, z, 0.6 + r() * 0.7);
  };
  await scanned('shrub_02', quality === 'low' ? 150 : 320, null, nearRoads, 0.85, 170, false);
  await scanned('fern_02', 350, null, () => {
    const x = -600 + r() * 900, z = -420 + r() * 170;
    return free(x, z) ? t0(x, z, 0.6 + r() * 0.8) : null;
  }, 1, 140, false);
  await scanned('grass_medium_02', 600, null, () => {
    const x = -650 + r() * 1100, z = -260 + r() * 470;
    if (!free(x, z, 1.3, 0.6) || shoreDist(x, z) < 5) return null;
    return t0(x, z, 0.8 + r() * 0.9);
  }, 1.7, 110, false);
  await scanned('shrub_02', quality === 'low' ? 160 : 300, /_a|_c/, () => {
    const x = -110 + r() * 440, z = -20 + r() * 235;
    if (!free(x, z, 2.5, 2) || shoreDist(x, z) < 14 || fbm(x * 0.05 + 3, z * 0.05) < 0.6) return null;
    return t0(x, z, 0.4 + r() * 0.6);
  }, 1, 260, false);
  // foundation planting in front of houses and the headquarters
  const foundation = [];
  for (const [cz, dir] of [[-112, -1], [-141, 1], [-184, -1], [-215.5, 1]]) for (const x of [-23, 2, 27, 52, 77, 117, 142, 167, 192, 214])
    for (const off of [-4.4, -3.2, 3.2, 4.4]) if (r() < 0.6) foundation.push([x + off, cz + dir * 7.2]);
  for (let x = -167; x < -137; x += 1.6) if (Math.abs(x + 152) > 4.5) foundation.push([x, 160.4]);
  let fi = 0;
  await scanned('shrub_02', foundation.length, /_b|_d/, () => { const p = foundation[(fi++) % foundation.length]; return t0(p[0], p[1], 0.45 + r() * 0.2); }, 1, 200, true);

  // ---- grass carpet that follows the camera
  const PATCH = 9, RAD = quality === 'ultra' ? 7 : quality === 'high' ? 6 : quality === 'med' ? 4 : 3, PER = quality === 'ultra' ? 900 : quality === 'high' ? 800 : quality === 'med' ? 560 : 340;
  const tuftGeo = tuft(0.46, 0.22);
  const pool = new Map();
  const patch = (i, j) => {
    const rr = rng((i * 73856093) ^ (j * 19349663)), list = [];
    for (let k = 0; k < PER; k++) {
      const x = (i + rr()) * PATCH, z = (j + rr()) * PATCH;
      if (distToRoad(x, z) < 1.1 || isBuilt(x, z, 0.3) || inHouseZone(x, z) && rr() < 0.75) continue;
      const d = shoreDist(x, z);
      if (d < 9 + rr() * 8 || (x > 330 && d < 100) || marshFactor(x, z) > 0.4) continue;
      if (z < -270 && rr() < 0.7) continue;
      if (Math.hypot(x - HELIPAD.x, z - HELIPAD.z) < 17 || Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < 6) continue;
      const clump = fbm(x * 0.14, z * 0.14);
      list.push({ x, y: heightAt(x, z) - 0.03, z, s: 0.55 + clump * 0.9 + rr() * 0.25, ry: rr() * 6.283, tint: 0.75 + clump * 0.5, warm: 0.9 + rr() * 0.2 });
    }
    if (!list.length) return null;
    const mesh = instanced(tuftGeo, lawnMat, list, false);
    scene.add(mesh);
    return mesh;
  };

  const nearDist = quality === 'ultra' ? 340 : quality === 'high' ? 260 : quality === 'med' ? 150 : 100;
  return {
    treeCount: trees.length,
    carpet: () => [...pool.values()],
    update(camera, t, w) {
      wind.uTime.value = t; wind.uWind.value = w;
      const cx = camera.position.x, cz = camera.position.z;
      for (const l of lods) {
        const d = Math.hypot(l.cx - cx, l.cz - cz);
        l.near.visible = d < nearDist; l.far.visible = d >= nearDist;
        l.stubs.visible = l.far.visible && d < 420;
      }
      for (const s of statics) s.mesh.visible = Math.hypot(s.cx - cx, s.cz - cz, camera.position.y) < s.far;
      const ci = Math.floor(cx / PATCH), cj = Math.floor(cz / PATCH), high = camera.position.y > 45;
      let budget = 6;
      if (!high) for (let ring = 0; ring <= RAD && budget > 0; ring++)
        for (let i = -ring; i <= ring && budget > 0; i++) for (let j = -ring; j <= ring && budget > 0; j++) {
          const k = `${ci + i},${cj + j}`;
          if (!pool.has(k)) { pool.set(k, patch(ci + i, cj + j)); budget--; }
        }
      for (const [k, mesh] of pool) {
        const [i, j] = k.split(',').map(Number);
        const far = Math.max(Math.abs(i - ci), Math.abs(j - cj));
        if (mesh) mesh.visible = !high && far <= RAD;
        if (far > RAD + 3) { if (mesh) { scene.remove(mesh); mesh.dispose(); } pool.delete(k); }
      }
    },
  };
}
