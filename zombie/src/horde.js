// La horde : comportements, démarches, attaques, blessures et morts.
import * as THREE from 'three';
import { Rig, B, buildHats, wrap } from './rig.js';
import { undeadMaterial } from './materials.js';
import { rng, clamp, lerp, damp, sstep, TAU, noise2 } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), r = rng(20261), t1 = V(), t2 = V();
/** Caractères : vie, vitesses, dégâts. weight : part de chacun selon l'avancement. */
export const TYPES = {
  marcheur: { hp: 100, speed: [0.75, 1.25], dmg: 14, reach: 1.35, kinds: ['cowboy', 'femme', 'notable', 'mineur'], pitch: 1 },
  coureur: { hp: 70, speed: [3.4, 4.3], dmg: 10, reach: 1.35, kinds: ['maigre'], pitch: 1.35 },
  mineur: { hp: 165, speed: [0.95, 1.45], dmg: 18, reach: 1.4, kinds: ['mineur'], pitch: 0.85 },
  enfle: { hp: 260, speed: [0.65, 0.85], dmg: 24, reach: 1.5, kinds: ['gros'], pitch: 0.65, bursts: true },
  contremaitre: { hp: 2600, speed: [1.6, 2.1], dmg: 38, reach: 2.5, kinds: ['contremaitre'], pitch: 0.45, scale: 1.42, boss: true },
};
const CLOTH = [[0.62, 0.55, 0.45], [0.30, 0.34, 0.42], [0.46, 0.24, 0.19], [0.36, 0.35, 0.27], [0.72, 0.66, 0.56], [0.27, 0.23, 0.20]], PANTS = [[0.24, 0.21, 0.19], [0.27, 0.30, 0.37], [0.38, 0.29, 0.20], [0.20, 0.19, 0.19]];

/** Pioche du contremaître, tenue dans la main droite. */
function buildPick(M) { const g = new THREE.Group(), h = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.020, 0.98, 10), M.gorewood), s = new THREE.Shape(); s.moveTo(-0.40, -0.09); s.quadraticCurveTo(-0.18, 0.035, 0, 0.040); s.quadraticCurveTo(0.18, 0.035, 0.40, -0.09); s.quadraticCurveTo(0.17, -0.005, 0, -0.028); s.quadraticCurveTo(-0.17, -0.005, -0.40, -0.09); const e = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 14 }); e.translate(0, 0, -0.011); for (const x of [e, h.geometry]) { x.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(x.attributes.position.count * 3).fill(0.5), 3)); } const k = new THREE.Mesh(e, M.goresteel); k.position.y = 0.44; for (const m of [h, k]) { m.castShadow = m.receiveShadow = true; g.add(m); } return g; }

export class Horde {
  constructor({ scene, T, M, world, nav, geos, gore, quality }) {
    Object.assign(this, { scene, T, M, world, nav, geos, gore, quality }); this.list = []; this.dead = []; this.mats = []; this.hats = buildHats(); this.maxDead = { low: 5, med: 8, high: 12, ultra: 16 }[quality]; this.debris = []; this.t = 0; this.kills = 0; this.events = {}; this.lodAt = { low: 1.8, med: 2.6, high: 3.6, ultra: 9 }[quality];
  }
  material() { const m = this.mats.pop() || undeadMaterial(this.T); return m; }
  uniforms(m) { return m.userData.u; }
  makeRig(kind, { boss = false, hat = r() < 0.6 } = {}) {
    const m = this.material(), u = m.userData.u; u.uSeed.value = r() * 10; u.uGore.value = 0; u.uGlow.value = boss ? 0.9 : 0.16; u.uCloth.value[0].set(1, 1, 1); u.uCloth.value[1].setRGB(...r.pick(CLOTH)); u.uCloth.value[2].setRGB(...r.pick(PANTS)); if (boss) u.uCloth.value[1].setRGB(0.20, 0.17, 0.15);
    const R = new Rig(this.geos[kind], m, { hat: hat ? this.hats[kind] : null, hatMat: this.M.hat, gore: this.gore, goreMat: this.M.gore }); return R;
  }
  spawn(type, x, z, { yaw = r() * TAU, rise = false, alert = false, kind } = {}) {
    const T = TYPES[type], k = kind || r.pick(T.kinds), R = this.makeRig(k, { boss: T.boss, hat: T.boss || r() < 0.65 }), s = (T.scale || 1) * (T.boss ? 1 : r.range(0.95, 1.06)); R.root.scale.setScalar(s);
    const z0 = { type, T, kind: k, rig: R, pos: V(x, this.world.floor(x, z), z), yaw, sp: 0, max: r.range(...T.speed), hp: T.hp, hp0: T.hp, state: rise ? 'rise' : alert ? 'chase' : 'idle', t: 0, phase: r(), seed: r() * 100, limp: r() < 0.45 ? (r() < 0.5 ? 0 : 1) : -1, scale: s, parts: {}, cool: 0, think: r() * 0.3, dir: V(), moan: r.range(0.5, 5), stag: 0, vel: V(), lean: 0, reachK: 0, look: 0, alive: true, dist: 99, home: { x, z }, dy: 0, armK: [r.range(0, 0.35), r.range(0, 0.35)], bobSeed: r() };
    if (T.boss) { z0.pick = buildPick(this.M); R.bones[B.handR].add(z0.pick); z0.pick.position.set(-0.05, -0.075, 0.0); z0.pick.rotation.set(Math.PI / 2 - 0.1, 0, 0.0); }
    R.root.position.copy(z0.pos); this.scene.add(R.root); this.list.push(z0); this.animate(z0, 0.016); return z0;
  }
  /** Bruit entendu par les morts alentour. */
  noise(x, z, radius) { for (const m of this.list) if (m.alive && m.state === 'idle' && Math.hypot(m.pos.x - x, m.pos.z - z) < radius) { m.wake = Math.min(m.wake ?? 9, r.range(0.05, 0.8)); } }

  update(dt, player, camera) {
    this.t += dt; const P = player.pos, alive = this.list;
    for (const z of alive) this.think(z, dt, player);
    // les corps ne se superposent pas
    for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) { const a = alive[i], b = alive[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, m = 0.62 * (a.scale + b.scale) / 2, d2 = dx * dx + dz * dz; if (d2 > m * m || d2 < 1e-8) continue; const d = Math.sqrt(d2), k = (m - d) / d * 0.5 * Math.min(1, dt * 9), wa = b.T.boss ? 1.9 : a.T.boss ? 0.1 : 1; a.pos.x -= dx * k * wa; a.pos.z -= dz * k * wa; b.pos.x += dx * k * (2 - wa); b.pos.z += dz * k * (2 - wa); }
    for (const z of alive) { const d = Math.hypot(z.pos.x - P.x, z.pos.z - P.z), min = 0.30 + 0.34 * z.scale; if (d < min && d > 1e-4 && z.state !== 'rise') { z.pos.x += (z.pos.x - P.x) / d * (min - d); z.pos.z += (z.pos.z - P.z) / d * (min - d); } this.world.push(z.pos, 0.28 * z.scale, z.pos.y, z.pos.y + 1.6); const f = this.world.floor(z.pos.x, z.pos.z); z.pos.y = Math.abs(f - z.pos.y) > 0.8 ? f : damp(z.pos.y, f, 12, dt); this.animate(z, dt, camera); }
    for (const c of this.dead) { c.t += dt; if (c.sink) { c.rig.root.position.y -= dt * 0.12; c.rig.skeleton && (c.sunk = (c.sunk || 0) + dt); } else if (!c.rig.frozen) { c.rig.ragdoll(dt); if (!c.pool && c.t > 0.9 && c.rig.rag) { c.pool = true; const p = c.rig.rag.P[1]; this.events.pool?.(p.x, p.z, c.kind); } } this.lod(c.rig, camera, 0.6); }
    if (this.dead.length > this.maxDead) { const c = this.dead.find(q => !q.sink); if (c) c.sink = true; } for (let i = this.dead.length - 1; i >= 0; i--) if (this.dead[i].sunk > 3.5) { this.free(this.dead[i].rig); this.dead.splice(i, 1); }
    for (let i = this.debris.length - 1; i >= 0; i--) { const o = this.debris[i]; o.t += dt; if (!o.rest) { o.v.y -= 9.8 * dt; o.m.position.addScaledVector(o.v, dt); o.m.rotation.x += o.w.x * dt; o.m.rotation.z += o.w.z * dt; const f = this.world.floor(o.m.position.x, o.m.position.z) + o.h; if (o.m.position.y < f) { o.m.position.y = f; o.v.y *= -0.3; o.v.x *= 0.5; o.v.z *= 0.5; o.w.multiplyScalar(0.5); if (Math.abs(o.v.y) < 0.35) { o.rest = true; o.m.rotation.x = lerp(o.m.rotation.x, Math.round(o.m.rotation.x / Math.PI) * Math.PI, 0.9); o.m.rotation.z = lerp(o.m.rotation.z, Math.round(o.m.rotation.z / Math.PI) * Math.PI, 0.9); } } } if (o.t > 40) { o.m.removeFromParent(); this.debris.splice(i, 1); } }
  }
  lod(R, camera, k = 1) { if (!camera) return; t1.setFromMatrixPosition(camera.matrixWorld); const d = t1.distanceTo(R.root.position) * (camera.fov / 68), a = this.lodAt * k; R.setLod(d < a * (R.lod === 0 ? 1.1 : 1) ? 0 : 1); }
  free(R) { R.dispose(); this.mats.push(R.material); }
  clear() { for (const z of this.list) this.free(z.rig); for (const c of this.dead) this.free(c.rig); for (const o of this.debris) o.m.removeFromParent(); this.list.length = this.dead.length = this.debris.length = 0; }

  // ------------------------------------------------------------------ esprit
  think(z, dt, player) {
    const P = player.pos, dx = P.x - z.pos.x, dz = P.z - z.pos.z, d = Math.hypot(dx, dz), T = z.T; z.t += dt; z.cool -= dt; z.stag = Math.max(0, z.stag - dt); z.dist = d; let want = 0, face = null; const crawl = z.crawl, alive = player.hp > 0;
    z.moan -= dt; if (z.moan < 0 && z.state !== 'rise') { z.moan = z.state === 'idle' ? r.range(5, 13) : r.range(2.2, 7); if (d < 40) this.events.moan?.(z, z.state === 'idle' ? 0.5 : 1); }
    if (z.state === 'rise') { const D = z.T.boss ? 3.4 : 2.3; if (z.t < 1.6 && r() < dt * 26) this.events.dirt?.(z.pos.x, z.pos.y, z.pos.z); if (z.t > D) { z.state = 'chase'; z.t = 0; } return; }
    if (z.state === 'idle') {
      if (z.wake !== undefined) { z.wake -= dt; if (z.wake <= 0) { z.state = 'chase'; z.t = 0; this.events.alert?.(z); } }
      z.think -= dt; if (z.think < 0) { z.think = 0.35; const f = dx * Math.sin(z.yaw) + dz * Math.cos(z.yaw), sees = d < (player.crouch ? 9 : player.lantern ? 24 : 17) && (f > -0.1 * d || d < (player.crouch ? 1.6 : 4)), hears = d < player.loud; if (alive && (sees || hears) && (hears || this.world.clear(z.pos.x, z.pos.y + 1.5, z.pos.z, P.x, P.y + 1.4, P.z))) z.wake = r.range(0.1, 0.5); if (r() < 0.05) z.goal = { x: z.home.x + r.range(-3, 3), z: z.home.z + r.range(-3, 3) }; }
      if (z.goal) { const gx = z.goal.x - z.pos.x, gz = z.goal.z - z.pos.z; if (Math.hypot(gx, gz) < 0.4 || z.t > 14) { z.goal = null; z.t = 0; } else { face = Math.atan2(gx, gz); want = 0.35; } }
    } else if (z.state === 'chase') {
      z.think -= dt; if (z.think < 0) { z.think = 0.12 + Math.min(0.4, d * 0.012); const direct = d < 9 && Math.abs(P.y - z.pos.y) < 0.9 && this.world.clear(z.pos.x, z.pos.y + 0.55, z.pos.z, P.x, z.pos.y + 0.55, P.z) && this.world.clear(z.pos.x, z.pos.y + 1.2, z.pos.z, P.x, z.pos.y + 1.2, P.z); if (direct) z.dir.set(dx / d, 0, dz / d); else if (this.nav.dir(z.pos.x, z.pos.z, t1)) z.dir.set(t1.x, 0, t1.z); else z.dir.set(dx / d, 0, dz / d).multiplyScalar(0.4); }
      if (!alive) { want = 0; } else { face = Math.atan2(z.dir.x, z.dir.z); if (d < 1.6) face = Math.atan2(dx, dz); want = (crawl ? 0.62 : z.max * (T.boss && z.hp < z.hp0 * 0.45 ? 1.45 : 1)) * (z.dir.lengthSq() > 0.3 ? 1 : 0.5); if (d < T.reach * 0.62) want = 0; }
      const off = Math.abs(wrap(Math.atan2(dx, dz) - z.yaw)); if (alive && d < T.reach * 0.92 && off < 0.7 && z.cool <= 0 && z.stag <= 0 && Math.abs(P.y - z.pos.y) < 1.3) { z.state = 'attack'; z.t = 0; z.hit = false; z.arm = z.rig.lost.armR ? 0 : z.rig.lost.armL ? 1 : r() < 0.5 ? 0 : 1; if (T.boss) z.arm = 1; z.move = crawl ? 'agrippe' : T.boss ? (r() < 0.6 ? 'fauche' : 'ecrase') : z.rig.lost.armL && z.rig.lost.armR ? 'mord' : r() < 0.68 ? 'griffe' : 'mord'; this.events.attack?.(z); }
      if (T.boss && alive && d > 5 && d < 11 && z.cool <= 0 && r() < dt * 0.5) { z.state = 'charge'; z.t = 0; z.hit = false; this.events.attack?.(z, true); }
    } else if (z.state === 'charge') { face = z.t < 0.7 ? Math.atan2(dx, dz) : z.yaw; want = z.t < 0.7 ? 0 : 6.2; if (z.t > 0.7 && d < 1.9 && !z.hit) { z.hit = true; this.events.strike?.(z, T.dmg * 1.1, dx, dz, true); z.state = 'attack'; z.move = 'fauche'; z.arm = 1; z.t = 0.55; z.hit = true; } if (z.t > 2.3) { z.state = 'chase'; z.t = 0; z.cool = 1.2; }
    } else if (z.state === 'attack') {
      const [D, at] = { griffe: [1.05, 0.44], mord: [1.15, 0.50], agrippe: [1.3, 0.55], fauche: [1.55, 0.72], ecrase: [2.0, 1.05] }[z.move]; face = Math.atan2(dx, dz); want = z.t < at && d > 0.9 ? z.max * 0.55 : 0; if (z.t > at + 0.06) face = null;
      if (!z.hit && z.t >= at) { z.hit = true; const off = Math.abs(wrap(Math.atan2(dx, dz) - z.yaw)); if (d < T.reach * (z.move === 'ecrase' ? 1.25 : 1.12) && off < 0.95 && Math.abs(P.y - z.pos.y) < 1.4) this.events.strike?.(z, T.dmg * (z.move === 'mord' ? 1.35 : z.move === 'ecrase' ? 1.4 : 1), dx, dz, T.boss); else this.events.miss?.(z); if (z.move === 'ecrase') this.events.slam?.(z); }
      if (z.t > D) { z.state = 'chase'; z.t = 0; z.cool = r.range(0.15, 0.7); }
    }
    if (z.stag > 0) { want *= T.boss ? 0.6 : 0.12; }
    if (face !== null) { const turn = (z.state === 'attack' ? 5 : 2.2 + z.max * 1.1) * dt, w = wrap(face - z.yaw); z.yaw = wrap(z.yaw + clamp(w, -turn, turn)); z.lean = damp(z.lean, clamp(w, -1, 1) * 0.12, 5, dt); if (Math.abs(w) > 1.2) want *= 0.25; }
    z.sp = damp(z.sp, want, want > z.sp ? 3.5 : 7, dt); z.pos.x += Math.sin(z.yaw) * z.sp * dt; z.pos.z += Math.cos(z.yaw) * z.sp * dt; z.pos.x += z.vel.x * dt; z.pos.z += z.vel.z * dt; z.vel.multiplyScalar(Math.exp(-6 * dt));
  }

  // ------------------------------------------------------------------ corps
  animate(z, dt, camera) {
    const R = z.rig, s = z.scale, t = this.t + z.seed, root = R.root, run = sstep(1.8, 3.4, z.sp), T = z.T; root.position.copy(z.pos); root.rotation.set(0, z.yaw, 0); this.lod(R, camera); R.springs(dt);
    const n = (k, o = 0) => noise2(t * k, o + z.seed) - 0.5, near = R.lod === 0;
    if (z.crawl) return this.poseCrawl(z, dt, t);
    const stride = (lerp(0.55, 1.05, sstep(0.3, 1.6, z.sp)) + run * 1.35) * s, moving = z.sp > 0.06; if (moving) { const prev = z.phase; z.phase = (z.phase + z.sp * dt / stride) % 1; for (const o of [0, 0.5]) if (Math.floor(prev + o) !== Math.floor(prev + o + (z.phase - prev + 1) % 1)) this.events.step?.(z); }
    const duty = lerp(0.64, 0.40, run), k = sstep(0.05, 0.4, z.sp), feet = []; let lift = lerp(0.06, 0.20, run);
    for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1, ph = (z.phase + i * 0.5) % 1, half = stride * duty / 2 / s, limp = z.limp === i && run < 0.5; let fz, fy = 0.085, pt = 0; if (ph < duty) { const u = ph / duty; fz = lerp(half, -half, u); pt = sstep(0.75, 1, u) * 0.45 * (0.4 + run); fy += sstep(0.75, 1, u) * 0.035; } else { const u = (ph - duty) / (1 - duty), e = u * u * (3 - 2 * u); fz = lerp(-half, half, e); fy += Math.sin(u * Math.PI) * (limp ? 0.018 : lift) + 0.035 * (1 - u); pt = lerp(0.75, -0.25, sstep(0, 0.75, u)) * (limp ? 0.35 : 0.6 + run * 0.4); } const wx = (0.115 + (limp ? 0.045 : 0) + Math.sin(z.seed + i) * 0.02) * sg; const f = { x: wx, y: lerp(0.085, fy, k), z: lerp((i ? -0.07 : 0.09) * (1 + Math.sin(z.seed)), fz - 0.02 + run * 0.04, k), pitch: pt * k, yaw: sg * (0.16 + (limp ? 0.35 : 0)) * (1 - run * 0.7) }; if (near) { const c = Math.cos(z.yaw), sn = Math.sin(z.yaw), wxx = z.pos.x + (f.x * c + f.z * sn) * s, wz = z.pos.z + (-f.x * sn + f.z * c) * s; f.y += clamp((this.world.floor(wxx, wz) - z.pos.y) / s, -0.16, 0.24); } feet.push(f); }
    const sw = Math.sin(z.phase * TAU), c2 = Math.cos(z.phase * TAU * 2), hunch = lerp(0.20, 0.42, run) + 0.10 * Math.sin(z.seed * 3) + (T.boss ? 0.08 : 0), limpK = z.limp >= 0 && run < 0.5 ? (z.limp ? -1 : 1) * 0.05 : 0;
    const hips = { x: -sw * 0.030 * k * (1 - run * 0.5) + n(0.35, 3) * 0.05 * (1 - k), y: 0.905 - run * 0.055 - 0.02 * k * (0.5 + 0.5 * c2) - Math.abs(limpK) * 0.4, z: -0.02, pitch: 0.06 + run * 0.18, yaw: sw * 0.10 * k, roll: -sw * 0.05 * k + limpK * Math.max(0, sw) };
    const look = z.dist < 22 && z.state !== 'idle' ? 1 : 0; z.look = damp(z.look, look, 3, dt); const tw = Math.sin(t * 1.3) > 0.93 ? Math.sin(t * 41) * 0.10 : 0;
    const spine = [hunch * 0.5 + n(0.5, 7) * 0.12, -sw * 0.05 * k + z.lean, n(0.3, 11) * 0.16 + z.lean * 0.5], chest = [hunch * 0.5 + n(0.6, 17) * 0.10, -sw * 0.10 * k + z.lean, n(0.4, 21) * 0.14 - limpK], neck = [-hunch * 0.35 * z.look + 0.10 + n(0.5, 31) * 0.2, n(0.3, 37) * 0.4 * (1 - z.look * 0.6) + z.lean, n(0.22, 41) * 0.6 + tw], head = [-hunch * 0.45 * z.look + 0.02 + n(0.7, 43) * 0.18, n(0.4, 47) * 0.3 * (1 - z.look * 0.5), n(0.25, 53) * 0.35 + tw * 1.5]; let jaw = 0.10 + Math.max(0, n(0.8, 59)) * 0.5 + (z.voice || 0) * 0.4; z.voice = damp(z.voice || 0, 0, 1.6, dt);
    // bras : pendants, ou tendus vers la proie à l'approche
    z.reachK = damp(z.reachK, z.state === 'chase' && !T.boss ? sstep(9, 3, z.dist) * 0.85 + 0.12 : z.state === 'attack' ? 0.8 : 0, 2.4, dt);
    const arms = [0, 1].map(i => { const sg = i ? -1 : 1, q = clamp(z.reachK + z.armK[i] * (z.state === 'idle' ? 0.25 : 1), 0, 1), pump = Math.sin((z.phase + i * 0.5) * TAU), hang = V(sg * 0.30, -1, 0.10 - pump * (0.22 * k + run * 0.55)), hf = V(sg * 0.10, -1 + run * 0.9, 0.35 + run * 0.9 - pump * 0.2 * k), re = V(sg * (0.22 + n(0.5, 61 + i) * 0.4), -0.18 + n(0.6, 67 + i) * 0.5 + hunch * 0.6, 1), rf = V(-sg * 0.08 + n(0.7, 71 + i) * 0.35, 0.12 + n(0.8, 73 + i) * 0.5 + hunch * 0.5, 1); return { dir: hang.normalize().lerp(re.normalize(), q), fore: hf.normalize().lerp(rf.normalize(), q), twist: 0, roll: sg * lerp(0.2, 1.2, q), wrist: [0, 0, 0.12 + q * 0.35 + n(0.9, 79 + i) * 0.4], curl: 0.35 + n(1.1, 83 + i) * 0.7 }; });
    if (z.state === 'attack') {
      const { t: a, move, arm } = z, sg = arm ? -1 : 1, A = arms[arm], O = arms[1 - arm]; const key = (l, x) => { for (let i = 1; i < l.length; i++) if (x < l[i][0]) { const u = sstep(l[i - 1][0], l[i][0], x); return l[i - 1][1].map((v, j) => lerp(v, l[i][1][j], u)); } return l[l.length - 1][1]; };
      if (move === 'griffe') { const q = key([[0, [0.3, -0.3, 0.7]], [0.36, [1.0, 0.75, -0.25]], [0.50, [-0.45, 0.0, 1.0]], [0.68, [-0.65, -0.5, 0.7]], [1.05, [0.2, -0.3, 0.8]]], a), f = key([[0, [0, 0, 1]], [0.36, [0.35, 1.0, -0.05]], [0.50, [-0.3, 0.05, 1]], [0.68, [-0.8, -0.5, 0.5]], [1.05, [0, 0.1, 1]]], a), tw2 = key([[0, [0, 0]], [0.36, [0.55, -0.05]], [0.52, [-0.60, 0.30]], [1.05, [0, 0]]], a); A.dir.set(q[0] * sg, q[1], q[2]); A.fore.set(f[0] * sg, f[1], f[2]); A.wrist = [0, 0, -0.2]; A.curl = 0.55; chest[1] -= tw2[0] * sg; spine[1] -= tw2[0] * 0.5 * sg; chest[0] += tw2[1]; hips.z += tw2[1] * 0.3; jaw += 0.35; }
      else if (move === 'mord' || move === 'agrippe') { const q = key([[0, [0, 0]], [0.38, [-0.16, 0.3]], [0.54, [0.42, 1]], [0.80, [0.30, 0.7]], [1.15, [0, 0]]], a); spine[0] += q[0] * 0.7; chest[0] += q[0] * 0.5; neck[0] += q[0] * 0.3; head[0] -= q[0] * 0.9; hips.z += Math.max(0, q[0]) * 0.35; jaw += a < 0.56 ? 0.75 * q[1] + 0.2 : 0.05; for (const [i, x] of arms.entries()) { const g = i ? -1 : 1; x.dir.lerp(V(g * 0.25, 0.1, 1).normalize(), q[1]); x.fore.lerp(V(-g * 0.55, 0.05, 1).normalize(), q[1]); } }
      else if (move === 'fauche') { const q = key([[0, [0.3, -0.5, 0.5]], [0.58, [1.2, 0.35, -0.6]], [0.80, [-0.8, -0.1, 0.9]], [1.05, [-1.0, -0.4, 0.4]], [1.55, [0.2, -0.8, 0.3]]], a), w = key([[0, [0]], [0.58, [0.85]], [0.82, [-0.95]], [1.55, [0]]], a)[0]; A.dir.set(q[0] * sg, q[1], q[2]); A.fore.set(q[0] * sg * 1.1, q[1] - 0.05, q[2]); chest[1] -= w * sg; spine[1] -= w * 0.6 * sg; jaw += 0.5; O.dir.set(-sg * 0.5, -0.4, 0.7); }
      else if (move === 'ecrase') { const q = key([[0, [0.2, -0.5, 0.5, 0]], [0.85, [0.15, 1.2, -0.45, -0.35]], [1.08, [-0.1, -0.45, 1, 0.65]], [1.45, [-0.1, -0.5, 1, 0.60]], [2.0, [0.2, -0.8, 0.3, 0]]], a); A.dir.set(q[0] * sg, q[1], q[2]); A.fore.set(q[0] * sg, q[1] + 0.1, q[2]); O.dir.set(-q[0] * sg - 0.12 * -sg, q[1], q[2]); O.fore.set(sg * 0.35, q[1], q[2]); spine[0] += q[3] * 0.7; chest[0] += q[3] * 0.6; head[0] -= q[3] * 0.7; jaw += 0.5; }
    }
    if (T.boss && z.state === 'charge') { spine[0] += 0.25; arms[1].dir.set(-0.8, 0.3, -0.5); arms[1].fore.set(-0.6, 0.9, -0.2); jaw += 0.6; }
    if (T.boss && z.state !== 'attack' && z.state !== 'charge') { arms[1].dir.set(-0.32, -1, 0.12 + sw * 0.12); arms[1].fore.set(-0.22, -0.75, 0.55); }
    if (z.stag > 0) { const q = sstep(0, 0.25, z.stag); spine[0] -= 0.22 * q; for (const [i, a] of arms.entries()) a.dir.lerp(V((i ? -1 : 1) * 0.8, -0.2, 0.3), 0.6 * q); }
    if (z.state === 'rise') { const D = T.boss ? 3.4 : 2.3, u = z.t / D, up = sstep(0.05, 0.85, u); root.position.y = z.pos.y - (1 - up) * 1.62 * s; const w = 1 - sstep(0.7, 1, u); for (const [i, a] of arms.entries()) { const g = i ? -1 : 1, q = Math.sin(u * 14 + i * 2.2); a.dir.lerp(V(g * 0.45, 0.8 + q * 0.4, 0.5), w).normalize(); a.fore.lerp(V(g * 0.2, 0.5 - up * 1.1 + q * 0.3, 0.8), w).normalize(); a.curl = 0.8; } chest[1] += Math.sin(u * 14) * 0.25 * w; spine[2] += Math.sin(u * 14 + 1) * 0.18 * w; head[0] -= 0.4 * w; jaw += 0.4 * w; }
    R.pose({ hips, spine, chest, neck, head, jaw: clamp(jaw, 0.05, 1.0), arms, feet, knee: 0.10 + (T.kinds[0] === 'gros' ? 0.15 : 0) });
  }
  poseCrawl(z, dt, t) {
    z.crawlK = Math.min(1, (z.crawlK || 0) + dt * 2.2); z.phase = (z.phase + z.sp * dt / 0.62) % 1; const a = z.phase * TAU, sw = Math.sin(a), k = sstep(0, 1, z.crawlK), atk = z.state === 'attack' ? Math.sin(clamp(z.t / 1.3, 0, 1) * Math.PI) : 0, up = 1 - k;
    const arms = [0, 1].map(i => { const g = i ? -1 : 1, q = Math.sin(a + i * Math.PI), h = Math.max(0, Math.cos(a + i * Math.PI)); return { dir: V(g * (0.42 + 0.15 * h), 0.55 + q * 0.45 + atk * 0.5, 0.20 + h * 0.35 + atk * 0.4).normalize(), fore: V(g * 0.05, 0.85 + q * 0.25, 0.30 - h * 0.15 + atk * 0.4).normalize(), roll: g * 0.8, wrist: [0, 0, 0.35], curl: 0.45 }; });
    z.rig.pose({ hips: { x: sw * 0.03, y: lerp(0.62, 0.155, k), z: 0, pitch: lerp(0.5, 1.42, k), yaw: sw * 0.12, roll: 0 }, spine: [-0.18 + atk * -0.2, 0, sw * 0.12], chest: [-0.22 - atk * 0.2, 0, sw * 0.16], neck: [-0.40, 0, 0], head: [-0.50 - atk * 0.2, Math.sin(t) * 0.15, Math.sin(t * 0.7) * 0.2], jaw: 0.35 + atk * 0.4, arms, feet: [0, 1].map(i => ({ x: (i ? -1 : 1) * 0.13, y: 0.10, z: -0.80 + sw * 0.05 * (i ? 1 : -1) + up * 0.5, pitch: 1.2, yaw: (i ? -1 : 1) * 0.3 })), knee: 0.3 });
  }

  // ------------------------------------------------------------------ blessures
  /** Premier corps traversé par un rayon. */
  ray(o, d, max) {
    let best = null; const all = [...this.list, ...this.dead.filter(c => c.rig.rag && !c.sink)];
    for (const z of all) { const c = z.rig.root.position, tx = c.x - o.x, tz = c.z - o.z, l = d.x * d.x + d.z * d.z, u = clamp((tx * d.x + tz * d.z) / (l || 1), 0, max), ex = tx - d.x * u, ez = tz - d.z * u; if (ex * ex + ez * ez > 2.6 * (z.scale || 1) ** 2) continue; for (const k of z.rig.capsules()) { const h = raySeg(o, d, k.a, k.b, k.r * (z.scale || 1)); if (h > 0 && h < max && (!best || h < best.t)) best = { t: h, z, part: k.part }; } } return best;
  }
  /** Applique un coup. force : recul imprimé au corps ; big : arme capable d'arracher. */
  damage(z, part, dmg, dir, { force = 1, big = 0, point = null, boom = false } = {}) {
    if (!z.alive) { if (z.rig.rag) { z.rig.push(point || z.rig.rag.P[1], t1.copy(dir).multiplyScalar(force * 2.4), 0.6); if (big && part !== 'torso' && r() < big && z.rig.sever(part)) this.events.sever?.(z, part); } return { dead: true, already: true }; }
    const T = z.T, m = part === 'head' ? (T.boss ? 2.0 : 3.4) : part === 'torso' ? 1 : part.startsWith('arm') ? 0.55 : 0.65, D = dmg * m; z.hp -= D; z.parts[part] = (z.parts[part] || 0) + dmg; const u = z.rig.material.userData.u; u.uGore.value = Math.min(1, u.uGore.value + D / z.hp0 * 0.9);
    const c = Math.cos(z.yaw), s = Math.sin(z.yaw), lx = dir.x * c - dir.z * s, lz = dir.x * s + dir.z * c; z.rig.hit(lx, lz, clamp(force, 0, 2.2) * (T.boss ? 0.25 : 1), part === 'head'); if (z.state === 'idle') { z.state = 'chase'; z.t = 0; }
    if (!T.boss) { z.vel.x += dir.x * force * 1.5; z.vel.z += dir.z * force * 1.5; if (D > 34 || r() < D / 70) { z.stag = Math.max(z.stag, 0.35 + force * 0.18); if (z.state === 'attack' && z.t < 0.4) { z.state = 'chase'; z.t = 0; z.cool = 0.5; } } } else { z.poise = (z.poise || 0) + D; if (z.poise > 420) { z.poise = 0; z.stag = 1.5; if (z.state !== 'charge') { z.state = 'chase'; z.cool = 1.5; } this.events.moan?.(z, 1.4); } }
    let severed = null; if (!T.boss && part !== 'torso') { const lim = { head: 60, armL: 62, armR: 62, legL: 74, legR: 74 }[part] / (1 + big * 1.6); if (z.parts[part] >= lim && (part !== 'head' || z.hp <= 0) && r() < 0.35 + big && z.rig.sever(part)) severed = part; }
    if (severed) { this.events.sever?.(z, severed); if (severed.startsWith('leg') && z.hp > 0) { z.crawl = true; z.state = 'chase'; z.t = 0; z.max = 0.62; } } else if (part === 'head' && z.rig.hat && r() < 0.8) this.tossHat(z, dir);
    if (z.hp <= 0) { this.kill(z, dir, force, boom, point); return { dead: true, part, severed }; } return { dead: false, part, severed };
  }
  tossHat(z, dir) { const h = z.rig.dropHat(); if (!h) return; const m = h.matrixWorld.clone(); h.removeFromParent(); m.decompose(h.position, h.quaternion, h.scale); this.scene.add(h); this.debris.push({ m: h, v: V(dir.x * 1.6 + r.range(-0.6, 0.6), 2.4, dir.z * 1.6 + r.range(-0.6, 0.6)), w: V(r.range(-9, 9), 0, r.range(-9, 9)), t: 0, h: 0.012 }); }
  kill(z, dir, force = 1, boom = false, point = null) {
    z.alive = false; const i = this.list.indexOf(z); if (i >= 0) this.list.splice(i, 1); this.kills++; const v = V(Math.sin(z.yaw) * z.sp, 0, Math.cos(z.yaw) * z.sp).add(V(dir.x, 0.12, dir.z).multiplyScalar(force * (boom ? 5.5 : 1.9))); if (boom) v.y += 3.5 * force; v.x += r.range(-0.4, 0.4); v.z += r.range(-0.4, 0.4); if (z.pick) { z.pick.removeFromParent(); z.pick = null; }
    if (z.rig.hat && r() < 0.5) this.tossHat(z, dir); z.rig.startRagdoll(v, this.world); if (z.rig.root.scale.x !== 1) for (const k of z.rig.rag.L) void k; if (point) z.rig.push(point, V(dir.x, dir.y, dir.z).multiplyScalar(force * 3.2), 0.55); z.t = 0; this.dead.push(z); z.rig.material.userData.u.uGlow.value = 0.0; this.events.death?.(z, boom);
  }
  /** Souffle d'une explosion. */
  blast(p, radius, dmg) { let n = 0; for (const z of [...this.list]) { t2.set(z.pos.x - p.x, z.pos.y + 0.9 - p.y, z.pos.z - p.z); const d = t2.length(); if (d > radius) continue; const k = 1 - d / radius; if (!this.world.clear(p.x, p.y + 0.4, p.z, z.pos.x, z.pos.y + 1, z.pos.z)) continue; t2.normalize(); const wasAlive = z.alive; if (!z.T.boss && d < radius * 0.45) for (const q of ['legL', 'legR', 'armL', 'armR', 'head']) if (r() < 0.42 && z.rig.sever(q)) this.events.sever?.(z, q); this.damage(z, 'torso', dmg * (0.25 + k), t2.clone(), { force: 0.6 + k * 1.4, boom: true }); if (wasAlive && !z.alive) n++; } for (const c of this.dead) if (c.rig.rag) for (const q of [c.rig.rag.P[1]]) { t2.copy(q).sub(p); const d = t2.length(); if (d < radius) c.rig.push(q, t2.normalize().add(V(0, 0.6, 0)).multiplyScalar(6 * (1 - d / radius)), 1.4); } return n; }

  // ------------------------------------------------------------------ dépouilles du décor
  corpse({ kind, p, yaw = 0, pose }) {
    const R = this.makeRig(kind, { hat: pose === 'assis' && r() < 0.7 }), u = R.material.userData.u; u.uGlow.value = 0; u.uGore.value = 0.5; const j = (a = 0.2) => (r() - 0.5) * a, arm = (d, f, o = {}) => ({ dir: V(...d), fore: V(...f), roll: 0, wrist: [0, 0, j(0.8)], curl: 0.5 + j(0.6), ...o });
    if (pose === 'assis') R.pose({ hips: { x: 0, y: 0.125, z: 0, pitch: -0.34, yaw: j(), roll: j(0.1) }, spine: [0.22, 0, j()], chest: [0.24, j(), j(0.3)], neck: [0.42, j(0.5), j(0.7)], head: [0.38, j(0.4), j(0.5)], jaw: 0.4, arms: [arm([0.40, -0.92, 0.10], [0.15, -0.55, 0.8]), arm([-0.42, -0.9, 0.05], [-0.30, -0.75, 0.55])], feet: [{ x: 0.20, y: 0.09, z: 0.80, pitch: -1.2, yaw: 0.5 }, { x: -0.17, y: 0.09, z: 0.62, pitch: -0.9, yaw: -0.6 }], knee: 0.3 });
    else if (pose === 'ventre') R.pose({ hips: { x: 0, y: 0.125, z: 0, pitch: 1.50, yaw: 0, roll: 0 }, spine: [0.02, j(), j(0.3)], chest: [-0.04, j(0.3), j(0.3)], neck: [-0.05, 0.6, j()], head: [0, 0.55, 0.2], jaw: 0.3, arms: [arm([0.75, 0.65, 0.05], [0.25, 0.95, 0.02]), arm([-0.8, -0.35, 0.12], [-0.45, 0.85, 0.05])], feet: [{ x: 0.22, y: 0.07, z: -0.82, pitch: 1.35, yaw: 0.5 }, { x: -0.16, y: 0.07, z: -0.70, pitch: 1.3, yaw: -0.4 }], knee: 0.9 });
    else R.pose({ hips: { x: 0, y: 0.125, z: 0, pitch: -1.53, yaw: 0, roll: 0 }, spine: [0.02, 0, j(0.3)], chest: [0.05, j(), j(0.3)], neck: [0.05, j(0.8), j(0.4)], head: [-0.05, j(0.9), j(0.3)], jaw: 0.55, arms: pose === 'cercueil' ? [arm([0.45, -0.75, 0.35], [-0.95, 0.05, 0.30]), arm([-0.45, -0.75, 0.35], [0.95, 0.12, 0.34])] : [arm([0.85, -0.45, -0.08], [0.9, 0.3, 0.04]), arm([-0.75, 0.55, -0.06], [-0.2, 0.98, 0.0])], feet: [{ x: 0.15, y: 0.10, z: 0.86, pitch: -1.35, yaw: 0.5 }, { x: -0.20, y: 0.10, z: 0.80, pitch: -1.3, yaw: -0.5 }], knee: 0.4 });
    R.root.position.copy(p); R.root.rotation.y = yaw; R.setLod(1); this.scene.add(R.root); R.root.updateMatrixWorld(true); (this.still ||= []).push(R); return R;
  }
  /** Pendu : se balance lentement au bout de sa corde. */
  hanged({ p, len = 1.2, yaw = 0 }, kind = r.pick(['cowboy', 'notable', 'maigre'])) { const R = this.makeRig(kind, { hat: false }), u = R.material.userData.u; u.uGlow.value = 0; u.uGore.value = 0.25; const s = r() * 10, piv = new THREE.Group(); piv.position.copy(p); R.pose({ hips: { x: 0, y: 0.95, z: 0, pitch: 0.02, yaw: 0, roll: 0 }, spine: [0.02, 0, 0.02], chest: [0.06, 0, 0.03], neck: [0.28, 0.1, 0.52], head: [0.42, 0.2, 0.42], jaw: 0.35, arms: [{ dir: V(0.10, -1, 0.04), fore: V(0.05, -1, 0.14), curl: 0.5 }, { dir: V(-0.10, -1, 0.04), fore: V(-0.05, -1, 0.10), curl: 0.5 }], feet: [{ x: 0.09, y: 0.02, z: 0.02, pitch: 0.85, yaw: 0.15 }, { x: -0.08, y: 0.03, z: 0.0, pitch: 0.95, yaw: -0.2 }] }); R.root.position.y = -len - 1.53; piv.add(R.root); const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, len, 7).translate(0, -len / 2, 0), this.M.gorewood); rope.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(rope.geometry.attributes.position.count * 3).fill(0.8), 3)); const knot = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.013, 7, 20).rotateX(Math.PI / 2 - 0.35).translate(0, -len - 0.03, 0.01), this.M.gorewood); knot.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(knot.geometry.attributes.position.count * 3).fill(0.8), 3)); rope.castShadow = knot.castShadow = true; piv.add(rope, knot); piv.rotation.y = yaw; this.scene.add(piv); R.setLod(1); this.world.updaters.push((dt, t) => { piv.rotation.set(Math.sin(t * 0.9 + s) * 0.035 + Math.sin(t * 0.31) * 0.02, yaw + Math.sin(t * 0.23 + s) * 0.5, Math.cos(t * 0.8 + s) * 0.03, 'YXZ'); }); (this.still ||= []).push(R); return R; }
}
/** Distance d'entrée d'un rayon dans une capsule, ou -1. */
function raySeg(o, d, a, b, rad) {
  const ba = V().copy(b).sub(a), oa = V().copy(o).sub(a), baba = ba.dot(ba), bard = ba.dot(d), baoa = ba.dot(oa), rdoa = d.dot(oa), oaoa = oa.dot(oa), A = baba - bard * bard, Bq = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - rad * rad * baba, h = Bq * Bq - A * C;
  if (h < 0) return -1; const t = (-Bq - Math.sqrt(h)) / (A || 1e-9), y = baoa + t * bard; if (y > 0 && y < baba) return t; const oc = y <= 0 ? oa : V().copy(o).sub(b), q = d.dot(oc), c = oc.dot(oc) - rad * rad, k = q * q - c; return k > 0 ? -q - Math.sqrt(k) : -1;
}
