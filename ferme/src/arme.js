// Le pistolet : visée, tir, recul, rechargement, impacts, douilles et boîtes de munitions.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { B } from '../../zombie/src/rig.js';
import { clamp, lerp, doux } from './outils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, amorti = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const CHARGEUR = 12, CADENCE = 0.19, DUREE = 1.55, PORTEE = 90, BOUCHE = V(0.178, 0.060, 0), NB = 48;
const a1 = V(), a2 = V(), a3 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m1 = new THREE.Matrix4();
/** Transparence qui laisse intacte la marque de l'image (canal alpha). */
export const VOILE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export function toile(n, f) { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const trou = () => toile(64, (g, n) => { const h = n / 2, d = (r, c0, c1) => { const q = g.createRadialGradient(h, h, 0, h, h, r); q.addColorStop(0, c0); q.addColorStop(0.55, c0); q.addColorStop(1, c1); g.fillStyle = q; g.beginPath(); for (let i = 0; i <= 18; i++) { const a = i / 18 * 2 * PI, k = r * (0.75 + 0.25 * Math.sin(i * 7.3) * Math.cos(i * 3.1)); g.lineTo(h + Math.cos(a) * k, h + Math.sin(a) * k); } g.fill(); }; d(30, 'rgba(150,140,125,.75)', 'rgba(150,140,125,0)'); d(13, 'rgba(12,10,9,1)', 'rgba(20,16,13,.2)'); });
const eclair = () => toile(128, (g, n) => { const h = n / 2; g.translate(h, h); for (let i = 0; i < 9; i++) { g.rotate(0.7 + i * 0.13); const l = h * (i % 3 ? 0.55 : 0.95), q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, 'rgba(255,240,200,1)'); q.addColorStop(0.4, 'rgba(255,170,70,.7)'); q.addColorStop(1, 'rgba(255,90,10,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -h * 0.13); g.lineTo(l, 0); g.lineTo(0, h * 0.13); g.fill(); } const q = g.createRadialGradient(0, 0, 0, 0, 0, h * 0.4); q.addColorStop(0, 'rgba(255,255,240,1)'); q.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = q; g.fillRect(-h, -h, n, n); });

export class Arme {
  constructor({ scene, M, perso, monde, son, poussiere, spot }) {
    Object.assign(this, { scene, M, perso, monde, son, poussiere, spot, sortie: false, balles: CHARGEUR, reserve: 36, vise: false, kv: 0, kt: 0, tir: 9, pret: 0, rech: 0, recul: 0, lacet: 0, gerbe: 0, culasse: 0, tirs: 0, touches: 0, tues: 0, marque: 0, tete: false });
    this.o = new THREE.Group(); this.o.name = 'pistolet'; this.o.visible = false; scene.add(this.o); this.gl = new THREE.Group(); this.o.add(this.gl);
    this.feu = new THREE.Group(); const mf = new THREE.MeshBasicMaterial({ map: eclair(), color: new THREE.Color(9, 7, 5), ...VOILE, blending: THREE.CustomBlending, blendDst: THREE.OneFactor, side: THREE.DoubleSide }); for (const [rx, ry, l, w] of [[0, PI / 2, 0.20, 0.20], [0, 0, 0.30, 0.13], [PI / 2, 0, 0.30, 0.13]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, w), mf); m.rotation.set(rx, ry, 0); m.position.x = ry ? 0.02 : 0.10; m.renderOrder = 9; this.feu.add(m); } this.feu.position.copy(BOUCHE); this.feu.visible = false; this.o.add(this.feu);
    const d = this.trous = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.075), new THREE.MeshStandardMaterial({ map: trou(), roughness: 0.95, ...VOILE, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), NB); d.count = 0; d.frustumCulled = false; d.receiveShadow = true; d.renderOrder = 2; this.it = 0; scene.add(d);
    this.douilles = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(Arme.gd ||= new THREE.CylinderGeometry(0.0052, 0.0052, 0.020, 10).rotateZ(PI / 2), Arme.md ||= new THREE.MeshStandardMaterial({ color: 0xc08f3c, metalness: 0.9, roughness: 0.32 })); m.visible = false; scene.add(m); return { m, v: V(), w: V(), t: 9 }; }); this.id = 0; this.boites = [];
  }
  /** Charge le modèle et dispose les boîtes de munitions : { x, y, z, ry, k }. */
  async charger(munitions = []) {
    const lire = n => new GLTFLoader().loadAsync(`../assets/models/${n}/${n}.gltf`), [p, b] = await Promise.all([lire('service_pistol'), munitions.length ? lire('ammo_box') : null]), mat = new Map(), hab = m => { if (!mat.has(m)) mat.set(m, this.M.habiller(m, { crasse: 0.25, marque: 0.60 })); return mat.get(m); };
    p.scene.updateMatrixWorld(true); p.scene.traverse(m => { if (!m.isMesh || !/_a$/.test(m.name) && !/_a$/.test(m.parent?.name || '')) return; const x = new THREE.Mesh(m.geometry.clone().applyMatrix4(m.matrixWorld), hab(m.material)); x.castShadow = x.receiveShadow = true; x.name = m.name; (/slide/.test(m.name + m.parent?.name) ? this.gl : this.o).add(x); });
    const bm = []; b?.scene.updateMatrixWorld(true); b?.scene.traverse(m => { if (m.isMesh) bm.push([m.geometry.clone().applyMatrix4(m.matrixWorld), this.M.habiller(m.material, { crasse: 0.35 })]); });
    this.modeleMunitions = bm; this.ajouter(munitions); this.o.traverse(o => o.layers.enable(1));
  }
  /** Pose des boîtes de munitions supplémentaires (immeuble bâti en cours de route). */
  ajouter(munitions) {
    const bm = this.modeleMunitions || []; for (const q of munitions) { const g = new THREE.Group(); for (const [ge, ma] of bm) { const x = new THREE.Mesh(ge, ma); x.receiveShadow = true; g.add(x); } g.position.set(q.x, q.y, q.z); g.rotation.y = q.ry; g.name = 'munitions'; this.scene.add(g); this.boites.push({ type: 'munitions', o: g, x: q.x, y: q.y, z: q.z, k: q.k, bat: q.bat, pris: false }); g.traverse(o => o.layers.enable(1)); }
  }
  degainer(v = !this.sortie) { if (v === this.sortie) return; this.sortie = v; this.rech = 0; this.pret = 0.3; this.son.jouer(v ? 'degaine' : 'rengaine'); }
  recharger() { if (!this.sortie || this.rech > 0 || this.balles >= CHARGEUR || this.reserve <= 0) return; this.rech = DUREE; this.son.jouer('chargeur'); }
  ramasser(b) { b.pris = true; b.o.visible = false; this.reserve += 24; this.son.jouer('munitions'); }
  /** Tire vers ce que vise la caméra. Renvoie vrai si le coup est parti. */
  tirer(camera, recule, horde, dehors) {
    if (!this.sortie) { this.degainer(true); return false; } if (this.rech > 0 || this.tir < CADENCE || this.pret > 0) return false; if (this.balles <= 0) { this.tir = 0; if (this.reserve > 0) this.recharger(); else this.son.jouer('vide'); return false; }
    this.balles--; this.tirs++; this.tir = 0; this.kt = 1.3; const W = this.monde, c = V().setFromMatrixPosition(camera.matrixWorld), d = camera.getWorldDirection(V()), ec = lerp(0.016, 0.0022, this.kv) + this.gerbe * 0.010; a1.set(1, 0, 0).applyQuaternion(camera.quaternion); a2.set(0, 1, 0).applyQuaternion(camera.quaternion); const an = Math.random() * 2 * PI, ra = Math.sqrt(Math.random()) * ec; d.addScaledVector(a1, Math.cos(an) * ra).addScaledVector(a2, Math.sin(an) * ra).normalize();
    // point visé par la caméra, puis trajet réel depuis la bouche du canon
    const de = c.clone().addScaledVector(d, recule), w = W.rayon(de, d, PORTEE), h = horde?.rayon(de, d, w ? w.t : PORTEE), but = de.clone().addScaledVector(d, h ? h.t + 0.1 : w ? w.t : PORTEE), tete = this.perso.tetePos(V()); this.o.updateMatrixWorld(true); const bo = this.o.localToWorld(BOUCHE.clone()), dep = tete.lerp(bo, 0.35), dd = but.clone().sub(dep), L = dd.length(); dd.divideScalar(L); const w2 = W.rayon(dep, dd, L + 0.3), h2 = horde?.rayon(dep, dd, w2 ? w2.t : L + 0.6); let res = null;
    if (h2) { const p = dep.clone().addScaledVector(dd, h2.t); res = horde.toucher(h2.z, h2.part, dd, p); this.touches++; if (res.mort) this.tues++; this.marque = 0.22; this.tete = h2.part === 'head'; this.sang(p, dd, this.tete); this.son.jouer('chair', h2.t * 0.3); } else if (w2) this.impact(dep.clone().addScaledVector(dd, w2.t), w2.n, dd, w2.t);
    horde?.appel(c.x, c.z, dehors ? 55 : 22, this.perso.racine.position.y); this.son.coupDeFeu(dehors ? 0 : 1); this.recul = 1; this.lacet = (Math.random() - 0.5); this.culasse = 1; this.gerbe = Math.min(1.6, this.gerbe + 0.55); this.feu.visible = true; this.feu.rotation.x = Math.random() * PI; this.feu.scale.setScalar(0.8 + Math.random() * 0.5); this.spot.t = 0.06;
    for (let i = 0; i < 3; i++) this.poussiere.jeter(bo.x, bo.y, bo.z, d.x * (0.8 + i * 0.5), 0.15 + Math.random() * 0.2, d.z * (0.8 + i * 0.5), { d: 0.7 + Math.random() * 0.5, s0: 0.03, s1: 0.28, o: 0.10, c: [0.5, 0.5, 0.5] });
    { const q = this.douilles[this.id++ % 10]; this.o.localToWorld(q.m.position.set(0.03, 0.07, 0.012)); q.v.copy(a1).multiplyScalar(1.2 + Math.random() * 0.8).add(a3.set(0, 1.5 + Math.random() * 0.6, 0)); q.w.set(Math.random() * 20, Math.random() * 20, Math.random() * 20); q.t = 0; q.m.visible = true; q.n = 0; } return true;
  }
  sang(p, d, fort) { const P = this.poussiere; for (let i = 0; i < (fort ? 20 : 11); i++) { const k = 0.6 + Math.random() * 2; P.jeter(p.x, p.y, p.z, d.x * k + (Math.random() - 0.5) * 1.6, d.y * k + Math.random() * 1.5, d.z * k + (Math.random() - 0.5) * 1.6, { d: 0.6, s0: 0.012 + Math.random() * 0.03, s1: 0.012, o: 0.95, g: 9.8, c: [0.10, 0.008, 0.006], net: 1 }); } for (let i = 0; i < 3; i++) P.jeter(p.x, p.y, p.z, d.x * 0.7, 0.1, d.z * 0.7, { d: 0.4, s0: 0.06, s1: 0.34, o: 0.30, c: [0.14, 0.02, 0.016] }); }
  impact(p, n, d, l) {
    const P = this.poussiere, N = V(...n); for (let i = 0; i < 9; i++) { const k = 0.7 + Math.random() * 1.8; P.jeter(p.x, p.y, p.z, N.x * k + (Math.random() - 0.5) * 1.3, N.y * k + Math.random() * 1.2, N.z * k + (Math.random() - 0.5) * 1.3, { d: 0.55, s0: 0.008 + Math.random() * 0.018, s1: 0.008, o: 0.95, g: 9.8, c: [0.20, 0.17, 0.14], net: 1 }); } for (let i = 0; i < 4; i++) P.jeter(p.x + N.x * 0.03, p.y + N.y * 0.03, p.z + N.z * 0.03, N.x * 0.7, N.y * 0.7 + 0.1, N.z * 0.7, { d: 0.9, s0: 0.05, s1: 0.45, o: 0.22, c: [0.42, 0.38, 0.33] });
    this.son.jouer('impact', l * 0.35); q1.setFromUnitVectors(a1.set(0, 0, 1), N).multiply(q2.setFromAxisAngle(a2.set(0, 0, 1), Math.random() * 6.28)); this.trous.setMatrixAt(this.it, m1.compose(p.clone().addScaledVector(N, 0.004), q1, a3.setScalar(0.8 + Math.random() * 0.5))); this.it = (this.it + 1) % NB; this.trous.count = Math.min(NB, this.trous.count + 1); this.trous.instanceMatrix.needsUpdate = true;
  }
  /** Avant l'animation du corps : met à jour les états. actif : à pied et en jeu. */
  maj(dt, { actif, premiere }) {
    const v = actif && this.sortie && this.vise && this.rech <= 0; this.kv = amorti(this.kv, v ? 1 : 0, 13, dt); this.kt = Math.max(0, this.kt - dt); this.tir += dt; this.pret = Math.max(0, this.pret - dt); this.recul *= Math.exp(-11 * dt); this.culasse = Math.max(0, this.culasse - dt * 14); this.gerbe = Math.max(0, this.gerbe - dt * 2.4); this.marque = Math.max(0, this.marque - dt); if (this.tir > 0.045) this.feu.visible = false; if (this.spot.t > 0) this.spot.t -= dt;
    if (this.rech > 0) { const a = this.rech; this.rech -= dt; if (a > 0.35 && this.rech <= 0.35) this.son.jouer('culasse'); if (this.rech <= 0) { const n = Math.min(CHARGEUR - this.balles, this.reserve); this.balles += n; this.reserve -= n; this.rech = 0; } }
    // tenue : 0 bras ballants, 1 arme levée
    this.tenue = amorti(this.tenue || 0, actif && this.sortie && (this.vise || this.kt > 0 || this.rech > 0 || premiere) ? 1 : 0, 11, dt); for (const q of this.douilles) { if (q.t > 4) { q.m.visible = false; continue; } q.t += dt; if (q.n > 3) continue; q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += q.w.x * dt; q.m.rotation.y += q.w.y * dt; const h = this.monde.sol(q.m.position.x, q.m.position.z, q.m.position.y + 0.05, 0.05); if (q.m.position.y < h + 0.006) { q.m.position.y = h + 0.006; if (!q.n++) this.son.jouer('douille'); q.v.y = Math.abs(q.v.y) * 0.35; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.4); } }
    const r = this.rech > 0 ? 1 - this.rech / DUREE : 0, br = this.rech > 0 ? doux(0, 0.15, r) * (1 - doux(0.85, 1, r)) : 0; return { on: this.sortie, k: this.tenue, v: this.kv, recul: this.recul, lacet: this.lacet, rech: r, br, premiere };
  }
  /** Après l'animation : pose le pistolet dans la main, canon vers la visée. */
  poser(dir) {
    const P = this.perso, R = P.rig; this.o.visible = P.racine.visible && P.racine.parent === this.scene && !!this.o.children.length; if (!this.o.visible) return; P.racine.updateMatrixWorld(true); this.gl.position.x = -0.036 * this.culasse;
    if (!this.sortie) { // à la ceinture, côté droit
      const b = R.bones[B.hips]; b.localToWorld(this.o.position.set(-0.178, 0.045, 0.02)); b.getWorldQuaternion(q1); m1.makeBasis(a1.set(0.06, -1, 0.10).normalize(), a2.set(0, 0.10, 1).normalize(), a3.crossVectors(a1, a2).normalize()); a2.crossVectors(a3, a1); m1.makeBasis(a1, a2, a3); this.o.quaternion.copy(q1).multiply(q2.setFromRotationMatrix(m1)); return; }
    const h = a1.setFromMatrixPosition(R.bones[B.handR].matrixWorld), c = a2.setFromMatrixPosition(R.bones[B.foreR].matrixWorld), av = h.clone().sub(c).normalize(), k = this.tenue, d = av.clone().lerp(dir, doux(0, 0.8, k)).normalize(); d.y += this.recul * 0.22 * k; d.normalize(); const cap = P.cap ?? 0, haut = V(0, 1, 0); if (k < 0.99) { const f = V(Math.sin(P.racine.rotation.y), 0.25, Math.cos(P.racine.rotation.y)); haut.lerp(f, 1 - k).normalize(); } if (this.bascule) haut.addScaledVector(V(Math.cos(P.racine.rotation.y), 0, -Math.sin(P.racine.rotation.y)), this.bascule); void cap;
    const z = V().crossVectors(d, haut).normalize(), y = V().crossVectors(z, d).normalize(); this.o.quaternion.setFromRotationMatrix(m1.makeBasis(d, y, z)); this.o.position.copy(h).addScaledVector(av, 0.072).addScaledVector(y, 0.012);
  }
}
