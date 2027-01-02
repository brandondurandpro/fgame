// Le personnage : maillage sculpté, marche, course, escaliers, conduite, lampe torche.
import * as THREE from 'three';
import { Rig, B } from '../../zombie/src/rig.js';
import { equiper } from './matieres.js';
import { clamp, lerp, doux } from './outils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, amorti = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), LB = 0.285, LA = 0.315;
const d1 = V(), d2 = V(), d3 = V(), qi = new THREE.Quaternion(), M4 = new THREE.Matrix4();
/** Bras replié vers une cible (repère du corps) : renvoie directions du bras et de l'avant-bras dans le repère du buste. */
function plier(ep, cible, coude, buste) { d1.copy(cible).sub(ep); const d = clamp(d1.length(), 0.12, LB + LA - 0.004); d1.normalize(); d2.copy(coude).addScaledVector(d1, -coude.dot(d1)).normalize(); const a = Math.acos(clamp((LB * LB + d * d - LA * LA) / (2 * LB * d), -1, 1)), dir = d1.clone().multiplyScalar(Math.cos(a)).addScaledVector(d2, Math.sin(a)); d3.copy(ep).addScaledVector(d1, d).sub(d2.copy(ep).addScaledVector(dir, LB)).normalize(); qi.copy(buste).invert(); return { dir: dir.applyQuaternion(qi), fore: d3.clone().applyQuaternion(qi) }; }

/** Outils : la main droite les tient en (0, prise, 0), le manche monte selon +y, le fer regarde +z. */
export function modeleOutil(type) {
  const g = new THREE.Group(), mat = (c, r = 0.6, m = 0) => equiper(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), { nom: 'simple' }), bois = mat(0x80522a, 0.75), acier = mat(0x9a9890, 0.35, 0.8), sombre = mat(type === 'hache' ? 0x8c2015 : 0x3c3d3a, 0.5, 0.55), poser = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const fer = (pts, ep) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: ep, bevelEnabled: false }).translate(0, 0, -ep / 2);
  if (type === 'hache') { // fer dessiné dans le plan (avant, haut)
    poser(new THREE.CylinderGeometry(0.019, 0.022, 0.76, 10).translate(0, 0.34, 0), bois); poser(new THREE.CylinderGeometry(0.027, 0.027, 0.03, 10).translate(0, -0.025, 0), bois);
    poser(fer([[-0.05, 0.615], [0.05, 0.62], [0.11, 0.575], [0.11, 0.735], [0.05, 0.69], [-0.05, 0.695]], 0.036).rotateY(-Math.PI / 2), sombre); poser(fer([[0.108, 0.572], [0.165, 0.552], [0.178, 0.655], [0.16, 0.752], [0.108, 0.738]], 0.016).rotateY(-Math.PI / 2), acier);
  } else {
    poser(new THREE.CylinderGeometry(0.019, 0.019, 0.74, 10).translate(0, 0.39, 0), bois); poser(new THREE.TorusGeometry(0.05, 0.014, 8, 20).scale(1.15, 0.9, 1).translate(0, -0.02, 0), bois); poser(new THREE.CylinderGeometry(0.026, 0.022, 0.13, 10).translate(0, 0.77, 0), sombre);
    poser(fer([[-0.095, 0.80], [0.095, 0.80], [0.09, 0.95], [0.055, 1.02], [0, 1.05], [-0.055, 1.02], [-0.09, 0.95]], 0.012), acier); poser(new THREE.BoxGeometry(0.20, 0.022, 0.03).translate(0, 0.81, 0), sombre);
  }
  return g;
}
/** Poses d'un coup : [instant, poing droit (repère du corps, -x à droite), direction du manche, direction du fer, torsion, penché]. */
const GESTES = {
  hache: { prise: 0.20, gauche: 0.02, cles: [[0, [-0.28, 0.93, 0.10], [-0.12, -0.72, 0.68], [0, 0.68, 0.72], 0, 0], [0.38, [-0.30, 1.48, 0.02], [-0.55, 0.60, -0.58], [0.45, 0.65, 0.60], -0.55, -0.04], [0.55, [-0.03, 1.13, 0.40], [0.34, -0.10, 0.94], [0.94, 0, -0.34], 0.10, 0.10], [0.70, [0.13, 1.03, 0.30], [0.82, -0.30, 0.48], [0.46, -0.10, -0.88], 0.45, 0.14], [1, [-0.28, 0.93, 0.10], [-0.12, -0.72, 0.68], [0, 0.68, 0.72], 0, 0]] },
  pelle: { prise: 0.36, gauche: 0.015, cles: [[0, [-0.27, 0.95, 0.14], [-0.06, -0.50, 0.86], [0, 0.86, 0.50], 0, 0], [0.34, [-0.14, 1.24, 0.22], [0.06, -0.62, 0.78], [0, 0.78, 0.62], -0.15, -0.02], [0.55, [-0.07, 0.86, 0.36], [0.05, -0.88, 0.47], [0, 0.47, 0.88], 0, 0.34], [0.76, [-0.16, 1.05, 0.34], [-0.38, -0.20, 0.90], [0.35, 0.92, 0.18], -0.35, 0.10], [1, [-0.27, 0.95, 0.14], [-0.06, -0.50, 0.86], [0, 0.86, 0.50], 0, 0]] }
};
/** État du geste à l'instant u (0..1), ou au repos. */
function geste(type, u) {
  const K = GESTES[type].cles; let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = clamp((u - a[0]) / (b[0] - a[0])), k = i === 1 ? t * t : i === 2 ? t * (2 - t) : t * t * (3 - 2 * t), m = j => V(...a[j]).lerp(V(...b[j]), k);
  return { G: m(1), u: m(2).normalize(), f: m(3).normalize(), torsion: lerp(a[4], b[4], k), penche: lerp(a[5], b[5], k) };
}

export class Perso {
  constructor(o, M) {
    const g = new THREE.BufferGeometry(); for (const [n, k, T] of [['position', 3], ['normal', 3], ['color', 3], ['aSurf', 4], ['skinIndex', 4, Uint8Array], ['skinWeight', 4]]) g.setAttribute(n, new THREE.BufferAttribute(T ? T.from(o[n]) : o[n] instanceof Float32Array ? o[n] : Float32Array.from(o[n]), k)); g.setIndex(new THREE.BufferAttribute(o.index, 1)); this.uSac = { value: 1 };
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); m.userData.marque = 0.60; equiper(m, { nom: 'perso', uniforms: { uSac: this.uSac }, sommetDecl: 'attribute vec4 aSurf; varying vec4 vS; varying vec3 vR;', sommet: 'vS = aSurf; vR = position;', decl: 'varying vec4 vS; varying vec3 vR; uniform float uSac;', surface: `{ float k = floor(vS.x + 0.5), L = floor(vS.w + 0.5); if (uSac < 0.5 && (L == 5.0 || L == 6.0 || L == 8.0)) discard; vec3 q = vR; vec4 a = texture2D(gBruit, q.xy * 1.7 + q.z), b = texture2D(gBruit, q.zy * 5.0 + q.x * 3.0), c = texture2D(gBruit, vec2(q.x + q.z, q.y) * 17.0); vec3 col = diffuseColor.rgb; float r = 0.9, h = 0.0;
      if (k == 1.0) { float t = sin((q.x + q.z) * 2600.0) * sin(q.y * 2600.0), f = smoothstep(1.4, 0.5, length(vViewPosition)); col *= (0.76 + 0.45 * b.r) * (1.0 + 0.18 * t * f) * mix(1.0, 0.75 + 0.5 * c.r, 0.6); h = b.r * 0.0018 + c.g * 0.0006; } else if (k == 2.0) { col *= 0.65 + 0.7 * b.r; r = 0.55 + 0.3 * c.g; h = c.b * 0.0009 + b.b * 0.0012; } else if (k == 3.0) { r = 0.08; } else { r = 0.52 + 0.2 * c.r; col *= 0.85 + 0.3 * c.g; h = c.r * 0.0003; }
      if (L == 1.0 && !(q.y > 1.475 && length(q.xz) < 0.098)) { // chemise de bûcheron : carreaux tissés, coutures d'épaule et boutonnage
        bool manche = abs(q.x) > 0.205; vec2 w = manche ? vec2((abs(q.x) - q.y) * 0.7071, q.z) : vec2(q.y, q.x); vec2 g = fract(w * 11.5), l = smoothstep(0.02, 0.0, abs(g - 0.5) - 0.24), m = smoothstep(0.012, 0.0, abs(fract(w * 11.5 + 0.5) - 0.5) - 0.018); float t = 0.5 + 0.5 * sin((w.x + w.y) * 2900.0) * smoothstep(1.6, 0.5, length(vViewPosition));
        col = mix(vec3(0.125, 0.135, 0.150), vec3(0.042, 0.052, 0.072), l.x); col = mix(col, mix(vec3(0.115, 0.036, 0.026), vec3(0.030, 0.026, 0.030), l.x), l.y * (0.55 + 0.25 * t)); col = mix(col, vec3(0.30, 0.25, 0.17), max(m.x, m.y) * (0.45 + 0.4 * t)); col *= (0.72 + 0.5 * b.r) * (0.85 + 0.3 * c.g);
        float cou = smoothstep(0.006, 0.002, abs(abs(q.x) - 0.205)) + (q.z > 0.0 ? smoothstep(0.004, 0.001, abs(abs(q.x) - 0.022)) : 0.0); col *= 1.0 - 0.5 * min(cou, 1.0); h = b.r * 0.0022 + c.g * 0.0008 - cou * 0.001; r = 0.92; }
      if (k < 2.5) { float s = smoothstep(0.62, 0.30, a.r * 0.35 + b.g * 0.35 + c.r * 0.15 + 0.28 - vS.z * 0.55); vec3 boue = mix(vec3(0.115, 0.075, 0.045), vec3(0.21, 0.155, 0.105), b.b); col = mix(col, boue, s * (k == 0.0 ? 0.25 : 0.85)); r = mix(r, 0.95, s * 0.8); }
      col *= vS.y; diffuseColor.rgb = col; roughnessFactor = r; metalnessFactor = 0.0; normal = relief(-vViewPosition, normal, h, faceDirection); }` });
    this.rig = new Rig([g], m); this.maille = this.rig.meshes[0]; this.maille.frustumCulled = false; this.phase = 0; this.t = 0; this.cap = 0; this.pied = [0, 0]; this.v = 0; this.k = 0; this.c = 0; this.lampe = 0; this.penche = 0; this.pas = null; this.ap = 0; this.main = 0;
    this.torche = new THREE.Group(); const cyl = (r0, r1, l, z, c, o = {}) => { const x = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, l, 20).rotateX(Math.PI / 2), equiper(new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.6, ...o }), { nom: 'simple' })); x.position.z = z; x.castShadow = true; this.torche.add(x); return x; }; cyl(0.016, 0.016, 0.15, 0, 0x24262a); cyl(0.027, 0.017, 0.045, 0.095, 0x24262a); this.verre = cyl(0.024, 0.024, 0.003, 0.119, 0x111111, { emissive: 0xfff0d0, emissiveIntensity: 0, metalness: 0 }); this.torche.position.set(-0.062, -0.072, 0.0); this.torche.visible = false; this.rig.bones[B.handR].add(this.torche);
    // outils en main ; outil : null, 'hache' ou 'pelle' ; frappe : avancement du coup (0..1) ou null
    this.outil = null; this.frappe = null; this.outils = {}; for (const n of ['hache', 'pelle']) { const o = this.outils[n] = modeleOutil(n); o.visible = false; this.rig.root.add(o); }
  }
  get racine() { return this.rig.root; }
  tetePos(v) { return v.setFromMatrixPosition(this.rig.bones[B.head].matrixWorld); }
  /** La torche passe dans la main gauche quand la droite tient l'arme. */
  mainTorche(g) { if (this.gauche === g) return; this.gauche = g; this.rig.bones[g ? B.handL : B.handR].add(this.torche); this.torche.position.set(g ? 0.062 : -0.062, -0.072, 0); }
  tete(cachee) { this.rig.bones[B.head].scale.setScalar(cachee ? 0.001 : 1); }
  /** Marche. e : { x, y, z, cap, v, regardL, regardV, torche, air } ; monde : pour poser les pieds sur les marches. */
  marcher(dt, e, monde) {
    this.t += dt; const R = this.rig, t = this.t; this.v = amorti(this.v, e.v, 10, dt); const v = this.v, k = this.k = clamp(v / 1.3), c = this.c = doux(2.3, 4.0, v), pas = lerp(1.30, 2.55, c), duty = lerp(0.62, 0.36, c), A = pas * duty / 2 * k; this.phase = (this.phase + v * dt / pas) % 1; const AR = e.arme, mf = e.mf ?? 1, ml = e.ml ?? 0, outil = AR?.on ? null : this.outil; this.mainTorche(!!AR?.on || !!outil); const p = this.phase, sn = Math.sin, co = Math.cos; this.lampe = amorti(this.lampe, e.torche ? 1 : 0, 9, dt); this.uSac.value = 1;
    R.root.position.set(e.x, e.y, e.z); R.root.rotation.set(0, e.cap, 0); let bas = 0; const feet = [0, 1].map(i => { const u = (p + i * 0.5) % 1, sg = i ? -1 : 1; let z, l = 0, pi = 0; if (u < duty) { const s = u / duty; z = lerp(A, -A, s); pi = (s < 0.18 ? -0.32 * (1 - s / 0.18) : s > 0.68 ? (s - 0.68) / 0.32 * 0.6 : 0) * k; if (s > 0.68) l = (s - 0.68) / 0.32 * 0.05 * k; } else { const s = (u - duty) / (1 - duty); z = lerp(-A, A, s * s * (3 - 2 * s)); l = (sn(Math.PI * s) * lerp(0.07, 0.24, c) + 0.05 * (1 - s)) * k; pi = lerp(0.85, -0.32, s) * k; } const x = sg * (0.098 - 0.02 * k) + z * ml * 0.7; z *= mf; const sC = Math.sin(e.cap), cC = Math.cos(e.cap); let h = 0; if (monde && !e.air) { const f = monde.sol(e.x + x * cC + z * sC, e.z - x * sC + z * cC, e.y + 0.05); h = clamp(f - e.y, -0.36, 0.40); } this.pied[i] = amorti(this.pied[i], h, 16, dt); bas = Math.min(bas, this.pied[i]); return { x, y: 0.087 + l + this.pied[i] + (e.air ? 0.10 + i * 0.08 : 0), z: z + (k < 0.4 ? (i ? -0.05 : 0.06) * (1 - k / 0.4) : 0), pitch: pi, yaw: sg * lerp(0.22, 0.04, k) }; });
    // un pas à chaque appui
    const n = Math.floor(p * 2); if (n !== this.ap && k > 0.25) this.pas?.(c); this.ap = n;
    const s1 = sn(p * TAU), resp = sn(t * 1.35) * 0.010 * (1 - k), osc = sn(t * 0.5) * (1 - k), L = this.lampe, arms = [0, 1].map(i => { const sg = i ? -1 : 1, w = -co((p + i * 0.5) * TAU) * k, o = { dir: V(sg * (0.17 + 0.03 * osc), -1, lerp(w * 0.36, w * 0.72 - 0.22, c) - 0.02), fore: V(sg * lerp(0.05, -0.22, c), lerp(-1, -0.15 + w * 0.4, c), lerp(0.20 + Math.max(0, w) * 0.40, 1, c)), twist: 0, roll: sg * 0.25, wrist: [0, 0, 0.12], curl: lerp(0.32, 0.8, c) }; if (i === (AR?.on || outil ? 0 : 1) && L > 0.01) { o.dir.normalize().lerp(V(sg * 0.24, -0.86, 0.36).normalize(), L); o.fore.normalize().lerp(V(-sg * 0.10, -clamp(-(e.regardV || 0), -0.7, 0.7) * 0.9 - 0.06, 1).normalize(), L); o.curl = lerp(o.curl, 1.05, L); o.roll = lerp(o.roll, sg * 1.45, L); } if (i === 1 && AR?.on) o.curl = 1.2; return o; });
    const dy = clamp(e.regardL || 0, -1.0, 1.0), dp = clamp(-(e.regardV || 0), -0.6, 0.6); this.penche = amorti(this.penche, e.vire || 0, 5, dt);
    const O = { hips: { x: 0.016 * s1 * k + 0.012 * osc, y: 0.945 + bas * 0.85 - 0.016 * k - 0.055 * c + (co(p * 2 * TAU - 0.6) * -0.018 * k) * lerp(1, 1.9, c), z: 0, pitch: 0.03 + 0.10 * c, yaw: 0.09 * s1 * k, roll: 0.028 * co(p * TAU) * k - this.penche * 0.05 }, spine: [0.02 + 0.06 * c, -0.05 * s1 * k + dy * 0.10, 0.01 * osc], chest: [0.03 + resp + 0.05 * c, -0.13 * s1 * k + dy * 0.18, 0], neck: [-0.02 - 0.08 * c + dp * 0.3, 0.06 * s1 * k + dy * 0.30, 0], head: [-0.02 - 0.07 * c + dp * 0.5, 0.05 * s1 * k + dy * 0.40, 0], jaw: 0.02, arms, feet, knee: 0.06 }, W = outil && geste(outil, this.frappe ?? 0); if (W) { O.spine[1] += W.torsion * 0.4; O.chest[1] += W.torsion * 0.6; O.spine[0] += W.penche * 0.6; O.chest[0] += W.penche * 0.5; O.hips.y -= Math.max(0, W.penche) * 0.14; } R.pose(O); this.canon = null; if (AR?.on && (AR.main || AR.k > 0.01)) this.tenir(O, AR, dy, e.regardV || 0, L); for (const n in this.outils) this.outils[n].visible = n === outil; if (W) this.manier(O, outil, W, AR?.premiere);
    this.torche.visible = L > 0.4; this.verre.material.emissiveIntensity = L > 0.8 ? 40 : 0;
  }
  /** Tend le bras i (0 : gauche, 1 : droit) vers une cible, avec le poids k. */
  tendre(O, i, but, coude, roll, k, curl) { const R = this.rig, a = plier(R.p[i ? B.armR : B.armL], but, coude, R.w[B.chest]), o = O.arms[i]; o.dir = o.dir.clone().normalize().lerp(a.dir, k).normalize(); o.fore = o.fore.clone().normalize().lerp(a.fore, k).normalize(); o.roll = lerp(o.roll, roll, k); o.curl = lerp(o.curl, curl, k); o.wrist = [0, 0, lerp(o.wrist[2], 0.05, k)]; return a; }
  /** Mains sur l’arme. A : { k tenue, v visée, recul, rech 0..1, br, main } ; l, v : direction du regard dans le repère du corps. */
  tenir(O, A, l, v, L) {
    if (A.main) return this.epauler(O, A, l, v); const R = this.rig, D = V(Math.sin(l) * Math.cos(v), Math.sin(v), Math.cos(l) * Math.cos(v)), C = V(-Math.cos(l), 0, Math.sin(l)), U = V().crossVectors(C, D), E = V(Math.sin(l) * 0.1, 1.625, Math.cos(l) * 0.1), G = E.clone().addScaledVector(D, lerp(0.43, 0.50, A.v) - A.recul * 0.045 - A.br * 0.10).addScaledVector(C, lerp(0.13, -0.026, A.v) - A.br * 0.05).addScaledVector(U, lerp(-0.21, -0.040, A.v) + A.recul * 0.018 + A.br * 0.07), K = R.w[B.chest], m = (i, but, coude, roll, k, curl) => this.tendre(O, i, but, coude, roll, k, curl);
    const w = G.clone().addScaledVector(D, -0.072).addScaledVector(U, -0.012); { const a = plier(R.p[B.armR], w, V(-0.45, -1, -0.1), K), f = a.fore.clone().applyQuaternion(K); w.copy(G).addScaledVector(f, -0.072).addScaledVector(U, -0.012); } m(1, w, V(-0.45, -1, -0.1), -0.25, A.k, 1.25);
    if (L < 0.5 || A.rech > 0) { const g = G.clone().addScaledVector(C, -0.035).addScaledVector(D, -0.055).addScaledVector(U, -0.045), r = A.rech; if (r > 0) { const bas = G.clone().addScaledVector(U, -0.11).addScaledVector(D, -0.06), po = V(0.17, 1.0, 0.13), cu = G.clone().addScaledVector(U, 0.03).addScaledVector(D, -0.05).addScaledVector(C, -0.03), s = (a, b) => { const x = clamp((r - a) / (b - a)); return x * x * (3 - 2 * x); }; g.lerp(bas, s(0.04, 0.14)).lerp(po, s(0.18, 0.34)).lerp(bas, s(0.40, 0.56)).lerp(cu, s(0.64, 0.76)).lerp(G.clone().addScaledVector(C, -0.035).addScaledVector(D, -0.055).addScaledVector(U, -0.045), s(0.86, 1)); } m(0, g, V(0.5, -1, -0.1), 0.5, A.k, 1.0); }
    R.pose(O);
  }
  /** Arme longue, à deux mains : en travers du corps au repos, à la hanche après un tir, à l’épaule en visant. A.main : où la gauche prend le fût. */
  epauler(O, A, l, v) {
    const R = this.rig, p = A.port, k = A.k;
    // de trois quarts, l’épaule gauche en avant ; la tête reste face au but
    O.spine[1] -= 0.10 * p; O.chest[1] -= 0.34 * p; O.neck[1] += 0.20 * p; O.head[1] += 0.22 * p; R.pose(O);
    const D = V(Math.sin(l) * Math.cos(v), Math.sin(v), Math.cos(l) * Math.cos(v)), C = V(-Math.cos(l), 0, Math.sin(l)), U = V().crossVectors(C, D), S = R.p[B.armR].clone(), vers = (o, d, c, u) => o.clone().addScaledVector(D, d).addScaledVector(C, c).addScaledVector(U, u);
    const leve = vers(S, 0.17, -0.05, -0.17).lerp(vers(S, 0.20, -0.09, -0.015), A.v); if (A.premiere) { const E = V(Math.sin(l) * 0.1, 1.625, Math.cos(l) * 0.1); leve.copy(vers(E, 0.37, 0.11, -0.19).lerp(vers(E, 0.31, 0.0, -0.14), A.v)); }
    const G = V(-0.17, 1.12 + R.p[B.hips].y - 0.945, 0.15).lerp(leve, k), d = V(0.56, -0.26, 0.79).normalize().lerp(D, k).normalize(); G.addScaledVector(d, -A.recul * 0.055 - A.br * 0.03); G.y += A.recul * 0.012 - A.br * 0.05;
    const haut = V(0, 1, 0).addScaledVector(d, -d.y).normalize(), w = G.clone().addScaledVector(d, -0.072).addScaledVector(haut, -0.012), coude = V(-0.8, -1, -0.25);
    { const a = plier(R.p[B.armR], w, coude, R.w[B.chest]), f = a.fore.clone().applyQuaternion(R.w[B.chest]); w.copy(G).addScaledVector(f, -0.072).addScaledVector(haut, -0.012); } this.tendre(O, 1, w, coude, -0.25, p, 1.25);
    // la main gauche : sur le fût, ou occupée à recharger, ou à ramener la pompe
    const fut = G.clone().addScaledVector(d, A.main - A.pompe * 0.075).addScaledVector(haut, 0.012), g = fut.clone(), r = A.rech;
    if (r > 0) { const puits = G.clone().addScaledVector(d, 0.10).addScaledVector(haut, -0.045), poche = V(0.17, 1.0, 0.13), s = (a, b) => doux(a, b, r);
      if (A.uneParUne) g.copy(puits).lerp(poche, Math.sin(Math.PI * clamp(r * 1.15)) * 0.8); else g.lerp(puits, s(0.04, 0.16)).lerp(poche, s(0.22, 0.38)).lerp(puits, s(0.46, 0.66)).lerp(fut, s(0.84, 1)); }
    const cg = V(0.9, -0.8, -0.1); { const a = plier(R.p[B.armL], g, cg, R.w[B.chest]), f = a.fore.clone().applyQuaternion(R.w[B.chest]); g.addScaledVector(f, -0.07).addScaledVector(haut, -0.02); } this.tendre(O, 0, g, cg, 1.25, p, 1.0);
    R.pose(O); this.canon = d;
  }
  /** L'outil au poing droit ; la main gauche rejoint le bas du manche le temps du coup. */
  manier(O, type, W, premiere) {
    const R = this.rig, { prise, gauche } = GESTES[type], u = this.frappe, K = R.w[B.chest], deux = u == null ? 0 : doux(0, 0.18, u) * (1 - doux(0.80, 1, u)), m = (i, but, coude, roll, k) => { const a = plier(R.p[i ? B.armR : B.armL], but, coude, K), o = O.arms[i]; o.dir = o.dir.clone().normalize().lerp(a.dir, k).normalize(); o.fore = o.fore.clone().normalize().lerp(a.fore, k).normalize(); o.roll = lerp(o.roll, roll, k); o.curl = lerp(o.curl, 1.3, k); o.wrist = [0, 0, lerp(o.wrist[2], 0.05, k)]; };
    // au repos, le bras garde un peu de son balancier
    const G = W.G.clone(); G.z += (u == null ? Math.sin(this.phase * TAU) * 0.07 * this.k : 0); G.y += R.p[B.hips].y - 0.945;
    // en vue subjective, l’outil se porte haut et le coup part vers l’avant, pour rester à l’image
    const dir = W.u.clone(); if (premiere) { G.add(V(lerp(0.03, -0.04, deux), lerp(0.24, 0.10, deux), lerp(0.16, 0.20, deux))); dir.z = lerp(dir.z, Math.max(dir.z, 0.15), deux); dir.lerp(V(-0.15, 0.62, 0.77), 1 - deux).normalize(); }
    m(1, G.clone().addScaledVector(dir, -0.02).add(V(0, 0.01, -0.05)), V(-0.6, -0.8, -0.35), -0.4, 1); if (deux > 0.01) m(0, G.clone().addScaledVector(dir, -(prise - gauche)).add(V(0.02, 0.01, -0.04)), V(0.8, -0.8, -0.2), 0.4, deux);
    R.pose(O);
    // l'outil suit le poing réellement atteint
    const h = R.p[B.handR], av = d1.copy(h).sub(R.p[B.foreR]).normalize(), o = this.outils[type], y = dir, z = d2.copy(W.f).addScaledVector(y, -W.f.dot(y)).normalize(), x = d3.crossVectors(y, z); o.quaternion.setFromRotationMatrix(M4.makeBasis(x, y, z)); o.position.copy(h).addScaledVector(av, 0.075).addScaledVector(y, -prise);
  }
  /** Au volant : racine posée sur le plancher de la cabine, mains sur la jante. tour : angle du volant ; gaz, frein : 0..1. */
  conduire(dt, { tour, gaz, frein, regardL = 0, regardV = 0, ay = 0, ax = 0 }) {
    this.t += dt; const R = this.rig, t = this.t, C = V(0, 0.72, 0.37), U = V(0, 0.497, 0.867); this.uSac.value = 0; this.torche.visible = false; for (const n in this.outils) this.outils[n].visible = false; this.mainTorche(false); this.pg = amorti(this.pg || 0, gaz, 9, dt); this.pf = amorti(this.pf || 0, frein, 12, dt); this.bx = amorti(this.bx || 0, clamp(ax * 0.02, -0.12, 0.12), 5, dt); this.by = amorti(this.by || 0, clamp(ay * 0.02, -0.12, 0.12), 5, dt);
    const o = { hips: { x: 0, y: 0.425, z: -0.235, pitch: -0.24, yaw: 0, roll: this.bx * 0.5 }, spine: [0.14 + this.by, 0, this.bx], chest: [0.16 + sinr(t), regardL * 0.10, this.bx * 0.6], neck: [0.02 - regardV * 0.15, regardL * 0.35, -this.bx * 0.8], head: [-0.04 - regardV * 0.35, regardL * 0.5, -this.bx * 0.5], jaw: 0.02, arms: [0, 1].map(() => ({ dir: V(0, -1, 0.4), fore: V(0, 0, 1), curl: 1.0 })), feet: [{ x: 0.13, y: 0.17, z: 0.44, pitch: -0.35, yaw: 0.12 }, { x: -0.10 + this.pf * 0.05, y: 0.18, z: 0.45 + Math.max(this.pg, this.pf) * 0.035, pitch: -0.42 + Math.max(this.pg, this.pf) * 0.28, yaw: -0.06 }], knee: 0.16 };
    R.pose(o); for (const i of [0, 1]) { const sg = i ? -1 : 1, a = (i ? Math.PI - 0.42 : 0.42) - clamp(tour, -1.1, 1.1), g = C.clone().addScaledVector(V(1, 0, 0), Math.cos(a) * 0.205).addScaledVector(U, Math.sin(a) * 0.205).add(V(0, 0.018, -0.03)), q = plier(R.p[i ? B.armR : B.armL], g, V(sg * 0.65, -1, -0.15), R.w[B.chest]); o.arms[i] = { ...q, roll: sg * 0.9, wrist: [0, 0, 0.1], curl: 1.25 }; } R.pose(o);
  }
}
const sinr = t => Math.sin(t * 1.3) * 0.008;
