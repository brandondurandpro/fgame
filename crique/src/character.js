// Personnage (un jeune marin) entièrement modélisé et animé par code, avec caméra et déplacements.
import * as THREE from 'three';
import { heightAt, OUTER } from './layout.js';
import { waveHeight } from './ocean.js';
import { clamp, lerp } from '../../src/util.js';
import { figure } from './figure.js';

export function createPlayer(scene, camera, world, dom) {
  const F = figure(), holder = new THREE.Group(), body = new THREE.Group();
  F.root.position.y = -0.92; body.position.y = 0.92; body.add(F.root); holder.add(body); scene.add(holder);
  const keys = new Set();
  const state = { pos: new THREE.Vector3(0, 2, 24), vy: 0, heading: Math.PI, speed: 0, swimming: false, free: false, yaw: Math.PI, pitch: 0.2, dist: 4.2, freePos: new THREE.Vector3(), phase: 0, t: 0 };
  addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
    if (e.code === 'KeyF' && !e.repeat && !state.riding) { state.free = !state.free; if (state.free) state.freePos.copy(camera.position); }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  dom.addEventListener('click', () => dom.requestPointerLock?.());
  addEventListener('mousemove', e => {
    if (state.riding || (document.pointerLockElement !== dom && !(e.buttons & 1))) return;
    state.yaw -= e.movementX * 0.0023; state.pitch = clamp(state.pitch + e.movementY * 0.0021, -1.3, 1.3);
  });
  addEventListener('wheel', e => { if (!state.riding) state.dist = clamp(state.dist * (e.deltaY > 0 ? 1.12 : 0.9), 1.5, 12); }, { passive: true });
  const level = (x, z) => heightAt(x, z) < 0.6 ? waveHeight(x, z) : -100;
  const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0;

  function move(dt) {
    const p = state.pos, ix = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), iz = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    const moving = !!(ix || iz), run = k('ShiftLeft', 'ShiftRight');
    state.swimming = level(p.x, p.z) - world.groundAt(p.x, p.z, p.y) > 1.15 && p.y < level(p.x, p.z) - 0.8;
    const max = state.swimming ? (run ? 2.4 : 1.4) : run ? 5.4 : 1.8;
    state.speed += ((moving ? max : 0) - state.speed) * Math.min(1, dt * 9);
    if (moving) { let d = state.yaw + Math.atan2(-ix, iz) - state.heading; state.heading += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 11); }
    const fx = Math.sin(state.heading), fz = Math.cos(state.heading), ox = p.x, oz = p.z, steps = Math.ceil(state.speed * dt / 0.12) || 1;
    for (let i = 0; i < steps; i++) { p.x += fx * state.speed * dt / steps; p.z += fz * state.speed * dt / steps; world.resolve(p); }
    p.x = clamp(p.x, -OUTER, OUTER); p.z = clamp(p.z, -OUTER, OUTER);
    let g = world.groundAt(p.x, p.z, p.y);
    if (g - p.y > 0.6) { p.x = ox; p.z = oz; g = world.groundAt(p.x, p.z, p.y); }
    if (k('Space')) {
      if (state.swimming) {
        for (let d = 0.5; d < 2.2; d += 0.2) {
          const x = p.x + fx * d, z = p.z + fz * d, top = world.groundAt(x, z, p.y + 4, 0.5);
          if (top > level(p.x, p.z) - 0.2 && top < p.y + 4) { p.set(x + fx * 0.35, top, z + fz * 0.35); state.vy = 0; state.swimming = false; break; }
        }
      } else if (p.y - g < 0.05) state.vy = 3.7;
    }
    const lv = level(p.x, p.z);
    if (lv - g > 1.15 && p.y < lv - 0.75) { p.y = Math.max(g, p.y + (lv - 1.15 - p.y) * Math.min(1, dt * 6)); state.vy = 0; }
    else {
      state.vy -= 9.81 * dt; if (lv - p.y > 0.8) state.vy *= 1 - Math.min(1, dt * 4);
      p.y += state.vy * dt;
      if (p.y <= g) { p.y = g; state.vy = 0; } else if (state.vy <= 0 && p.y - g < 0.35) p.y = Math.max(g, p.y - 4 * dt);
    }
  }

  function animate(dt) {
    const sw = state.swimming, v = state.speed, run = clamp((v - 1.8) / 3, 0, 1), w = sw ? 0 : clamp(v / 1.4, 0, 1);
    state.phase += dt * (sw ? 3.6 : 3.2 + v * 1.55) * (sw || v > 0.1 ? 1 : 0); state.t += dt;
    const s = Math.sin(state.phase), breath = Math.sin(state.t * 1.8) * 0.012;
    F.spine.rotation.set(breath + run * 0.22 * w, s * 0.1 * w, 0);
    F.hips.position.y = 0.94 + Math.abs(Math.cos(state.phase)) * (0.03 + run * 0.05) * w - 0.03 * w;
    F.neck.rotation.x = sw && v > 0.3 ? -0.9 : -run * 0.15;
    for (const [n, side] of [['L', 1], ['R', -1]]) {
      const ph = state.phase + (side > 0 ? 0 : Math.PI), a = Math.sin(ph);
      F['leg' + n].rotation.set(-a * (0.5 + run * 0.35) * w, 0, 0);
      F['shin' + n].rotation.x = (Math.max(0, Math.cos(ph)) * (0.8 + run * 0.8) + 0.05) * w;
      F['arm' + n].rotation.set(a * (0.4 + run * 0.5) * w, 0, side * 0.08);
      F['fore' + n].rotation.x = -(0.15 + run * 1.2 * w + Math.max(0, -a) * 0.3 * w);
      if (sw && v > 0.3) {             // crawl
        F['arm' + n].rotation.set(-((ph) % (Math.PI * 2)) - Math.PI, 0, side * 0.2);
        F['fore' + n].rotation.x = -0.35;
        F['leg' + n].rotation.x = Math.sin(state.phase * 2.5 + (side > 0 ? 0 : Math.PI)) * 0.3; F['shin' + n].rotation.x = 0.2;
      } else if (sw) {                 // sur place
        F['arm' + n].rotation.set(-0.5, 0, side * (1.2 + a * 0.35)); F['fore' + n].rotation.x = -0.6;
        F['leg' + n].rotation.x = -0.3 + a * 0.35; F['shin' + n].rotation.x = 0.7 + Math.cos(ph) * 0.3;
      }
    }
    F.eyes.forEach(e => e.rotation.set(Math.sin(state.t * 0.9) * 0.03, Math.round(Math.sin(state.t * 0.6) * 1.4) * 0.07, 0));
    body.rotation.x = lerp(body.rotation.x, sw ? (v > 0.3 ? 1.3 : 0.15) : 0, Math.min(1, dt * 5));
  }

  return {
    state, holder, body, F,
    teleport(x, z, yaw) { state.pos.set(x, world.groundAt(x, z, 40, 40), z); const l = level(x, z); if (l - state.pos.y > 1.15) state.pos.y = l - 1.15; state.heading = state.yaw = yaw; state.speed = state.vy = 0; },
    /** S'installe dans un appareil : posture assise, solidaire de la cabine. */
    ride(group, seat, type) {
      Object.assign(state, { riding: true, free: false, speed: 0, swimming: false }); keys.clear(); group.add(holder); holder.position.copy(seat); holder.rotation.set(0, 0, 0); body.rotation.x = 0;
      F.spine.rotation.set(-0.06, 0, 0); F.hips.position.y = 0.94; F.neck.rotation.x = 0.05; F.detail(false);
      for (const [n, s] of [['L', 1], ['R', -1]]) { F['leg' + n].rotation.set(-1.42, 0, s * 0.1); F['shin' + n].rotation.x = 1.15; F['arm' + n].rotation.set(-0.62, 0, s * 0.1); F['fore' + n].rotation.x = type === 'avion' ? -1.0 : -0.85; }
    },
    sit(inside) { holder.visible = !inside; },
    leave(x, y, z, yaw) { scene.add(holder); holder.visible = true; Object.assign(state, { riding: false, vy: 0, speed: 0, heading: yaw, yaw }); state.pos.set(x, y, z); body.rotation.x = 0; F.hips.position.y = 0.94; },
    setKeys(l) { keys.clear(); l.forEach(c => keys.add(c)); },
    update(dt) {
      if (state.riding) return state.pos;
      if (state.free) {
        const sp = (k('ShiftLeft', 'ShiftRight') ? 45 : 11) * dt;
        const f = new THREE.Vector3(Math.sin(state.yaw) * Math.cos(state.pitch), -Math.sin(state.pitch), Math.cos(state.yaw) * Math.cos(state.pitch));
        const right = new THREE.Vector3(-Math.cos(state.yaw), 0, Math.sin(state.yaw));
        state.freePos.addScaledVector(f, (k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown')) * sp).addScaledVector(right, (k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft')) * sp);
        state.freePos.y += (k('Space') - k('KeyC')) * sp;
        camera.position.copy(state.freePos); camera.lookAt(f.add(state.freePos));
      } else move(dt);
      animate(dt);
      holder.position.copy(state.pos);
      holder.position.y += state.swimming ? (state.speed > 0.3 ? 0.2 : -0.12) : 0;
      holder.rotation.y = state.heading;
      if (!state.free) {
        const target = state.pos.clone(); target.y += 1.45;
        target.x -= Math.cos(state.yaw) * 0.35; target.z += Math.sin(state.yaw) * 0.35;
        const back = new THREE.Vector3(-Math.sin(state.yaw) * Math.cos(state.pitch), Math.sin(state.pitch), -Math.cos(state.yaw) * Math.cos(state.pitch));
        let d = 0.6;
        for (; d < state.dist; d += 0.15) if (world.blocked(target.x + back.x * d, target.y + back.y * d, target.z + back.z * d)) { d -= 0.3; break; }
        camera.position.copy(target).addScaledVector(back, clamp(d, 0.6, state.dist));
        camera.position.y = Math.max(camera.position.y, level(camera.position.x, camera.position.z) + 0.3);
        camera.lookAt(target);
      }
      F.detail(camera.position.distanceToSquared(holder.position) < 81);
      return state.free ? camera.position : state.pos;
    },
  };
}
