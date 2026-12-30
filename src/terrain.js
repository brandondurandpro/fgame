import * as THREE from 'three';
import { WORLD, GROUND, PAVED, LOTS, inRect, heightAt, shoreDist, marshFactor, distToRoad, isBuilt, ROADS, BEACH_WALK_Z } from './layout.js';
import { loadPBR } from './assets.js';
import { Builder } from './builder.js';
import { fbm, smoothstep, clamp, distSeg } from './util.js';

const STEP = 2.5, CHUNK = 80; // cells per chunk

/** Ground: one chunked heightfield, four scanned materials blended by zone. */
export async function buildTerrain(scene) {
  const [grass, sand, litter, mud] = await Promise.all(['leafy_grass', 'coast_sand_01', 'forest_ground_04', 'brown_mud_03'].map(loadPBR));
  const nx = Math.round((WORLD.x1 - WORLD.x0) / STEP), nz = Math.round((WORLD.z1 - WORLD.z0) / STEP);
  const H = new Float32Array((nx + 1) * (nz + 1)), W = new Float32Array((nx + 1) * (nz + 1) * 3);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = WORLD.x0 + i * STEP, z = WORLD.z0 + j * STEP, k = j * (nx + 1) + i;
    H[k] = heightAt(x, z);
    if (distToRoad(x, z) < 1.2 && H[k] > 0.7) H[k] -= 0.14;
    for (const r of [...PAVED, LOTS[2]]) if (inRect(x, z, r, 0.5)) H[k] -= 0.3;
    const d = shoreDist(x, z), n = fbm(x * 0.03 + 11, z * 0.03);
    const ocean = smoothstep(330, 400, x);
    let sandW = Math.max(smoothstep(9 + n * 8, 3, d), ocean * smoothstep(96, 66, d + n * 24));
    let litterW = Math.max(smoothstep(-235, -290, z), smoothstep(-500, -600, x) * smoothstep(30, -30, z)) * (0.6 + 0.6 * n);
    let mudW = marshFactor(x, z);
    if (H[k] < -1.5) sandW = Math.max(sandW, 0.7);
    W[k * 3] = clamp(sandW, 0, 1); W[k * 3 + 1] = clamp(litterW, 0, 1); W[k * 3 + 2] = clamp(mudW, 0, 1);
  }

  const mat = new THREE.MeshStandardMaterial({ map: grass.map, normalMap: grass.nor, roughnessMap: grass.arm, roughness: 1 });
  const uniforms = {
    tSand: { value: sand.map }, tLitter: { value: litter.map }, tMud: { value: mud.map },
    tSandN: { value: sand.nor }, tLitterN: { value: litter.nor }, uWet: { value: 0 },
  };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 splat; varying vec3 vSplat; varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat; vW = (modelMatrix * vec4(position,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tSand, tLitter, tMud, tSandN, tLitterN; uniform float uWet;
        varying vec3 vSplat; varying vec3 vW;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        // two rotated scales of one texture hide the repetition
        vec3 tile(sampler2D t, vec2 p, float s, float m){
          vec3 a = texture2D(t, p / s).rgb;
          vec3 b = texture2D(t, mat2(0.8,0.6,-0.6,0.8) * p / (s * 4.3)).rgb;
          return mix(a, b, 0.25 + 0.35 * m);
        }`)
      .replace('#include <map_fragment>', `
        vec2 p = vW.xz;
        float n1 = vn(p * 0.11), n2 = vn(p * 0.021), n3 = vn(p * 0.55);
        vec3 col = tile(map, p, 3.2, n1) * mix(vec3(0.44,0.68,0.32), vec3(0.72,0.86,0.48), n2) * (0.85 + 0.3 * n1);
        col = mix(col, col * vec3(1.3,1.12,0.8), 0.6 * smoothstep(0.6, 0.9, vn(p*0.047+7.0)));   // dry patches
        col *= 0.86 + 0.28 * smoothstep(0.25, 0.75, vn(p * 0.063 + 3.0));
        col = mix(col, col * vec3(0.72, 0.8, 0.62), smoothstep(0.55, 0.75, vn(p * 0.19 + 9.0)));   // clover and weeds
        col *= 0.95 + 0.1 * step(0.5, fract(dot(p, vec2(0.0, 0.42)))) * step(-240.0, p.y) * step(p.x, 300.0); // mowing stripes
        vec3 w = clamp(vSplat + (n3 - 0.5) * 0.45 * step(vec3(0.02), vSplat) * step(vSplat, vec3(0.98)), 0.0, 1.0);
        col = mix(col, tile(tLitter, p, 3.0, n1) * 0.95, w.y);
        col = mix(col, tile(tMud, p, 3.5, n1) * 0.8, w.z);
        vec3 sc = tile(tSand, p, 2.6, n1) * mix(vec3(1.12,1.05,0.93), vec3(1.28,1.2,1.05), n2);
        // wrack line and scattered shell grit
        float wrack = smoothstep(0.16, 0.0, abs(vW.y - 0.85 - (vn(p * 0.07) - 0.5) * 0.45)) * smoothstep(0.45, 0.8, vn(p * 1.7));
        sc *= 1.0 - 0.45 * wrack;
        sc = mix(sc, vec3(0.75, 0.7, 0.62), step(0.93, vn(p * 9.0)) * 0.5);
        sc *= 0.94 + 0.12 * sin(dot(p, vec2(0.9, 0.3)) * 7.0 + vn(p * 0.6) * 9.0) * vn(p * 0.13);
        col = mix(col, sc, w.x);
        float wet = smoothstep(0.55, 0.06, vW.y + (n1 - 0.5) * 0.25);
        col *= 1.0 - 0.45 * max(wet, uWet * 0.55);
        diffuseColor.rgb *= col;`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness * texture2D(roughnessMap, vW.xz / 3.2).g;
        roughnessFactor = mix(roughnessFactor, 0.95, w.x);
        roughnessFactor = mix(roughnessFactor, 0.22, max(wet * 0.85, uWet * (0.35 + 0.5 * smoothstep(0.5, 0.75, vn(p*0.23)))));`)
      .replace('#include <normal_fragment_maps>', `
        vec3 tn = texture2D(normalMap, vW.xz / 3.2).xyz * 2.0 - 1.0;
        tn = mix(tn, texture2D(tSandN, vW.xz / 2.6).xyz * 2.0 - 1.0, w.x);
        tn = mix(tn, texture2D(tLitterN, vW.xz / 3.0).xyz * 2.0 - 1.0, max(w.y, w.z));
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        wn = normalize(wn + vec3(tn.x, 0.0, -tn.y) * 0.9);
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);`);
  };

  const group = new THREE.Group();
  for (let cz = 0; cz < nz; cz += CHUNK) for (let cx = 0; cx < nx; cx += CHUNK) {
    const w = Math.min(CHUNK, nx - cx), h = Math.min(CHUNK, nz - cz);
    const pos = new Float32Array((w + 1) * (h + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array((w + 1) * (h + 1) * 2), sp = new Float32Array(pos.length);
    const at = (i, j) => H[clamp(j, 0, nz) * (nx + 1) + clamp(i, 0, nx)];
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
      const k = j * (w + 1) + i, I = cx + i, J = cz + j, x = WORLD.x0 + I * STEP, z = WORLD.z0 + J * STEP;
      pos.set([x, at(I, J), z], k * 3);
      const n = new THREE.Vector3(at(I - 1, J) - at(I + 1, J), 2 * STEP, at(I, J - 1) - at(I, J + 1)).normalize();
      nor.set([n.x, n.y, n.z], k * 3);
      uv.set([x / 3.2, z / 3.2], k * 2);
      sp.set(W.subarray((J * (nx + 1) + I) * 3, (J * (nx + 1) + I) * 3 + 3), k * 3);
    }
    const idx = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const a = j * (w + 1) + i, b = a + 1, c = a + w + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('splat', new THREE.BufferAttribute(sp, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true; mesh.castShadow = false;
    group.add(mesh);
  }
  // coarse land continuing to the horizon north and west of the detailed area
  const skirt = (x0, x1, z0, z1, step) => {
    const w = Math.round((x1 - x0) / step), h = Math.round((z1 - z0) / step);
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, w, h).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position, sp = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), edge = x >= WORLD.x0 - 1 && z >= WORLD.z0 - 1;
      p.setY(i, heightAt(x, z) - (edge ? 0.1 : 0));
      sp[i * 3] = smoothstep(14, 3, shoreDist(x, z));
      sp[i * 3 + 1] = z < -250 ? 0.75 : 0;
    }
    g.setAttribute('splat', new THREE.BufferAttribute(sp, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true;
    group.add(mesh);
  };
  skirt(-3900, WORLD.x0, WORLD.z0, 320, 20);
  skirt(-3900, 482, -4000, WORLD.z0, 40);
  scene.add(group);

  // Sea-bed / ground elevation sampled by the ocean shader for depth, foam and wave damping.
  const size = 512, data = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    data[j * size + i] = heightAt(WORLD.x0 + (i + 0.5) / size * (WORLD.x1 - WORLD.x0), WORLD.z0 + (j + 0.5) / size * (WORLD.z1 - WORLD.z0));
  }
  const heightTex = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.FloatType);
  heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter;
  // half-float filtering is universally available
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  heightTex.image.data = half; heightTex.type = THREE.HalfFloatType; heightTex.needsUpdate = true;

  return { uniforms, heightTex };
}

/** Roads conform to the terrain; markings are separate ribbons with gaps at junctions. */
export function buildRoads(scene, M, world) {
  const b = new Builder(M, world);

  const ribbon = (mat, a, c, offset, width, lift, dash = 0) => {
    const dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, px = -uz, pz = ux;
    const n = Math.max(1, Math.ceil(len / 1.5));
    const pos = [];
    const pt = (s, o) => {
      const x = a[0] + ux * s + px * o, z = a[1] + uz * s + pz * o;
      return [x, Math.max(heightAt(x, z), 0.6) + lift, z];
    };
    for (let i = 0; i < n; i++) {
      const s0 = len * i / n, s1 = len * (i + 1) / n;
      if (dash && ((s0 % (dash * 3)) >= dash)) continue;
      const p0 = pt(s0, offset - width / 2), p1 = pt(s0, offset + width / 2), p2 = pt(s1, offset - width / 2), p3 = pt(s1, offset + width / 2);
      pos.push(...p0, ...p1, ...p2, ...p1, ...p3, ...p2);
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(mat, g);
  };
  const crossesOther = (r, x, z) => ROADS.some(o => o !== r && o.pts.some((p, i) => i < o.pts.length - 1 && distSeg(x, z, p, o.pts[i + 1]) < o.w / 2 + 1.5));
  const marking = (r, a, c, offset, width, mat, dash = 0) => {
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]), step = 3;
    for (let s = 0; s < len; s += step) {
      if (dash && Math.floor(s / step) % 3 !== 0) continue;
      const e = Math.min(len, s + step), m = (s + e) / 2 / len;
      if (crossesOther(r, a[0] + (c[0] - a[0]) * m, a[1] + (c[1] - a[1]) * m)) continue;
      const at = t => [a[0] + (c[0] - a[0]) * t / len, a[1] + (c[1] - a[1]) * t / len];
      ribbon(mat, at(s), at(e), offset, width, 0.085);
    }
  };

  ROADS.forEach((r, ri) => {
    const lift = 0.05 + ri * 0.002;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], c = r.pts[i + 1];
      ribbon('asphalt', a, c, 0, r.w, lift);
      ribbon('gravel', a, c, r.w / 2 + 0.5, 1.0, 0.025);
      ribbon('gravel', a, c, -r.w / 2 - 0.5, 1.0, 0.025);
      if (r.line === 'double') { marking(r, a, c, 0.14, 0.11, 'markYellow'); marking(r, a, c, -0.14, 0.11, 'markYellow'); }
      if (r.line === 'dash') marking(r, a, c, 0, 0.12, 'markYellow', 1);
      if (r.line !== 'none') { marking(r, a, c, r.w / 2 - 0.3, 0.12, 'markWhite'); marking(r, a, c, -r.w / 2 + 0.3, 0.12, 'markWhite'); }
    }
    // round the joints
    for (let i = 1; i < r.pts.length - 1; i++) {
      const [x, z] = r.pts[i];
      b.add('asphalt', new THREE.CircleGeometry(r.w / 2, 20).rotateX(-Math.PI / 2), x, heightAt(x, z) + lift - 0.001, z);
    }
    // sidewalks in the residential streets
    if (r.town) {
      const [a, c] = [r.pts[0], r.pts[r.pts.length - 1]];
      const dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz);
      for (const side of [-1, 1]) {
        for (let s = 0; s < len; s += 1.5) {
          const x = a[0] + dx * (s + 0.75) / len - dz / len * side * (r.w / 2 + 2);
          const z = a[1] + dz * (s + 0.75) / len + dx / len * side * (r.w / 2 + 2);
          if (distToRoad(x, z) < 1.1) continue;
          b.box('pavement', dz ? 1.6 : 1.47, 0.12, dz ? 1.47 : 1.6, x, GROUND + 0.02, z);
        }
      }
    }
  });

  // Paved yards: apron, parking lots.
  const slab = (x0, x1, z0, z1, mat, y = GROUND + 0.04) => {
    b.box(mat, x1 - x0, 0.3, z1 - z0, (x0 + x1) / 2, y - 0.15, (z0 + z1) / 2);
    b.floor(x1 - x0, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2);
  };
  slab(-445, -226, 50, 186, 'pavement');
  slab(-240, -203, 40, 60, 'pavement', GROUND + 0.035);
  slab(-194, -140, -28, 30, 'asphalt', GROUND + 0.03);
  slab(70, 150, 150, 205, 'asphalt', GROUND + 0.03);
  slab(98, 192, 26, 118, 'gravel', GROUND + 0.02);
  b.box('asphalt', 36, 0.06, 7, 80, GROUND + 0.04, 72);
  slab(388, 424, -34, 2, 'asphalt', heightAt(405, -16) + 0.05);
  const stalls = (x0, z0, count, len, y) => {
    for (let i = 0; i <= count; i++) b.box('markWhite', 0.12, 0.01, len, x0 + i * 2.8, y, z0 + len / 2);
  };
  stalls(-191, -26, 17, 5.5, GROUND + 0.04); stalls(-191, -2, 17, 5.5, GROUND + 0.04); stalls(-191, 22, 17, 5.5, GROUND + 0.04);
  stalls(74, 152, 25, 5.5, GROUND + 0.04); stalls(74, 180, 25, 5.5, GROUND + 0.04);
  // apron markings
  for (let x = -430; x <= -250; x += 45) b.box('markYellow', 0.18, 0.01, 110, x, GROUND + 0.05, 108);
  b.box('markYellow', 210, 0.01, 0.18, -336, GROUND + 0.05, 56);
  b.box('markRed', 219, 0.01, 0.3, -335.5, GROUND + 0.051, 184);

  // Wooden boardwalks over the dunes.
  for (const z of BEACH_WALK_Z) {
    for (let x = 414; x < 470; x += 2) {
      if (heightAt(x, z) < 0.5) break;
      let y = GROUND;
      for (let k = -1; k <= 1; k++) y = Math.max(heightAt(x + k, z - 1), heightAt(x + k, z + 1), heightAt(x + k, z));
      y += 0.3;
      b.slab('deck', 2.05, 0.1, 2.4, x, y, z);
      for (const s of [-1.15, 1.15]) {
        b.cyl('planks', 0.08, 0.08, 2.2, x, y - 0.2, z + s, 8);
        b.box('planks', 2.05, 0.08, 0.09, x, y + 0.82, z + s);
      }
    }
  }
  b.build(scene, { cast: true });
}
