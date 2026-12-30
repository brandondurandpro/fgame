// MH-60T style Coast Guard rescue helicopter, nose towards +z, wheels on y = 0.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { loft } from './geom.js';
import { HD, canvasTex, textTex, signMat } from './assets.js';
import { HELIPAD, HANGARS, GROUND } from './layout.js';
import { rng } from './util.js';

// z, half width, bottom, top, top exponent, bottom exponent
const KEY = [
  [7.25, 0.12, 1.45, 1.72, 2.2, 2.2], [7.0, 0.55, 1.18, 1.98, 2.4, 2.6], [6.4, 0.92, 0.96, 2.2, 2.6, 3], [5.7, 1.1, 0.88, 2.42, 2.6, 3.5],
  [4.8, 1.2, 0.85, 2.85, 2.6, 4], [3.8, 1.24, 0.84, 3.02, 3.4, 4.5], [1.5, 1.25, 0.84, 3.04, 4, 4.5], [-1.2, 1.25, 0.86, 3.04, 4, 4],
  [-2.4, 1.05, 1.08, 2.98, 3, 3], [-3.4, 0.68, 1.5, 2.85, 2.6, 2.6], [-4.6, 0.45, 1.82, 2.75, 2.4, 2.4], [-7.0, 0.32, 2.0, 2.68, 2.3, 2.3],
  [-9.2, 0.25, 2.14, 2.66, 2.2, 2.2], [-10.2, 0.12, 2.3, 2.62, 2, 2],
];

/** Catmull-Rom resampling of the key sections for a smooth skin. */
function dense(raw, sub = 5) {
  const keys = raw.map(k => [k[0], k[1], k[2], k[3], k[4] ?? 2.4, k[5] ?? 2.4]);
  const out = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const p0 = keys[Math.max(0, i - 1)], p1 = keys[i], p2 = keys[i + 1], p3 = keys[Math.min(keys.length - 1, i + 2)];
    for (let s = 0; s < sub; s++) {
      const t = s / sub, t2 = t * t, t3 = t2 * t;
      out.push(p1.map((v, k) => k === 0 ? v + (p2[k] - v) * t
        : 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(keys[keys.length - 1]);
  return out;
}
const SKIN = dense(KEY);

function section(z) {
  for (let i = 0; i < SKIN.length - 1; i++) if (z <= SKIN[i][0] && z >= SKIN[i + 1][0]) {
    const t = (SKIN[i][0] - z) / (SKIN[i][0] - SKIN[i + 1][0] || 1);
    return SKIN[i].map((v, k) => v + (SKIN[i + 1][k] - v) * t);
  }
  return SKIN[SKIN.length - 1];
}
function surface(z, a, off = 0) {
  const [, w, y0, y1, et, eb] = section(z);
  const c = Math.cos(a), s = Math.sin(a), e = s >= 0 ? et : eb;
  return [(w + off) * Math.sign(c) * Math.pow(Math.abs(c), 2 / e), (y0 + y1) / 2 + ((y1 - y0) / 2 + off) * Math.sign(s) * Math.pow(Math.abs(s), 2 / e), z];
}
/** A glazing / door panel lying just proud of the skin. */
function patch(zA, zB, aA, aB, off = 0.012, nz = 14, na = 10) {
  const pos = [], idx = [];
  for (let i = 0; i <= nz; i++) for (let j = 0; j <= na; j++) pos.push(...surface(zA + (zB - zA) * i / nz, aA + (aB - aA) * j / na, off));
  for (let i = 0; i < nz; i++) for (let j = 0; j < na; j++) {
    const a = i * (na + 1) + j, b = a + 1, c = a + na + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function livery() {
  const W = HD.on ? 4096 : 2048, H = HD.on ? 1024 : 512, zMin = SKIN[SKIN.length - 1][0], zMax = SKIN[0][0];
  const orange = [214, 72, 22], white = [228, 230, 230], black = [24, 25, 27], blue = [18, 42, 92];
  const r = rng(12);
  return canvasTex(W, H, g => {
    const img = g.createImageData(W, H);
    for (let px = 0; px < W; px++) {
      const z = zMin + (px / (W - 1)) * (zMax - zMin);
      const s = section(z);
      for (let py = 0; py < H; py++) {
        const a = (1 - py / (H - 1)) * Math.PI * 2, sn = Math.sin(a), e = sn >= 0 ? s[4] : s[5];
        const y = (s[2] + s[3]) / 2 + (s[3] - s[2]) / 2 * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / e);
        let c = white;
        const slant = z + (y - 1.9) * 0.55;              // slanted colour breaks
        if (slant > 4.55 || (slant < -2.6 && slant > -8.0)) c = orange;
        if (slant <= -8.0) c = white;
        if (slant > 4.4 && slant <= 4.55) c = white;
        if (slant > 4.2 && slant <= 4.4) c = blue;
        if (y > 2.3 && z > 6.1 && Math.abs(Math.cos(a)) < 0.75) c = black;      // anti-glare panel
        const line = (Math.abs((z % 1.15 + 1.15) % 1.15) < 0.012 || Math.abs(y - 1.3) < 0.006 || Math.abs(y - 2.45) < 0.005) ? 0.86 : 1;
        const grime = 1 - r() * 0.035 - (y < 1.2 ? (1.2 - y) * 0.18 : 0);
        const i = (py * W + px) * 4;
        img.data[i] = c[0] * line * grime; img.data[i + 1] = c[1] * line * grime; img.data[i + 2] = c[2] * line * grime; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }, { repeat: false });
}

let shared;
function materials() {
  if (shared) return shared;
  const skin = new THREE.MeshStandardMaterial({ map: livery(), roughness: 0.34, metalness: 0.15 });
  skin.userData.keepUV = true; skin.userData.tile = 1; skin.name = 'livery';
  const text = (s, w) => signMat(textTex([s], { w, h: 128, size: 100, bg: null, fg: '#101113', font: 'Arial Black, Arial' }), { transparent: true, alphaTest: 0.3, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
  shared = { skin, uscg: text('U.S. COAST GUARD', 1536), num: text('6038', 384), city: text('ELIZABETH CITY', 1024), rescue: text('RESCUE ▸', 512) };
  return shared;
}

export function createHelicopter(scene, M, world, x, y, z, ry, { rotorsFolded = false, interactive = false } = {}) {
  const S = materials();
  const group = new THREE.Group();
  group.position.set(x, y, z); group.rotation.y = ry;
  scene.add(group);
  const b = new Builder(M, world);

  b.add(S.skin, loft(SKIN, 56));
  // cockpit glazing: windscreens, side and chin windows (split by frames)
  for (const [a0, a1] of [[0.56, 1.05], [1.1, 1.55], [1.59, 2.04], [2.09, 2.58]]) b.add('glass', patch(6.25, 4.75, a0, a1));
  for (const [a0, a1] of [[0.02, 0.5], [2.64, 3.12]]) { b.add('glass', patch(5.55, 4.45, a0, a1)); b.add('glass', patch(6.55, 5.95, -0.75 + (a0 > 1 ? 1.62 : 0), a1 - 0.35 + (a0 > 1 ? 0.35 : 0))); }
  for (const [a0, a1] of [[-1.05, -0.55], [-2.59, -2.09]]) b.add('glass', patch(6.6, 5.6, a0, a1));
  for (const [a0, a1] of [[0.86, 1.3], [1.84, 2.28]]) b.add('glass', patch(4.55, 3.95, a0, a1)); // eyebrow windows
  // open cabin door on the starboard side, with the sliding door run aft
  b.add('paintBlack', patch(3.2, 1.0, Math.PI - 0.38, Math.PI + 0.5, 0.008));
  b.add(S.skin, patch(1.0, -1.2, Math.PI - 0.4, Math.PI + 0.52, 0.09));
  b.add('glass', patch(0.55, -0.15, Math.PI - 0.22, Math.PI + 0.12, 0.105));
  b.add('glass', patch(-0.35, -0.85, Math.PI - 0.22, Math.PI + 0.12, 0.105));
  // port side windows
  for (const zz of [2.9, 1.9, 0.6, -0.4]) b.add('glass', patch(zz, zz - 0.62, -0.02, 0.36));
  for (const s of [1, -1]) {
    b.box('trimDark', 0.02, 1.9, 0.03, s * 1.258, 1.9, 4.1);
    b.box('metal', 0.06, 0.05, 0.3, s * 1.27, 1.75, 3.5);
    b.box('metal', 0.04, 0.04, 2.4, s * 1.26, 2.82, 0.6);
    b.box('metal', 0.5, 0.05, 0.9, s * 1.25, 0.72, 4.2);       // cockpit step
  }
  // cabin interior visible through the door
  b.box('paintOrange', 0.3, 0.3, 0.9, -1.05, 1.25, 2.4); b.box('rubber', 0.1, 0.7, 0.5, -1.15, 1.75, 1.6); b.box('paintYellow', 0.2, 0.5, 0.2, -1.12, 1.4, 1.25);

  // engine / transmission doghouse
  b.add('paintWhite', loft(dense([[3.9, 0.3, 2.95, 3.12], [3.2, 0.85, 2.9, 3.55, 3, 3], [1.5, 1.05, 2.9, 3.78, 3, 3], [-1.2, 1.0, 2.9, 3.72, 3, 3], [-2.6, 0.6, 2.85, 3.35, 2.5, 2.5], [-3.8, 0.2, 2.7, 2.95]]), 32));
  for (const s of [-1, 1]) {
    b.add('paintOrange', new THREE.CapsuleGeometry(0.34, 1.7, 8, 20), s * 0.82, 3.38, 0.7, Math.PI / 2);
    b.add('metal', new THREE.TorusGeometry(0.27, 0.06, 10, 24), s * 0.82, 3.38, 1.9);
    b.cyl('paintBlack', 0.24, 0.24, 0.05, s * 0.82, 3.38, 1.88, 20, Math.PI / 2);
    b.add('steelDark', new THREE.CylinderGeometry(0.19, 0.23, 0.65, 16, 1, true), s * 0.98, 3.42, -0.85, Math.PI / 2, -s * 0.45);
  }
  b.cyl('steelDark', 0.3, 0.45, 0.6, 0, 3.95, 0.3, 16);

  // tail pylon, stabilator, tail-rotor gearbox
  const fin = new THREE.Shape([[-8.7, 2.45], [-9.55, 4.9], [-10.45, 4.9], [-10.35, 2.35], [-10.0, 1.7], [-9.6, 2.2]].map(p => new THREE.Vector2(p[0], p[1])));
  const finG = new THREE.ExtrudeGeometry(fin, { depth: 0.14, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05 });
  finG.translate(0, 0, -0.07); finG.rotateY(-Math.PI / 2);
  b.add('paintOrange', finG);
  b.box('paintWhite', 0.27, 0.55, 0.62, 0, 4.2, -9.75);
  b.box('paintWhite', 4.3, 0.09, 0.85, 0, 2.18, -9.45, 0, 0.03);
  for (const s of [-1, 1]) { b.box('paintOrange', 0.3, 0.1, 0.86, s * 2.2, 2.18, -9.45); b.box('lamp', 0.07, 0.07, 0.1, s * 2.4, 2.18, -9.1); }
  b.cyl('steelDark', 0.18, 0.18, 0.4, -0.25, 4.5, -10.05, 14, 0, Math.PI / 2);

  // landing gear
  const wheel = (wx, wy, wz, rad, width) => {
    b.add('rubber', new THREE.TorusGeometry(rad - width / 2, width / 2, 14, 28), wx, wy, wz, 0, Math.PI / 2);
    b.cyl('metal', rad - width * 0.75, rad - width * 0.75, width * 0.8, wx, wy, wz, 16, 0, Math.PI / 2);
  };
  for (const s of [-1, 1]) {
    wheel(s * 1.55, 0.42, 3.3, 0.42, 0.24);
    b.beam('metal', [s * 1.1, 1.25, 2.3], [s * 1.45, 0.45, 3.3], 0.15);
    b.beam('metal', [s * 1.15, 1.8, 3.4], [s * 1.45, 0.55, 3.3], 0.11);
    b.beam('steelDark', [s * 1.15, 1.0, 3.6], [s * 1.45, 0.45, 3.3], 0.07);
  }
  wheel(0, 0.3, -4.2, 0.3, 0.16);
  b.beam('metal', [0, 1.75, -3.7], [0, 0.35, -4.2], 0.13); b.beam('metal', [0.1, 1.7, -4.4], [0.1, 0.35, -4.2], 0.07);

  // external tanks on stub pylons
  for (const [s, zz] of [[1, -1.35], [-1, -1.65], [1, 0.25]]) {
    b.box('paintWhite', 0.75, 0.13, 0.55, s * 1.45, 2.0, zz);
    b.add('paintWhite', new THREE.CapsuleGeometry(0.33, 1.5, 10, 22), s * 1.98, 1.72, zz, Math.PI / 2);
    b.cyl('paintOrange', 0.337, 0.337, 0.28, s * 1.98, 1.72, zz + 0.62, 24, Math.PI / 2);
    b.box('paintWhite', 0.04, 0.45, 0.3, s * 1.98, 1.72, zz - 0.95);
  }
  // rescue hoist above the cabin door
  b.beam('steelDark', [-1.05, 3.0, 2.7], [-1.72, 3.12, 2.7], 0.12); b.beam('steelDark', [-1.1, 2.6, 2.7], [-1.62, 3.05, 2.7], 0.07);
  b.cyl('metal', 0.19, 0.19, 0.5, -1.72, 3.05, 2.7, 18, Math.PI / 2);
  b.cyl('steelDark', 0.008, 0.008, 0.75, -1.72, 2.55, 2.7, 6); b.add('paintYellow', new THREE.TorusGeometry(0.09, 0.025, 8, 14, 4.8), -1.72, 2.12, 2.7);
  // nose radome, sensor turret, searchlight, antennas, wire cutters
  b.add('paintBlack', new THREE.SphereGeometry(0.34, 24, 16).scale(1, 0.75, 1.15), 0, 1.45, 7.12);
  b.cyl('paintWhite', 0.14, 0.14, 0.2, 0.55, 0.86, 6.0, 14); b.add('paintBlack', new THREE.SphereGeometry(0.26, 20, 14), 0.55, 0.68, 6.0);
  b.cyl('lamp', 0.11, 0.14, 0.14, -0.55, 0.82, 5.6, 14, 0.5);
  for (const [az, h] of [[2.0, 0.28], [-0.5, 0.35], [-6, 0.3]]) b.box('paintWhite', 0.03, h, 0.22, 0, (az < -4 ? 2.68 : 0.84) + (az < -4 ? h / 2 : -h / 2), az);
  b.box('paintBlack', 0.03, 0.3, 0.05, 0, 3.15, 5.0, 0, 0.6); b.box('paintBlack', 0.03, 0.3, 0.05, 0, 0.7, 5.3, 0, -0.6);
  b.beam('steelDark', [1.1, 1.3, -2.2], [0.35, 2.4, -7.8], 0.012);
  b.add('paintRed', new THREE.SphereGeometry(0.09, 10, 8), 0, 2.72, -6.4);
  // lettering
  for (const s of [-1, 1]) {
    const ry2 = s * Math.PI / 2;
    b.plane(S.uscg, 3.3, 0.29, s * 0.53, 2.33, -5.0, ry2);
    b.plane(S.num, 0.95, 0.32, s * (s > 0 ? 1.27 : 1.28), 2.45, s > 0 ? -1.9 + 0.05 : -0.1 - 0.1, ry2);
    b.plane(S.num, 0.8, 0.27, s * 0.19, 3.5, -9.75, ry2);
    b.plane(S.city, 1.5, 0.19, s * 1.264, 1.22, 2.0 * (s > 0 ? 1 : -0.2), ry2);
    b.plane(S.rescue, 0.7, 0.17, s * 1.264, 1.2, 4.05, ry2);
  }
  const body = b.build(group);

  // main rotor
  const rotor = new THREE.Group(); rotor.position.set(0, 4.32, 0.3); group.add(rotor);
  const rb = new Builder(M, world);
  rb.cyl('steelDark', 0.16, 0.2, 0.55, 0, -0.1, 0, 14);
  rb.cyl('steelDark', 0.55, 0.55, 0.18, 0, 0.14, 0, 20);
  rb.add('paintBlack', new THREE.SphereGeometry(0.25, 16, 10).scale(1, 0.6, 1), 0, 0.3, 0);
  for (let i = 0; i < 4; i++) {
    const a = rotorsFolded ? Math.PI + (i - 1.5) * 0.085 : i * Math.PI / 2 + Math.PI / 4;
    const lift = rotorsFolded ? i * 0.06 : 0;
    rb.push(0, lift, 0, a);
    rb.box('metal', 0.18, 0.09, 1.0, 0, 0.14, 0.85);
    let prev = 0.14;
    for (let k = 0; k < 6; k++) {
      const z0 = 1.3 + k * 1.1, ny = 0.14 - Math.pow((k + 1) / 6, 2) * (rotorsFolded ? 0.1 : 0.28);
      rb.box(k === 5 ? 'paintYellow' : k === 4 ? 'paintWhite' : 'steelDark', 0.52, 0.045, 1.12, 0, (prev + ny) / 2, z0 + 0.55, 0, Math.atan2(prev - ny, 1.1));
      prev = ny;
    }
    rb.beam('steelDark', [0.25, -0.15, 0.2], [0.2, 0.1, 0.9], 0.05);
    rb.pop();
  }
  rb.build(rotor);
  const tail = new THREE.Group(); tail.position.set(-0.52, 4.5, -10.05); group.add(tail);
  const tb = new Builder(M, world);
  tb.cyl('steelDark', 0.16, 0.16, 0.2, 0, 0, 0, 14, 0, Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.6;
    tb.box('steelDark', 0.035, 1.5, 0.24, 0, Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0, a);
    tb.box('paintWhite', 0.037, 0.22, 0.245, 0, Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0, a);
  }
  tb.build(tail);

  const discMat = new THREE.MeshBasicMaterial({ color: 0x23282c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.RingGeometry(1.2, 8.2, 64).rotateX(-Math.PI / 2), discMat);
  disc.position.y = 0.05; rotor.add(disc);

  world.addBox(x, z, 1.4, 1.0, ry, y, y + 3); // coarse core
  const at = (lz, hw, hd) => world.addBox(x + Math.sin(ry) * lz, z + Math.cos(ry) * lz, hw, hd, ry, y, y + 3);
  at(3.5, 1.5, 3.5); at(-3, 1.4, 2); at(-7.5, 0.35, 3);

  if (interactive) {
    let running = false, speed = 0;
    world.interactables.push({
      x: x - Math.cos(ry) * 3.4 + Math.sin(ry) * 1.8, z: z + Math.sin(ry) * 3.4 + Math.cos(ry) * 1.8, r: 4.5, y,
      label: () => running ? 'Shut down the rotors' : 'Start the rotors', action: () => { running = !running; },
    });
    world.updaters.push(dt => {
      speed = THREE.MathUtils.clamp(speed + (running ? dt / 7 : -dt / 9), 0, 1);
      rotor.rotation.y += speed * speed * 27 * dt; tail.rotation.x += speed * speed * 61 * dt;
      discMat.opacity = Math.max(0, speed - 0.45) * 0.42;
    });
  }
  return { group, body, rotor };
}

export function buildHelicopters(scene, M, world) {
  createHelicopter(scene, M, world, HELIPAD.x, GROUND + 0.07, HELIPAD.z, -0.6, { interactive: true });
  createHelicopter(scene, M, world, HANGARS[0].x + 1, GROUND + 0.09, HANGARS[0].z + 1, 0, { rotorsFolded: true });
}
