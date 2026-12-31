// Quelques vraies lumières pour des dizaines de lampes : les plus proches sont allumées, les autres attendent leur tour.
import * as THREE from 'three';
import { HALOS } from './post.js';
import { G } from './materials.js';
import { MOOD } from './sky.js';

export function createLights(scene, world, post, quality) {
  const N = { low: 4, med: 6, high: 7, ultra: 9 }[quality], slots = Array.from({ length: N }, () => { const l = new THREE.PointLight(0xffffff, 0, 10, 2); scene.add(l); return { l, lamp: null, k: 0 }; }), flash = new THREE.PointLight(0xffc27a, 0, 26, 2); scene.add(flash);
  // lanterne sourde du joueur : seul projecteur à ombres portées
  const spot = new THREE.SpotLight(0xffb469, 0, 26, 0.62, 0.55, 1.7); spot.castShadow = true; spot.shadow.mapSize.setScalar(quality === 'low' ? 512 : 1024); spot.shadow.camera.near = 0.25; spot.shadow.camera.far = 26; spot.shadow.bias = -0.0016; spot.shadow.normalBias = 0.02; spot.shadow.radius = 2.6; spot.shadow.needsUpdate = true; scene.add(spot, spot.target);
  const S = post.state; S.beam.light = spot; let fl = 0, flMax = 1; const cam = new THREE.Vector3(), fwd = new THREE.Vector3();
  return {
    spot, slots, on: false,
    muzzle(p, k = 1) { flash.position.copy(p); fl = flMax = 0.07 * k; flash.color.set(0xffb870); flash.userData.k = k; },
    blast(p, k = 1, dur = 0.5) { flash.position.copy(p); fl = flMax = dur; flash.color.set(0xff7a30); flash.userData.k = k; },
    update(dt, t, camera) {
      camera.getWorldPosition(cam); camera.getWorldDirection(fwd);
      const score = q => { const dx = q.x - cam.x, dy = q.y - cam.y, dz = q.z - cam.z, d = Math.hypot(dx, dy, dz), f = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / (d + 0.01); return q.off || d > 60 ? 0 : q.power * q.reach / (d * d + 14) * (f > -0.2 || d < q.reach ? 1 : 0.25); };
      const ranked = world.lamps.map(q => [score(q), q]).filter(a => a[0] > 0.02).sort((a, b) => b[0] - a[0]), want = new Set(ranked.slice(0, N).map(a => a[1])), keep = new Set(ranked.slice(0, N + 2).map(a => a[1])), used = new Set();
      for (const s of slots) if (s.lamp && keep.has(s.lamp)) used.add(s.lamp);
      const free = [...want].filter(q => !used.has(q));
      for (const s of slots) {
        if (s.lamp && !used.has(s.lamp)) { s.k -= dt * 5; if (s.k <= 0) { s.lamp = null; s.k = 0; } }
        if (!s.lamp && free.length) { s.lamp = free.shift(); s.k = 0; }
        if (s.lamp && used.has(s.lamp)) s.k = Math.min(1, s.k + dt * 4); else if (s.lamp && want.has(s.lamp)) s.k = Math.min(1, s.k + dt * 4);
        const q = s.lamp; if (!q) { s.l.intensity = 0; continue; }
        const f = q.pulse ? 0.25 + 0.9 * G.gPulse.value : 1 - q.flicker * (0.5 + 0.3 * Math.sin(t * 11 + q.phase) + 0.25 * Math.sin(t * 23.7 + q.phase * 2) + 0.2 * Math.sin(t * 5.1 + q.phase)) * (q.flicker > 0.5 && Math.sin(t * 1.7 + q.phase) > 0.55 ? 1.35 : 1);
        s.l.position.set(q.x + Math.sin(t * 9 + q.phase) * 0.012 * (q.flicker > 0.2 ? 6 : 1), q.y, q.z + Math.cos(t * 7.3 + q.phase) * 0.012 * (q.flicker > 0.2 ? 6 : 1)); s.l.color.copy(q.color); s.l.distance = q.reach * 1.5; s.l.intensity = q.power * Math.max(0.05, f) * s.k;
      }
      fl = Math.max(0, fl - dt); const fk = fl > 0 ? (fl / flMax) : 0; flash.intensity = fk * fk * 38 * (flash.userData.k || 1);
      S.halos.forEach((h, i) => { const s = i < N ? slots[i].l : i === N ? flash : null; if (!s || s.intensity <= 0) { h.c.set(0, 0, 0); return; } h.p.set(s.position.x, s.position.y, s.position.z, 1); h.c.set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity); });
      spot.intensity = this.on ? 84 * MOOD.lamp : 0; S.beam.on = this.on ? 34 * MOOD.lamp : 0; spot.castShadow = true; spot.shadow.autoUpdate = this.on;
      void HALOS;
    },
    aim(pos, dir) { spot.position.copy(pos); spot.target.position.copy(pos).addScaledVector(dir, 5); spot.updateMatrixWorld(); spot.target.updateMatrixWorld(); S.beam.pos.copy(pos); S.beam.dir.copy(dir); },
  };
}
