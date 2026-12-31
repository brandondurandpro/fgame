// Ciel de fin du monde : soleil rouge figé sur l'horizon, nuages de cendre éclairés par-dessous, colonnes de fumée, éclairs secs.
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

export function createSky(scene, renderer, painter, noise, quality) {
  const uniforms = { tNoise: { value: noise }, uSun: { value: SUN }, uT: { value: 40 }, uBolt: { value: new THREE.Vector4(0, 0.2, 1, 0) } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, depthWrite: false, fragmentShader: SKY + 'varying vec3 vD; void main(){ gl_FragColor = vec4(skyCol(normalize(vD), 1.0), 1.0); }',
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }' }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);

  // la même fonction, en panorama : teinte de la brume et éclairage ambiant
  const eqMat = painter.material(SKY + 'void main(){ float a = (vUv.x - 0.5) * 6.2831853, b = (vUv.y - 0.5) * 3.14159265; gl_FragColor = vec4(min(skyCol(vec3(cos(a) * cos(b), sin(b), sin(a) * cos(b)), 0.0), vec3(12.0)), 1.0); }', uniforms);
  const eq = painter.target(512, 256, { type: THREE.HalfFloatType }); painter.draw(eqMat, eq); eq.texture.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(eq.texture); scene.environment = env.texture; scene.environmentIntensity = 1.7;
  eq.texture.mapping = THREE.UVMapping; pm.dispose();

  const size = { low: 1024, med: 2048, high: 2048, ultra: 4096 }[quality];
  const light = (half, n, bias) => { const l = new THREE.DirectionalLight(SUN_COLOR, 7.2); l.castShadow = true; l.shadow.mapSize.set(n, n); Object.assign(l.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 420 }); l.shadow.bias = -0.00012; l.shadow.normalBias = bias; l.shadow.radius = 2.4; scene.add(l, l.target); return l; };
  const sun = light(24, size, 0.022), far = light(96, quality === 'low' ? 2048 : 4096, 0.07); far.intensity = 0.0001; far.shadow.autoUpdate = false; far.shadow.needsUpdate = true;
  far.target.position.set(0, 0, 0); far.position.copy(SUN).multiplyScalar(210); far.updateMatrixWorld(); far.target.updateMatrixWorld();
  G.gSunDir.value.copy(SUN);

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), c = new THREE.Vector3(), r = rng(5); let next = 6, bolt = 0;
  return {
    uniforms, eq, sun, far, dome, onBolt: null,
    update(dt, t, camera) {
      uniforms.uT.value = 40 + t; next -= dt;
      if (next < 0) { next = 7 + r() * 22; bolt = 1; const a = r() * 6.283; uniforms.uBolt.value.set(Math.cos(a), 0.16 + r() * 0.3, Math.sin(a), 0); this.onBolt?.(0.5 + r() * 0.5); }
      bolt = Math.max(0, bolt - dt * 2.6); const f = bolt > 0 ? bolt * bolt * (0.4 + 0.6 * Math.abs(Math.sin(bolt * 34))) : 0; uniforms.uBolt.value.w = f * 1.6; G.gFlash.value = f * 0.12;
      // la carte proche suit la caméra par pas entiers de texel, pour que les ombres ne frétillent pas
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); c.copy(camera.position).addScaledVector(fwd, 15); c.y = 2;
      right.set(-SUN.z, 0, SUN.x).normalize(); up.crossVectors(SUN, right).normalize(); const texel = 48 / size, a = Math.round(c.dot(right) / texel) * texel, b = Math.round(c.dot(up) / texel) * texel, d = c.dot(SUN);
      c.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(SUN, d); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN, 150); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    },
  };
}
