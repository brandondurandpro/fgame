// The rescue swimmer: a seamless dry-suited body generated on the animation skeleton, plus rigid gear.
// Everything is authored in the source mesh's bind space: centimetres, x = the figure's side, z = up.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { textTex } from './assets.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }

/** Tapered capsule a→b; `sq` flattens it front-to-back. */
function capsule(a, b, r0, r1, bone, sq = 1) {
  const ab = b.clone().sub(a), l2 = ab.lengthSq() || 1, pad = Math.max(r0, r1) + 4;
  return {
    bone, a, b, r0, r1,
    min: a.clone().min(b).subScalar(pad), max: a.clone().max(b).addScalar(pad),
    d(x, y, z) {
      const px = x - a.x, py = y - a.y, pz = z - a.z;
      let t = (px * ab.x + py * ab.y + pz * ab.z) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - ab.x * t, dy = (py - ab.y * t) / sq, dz = pz - ab.z * t;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - (r0 + (r1 - r0) * t);
    },
  };
}

/** Surface nets: one vertex per cell crossed by the surface, quads across sign-changing edges. */
function surfaceNets(prims, cell, blend) {
  const min = V(1e9, 1e9, 1e9), max = V(-1e9, -1e9, -1e9);
  for (const p of prims) { min.min(p.min); max.max(p.max); }
  const nx = Math.ceil((max.x - min.x) / cell) + 1, ny = Math.ceil((max.y - min.y) / cell) + 1, nz = Math.ceil((max.z - min.z) / cell) + 1;
  const F = new Float32Array(nx * ny * nz).fill(20);
  for (const p of prims) {
    const lo = p.min.clone().sub(min).divideScalar(cell).floor(), hi = p.max.clone().sub(min).divideScalar(cell).ceil();
    for (let k = Math.max(0, lo.z); k <= Math.min(nz - 1, hi.z); k++)
      for (let j = Math.max(0, lo.y); j <= Math.min(ny - 1, hi.y); j++)
        for (let i = Math.max(0, lo.x); i <= Math.min(nx - 1, hi.x); i++) {
          const n = (k * ny + j) * nx + i;
          F[n] = smin(F[n], p.d(min.x + i * cell, min.y + j * cell, min.z + k * cell), blend);
        }
  }
  const pos = [], idx = [], vid = new Int32Array(nx * ny * nz).fill(-1);
  const at = (i, j, k) => F[(k * ny + j) * nx + i];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [];
    let mask = 0;
    for (let n = 0; n < 8; n++) { c[n] = at(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2)); if (c[n] < 0) mask |= 1 << n; }
    if (!mask || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, count = 0;
    for (const [a, b] of edges) {
      if ((c[a] < 0) === (c[b] < 0)) continue;
      const t = c[a] / (c[a] - c[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      count++;
    }
    vid[(k * ny + j) * nx + i] = pos.length / 3;
    pos.push(min.x + (i + sx / count) * cell, min.y + (j + sy / count) * cell, min.z + (k + sz / count) * cell);
  }
  const v = (i, j, k) => vid[(k * ny + j) * nx + i];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = at(i, j, k) < 0;
    if (s !== (at(i + 1, j, k) < 0)) quad(v(i, j - 1, k - 1), v(i, j, k - 1), v(i, j, k), v(i, j - 1, k), !s);
    if (s !== (at(i, j + 1, k) < 0)) quad(v(i - 1, j, k - 1), v(i - 1, j, k), v(i, j, k), v(i, j, k - 1), !s);
    if (s !== (at(i, j, k + 1) < 0)) quad(v(i - 1, j - 1, k), v(i, j - 1, k), v(i, j, k), v(i - 1, j, k), !s);
  }
  return { pos, idx };
}

export function buildRescuer(model) {
  let source = null;
  model.traverse(o => { if (o.isSkinnedMesh && !/visor/i.test(o.name)) source = o; });
  const old = []; model.traverse(o => { if (o.isSkinnedMesh) old.push(o); });
  const skel = source.skeleton, bindInv = source.bindMatrix.clone().invert();
  const index = name => skel.bones.findIndex(b => b.name === 'mixamorig' + name);
  const P = name => new THREE.Vector3().setFromMatrixPosition(bindInv.clone().multiply(skel.boneInverses[index(name)].clone().invert()));

  const fwd = Math.sign(P('LeftToeBase').y - P('LeftFoot').y) || 1;     // which way the figure faces
  const F = (p, d) => p.clone().add(V(0, fwd * d, 0));
  const up = (p, d) => p.clone().add(V(0, 0, d));

  // ---------------------------------------------------------------- body
  const hips = P('Hips'), spine = P('Spine'), chest = P('Spine2'), neck = P('Neck'), head = P('Head');
  const body = [
    capsule(up(hips, -3), up(hips, 5), 13.5, 13, index('Hips'), 0.82),
    capsule(up(hips, 4), P('Spine1'), 13, 13.5, index('Spine'), 0.8),
    capsule(P('Spine1'), up(chest, 8), 14.5, 16, index('Spine2'), 0.74),
    capsule(up(chest, 6), up(neck, -4), 15, 9, index('Spine2'), 0.72),
    capsule(neck, up(head, 2), 6.4, 6, index('Neck')),
  ];
  const hands = [], limbs = [];
  for (const s of ['Left', 'Right']) {
    const sh = P(s + 'Arm'), el = P(s + 'ForeArm'), wr = P(s + 'Hand'), th = P(s + 'UpLeg'), kn = P(s + 'Leg'), an = P(s + 'Foot'), toe = P(s + 'ToeBase');
    const side = Math.sign(sh.x);
    limbs.push(
      capsule(up(chest, 9).add(V(side * 8, 0, 0)), sh, 10, 7.6, index(s + 'Shoulder'), 0.85),
      capsule(sh, el, 7, 5.2, index(s + 'Arm')),
      capsule(sh.clone().lerp(el, 0.25), sh.clone().lerp(el, 0.6), 6.9, 6.1, index(s + 'Arm')),
      capsule(el, wr, 5.3, 3.6, index(s + 'ForeArm')),
      capsule(th.clone().add(V(0, 0, 2)), kn, 9.6, 6.4, index(s + 'UpLeg'), 0.95),
      capsule(kn, an, 6.3, 4.6, index(s + 'Leg')),
      capsule(kn.clone().lerp(an, 0.15), kn.clone().lerp(an, 0.45), 6.6, 5.8, index(s + 'Leg')),
      // boots
      capsule(up(an, 7), up(an, -1), 6, 6.2, index(s + 'Leg')),
      capsule(V(an.x, an.y - fwd * 3, 5.5), V(toe.x, toe.y, 4.6), 6.2, 5.4, index(s + 'Foot')),
      capsule(V(toe.x, toe.y - fwd * 1, 4.6), V(toe.x, toe.y + fwd * 6, 4), 5.4, 4.2, index(s + 'ToeBase')),
    );
    hands.push(capsule(wr.clone().lerp(el, 0.12), wr, 3.9, 3.5, index(s + 'ForeArm')));
    hands.push(capsule(wr, P(s + 'HandMiddle1'), 3.6, 3.4, index(s + 'Hand'), 0.55));
    for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
      // the source skeleton has two or three joints per finger; extend the last segment as the tip
      const chain = [1, 2, 3].filter(k => index(s + 'Hand' + f + k) >= 0);
      if (!chain.length) continue;
      const pts = chain.map(k => P(s + 'Hand' + f + k));
      const last = pts[pts.length - 1], prev = pts.length > 1 ? pts[pts.length - 2] : wr;
      pts.push(last.clone().add(last.clone().sub(prev).setLength(pts.length > 2 ? 2.2 : 3.6)));
      const r = f === 'Thumb' ? 1.45 : 1.2;
      hands.push(capsule(wr.clone().lerp(pts[0], 0.5), pts[0], 2.2, 1.6, index(s + 'Hand'), 0.8));
      for (let k = 0; k < pts.length - 1; k++) hands.push(capsule(pts[k], pts[k + 1], r, r - 0.25, index(s + 'Hand' + f + chain[Math.min(k, chain.length - 1)])));
    }
  }
  const hi = index('Head');
  const skull = up(head, 9);
  const headPrims = [
    capsule(F(skull, -1), F(up(skull, 2.5), -0.5), 9.2, 9, hi, 1.08),
    capsule(F(up(head, 4), 2.6), F(up(head, 9), 1.5), 5.4, 7.4, hi),
    capsule(F(up(head, 2), 6), F(up(head, 2), 6.4), 2.6, 2.6, hi),                  // chin
    capsule(F(up(head, 9), 9), F(up(head, 6.2), 10.6), 0.8, 1.25, hi),              // nose
    capsule(F(up(head, 10.4), 7.8).add(V(-3.6, 0, 0)), F(up(head, 10.4), 7.8).add(V(3.6, 0, 0)), 1.4, 1.4, hi), // brow
  ];
  body.push(...limbs);

  const skinColor = new THREE.Color(0xb98266), lip = new THREE.Color(0x8a4f45), orange = new THREE.Color(0xd9480c), black = new THREE.Color(0x121315),
    silver = new THREE.Color(0xc9ced2), navy = new THREE.Color(0x151c2b);
  const wristX = Math.abs(P('LeftHand').x), elbowX = Math.abs(P('LeftForeArm').x), shoulderX = Math.abs(P('LeftArm').x), knee = P('LeftLeg'), ankle = P('LeftFoot');

  const paint = {
    body(x, y, z) {
      const ax = Math.abs(x), front = (y - hips.y) * fwd > 0;
      if (z < ankle.z + 9 && ax < 45) return black;                                   // boots
      if (ax < 45 && Math.abs(z - knee.z - 1) < 8 && front) return black;             // knee reinforcement
      if (ax < 45 && Math.abs(z - knee.z + 17) < 1.8) return silver;                  // shin band
      if (z > hips.z + 1 && z < hips.z + 7 && ax < 30) return black;                  // belt
      if (ax > shoulderX - 3 && ax < shoulderX + 6 && z > chest.z) return black;      // shoulder patch
      if (Math.abs(ax - (shoulderX + elbowX) / 2 - 3) < 1.8) return silver;           // arm band
      if (Math.abs(ax - elbowX) < 5 && !front) return black;                          // elbow patch
      if (ax > wristX - 4 && ax < wristX) return navy;                                // wrist seal
      if (z > neck.z - 1 && ax < 12) return black;                                    // neck seal
      if (Math.abs(x) < 0.7 && z > hips.z + 7 && front) return navy;                  // zip
      return orange;
    },
    hands: (x) => Math.abs(x) > wristX - 3 ? black : navy,
    head(x, y, z) {
      const dz = z - head.z, df = (y - head.y) * fwd;
      const face = df > 3.2 && (x / 6.6) ** 2 + ((dz - 7.6) / 7.6) ** 2 < 1;
      if (!face) return black;                                                        // neoprene hood
      if (Math.abs(dz - 4.1) < 0.8 && Math.abs(x) < 2.3 && df > 7) return lip;
      if (dz < 5 && Math.abs(x) < 5.5) return skinColor.clone().multiplyScalar(0.85); // stubble shade
      return skinColor;
    },
  };

  function skinned(prims, cell, blend, colour, rough) {
    const { pos, idx } = surfaceNets(prims, cell, blend);
    const n = pos.length / 3, col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      const c = colour(x, y, z); col.set([c.r, c.g, c.b], i * 3);
      // bone weights fall off with distance from each primitive's surface
      const best = new Map(); let dmin = 1e9;
      const near = [];
      for (const p of prims) {
        if (x < p.min.x - 4 || x > p.max.x + 4 || y < p.min.y - 4 || y > p.max.y + 4 || z < p.min.z - 4 || z > p.max.z + 4) continue;
        const d = p.d(x, y, z); near.push([p.bone, d]); if (d < dmin) dmin = d;
      }
      for (const [bone, d] of near) { const w = Math.exp(-(d - dmin) / (cell * 1.5)); if (w > (best.get(bone) || 0)) best.set(bone, w); }
      const top = [...best].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, t) => s + t[1], 0) || 1;
      top.forEach(([bone, w], k) => { si[i * 4 + k] = bone; sw[i * 4 + k] = w / sum; });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(idx); g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 });
    // fabric creases and weave as a bump computed from bind-space noise
    mat.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vBind;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
        float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x), f.y),
                     mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x), f.y), f.z); }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float hgt = n3(vBind * vec3(0.13, 0.13, 0.32)) * 0.9 + n3(vBind * 0.55) * 0.22 + n3(vBind * 3.0) * 0.03;
          hgt *= ${rough > 0.6 ? '0.011' : '0.002'};
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2));
        }`);
    };
    mat.customProgramCacheKey = () => 'suit' + rough;
    const mesh = new THREE.SkinnedMesh(g, mat);
    mesh.position.copy(source.position); mesh.quaternion.copy(source.quaternion); mesh.scale.copy(source.scale);
    source.parent.add(mesh);
    mesh.bind(skel, source.bindMatrix);
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    return mesh;
  }
  skinned(body, 1.25, 4.5, paint.body, 0.68);
  skinned(hands, 0.45, 1.0, paint.hands, 0.55);
  skinned(headPrims, 0.55, 2.0, paint.head, 0.55);
  for (const o of old) o.parent.remove(o);

  // ---------------------------------------------------------------- rigid gear
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
  const M = {
    black: std(0x141517), orange: std(0xc93f08, { roughness: 0.7 }), yellow: std(0xe6b20c, { roughness: 0.28 }), silver: std(0xd5dade, { roughness: 0.3, metalness: 0.6 }),
    steel: std(0x777d83, { roughness: 0.35, metalness: 0.85 }), glass: std(0x0d1a22, { roughness: 0.03, metalness: 0.9 }), white: std(0xe8e8e2),
    red: std(0xa51d12), eye: std(0xe9e4dc, { roughness: 0.2 }), iris: std(0x2b1d12, { roughness: 0.15 }),
  };
  function gear(bone, geo, mat, pos, rot = null, scale = null) {
    const i = index(bone);
    const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(rot || new THREE.Euler()), scale || V(1, 1, 1));
    const g = geo.clone().applyMatrix4(m).applyMatrix4(skel.boneInverses[i].clone().multiply(source.bindMatrix));
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    skel.bones[i].add(mesh);
    return mesh;
  }
  const rb = (w, d, h, r = 1.5) => new RoundedBoxGeometry(w, d, h, 3, r);
  const sphere = (r, seg = 24) => new THREE.SphereGeometry(r, seg, seg * 0.7 | 0);
  const tube = (pts, r, seg = 48) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 8);

  // eyes and brows
  for (const s of [-1, 1]) {
    gear('Head', sphere(1.15, 14), M.eye, F(up(head, 8.6), 7.9).add(V(s * 2.9, 0, 0)));
    gear('Head', sphere(0.55, 10), M.iris, F(up(head, 8.6), 9.0).add(V(s * 2.9, 0, 0)));
    gear('Head', rb(3.6, 0.8, 0.55, 0.25), M.black, F(up(head, 10.5), 9.1).add(V(s * 3, 0, 0)), new THREE.Euler(0, s * 0.12, 0));
  }
  // helmet: shell, rim, ear cups, chin strap, reflective tape, strobe
  const dome = new THREE.SphereGeometry(11.6, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(Math.PI / 2);
  gear('Head', dome, M.yellow, F(up(skull, 3.2), -0.8), new THREE.Euler(fwd * -0.12, 0, 0), V(1, 1.1, 1));
  gear('Head', new THREE.TorusGeometry(11.5, 0.7, 10, 48), M.black, F(up(skull, 3.2), -0.8), new THREE.Euler(fwd * -0.12, 0, 0), V(1, 1.1, 1));
  gear('Head', new THREE.CylinderGeometry(11.66, 11.66, 1.3, 40, 1, true).rotateX(Math.PI / 2), M.silver, F(up(skull, 5.6), -0.85), new THREE.Euler(fwd * -0.12, 0, 0), V(0.975, 1.072, 1));
  for (const s of [-1, 1]) {
    gear('Head', new THREE.CylinderGeometry(3.6, 3.9, 2.4, 24).rotateZ(Math.PI / 2), M.yellow, F(up(head, 8), -0.5).add(V(s * 9.8, 0, 0)));
    gear('Head', tube([F(up(head, 7), 0.5).add(V(s * 9.4, 0, 0)), F(up(head, 2.5), 4).add(V(s * 6.8, 0, 0)), F(up(head, -0.4), 7.4).add(V(s * 1.2, 0, 0))], 0.45, 20), M.black, V(0, 0, 0));
  }
  gear('Head', rb(3.2, 4, 2.4, 0.8), M.white, F(up(skull, 14.6), -2));
  // dive mask pushed up on the helmet, snorkel along the side
  for (const s of [-1, 1]) gear('Head', rb(6.6, 2.2, 4.6, 1.6), M.glass, F(up(skull, 8.2), 9.9).add(V(s * 3.5, 0, 0)), new THREE.Euler(fwd * 0.55, 0, 0));
  gear('Head', rb(15.2, 1.4, 5.8, 1.4), M.black, F(up(skull, 8.0), 9.2), new THREE.Euler(fwd * 0.55, 0, 0));
  gear('Head', tube([F(up(head, 2), 6).add(V(10, 0, 0)), F(up(head, 10), 2).add(V(12.3, 0, 0)), F(up(head, 24), -3).add(V(10.5, 0, 0))], 1.0, 30), M.black, V(0, 0, 0));
  gear('Head', new THREE.CylinderGeometry(1.15, 1.15, 3.4, 14).rotateX(Math.PI / 2), M.orange, F(up(head, 25), -3.2).add(V(10.3, 0, 0)));

  // inflatable rescue vest and harness
  const c = up(chest, 1);
  for (const s of [-1, 1]) {
    gear('Spine2', rb(10.5, 5.5, 21, 2.6), M.orange, F(c, 11.5).add(V(s * 7.2, 0, 0)), new THREE.Euler(fwd * 0.06, 0, s * fwd * -0.18));
    gear('Spine2', rb(8, 3.2, 7, 1.2), M.black, F(c, 14.6).add(V(s * 7.4, 0, -7)));
    gear('Spine2', rb(7, 0.5, 2, 0.2), M.silver, F(c, 14.5).add(V(s * 7.2, 0, 6)));
    gear('Spine2', tube([F(up(chest, -14), 12).add(V(s * 7.5, 0, 0)), F(up(chest, 9), 12.8).add(V(s * 8, 0, 0)), F(up(neck, -2), 4).add(V(s * 9, 0, 0)), F(up(neck, -4), -8).add(V(s * 9, 0, 0)), F(up(chest, -10), -12.6).add(V(s * 6, 0, 0))], 1.5), M.black, V(0, 0, 0));
    gear('Spine2', new THREE.TorusGeometry(1.9, 0.45, 8, 18).rotateX(Math.PI / 2), M.steel, F(up(chest, 9), 14.6).add(V(s * 8, 0, 0)));
  }
  gear('Spine2', rb(27, 7, 29, 3), M.orange, F(c, -11.5));
  gear('Spine2', rb(20, 4, 14, 1.6), M.black, F(up(c, -6), -15.4));
  gear('Spine2', rb(22, 0.5, 2.2, 0.2), M.silver, F(up(c, 12), -15.1));
  for (const s of [-1, 1]) gear('Spine2', new THREE.CylinderGeometry(2.6, 2.6, 12, 18).rotateZ(Math.PI / 2), M.black, F(up(c, -14), -13.8).add(V(s * 6.5, 0, 0)));
  const label = new THREE.MeshStandardMaterial({ map: textTex(['U.S. COAST GUARD', 'RESCUE SWIMMER'], { w: 512, h: 192, size: 60, bg: null, fg: '#f4f6f7' }), transparent: true, alphaTest: 0.25, roughness: 0.4, side: THREE.DoubleSide });
  const plane = new THREE.PlaneGeometry(23, 8.6);
  plane.rotateX(Math.PI / 2); if (fwd < 0) plane.rotateZ(Math.PI);
  gear('Spine2', plane, label, F(up(c, 5), -15.25));
  // radio, antenna, strobe
  gear('Spine2', rb(5, 3.4, 11, 1), M.black, F(up(c, 4), 16).add(V(8.5, 0, 0)));
  gear('Spine2', new THREE.CylinderGeometry(0.45, 0.6, 9, 8).rotateX(Math.PI / 2), M.black, F(up(c, 13.5), 16).add(V(9.8, 0, 0)));
  gear('Spine2', new THREE.CylinderGeometry(2, 2.3, 4.4, 16).rotateX(Math.PI / 2), M.white, F(up(c, 13), 12.5).add(V(-9, 0, 0)));
  // waist belt with pouches, knife on the calf, boot soles
  gear('Hips', new THREE.TorusGeometry(14, 1.9, 10, 48), M.black, up(hips, 4), null, V(1, 0.84, 1));
  gear('Hips', rb(6, 3, 4, 0.8), M.steel, F(up(hips, 4), 13));
  for (const s of [-1, 1]) {
    gear('Hips', rb(8, 5, 10, 1.6), M.black, F(up(hips, 0), -10.5).add(V(s * 7.5, 0, 0)));
    gear('Hips', rb(5, 7, 9, 1.4), M.orange, up(hips, -1).add(V(s * 14.5, 0, 0)));
  }
  const kn = P('RightLeg'), an = P('RightFoot'), mid = kn.clone().lerp(an, 0.55), out = Math.sign(kn.x);
  gear('RightLeg', rb(2.4, 3.6, 15, 0.8), M.black, mid.clone().add(V(out * 6.4, 0, 0)));
  gear('RightLeg', rb(1.8, 2.4, 6, 0.6), M.red, mid.clone().add(V(out * 6.6, 0, 9)));
  for (const s of ['Left', 'Right']) {
    const a = P(s + 'Foot'), t = P(s + 'ToeBase');
    gear(s + 'Foot', rb(12, 19, 2.6, 1), M.black, V(a.x, a.y + fwd * 4, 0.6));
  }

  // fins, only worn in the water
  const fins = [];
  const blade = new THREE.Shape([[-5.5, 0], [-10.5, 40], [-7, 44], [0, 41], [7, 44], [10.5, 40], [5.5, 0]].map(p => new THREE.Vector2(p[0], p[1])));
  const bg = new THREE.ExtrudeGeometry(blade, { depth: 1.1, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.4 });
  if (fwd < 0) bg.rotateZ(Math.PI);
  for (const s of ['Left', 'Right']) {
    const t = P(s + 'ToeBase');
    fins.push(gear(s + 'Foot', bg, M.black, V(t.x, t.y, 2.2)));
    fins.push(gear(s + 'Foot', rb(13, 14, 7.5, 2.6), M.black, V(t.x, t.y - fwd * 4, 5)));
  }
  for (const f of fins) f.visible = false;
  return { setSwimming(v) { for (const f of fins) f.visible = v; } };
}
