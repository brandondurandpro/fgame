// Pilotage : hélicoptère et hydravion. Embarquement, physique, collisions, caméras, instruments, embruns et moteurs synthétisés.
import * as THREE from 'three';
import { createHelicopter } from './helicopter.js';
import { createPlane } from './plane.js';
import { horizon, keepAlpha } from './aircraft.js';
import { waveHeight } from './ocean.js';
import { G } from './lighting.js';
import { heightAt, HELIPAD, GROUND } from './layout.js';
import { clamp, lerp, smoothstep, noise2 } from '../../src/util.js';

const g0 = 9.81, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ease = (r, dt) => 1 - Math.exp(-r * dt);
const LIMIT = 1900, CEILING = 650;

export function createFlight(scene, camera, dom, world, player, sky, pipe, top) {
  const craft = (type, name, model, home, o) => ({ type, name, model, home, ...o, pos: V(), vel: V(), yaw: 0, pitch: 0, roll: 0, rpm: 0, thr: 0, lamp: false, ctl: { pitch: 0, roll: 0, up: 0 }, grounded: true, water: false, climb: 0 });
  const helico = craft('helico', 'l’hélicoptère', createHelicopter(scene), { x: HELIPAD.x, y: HELIPAD.y, z: HELIPAD.z, yaw: Math.PI }, { box: [1.3, 4.2, -1.2], door: 2.3, dist: 15, reach: 6.8 });
  const avion = craft('avion', 'l’hydravion', createPlane(scene), { x: 5.4, y: 0, z: 66.4, yaw: 0 }, { box: [1.8, 3.8, -0.4], door: 2.3, dist: 17, reach: 5.5 });
  const crafts = [helico, avion], keys = new Set(), $ = id => document.getElementById(id);
  let active = null, cockpit = false, look = { yaw: 0, pitch: 0.2, idle: 9, zoom: 1 }, shake = 0, fade = 0, crash = 0, note = '', noteT = 0, camYaw = 0; const camPos = V(), F = V(), Rt = V(), tmp = V();
  const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0, say = (t, s = 3) => { note = t; noteT = s; };
  const level = (x, z) => heightAt(x, z) < 0.6 ? waveHeight(x, z) : -100;

  function reset(c) { Object.assign(c, { yaw: c.home.yaw, pitch: 0, roll: 0, thr: 0, grounded: true }); c.pos.set(c.home.x, c.home.y, c.home.z); c.vel.set(0, 0, 0); }
  crafts.forEach(reset);
  addEventListener('keydown', e => {
    if (!active) return; keys.add(e.code); if (e.repeat) return;
    if (e.code === 'KeyV') { cockpit = !cockpit; look.yaw = 0; look.pitch = cockpit ? 0 : 0.2; }
    if (e.code === 'KeyL') active.lamp = !active.lamp;
    if (e.code === 'KeyR') { reset(active); pipe.state.reset = true; camYaw = active.yaw; snap(); say('Retour à la base'); }
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  addEventListener('mousemove', e => { if (!active || (document.pointerLockElement !== dom && !(e.buttons & 1))) return; look.idle = 0; look.yaw -= e.movementX * 0.0024; look.pitch = clamp(look.pitch + e.movementY * 0.0021, cockpit ? -0.9 : -0.35, cockpit ? 1 : 1.35); if (cockpit) look.yaw = clamp(look.yaw, -2.4, 2.4); });
  addEventListener('wheel', e => { if (active) look.zoom = clamp(look.zoom * (e.deltaY > 0 ? 1.1 : 0.91), 0.5, 2.6); }, { passive: true });

  // ------------------------------------------------------------- monter et descendre
  function board(c) {
    active = c; cockpit = false; keys.clear(); look = { yaw: 0, pitch: 0.2, idle: 9, zoom: 1 }; camYaw = c.yaw; player.ride(c.model.group, c.model.seat, c.type); pipe.state.reset = true; snap(); $('vol').hidden = false; $('help').hidden = true; $('helpvol').hidden = false;
    $('helpvol').innerHTML = c.type === 'helico' ? '<b>Espace</b> monter · <b>C</b> descendre · <b>Z / S</b> avancer / reculer · <b>Q / D</b> tourner · <b>← →</b> glisser de côté · <b>Maj</b> vitesse' : '<b>Espace / C</b> plus / moins de gaz (<b>C</b> freine sur l’eau) · <b>S</b> cabrer · <b>Z</b> piquer · <b>Q / D</b> virer · <b>Maj</b> plein gaz';
    $('helpvol').innerHTML += ' · <b>souris</b> regarder · <b>V</b> cockpit · <b>L</b> projecteur · <b>R</b> retour base · <b>E</b> descendre'; say(c.type === 'helico' ? 'Démarrage des turbines…' : 'Contact ! Mets les gaz, puis cabre à 85 km/h', 5);
  }
  function leave() {
    const c = active; if (!c) return; if (!c.grounded || c.vel.length() > 2.5) return say('Pose-toi et arrête-toi avant de descendre');
    for (const [s, d] of [[-1, 0], [1, 0], [-1, 2], [1, 2], [-1, -3], [1, -3]]) {
      const x = c.pos.x + Math.cos(c.yaw) * c.door * s + Math.sin(c.yaw) * d, z = c.pos.z - Math.sin(c.yaw) * c.door * s + Math.cos(c.yaw) * d, y = world.groundAt(x, z, c.pos.y + 1.4, 0.8), wet = level(x, z);
      if (Math.max(y, wet) < c.pos.y - 1.6 || top(x, z) > Math.max(y, wet) + 1.2) continue;
      if (c.type === 'avion' && y < wet && [[-1, 0], [1, 0]].some(([q]) => { const px = c.pos.x + Math.cos(c.yaw) * 3.4 * q, pz = c.pos.z - Math.sin(c.yaw) * 3.4 * q, h = world.groundAt(px, pz, 2, 1); if (h > 0.5 && h < 2.2) { player.leave(px, h, pz, c.yaw); return true; } return false; })) return done();
      player.leave(x, Math.max(y, wet - 1.15), z, c.yaw); return done();
    }
    say('Impossible de descendre ici : cherche un endroit dégagé');
  }
  function done() { active.thr = 0; active = null; keys.clear(); camera.fov = 58; camera.near = 0.15; camera.updateProjectionMatrix(); pipe.state.reset = true; $('vol').hidden = true; $('help').hidden = false; $('helpvol').hidden = true; }
  for (const c of crafts) { c.spot = { x: 0, z: 0, r: c.reach, label: () => `Piloter ${c.name}`, action: () => board(c) }; world.interactables.push(c.spot); }

  function impact(c, v) {
    if (v < 1.5) return; shake = Math.min(1.4, shake + v * 0.07); sound.hit(v);
    if (v > 9 && !crash) { crash = 1.8; say('Appareil endommagé : retour à la base', 4); } else if (v > 3.5) say(c.type === 'avion' ? 'Contact brutal !' : 'Atterrissage brutal !');
  }
  const local = (c, x, z) => [c.pos.x + Math.cos(c.yaw) * x + Math.sin(c.yaw) * z, c.pos.z - Math.sin(c.yaw) * x + Math.cos(c.yaw) * z];
  /** Empêche de quitter la zone : demi-tour doux. */
  function fence(c, dt) { const r = Math.hypot(c.pos.x, c.pos.z); if (r < LIMIT) return 0; say('Limite de la zone : demi-tour', 1); const want = Math.atan2(-c.pos.x, -c.pos.z), d = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)); c.vel.x -= c.pos.x / r * dt * 6; c.vel.z -= c.pos.z / r * dt * 6; return Math.abs(d) < 0.4 ? 0 : -Math.sign(d); }

  // ------------------------------------------------------------- hélicoptère : stationnaire stabilisé, inclinaison = accélération
  function flyHelico(c, dt, t, on) {
    let ix = on ? k('KeyD') - k('KeyA') : 0; const iz = on ? k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') : 0, side = on ? k('ArrowRight') - k('ArrowLeft') : 0, up = on ? k('Space') - k('KeyC', 'ControlLeft') : 0, fast = on && k('ShiftLeft', 'ShiftRight');
    c.rpm = clamp(c.rpm + (on ? dt / 4.5 : -dt / 7), 0, 1); const lift = smoothstep(0.7, 0.98, c.rpm), sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
    let vf = c.vel.x * sn + c.vel.z * cs, vr = -c.vel.x * cs + c.vel.z * sn; ix = fence(c, dt) || ix;
    const air = c.grounded ? 0 : 1, storm = sky.state.rain, w = (n, s) => (noise2(t * s, n * 7.3) - 0.5) * 2;
    const tp = air * lift * (iz ? iz * (fast ? 0.5 : 0.36) : clamp(-vf * 0.04, -0.36, 0.36)) + air * w(1, 1.1) * (0.012 + storm * 0.05), tr = air * lift * (clamp(ix * vf * 0.02, -0.55, 0.55) + side * 0.34 + (ix || side ? 0 : clamp(-vr * 0.04, -0.25, 0.25))) + air * w(2, 0.9) * (0.012 + storm * 0.06);
    c.pitch += (tp - c.pitch) * ease(2.2, dt); c.roll += (tr - c.roll) * ease(2.4, dt); c.ctl.yaw = (c.ctl.yaw ?? 0) + (-ix * lerp(1.25, 0.72, clamp(vf / 35, 0, 1)) * air * lift - (c.ctl.yaw ?? 0)) * ease(3.2, dt); c.yaw += c.ctl.yaw * dt;
    vf += (Math.tan(c.pitch) * g0 * lift * air * 1.35 - vf * (0.095 + (iz ? 0 : 0.12))) * dt; vr += (Math.tan(c.roll) * g0 * lift * air - Math.tan(clamp(ix * vf * 0.02, -0.55, 0.55)) * g0 * lift * air - vr * 0.95) * dt;
    const sn2 = Math.sin(c.yaw), cs2 = Math.cos(c.yaw); c.vel.x = vf * sn2 - vr * cs2 + w(3, 0.5) * storm * 1.6 * dt; c.vel.z = vf * cs2 + vr * sn2 + w(4, 0.5) * storm * 1.6 * dt;
    let vy = up > 0 ? 8.5 : up < 0 ? -7.5 : 0; if (c.pos.y > CEILING) vy = Math.min(vy, -1); if (on && !up && c.grounded) vy = -0.5;
    c.vel.y += (vy - c.vel.y) * ease(1.7, dt) * lift - g0 * (1 - lift) * dt;
    const ox = c.pos.x, oy = c.pos.y, oz = c.pos.z, sp = c.vel.length(); c.pos.addScaledVector(c.vel, dt);
    let floor = -100; c.water = false; for (const [x, z] of [[1.1, 2.4], [-1.1, 2.4], [1.1, -1.4], [-1.1, -1.4], [0, 0.5]]) floor = Math.max(floor, top(...local(c, x, z)));
    const wl = level(c.pos.x, c.pos.z); if (wl > floor) { floor = wl; c.water = true; }
    if (floor - oy > 0.8 && !c.grounded) { c.pos.set(ox, Math.max(oy, c.pos.y), oz); impact(c, Math.hypot(c.vel.x, c.vel.z)); c.vel.multiplyScalar(-0.35); c.vel.y = Math.max(c.vel.y, 1); }
    else if (c.pos.y <= floor) { if (floor - oy > 0.8) { c.pos.set(ox, oy, oz); c.vel.set(0, Math.max(0, c.vel.y), 0); } else { if (!c.grounded) impact(c, -c.vel.y - 1.2); c.pos.y = floor; c.vel.y = Math.max(0, c.vel.y); c.grounded = true; const f = Math.exp(-dt * 4); c.vel.x *= f; c.vel.z *= f; } }
    else if (c.pos.y > floor + 0.06) c.grounded = false;
    // pales et queue : tout ce qui dépasse le plan du rotor repousse l'appareil
    if (c.rpm > 0.3 && !c.grounded) for (let i = 0; i < 9; i++) { const a = i / 8 * 6.283, tail = i === 8, [x, z] = local(c, tail ? 0 : Math.cos(a) * 5.2, tail ? -7.4 : Math.sin(a) * 5.2 + 0.15); if (top(x, z) < c.pos.y + (tail ? 1.5 : 3.35)) continue; tmp.set(c.pos.x - x, 0, c.pos.z - z).normalize(); const v = Math.max(0, -c.vel.dot(tmp)); c.vel.addScaledVector(tmp, v * 1.4 + 1.5); c.pos.addScaledVector(tmp, 0.1); if (v > 1) impact(c, 2 + v * 0.75); if (!crash) say('Attention aux pales !', 1.5); break; }
    c.height = c.pos.y - floor; c.float = clamp((c.float ?? 0) + (c.water && c.height < 7 ? dt * 1.6 : -dt * 0.7), 0, 1); c.speed = Math.hypot(c.vel.x, c.vel.z); c.climb = c.vel.y; c.g = sp;
  }

  // ------------------------------------------------------------- hydravion : portance selon la vitesse, décrochage, déjaugeage
  function flyAvion(c, dt, t, on) {
    let ix = on ? k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') : 0; const iz = on ? k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') : 0, fast = on && k('ShiftLeft', 'ShiftRight'), storm = sky.state.rain;
    c.thr = on ? clamp(c.thr + (fast ? 1.6 : (k('Space') - k('KeyC', 'ControlLeft')) * 0.55) * dt, 0, 1) : 0; c.rpm += ((on ? 0.24 + 0.76 * c.thr : 0) - c.rpm) * ease(on ? 2.2 : 0.8, dt); if (!on && c.rpm < 0.01) c.rpm = 0; ix = fence(c, dt) || ix;
    c.model.group.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ'); F.set(0, 0, 1).applyEuler(c.model.group.rotation);
    const v = c.vel.dot(F), sp = c.vel.length(), wl = level(c.pos.x, c.pos.z), h = c.pos.y - wl, wet = h < 0.06, VS = 21, lf = clamp((v / VS) ** 2, 0, 1), auth = clamp(v / 24, 0, 1) ** 2;
    let dv = (on ? clamp((c.rpm - 0.26) / 0.7, 0, 1) : 0) * 7.6 * (1 - clamp(v, 0, 90) / 118) - (0.0017 + (1 - c.thr) * 0.0013) * v * Math.abs(v) - Math.abs(c.roll) * 0.0004 * v * v;
    if (wet) dv -= Math.sign(v) * Math.min(Math.abs(v) * 0.5, 0.16 * Math.abs(v) * Math.exp(-((v / 13) ** 2)) + 0.022 * Math.abs(v) + (c.thr < 0.03 ? (on && k('KeyC', 'ControlLeft') ? 2.2 : 0.35) : 0));
    c.vel.addScaledVector(F, (dv - g0 * F.y * lf) * dt);
    // la trajectoire rejoint l'axe de l'avion d'autant mieux que l'air porte
    const spd = c.vel.length(); tmp.copy(F).multiplyScalar(spd * Math.sign(v || 1)); c.vel.lerp(tmp, ease(3.2 * Math.max(lf, 0.02), dt)); c.vel.y -= g0 * (1 - lf) * dt * (wet ? 0 : 1);
    if (wet) { const f = c.vel.dot(F); tmp.copy(F).multiplyScalar(f); const y = c.vel.y; c.vel.lerp(tmp, ease(2.5, dt)); c.vel.y = y; }
    const w = (n, s) => (noise2(t * s, n * 5.1) - 0.5) * 2, near = c.pos.y - Math.max(wl, 0), maxRoll = Math.min(1.05, Math.asin(clamp((near + 2.2) / 6.4, 0, 0.87)));
    c.ctl.pitch += (iz - c.ctl.pitch) * ease(6, dt); c.ctl.roll += (ix - c.ctl.roll) * ease(6, dt);
    if (!wet) {
      c.pitch += c.ctl.pitch * 0.85 * auth * dt; if (!iz) c.pitch += (-0.035 - c.pitch) * ease(0.55, dt) * auth; c.pitch += w(1, 1.4) * storm * 0.1 * dt;
      if (lf < 0.75) { c.pitch += (1 - lf) * 1.1 * dt; if (near > 3 && on) say('DÉCROCHAGE : pique et mets les gaz', 0.4); }
      c.pitch = clamp(c.pitch, -1.0, 1.0); if (c.pos.y > CEILING) c.pitch = Math.max(c.pitch, 0.08);
      c.roll += (clamp(ix * 1.0, -maxRoll, maxRoll) + w(2, 1.1) * storm * 0.12 - c.roll) * ease(2.1, dt) * Math.max(auth, 0.15); c.yaw -= Math.tan(c.roll) * g0 / Math.max(v, 16) * dt * lf;
    } else {
      const step = smoothstep(9, 19, v), want = -0.05 * clamp(v / 8, 0, 1) * (1 - step) + Math.min(0, iz) * 0.2 * auth; c.pitch += (want - c.pitch) * ease(2.4, dt); c.roll += (Math.sin(t * 0.8) * 0.012 * (1 + storm * 3) - c.roll) * ease(3, dt); c.yaw -= c.ctl.roll * lerp(0.62, 0.22, step) * clamp(v / 2.5, on && c.rpm > 0.2 ? 0.25 : 0, 1) * dt;
    }
    const ox = c.pos.x, oz = c.pos.z; c.pos.addScaledVector(c.vel, dt); const wl2 = level(c.pos.x, c.pos.z);
    c.water = c.pos.y - wl2 < 0.06;
    if (c.pos.y < wl2) { if (!wet && c.vel.y < 0) { const a = -c.vel.y; if (c.pitch > 0.22 && sp > 15) impact(c, 10); else impact(c, a - 1.2); } c.pos.y += (wl2 - c.pos.y) * ease(9, dt); if (c.vel.y < 0) c.vel.y *= Math.exp(-dt * 12); if (c.pitch > 0.1) c.pitch *= Math.exp(-dt * 5); }
    else if (c.water && lf < 0.9) c.pos.y += (wl2 - c.pos.y) * ease(3, dt);
    // relief, toits et arbres : fuselage, flotteurs, bouts d'aile
    const tilt = Math.sin(c.roll); for (const [x, z, y] of [[0, 0, 0.1], [1.36, 2.8, 0.2], [-1.36, 2.8, 0.2], [0, -5.2, 1.7], [6, 0.4, 2.9], [-6, 0.4, 2.9], [3, 0.4, 2.8], [-3, 0.4, 2.8]]) {
      const [wx, wz] = local(c, x, z), hgt = top(wx, wz), body = Math.abs(x) < 2; if (hgt < Math.max(0.35, c.pos.y + y + x * tilt)) continue;
      c.pos.x = ox; c.pos.z = oz; if (sp > 5) { impact(c, 4 + sp * 0.4); c.vel.multiplyScalar(-0.2); c.vel.y = Math.max(0, c.vel.y); } else { tmp.set(c.pos.x - wx, 0, c.pos.z - wz).normalize(); c.vel.multiplyScalar(0.2).addScaledVector(tmp, 0.5); if (body && c.pos.y < heightAt(c.pos.x, c.pos.z)) c.pos.y = heightAt(c.pos.x, c.pos.z); } break;
    }
    c.stuck = on && !c.grounded && sp < 4 ? (c.stuck ?? 0) + dt : 0; if (c.stuck > 1.5 && !crash) { crash = 1.8; say('Avion coincé : retour à la base', 4); }
    const flying = !c.grounded; c.grounded = c.water || c.pos.y < heightAt(c.pos.x, c.pos.z) + 0.3; if (c.grounded && !c.water && on && !crash) { if (flying) impact(c, 3 + sp * 0.2); if (!crash) say('Échoué ! R : retour à la base', 1); c.vel.multiplyScalar(Math.exp(-dt * 2)); } c.height = Math.max(0, c.pos.y - Math.max(wl2, heightAt(c.pos.x, c.pos.z))); c.speed = c.vel.length(); c.climb = c.vel.y;
  }

  // ------------------------------------------------------------- embruns et poussière
  const N = 900, seed = new Float32Array(N * 3); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(seed, 3));
  const PU = { uT: { value: 0 }, uC: { value: V() }, uK: { value: 0 }, uDir: { value: new THREE.Vector2() }, uMode: { value: 0 }, uCol: { value: new THREE.Color() }, uH: { value: 1 } };
  const spray = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: PU, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT, uK, uMode, uH; uniform vec3 uC; uniform vec2 uDir; varying float vA; void main(){ vec3 s = position; float a = fract(s.x + uT * (0.55 + s.y * 0.5)); vec3 p;
      if (uMode < 0.5) { float an = s.y * 6.283 + a * 0.5, r = 4.0 + a * 11.0 + s.z * 2.0; p = uC + vec3(cos(an) * r, a * a * 3.4 * (0.4 + s.z) + 0.1, sin(an) * r); vA = sin(a * 3.14) * uK * 0.055; }
      else { float sd = s.y < 0.5 ? -1.0 : 1.0; vec2 q = vec2(uDir.y, -uDir.x) * sd * (1.36 + a * (1.0 + s.z * 2.4)); float back = 0.5 - a * 9.0; p = uC + vec3(uDir.x * back + q.x, sin(a * 3.0) * (0.4 + s.z * 1.3) * uK, uDir.y * back + q.y); vA = (1.0 - a) * uK * 0.2; }
      vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = clamp((uMode < 0.5 ? 1.5 + a * 2.6 : 0.2 + a * 0.95) * uH / -m.z, 1.0, 260.0); }`,
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uCol, vA * smoothstep(1.0, 0.1, r)); }' }));
  spray.frustumCulled = false; spray.visible = false; spray.renderOrder = 5; scene.add(spray);
  function effects(t, dt) {
    const c = active ?? crafts.reduce((a, b) => a.rpm > b.rpm ? a : b), W = G.gWash.value, h = active?.type === 'helico' || c.type === 'helico' ? c.pos.y - Math.max(top(c.pos.x, c.pos.z) > c.pos.y ? c.pos.y : heightAt(c.pos.x, c.pos.z), level(c.pos.x, c.pos.z)) : 0;
    W.set(c.pos.x, c.pos.y - h, c.pos.z, c.type === 'helico' ? smoothstep(0.35, 1, c.rpm) * smoothstep(20, 3, h) : 0);
    const wake = c.type === 'avion' && c.water ? smoothstep(1.5, 14, c.speed) : 0; G.gWake.value.set(c.pos.x, c.pos.z, Math.sin(c.yaw), Math.cos(c.yaw)); G.gWakeK.value += (wake - G.gWakeK.value) * ease(2, dt);
    const overWater = heightAt(c.pos.x, c.pos.z) < 0, k1 = c.type === 'helico' ? W.w * (overWater ? 1 : 0.4) : wake; spray.visible = k1 > 0.02; if (!spray.visible) return;
    PU.uT.value = t; PU.uC.value.set(c.pos.x, c.type === 'helico' ? W.y : c.pos.y, c.pos.z); PU.uK.value = k1; PU.uMode.value = c.type === 'helico' ? 0 : 1; PU.uDir.value.set(Math.sin(c.yaw), Math.cos(c.yaw)); PU.uH.value = pipe.state.low.y / (2 * Math.tan(camera.fov * Math.PI / 360));
    const L = G.gSunCol.value, amb = 1 / (sky.exposure * 14); PU.uCol.value.setRGB(L.r * 0.13 + amb * 1.6, L.g * 0.13 + amb * 1.8, L.b * 0.13 + amb * 2); if (!overWater) PU.uCol.value.multiply(new THREE.Color(0.75, 0.62, 0.45));
  }

  // ------------------------------------------------------------- caméras
  function snap() { camPos.set(0, 1e5, 0); }
  function view(c, dt) {
    const m = c.model.group; m.updateMatrixWorld(); look.idle += dt; const fast = clamp(c.speed / 60, 0, 1);
    if (cockpit) {
      if (look.idle > 4) look.yaw *= Math.exp(-dt * 1.5);
      camera.position.copy(c.model.eye).applyMatrix4(m.matrixWorld); const q = m.getWorldQuaternion(new THREE.Quaternion()); camera.quaternion.setFromEuler(new THREE.Euler(-(look.pitch + (c.type === 'helico' ? 0.12 : 0.1) - c.pitch * 0.45), look.yaw + Math.PI, 0, 'YXZ')).premultiply(q);
      setCam(66, 0.06);
    } else {
      if (look.idle > 3 && c.speed > 4) { look.yaw *= Math.exp(-dt * 1.3); look.pitch += (0.2 - look.pitch) * ease(0.8, dt); }
      const d = Math.atan2(Math.sin(c.yaw - camYaw), Math.cos(c.yaw - camYaw)); camYaw += d * ease(3, dt); const yw = camYaw + look.yaw, dist = c.dist * look.zoom * (1 + fast * 0.12), y0 = 2.2, aim = tmp.copy(c.pos); aim.y += y0;
      const want = V(aim.x - Math.sin(yw) * Math.cos(look.pitch) * dist, aim.y + Math.sin(look.pitch) * dist, aim.z - Math.cos(yw) * Math.cos(look.pitch) * dist);
      want.y = Math.max(want.y, level(want.x, want.z) + 0.6, top(want.x, want.z) + 0.8);
      if (camPos.y > 9e4) camPos.copy(want).sub(c.pos); else camPos.lerp(want.sub(c.pos), ease(9, dt)); camera.position.copy(c.pos).add(camPos); camera.up.set(0, 1, 0); camera.lookAt(aim.x + Math.sin(c.yaw) * 1.5, aim.y + 0.8, aim.z + Math.cos(c.yaw) * 1.5); camera.rotateZ(-c.roll * 0.12);
      setCam(58 + fast * 12, 0.4);
    }
    const s = shake * 0.05 + (c.type === 'helico' ? c.rpm * 0.0012 : c.rpm * 0.0015) * (cockpit ? 1.6 : 1); camera.rotateX((Math.random() - 0.5) * s); camera.rotateY((Math.random() - 0.5) * s);
  }
  function setCam(fov, near) { if (Math.abs(camera.fov - fov) > 0.05 || camera.near !== near) { camera.fov += (fov - camera.fov) * 0.12; camera.near = near; camera.updateProjectionMatrix(); } }

  // ------------------------------------------------------------- instruments
  const hud = $('vol').getContext('2d'); let tick = 0;
  function instruments(c) {
    const g = hud, W = 760, H = 150; g.setTransform(1, 0, 0, 1, 0, 0); const r = g.canvas.width / W; g.scale(r, r); g.clearRect(0, 0, W, H); const hdg = ((Math.PI - c.yaw) * 180 / Math.PI % 360 + 360) % 360, font = (s, b = 600) => { g.font = `${b} ${s}px system-ui, sans-serif`; };
    g.fillStyle = 'rgba(8,16,22,.62)'; g.beginPath(); g.roundRect(0, 26, W, H - 26, 12); g.fill();
    // bande de cap
    g.save(); g.beginPath(); g.roundRect(W / 2 - 190, 0, 380, 30, 8); g.fillStyle = 'rgba(8,16,22,.78)'; g.fill(); g.clip(); g.textAlign = 'center'; for (let i = -7; i <= 7; i++) { const a = Math.round(hdg / 10) * 10 + i * 10, x = W / 2 + (a - hdg) * 3.4, n = (a + 360) % 360; g.fillStyle = n % 90 ? 'rgba(255,255,255,.75)' : '#ffc62e'; g.fillRect(x, 23, 1.5, n % 30 ? 4 : 7); if (n % 30 === 0) { font(12); g.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'O' }[n] ?? n, x, 17); } } g.restore(); g.fillStyle = '#ffc62e'; g.beginPath(); g.moveTo(W / 2 - 5, 34); g.lineTo(W / 2 + 5, 34); g.lineTo(W / 2, 27); g.fill();
    horizon(g, W / 2, 92, 48, c.pitch, c.roll);
    const cell = (x, t, v, u, col = '#fff') => { g.textAlign = 'center'; font(11, 500); g.fillStyle = 'rgba(255,255,255,.62)'; g.fillText(t, x, 56); font(31, 700); g.fillStyle = col; g.fillText(v, x, 94); font(12, 500); g.fillStyle = 'rgba(255,255,255,.62)'; g.fillText(u, x, 114); };
    const kmh = c.speed * 3.6; cell(70, 'VITESSE', Math.round(kmh), 'km/h', c.type === 'avion' && !c.grounded && kmh < 85 ? '#ff6a4a' : '#fff'); cell(180, 'HAUTEUR', c.height < 10 ? Math.max(0, c.height).toFixed(1) : Math.round(c.height), 'mètres', !c.grounded && c.height < 6 && c.climb < -3 ? '#ff6a4a' : '#fff'); cell(262, 'VARIO', (c.climb > 0.05 ? '+' : '') + c.climb.toFixed(1), 'm/s');
    const bar = (x, t, v, col) => { font(11, 500); g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,.62)'; g.fillText(t, x, 56); g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.roundRect(x - 34, 66, 68, 12, 6); g.fill(); g.fillStyle = col; g.beginPath(); g.roundRect(x - 34, 66, Math.max(6, 68 * v), 12, 6); g.fill(); font(16, 700); g.fillStyle = '#fff'; g.fillText(`${Math.round(v * 100)} %`, x, 100); };
    bar(500, c.type === 'helico' ? 'ROTOR' : 'GAZ', c.type === 'helico' ? c.rpm : c.thr, c.type === 'helico' && c.rpm < 0.9 ? '#ffb02e' : '#49d17d'); cell(604, 'ALTITUDE', Math.round(c.pos.y), 'mètres'); font(12, 600); g.textAlign = 'center'; g.fillStyle = c.lamp ? '#ffe28a' : 'rgba(255,255,255,.35)'; g.fillText('PROJECTEUR', 700, 72); g.fillStyle = c.grounded ? '#49d17d' : 'rgba(255,255,255,.35)'; g.fillText(c.grounded && c.water ? 'SUR L’EAU' : 'POSÉ', 700, 98);
    if (noteT > 0) { $('note').textContent = note; $('note').hidden = false; } else $('note').hidden = true;
    $('vol').hidden = $('helpvol').hidden = cockpit;
    // écrans de bord, une image sur quatre et seulement s'ils sont visibles
    if (tick++ % 4 || (!cockpit && look.zoom > 1.2)) return; const p = c.model.panel.g; p.fillStyle = '#05080a'; p.fillRect(0, 0, 1024, 256); p.textAlign = 'center';
    for (let i = 0; i < 4; i++) { p.strokeStyle = '#2b343a'; p.lineWidth = 4; p.strokeRect(i * 256 + 6, 6, 244, 244); }
    horizon(p, 128, 128, 104, c.pitch, c.roll);
    const dial = (x, v, max, txt, unit) => { p.strokeStyle = '#7f8d96'; p.lineWidth = 3; for (let i = 0; i <= 10; i++) { const a = 2.36 + i * 0.471; p.beginPath(); p.moveTo(x + Math.cos(a) * 100, 128 + Math.sin(a) * 100); p.lineTo(x + Math.cos(a) * 86, 128 + Math.sin(a) * 86); p.stroke(); } const a = 2.36 + clamp(v / max, 0, 1) * 4.71; p.strokeStyle = '#ffc62e'; p.lineWidth = 7; p.beginPath(); p.moveTo(x, 128); p.lineTo(x + Math.cos(a) * 80, 128 + Math.sin(a) * 80); p.stroke(); p.fillStyle = '#fff'; p.font = '700 44px system-ui'; p.fillText(txt, x, 200); p.fillStyle = '#8fa1ab'; p.font = '600 22px system-ui'; p.fillText(unit, x, 226); };
    dial(384, kmh, 260, Math.round(kmh), 'km/h'); dial(640, c.pos.y, 650, Math.round(c.pos.y), 'm');
    // carte mobile
    p.save(); p.beginPath(); p.rect(774, 8, 240, 240); p.clip(); p.fillStyle = '#0b2b3c'; p.fillRect(768, 0, 256, 256); p.translate(896, 128); p.rotate(c.yaw - Math.PI); p.fillStyle = '#3f8f55'; for (const [x, z, rx, rz] of world.isles) { p.beginPath(); p.ellipse((x - c.pos.x) * 0.22, (z - c.pos.z) * 0.22, rx * 0.22, rz * 0.22, 0, 0, 7); p.fill(); } p.restore(); p.fillStyle = '#ffc62e'; p.beginPath(); p.moveTo(896, 112); p.lineTo(906, 140); p.lineTo(886, 140); p.fill(); p.fillStyle = '#fff'; p.font = '700 26px system-ui'; p.fillText(`${Math.round(hdg)}°`, 896, 40);
    c.model.panel.tex.needsUpdate = true; c.model.panel.mesh.material.emissiveIntensity = 0.55 / sky.exposure;
  }

  // ------------------------------------------------------------- moteurs synthétisés
  const sound = { ready: false,
    init() {
      const a = world.audio?.(); if (!a || this.ready) return; const { ctx, master } = a; this.ctx = ctx; this.ready = true; const gain = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
      this.out = gain(0); this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 6000; this.lp.connect(this.out).connect(master);
      const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nb = nb;
      const osc = (type, f, v) => { const o = ctx.createOscillator(), n = gain(v); o.type = type; o.frequency.value = f; o.connect(n).connect(this.lp); o.start(); return { o, n }; }, noise = (type, f, q) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), n = gain(0); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(n).connect(this.lp); s.start(); return { b, n }; };
      this.low = osc('sawtooth', 40, 0); this.mid = osc('square', 80, 0); this.whine = osc('triangle', 900, 0); this.thump = noise('lowpass', 170, 1.2); this.hiss = noise('bandpass', 1500, 0.5);
      this.lfo = ctx.createOscillator(); this.lfo.type = 'sawtooth'; this.lfoG = gain(0); this.lfo.connect(this.lfoG).connect(this.thump.n.gain); this.lfo.start();
    },
    update() {
      if (!this.ready) this.init(); if (!this.ready) return; const c = active ?? crafts.reduce((a, b) => a.rpm > b.rpm ? a : b), T = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, T, 0.06), d = camera.position.distanceTo(c.pos), r = c.rpm;
      set(this.out.gain, r < 0.01 ? 0 : 0.5 / (1 + (d / 45) ** 2)); set(this.lp.frequency, cockpit ? 1100 : 9000 / (1 + d / 90));
      if (c.type === 'helico') { set(this.low.o.frequency, 30 + r * 58); set(this.low.n.gain, 0.05 * r); set(this.mid.n.gain, 0); set(this.whine.o.frequency, 300 + r * 1500); set(this.whine.n.gain, 0.035 * r); set(this.lfo.frequency, 2 + r * 21); set(this.thump.n.gain, 0.9 * r * r); set(this.lfoG.gain, 0.95 * r * r); set(this.thump.b.frequency, 130 + r * 90 + c.speed * 1.5); set(this.hiss.n.gain, 0.07 * r + c.speed * 0.0008); }
      else { set(this.low.o.frequency, 22 + r * 74); set(this.mid.o.frequency, 11 + r * 37); set(this.low.n.gain, 0.2 * r + 0.05); set(this.mid.n.gain, 0.09 * r + 0.03); set(this.whine.n.gain, 0); set(this.lfo.frequency, 11 + r * 37); set(this.thump.n.gain, 0.4 * r); set(this.lfoG.gain, 0.4 * r); set(this.thump.b.frequency, 220 + r * 260); set(this.hiss.n.gain, 0.05 * r + c.speed * 0.0014); }
    },
    hit(v) { if (!this.ready) return; const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(), n = this.ctx.createGain(), T = this.ctx.currentTime; s.buffer = this.nb; b.type = 'lowpass'; b.frequency.value = 420; n.gain.setValueAtTime(Math.min(0.8, v * 0.08), T); n.gain.exponentialRampToValueAtTime(0.001, T + 0.45); s.connect(b).connect(n).connect(this.out); s.start(T); s.stop(T + 0.5); },
  };

  return {
    crafts, helico, avion, board, leave, release() { const c = active; done(); reset(c); c.rpm = 0; c.lamp = false; }, get active() { return active; }, get cockpit() { return cockpit; }, set cockpit(v) { cockpit = v; if (v) { look.yaw = 0; look.pitch = 0; } snap(); }, get look() { return look; },
    setKeys(l) { keys.clear(); l.forEach(x => keys.add(x)); },
    place(c, x, y, z, yaw, speed = 0) { c.pos.set(x, y, z); c.yaw = yaw; c.pitch = c.roll = 0; c.vel.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(speed); c.grounded = false; c.rpm = 1; c.thr = 0.7; camYaw = yaw; noteT = 0; snap(); pipe.state.reset = true; },
    /** Avance les deux appareils ; renvoie la position suivie quand on pilote. */
    update(dt, t) {
      noteT -= dt; shake *= Math.exp(-dt * 4);
      if (crash > 0) { crash = Math.max(0, crash - dt); fade = crash > 0.6 ? Math.min(1, fade + dt * 1.6) : fade; if (crash <= 0.6 && active) { if (fade > 0.95) { reset(active); snap(); camYaw = active.yaw; pipe.state.reset = true; } fade = Math.max(0, fade - dt * 2); } } else fade = Math.max(0, fade - dt * 2);
      pipe.state.fade = fade; const n = Math.max(1, Math.ceil(dt / 0.02)), night = sky.night, sunUp = 1 - sky.uniforms.uNight.value;
      for (const c of crafts) {
        const on = c === active && !(crash > 0.6); for (let i = 0; i < n; i++) (c.type === 'helico' ? flyHelico : flyAvion)(c, dt / n, t, on);
        const m = c.model.group; m.position.copy(c.pos); m.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ'); m.updateMatrixWorld(); c.model.animate(dt, t, c.rpm, night, c.lamp && c.rpm > 0.05, sunUp, c.ctl, c.float); c.spot.x = c.pos.x; c.spot.z = c.pos.z;
        // le personnage à pied ne traverse pas les appareils
        if (!active && !player.state.free) { const p = player.state.pos, dx = p.x - c.pos.x, dz = p.z - c.pos.z, [hw, hd, oz] = c.box; let lx = dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw), lz = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw) - oz; if (Math.abs(p.y - c.pos.y) < 2.4 && Math.abs(lx) < hw && Math.abs(lz) < hd) { if (hw - Math.abs(lx) < hd - Math.abs(lz)) lx = Math.sign(lx || 1) * hw; else lz = Math.sign(lz) * hd; const [x, z] = local(c, lx, lz + oz); p.x = x; p.z = z; } }
      }
      // projecteur : suit le regard dehors, l'axe de l'appareil dans le cockpit
      const c = active ?? helico, lit = c.lamp && c.rpm > 0.05; G.gSpotCol.value[1].setRGB(1, 0.95, 0.84).multiplyScalar(lit ? (0.12 + night * 0.88) * 8000 : 0);
      if (lit) { const m = c.model.group, o = c.type === 'helico' ? V(0.3, 0.42, 2.5) : V(2.4, 3.07, 0.96), d = V(0, c.type === 'helico' ? -0.55 : -0.16, 1).normalize().applyQuaternion(m.quaternion); if (!cockpit && c.type === 'helico') { camera.getWorldDirection(tmp); tmp.y = Math.min(tmp.y - 0.12, -0.34); d.lerp(tmp.normalize(), 0.75).normalize(); } G.gSpotPos.value[1].copy(o.applyMatrix4(m.matrixWorld)); G.gSpotDir.value[1].copy(d); if (c.model.pod) c.model.pod.lookAt(tmp.copy(G.gSpotPos.value[1]).add(d)); }
      effects(t, dt); sound.update(); if (!active) return null;
      view(active, dt); instruments(active); player.sit(cockpit); pipe.state.movers = [helico.model.group, player.holder, avion.model.group];
      return active.pos;
    },
  };
}
