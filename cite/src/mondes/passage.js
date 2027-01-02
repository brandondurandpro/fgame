// L'effet de passage : des facettes hexagonales se posent du bord vers le centre et découvrent un puits de tirets et
// de points (l'écriture de l'anneau) qui s'enfonce. Plus le voile plein écran de la traversée.
import * as THREE from 'three';

const COMMUN = `
  float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
  float h2(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
  // couronnes de tirets vues en perspective : d = profondeur, a = angle en tours
  float tirets(float d, float a) {
    float k = floor(d), f = fract(d), n = 14.0 + floor(h1(k) * 30.0);
    float s = a * n + h1(k + 7.0) * n, c = floor(s), u = fract(s), g = h2(vec2(k, mod(c, n)));
    float bande = smoothstep(0.16, 0.08, abs(f - 0.5));
    float dash = smoothstep(0.06, 0.14, u) * smoothstep(0.94, 0.86, u);
    float point = smoothstep(0.2, 0.1, length(vec2(u - 0.5, (f - 0.5) * 2.4)));
    return g > 0.72 ? bande * dash : g > 0.5 ? point : 0.0;
  }`;

export function creerPassage(rayon) {
  const uniforms = { uT: { value: 0 }, uOuv: { value: 0 }, uTeinte: { value: new THREE.Color(0x7fd8ff) } };
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(rayon, 128), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vP; void main() { vP = position.xy / ${rayon.toFixed(3)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uT, uOuv; uniform vec3 uTeinte; varying vec2 vP;
      ${COMMUN}
      void main() {
        float r = length(vP), a = atan(vP.y, vP.x) / 6.2831853;
        // pavage hexagonal
        vec2 q = vP * 11.0, pas = vec2(1.0, 1.7320508), c1 = mod(q, pas) - pas * 0.5, c2 = mod(q - pas * 0.5, pas) - pas * 0.5;
        vec2 c = dot(c1, c1) < dot(c2, c2) ? c1 : c2, id = floor((q - c) * 2.0 + 0.5);
        vec2 ac = abs(c); float bord = max(ac.x, ac.x * 0.5 + ac.y * 0.8660254);
        float seuil = h2(id) * 0.3 + (1.0 - min(1.0, length((q - c) / 11.0))) * 0.7;
        float pose = smoothstep(seuil, seuil + 0.08, uOuv * 1.1);
        if (pose <= 0.0) discard;
        if (bord > 0.5 * pose) discard;
        float neuf = 1.0 - smoothstep(0.08, 0.28, uOuv * 1.1 - seuil);
        float d = 1.1 / (r + 0.16) + uT * 0.9;
        float s = tirets(d * 1.6, a + uT * 0.014) + 0.6 * tirets(d * 2.7 + 13.0, a - uT * 0.02);
        vec3 col = mix(vec3(0.004, 0.006, 0.022), uTeinte * 0.16, smoothstep(0.1, 1.0, r));
        col += uTeinte * s * 1.7 * smoothstep(0.04, 0.4, r);
        col += uTeinte * (pow(r, 10.0) * 1.4 + 0.5 * exp(-r * 14.0));
        col += uTeinte * smoothstep(0.43, 0.5, bord) * (0.07 + 1.6 * neuf);
        gl_FragColor = vec4(col, 0.97);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.visible = false;
  return {
    mesh, uniforms,
    actualiser(t, ouverture) { uniforms.uT.value = t; uniforms.uOuv.value = ouverture; mesh.visible = ouverture > 0.001; },
  };
}

/** Voile plein écran : rayons de tirets filant, puis aplat. force de 0 à 1 ; à dessiner après la scène. */
export function creerVoile() {
  const uniforms = { uT: { value: 0 }, uF: { value: 0 }, uTeinte: { value: new THREE.Color(0x7fd8ff) }, uRatio: { value: 16 / 9 } };
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform float uT, uF, uRatio; uniform vec3 uTeinte; varying vec2 vP;
      ${COMMUN}
      void main() {
        vec2 p = vec2(vP.x * uRatio, vP.y); float r = length(p), a = atan(p.y, p.x) / 6.2831853;
        float d = 0.9 / (r + 0.12) + uT * 5.0;
        float s = tirets(d * 1.2, a) + tirets(d * 2.1 + 5.0, a + 0.37);
        vec3 col = vec3(0.003, 0.004, 0.016) + uTeinte * s * smoothstep(0.05, 0.6, r) * 1.8 + uTeinte * 1.2 * exp(-r * (9.0 - 7.0 * uF * uF));
        gl_FragColor = vec4(col, smoothstep(0.0, 0.85, uF));
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; scene.add(mesh);
  return {
    uniforms,
    dessiner(renderer, force, t, teinte) {
      if (force <= 0.001) return;
      uniforms.uF.value = Math.min(1, force); uniforms.uT.value = t; uniforms.uTeinte.value.set(teinte);
      const s = renderer.getSize(new THREE.Vector2()); uniforms.uRatio.value = s.x / s.y;
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = auto;
    },
    dispose() { mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
