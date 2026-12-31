// Corps animé : poses calculées, pieds plantés au sol, réactions aux impacts, démembrement et chute physique.
import * as THREE from 'three';
import { BONES, PARENT, JOINTS } from './models/undead.js';
import { clamp, lerp, damp, sstep, TAU } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
const N = BONES.length, J = JOINTS.map(p => V(...p)), REST = J.map((p, i) => PARENT[i] < 0 ? p.clone() : p.clone().sub(J[PARENT[i]]));
const DOWN = V(0, -1, 0), FWD = V(0, 0, 1), RIGHTX = V(1, 0, 0);
const dirOf = (a, b) => J[b].clone().sub(J[a]).normalize(), len = (a, b) => J[a].distanceTo(J[b]);
const SIDES = [{ s: 1, arm: B.armL, fore: B.foreL, hand: B.handL, fing: B.fingL, leg: B.legL, shin: B.shinL, foot: B.footL }, { s: -1, arm: B.armR, fore: B.foreR, hand: B.handR, fing: B.fingR, leg: B.legR, shin: B.shinR, foot: B.footR }];
for (const S of SIDES) { S.U = dirOf(S.arm, S.fore); S.T1 = dirOf(S.leg, S.shin); S.T2 = dirOf(S.shin, S.foot); S.L1 = len(S.leg, S.shin); S.L2 = len(S.shin, S.foot); }
const t1 = V(), t2 = V(), t3 = V(), q1 = Q(), q2 = Q(), q3 = Q(), e1 = new THREE.Euler();

/** Chapeaux : mêmes sommets pour tous, posés sur l'os de la tête. */
export function buildHats() {
  const make = (prof, seg, shape, col) => { const p = [], c = [], uv = [], id = [], n = prof.length; for (let j = 0; j < n; j++) for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, v = shape(Math.cos(a) * prof[j][0], prof[j][1], Math.sin(a) * prof[j][0], j / (n - 1), a); p.push(...v); const k = col(j / (n - 1), a, v); c.push(...k); uv.push(i / seg * 2.0, j / n * 1.0); } for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; id.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals(); return g; };
  // calotte, pli, puis bord : profil du dessus vers l'extérieur puis retour par-dessous
  const felt = (crown, brim, curl, dent) => make([[0.001, crown], [0.03, crown + 0.004], [0.055, crown - 0.002], [0.074, crown - 0.018], [0.082, crown - 0.05], [0.087, 0.03], [0.090, 0.008], [0.10, 0.002], [0.10 + brim * 0.5, 0.0], [0.10 + brim * 0.9, 0.003], [0.10 + brim, 0.0], [0.10 + brim * 0.9, -0.004], [0.10 + brim * 0.4, -0.006], [0.088, -0.005], [0.080, 0.012], [0.07, 0.05]], 40, (x, y, z, t, a) => { const r = Math.hypot(x, z), top = sstep(crown * 0.55, crown, y), side = Math.abs(Math.sin(a + Math.PI / 2)); z *= 1.16; if (top > 0) { y -= dent * Math.exp(-(x * x) / 0.0009) * top * sstep(0.10, 0.02, Math.abs(z)); x *= 1 - 0.18 * top * sstep(-0.02, 0.09, z); } if (r > 0.10) { const k = (r - 0.10) / brim; y += curl * Math.pow(Math.abs(Math.cos(a)), 2.5) * k * k - 0.018 * k * Math.abs(Math.sin(a)) + Math.sin(a * 3 + 1) * 0.006 * k; } void side; return [x, y, z]; }, (t, a, v) => { const band = v[1] > 0.004 && v[1] < 0.026 && Math.hypot(v[0], v[2]) < 0.11 ? 0.35 : 1, w = 0.8 + 0.35 * Math.sin(a * 5 + t * 9) * Math.sin(a * 2); return [0.34 * band * w, 0.27 * band * w, 0.20 * band * w]; });
  const bowler = make([[0.001, 0.115], [0.04, 0.110], [0.068, 0.092], [0.084, 0.055], [0.088, 0.02], [0.090, 0.004], [0.112, 0.0], [0.128, 0.006], [0.131, 0.012], [0.127, 0.004], [0.11, -0.005], [0.086, -0.004], [0.08, 0.03]], 36, (x, y, z, t, a) => [x, y + (Math.hypot(x, z) > 0.1 ? 0.012 * Math.cos(a) ** 2 : 0), z * 1.15], (t, a) => { const w = 0.8 + 0.3 * Math.sin(a * 4 + t * 7); return [0.10 * w, 0.09 * w, 0.085 * w]; });
  const helm = make([[0.001, 0.105], [0.045, 0.098], [0.072, 0.076], [0.086, 0.040], [0.090, 0.006], [0.093, 0.0], [0.118, -0.012], [0.120, -0.016], [0.092, -0.008], [0.082, 0.02]], 32, (x, y, z, t, a) => [x, y, z * 1.16 + (Math.hypot(x, z) > 0.1 && Math.sin(a) > 0 ? 0.03 * Math.sin(a) : 0)], (t, a) => { const w = 0.75 + 0.4 * Math.abs(Math.sin(a * 3 + t * 5)); return [0.24 * w, 0.17 * w, 0.10 * w]; });
  // képi de gardien (visière vers l'avant, plaque) et calot rayé de bagnard
  const kepi = make([[0.001, 0.088], [0.045, 0.090], [0.074, 0.086], [0.079, 0.080], [0.080, 0.050], [0.086, 0.020], [0.088, 0.004], [0.090, 0.0], [0.108, -0.004], [0.128, -0.014], [0.126, -0.018], [0.10, -0.010], [0.084, -0.004], [0.078, 0.02]], 36, (x, y, z, t, a) => { const R = Math.hypot(x, z), f = Math.max(0, Math.sin(a)); if (R > 0.092) { const k = 0.090 + (R - 0.090) * sstep(0.25, 0.8, f); x *= k / R; z *= k / R; } else if (y > 0.04) { z += (y - 0.04) * 0.45; y -= z * 0.12; } return [x, y, z * 1.16]; }, (t, a, v) => { const w = 0.8 + 0.3 * Math.sin(a * 4 + t * 6); if (Math.hypot(v[0], v[2] - 0.112) < 0.017 && v[1] > 0.022 && v[1] < 0.058) return [0.62, 0.43, 0.16]; if (v[1] < 0.018) return [0.030 * w, 0.028 * w, 0.028 * w]; return [0.052 * w, 0.064 * w, 0.110 * w]; });
  const calot = make([[0.001, 0.080], [0.05, 0.079], [0.080, 0.072], [0.086, 0.060], [0.087, 0.020], [0.088, 0.0], [0.080, 0.002], [0.078, 0.03]], 34, (x, y, z, t, a) => [x, y + Math.sin(a * 2 + 1) * 0.004, z * 1.15], (t, a, v) => { const w = 0.8 + 0.25 * Math.sin(a * 5), k = Math.hypot(v[0], v[2]) > 0.08 ? (v[1] / 0.022) % 1 < 0.5 : (Math.hypot(v[0], v[2]) / 0.022) % 1 < 0.5; return k ? [0.52 * w, 0.47 * w, 0.38 * w] : [0.06 * w, 0.058 * w, 0.064 * w]; });
  return { bagnard: calot, gardien: kepi, cowboy: felt(0.128, 0.105, 0.055, 0.030), contremaitre: felt(0.150, 0.125, 0.050, 0.040), notable: bowler, mineur: helm };
}

/** Un corps : deux niveaux de détail partageant le même squelette. */
export class Rig {
  constructor(lods, material, { hat = null, hatMat = null, gore = null, goreMat = null } = {}) {
    this.root = new THREE.Group(); this.bones = BONES.map((n, i) => { const b = new THREE.Bone(); b.name = n; b.position.copy(REST[i]); return b; }); BONES.forEach((_, i) => { if (PARENT[i] >= 0) this.bones[PARENT[i]].add(this.bones[i]); });
    const inv = J.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)); this.skeleton = new THREE.Skeleton(this.bones, inv); this.root.add(this.bones[0]);
    this.meshes = lods.map(g => { const m = new THREE.SkinnedMesh(g, material); m.bind(this.skeleton, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.7); m.boundingBox = null; m.castShadow = m.receiveShadow = true; m.visible = false; this.root.add(m); return m; }); this.lod = -1; this.setLod(0);
    this.material = material; this.gore = gore; this.goreMat = goreMat; this.lost = {}; this.caps = [];
    if (hat) { this.hat = new THREE.Mesh(hat, hatMat); this.hat.position.set(0, 0.150, -0.012); this.hat.rotation.set(-0.10, 0, 0.03); this.hat.castShadow = this.hat.receiveShadow = true; this.bones[B.head].add(this.hat); }
    // orientations des os dans le repère du corps
    this.w = Array.from({ length: N }, Q); this.p = Array.from({ length: N }, () => V()); this.feet = [V(0.1, 0.085, 0), V(-0.1, 0.085, 0)]; this.kick = { x: 0, z: 0, vx: 0, vz: 0, hx: 0, hz: 0, hvx: 0, hvz: 0 };
  }
  setLod(i) { i = Math.min(i, this.meshes.length - 1); if (i === this.lod) return; this.lod = i; this.meshes.forEach((m, k) => { m.visible = k === i; }); }
  /** Fixe l'orientation d'un os dans le repère du corps et en déduit la rotation locale. */
  _set(i, q) { this.w[i].copy(q); const par = PARENT[i], b = this.bones[i]; if (par < 0) { b.quaternion.copy(q); this.p[i].copy(b.position); } else { b.quaternion.copy(this.w[par]).invert().multiply(q); this.p[i].copy(REST[i]).applyQuaternion(this.w[par]).add(this.p[par]); } }
  /** Position (repère du corps) qu'aura l'articulation i d'après son parent. */
  _joint(i, out) { return out.copy(REST[i]).applyQuaternion(this.w[PARENT[i]]).add(this.p[PARENT[i]]); }

  /**
   * Pose complète. o : hips {x,y,z,pitch,yaw,roll}, spine/chest/neck/head [pitch, yaw, roll], jaw, arms[2] {dir, fore, twist, wrist, curl}, feet[2] {x,y,z,pitch}, knee : écartement des genoux.
   */
  pose(o) {
    const h = o.hips, b = this.bones, k = this.kick; b[0].position.set(h.x, h.y, h.z);
    this._set(B.hips, q1.setFromEuler(e1.set(h.pitch, h.yaw, h.roll, 'YXZ')));
    const chain = (i, a, kx = 0, kz = 0) => this._set(i, q1.copy(this.w[PARENT[i]]).multiply(q2.setFromEuler(e1.set(a[0] + kx, a[1], a[2] + kz, 'YXZ'))));
    chain(B.spine, o.spine, k.x * 0.45, k.z * 0.45); chain(B.chest, o.chest, k.x * 0.55, k.z * 0.55); chain(B.neck, o.neck, k.hx * 0.5, k.hz * 0.5); chain(B.head, o.head, k.hx * 0.5, k.hz * 0.5); chain(B.jaw, [o.jaw, 0, 0]);
    SIDES.forEach((S, i) => {
      const a = o.arms[i]; q3.copy(this.w[B.chest]);
      // bras : direction voulue exprimée dans le repère du buste
      t1.copy(a.dir).normalize().applyQuaternion(q3); t2.copy(S.U).applyQuaternion(q3); this._set(S.arm, q1.setFromUnitVectors(t2, t1).multiply(q3)); if (a.twist) { q2.setFromAxisAngle(t1, a.twist); this._set(S.arm, q1.copy(q2).multiply(this.w[S.arm])); }
      t1.copy(a.fore).normalize().applyQuaternion(q3); t2.copy(S.U).applyQuaternion(this.w[S.arm]); this._set(S.fore, q1.setFromUnitVectors(t2, t1).multiply(this.w[S.arm])); if (a.roll) { q2.setFromAxisAngle(t1, a.roll); this._set(S.fore, q1.copy(q2).multiply(this.w[S.fore])); }
      chain(S.hand, [a.wrist?.[0] || 0, a.wrist?.[1] || 0, (a.wrist?.[2] || 0) * S.s]); chain(S.fing, [0, 0, -(a.curl || 0) * S.s]);
      this._leg(S, o.feet[i], o.knee || 0);
    });
  }
  _leg(S, f, spread) {
    this._joint(S.leg, t3); t1.set(f.x, f.y, f.z).sub(t3); let d = t1.length(); const max = S.L1 + S.L2 - 0.004; if (d > max) { t1.multiplyScalar(max / d); d = max; } d = Math.max(d, 0.25); t1.normalize();
    const a = Math.acos(clamp((S.L1 * S.L1 + d * d - S.L2 * S.L2) / (2 * S.L1 * d), -1, 1)), kn = Math.PI - Math.acos(clamp((S.L1 * S.L1 + S.L2 * S.L2 - d * d) / (2 * S.L1 * S.L2), -1, 1));
    // axe de flexion : perpendiculaire à la jambe, genou vers l'avant du pied
    const yaw = f.yaw || 0; t2.set(Math.sin(yaw + spread * S.s), 0, Math.cos(yaw + spread * S.s)); const ax = t2.cross(t1).negate(); if (ax.lengthSq() < 1e-6) ax.copy(RIGHTX); ax.normalize();
    const th = V().copy(t1).applyAxisAngle(ax, -a), sh = V().copy(th).applyAxisAngle(ax, kn);
    // orientation de repos de la jambe : tournée selon le lacet du pied, sans suivre l'inclinaison du bassin
    q3.setFromEuler(e1.set(0, yaw, 0)); t2.copy(S.T1).applyQuaternion(q3); this._set(S.leg, q1.setFromUnitVectors(t2, th).multiply(q3)); t2.copy(S.T2).applyQuaternion(this.w[S.leg]); this._set(S.shin, q1.setFromUnitVectors(t2, sh).multiply(this.w[S.leg]));
    this._set(S.foot, q1.setFromEuler(e1.set(f.pitch || 0, yaw, 0, 'YXZ')));
  }
  /** Secousse d'impact, amortie comme un ressort. dir : repère du corps. */
  hit(dx, dz, f, head) { const k = this.kick; if (head) { k.hvx += dz * f * 9; k.hvz -= dx * f * 9; } k.vx += dz * f * 6; k.vz -= dx * f * 6; }
  springs(dt) { const k = this.kick, s = Math.min(dt, 0.033); for (const [a, v] of [['x', 'vx'], ['z', 'vz'], ['hx', 'hvx'], ['hz', 'hvz']]) { k[v] += (-70 * k[a] - 9 * k[v]) * s; k[a] = clamp(k[a] + k[v] * s, -0.9, 0.9); } }

  // ------------------------------------------------------------------ démembrement
  sever(part) {
    if (this.lost[part]) return false; this.lost[part] = true;
    const [bone, off, rot, s] = { head: [B.neck, [0, 0.060, 0.004], null, 1.15], armL: [B.foreL, [0, 0, 0], SIDES[0].U, 0.86], armR: [B.foreR, [0, 0, 0], SIDES[1].U, 0.86], legL: [B.shinL, [0, 0, 0], DOWN, 1.1], legR: [B.shinR, [0, 0, 0], DOWN, 1.1] }[part];
    const hide = { head: [B.head], armL: [B.foreL], armR: [B.foreR], legL: [B.shinL], legR: [B.shinR] }[part]; for (const i of hide) this.bones[i].scale.setScalar(0.001);
    if (this.gore) { const m = new THREE.Mesh(this.gore[this.caps.length % this.gore.length], this.goreMat); m.castShadow = m.receiveShadow = true; const host = part === 'head' ? this.bones[bone] : this.bones[PARENT[bone]]; m.position.copy(part === 'head' ? V(...off) : REST[bone]); if (rot) m.quaternion.setFromUnitVectors(V(0, 1, 0), rot); m.scale.setScalar(s); host.add(m); this.caps.push(m); }
    if (part === 'head' && this.hat) { const h = this.hat; this.hat = null; h.updateWorldMatrix(true, false); h.removeFromParent(); return { hat: h }; }
    return true;
  }
  dropHat() { const h = this.hat; if (!h) return null; this.hat = null; h.updateWorldMatrix(true, false); return h; }

  // ------------------------------------------------------------------ zones touchées
  /** Capsules de collision pour les balles, en coordonnées du monde. */
  capsules() { const P = i => t1.setFromMatrixPosition(this.bones[i].matrixWorld).clone(), out = [], add = (part, a, b, r, k) => out.push({ part, a, b, r, k }); if (!this.lost.head) { const n = P(B.neck), h = P(B.head), up = h.clone().sub(n).normalize(); add('head', h.clone().addScaledVector(up, 0.02), h.clone().addScaledVector(up, 0.13), 0.108, 1); }
    add('torso', P(B.hips), P(B.spine), 0.160, 1); add('torso', P(B.spine), P(B.neck), 0.170, 1); for (const [s, S] of [['L', SIDES[0]], ['R', SIDES[1]]]) { add('arm' + s, P(S.arm), P(S.fore), 0.066, 1); if (!this.lost['arm' + s]) add('arm' + s, P(S.fore), P(S.fing), 0.056, 1); add('leg' + s, P(S.leg), P(S.shin), 0.092, 1); if (!this.lost['leg' + s]) add('leg' + s, P(S.shin), P(S.foot), 0.070, 1); } return out; }

  // ------------------------------------------------------------------ chute
  /** Passe en corps mou : 15 points reliés, collisions avec le sol et les murs. */
  startRagdoll(vel, world) {
    this.root.updateMatrixWorld(true); const ids = [B.hips, B.chest, B.neck, B.head, B.armL, B.foreL, B.handL, B.armR, B.foreR, B.handR, B.legL, B.shinL, B.footL, B.legR, B.shinR, B.footR], P = ids.map(i => V().setFromMatrixPosition(this.bones[i].matrixWorld)); const up = P[3].clone().sub(P[2]).normalize(); P[3].addScaledVector(up, 0.12);
    const rad = [0.13, 0.13, 0.07, 0.10, 0.07, 0.05, 0.045, 0.07, 0.05, 0.045, 0.09, 0.065, 0.055, 0.09, 0.065, 0.055], L = [], link = (a, b, k = 1, min = 0) => L.push([a, b, P[a].distanceTo(P[b]), k, min]);
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [4, 7], [2, 4], [2, 7], [1, 4], [1, 7], [0, 4], [0, 7], [10, 13], [0, 10], [0, 13], [1, 10], [1, 13], [4, 5], [5, 6], [7, 8], [8, 9], [10, 11], [11, 12], [13, 14], [14, 15]]) link(a, b);
    // butées : la tête ne rentre pas dans le buste, les genoux ne se retournent pas, etc.
    for (const [a, b, m] of [[3, 1, 0.24], [3, 4, 0.20], [3, 7, 0.20], [6, 4, 0.18], [9, 7, 0.18], [12, 10, 0.34], [15, 13, 0.34], [11, 14, 0.13], [12, 15, 0.12], [11, 1, 0.42], [14, 1, 0.42], [6, 0, 0.18], [9, 0, 0.18], [3, 0, 0.50], [2, 11, 0.66], [2, 14, 0.66], [3, 11, 0.74], [3, 14, 0.74], [2, 12, 0.80], [2, 15, 0.80], [11, 14, 0.18], [6, 2, 0.24], [9, 2, 0.24]]) L.push([a, b, m, 1, 1]);
    const v = this.vel || V(); this.rag = { P, O: P.map((p, i) => { const h = clamp((p.y - this.root.position.y) / 1.7, 0, 1); return p.clone().addScaledVector(v, -1 / 60).sub(t1.copy(vel).multiplyScalar((0.35 + 0.8 * h) / 60)); }), rad, L, t: 0, still: 0, world, acc: 0, F: V(0, 0, 1).applyQuaternion(this.root.quaternion) }; this.frozen = false;
    this.root.position.set(P[0].x, world.floor(P[0].x, P[0].z, P[0].y), P[0].z); this.root.quaternion.identity(); this.root.scale.setScalar(this.root.scale.x);
  }
  push(p, imp, r = 0.5) { const R = this.rag; if (!R) return; this.frozen = false; R.still = 0; R.P.forEach((q, i) => { const k = Math.max(0, 1 - q.distanceTo(p) / r); if (k > 0) R.O[i].addScaledVector(imp, -k / 60); }); }
  ragdoll(dt) {
    const R = this.rag; if (!R || this.frozen) return; R.t += dt; R.acc = Math.min(R.acc + dt, 0.06); const h = 1 / 60, W = R.world; let move = 0;
    while (R.acc >= h) {
      R.acc -= h; move = 0;
      R.P.forEach((p, i) => { const o = R.O[i], vx = (p.x - o.x) * 0.992, vy = (p.y - o.y) * 0.995, vz = (p.z - o.z) * 0.992; o.copy(p); p.x += vx; p.y += vy - 9.8 * h * h; p.z += vz; move = Math.max(move, Math.abs(vx) + Math.abs(vy) + Math.abs(vz)); });
      for (let it = 0; it < 7; it++) {
        for (const [a, b, d, k, min] of R.L) { const A = R.P[a], C = R.P[b]; t1.copy(C).sub(A); const l = t1.length() || 1e-6; if (min && l > d) continue; t1.multiplyScalar((l - d) / l * 0.5 * k); A.add(t1); C.sub(t1); }
        if (it % 3 === 2 || it === 6) R.P.forEach((p, i) => { const r = R.rad[i], f = W.floor(p.x, p.z, p.y) + r * 0.8; if (p.y < f) { p.y = f; const o = R.O[i]; o.x += (p.x - o.x) * 0.22; o.z += (p.z - o.z) * 0.22; } if (it === 6) { t2.set(p.x, 0, p.z); if (W.push(t2, r * 0.7, p.y - 0.36, p.y + 0.05)) { p.x = t2.x; p.z = t2.z; } } });
      }
    }
    if (move < 0.0022) R.still += dt; else R.still = Math.max(0, R.still - dt); if ((R.still > 0.6 && R.t > 1.2) || R.t > 7) this.frozen = true; this._fromPoints();
  }
  /** Retrouve l'orientation des os à partir des points. */
  _fromPoints() {
    const { P, F } = this.rag, s = this.root.scale.x, O = this.root.position; O.set(P[0].x, Math.min(P[0].y, this.rag.world.floor(P[0].x, P[0].z, P[0].y)), P[0].z); const basis = (up, right, ref) => { const y = up.normalize(), x = right.addScaledVector(y, -right.dot(y)); if (x.lengthSq() < 1e-6) x.copy(ref); x.normalize(); const z = V().crossVectors(x, y); return q1.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
    const hip = V().copy(P[10]).add(P[13]).multiplyScalar(0.5).lerp(P[0], 0.6); this.bones[0].position.copy(hip).sub(O).divideScalar(s);
    this._set(B.hips, basis(V().copy(P[1]).sub(P[0]), V().copy(P[10]).sub(P[13]), RIGHTX).clone()); const hq = this.w[B.hips].clone(), cq = basis(V().copy(P[2]).sub(P[1]).add(V().copy(P[1]).sub(P[0]).multiplyScalar(0.3)), V().copy(P[4]).sub(P[7]), RIGHTX).clone();
    this._set(B.spine, q2.copy(hq).slerp(cq, 0.5)); this._set(B.chest, cq); t1.copy(P[3]).sub(P[2]).normalize(); t2.set(0, 1, 0).applyQuaternion(cq); const nq = q3.setFromUnitVectors(t2, t1).multiply(cq).clone(); this._set(B.neck, q2.copy(cq).slerp(nq, 0.6)); this._set(B.head, nq); this._set(B.jaw, q2.copy(nq).multiply(q1.setFromEuler(e1.set(0.35, 0, 0))));
    for (const [S, a, b, c, l, m, n] of [[SIDES[0], 4, 5, 6, 10, 11, 12], [SIDES[1], 7, 8, 9, 13, 14, 15]]) {
      const seg = (i, rest, from, to, parent) => { t1.copy(P[to]).sub(P[from]).normalize(); t2.copy(rest).applyQuaternion(this.w[parent]); this._set(i, q1.setFromUnitVectors(t2, t1).multiply(this.w[parent])); };
      seg(S.arm, S.U, a, b, B.chest); seg(S.fore, S.U, b, c, S.arm); this._set(S.hand, q1.copy(this.w[S.fore])); this._set(S.fing, q1.copy(this.w[S.hand]).multiply(q2.setFromAxisAngle(FWD, -0.5 * S.s))); seg(S.leg, S.T1, l, m, B.hips); seg(S.shin, S.T2, m, n, S.leg); this._set(S.foot, q1.copy(this.w[S.shin]).multiply(q2.setFromEuler(e1.set(0.35, 0.25 * S.s, 0))));
    }
    void F;
  }
  dispose() { this.root.removeFromParent(); this.skeleton.dispose(); }
}
export const wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
void lerp; void damp;
