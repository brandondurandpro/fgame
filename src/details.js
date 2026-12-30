// Set dressing: the small things that make places look used.
import * as THREE from 'three';
import { GROUND, ROADS, HANGARS, heightAt, shoreDist, distToRoad, isBuilt } from './layout.js';
import { Builder } from './builder.js';
import { textTex, signMat } from './assets.js';
import { rng } from './util.js';

const G = GROUND;

export function buildDetails(scene, M, world, props) {
  const b = new Builder(M, world);
  const r = rng(2024);
  const put = (name, x, z, ry = r() * 6.283, y, s = 1) => props.push({ name, x, y: y ?? world.groundAt(x, z, 8, 3), z, ry, s });
  const pick = list => list[r() * list.length | 0];

  M.mulch ||= new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: 1 });
  const bench = (x, z, ry, y = heightAt(x, z)) => {
    b.push(x, y, z, ry);
    for (let i = 0; i < 4; i++) b.box('planks', 1.8, 0.04, 0.1, 0, 0.45, -0.18 + i * 0.12);
    for (let i = 0; i < 3; i++) b.box('planks', 1.8, 0.1, 0.035, 0, 0.62 + i * 0.13, -0.27 - i * 0.02, 0, -0.14);
    for (const s of [-0.8, 0.8]) { b.box('steelDark', 0.07, 0.45, 0.45, s, 0.22, -0.02); b.box('steelDark', 0.07, 0.55, 0.05, s, 0.68, -0.29, 0, -0.14); b.box('steelDark', 0.07, 0.05, 0.45, s, 0.64, -0.04); }
    b.collide(1.85, 0.9, 0.55, 0, 0.45, -0.05);
    b.pop();
  };
  const bin = (x, z, mat = 'paintGreen', y = heightAt(x, z)) => {
    b.cyl(mat, 0.3, 0.26, 0.9, x, y + 0.45, z, 16); b.cyl('steelDark', 0.32, 0.32, 0.08, x, y + 0.94, z, 16);
    world.addBox(x, z, 0.3, 0.3, 0, y, y + 1);
  };

  // waterfront promenade, harbour and station
  for (let x = 2; x < 215; x += 17) { bench(x, 219.5, 0, G + 0.12); if (x % 34 < 17) bin(x + 2, 219.5, 'paintBlue', G + 0.12); }
  for (const [x, z, ry] of [[-168, 162, 0], [-137, 162, 0], [-168, 38, Math.PI], [-236, 46, 0], [-200, 34, -1.57]]) { bench(x, z, ry); bin(x + 1.4, z); }
  for (let i = 0; i < 26; i++) put(pick(['wooden_barrels_01', 'old_military_crate', 'plastic_jerrycan', 'metal_toolbox', 'wooden_bucket_01', 'cement_bag', 'cardboard_box_01']), 6 + r() * 200, 225 - r() * 3, undefined, G + 0.12);
  for (const H of HANGARS) {
    const L = H.x - H.w / 2, R = H.x + H.w / 2, back = H.z - H.d / 2;
    put('portable_welding_cart', L + 6, H.z - 10, 1, G + 0.08); put('drill_press_01', L + 13, back + 1.6, 0, G + 0.08);
    for (let i = 0; i < 6; i++) put('metal_stool_01', L + 8 + i * 8 + r() * 2, back + 2.4 + r(), undefined, G + 0.08);
    for (let i = 0; i < 16; i++) put(pick(['ammo_box', 'old_military_crate', 'plastic_jerrycan', 'metal_toolbox', 'cardboard_box_01', 'wooden_ladder', 'rubber_boots', 'portable_searchlight']), r() < 0.5 ? L + 2.6 + r() * 2 : R - 2.6 - r() * 2, H.z - 16 + r() * 32, undefined, G + 0.08);
    // safety cones around the workspace
    for (let i = 0; i < 6; i++) {
      const x = H.x + (i % 2 ? 12 : -12), z = H.z - 8 + Math.floor(i / 2) * 9;
      b.box('paintBlack', 0.36, 0.04, 0.36, x, G + 0.1, z); b.cyl('paintOrange', 0.035, 0.15, 0.6, x, G + 0.42, z, 14); b.cyl('paintWhite', 0.082, 0.1, 0.09, x, G + 0.45, z, 14);
    }
  }

  // planting beds, picnic tables and flags along the waterfront lawn
  for (let x = 6; x < 215; x += 13) {
    const z = 209 + Math.sin(x * 0.11) * 3;
    if (x % 39 < 13) { put('wooden_picnic_table', x, z - 3, r() * 0.6); put('metal_trash_can', x + 2.2, z - 3); continue; }
    // low stone kerb around dark mulch
    b.add('concrete', new THREE.TorusGeometry(1.55, 0.09, 8, 40), x, heightAt(x, z) + 0.07, z, Math.PI / 2);
    b.cyl('mulch', 1.55, 1.55, 0.1, x, heightAt(x, z) + 0.03, z, 32);
    for (let i = 0; i < 9; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 1.2;
      put(pick(['shrub_02', 'fern_02', 'fern_02']), x + Math.cos(a) * d, z + Math.sin(a) * d, undefined, heightAt(x, z) + 0.08, 0.5 + r() * 0.4);
    }
  }

  // neighbourhood: outdoor furniture, planters, play equipment, bus stop
  for (const zc of [-162, -92, -235]) for (let x = -28; x < 222; x += 19) {
    const px = x + r() * 6, pz = zc + (r() - 0.5) * 8;
    if (distToRoad(px, pz) < 3) continue;
    put('outdoor_table_chair_set_01', px, pz);
    for (let i = 0; i < 3; i++) put(pick(['plastic_monobloc_chair_01', 'potted_plant_01', 'potted_plant_02', 'planter_box_01', 'watering_can_metal_01', 'trashbag', 'cardboard_box_01']), px + (r() - 0.5) * 6, pz + (r() - 0.5) * 4);
    if (r() < 0.35) { // barbecue
      b.push(px + 2.4, heightAt(px + 2.4, pz), pz, r() * 6);
      b.add('paintBlack', new THREE.SphereGeometry(0.33, 20, 12).scale(1, 0.75, 1), 0, 0.82, 0);
      for (let i = 0; i < 3; i++) b.beam('steelDark', [Math.cos(i * 2.09) * 0.32, 0, Math.sin(i * 2.09) * 0.32], [Math.cos(i * 2.09) * 0.14, 0.62, Math.sin(i * 2.09) * 0.14], 0.03);
      b.pop();
    }
  }
  for (const [x, z] of [[14, -163], [130, -162], [190, -92]]) { // swing sets
    b.push(x, heightAt(x, z), z);
    for (const s of [-1.8, 1.8]) for (const t of [-0.8, 0.8]) b.beam('paintRed', [s, 0, t], [s, 2.3, 0], 0.09);
    b.box('paintRed', 3.8, 0.09, 0.09, 0, 2.3, 0);
    for (const s of [-0.7, 0.7]) { b.box('rubber', 0.45, 0.05, 0.2, s, 0.55, 0); for (const t of [-0.2, 0.2]) b.box('steelDark', 0.015, 1.75, 0.015, s + t, 1.43, 0); }
    b.collide(3.8, 2.3, 0.3, 0, 1.15, 0);
    b.pop();
  }
  for (const x of [-20, 40, 120, 180]) {
    b.cyl('metal', 0.04, 0.04, 3, x, G + 1.5, -119.6, 8);
    b.cyl('paintOrange', 0.02, 0.02, 1.2, x + 6, G + 1.9, -131, 6); b.add('paintOrange', new THREE.TorusGeometry(0.23, 0.015, 8, 20), x + 6, G + 2.45, -130.75, Math.PI / 2);
    b.box('paintWhite', 1.1, 0.7, 0.04, x + 6, G + 2.6, -131.05); b.cyl('steelDark', 0.06, 0.06, 2.6, x + 6, G + 1.3, -131.1, 8);
  }
  b.push(-38, G, -52);
  for (const s of [-1.5, 1.5]) for (const t of [-0.6, 0.6]) b.solid('steelDark', 0.08, 2.4, 0.08, s, 1.2, t);
  b.box('corrugatedRoof', 3.4, 0.08, 1.6, 0, 2.45, 0); b.box('glassClear', 3, 1.7, 0.03, 0, 1.25, -0.6);
  b.pop(); bench(-38, -52.2, 0);

  // road furniture: manholes, storm drains, speed-limit signs, delineators
  const limit = signMat(textTex(['SPEED', 'LIMIT', '25'], { w: 256, h: 320, size: 90, bg: '#eeeee8', fg: '#141414' }));
  for (const road of ROADS.filter(o => o.town || o.name === 'Harbor Street')) {
    const [a, c] = [road.pts[0], road.pts[road.pts.length - 1]], len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    for (let s = 18; s < len; s += 34) put('water_manhole_cover', a[0] + (c[0] - a[0]) * s / len + 1.6, a[1] + (c[1] - a[1]) * s / len + 1.6, undefined, G + 0.07);
  }
  for (const [x, z, ry] of [[-300, -34.5, -1.57], [0, -34.5, -1.57], [280, -45.5, 1.57], [-30, -119, -1.57], [64.5, 20, 0]]) {
    b.cyl('metal', 0.04, 0.04, 2.6, x, G + 1.3, z, 8); b.plane(limit, 0.6, 0.75, x, G + 2.3, z, ry); b.plane(limit, 0.6, 0.75, x, G + 2.3, z, ry + Math.PI);
  }
  for (let x = -600; x < 380; x += 24) for (const z of [-33.4, -46.6]) {
    if (x > -60 && x < 260) continue;
    b.cyl('paintWhite', 0.045, 0.05, 0.9, x, heightAt(x, z) + 0.45, z, 8); b.cyl('paintOrange', 0.048, 0.048, 0.12, x, heightAt(x, z) + 0.82, z, 8);
  }

  // ocean beach: parasols, towels, coolers, surfboards, driftwood
  const colours = ['paintRed', 'paintBlue', 'paintYellow', 'paintWhite', 'paintOrange', 'paintGreen'];
  for (let i = 0; i < 34; i++) {
    const z = -300 + r() * 460;
    let x = 476; while (x > 420 && shoreDist(x, z) < 8 + r() * 9) x -= 1;
    const y = heightAt(x, z), col = pick(colours);
    b.push(x, y, z, r() * 6);
    b.box(pick(colours), 0.95, 0.02, 1.9, 1.3, 0.02, 0);
    b.box('paintWhite', 0.95, 0.022, 0.18, 1.3, 0.022, 0.4);
    if (i % 2 === 0) {
      b.cyl('paintWhite', 0.022, 0.022, 2.1, 0, 0.95, 0, 8, 0, 0.12);
      b.add(col, new THREE.ConeGeometry(1.15, 0.42, 12, 1, true), -0.12, 1.98, 0, 0, 0, 0.12);
      b.add('paintWhite', new THREE.ConeGeometry(1.1, 0.4, 12, 1, true).rotateX(Math.PI), -0.12, 1.96, 0, Math.PI, 0, 0.12);
    }
    b.box(pick(colours), 0.55, 0.34, 0.36, -0.9, 0.17, 0.6); b.box('paintWhite', 0.58, 0.08, 0.39, -0.9, 0.38, 0.6);
    if (i % 5 === 0) b.add(pick(colours), new THREE.CapsuleGeometry(0.28, 1.5, 8, 16).scale(1, 1, 0.14), 2.6, 0.85, -0.4, -0.18);
    b.pop();
  }
  for (let i = 0; i < 70; i++) {
    const z = -480 + r() * 700;
    let x = 478; while (x > 410 && shoreDist(x, z) < 3 + r() * 20) x -= 1;
    put(i % 6 === 0 ? 'dead_tree_trunk' : 'dry_branches_medium_01', x, z, undefined, heightAt(x, z) - 0.05, i % 6 === 0 ? 0.6 : 1);
  }
  // kayak rack and dinghies behind the bait shop
  b.push(18, G, 180, 0.2);
  for (const s of [-1.4, 1.4]) { b.box('planks', 0.1, 1.5, 0.1, s, 0.75, 0); for (const y of [0.55, 1.25]) b.box('planks', 0.1, 0.08, 1.1, s, y, 0); }
  for (let i = 0; i < 4; i++) b.add(colours[i], new THREE.CapsuleGeometry(0.28, 2.9, 10, 20).rotateZ(Math.PI / 2).scale(1, 0.6, 1), 0, i < 2 ? 0.75 : 1.45, i % 2 ? 0.28 : -0.28);
  b.collide(3.4, 1.6, 1.2, 0, 0.8, 0);
  b.pop();

  // forest floor: stumps, fallen trunks, stones
  let n = 0;
  while (n < 160) {
    const x = -560 + r() * 940, z = -420 + r() * 190;
    if (distToRoad(x, z) < 4 || isBuilt(x, z, 3)) continue;
    put(pick(['tree_stump_01', 'dead_tree_trunk', 'dry_branches_medium_01', 'sand_rocks_small_01', 'boulder_01']), x, z, undefined, heightAt(x, z) - 0.08, 0.6 + r() * 0.5); n++;
  }
  b.build(scene);
}
