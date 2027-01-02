// Conduite du pick-up : adhérence dans la boue, suspension, braquage, régime moteur, chocs.
import { clamp, lerp, doux } from './outils.js';
import { AXE, EMPATTEMENT, RAYON, BOITES } from './camion.js';
import { EAU } from './relief.js';
import { borner } from './route.js';

const G = 9.81, amorti = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
/** La fiche du pick-up ; un autre engin met la sienne dans objet.userData.fiche (voir tracteur.js). */
const CAMION = {
  demi: EMPATTEMENT, vmax: 23, rap: [0, 4.2, 8.6, 13.5, 24], acc: 4.1, chocs: [1.62, 0, -1.62], rayon: 0.93, bas: 0.42, haut: 1.5,
  siege: [0.40, 0.615, 0], oeil: [0.40, 1.70, -0.09], phare: [[0, 1.02, 2.36], [0, 0.55, 12]], fumee: { d: [-0.62, 0.42, -2.35], arriere: 0.8, monte: 0.12 },
  caisse: [1.25, 2.6, 2.75], portiere: [1.08, 0.15], sortie: [1.42, 0.15, -3.1], vue: [1.45, 6.1],
};
export class Pickup {
  constructor(objet, sol) {
    this.o = objet; this.sol = sol; const u = objet.userData; this.roues = u.roues; this.volant = u.volant; this.mats = u.mats; this.F = u.fiche || CAMION; objet.rotation.order = 'YXZ'; Object.assign(this, { x: objet.position.x, y: 0, z: objet.position.z, cap: objet.rotation.y, vx: 0, vz: 0, v: 0, lat: 0, delta: -0.17, tour: 0, pit: 0, rol: 0, vy: 0, vp: 0, vr: 0, acc: 0, rate: 0, regime: 0, rapport: 1, moteur: false, phares: false, frein: false, choc: 0, dist: 0, glisse: 0, boue: 0, t: 0 }); this.hr = [0, 0, 0, 0]; this.poser(true);
  }
  rouePos(r) { const s = Math.sin(this.cap), c = Math.cos(this.cap); return [this.x + r.x * c + r.z * s, this.z - r.x * s + r.z * c]; }
  h(x, z) { return Math.max(this.sol.hauteur(x, z), EAU - 0.05); }
  poser(direct, dt = 1 / 60) {
    const R = this.roues, H = R.map(r => this.h(...this.rouePos(r))); let av = 0, ar = 0, g = 0, d = 0; R.forEach((r, i) => { if (r.z > 0) av += H[i] / 2; else ar += H[i] / 2; if (r.x > 0) g += H[i] / 2; else d += H[i] / 2; }); const L = 2 * this.F.demi, W = Math.abs(R[0].x) * 2, y = (av + ar) / 2 - 0.012, p = Math.atan2(ar - av, L) - clamp(this.acc, -7, 7) * 0.0075, q = Math.atan2(g - d, W) + clamp(this.rate * this.v, -7, 7) * 0.0090;
    if (direct) { this.y = y; this.pit = p; this.rol = q; } else { const s = (n, v, c, w, z) => { this[v] += ((c - this[n]) * w * w - 2 * z * w * this[v]) * dt; this[n] += this[v] * dt; }; s('y', 'vy', y, 13, 0.42); s('pit', 'vp', p, 11, 0.34); s('rol', 'vr', q, 11, 0.32); }
    this.H = H; R.forEach((r, i) => { const pl = this.y - Math.tan(this.pit) * r.z + Math.tan(this.rol) * r.x; const axe = r.axe ?? AXE; this.hr[i] = clamp(H[i] + (r.ray ?? RAYON) - 0.018 - pl, axe - 0.13, axe + 0.15); });
  }
  /** cmd : { gaz 0..1, frein 0..1, dir -1..1 (gauche positive), main } */
  maj(dt, cmd, monde) {
    const n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n; this.choc = 0; this.t += dt; for (let i = 0; i < n; i++) this.pas(h, cmd, monde); this.appliquer(dt, cmd);
  }
  pas(dt, c, monde) {
    const F = this.F, s = Math.sin(this.cap), k = Math.cos(this.cap), nat = this.sol.nature(this.x, this.z), hum = this.boue = clamp(nat.hum * 0.8 + (this.h(this.x, this.z) < EAU + 0.02 ? 0.5 : 0)); let v = this.vx * s + this.vz * k, lat = this.vx * k - this.vz * s; const av = Math.abs(v);
    const dm = lerp(0.62, 0.13, doux(2, 19, av)); this.delta = amorti(this.delta, c.dir * dm, c.dir ? 4.2 : 6.5, dt); let a = 0; const m = this.moteur; let recul = false; this.frein = false;
    if (m && c.gaz > 0) { if (v < -0.4) { a += 7.0; this.frein = true; } else a += c.gaz * F.acc * Math.max(0, 1 - (av / F.vmax) ** 1.6) * (1 - 0.35 * hum); } if (c.frein > 0) { if (v > 0.35) { a -= 7.6 * c.frein * (1 - 0.35 * hum); this.frein = true; } else if (m) { a -= 2.7 * c.frein * Math.max(0, 1 - av / 5.5); recul = true; } }
    a -= Math.sign(v) * Math.min(av / dt, (c.gaz || recul ? 0.35 : m ? 0.95 : 1.7) + hum * 0.9 + 0.0050 * v * v + (c.main ? 5.2 : 0)); const pente = G * Math.sin(this.pit) * 0.75; if (m || av > 0.05) a += Math.abs(pente) < 0.55 && av < 0.2 && !c.gaz && !c.frein ? 0 : pente; if (!m && av < 0.15) a = -v / dt;
    v += a * dt; if (Math.abs(v) < 0.02 && !c.gaz && !c.frein) v = 0; this.acc = amorti(this.acc, a, 8, dt); const grip = (c.main ? 1.7 : lerp(9, 3.6, hum)) * (av > 9 ? 0.8 : 1); lat *= Math.exp(-grip * dt); const om = v * Math.tan(this.delta) / (2 * F.demi) * (c.main && av > 3 ? 1.35 : 1); this.rate = amorti(this.rate, om, 7, dt); this.glisse = Math.abs(lat) + (c.gaz > 0.6 && av < 2.5 ? hum * 1.4 : 0);
    // le nez tourne autour de l'essieu arrière ; l'inertie garde une partie de l'ancienne direction
    const wx = s * v + k * lat, wz = k * v - s * lat; this.cap += this.rate * dt; this.vx = wx; this.vz = wz; const cx = Math.cos(this.cap) * this.rate * F.demi, cz = -Math.sin(this.cap) * this.rate * F.demi; this.x += (this.vx + cx) * dt; this.z += (this.vz + cz) * dt; const s2 = Math.sin(this.cap), k2 = Math.cos(this.cap);
    for (const o of F.chocs) { const p = { x: this.x + s2 * o, z: this.z + k2 * o }, ax = p.x, az = p.z; if (monde.pousser(p, F.rayon, this.y + F.bas, this.y + F.haut, this)) { const dx = p.x - ax, dz = p.z - az, d = Math.hypot(dx, dz); if (d < 1e-5) continue; const nx = dx / d, nz = dz / d, vn = this.vx * nx + this.vz * nz; this.x += dx; this.z += dz; this.cap += clamp((k2 * dx - s2 * dz) * o * 0.22, -0.02, 0.02); if (vn < 0) { this.vx -= nx * vn * 1.18; this.vz -= nz * vn * 1.18; this.choc = Math.max(this.choc, -vn); this.vp += vn * 0.12 * Math.sign(o || 1); this.vy += -vn * 0.05; } } }
    borner(this);
    this.v = this.vx * Math.sin(this.cap) + this.vz * Math.cos(this.cap); this.lat = lat; this.dist += Math.abs(this.v) * dt; this.poser(false, dt);
    // régime et rapports
    const w = Math.abs(this.v); if (this.v < -0.3) this.rapport = -1; else { if (this.rapport < 1) this.rapport = 1; if (this.rapport < 4 && w > F.rap[this.rapport] * 0.97) this.rapport++; else if (this.rapport > 1 && w < F.rap[this.rapport - 1] * 0.72) this.rapport--; } const g = Math.max(1, this.rapport), r = m ? clamp(0.16 + 0.70 * w / F.rap[g] + (w < 3 ? c.gaz * 0.22 : c.gaz * 0.06) + hum * c.gaz * 0.12, 0.16, 1) : 0; this.regime = amorti(this.regime, r, 5.5, dt);
  }
  appliquer(dt, c) {
    const o = this.o, m = this.moteur ? 1 : 0; o.position.set(this.x, this.y + m * Math.sin(this.t * 61) * 0.0009, this.z); o.rotation.set(this.pit + m * Math.sin(this.t * 47) * 0.0005, this.cap, this.rol + m * Math.sin(this.t * 53) * 0.0010 * (1.2 - this.regime)); this.tour = amorti(this.tour, this.delta * 5.2, 14, dt); this.volant.rotation.z = -this.tour;
    this.roues.forEach((r, i) => { r.pivot.position.y = this.hr[i]; if (r.avant) r.pivot.rotation.y = this.delta; r.m.rotation.x += (this.v * dt + (r.avant ? 0 : (c.gaz > 0.6 && Math.abs(this.v) < 3 ? this.boue * 5 * dt : 0))) / (r.ray ?? RAYON); }); this.mats.optique.emissiveIntensity = this.phares ? 26 : 0; this.mats.rouge.emissive.setRGB(1, 0.05, 0.02); this.mats.rouge.emissiveIntensity = this.frein ? 7 : this.phares ? 1.6 : 0; o.updateMatrixWorld(true);
  }
}
export { BOITES };
