// Le joueur : déplacement, souffle, vie, regard.
import * as THREE from 'three';
import { clamp, damp, lerp, TAU } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Player {
  constructor(camera, world, audio) { Object.assign(this, { camera, world, audio }); this.pos = V(); this.vel = V(); this.reset(); }
  reset(x = -66, z = 1.2, yaw = -Math.PI / 2) { this.pos.set(x, this.world.floor(x, z), z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.hp = 100; this.stam = 1; this.loud = 0; this.t = 0; this.bobP = 0; this.bobK = 0; this.landK = 0; this.eye = 1.68; this.crouch = false; this.ground = true; this.recP = 0; this.recY = 0; this.shake = 0; this.hurtT = 9; this.lantern = false; this.speed = 0; this.roll = 0; this.medkits = 0; this.sprinting = false; this.healT = 0; this.dead = 0; this.vy = 0; this.cave = 0; }
  kick(p, y) { this.recP += p; this.recY += y; }
  noise(r) { this.loud = Math.max(this.loud, r); }
  update(dt, I, aiming) {
    this.t += dt; const alive = this.hp > 0, w = this.world; this.loud = Math.max(0, this.loud - dt * 60); this.hurtT += dt;
    if (alive) { this.yaw -= I.lookX; this.pitch = clamp(this.pitch - I.lookY, -1.5, 1.5); } this.yaw += this.recY * Math.min(1, dt * 14); this.pitch = clamp(this.pitch + this.recP * Math.min(1, dt * 14), -1.5, 1.5); this.recP *= Math.exp(-14 * dt); this.recY *= Math.exp(-14 * dt);
    const f = alive ? I.fwd : 0, s = alive ? I.side : 0, l = Math.hypot(f, s) || 1, low = I.crouch && alive; this.crouch = low; this.sprinting = alive && I.sprint && f > 0.1 && !aiming && !low && this.stam > 0.02 && !this.winded; if (this.sprinting) { this.stam = Math.max(0, this.stam - dt / 6.5); if (this.stam <= 0.02) this.winded = true; } else { this.stam = Math.min(1, this.stam + dt / 5); if (this.stam > 0.35) this.winded = false; }
    const max = (this.sprinting ? 5.7 : aiming ? 1.9 : low ? 1.7 : 3.35) * (f < 0 ? 0.8 : 1) * (this.hurtT < 0.5 ? 0.7 : 1), k = Math.min(1, Math.hypot(f, s)), c = Math.cos(this.yaw), n = Math.sin(this.yaw), wx = (-n * f + c * s) / l * max * k, wz = (-c * f - n * s) / l * max * k, acc = this.ground ? 11 : 2.2; this.vel.x = damp(this.vel.x, wx, acc, dt); this.vel.z = damp(this.vel.z, wz, acc, dt);
    const steps = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / 0.12)), ox = this.pos.x, oz = this.pos.z; for (let i = 0; i < steps; i++) { const px = this.pos.x, pz = this.pos.z, f0 = w.floor(px, pz); this.pos.x += this.vel.x * dt / steps; this.pos.z += this.vel.z * dt / steps; w.push(this.pos, 0.32, this.pos.y, this.pos.y + (low ? 1.1 : 1.75)); const f1 = w.floor(this.pos.x, this.pos.z); if (f1 - Math.max(f0, this.pos.y) > 0.46) { this.pos.x = px; this.pos.z = pz; break; } }
    this.speed = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-4); if (this.speed < this.vel.length() * 0.5) { this.vel.x = (this.pos.x - ox) / Math.max(dt, 1e-4); this.vel.z = (this.pos.z - oz) / Math.max(dt, 1e-4); }
    const g = w.floor(this.pos.x, this.pos.z); if (alive && I.jump && this.ground && !low && this.stam > 0.08) { this.vy = 4.1; this.ground = false; this.stam -= 0.07; this.audio?.play('jump'); }
    if (!this.ground || this.pos.y - g > 0.5) { this.ground = false; this.vy -= 12.5 * dt; this.pos.y += this.vy * dt; if (this.pos.y <= g && this.vy <= 0) { this.pos.y = g; this.ground = true; this.landK = clamp(-this.vy / 6, 0.2, 1.4); if (this.vy < -8.5) this.hurt((-this.vy - 8.5) * 9); this.vy = 0; this.audio?.step(this.floorMat(), 1.3); } } else { this.pos.y = damp(this.pos.y, g, 16, dt); }
    this.landK = damp(this.landK, 0, 8, dt); const mv = this.ground ? clamp(this.speed / 3.4, 0, 1.5) : 0; this.bobK = damp(this.bobK, mv, 8, dt); const pb = this.bobP; this.bobP += this.speed * dt * (this.sprinting ? 1.75 : 2.15); if (this.ground && this.speed > 0.6 && Math.floor(pb / Math.PI) !== Math.floor(this.bobP / Math.PI)) { this.audio?.step(this.floorMat(), low ? 0.35 : this.sprinting ? 1.2 : 0.75); this.noise(low ? 2 : this.sprinting ? 13 : 6); this.onStep?.(this.sprinting); }
    // la vie remonte seule jusqu'au quart supérieur le plus proche
    if (alive && this.hurtT > 6 && this.hp < 100) { const cap = Math.min(100, Math.ceil(this.hp / 25 - 0.001) * 25); if (this.hp < cap) this.hp = Math.min(cap, this.hp + dt * 5); }
    this.shake = damp(this.shake, 0, 2.6, dt); if (!alive) this.dead += dt; const h = alive ? (low ? 1.02 : 1.68) : lerp(1.6, 0.26, clamp(this.dead * 1.15, 0, 1) ** 2); this.eye = damp(this.eye, h, alive ? 10 : 30, dt); this.roll = damp(this.roll, alive ? -s * 0.012 * k : 1.05 * clamp(this.dead * 1.1, 0, 1), alive ? 7 : 6, dt);
    const S = this.shake * this.shake, j = q => Math.sin(this.t * q) * S, cam = this.camera; cam.position.set(this.pos.x + c * Math.cos(this.bobP) * 0.018 * this.bobK, this.pos.y + this.eye - Math.abs(Math.sin(this.bobP)) * 0.032 * this.bobK - this.landK * 0.10 + j(47) * 0.03, this.pos.z - n * Math.cos(this.bobP) * 0.018 * this.bobK); cam.rotation.set(this.pitch + j(41) * 0.03, this.yaw + j(37) * 0.025, this.roll + j(31) * 0.03, 'YXZ'); cam.updateMatrixWorld();
  }
  floorMat() { const { x, z, y } = { x: this.pos.x, z: this.pos.z, y: this.pos.y }; if (x > 64) return 'pierre'; const w = this.world; return w.floor(x, z) - w.bare(x, z) > 0.08 ? 'bois' : (void y, 'terre'); }
  hurt(d) { if (this.hp <= 0) return; this.hp = Math.max(0, this.hp - d); this.hurtT = 0; this.shake = Math.min(1.4, this.shake + 0.35 + d * 0.012); this.onHurt?.(d); if (this.hp <= 0) this.onDeath?.(); }
}
void TAU;
