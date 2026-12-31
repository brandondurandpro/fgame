// Constructeur : accumule planches, poutres, tours et boîtes chanfreinées, puis fusionne par matière et par secteur.
import * as THREE from 'three';
import { rng, clamp, TAU } from './util.js';

const I4 = new THREE.Matrix4(), v = new THREE.Vector3(), n3 = new THREE.Vector3(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
/** Matrice depuis position et rotations (ordre YXZ). */
export const mat = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));

export class Builder {
  constructor(world, M, seed = 1) { this.world = world; this.M = M; this.r = rng(seed); this.buckets = new Map(); this.frame = I4.clone(); this.stack = []; this.yaw = 0; }
  /** Exécute fn dans un repère local. */
  at(m, fn) { this.stack.push([this.frame, this.yaw]); const f = this.frame; this.frame = f.clone().multiply(m); e3.setFromRotationMatrix(this.frame, 'YXZ'); this.yaw = e3.y; fn(); [this.frame, this.yaw] = this.stack.pop(); return this; }
  bucket(name) { let b = this.buckets.get(name); if (!b) this.buckets.set(name, b = { p: [], n: [], uv: [], c: [], i: [] }); return b; }
  vert(b, m, x, y, z, nx, ny, nz, u, w, c) { v.set(x, y, z).applyMatrix4(m); n3.set(nx, ny, nz).transformDirection(m); b.p.push(v.x, v.y, v.z); b.n.push(n3.x, n3.y, n3.z); b.uv.push(u, w); b.c.push(c[0], c[1], c[2]); return b.p.length / 3 - 1; }
  tint(c = [1, 1, 1], k = 0.16) { const j = 1 - k / 2 + this.r() * k, h = (this.r() - 0.5) * k * 0.35; return [c[0] * j * (1 + h), c[1] * j, c[2] * j * (1 - h)]; }

  /**
   * Boîte chanfreinée : l = x (fil du bois), h = y, t = z. strip : la face large prend une planche entière de la texture « wood ».
   */
  box(name, m, l, h, t, { c, bev = 0.006, strip = false, k = 0.16, u0 } = {}) {
    const b = this.bucket(name), M = this.frame.clone().multiply(m), col = this.tint(c, k), X = l / 2, Y = h / 2, Z = t / 2, s = Math.min(bev, X * 0.4, Y * 0.4, Z * 0.4), me = this.M[name]?.userData.metres || 1, o = u0 ?? this.r(), row = Math.floor(this.r() * 6), of = this.r();
    // coordonnées de texture : u le long de l, v en travers
    const uvAlong = (a, w, half, wide) => strip ? [a / me + o, (row + (wide ? 0.5 + w / (half * 2) * 0.98 : 0.5 + w / 0.2 * 0.8)) / 6] : [a / me + o, w / me + of];
    const quad = (P, N, UV) => { const a = P.map((p, i) => this.vert(b, M, ...p, ...N, ...UV[i], col)); b.i.push(a[0], a[1], a[2], a[0], a[2], a[3]); };
    const wideY = h >= t;
    for (const z of [1, -1]) { const P = [[-X + s, -Y + s], [X - s, -Y + s], [X - s, Y - s], [-X + s, Y - s]]; if (z < 0) P.reverse(); quad(P.map(p => [p[0], p[1], z * Z]), [0, 0, z], P.map(p => uvAlong(p[0], p[1], Y, wideY))); }
    for (const y of [1, -1]) { const P = [[-X + s, Z - s], [X - s, Z - s], [X - s, -Z + s], [-X + s, -Z + s]]; if (y < 0) P.reverse(); quad(P.map(p => [p[0], y * Y, p[1]]), [0, y, 0], P.map(p => uvAlong(p[0], p[1], Z, !wideY))); }
    for (const x of [1, -1]) { const P = [[-Y + s, Z - s], [-Y + s, -Z + s], [Y - s, -Z + s], [Y - s, Z - s]]; if (x < 0) P.reverse(); quad(P.map(p => [x * X, p[0], p[1]]), [x, 0, 0], P.map(p => [p[1] / me * 0.4 + o, p[0] / me * 0.4 + of])); }
    if (s > 0.0005) {
      const r2 = Math.SQRT1_2;
      for (const y of [1, -1]) for (const z of [1, -1]) { const P = [[-X + s, y * Y, z * (Z - s)], [X - s, y * Y, z * (Z - s)], [X - s, y * (Y - s), z * Z], [-X + s, y * (Y - s), z * Z]]; if (y * z > 0) P.reverse(); quad(P, [0, y * r2, z * r2], P.map(p => uvAlong(p[0], p[1] * 0.98, Y, wideY))); }
      for (const x of [1, -1]) { for (const y of [1, -1]) { const P = [[x * X, y * (Y - s), -Z + s], [x * X, y * (Y - s), Z - s], [x * (X - s), y * Y, Z - s], [x * (X - s), y * Y, -Z + s]]; if (x * y < 0) P.reverse(); quad(P, [x * r2, y * r2, 0], P.map(p => [p[2] / me * 0.4 + o, p[1] / me * 0.4])); } for (const z of [1, -1]) { const P = [[x * X, -Y + s, z * (Z - s)], [x * X, Y - s, z * (Z - s)], [x * (X - s), Y - s, z * Z], [x * (X - s), -Y + s, z * Z]]; if (x * z > 0) P.reverse(); quad(P, [x * r2, 0, z * r2], P.map(p => [p[0] / me * 0.4 + o, p[1] / me * 0.4])); } }
    }
    return this;
  }
  /** Boîte par bornes. */
  slab(name, x0, x1, y0, y1, z0, z1, o) { return this.box(name, mat((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), x1 - x0, y1 - y0, z1 - z0, o); }
  /** Poutre de a vers b, section w × t ; roll tourne autour de l'axe. */
  beam(name, a, b, w, t = w, { roll = 0, ...o } = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length(); d.normalize();
    const up = Math.abs(d.y) > 0.98 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), z = new THREE.Vector3().crossVectors(d, up).normalize(), y = new THREE.Vector3().crossVectors(z, d), m = new THREE.Matrix4().makeBasis(d, y, z);
    if (roll) m.multiply(new THREE.Matrix4().makeRotationX(roll)); m.setPosition(A.add(B).multiplyScalar(0.5)); return this.box(name, m, len, w, t, o);
  }
  /** Surface de révolution : profil [[rayon, y], …] ; `flat` = facettes vives. */
  lathe(name, m, prof, seg = 16, { c, k = 0.1, arc = TAU, cap = true, smooth = true, squash = 1 } = {}) {
    const b = this.bucket(name), M = this.frame.clone().multiply(m), col = this.tint(c, k), me = this.M[name]?.userData.metres || 1, o = this.r(); let run = 0;
    for (let j = 0; j < prof.length - 1; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], dl = Math.hypot(r1 - r0, y1 - y0); if (dl < 1e-6) continue; const ny = (r0 - r1) / dl, nr = (y1 - y0) / dl, base = b.p.length / 3;
      const nrm = i => { if (!smooth) return [nr, ny]; const a = prof[Math.max(0, i - 1)], d = prof[Math.min(prof.length - 1, i + 1)], l = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1, x = [(d[1] - a[1]) / l, (a[0] - d[0]) / l]; return x[0] * nr + x[1] * ny > 0.72 ? x : [nr, ny]; };
      const N0 = nrm(j), N1 = nrm(j + 1), rm = Math.max(r0, r1, 0.02);
      for (let i = 0; i <= seg; i++) { const a = i / seg * arc, cs = Math.cos(a), sn = Math.sin(a) * squash; this.vert(b, M, cs * r0, y0, sn * r0, cs * N0[0], N0[1], sn * N0[0], run / me + o, i / seg * arc * rm / me, col); this.vert(b, M, cs * r1, y1, sn * r1, cs * N1[0], N1[1], sn * N1[0], (run + dl) / me + o, i / seg * arc * rm / me, col); }
      for (let i = 0; i < seg; i++) { const a = base + i * 2; b.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } run += dl;
    }
    void cap; return this;
  }
  tube(name, a, b, r0, r1 = r0, seg = 8, o) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length(), m = new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), one); return this.lathe(name, m, [[0, 0], [r0, 0], [r1, len], [0, len]], seg, { smooth: false, ...o }); }
  /** Tuyau souple passant par des points. */
  rope(name, pts, r, seg = 6, o = {}) { const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, o.n || pts.length * 4, r, seg); return this.geo(name, I4, g, o); }
  geo(name, m, g, { c, k = 0.1, uv = 1 } = {}) {
    const b = this.bucket(name), M = this.frame.clone().multiply(m), col = this.tint(c, k), base = b.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, I = g.index;
    for (let i = 0; i < P.count; i++) this.vert(b, M, P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), U ? U.getX(i) * uv : (P.getX(i) + P.getZ(i)) * uv, U ? U.getY(i) * uv : P.getY(i) * uv, C ? [C.getX(i) * col[0], C.getY(i) * col[1], C.getZ(i) * col[2]] : col);
    if (I) for (let i = 0; i < I.count; i++) b.i.push(base + I.getX(i)); else for (let i = 0; i < P.count; i++) b.i.push(base + i); return this;
  }
  /** Facette libre (3 ou 4 points), double face. */
  face(name, pts, { c, k = 0.1, uv, two = true } = {}) { const b = this.bucket(name), P = pts.map(p => new THREE.Vector3(...p)), N = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).normalize(), col = this.tint(c, k), me = this.M[name]?.userData.metres || 1; for (const s of two ? [1, -1] : [1]) { const a = P.map((p, i) => this.vert(b, this.frame, p.x, p.y, p.z, N.x * s, N.y * s, N.z * s, uv ? uv[i][0] : (p.x + p.z) / me, uv ? uv[i][1] : p.y / me, col)); for (let i = 1; i < P.length - 1; i++) s > 0 ? b.i.push(a[0], a[i], a[i + 1]) : b.i.push(a[0], a[i + 1], a[i]); } return this; }

  // ------------------------------------------------------------------ charpente
  /**
   * Bardage dans le plan z = 0 (vers +z). open : ouvertures [x0, x1, y0, y1]. vert : planches verticales.
   */
  siding(w, h, open = [], { name = 'wood', c = [1, 1, 1], width = 0.2, vert = false, y0 = 0, t = 0.022, miss = 0.012, loose = 0.03, lap = true, gable = null, len = [2.0, 4.2], x0 = -w / 2 } = {}) {
    const r = this.r, L = vert ? h : w, A = vert ? w : h, n = Math.ceil(A / width - 0.02);
    for (let i = 0; i < n; i++) {
      const a0 = i * width, a1 = Math.min(A, a0 + width), mid = (a0 + a1) / 2; if (a1 - a0 < 0.03) continue;
      let spans = [[0, L]];
      if (gable) { if (vert) spans = [[0, h + gable * (1 - Math.abs(mid - w / 2) / (w / 2))]]; }
      for (const o of open) { const [p0, p1, q0, q1] = vert ? [o[2] - y0, o[3] - y0, o[0] - x0, o[1] - x0] : [o[0] - x0, o[1] - x0, o[2] - y0, o[3] - y0]; if (q1 <= a0 + 0.02 || q0 >= a1 - 0.02) continue; spans = spans.flatMap(([s, e]) => p1 <= s || p0 >= e ? [[s, e]] : [[s, p0], [p1, e]].filter(k => k[1] - k[0] > 0.04)); }
      for (const [s, e] of spans) for (let p = s; p < e - 0.01;) {
        let q2 = Math.min(e, p + r.range(...len)); if (e - q2 < 0.6) q2 = e; const l = q2 - p, m = (p + q2) / 2; p = q2; if (r() < miss) continue;
        const wob = r() < loose ? (r() - 0.5) * 0.09 : (r() - 0.5) * 0.004, out = t / 2 + (r() - 0.5) * 0.004 + Math.abs(wob) * 0.25, tilt = lap && !vert ? 0.075 : 0;
        const M = vert ? mat(x0 + mid, y0 + m, out, 0, 0, Math.PI / 2 + wob) : mat(x0 + m, y0 + mid, out + 0.004, 0, tilt, wob); this.box(name, M, l - 0.003, a1 - a0 + (lap && !vert ? 0.015 : -0.003), t, { c, strip: true, k: 0.30 });
      }
    }
    return this;
  }
  /** Plancher horizontal : planches dans le sens x (ou z si across). */
  floor(name, x0, x1, z0, z1, y, { across = false, width = 0.2, t = 0.035, c, gap = 0.004, miss = 0, len = [2.2, 4.4] } = {}) {
    const r = this.r, W = across ? x1 - x0 : z1 - z0, L = across ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(W / width)), w = W / n;
    for (let i = 0; i < n; i++) for (let p = 0; p < L - 0.01;) { let e = Math.min(L, p + r.range(...len)); if (L - e < 0.7) e = L; const m = (p + e) / 2, a = (i + 0.5) * w, dy = (r() - 0.5) * 0.007; if (r() >= miss) this.box(name, across ? mat(x0 + a, y - t / 2 + dy, z0 + m, Math.PI / 2, Math.PI / 2 + (r() - 0.5) * 0.012, 0) : mat(x0 + m, y - t / 2 + dy, z0 + a, 0, Math.PI / 2 + (r() - 0.5) * 0.012, 0), e - p - 0.003, w - gap, t, { c, strip: true, k: 0.26 }); p = e; }
    return this;
  }
  /** Toit en pente : plan incliné du point haut (y1, z1) au point bas (y0, z0), couvert de bardeaux ou de tôle. */
  roof(name, x0, x1, y1, z1, y0, z0, { t = 0.05, c, over = 0 } = {}) { const dy = y0 - y1, dz = z0 - z1, L = Math.hypot(dy, dz) + over, a = Math.atan2(-dy, Math.abs(dz)) * Math.sign(dz), W = x1 - x0, m = mat((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, a, 0); this.at(m, () => { const col = this.tint(c), me = this.M[name].userData.metres, o = this.r(), s = Math.sign(dz); for (const k of [1, -1]) { const b = this.bucket(k < 0 && name === 'shingle' ? 'wood' : name), P = [[-W / 2, k * t / 2, L / 2], [W / 2, k * t / 2, L / 2], [W / 2, k * t / 2, -L / 2], [-W / 2, k * t / 2, -L / 2]]; if (k < 0) P.reverse(); const q0 = P.map(p => this.vert(b, this.frame, ...p, 0, k, 0, p[0] / me + o, -p[2] * s / me, col)); b.i.push(q0[0], q0[1], q0[2], q0[0], q0[2], q0[3]); } this.box('wood', mat(0, -0.02, L / 2 * s), W, 0.14, 0.03, { strip: true }); for (const k of [-1, 1]) this.box('wood', mat(k * W / 2, -0.02, 0, Math.PI / 2), L, 0.15, 0.03, { strip: true }); }); return this; }

  // ------------------------------------------------------------------ obstacles (repère courant)
  solid(x0, x1, y0, y1, z0, z1, o) { v.set((x0 + x1) / 2, 0, (z0 + z1) / 2).applyMatrix4(this.frame); const by = this.frame.elements[13]; this.world.addBox(v.x, v.z, Math.abs(x1 - x0) / 2, Math.abs(z1 - z0) / 2, by + y0, by + y1, this.yaw, o); return this; }
  round(x, z, r, h, o) { v.set(x, 0, z).applyMatrix4(this.frame); this.world.addCyl(v.x, v.z, r, this.frame.elements[13] - 0.5, this.frame.elements[13] + h, o); return this; }
  deck(x0, x1, z0, z1, y) { v.set((x0 + x1) / 2, 0, (z0 + z1) / 2).applyMatrix4(this.frame); this.world.addDeck(v.x, v.z, Math.abs(x1 - x0) / 2, Math.abs(z1 - z0) / 2, this.frame.elements[13] + y, this.yaw); return this; }
  point(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.frame); }

  /** Crée les maillages du secteur et vide le constructeur. */
  flush(scene, label, { shadow = true, chunk = 0 } = {}) {
    const g = new THREE.Group(); g.name = label;
    for (const [name, b] of this.buckets) {
      if (!b.i.length) continue; const m = this.M[name]; if (!m) throw new Error('matière inconnue : ' + name);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); geo.setIndex(b.i); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, m); mesh.castShadow = shadow && !m.isMeshBasicMaterial; mesh.receiveShadow = true; mesh.name = label + ':' + name; mesh.matrixAutoUpdate = false; g.add(mesh);
    }
    void chunk; this.buckets.clear(); scene.add(g); return g;
  }
}
export { clamp, TAU, q as _q };
