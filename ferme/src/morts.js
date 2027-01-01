// Les morts de la ville : lents, attirés par le bruit et par ce qui bouge. Corps sculptés et squelette repris de zombie/.
import * as THREE from 'three';
import { Rig } from '../../zombie/src/rig.js';
import { equiper } from './matieres.js';
import { V, hasard, bruit, clamp, lerp, doux } from './outils.js';
import { VILLE, bordIlot, enVille } from './relief.js';
import { etageDe, immeubleDe } from './plan.js';

const PI = Math.PI, TAU = PI * 2, amorti = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), ecart = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
/** Habitants : silhouettes contemporaines, décrites comme les KINDS de zombie/src/models/undead.js. */
export const HABITANTS = {
  passant: { gaunt: 0.5, girth: 0, top: 'shirt', belt: true, bottom: 'pants', boots: true, hair: 'short', beard: null, wound: 'cheek', holes: 0.66 },
  employe: { gaunt: 0.75, girth: 0, top: 'coat', bottom: 'pants', boots: true, hair: 'wisps', beard: null, wound: 'jaw', holes: 0.66 },
  dame: { gaunt: 0.6, girth: -0.25, top: 'shirt', bottom: 'pants', boots: true, hair: 'long', beard: null, wound: 'neck', holes: 0.62, fem: true },
  costaud: { gaunt: -0.2, girth: 1.2, top: 'shirt', rolled: true, belt: true, bottom: 'pants', boots: true, hair: 'short', beard: 'full', wound: 'belly', holes: 0.62 },
};
/** Vêtements : cuir et divers, haut, bas. */
const TENUES = [['#9a9a90', '#77797a', '#4a4a48'], ['#8a8070', '#7d4f42', '#45474a'], ['#8a8a88', '#b5ab95', '#5a4c3e'], ['#777468', '#5c6a4c', '#6a6252'], ['#8a8078', '#4b4d50', '#46433e'], ['#90887a', '#93805a', '#45484b']];

function matiere(tenue, graine) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); m.userData.marque = 0.90;
  return equiper(m, { nom: 'mort', uniforms: { uTenue: { value: tenue.map(c => new THREE.Color(c)) }, uGraine: { value: graine } }, sommetDecl: 'attribute vec4 aSurf; attribute float aFac; varying vec4 vS; varying vec3 vR; varying float vFa;', sommet: 'vS = aSurf; vR = position; vFa = aFac;', decl: 'varying vec4 vS; varying vec3 vR; varying float vFa; uniform vec3 uTenue[3]; uniform float uGraine;', surface: /* glsl */`{
      float oeil = step(vS.x, -0.5), cuir = clamp(vS.x - 1.0, 0.0, 1.0), drap = clamp(vS.x, 0.0, 1.0) * (1.0 - cuir), peau = (1.0 - oeil) * (1.0 - max(cuir, drap)); vec3 q = vR + uGraine * 0.37, c = vColor.rgb; vec4 a = texture2D(gBruit, q.xy * 0.9 + q.z * 0.6), b = texture2D(gBruit, q.zy * 3.7 + q.x * 2.1), d = texture2D(gBruit, vec2(q.x + q.z, q.y) * 15.0); float r = 0.85, h = 0.0;
      vec3 k = c * (0.95 + 0.55 * b.r); k = mix(k, vec3(dot(k, vec3(0.35, 0.5, 0.15))) * vec3(1.02, 0.96, 0.80), 0.35) * 0.72; k = mix(k, k * vec3(0.72, 0.64, 0.68), smoothstep(0.5, 0.8, a.r) * 0.6); k = mix(k, k * vec3(0.80, 0.88, 0.70), smoothstep(0.5, 0.8, a.g) * 0.5); float v = smoothstep(0.035, 0.0, abs(texture2D(gBruit, q.xy * 2.6 + q.z * 1.9).r - 0.5)) * smoothstep(0.35, 0.6, a.b); k *= mix(vec3(1.0), vec3(0.62, 0.55, 0.66), v * 0.7);
      vec3 t = c * uTenue[int(clamp(vFa + 0.5, 0.0, 2.0))] * (0.72 + 0.55 * b.r) * (0.88 + 0.24 * d.r); float tr = sin((q.x + q.z) * 2300.0) * sin(q.y * 2300.0) * smoothstep(2.0, 0.7, length(vViewPosition)); t *= 1.0 + 0.14 * tr;
      vec3 u = c * (0.7 + 0.7 * b.r); vec3 col = oeil > 0.5 ? c : k * peau + t * drap + u * cuir; r = oeil > 0.5 ? 0.12 : 0.62 * peau + 0.94 * drap + 0.62 * cuir + (d.g - 0.5) * 0.15; h = (peau * (d.r * 0.0005 + b.r * 0.0010) + drap * (b.r * 0.0026 + d.g * 0.0007) + cuir * d.b * 0.0009) * (1.0 - oeil);
      float sale = (1.0 - oeil) * clamp(vS.w + (a.g - 0.5) * 0.8 + (b.r - 0.5) * 0.6 + 0.06, 0.0, 1.0); col = mix(col, vec3(0.17, 0.122, 0.082) * (0.6 + b.g * 0.8), sale * 0.75); r = mix(r, 0.95, sale * 0.6);
      float sa = vS.y + ((a.b - 0.5) * 0.55 + (b.g - 0.5) * 0.55) * (1.0 - oeil), s1 = smoothstep(0.46, 0.66, sa), s2 = smoothstep(0.78, 1.0, sa); col = mix(col, mix(vec3(0.075, 0.024, 0.016), vec3(0.115, 0.014, 0.011), s2) * (0.7 + b.r * 0.6), s1 * 0.88); r = mix(mix(r, 0.7, s1), 0.28, s2);
      diffuseColor.rgb = col * mix(0.5, 1.0, vS.z); roughnessFactor = clamp(r, 0.05, 1.0); metalnessFactor = 0.0; normal = relief(-vViewPosition, normal, h, faceDirection); }` });
}
const geometrie = o => { const g = new THREE.BufferGeometry(); for (const [n, k, T] of [['position', 3], ['normal', 3], ['color', 3], ['aSurf', 4], ['aFac', 1], ['skinIndex', 4, Uint8Array], ['skinWeight', 4]]) g.setAttribute(n, new THREE.BufferAttribute(T ? T.from(o[n]) : o[n] instanceof Float32Array ? o[n] : Float32Array.from(o[n]), k)); g.setIndex(new THREE.BufferAttribute(o.index instanceof Uint32Array ? o.index : Uint32Array.from(o.index), 1)); return g; };

/** Demande les sculptures aux workers ; à lancer tôt, avant de fermer l'atelier. */
export const sculpterMorts = atelier => Promise.all(Object.keys(HABITANTS).flatMap(k => [0, 1, 2].map(lod => atelier.faire({ type: 'mort', nom: k, K: HABITANTS[k], lod }))));

export class Horde {
  constructor(corps, { groupe, monde, son, nb = 14, places = [], visible = () => true }) {
    this.visible = visible; this.dans = (x, z) => !!monde.chez(x, z); this.haut = (x, z, y) => this.dans(x, z) ? monde.sol(x, z, y) : monde.hauteur(x, z);
    this.monde = monde; this.son = son; this.r = hasard(66); this.g = new THREE.Group(); this.g.name = 'morts'; groupe.add(this.g); this.t = 0; this.rale = 2; this.bruit = null; const noms = Object.keys(HABITANTS), G = noms.map((_, i) => [0, 1, 2].map(l => geometrie(corps[i * 3 + l]))), r = this.r; this.L = [];
    this.G = G; this.noms = noms; const sol = { floor: (x, z, y) => this.haut(x, z, y), push: (p, d, y0, y1) => monde.pousser(p, d, y0, y1, true) }; this.solRag = sol;
    for (let i = 0; i < nb; i++) this.placer(this.creer(), i < PLACES.length ? PLACES[i] : null); this.habiter(places);
  }
  creer() {
    const r = this.r, noms = this.noms, i = this.L.length, k = i % noms.length, rig = new Rig(this.G[k], matiere(TENUES[(i * 5 + 1) % TENUES.length], r() * 9)); rig.root.traverse(o => o.layers.enable(1)); for (const m of rig.meshes) m.frustumCulled = true; this.g.add(rig.root); const z = { rig, graine: r() * 50, taille: r.entre(0.95, 1.05) * (noms[k] === 'dame' ? 0.95 : 1), limp: r() < 0.6 ? (r() < 0.5 ? 0 : 1) : -1, lent: r.entre(0.40, 0.78), bras: [r() < 0.5 ? r() : 0, r() < 0.4 ? r() : 0] }; rig.root.scale.setScalar(z.taille); z.costaud = noms[k] === 'costaud'; this.L.push(z); return z;
  }
  /** Installe les habitants d'un immeuble : places [x, y, z, cap] en repère monde. */
  habiter(places) { for (const q of places) { const z = this.creer(); z.chez = q; z.bat = immeubleDe(q[0], q[1] + 0.2, q[2]); z.niveau = etageDe(q[0], q[1] + 0.2, q[2]); this.rentrer(z); } }
  placer(z, p, loin = null) {
    const r = this.r; for (let i = 0; i < 60; i++) { const u = p ? p[0] : r.entre(-60, 88), v = p ? p[1] : r() < 0.6 ? r.entre(-10, 10) : r.entre(8, 90), x = u + VILLE.x, w = v + VILLE.z; if (!p) { const c = { x, z: w }; if (bordIlot(u, v) < -3.5 || this.monde.pousser(c, 0.4, 0.4, 1.7, true)) continue; if (loin && Math.hypot(x - loin.x, w - loin.z) < 45) continue; } Object.assign(z, { x, z: w, y: this.monde.hauteur(x, w), pv: z.costaud ? 5 : 3, boite: 1, cap: p?.[2] ?? r() * TAU, v: 0, phase: r(), etat: 'erre', tv: 0, but: null, attente: r() * 5, tend: 0, regard: 0, voix: 0, pen: 0, dx: 0, dz: 0, sol: 0, coup: 0, bute: 0 }); z.rig.rag = null; z.rig.frozen = false; z.rig.root.quaternion.identity(); return; }
  }
  /** Remet un mort de l'immeuble à sa place. */
  rentrer(z) { const [x, y, w, cap] = z.chez; this.placer(z, [x - VILLE.x, w - VILLE.z, cap]); z.y = this.monde.sol(x, w, y + 0.3); z.niveau = etageDe(x, z.y + 0.2, w); }
  /** Un bruit fort attire les morts alentour. */
  appel(x, z, portee, y = 0) { this.bruit = { x, z, y, portee, t: this.t }; }
  /** o : proie { x, y, z, volant, v }, camion, oeil (caméra). */
  maj(dt, o) {
    this.t += dt; const J = o.jeu, P = J.pickup, volant = J.mode === 'volant', cx = o.oeil.x, cz = o.oeil.z, s = Math.sin(P.cap), k = Math.cos(P.cap), actif = J.mode === 'pied' || volant; this.g.visible = cx > 120; if (!this.g.visible) return;
    if (volant && P.moteur && Math.abs(P.v) > 1) this.appel(P.x, P.z, 34 + Math.abs(P.v) * 2); if (this.bruit && this.t - this.bruit.t > 6) this.bruit = null;
    for (const z of this.L) {
      const dx = J.x - z.x, dz = J.z - z.z, d = z.d = Math.hypot(dx, dz), dc = Math.hypot(cx - z.x, cz - z.z), R = z.rig, tour = !!z.chez, memeNiveau = Math.abs(J.y - z.y) < 2.3; R.root.visible = dc < 150 && (!tour || this.visible(z.bat, z.niveau)); if (tour && !R.root.visible) continue; R.setLod(dc < 4.2 ? 0 : dc < 15 ? 1 : 2); for (const m of R.meshes) m.castShadow = dc < 45;
      if (z.etat === 'mort') { z.sol += dt; R.ragdoll(dt); if (!tour && z.sol > 26) { R.root.position.y -= (z.sol - 26) * 0.12; if (z.sol > 34 || dc > 80) this.placer(z, null, J); } continue; }
      // choc avec le pick-up
      if (!tour) { const a = (z.x - P.x) * k - (z.z - P.z) * s, b = (z.x - P.x) * s + (z.z - P.z) * k, vit = Math.hypot(P.vx, P.vz); if (vit > 1.6 && Math.abs(a) < 1.25 && b > -2.6 && b < 2.75 && Math.sign(P.v) * b > -0.6) { R.root.position.set(z.x, z.y, z.z); z.etat = 'mort'; z.sol = 0; R.startRagdoll(V(P.vx * 1.05 + a * 1.2, 1.2 + vit * 0.16, P.vz * 1.05), this.solRag); P.vx *= 0.93; P.vz *= 0.93; this.son.jouer('corps', dc * 0.3); J.secousse = Math.max(J.secousse, 0.35); J.fauches = (J.fauches || 0) + 1; continue; } }
      // perception : proie visible devant, très proche, ou bruit
      const face = Math.cos(ecart(z.cap, Math.atan2(dx, dz))), voit = actif && memeNiveau && enVille(J.x, J.z, 20) && (d < (tour ? 2.5 : 5) || d < (face > 0.2 ? 20 : 9)) && (!(tour || J.etage >= 0) || this.vue(z, J, d, dt)); if (voit) { z.etat = z.etat === 'agrippe' ? 'agrippe' : 'suit'; z.but = [J.x, J.z]; z.attente = 7; } else if (this.bruit && (!tour || Math.abs(this.bruit.y - z.y) < 2.3) && Math.hypot(this.bruit.x - z.x, this.bruit.z - z.z) < this.bruit.portee) { z.etat = 'suit'; z.but = [this.bruit.x, this.bruit.z]; z.attente = 5; } else if (z.etat !== 'erre' && (z.attente -= dt) < 0) { z.etat = 'erre'; z.but = null; }
      if (z.etat === 'erre' && (z.attente -= dt) < 0) { const r = this.r; z.attente = r.entre(5, 14); if (r() < 0.45) z.but = null; else { const a = z.cap + r.pm(1.6), l = r.entre(4, 14); z.but = [z.x + Math.sin(a) * l, z.z + Math.cos(a) * l]; } }
      const portee = volant ? 0 : 0.85; let cible = 0, cap = z.cap; if (z.but) { const bx = z.but[0] - z.x, bz = z.but[1] - z.z, l = Math.hypot(bx, bz); if (l > (z.etat === 'suit' ? portee : 0.6)) { cible = z.lent * z.boite * (z.etat === 'erre' ? 0.6 : 1); cap = Math.atan2(bx, bz); } else if (z.etat === 'erre') z.but = null; else cap = Math.atan2(bx, bz); }
      if (z.bute > 0) { z.bute -= dt; cible = 0; }
      if (z.coup > 0 || (voit && !volant && d < 1.05 && z.bute <= 0 && Math.abs(J.y - z.y) < 1)) { const a = z.coup; z.coup += dt; cible = d > 0.8 ? 0.25 : 0; if (a < 0.62 && z.coup >= 0.62 && d < 1.3 && !volant) J.blesser(z); if (z.coup > 1.7) z.coup = 0; }
      z.cap += clamp(ecart(z.cap, cap), -1.5 * dt, 1.5 * dt) * (Math.abs(ecart(z.cap, cap)) > 0.02 ? 1 : 0); const al = Math.max(0.25, Math.cos(ecart(z.cap, cap))); z.v = amorti(z.v, cible * al, 2.2, dt); const pas = 0.72 + 0.28 * Math.sin(z.phase * TAU * 2 + 1); const p = { x: z.x + (Math.sin(z.cap) * z.v * pas + z.dx) * dt, z: z.z + (Math.cos(z.cap) * z.v * pas + z.dz) * dt }; z.dx *= Math.exp(-3.4 * dt); z.dz *= Math.exp(-3.4 * dt);
      for (const y of this.L) if (y !== z && y.etat !== 'mort') { const ex = p.x - y.x, ez = p.z - y.z, l = Math.hypot(ex, ez); if (l < 0.62 && l > 1e-3) { p.x += ex / l * (0.62 - l) * 0.5; p.z += ez / l * (0.62 - l) * 0.5; } } if (!volant && actif) { const ex = p.x - J.x, ez = p.z - J.z, l = Math.hypot(ex, ez); if (l < 0.62 && l > 1e-3) { p.x += ex / l * (0.62 - l); p.z += ez / l * (0.62 - l); } }
      if (dc < 90) { if (this.monde.pousser(p, 0.28, z.y + 0.4, z.y + 1.6, true) && z.etat === 'erre' && this.r() < dt * 1.5) z.but = null; } const h = this.haut(p.x, p.z, z.y); if (Math.abs(h - z.y) < 0.6) { z.x = p.x; z.z = p.z; z.y = amorti(z.y, h, 9, dt); } else if (z.etat === 'erre') z.but = null; if (tour) z.niveau = Math.max(0, etageDe(z.x, z.y + 0.2, z.z)); this.animer(z, dt, dc);
      z.voix = amorti(z.voix, 0, 1.6, dt);
    }
    if ((this.rale -= dt) < 0) { const L = this.L.filter(z => z.etat !== 'mort' && Math.abs(z.y - J.y) < 3).sort((a, b) => a.d - b.d); const z = L[Math.floor(this.r() ** 2 * Math.min(6, L.length))]; this.rale = this.r.entre(0.9, 4.5); if (z && z.d < 45) { this.son.rale(z.d * 0.4, z.etat === 'suit' ? 1.15 : 0.9); z.voix = 1; } }
  }
  /** Ligne de vue, vérifiée de temps en temps. */
  vue(z, J, d, dt) { z.tv -= dt; if (z.tv > 0) return z.vu; z.tv = 0.3 + this.r() * 0.2; const o = V(z.x, z.y + 1.5, z.z), q = V(J.x, J.y + 1.45, J.z).sub(o), l = q.length(); return z.vu = l < 0.6 || this.monde.libre(o, q.divideScalar(l), l, 0.01) > l - 0.25; }
  /** Premier corps traversé par une balle : { t, z, part }. */
  rayon(o, d, max) { let b = null; for (const z of this.L) { if (!z.rig.root.visible) continue; const x = z.rig.rag ? z.rig.rag.P[1].x : z.x, w = z.rig.rag ? z.rig.rag.P[1].z : z.z, l = d.x * d.x + d.z * d.z, u = clamp(((x - o.x) * d.x + (w - o.z) * d.z) / (l || 1), 0, max); if (Math.hypot(x - o.x - d.x * u, w - o.z - d.z * u) > 1.4) continue; for (const k of z.rig.capsules()) { const h = rayCapsule(o, d, k.a, k.b, k.r * z.taille * 1.08); if (h >= 0 && h < max && (!b || h < b.t)) b = { t: h, z, part: k.part }; } } return b; }
  /** Une balle touche : la tête tue, le reste use. */
  toucher(z, part, d, p) {
    if (z.etat === 'mort') { z.rig.push(p, V(d.x, d.y + 0.2, d.z).multiplyScalar(2.2), 0.6); return { mort: false }; } const tete = part === 'head', c = Math.cos(z.cap), s = Math.sin(z.cap); z.pv -= tete ? 9 : part === 'torso' ? 1 : 0.6; z.rig.hit(d.x * c - d.z * s, d.x * s + d.z * c, tete ? 1.6 : 1.1, tete); z.voix = 1; z.coup = 0; z.bute = Math.max(z.bute, 0.55); z.dx += d.x * 1.3; z.dz += d.z * 1.3; if (part.startsWith('leg')) z.boite = Math.max(0.35, z.boite * 0.6);
    if (z.pv > 0) return { mort: false }; z.rig.root.updateMatrixWorld(true); z.etat = 'mort'; z.sol = 0; z.rig.startRagdoll(V(d.x * 1.9, 0.35, d.z * 1.9), this.solRag); z.rig.push(p, V(d.x, d.y, d.z).multiplyScalar(tete ? 3.2 : 2), 0.5); return { mort: true };
  }
  /** Repousse ce qui est devant soi. */
  repousser(x, z, cap, y = 0) { let n = 0; for (const m of this.L) { if (m.etat === 'mort' || Math.abs(m.y - y) > 1.2) continue; const dx = m.x - x, dz = m.z - z, d = Math.hypot(dx, dz); if (d > 1.7 || (dx * Math.sin(cap) + dz * Math.cos(cap)) / Math.max(d, 0.01) < 0.2) continue; const f = 3.6 / Math.max(d, 0.5) * 0.8; m.dx = dx / Math.max(d, 0.1) * f; m.dz = dz / Math.max(d, 0.1) * f; m.bute = 1.9; m.coup = 0; const c = Math.cos(m.cap), s = Math.sin(m.cap), lx = dx * c - dz * s, lz = dx * s + dz * c; m.rig.hit(lx / d, lz / d, 1.0, true); n++; } return n; }
  /** Fait le vide autour d'un point (après une chute). */
  eloigner(p) { for (const z of this.L) if (z.chez) { if (z.etat !== 'mort') this.rentrer(z); } else if (z.etat !== 'mort' && Math.hypot(z.x - p.x, z.z - p.z) < 25) this.placer(z, null, p); }

  animer(z, dt, dc) {
    const R = z.rig, t = this.t + z.graine, root = R.root, S = z.taille; root.position.set(z.x, z.y, z.z); root.rotation.set(0, z.cap, 0); R.springs(dt); const n = (k, o = 0) => bruit(t * k, o + z.graine) - 0.5, foulee = lerp(0.50, 0.92, doux(0.2, 0.9, z.v)) * S; if (z.v > 0.04) z.phase = (z.phase + z.v * dt / foulee) % 1;
    const duty = 0.66, k = doux(0.04, 0.3, z.v), feet = []; for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1, ph = (z.phase + i * 0.5) % 1, demi = foulee * duty / 2 / S, boite = z.limp === i; let fz, fy = 0.085, pt = 0; if (ph < duty) { const u = ph / duty; fz = lerp(demi, -demi, u); pt = doux(0.75, 1, u) * 0.18; fy += doux(0.75, 1, u) * 0.03; } else { const u = (ph - duty) / (1 - duty), e = u * u * (3 - 2 * u); fz = lerp(-demi, demi, e); fy += Math.sin(u * PI) * (boite ? 0.012 : 0.05) + 0.03 * (1 - u); pt = lerp(0.55, -0.18, doux(0, 0.75, u)) * (boite ? 0.3 : 0.6); } const f = { x: (0.115 + (boite ? 0.05 : 0) + Math.sin(z.graine + i) * 0.02) * sg, y: lerp(0.085, fy, k), z: lerp((i ? -0.07 : 0.09) * (1 + Math.sin(z.graine)), fz - 0.02, k), pitch: pt * k, yaw: sg * (0.16 + (boite ? 0.38 : 0)) }; if (dc < 14) { const c = Math.cos(z.cap), s = Math.sin(z.cap); f.y += clamp((this.haut(z.x + (f.x * c + f.z * s) * S, z.z + (f.z * c - f.x * s) * S, z.y) - z.y) / S, -0.15, 0.2); } feet.push(f); }
    const sw = Math.sin(z.phase * TAU), c2 = Math.cos(z.phase * TAU * 2), vo = 0.22 + 0.12 * Math.sin(z.graine * 3), bo = z.limp >= 0 ? (z.limp ? -1 : 1) * 0.06 : 0, suit = z.etat === 'suit'; z.regard = amorti(z.regard, suit ? 1 : 0, 2.5, dt); const tic = Math.sin(t * 1.3) > 0.94 ? Math.sin(t * 37) * 0.09 : 0; const re = z.bute > 0 ? doux(0, 0.6, z.bute) : 0;
    const hips = { x: -sw * 0.045 * k + n(0.35, 3) * 0.06 * (1 - k), y: 0.90 - 0.02 * k * (0.5 + 0.5 * c2) - Math.abs(bo) * 0.4 - re * 0.05, z: -0.02 - re * 0.05, pitch: 0.06 - re * 0.15, yaw: sw * 0.10 * k, roll: -sw * 0.06 * k + bo * Math.max(0, sw) }, spine = [vo * 0.5 + n(0.5, 7) * 0.14 - re * 0.3, -sw * 0.05 * k, n(0.3, 11) * 0.20], chest = [vo * 0.5 + n(0.6, 17) * 0.10 - re * 0.25, -sw * 0.11 * k, n(0.4, 21) * 0.16 - bo], neck = [-vo * 0.35 * z.regard + 0.14 + n(0.5, 31) * 0.2, n(0.3, 37) * 0.5 * (1 - z.regard * 0.6), n(0.22, 41) * 0.7 + tic], head = [-vo * 0.45 * z.regard + 0.06 + n(0.7, 43) * 0.18, n(0.4, 47) * 0.35 * (1 - z.regard * 0.5), n(0.25, 53) * 0.45 + tic * 1.4]; let jaw = 0.12 + Math.max(0, n(0.8, 59)) * 0.5 + z.voix * 0.35;
    z.tend = amorti(z.tend, suit ? doux(10, 2.5, z.d) * 0.85 + 0.10 : 0, 1.8, dt); const arms = [0, 1].map(i => { const sg = i ? -1 : 1, q = clamp(z.tend + z.bras[i] * (suit ? 0.7 : 0.18), 0, 1), bal = Math.sin((z.phase + i * 0.5) * TAU), a = V(sg * 0.28, -1, 0.10 - bal * 0.16 * k + re * 0.5), f = V(sg * 0.08, -1, 0.34 - bal * 0.12 * k + re), g = V(sg * (0.22 + n(0.5, 61 + i) * 0.4), -0.22 + n(0.6, 67 + i) * 0.5 + vo * 0.6, 1), h = V(-sg * 0.08 + n(0.7, 71 + i) * 0.35, 0.08 + n(0.8, 73 + i) * 0.5 + vo * 0.5, 1); return { dir: a.normalize().lerp(g.normalize(), q), fore: f.normalize().lerp(h.normalize(), q), twist: 0, roll: sg * lerp(0.2, 1.2, q), wrist: [0, 0, 0.12 + q * 0.35 + n(0.9, 79 + i) * 0.4], curl: 0.35 + n(1.1, 83 + i) * 0.7 }; });
    if (z.coup > 0) { const a = z.coup, e = a < 0.4 ? -0.16 * doux(0, 0.4, a) : a < 0.62 ? lerp(-0.16, 0.42, doux(0.4, 0.62, a)) : lerp(0.42, 0, doux(0.9, 1.6, a)), g = doux(0, 0.4, a) * (1 - doux(1.1, 1.7, a)); spine[0] += e * 0.7; chest[0] += e * 0.5; neck[0] += e * 0.3; head[0] -= e * 0.9; jaw += a < 0.62 ? 0.75 * g : 0.1; arms.forEach((x, i) => { const s = i ? -1 : 1; x.dir.lerp(V(s * 0.25, 0.1, 1).normalize(), g); x.fore.lerp(V(-s * 0.55, 0.05, 1).normalize(), g); }); }
    R.pose({ hips, spine, chest, neck, head, jaw, arms, feet, knee: 0.05 });
  }
}
/** Distance d'entrée d'un rayon dans une capsule, ou -1. */
function rayCapsule(o, d, a, b, r) { const ax = b.x - a.x, ay = b.y - a.y, az = b.z - a.z, ox = o.x - a.x, oy = o.y - a.y, oz = o.z - a.z, aa = ax * ax + ay * ay + az * az, ad = ax * d.x + ay * d.y + az * d.z, ao = ax * ox + ay * oy + az * oz, od = ox * d.x + oy * d.y + oz * d.z, oo = ox * ox + oy * oy + oz * oz, A = aa - ad * ad, B = aa * od - ao * ad, C = aa * oo - ao * ao - r * r * aa; let h = B * B - A * C; if (h >= 0 && A > 1e-9) { const t = (-B - Math.sqrt(h)) / A, y = ao + t * ad; if (y > 0 && y < aa) return t; } let m = -1; for (const c of [a, b]) { const x = o.x - c.x, y = o.y - c.y, z = o.z - c.z, e = x * d.x + y * d.y + z * d.z, f = x * x + y * y + z * z - r * r; h = e * e - f; if (h >= 0) { const t = -e - Math.sqrt(h); if (t >= 0 && (m < 0 || t < m)) m = t; } } return m; }
/** Premiers morts autour du carrefour : u, v, cap. */
const PLACES = [[2.5, 1.0, -1.3], [7.0, -3.2, -1.7], [-4.0, 13, 2.6], [15, 2.4, -1.5], [-0.5, 21, 3.0], [22, -8.8, -1.6], [8.6, 8.6, -2.2], [30, 1.5, -1.6], [-12.6, 15, 2.2], [-36, 1.0, 1.4], [46, 3.0, -1.5], [2, 36, 3.1], [10, -9.5, -1.5], [60, -1, -1.6]];
