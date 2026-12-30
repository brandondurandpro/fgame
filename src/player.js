// Third-person rescue swimmer: walk, run, jump, wade, swim (crawl / treading water) and a free camera.
import * as THREE from 'three';
import { gltf } from './assets.js';
import { buildRescuer } from './rescuer.js';
import { POOL, WORLD, GROUND, heightAt, inRect } from './layout.js';
import { waveHeight } from './ocean.js';
import { clamp, lerp } from './util.js';

const R = 0.34;
export function waterLevelAt(x, z) {
  if (inRect(x, z, POOL)) return POOL.level;
  if (inRect(x, z, POOL, 6)) return -100;
  return heightAt(x, z) < 1.2 ? waveHeight(x, z) : -100;
}

export async function createPlayer(scene, camera, world, dom) {
  const file = await gltf('assets/character/Soldier.glb');
  const model = file.scene;
  const suit = buildRescuer(model);
  const holder = new THREE.Group(), body = new THREE.Group();
  body.add(model); holder.add(body); scene.add(holder);
  model.position.y = -1; body.position.y = 1;          // pivot at the hips for swimming

  const mixer = new THREE.AnimationMixer(model);
  const clip = n => mixer.clipAction(file.animations.find(a => a.name === n));
  const actions = { idle: clip('Idle'), walk: clip('Walk'), run: clip('Run') };
  for (const a of Object.values(actions)) { a.play(); a.setEffectiveWeight(0); }
  actions.idle.setEffectiveWeight(1);
  const bone = n => model.getObjectByName('mixamorig' + n);
  const B = {};
  for (const s of ['Left', 'Right']) for (const n of ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot']) B[s + n] = bone(s + n);

  B.Neck = bone('Neck'); B.Head = bone('Head');
  const keys = new Set();
  const state = {
    pos: new THREE.Vector3(-206, GROUND, 66), vy: 0, heading: 0, speed: 0, swimming: false, free: false,
    yaw: Math.PI * 0.75, pitch: 0.16, dist: 4.6, freePos: new THREE.Vector3(), phase: 0, lean: 0,
  };
  const input = { x: 0, z: 0 };

  addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
    if (e.code === 'KeyF' && !e.repeat) {
      state.free = !state.free;
      if (state.free) state.freePos.copy(camera.position);
    }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  dom.addEventListener('click', () => dom.requestPointerLock?.());
  addEventListener('mousemove', e => {
    if (document.pointerLockElement !== dom && !(e.buttons & 1)) return;
    state.yaw -= e.movementX * 0.0023;
    state.pitch = clamp(state.pitch + e.movementY * 0.0021, -1.35, 1.35);
  });
  addEventListener('wheel', e => { state.dist = clamp(state.dist * (e.deltaY > 0 ? 1.12 : 0.9), 1.6, 14); }, { passive: true });

  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  /** Rotate `b` so that the segment towards `child` points along the world direction `dir`. */
  function aim(b, child, dir, weight = 1) {
    b.updateWorldMatrix(true, true);
    b.getWorldPosition(v1); child.getWorldPosition(v2).sub(v1).normalize();
    q1.setFromUnitVectors(v2, dir.clone().normalize());
    b.getWorldQuaternion(q2);
    const target = q1.multiply(q2);
    b.parent.getWorldQuaternion(q2).invert();
    b.quaternion.slerp(q2.multiply(target), weight);
  }
  function swimPose(dt, moving) {
    state.phase += dt * (moving ? 3.6 : 2.4);
    const f = new THREE.Vector3(Math.sin(state.heading), 0, Math.cos(state.heading));
    const side = new THREE.Vector3(f.z, 0, -f.x);           // the swimmer's left
    const up = new THREE.Vector3(0, 1, 0);
    if (moving) aim(B.Neck, B.Head, new THREE.Vector3(f.x * 0.45, 0.9, f.z * 0.45));
    const mix = (a, b, c) => f.clone().multiplyScalar(a).addScaledVector(up, b).addScaledVector(side, c);
    ['Left', 'Right'].forEach((s, i) => {
      const k = i ? -1 : 1, p = state.phase + i * Math.PI;
      if (moving) {
        // front crawl: reach, pull under, recover over the surface
        const reach = Math.cos(p), drop = Math.sin(p);
        aim(B[s + 'Arm'], B[s + 'ForeArm'], mix(reach, -drop * 0.9, k * 0.28));
        aim(B[s + 'ForeArm'], B[s + 'Hand'], mix(reach + (drop < 0 ? 0.5 : -0.25), -drop * 0.6 - 0.25, k * 0.05));
        const kick = Math.sin(state.phase * 2.6 + i * Math.PI) * 0.28;
        aim(B[s + 'UpLeg'], B[s + 'Leg'], mix(-1, kick - 0.05, k * 0.08));
        aim(B[s + 'Leg'], B[s + 'Foot'], mix(-1, kick * 1.5 - 0.15, k * 0.06));
      } else {
        const sc = Math.sin(p) * 0.35;
        aim(B[s + 'Arm'], B[s + 'ForeArm'], mix(0.35 + sc, -0.35, k * 0.95));
        aim(B[s + 'ForeArm'], B[s + 'Hand'], mix(0.8, -0.15, k * (0.55 + sc)));
        aim(B[s + 'UpLeg'], B[s + 'Leg'], mix(0.45 + sc, -0.8, k * 0.25));
        aim(B[s + 'Leg'], B[s + 'Foot'], mix(-0.3, -1, k * (0.1 - sc)));
      }
    });
  }

  function findLedge(fx, fz) {
    for (let d = 0.6; d <= 2.2; d += 0.25) {
      const x = state.pos.x + fx * d, z = state.pos.z + fz * d;
      const g = world.groundAt(x, z, state.pos.y + 4, 0.5);
      if (g > waterLevelAt(state.pos.x, state.pos.z) - 0.4 && g < state.pos.y + 4.2) return [x + fx * 0.4, g, z + fz * 0.4];
    }
    return null;
  }

  function move(dt) {
    const p = state.pos;
    const k = c => keys.has(c) ? 1 : 0;
    input.x = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    input.z = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    const moving = !!(input.x || input.z);
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const level = waterLevelAt(p.x, p.z);
    const floor = world.groundAt(p.x, p.z, p.y);
    const depth = level - floor;
    state.swimming = depth > 1.3 && p.y < level - 0.9;
    const wading = !state.swimming && level - p.y > 0.45;
    const max = state.swimming ? (run ? 2.3 : 1.35) : wading ? (run ? 2.4 : 1.2) : (run ? 5.6 : 1.7);
    state.speed += ((moving ? max : 0) - state.speed) * Math.min(1, dt * 9);
    if (moving) {
      const a = state.yaw + Math.atan2(-input.x, input.z);
      let d = a - state.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
      state.heading += d * Math.min(1, dt * (state.swimming ? 4 : 12));
    }
    const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
    const ox = p.x, oz = p.z, steps = Math.ceil(state.speed * dt / 0.15) || 1;
    for (let s = 0; s < steps; s++) {
      p.x += fx * state.speed * dt / steps; p.z += fz * state.speed * dt / steps;
      world.resolve(p, R);
    }
    p.x = clamp(p.x, WORLD.x0 + 10, WORLD.x1 - 10); p.z = clamp(p.z, WORLD.z0 + 10, WORLD.z1 - 10);
    let g = world.groundAt(p.x, p.z, p.y);
    if (g - p.y > 0.65) { p.x = ox; p.z = oz; g = world.groundAt(p.x, p.z, p.y); }

    if (keys.has('Space')) {
      if (state.swimming) {
        const l = findLedge(fx, fz);
        if (l) { p.set(...l); state.vy = 0; state.swimming = false; }
      } else if (p.y - g < 0.05) state.vy = 3.6;
    }
    const lv = waterLevelAt(p.x, p.z);
    if (lv - g > 1.3 && p.y < lv - 0.85) {
      p.y += (lv - 1.3 - p.y) * Math.min(1, dt * 6); state.vy = 0;
      p.y = Math.max(p.y, g);
    } else {
      state.vy -= 9.81 * dt * (lv - p.y > 0.8 ? 0.25 : 1);
      if (lv - p.y > 0.8) state.vy *= 1 - Math.min(1, dt * 3);
      p.y += state.vy * dt;
      if (p.y <= g) { p.y = g; state.vy = 0; }
      else if (state.vy <= 0 && p.y - g < 0.35) p.y = Math.max(g, p.y - 4 * dt);
    }
  }

  return {
    state, holder,
    teleport(x, z, yaw, y) {
      state.pos.set(x, y ?? world.groundAt(x, z, 30, 40), z);
      const lv = waterLevelAt(x, z);
      if (lv - state.pos.y > 1.3) state.pos.y = lv - 1.3;
      state.heading = yaw; state.yaw = yaw; state.speed = 0; state.vy = 0;
    },
    setKeys(list) { keys.clear(); for (const k of list) keys.add(k); },
    update(dt) {
      if (state.free) {
        const k = c => keys.has(c) ? 1 : 0;
        const sp = (k('ShiftLeft') || k('ShiftRight') ? 90 : 16) * dt;
        const f = new THREE.Vector3(Math.sin(state.yaw) * Math.cos(state.pitch), -Math.sin(state.pitch), Math.cos(state.yaw) * Math.cos(state.pitch));
        const right = new THREE.Vector3(-Math.cos(state.yaw), 0, Math.sin(state.yaw));
        state.freePos.addScaledVector(f, (k('KeyW') - k('KeyS') + k('ArrowUp') - k('ArrowDown')) * sp)
          .addScaledVector(right, (k('KeyD') - k('KeyA') + k('ArrowRight') - k('ArrowLeft')) * sp);
        state.freePos.y += (k('Space') - k('KeyC')) * sp;
        camera.position.copy(state.freePos);
        camera.lookAt(state.freePos.clone().add(f));
      } else move(dt);

      const sw = state.swimming, moving = state.speed > 0.25;
      const w = { idle: 0, walk: 0, run: 0 };
      if (sw || state.speed < 0.15) w.idle = 1;
      else if (state.speed < 1.7) { w.walk = state.speed / 1.7; w.idle = 1 - w.walk; }
      else { w.run = clamp((state.speed - 1.7) / 3.2, 0, 1); w.walk = 1 - w.run; }
      for (const n in w) actions[n].setEffectiveWeight(lerp(actions[n].getEffectiveWeight(), w[n], Math.min(1, dt * 10)));
      actions.walk.timeScale = clamp(state.speed / 1.55, 0.6, 1.4); actions.run.timeScale = clamp(state.speed / 4.6, 0.7, 1.25);
      mixer.update(dt);
      suit.setSwimming(sw);

      state.lean = lerp(state.lean, sw ? (moving ? 1.18 : 0.22) : 0, Math.min(1, dt * 5));
      holder.position.copy(state.pos);
      holder.position.y += sw ? (moving ? 0.4 : 0.06) : 0;
      // the glTF soldier faces -z
      holder.rotation.y = state.heading;
      body.rotation.x = state.lean;
      model.rotation.y = Math.PI;
      if (sw) { holder.updateMatrixWorld(true); swimPose(dt, moving); }

      if (!state.free) {
        const target = state.pos.clone(); target.y += sw ? 1.35 : 1.55;
        const back = new THREE.Vector3(-Math.sin(state.yaw) * Math.cos(state.pitch), Math.sin(state.pitch), -Math.cos(state.yaw) * Math.cos(state.pitch));
        const right = new THREE.Vector3(-Math.cos(state.yaw), 0, Math.sin(state.yaw));
        target.addScaledVector(right, 0.35);
        let d = 0.5;
        for (; d < state.dist; d += 0.15) {
          const x = target.x + back.x * d, y = target.y + back.y * d, z = target.z + back.z * d;
          if (world.blocked(x, y, z)) { d = Math.max(0.6, d - 0.3); break; }
        }
        d = Math.min(d, state.dist);
        camera.position.copy(target).addScaledVector(back, d);
        const lv = waterLevelAt(camera.position.x, camera.position.z);
        if (camera.position.y < lv + 0.3) camera.position.y = lv + 0.3;
        camera.lookAt(target);
      }
      return state.free ? camera.position : state.pos;
    },
  };
}
