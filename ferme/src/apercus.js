// Les images des menus de construction : les planches mêmes de ce qui se bâtit, dessinées à part par le moteur du jeu.
// Vignettes tirées une fois ; vue tournante relue sans bloquer l'image. L'état du moteur est rendu tel quel.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const CUBE = new THREE.BoxGeometry(1, 1, 1), FOV = 26, PI = Math.PI;

export class Apercus {
  constructor(renderer, ambiance) {
    this.renderer = renderer; this.teintes = new Map(); this.petites = new Map(); this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 300); this.couleur = new THREE.Color();
    this.scene = new THREE.Scene(); this.scene.environment = ambiance; this.scene.environmentIntensity = 0.35; this.lampe = new THREE.DirectionalLight(0xffe9c8, 3.4); this.scene.add(new THREE.HemisphereLight(0xe4eaf4, 0x8a7152, 2.1), this.lampe);
    this.herbe = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: 0x4d4a2c, roughness: 1 }));
    // même courbe que l'image du jeu (rendu.js), fond peint ici, et alpha plein : dans le moteur il sert de marque
    this.passe = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform sampler2D t; varying vec2 vUv;
      vec3 aces(vec3 v){ v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v; v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0); }
      void main(){ vec4 p = texture2D(t, vUv); vec3 c = aces(p.rgb / max(p.a, 1e-4) * 1.5); c = mix(c, c * c * (3.0 - 2.0 * c), 0.35); c = pow(c, vec3(1.0 / 2.2));
        vec3 fond = mix(vec3(0.34, 0.31, 0.25), vec3(0.17, 0.15, 0.12), vUv.y); gl_FragColor = vec4(mix(fond, c, clamp(p.a, 0.0, 1.0)), 1.0); }` }));
  }
  /** Les matières du jeu en couleurs franches : les leurs dépendent de l'heure et du lieu. */
  teinte(m) { let t = this.teintes.get(m); if (!t) this.teintes.set(m, t = new THREE.MeshStandardMaterial({ color: m.color, roughness: m.roughness, metalness: m.metalness, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity })); return t; }
  /** planches : [matière, matrice d'un cube d'un mètre] ; sol : hauteur du terrain à montrer dessous, ou rien. */
  modele(planches, sol) {
    const g = new THREE.Group(), lots = new Map(), coins = [], boite = new THREE.Box3(), v = new THREE.Vector3();
    for (const [m, M] of planches) { if (!lots.has(m)) lots.set(m, []); lots.get(m).push(M); for (let k = 0; k < 8; k++) { v.set(k & 1 ? 0.5 : -0.5, k & 2 ? 0.5 : -0.5, k & 4 ? 0.5 : -0.5).applyMatrix4(M); if (sol !== undefined) v.y = Math.max(v.y, sol); boite.expandByPoint(v); coins.push(v.clone()); } }
    for (const [m, L] of lots) { const o = new THREE.InstancedMesh(CUBE, this.teinte(m), L.length); L.forEach((M, i) => o.setMatrixAt(i, M)); o.frustumCulled = false; g.add(o); }
    const centre = boite.getCenter(new THREE.Vector3()); for (const c of coins) c.sub(centre);
    return { g, centre, coins, sol, rayon: Math.hypot(boite.max.x - boite.min.x, boite.max.z - boite.min.z) / 2, reculs: new Map() };
  }
  /** La distance qui fait tenir tout le modèle dans l'image, vu de cet angle. */
  recul(m, az, el, aspect) {
    const t = Math.tan(FOV * PI / 360), ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el); let d = 0;
    for (const p of m.coins) { const x = p.x * ca - p.z * sa, y = -p.x * sa * se + p.y * ce - p.z * ca * se, z = p.x * sa * ce + p.y * se + p.z * ca * ce; d = Math.max(d, z + Math.abs(x) / (t * aspect), z + Math.abs(y) / t); }
    return d * 1.07;
  }
  /** az : π regarde la façade (le côté -z). */
  rendre(m, az, el, d, cible) {
    const r = this.renderer, C = this.camera, O = r.shadowMap, avant = [r.getRenderTarget(), r.autoClear, r.getClearColor(this.couleur).getHex(), r.getClearAlpha(), O.autoUpdate, O.needsUpdate];
    C.aspect = cible.w / cible.h; C.updateProjectionMatrix(); C.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(m.centre); C.lookAt(m.centre);
    this.lampe.position.set(Math.sin(az + 0.7), 0.95, Math.cos(az + 0.7)); this.scene.add(m.g); if (m.sol !== undefined) { this.herbe.position.set(m.centre.x, m.sol, m.centre.z); this.herbe.scale.setScalar(m.rayon + 0.8); this.scene.add(this.herbe); }
    O.autoUpdate = O.needsUpdate = false; r.autoClear = true; r.setClearColor(0x000000, 0); r.setRenderTarget(cible.hdr); r.render(this.scene, C);
    this.passe.material.uniforms.t.value = cible.hdr.texture; r.setRenderTarget(cible.ldr); this.passe.render(r);
    this.scene.remove(m.g, this.herbe); r.setRenderTarget(avant[0]); r.autoClear = avant[1]; r.setClearColor(avant[2], avant[3]); O.autoUpdate = avant[4]; O.needsUpdate = avant[5];
  }
  cible(w, h) { return { w, h, hdr: new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }), ldr: new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }), px: new Uint8ClampedArray(w * h * 4) }; }
  peindre(toile, c) { if (toile.width !== c.w || toile.height !== c.h) { toile.width = c.w; toile.height = c.h; } toile.getContext('2d').putImageData(new ImageData(c.px, c.w, c.h), 0, 0); }
  /** Une image fixe, en adresse data:. */
  vignette(m, az = PI + 0.6, el = 0.48, w = 192, h = 136) {
    const k = `${w}×${h}`; if (!this.petites.has(k)) this.petites.set(k, this.cible(w, h)); const c = this.petites.get(k), toile = document.createElement('canvas');
    this.rendre(m, az, el, this.recul(m, az, el, w / h), c); this.renderer.readRenderTargetPixels(c.ldr, 0, 0, w, h, new Uint8Array(c.px.buffer)); this.peindre(toile, c); return toile.toDataURL();
  }
  /** La vue tournante dans une toile de la page : à appeler à chaque image, elle se règle seule (30 par seconde au plus). */
  tourner(m, toile) {
    const t = performance.now(), ech = Math.min(devicePixelRatio, 1.5), w = Math.round(toile.clientWidth * ech), h = Math.round(toile.clientHeight * ech);
    if (this.occupe || w < 8 || h < 8 || (m === this.vu && t - this.t < 30)) return;
    if (m !== this.vu) this.depart = t; this.vu = m; this.t = t;
    if (this.grande?.w !== w || this.grande.h !== h) { this.grande?.hdr.dispose(); this.grande?.ldr.dispose(); this.grande = this.cible(w, h); }
    const c = this.grande, el = 0.42, a = w / h; let d = m.reculs.get(a); if (!d) { d = 0; for (let k = 0; k < 24; k++) d = Math.max(d, this.recul(m, k * PI / 12, el, a)); m.reculs.set(a, d); }
    // on part de la façade de trois quarts, un tour en 24 s
    this.rendre(m, PI + 0.6 + (t - this.depart) / 24000 * PI * 2, el, d, c); this.occupe = true;
    this.renderer.readRenderTargetPixelsAsync(c.ldr, 0, 0, w, h, new Uint8Array(c.px.buffer)).then(() => this.peindre(toile, c)).catch(e => console.warn('aperçu : ' + e.message)).finally(() => { this.occupe = false; });
  }
}
