// Deux ciels : fin du monde (soleil rouge figé, nuages de cendre, fumées) et nuit d'orage (lune, nuées rapides, incendies à l'horizon).
import * as THREE from 'three';
import { G } from './materials.js';
import { rng } from './util.js';

export const SUN = new THREE.Vector3(0.80, 0.262, -0.54).normalize();
export const SUN_COLOR = new THREE.Color(1.0, 0.50, 0.215);

/** Bruit à quatre canaux, répété partout : nuages, poussière, usure. */
export function makeNoise(painter) {
  return painter.paint('void main(){ gl_FragColor = vec4(fb(vUv, 5.0, 7, 0.0), fb(vUv, 9.0, 6, 50.0), fb(vUv, 7.0, 6, 90.0), fb(vUv, 24.0, 5, 130.0)); }', 1024);
}

const SKY = /* glsl */`
  uniform sampler2D tNoise; uniform vec3 uSun; uniform float uT; uniform vec4 uBolt;
  float cl(vec2 p, float t){ float a = textureLod(tNoise, p * 0.031 + t * vec2(0.0011, 0.0004), 0.0).r, b = textureLod(tNoise, p * 0.092 + t * vec2(0.0021, -0.0006), 0.0).g, c = textureLod(tNoise, p * 0.31 + t * vec2(0.003, 0.001), 0.0).b, d = textureLod(tNoise, p * 0.93, 0.0).a; return a * 0.56 + b * 0.27 + c * 0.13 + d * 0.06; }
  vec3 skyCol(vec3 d, float disc){
    float mu = dot(d, uSun), h = d.y, near = pow(max(mu * 0.5 + 0.5, 0.0), 5.0), glow = pow(max(mu, 0.0), 24.0), tight = pow(max(mu, 0.0), 420.0);
    vec3 hor = mix(vec3(0.235, 0.165, 0.150), vec3(1.45, 0.50, 0.150), near), zen = mix(vec3(0.085, 0.090, 0.118), vec3(0.17, 0.095, 0.085), near);
    vec3 c = mix(hor, zen, 1.0 - exp(-max(h, 0.0) * 4.6)); c += vec3(2.7, 0.92, 0.23) * glow * 0.85 + vec3(9.0, 3.3, 0.95) * tight;
    float disk = smoothstep(0.99972, 0.99986, mu) * disc;
    if (h > -0.02) {
      // deux couches : cirrus de cendre en altitude, fumées basses et lourdes
      float hh = max(h, 0.0) + 0.055; vec2 p = d.xz / hh, sd = uSun.xz * 0.55; float fade = smoothstep(0.0, 0.10, h);
      float n1 = cl(p * vec2(1.4, 2.2) + 31.0, uT), s1 = cl((p + sd) * vec2(1.4, 2.2) + 31.0, uT), d1 = smoothstep(0.47, 0.72, n1), l1 = exp(-max(s1 - 0.42, 0.0) * 7.0);
      vec3 lit = mix(vec3(0.42, 0.27, 0.24), vec3(3.1, 1.05, 0.33), near), dark = mix(vec3(0.070, 0.068, 0.082), vec3(0.17, 0.070, 0.055), near);
      c = mix(c, mix(dark, lit, l1), d1 * 0.8 * fade); disk *= 1.0 - d1 * fade * 0.92;
      float n2 = cl(p * 2.7 + 7.0, uT * 2.2), s2 = cl((p + sd * 0.55) * 2.7 + 7.0, uT * 2.2), d2 = smoothstep(0.50, 0.66, n2), l2 = exp(-max(s2 - 0.45, 0.0) * 13.0) * (1.0 - smoothstep(0.55, 0.8, n2) * 0.7);
      vec3 bolt = vec3(0.55, 0.60, 1.0) * uBolt.w * exp(-(1.0 - dot(d, uBolt.xyz)) * 26.0);
      c = mix(c, mix(dark * 0.62, lit * 0.78, l2) + bolt * (0.4 + n2), d2 * 0.93 * smoothstep(0.015, 0.16, h)); disk *= 1.0 - d2 * smoothstep(0.015, 0.16, h) * 0.97;
      // colonnes de fumée des villes qui brûlent
      float az = atan(d.z, d.x);
      for (int i = 0; i < 4; i++) { float a0 = i == 0 ? -1.35 : i == 1 ? 0.62 : i == 2 ? 2.35 : -2.55, sc = i == 1 ? 0.7 : 1.0, x = az - a0; x -= 6.2831853 * floor(x / 6.2831853 + 0.5); float y = h / sc, w = 0.012 + y * 0.30, cx = y * y * 1.25 + y * 0.12, q = (x / sc - cx) / w; if (abs(q) > 1.6 || y < 0.0) continue;
        float n = textureLod(tNoise, vec2(x * 1.9, y * 1.5 - uT * 0.004) + float(i) * 0.37, 0.0).r * 0.6 + textureLod(tNoise, vec2(x * 6.5, y * 5.0 - uT * 0.010) + float(i), 0.0).g * 0.4, k = smoothstep(1.25, 0.25, abs(q) + (0.5 - n) * 2.6) * smoothstep(0.42, 0.12, y);
        vec3 sm = mix(vec3(0.050, 0.034, 0.032), vec3(0.62, 0.20, 0.075), near * (0.35 + 0.65 * smoothstep(0.35, 0.65, n))); sm += vec3(1.8, 0.42, 0.06) * exp(-y * 55.0) * 0.6; c = mix(c, sm, k * 0.90); disk *= 1.0 - k; }
    }
    c = mix(c, hor * 0.92, smoothstep(0.075, 0.0, abs(h)) * 0.72); if (h < 0.0) c = mix(hor * 0.9, vec3(0.13, 0.072, 0.05), smoothstep(0.0, -0.25, h));
    return c + vec3(150.0, 52.0, 14.0) * disk;
  }`;

const NIGHT = /* glsl */`
  uniform sampler2D tNoise; uniform vec3 uSun; uniform float uT; uniform vec4 uBolt;
  float cl(vec2 p, float t){ float a = textureLod(tNoise, p * 0.029 + t * vec2(0.0050, 0.0018), 0.0).r, b = textureLod(tNoise, p * 0.088 + t * vec2(0.0086, -0.0020), 0.0).g, c = textureLod(tNoise, p * 0.30 + t * vec2(0.012, 0.003), 0.0).b, d = textureLod(tNoise, p * 0.95, 0.0).a; return a * 0.54 + b * 0.27 + c * 0.13 + d * 0.06; }
  vec3 skyCol(vec3 d, float disc){
    float mu = dot(d, uSun), h = d.y, near = pow(max(mu * 0.5 + 0.5, 0.0), 9.0); vec3 hor = mix(vec3(0.030, 0.038, 0.052), vec3(0.070, 0.085, 0.110), near), zen = mix(vec3(0.010, 0.014, 0.024), vec3(0.030, 0.040, 0.062), near), c = mix(hor, zen, 1.0 - exp(-max(h, 0.0) * 4.0));
    // étoiles, seulement dans les trouées
    { vec3 q = d * 190.0, i = floor(q); float s = fract(sin(dot(i, vec3(12.9898, 78.233, 37.719))) * 43758.5453); vec3 f = fract(q) - 0.5; c += vec3(0.8, 0.9, 1.0) * step(0.9965, s) * smoothstep(0.30, 0.0, length(f)) * 0.55 * disc * smoothstep(0.05, 0.3, h); }
    // lune gibbeuse, mers sombres, halo dans la brume
    float ang = acos(clamp(mu, -1.0, 1.0)), R = 0.026; c += vec3(0.62, 0.74, 1.0) * (0.55 * exp(-ang * 21.0) + 0.12 * exp(-ang * 5.0)); float veilK = 0.0;
    if (h > -0.02) { float hh = max(h, 0.0) + 0.07; vec2 p = d.xz / hh, sd = uSun.xz * 0.5; float fade = smoothstep(0.0, 0.12, h), n1 = cl(p * 1.25 + 11.0, uT), s1 = cl((p + sd * 0.5) * 1.25 + 11.0, uT), d1 = smoothstep(0.45, 0.66, n1), l1 = exp(-max(s1 - 0.43, 0.0) * 10.0), lune = exp(-ang * 3.2);
      vec3 lit = mix(vec3(0.045, 0.054, 0.072), vec3(0.95, 1.08, 1.28), lune), dark = mix(vec3(0.011, 0.013, 0.018), vec3(0.055, 0.066, 0.088), lune), bolt = vec3(0.62, 0.70, 1.0) * uBolt.w * exp(-(1.0 - dot(d, uBolt.xyz)) * 7.0) * 2.2;
      c = mix(c, mix(dark, lit, l1 * (1.0 - smoothstep(0.52, 0.78, n1) * 0.75)) + bolt * (0.25 + n1 * 1.5), d1 * 0.96 * mix(0.75, 1.0, fade)); veilK = d1 * 0.93; }
    if (disc > 0.0 && ang < R) { vec3 u = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), v = cross(u, uSun); vec2 m = vec2(dot(d, u), dot(d, v)) / R; float z = sqrt(max(0.0, 1.0 - dot(m, m))), sea = textureLod(tNoise, m * 0.11 + 0.41, 0.0).r, cr = textureLod(tNoise, m * 0.42 + 0.2, 0.0).g, lm = clamp(dot(vec3(m, z), normalize(vec3(-0.45, 0.25, 0.85))), 0.0, 1.0); c += vec3(8.5, 8.9, 9.2) * pow(lm, 0.6) * (1.0 - 0.55 * smoothstep(0.46, 0.62, sea)) * (0.75 + cr * 0.5) * (1.0 - veilK) * smoothstep(1.0, 0.94, length(m)); }
    // villes qui brûlent sous l'horizon : lueurs rousses et colonnes de fumée
    float az = atan(d.z, d.x); for (int i = 0; i < 3; i++) { float a0 = i == 0 ? 1.15 : i == 1 ? 2.75 : -2.6, x = az - a0; x -= 6.2831853 * floor(x / 6.2831853 + 0.5); float y = max(h, 0.0); c += vec3(0.62, 0.17, 0.030) * exp(-x * x * 26.0 - y * 15.0) * (0.75 + 0.25 * sin(uT * 3.1 + float(i) * 2.0)); float w = 0.012 + y * 0.32, q = (x - y * y * 1.2 - y * 0.1) / w, n = textureLod(tNoise, vec2(x * 1.9, y * 1.5 - uT * 0.004) + float(i) * 0.37, 0.0).r; if (abs(q) < 1.6) c = mix(c, vec3(0.020, 0.017, 0.018) + vec3(0.30, 0.075, 0.012) * exp(-y * 30.0), smoothstep(1.25, 0.2, abs(q) + (0.5 - n) * 2.4) * smoothstep(0.4, 0.1, y) * 0.85); }
    c = mix(c, hor * 0.9, smoothstep(0.06, 0.0, abs(h)) * 0.6); if (h < 0.0) c = mix(hor * 0.7, vec3(0.012, 0.012, 0.014), smoothstep(0.0, -0.25, h)); return c;
  }`;
/** Réglages de lumière de chaque lieu. À appeler avant tout le reste : les autres modules lisent ces valeurs. */
export const MOOD = { night: false, power: 7.2, ambient: 1.7, bolt: [7, 22, 0.12], lamp: 1 };
export function setNight() {
  Object.assign(MOOD, { night: true, power: 2.7, ambient: 1.5, bolt: [5, 15, 0.55], lamp: 0.27 }); SUN.set(0.36, 0.62, -0.70).normalize(); SUN_COLOR.setRGB(0.56, 0.72, 1.0);
  G.gFill.value.setRGB(0.0105, 0.0112, 0.0128); G.gBounce.value.setRGB(0.016, 0.019, 0.026); G.gDirt.value.setRGB(0.085, 0.072, 0.060); G.gWet.value = 1;
}

export function createSky(scene, renderer, painter, noise, quality) {
  const SRC = MOOD.night ? NIGHT : SKY;
  const uniforms = { tNoise: { value: noise }, uSun: { value: SUN }, uT: { value: 40 }, uBolt: { value: new THREE.Vector4(0, 0.2, 1, 0) } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, depthWrite: false, fragmentShader: SRC + 'varying vec3 vD; void main(){ gl_FragColor = vec4(skyCol(normalize(vD), 1.0), 1.0); }',
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }' }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  // la même fonction, en panorama : teinte de la brume et éclairage ambiant
  const eqMat = painter.material(SRC + 'void main(){ float a = (vUv.x - 0.5) * 6.2831853, b = (vUv.y - 0.5) * 3.14159265; gl_FragColor = vec4(min(skyCol(vec3(cos(a) * cos(b), sin(b), sin(a) * cos(b)), 0.0), vec3(12.0)), 1.0); }', uniforms);
  const eq = painter.target(512, 256, { type: THREE.HalfFloatType }); painter.draw(eqMat, eq); eq.texture.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(eq.texture); scene.environment = env.texture; scene.environmentIntensity = MOOD.ambient;
  eq.texture.mapping = THREE.UVMapping; pm.dispose();

  const size = { low: 1024, med: 2048, high: 2048, ultra: 4096 }[quality];
  const light = (half, n, bias) => { const l = new THREE.DirectionalLight(SUN_COLOR, MOOD.power); l.castShadow = true; l.shadow.mapSize.set(n, n); Object.assign(l.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 420 }); l.shadow.bias = -0.00012; l.shadow.normalBias = bias; l.shadow.radius = 2.4; scene.add(l, l.target); return l; };
  const sun = light(24, size, 0.022), far = light(96, quality === 'low' ? 2048 : 4096, 0.07); far.intensity = 0.0001; far.shadow.autoUpdate = false; far.shadow.needsUpdate = true;
  far.target.position.set(0, 0, 0); far.position.copy(SUN).multiplyScalar(210); far.updateMatrixWorld(); far.target.updateMatrixWorld();
  G.gSunDir.value.copy(SUN);

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), c = new THREE.Vector3(), r = rng(5); let next = 6, bolt = 0;
  return {
    uniforms, eq, sun, far, dome, onBolt: null,
    update(dt, t, camera) {
      uniforms.uT.value = 40 + t; next -= dt;
      if (next < 0) { next = MOOD.bolt[0] + r() * MOOD.bolt[1]; bolt = 1; const a = r() * 6.283; uniforms.uBolt.value.set(Math.cos(a), 0.16 + r() * 0.3, Math.sin(a), 0); this.onBolt?.(0.5 + r() * 0.5); }
      bolt = Math.max(0, bolt - dt * 2.6); const f = bolt > 0 ? bolt * bolt * (0.4 + 0.6 * Math.abs(Math.sin(bolt * 34))) : 0; uniforms.uBolt.value.w = f * 1.6; G.gFlash.value = f * MOOD.bolt[2];
      // la carte proche suit la caméra par pas entiers de texel, pour que les ombres ne frétillent pas
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); c.copy(camera.position).addScaledVector(fwd, 15); c.y = 2;
      right.set(-SUN.z, 0, SUN.x).normalize(); up.crossVectors(SUN, right).normalize(); const texel = 48 / size, a = Math.round(c.dot(right) / texel) * texel, b = Math.round(c.dot(up) / texel) * texel, d = c.dot(SUN);
      c.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(SUN, d); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN, 150); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    },
  };
}
