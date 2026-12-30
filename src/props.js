// Instanced scanned props and street lamps.
import * as THREE from 'three';
import { modelParts } from './assets.js';
import { GROUND } from './layout.js';
import { waveHeight } from './ocean.js';

export async function buildProps(scene, world, placements, lamps) {
  for (const l of lamps) placements.push({ name: 'street_lamp_01', x: l.x, y: GROUND, z: l.z, ry: l.ry, s: 1.7 });
  const byName = new Map();
  for (const p of placements) {
    const key = `${p.name}|${Math.floor(p.x / 130)}|${Math.floor(p.z / 130)}`;
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(p);
  }
  const groups = [];

  await Promise.all([...byName].map(async ([key, list]) => {
    const name = key.split('|')[0];
    const parts = await modelParts(name, null, name === 'covered_car' ? 9000 : name === 'street_lamp_01' ? 2400 : 1600);
    const box = new THREE.Box3();
    for (const part of parts) { part.geometry.computeBoundingBox(); box.union(part.geometry.boundingBox); }
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    for (const part of parts) if (!part.geometry.userData.centred) { part.geometry.translate(-c.x, -box.min.y, -c.z); part.geometry.userData.centred = true; }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
    const meshes = parts.map(part => {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, list.length);
      part.geometry.computeBoundingBox();
      mesh.receiveShadow = true; mesh.castShadow = size.y * (list[0].s || 1) > 0.55;
      scene.add(mesh);
      return mesh;
    });
    const place = (i, y, tilt = 0, tilt2 = 0) => {
      const p = list[i], k = p.s || 1;
      m.compose(v.set(p.x, y, p.z), q.setFromEuler(e.set(tilt, p.ry, tilt2)), s.set(k, k, k));
      for (const mesh of meshes) mesh.setMatrixAt(i, m);
    };
    list.forEach((p, i) => {
      place(i, p.y);
      const k = p.s || 1;
      if (name === 'street_lamp_01') world.addBox(p.x, p.z, 0.12, 0.12, 0, p.y, p.y + 3);
      else if (size.y > 0.3 && !p.float && name !== 'lifebuoy') world.addBox(p.x, p.z, size.x * k / 2, size.z * k / 2, p.ry, p.y, p.y + size.y * k);
    });
    for (const mesh of meshes) mesh.computeBoundingSphere();
    const reach = name === 'street_lamp_01' || name === 'ocean_buoy' || name === 'lateral_sea_marker' ? 650 : size.y * (list[0].s || 1) > 1.2 ? 260 : 130;
    groups.push({ meshes, x: list[0].x, z: list[0].z, reach });
    if (list.some(p => p.float)) world.updaters.push((dt, t) => {
      list.forEach((p, i) => { if (p.float) place(i, p.y + waveHeight(p.x, p.z), Math.sin(t * 1.3 + i) * 0.09, Math.cos(t * 1.1 + i * 2) * 0.09); });
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    });
  }));
  world.updaters.push((dt, t, wind, weather, camera) => {
    for (const g of groups) {
      const v = Math.hypot(g.x - camera.position.x, g.z - camera.position.z, camera.position.y) < g.reach + 90;
      for (const m of g.meshes) m.visible = v;
    }
  });
}
