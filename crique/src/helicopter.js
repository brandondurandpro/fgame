// Hélicoptère de sauvetage bimoteur, nez vers +z, patins posés sur y = 0. Fuselage, cabine, instruments et rotors construits par code.
import * as THREE from 'three';
import { Builder } from '../../src/builder.js';
import { loft } from '../../src/geom.js';
import { dense, poly, livery, label, paints, glassPane, keepAlpha, glow, screenPanel } from './aircraft.js';
import { lerp, smoothstep } from '../../src/util.js';

// z, demi-largeur, bas, haut, exposant haut, exposant bas
const KEYS = [
  [3.98, 0.05, 0.98, 1.1, 2, 2], [3.86, 0.36, 0.8, 1.32, 2.1, 2.2], [3.55, 0.6, 0.68, 1.58, 2.2, 2.4], [3.05, 0.79, 0.59, 1.92, 2.3, 2.7], [2.45, 0.91, 0.54, 2.24, 2.5, 3], [1.75, 0.97, 0.52, 2.42, 2.8, 3.4],
  [0.7, 0.99, 0.52, 2.48, 3.2, 3.6], [-0.9, 0.98, 0.54, 2.48, 3.2, 3.4], [-1.7, 0.92, 0.68, 2.47, 3, 3], [-2.4, 0.68, 1.06, 2.44, 2.6, 2.5], [-3.1, 0.4, 1.5, 2.38, 2.3, 2.3], [-4, 0.25, 1.76, 2.3, 2.1, 2.1], [-5.6, 0.18, 1.86, 2.24, 2, 2], [-6.9, 0.14, 1.9, 2.22, 2, 2],
];
const SKIN = dense(KEYS, 7);
const GLASS = [
  [poly([[3.3, 1.38], [2.78, 1.34], [2.36, 2.02], [2.42, 2.4], [2.75, 2.4], [3.42, 1.9]], 0.05), 0.03, 3.6, 2.2],     // pare-brise (montant central)
  [poly([[2.5, 1.32], [1.55, 1.3], [1.55, 2.14], [2.12, 2.14]], 0.06), 0.6, 2.7, 1.4],                     // portes avant
  [poly([[3.62, 0.9], [3.05, 0.76], [2.9, 1.06], [3.45, 1.16]], 0.04), 0.13, 3.8, 2.7],                    // vitres basses du nez
  [poly([[1.28, 1.36], [0.42, 1.36], [0.42, 2.12], [1.28, 2.12]], 0.07), 0.6, 1.5, 0.2], [poly([[0.12, 1.36], [-0.78, 1.36], [-0.78, 2.12], [0.12, 2.12]], 0.07), 0.6, 0.4, -1],
  [poly([[-1.08, 1.42], [-1.62, 1.5], [-1.62, 2.06], [-1.08, 2.12]], 0.06), 0.5, -0.9, -1.8],
  [(z, y) => Math.max(Math.abs(z - 2.02) - 0.24, 2.0 - y), 0.14, 2.4, 1.6],                                 // vitres de toit
];
const RED = [186, 24, 20], YELLOW = [246, 178, 12], WHITE = [236, 236, 232], BLACK = [20, 21, 23], DOORS = [[2.72, 1.42, 0.74, 2.28], [1.4, -0.92, 0.74, 2.26]];
function paintAt(x, y, z) {
  const w = y - 1.18 - Math.max(0, 1.6 - z) * 0.13 + Math.max(0, z - 2.4) * 0.12, tail = z + y * 0.5; let col = RED;
  if (w > 0 && w < 0.2) col = YELLOW; else if (w >= 0.2 && w < 0.245) col = WHITE; if (tail < -4.1 && tail > -4.9) col = YELLOW; if (tail < -4.95 && tail > -5.05) col = WHITE;
  return y > 1.98 && z > 1.4 && z < 2.55 ? BLACK : col;
}

export function createHelicopter(scene, M) {
  const group = new THREE.Group(), { std, X } = paints('0.0'); scene.add(group);
  Object.assign(X, { skin: std({ map: livery(SKIN, GLASS, paintAt, DOORS), alphaTest: 0.5, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.06, roughness: 0.42, metalness: 0.05 }), rouge: X.vernis(0x9c0f0c), jaune: X.vernis(0xe89a05), blanc: X.vernis(0xd8d8d2) });
  X.skin.userData.keepUV = true; X.skin.userData.interieur = true;
  const tag = (text, w, h, fg) => { const m = std({ map: label(text, w, h, fg), alphaTest: 0.35, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }); m.userData.keepUV = true; return m; }, glass = glassPane();
  X.skin.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.045, 0.048, 0.052);'); };

  const world = { addBox() {}, addFloor() {} }, b = new Builder(X, world), tube = (mat, pts, r, seg = 40) => b.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 12));
  const ball = (mat, r, x, y, z, sx = 1, sy = 1, sz = 1) => b.add(mat, new THREE.SphereGeometry(r, 24, 16).scale(sx, sy, sz), x, y, z);
  b.add(X.skin, loft(SKIN, 96));
  // capot moteurs, entrées d'air, tuyères, mât
  b.add('rouge', loft(dense([[1.45, 0.16, 2.38, 2.46, 2.4, 3], [1.0, 0.56, 2.3, 2.84, 2.6, 3], [0.3, 0.74, 2.3, 3.04, 3, 3], [-0.9, 0.74, 2.3, 3.02, 3, 3], [-1.8, 0.58, 2.3, 2.82, 2.6, 3], [-2.7, 0.24, 2.25, 2.5, 2.2, 2.4]], 6), 48));
  for (const s of [-1, 1]) {
    b.add('noir', new THREE.TorusGeometry(0.17, 0.035, 12, 28).scale(1, 0.8, 1), s * 0.42, 2.72, 0.93); b.cyl('gomme', 0.165, 0.165, 0.05, s * 0.42, 2.72, 0.9, 24, Math.PI / 2);
    b.add('chaud', new THREE.CylinderGeometry(0.15, 0.17, 0.7, 24, 1, true), s * 0.5, 2.72, -1.95, Math.PI / 2 - 0.18, -s * 0.35); b.cyl('gomme', 0.14, 0.14, 0.04, s * 0.48, 2.73, -1.85, 20, Math.PI / 2);
    for (let i = 0; i < 7; i++) b.box('noir', 0.02, 0.025, 0.42, s * 0.745, 2.52 + i * 0.05, -0.35);
    // patins, traverses, marchepieds
    tube('noir', [[s * 1.12, 0.42, 2.95], [s * 1.14, 0.16, 2.7], [s * 1.15, 0.06, 2.3], [s * 1.15, 0.05, 0.6], [s * 1.15, 0.05, -1.55]], 0.055, 60);
    for (const z of [1.75, -0.85]) tube('acier', [[0, 0.6, z], [s * 0.6, 0.55, z], [s * 0.95, 0.34, z], [s * 1.15, 0.07, z]], 0.05, 24);
    b.box('acier', 0.16, 0.03, 0.9, s * 1.02, 0.38, 1.5); b.box('metal', 0.03, 0.035, 0.2, s * 0.99, 1.24, 1.6); b.box('metal', 0.03, 0.035, 0.2, s * 1.0, 1.24, -0.55); b.box('metal', 0.025, 0.03, 2.1, s * 0.985, 2.22, -0.5);
    b.box('noir', 0.015, 0.4, 0.02, s * 0.22, 1.86, 2.95, 0, -0.95, s * 0.25);
    ball(s > 0 ? 'navR' : 'navV', 0.05, s * 1.62, 2.42, -5.95);
    b.plane(tag('SAUVETAGE EN MER', 1536, 256, '#f4f2ea'), 1.75, 0.29, s * 0.215, 2.06, -4.75, s * Math.PI / 2); b.plane(tag('F-CRIQ', 768, 256, '#16181a'), 0.62, 0.2, s * 0.985, 1.01, -0.1, s * Math.PI / 2);
    b.plane(tag('SECOURS', 1024, 256, '#f4f2ea'), 0.95, 0.24, s * 0.752, 2.86, 0.15, s * Math.PI / 2);
  }
  b.cyl('acier', 0.12, 0.2, 0.6, 0, 3.2, 0.15, 20); for (let i = 0; i < 3; i++) b.beam('metal', [Math.cos(i * 2.1) * 0.3, 2.98, 0.15 + Math.sin(i * 2.1) * 0.3], [Math.cos(i * 2.1) * 0.16, 3.38, 0.15 + Math.sin(i * 2.1) * 0.16], 0.035);
  // empennage : dérive, carénage du rotor arrière, plans horizontaux
  { const sh = new THREE.Shape([[-6.35, 2.12], [-7.0, 2.95], [-7.45, 3.72], [-7.95, 3.72], [-8.02, 2.75], [-7.95, 1.62], [-7.55, 1.42], [-6.9, 1.55]].map(p => new THREE.Vector2(...p))), ho = new THREE.Path(); ho.absarc(-7.32, 2.16, 0.56, 0, 6.2832, true); sh.holes.push(ho);
    b.add('rouge', new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 4, curveSegments: 40 }).translate(0, 0, -0.1).rotateY(-Math.PI / 2)); }
  b.add('blanc', new THREE.TorusGeometry(0.58, 0.05, 12, 48).rotateY(Math.PI / 2), 0, 2.16, -7.32); b.cyl('acier', 0.13, 0.13, 0.24, 0, 2.16, -7.32, 20, 0, Math.PI / 2); for (let i = 0; i < 3; i++) b.box('acier', 0.05, 1.1, 0.05, 0.07, 2.16, -7.32, 0, i * 1.047);
  b.box('blanc', 3.2, 0.06, 0.5, 0, 2.22, -5.95); for (const s of [-1, 1]) { b.box('rouge', 0.05, 0.9, 0.62, s * 1.6, 2.36, -6.02, 0, 0.12); b.box('jaune', 0.055, 0.18, 0.62, s * 1.6, 2.7, -6.06, 0, 0.12); }
  ball('navB', 0.05, 0, 3.6, -8.03); ball('flash', 0.07, 0, 3.86, -7.72); ball('flash', 0.07, 0, 0.5, 0.2);
  // treuil, antennes, radôme, coupe-câbles, tube Pitot
  b.beam('acier', [-0.72, 2.62, 1.0], [-1.32, 2.7, 1.0], 0.08); b.cyl('metal', 0.12, 0.12, 0.38, -1.3, 2.62, 1.0, 20, Math.PI / 2); b.cyl('acier', 0.006, 0.006, 0.45, -1.3, 2.32, 1.0, 5); b.add('jaune', new THREE.TorusGeometry(0.06, 0.016, 8, 16, 4.8), -1.3, 2.05, 1.0);
  b.box('blanc', 0.025, 0.28, 0.16, 0, 2.38, -4.2); b.box('blanc', 0.025, 0.22, 0.14, 0, 0.44, -0.6); b.cyl('noir', 0.006, 0.01, 0.9, 0.18, 2.7, -3.2, 6, 0.5); b.box('noir', 0.025, 0.4, 0.05, 0, 2.52, 2.25, 0, 0.8); b.cyl('metal', 0.016, 0.016, 0.42, 0.25, 0.86, 3.86, 8, Math.PI / 2);
  // cabine : plancher, sièges, planche de bord, manches
  b.box('cabine', 1.7, 0.05, 4.4, 0, 0.72, 0.75); b.box('cabine', 1.7, 1.5, 0.05, 0, 1.5, -1.35); b.box('cabine', 1.4, 0.05, 3.2, 0, 2.36, 0.2);
  const seat = (x, z) => { b.box('siege', 0.48, 0.12, 0.48, x, 1.06, z); b.box('siege', 0.48, 0.72, 0.1, x, 1.42, z - 0.27, 0, -0.14); b.box('siege', 0.28, 0.2, 0.09, x, 1.88, z - 0.34, 0, -0.14); b.box('acier', 0.34, 0.3, 0.34, x, 0.87, z); for (const k of [-0.11, 0.11]) b.box('sangle', 0.045, 0.62, 0.015, x + k, 1.45, z - 0.2, 0, -0.14); };
  for (const s of [-1, 1]) { seat(s * 0.4, 1.72); seat(s * 0.45, -0.85); tube('noir', [[s * 0.4, 0.76, 2.2], [s * 0.4, 1.0, 2.16], [s * 0.4, 1.2, 2.06]], 0.018, 12); b.cyl('noir', 0.026, 0.024, 0.13, s * 0.4, 1.24, 2.05, 10, -0.2); b.beam('acier', [s * 0.4 + 0.3, 0.86, 1.6], [s * 0.4 + 0.3, 1.06, 1.95], 0.035); for (const k of [-0.1, 0.1]) b.box('metal', 0.09, 0.14, 0.03, s * 0.4 + k, 0.86, 2.75, 0, -0.5); }
  b.box('noir', 0.3, 0.6, 0.7, 0, 1.0, 2.35); b.box('noir', 1.3, 0.34, 0.2, 0, 1.39, 2.75, 0, 0.25); b.box('noir', 1.34, 0.03, 0.3, 0, 1.58, 2.8, 0, 0.1); b.box('noir', 0.3, 0.08, 0.5, 0, 2.27, 1.95); for (let i = 0; i < 12; i++) b.cyl('metal', 0.008, 0.008, 0.035, -0.1 + i % 4 * 0.066, 2.22, 1.78 + (i / 4 | 0) * 0.12, 6);
  b.build(group);
  const shell = new THREE.Mesh(loft(dense(KEYS.map(k => [k[0] - 0.012, Math.max(0.01, k[1] - 0.012), k[2] + 0.012, k[3] - 0.012, k[4], k[5]]).filter(k => k[0] > -2), 6), 72), glass); shell.renderOrder = 3; shell.castShadow = false; group.add(shell);

  const panel = screenPanel('0.0', 1.2, 0.3); panel.mesh.position.set(0, 1.39, 2.64); panel.mesh.rotation.set(-0.25, Math.PI, 0, 'YXZ'); group.add(panel.mesh);

  // projecteur orientable sous le nez
  const pod = new THREE.Group(); pod.position.set(0.3, 0.44, 2.35); group.add(pod); { const p = new Builder(X, world); p.add('noir', new THREE.SphereGeometry(0.15, 24, 16)); p.cyl('acier', 0.13, 0.1, 0.16, 0, 0, 0.1, 24, Math.PI / 2); p.cyl('lampe', 0.11, 0.11, 0.01, 0, 0, 0.185, 24, Math.PI / 2); p.build(pod); }

  // rotor principal : pales vrillées à extrémité en flèche
  const rotor = new THREE.Group(); rotor.position.set(0, 3.48, 0.15); group.add(rotor);
  const bladeM = std({ color: 0x23272b, roughness: 0.6 }), tipM = std({ color: 0xd9a40a, roughness: 0.6 }), R = 5.4;
  { const p = new Builder(X, world); p.cyl('acier', 0.2, 0.24, 0.16, 0, 0, 0, 24); ball2(p, 0.16, 0, 0.12, 0); for (let i = 0; i < 4; i++) { p.push(0, 0, 0, i * Math.PI / 2); p.box('metal', 0.13, 0.08, 0.55, 0, 0.02, 0.42); p.beam('metal', [0.14, -0.22, 0.14], [0.13, 0.0, 0.5], 0.03); p.pop(); } p.build(rotor); }
  function ball2(p, r, x, y, z) { p.add('noir', new THREE.SphereGeometry(r, 20, 12).scale(1, 0.55, 1), x, y, z); }
  const blades = [];
  for (let i = 0; i < 4; i++) for (const [z0, z1, m] of [[0.62, 4.95, bladeM], [4.95, R, tipM]]) {
    const n = 14, st = []; for (let k = 0; k <= n; k++) { const z = lerp(z0, z1, k / n), sw = z > 5 ? 1 - (z - 5) * 1.1 : 1; st.push([z, 0.17 * sw * (z < 0.9 ? 0.6 + (z - 0.62) * 1.4 : 1), -0.018, 0.022, 2.2, 2.2]); }
    const g = loft(st, 16), q = g.attributes.position; for (let k = 0; k < q.count; k++) { const z = q.getZ(k), tw = 0.17 - z * 0.028, x = q.getX(k), y = q.getY(k); q.setXYZ(k, x * Math.cos(tw) - y * Math.sin(tw), x * Math.sin(tw) + y * Math.cos(tw), z); } g.computeVertexNormals();
    const o = new THREE.Mesh(g, m); o.castShadow = true; o.rotation.y = i * Math.PI / 2; rotor.add(o); blades.push(o);
  }
  // disque flou, visible à plein régime
  const discU = { uA: { value: 0 }, uP: { value: 0 }, uL: { value: new THREE.Color(1, 1, 1) } };
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: discU, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uA, uP; uniform vec3 uL; varying vec2 vP; void main(){ float r = length(vP), a = atan(vP.y, vP.x) + uP, s = pow(0.5 + 0.5 * cos(a * 4.0), 5.0); float tip = smoothstep(4.93, 4.97, r) * smoothstep(5.4, 5.37, r); float k = (0.1 + 0.34 * s) * smoothstep(0.5, 1.0, r) * smoothstep(5.4, 5.3, r); gl_FragColor = vec4(mix(vec3(0.05), vec3(0.75, 0.55, 0.06), tip) * uL, k * uA * (1.0 + tip * 0.5)); }` }));
  keepAlpha(disc.material); disc.position.copy(rotor.position); disc.position.y += 0.02; disc.renderOrder = 4; group.add(disc);
  // rotor arrière caréné
  const fan = new THREE.Group(); fan.position.set(0, 2.16, -7.32); group.add(fan); { const p = new Builder(X, world); for (let i = 0; i < 10; i++) { const a = i * 0.628; p.box('acier', 0.02, 0.42, 0.085, 0, Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0.5, a); } p.build(fan); }

  // flotteurs de secours : se gonflent près de l'eau
  const floats = new THREE.Group(); group.add(floats); for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 2.7, 10, 24).rotateX(Math.PI / 2), X.jaune); f.position.set(s * 1.12, 0.12, 0.45); f.castShadow = f.receiveShadow = true; for (const z of [-1.1, -0.4, 0.4, 1.1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.362, 0.018, 8, 32), X.noir); r.position.z = z; f.add(r); } floats.add(f); }
  // éclats lumineux des feux, vus de loin
  const glows = { r: glow(group, 0xff2010, 1.66, 2.42, -5.95, 0.7), v: glow(group, 0x20ff60, -1.66, 2.42, -5.95, 0.7), b: glow(group, 0xffffff, 0, 3.6, -8.1, 0.6), f: glow(group, 0xff2818, 0, 3.92, -7.72, 1.9), f2: glow(group, 0xff2818, 0, 0.42, 0.2, 1.6) };

  return {
    group, pod, panel, eye: new THREE.Vector3(-0.4, 1.86, 1.78), seat: new THREE.Vector3(-0.4, 0.17, 1.62),
    /** rpm 0..1 ; night 0..1 */
    animate(dt, t, rpm, night, lamp, sunUp, ctl, float = 0) {
      floats.visible = float > 0.01; floats.children.forEach(f => f.scale.set(Math.max(0.02, float), Math.max(0.02, float), 0.75 + float * 0.25));
      rotor.rotation.y += dt * rpm * rpm * 41; fan.rotation.x += dt * rpm * 90; discU.uP.value += dt * (3 + rpm * 6.5);
      const blur = smoothstep(0.45, 0.85, rpm); discU.uA.value = blur; discU.uL.value.setScalar(lerp(0.05, 1, sunUp)); disc.visible = blur > 0.01;
      // à plein régime les pales ne servent plus qu'à projeter leur ombre
      bladeM.colorWrite = tipM.colorWrite = bladeM.depthWrite = tipM.depthWrite = blur < 0.6;
      const on = rpm > 0.03 ? 0.25 + night : 0, fl = rpm > 0.03 && t % 1.15 < 0.09 ? 1 : 0; X.navR.emissiveIntensity = X.navV.emissiveIntensity = X.navB.emissiveIntensity = on * 6; X.flash.emissiveIntensity = fl * 22; X.lampe.emissiveIntensity = lamp ? 26 : 0.25;
      for (const k of ['r', 'v', 'b']) glows[k].material.opacity = on * 0.55; glows.f.material.opacity = glows.f2.material.opacity = fl * (0.4 + night * 0.6);
    },
  };
}
