// Hydravion à aile haute et moteur en étoile, nez vers +z, ligne de flottaison sur y = 0. Entièrement construit par code.
import * as THREE from 'three';
import { Builder } from '../../src/builder.js';
import { loft } from '../../src/geom.js';
import { dense, poly, livery, label, paints, glassPane, keepAlpha, glow, screenPanel } from './aircraft.js';
import { lerp, smoothstep } from '../../src/util.js';

const KEYS = [
  [3.42, 0.52, 1.14, 2.2, 2, 2], [3.3, 0.62, 1.04, 2.3, 2, 2], [2.7, 0.68, 0.99, 2.36, 2.1, 2.1], [2.05, 0.69, 0.96, 2.38, 2.4, 2.6], [1.75, 0.69, 0.95, 2.5, 2.7, 2.9], [1.35, 0.69, 0.95, 2.78, 3, 3.2], [1.0, 0.69, 0.95, 2.9, 3.4, 3.4],
  [-0.8, 0.67, 0.97, 2.9, 3.4, 3.4], [-1.6, 0.58, 1.08, 2.74, 3, 3], [-3, 0.38, 1.38, 2.5, 2.5, 2.5], [-4.6, 0.19, 1.72, 2.34, 2.2, 2.2], [-5.6, 0.06, 1.92, 2.26, 2, 2],
];
const SKIN = dense(KEYS, 7);
const GLASS = [
  [poly([[1.94, 2.42], [1.42, 2.36], [1.2, 2.74], [1.22, 2.8]], 0.03), 0.035, 2.1, 1.1], [poly([[1.3, 2.0], [0.42, 2.0], [0.42, 2.62], [1.06, 2.62]], 0.06), 0.45, 1.5, 0.3], [poly([[0.16, 2.0], [-0.62, 2.0], [-0.62, 2.62], [0.16, 2.62]], 0.06), 0.45, 0.4, -0.8], [poly([[-0.92, 2.06], [-1.4, 2.12], [-1.32, 2.52], [-0.92, 2.58]], 0.05), 0.4001, -0.8, -1.6],
];
const CREAM = [240, 234, 216], BLUE = [16, 52, 104], ORANGE = [232, 104, 20];
const paintAt = (x, y, z) => { const w = y - 1.62 - Math.max(0, -z) * 0.075 + Math.max(0, z - 2.2) * 0.1; if (z > 2.98) return ORANGE; if (z > 2.9) return BLUE; return w > 0.14 && w < 0.185 ? ORANGE : w < 0.1 ? BLUE : CREAM; };

/** Aile ou plan : profil épais, corde variable, extrémité arrondie, le long de x. */
function wingGeo(half, chord, tip, thick, dihedral = 0) {
  const pos = [], idx = [], N = 26, M = 24, prof = [];
  for (let j = 0; j <= M; j++) { const a = j / M * Math.PI * 2, u = 0.5 + 0.5 * Math.cos(a), t = 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4); prof.push([0.3 - u, (Math.sin(a) >= 0 ? 1 : -0.55) * t + 0.12 * u * (1 - u)]); }
  for (let i = 0; i <= N * 2; i++) { const s = i / N - 1, k = Math.abs(s), round = Math.sqrt(Math.max(0, 1 - Math.max(0, (k - 0.93) / 0.07) ** 2)) * 0.985 + 0.015, c = lerp(chord, tip, k) * round; for (const [z, y] of prof) pos.push(s * half, y * thick * c + k * half * dihedral, z * c); }
  const R = M + 1; for (let i = 0; i < N * 2; i++) for (let j = 0; j < M; j++) { const a = i * R + j, b = a + 1, c = a + R, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function createPlane(scene) {
  const group = new THREE.Group(), { std, X } = paints('0.2'); scene.add(group);
  Object.assign(X, { skin: std({ map: livery(SKIN, GLASS, paintAt, [[1.36, 0.3, 1.14, 2.74], [0.24, -0.74, 1.14, 2.74]]), alphaTest: 0.5, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.08, roughness: 0.42 }), creme: X.vernis(0xe6dcc0), bleu: X.vernis(0x0c2a5c), orange: X.vernis(0xd4560a), flotteur: X.vernis(0xb9bdbf) });
  X.creme.side = THREE.DoubleSide; X.skin.userData.keepUV = true; X.skin.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.07, 0.055, 0.04);'); };
  const tag = (text, w, h, fg, font) => { const m = std({ map: label(text, w, h, fg, font), alphaTest: 0.35, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }); m.userData.keepUV = true; return m; };
  const b = new Builder(X, { addBox() {}, addFloor() {} }), strut = (mat, a, c, r) => b.add(mat, new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...c)), 1, r, 10));
  b.add(X.skin, loft(SKIN, 80, { capStart: false }));
  // moteur en étoile : fond, carter, neuf cylindres, échappement
  b.cyl('gomme', 0.6, 0.6, 0.02, 0, 1.67, 2.95, 36, Math.PI / 2); b.cyl('acier', 0.2, 0.26, 0.42, 0, 1.67, 3.18, 24, Math.PI / 2); b.add('orange', new THREE.TorusGeometry(0.565, 0.05, 14, 56), 0, 1.67, 3.4);
  for (let i = 0; i < 9; i++) { const a = i * 0.698, c = Math.cos(a), s = Math.sin(a); for (let k = 0; k < 7; k++) { const r = 0.24 + k * 0.038; b.add('metal', new THREE.CylinderGeometry(0.095 - k * 0.002, 0.095 - k * 0.002, 0.018, 14).rotateZ(a - Math.PI / 2), c * r, 1.67 + s * r, 3.16); } b.beam('acier', [c * 0.17, 1.67 + s * 0.17, 3.32], [c * 0.48, 1.67 + s * 0.48, 3.24], 0.018); }
  b.cyl('chaud', 0.06, 0.06, 0.75, -0.5, 1.08, 2.35, 14, Math.PI / 2 - 0.1);
  // aile, empennages, haubans
  b.add('creme', wingGeo(6.2, 1.62, 1.35, 0.15, 0.035), 0, 2.98, 0.42); for (const s of [-1, 1]) { b.add('orange', wingGeo(0.42, 1.44, 1.4, 0.158, 0), s * 5.35, 3.166, 0.42, 0, 0, s * 0.035); }
  b.add('creme', wingGeo(2.05, 1.0, 0.7, 0.1), 0, 2.2, -5.0);
  b.add('bleu', new THREE.ExtrudeGeometry(new THREE.Shape([[-4.2, 2.3], [-4.95, 3.05], [-5.35, 3.72], [-5.72, 3.74], [-5.72, 1.98]].map(p => new THREE.Vector2(...p))), { depth: 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 }).translate(0, 0, -0.03).rotateY(-Math.PI / 2));
  for (const s of [-1, 1]) {
    for (const z of [0.75, -0.15]) strut('creme', [s * 0.62, 1.12, 0.35], [s * 3.5, 3.0, z], 0.035); strut('creme', [s * 0.1, 3.3, -5.35], [s * 1.3, 2.24, -5.0], 0.014);
    // flotteurs à redan
    b.add('flotteur', loft(dense([[3.75, 0.05, 0.3, 0.5, 2, 1.6], [3.3, 0.26, -0.06, 0.55, 2.4, 1.5], [2.2, 0.38, -0.3, 0.56, 2.8, 1.45], [0.3, 0.41, -0.36, 0.55, 3, 1.45], [-0.55, 0.4, -0.34, 0.53, 3, 1.45], [-0.62, 0.4, -0.2, 0.53, 3, 1.5], [-2.2, 0.3, -0.06, 0.5, 2.8, 1.6], [-3.5, 0.1, 0.2, 0.44, 2.4, 1.8]], 5), 40), s * 1.36, 0, 0);
    b.box('bleu', 0.03, 0.08, 5.6, s * 1.77, 0.3, 0.1); b.box('gomme', 0.4, 0.012, 3.6, s * 1.36, 0.565, 0.4); b.box('acier', 0.03, 0.42, 0.24, s * 1.36, 0.08, -3.62); b.box('gomme', 0.14, 0.14, 0.06, s * 1.36, 0.42, 3.72);
    for (const [z, z2] of [[1.85, 1.6], [-1.0, -0.7]]) { strut('flotteur', [s * 1.36, 0.5, z], [s * 0.55, 1.12, z2], 0.036); strut('flotteur', [s * 1.36, 0.5, z], [-s * 0.3, 1.02, z2], 0.018); } strut('flotteur', [s * 1.36, 0.5, 0.2], [s * 0.6, 1.1, 1.4], 0.022);
    b.box('metal', 0.28, 0.03, 0.2, s * 0.86, 0.84, 0.75); b.box('metal', 0.03, 0.03, 0.14, s * 0.71, 1.8, 0.42);
    b.plane(tag('F-MOUE', 1024, 256, '#10305e'), 1.5, 0.36, s * 0.395, 2.06, -2.55, s * (Math.PI / 2 + 0.13)); b.plane(tag('La Mouette', 1024, 256, '#10305e', 'italic bold 170px Georgia, serif'), 0.95, 0.24, s * 0.688, 2.12, 2.42, s * Math.PI / 2);
    b.add(s > 0 ? 'navR' : 'navV', new THREE.SphereGeometry(0.05, 14, 10), s * 6.2, 3.21, 0.5); b.add('metal', new THREE.SphereGeometry(0.028, 10, 8), s * 0.36, 1.05, -2.0);
  }
  for (const z of [1.85, -1.0]) strut('flotteur', [-1.36, 0.46, z], [1.36, 0.46, z], 0.03);
  b.add('navB', new THREE.SphereGeometry(0.045, 12, 8), 0, 2.1, -6.06); b.add('flash', new THREE.SphereGeometry(0.06, 14, 10), 0, 3.8, -5.6); b.cyl('lampe', 0.12, 0.12, 0.02, 2.4, 3.07, 0.93, 20, Math.PI / 2); b.beam('noir', [0, 3.05, -0.4], [0, 3.72, -5.4], 0.008);
  // cabine : bois, cuir et manches
  b.box('cabine', 1.2, 0.05, 3.4, 0, 1.12, 0.3); b.box('cuir', 1.15, 1.5, 0.05, 0, 1.9, -1.35); b.box('cuir', 1.22, 0.36, 0.1, 0, 2.06, 1.62, 0, 0.1); b.box('noir', 1.24, 0.03, 0.34, 0, 2.25, 1.7, 0, 0.05); b.box('noir', 0.26, 0.6, 0.35, 0, 1.62, 1.5);
  for (const x of [-0.32, 0.32]) { for (const z of [0.55, -0.6]) { b.box('cuir', 0.44, 0.12, 0.46, x, 1.52, z); b.box('cuir', 0.44, 0.66, 0.1, x, 1.86, z - 0.27, 0, -0.14); b.box('acier', 0.3, 0.32, 0.3, x, 1.3, z); } b.beam('acier', [x, 1.9, 1.56], [x, 1.88, 1.24], 0.025); b.add('noir', new THREE.TorusGeometry(0.13, 0.016, 8, 24, 4.4).rotateZ(-2.2 + Math.PI), x, 1.88, 1.23, -0.15); }
  b.build(group);
  const shell = new THREE.Mesh(loft(dense(KEYS.map(k => [k[0], k[1] - 0.012, k[2] + 0.012, k[3] - 0.012, k[4], k[5]]).filter(k => k[0] < 2.2 && k[0] > -2.9), 6), 60), glassPane()); shell.renderOrder = 3; group.add(shell);
  const panel = screenPanel('0.2', 1.12, 0.28); panel.mesh.position.set(0, 2.07, 1.556); panel.mesh.rotation.set(-0.1, Math.PI, 0, 'YXZ'); group.add(panel.mesh);

  // gouvernes articulées
  const flap = (w, c, x, y, z, mat, vertical) => { const p = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(vertical ? 0.05 : w, vertical ? w : 0.045, c).translate(0, 0, -c / 2), X[mat]); m.castShadow = m.receiveShadow = true; p.position.set(x, y, z); p.add(m); group.add(p); return p; };
  const ail = [-1, 1].map(s => flap(2.1, 0.4, s * 3.95, 3.115, -0.5, 'creme')), elev = flap(3.5, 0.4, 0, 2.2, -5.5, 'orange'), rudder = flap(1.6, 0.42, 0, 2.86, -5.75, 'orange', true);
  ail[0].rotation.z = 0.035 * -1; ail[1].rotation.z = 0.035;
  // hélice tripale et disque flou
  const prop = new THREE.Group(); prop.position.set(0, 1.67, 3.55); group.add(prop); const bladeM = std({ color: 0x1b1e21, roughness: 0.5 }), tipM = X.jaune = X.vernis(0xe0a010);
  { const p = new Builder(X, {}); p.add('metal', new THREE.SphereGeometry(0.17, 24, 16).scale(1, 1, 1.5), 0, 0, 0.05); p.build(prop); }
  for (let i = 0; i < 3; i++) { const h = new THREE.Group(); h.rotation.z = i * 2.094; for (const [y0, y1, m] of [[0.1, 1.1, bladeM], [1.1, 1.28, tipM]]) { const g = new THREE.BoxGeometry(0.19, y1 - y0, 0.03, 4, 10, 1).translate(0, (y0 + y1) / 2, 0), q = g.attributes.position; for (let k = 0; k < q.count; k++) { const y = q.getY(k), tw = 0.95 - y * 0.55, w = Math.sin(Math.min(1, y / 0.55) * 1.57) * (y > 1.05 ? Math.sqrt(Math.max(0.05, 1 - ((y - 1.05) / 0.25) ** 2)) : 1), x = q.getX(k) * w, z = q.getZ(k); q.setXYZ(k, x * Math.cos(tw) + z * Math.sin(tw), y, -x * Math.sin(tw) + z * Math.cos(tw)); } g.computeVertexNormals(); const o = new THREE.Mesh(g, m); o.castShadow = true; h.add(o); } prop.add(h); }
  const U = { uA: { value: 0 }, uP: { value: 0 }, uL: { value: 1 } };
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.29, 72), keepAlpha(new THREE.ShaderMaterial({ uniforms: U, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uA, uP, uL; varying vec2 vP; void main(){ float r = length(vP), s = pow(0.5 + 0.5 * cos(atan(vP.y, vP.x) * 3.0 + uP), 4.0), tip = smoothstep(1.09, 1.11, r); gl_FragColor = vec4(mix(vec3(0.05), vec3(0.8, 0.55, 0.05), tip) * uL, (0.07 + 0.2 * s) * uA * smoothstep(0.15, 0.4, r) * smoothstep(1.29, 1.26, r)); }' })));
  disc.position.set(0, 1.67, 3.6); disc.renderOrder = 4; group.add(disc);
  const glows = { r: glow(group, 0xff2010, 6.25, 3.21, 0.5, 0.7), v: glow(group, 0x20ff60, -6.25, 3.21, 0.5, 0.7), b: glow(group, 0xffffff, 0, 2.1, -6.15, 0.6), f: glow(group, 0xff2818, 0, 3.86, -5.6, 1.8) };
  return {
    group, panel, eye: new THREE.Vector3(-0.32, 2.42, 0.56), seat: new THREE.Vector3(-0.32, 0.62, 0.44),
    animate(dt, t, rpm, night, lamp, sunUp, c) {
      prop.rotation.z += dt * rpm * 60; U.uP.value -= dt * (4 + rpm * 9); const blur = smoothstep(0.18, 0.4, rpm); U.uA.value = blur; U.uL.value = lerp(0.05, 1, sunUp); disc.visible = blur > 0.01; bladeM.colorWrite = bladeM.depthWrite = tipM.colorWrite = tipM.depthWrite = blur < 0.6;
      ail[0].rotation.x = c.roll * 0.4; ail[1].rotation.x = -c.roll * 0.4; elev.rotation.x = -c.pitch * 0.45; rudder.rotation.y = c.roll * 0.35;
      const on = rpm > 0.03 ? 0.25 + night : 0, fl = rpm > 0.03 && t % 1.3 < 0.09 ? 1 : 0; X.navR.emissiveIntensity = X.navV.emissiveIntensity = X.navB.emissiveIntensity = on * 6; X.flash.emissiveIntensity = fl * 22; X.lampe.emissiveIntensity = lamp ? 26 : 0.25;
      for (const k of ['r', 'v', 'b']) glows[k].material.opacity = on * 0.55; glows.f.material.opacity = fl * (0.4 + night * 0.6);
    },
  };
}
