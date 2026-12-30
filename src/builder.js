// Batches architecture into one mesh per material, with metre-scaled UVs and matching colliders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();

export class Builder {
  constructor(M, world) {
    this.M = M; this.world = world;
    this.groups = new Map();
    this.stack = [new THREE.Matrix4()];
    this.yaws = [0];
  }
  get matrix() { return this.stack[this.stack.length - 1]; }
  get yaw() { return this.yaws[this.yaws.length - 1]; }
  push(x, y, z, ry = 0) {
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1));
    this.stack.push(this.matrix.clone().multiply(m));
    this.yaws.push(this.yaw + ry);
    return this;
  }
  pop() { this.stack.pop(); this.yaws.pop(); return this; }
  toWorld(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.matrix); }

  /** Add an arbitrary geometry at a local transform. */
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const material = typeof mat === 'string' ? this.M[mat] : mat;
    if (!material) throw new Error('unknown material ' + mat);
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(1, 1, 1));
    g.applyMatrix4(_m).applyMatrix4(this.matrix);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!material.userData.keepUV || !g.attributes.uv) worldUV(g, material.userData.tile || 1);
    if (!this.groups.has(material)) this.groups.set(material, []);
    this.groups.get(material).push(g);
    return this;
  }
  box(mat, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  cyl(mat, r0, r1, h, x, y, z, seg = 16, rx = 0, rz = 0) { return this.add(mat, new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, rx, 0, rz); }
  /** A vertical textured plane facing local +z (used for signs). */
  plane(mat, w, h, x, y, z, ry = 0, rx = 0) { return this.add(mat, new THREE.PlaneGeometry(w, h), x, y, z, rx, ry, 0); }
  /** Thin beam between two local points. */
  beam(mat, a, b, t = 0.1) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), dir = vb.clone().sub(va), len = dir.length();
    const g = new THREE.BoxGeometry(t, len, t);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    const c = va.add(vb).multiplyScalar(0.5);
    return this.add(mat, g, c.x, c.y, c.z);
  }
  /** Collider only, in local coordinates (x,y,z = centre). */
  collide(w, h, d, x, y, z, ry = 0) {
    const p = this.toWorld(x, y, z);
    this.world.addBox(p.x, p.z, w / 2, d / 2, this.yaw + ry, p.y - h / 2, p.y + h / 2);
    return this;
  }
  /** Box with collider. */
  solid(mat, w, h, d, x, y, z, ry = 0) { this.box(mat, w, h, d, x, y, z, ry); return this.collide(w, h, d, x, y, z, ry); }
  /** Walkable surface whose top is at local y. */
  floor(w, d, x, y, z, ry = 0) {
    const p = this.toWorld(x, y, z);
    this.world.addFloor(p.x, p.z, w / 2, d / 2, this.yaw + ry, p.y);
    return this;
  }
  slab(mat, w, t, d, x, y, z, ry = 0) { this.box(mat, w, t, d, x, y - t / 2, z, ry); return this.floor(w, d, x, y, z, ry); }

  build(scene, { cast = true, receive = true } = {}) {
    const group = new THREE.Group();
    for (const [material, geos] of this.groups) {
      const merged = mergeGeometries(geos, false);
      if (!merged) throw new Error('merge failed for ' + material.name);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = cast && !material.transparent && !/^mark/.test(material.name);
      mesh.receiveShadow = receive;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      for (const g of geos) g.dispose();
    }
    this.groups.clear();
    scene.add(group);
    return group;
  }
}

/** Tri-planar style UVs from world position so texel density is constant in metres. */
export function worldUV(g, tile) {
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay > 0.5) { u = x; v = z; }
    else if (ax > az) { u = z; v = y; }
    else { u = x; v = y; }
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
