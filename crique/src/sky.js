// Ciel : diffusion atmosphérique, nuages volumétriques, étoiles et lune ; soleil, heure du jour, pluie et éclairs.
import * as THREE from 'three';
import { sea } from './ocean.js';
import { G } from './lighting.js';
import { rng, clamp, lerp, smoothstep } from '../../src/util.js';

/** h : heure ; cover : nuages ; haze : brume ; amp : houle. */
export const PRESETS = {
  jour: { h: 10.6, cover: 0.47, haze: 1, amp: 0.14, rain: 0 },
  soir: { h: 19.62, cover: 0.5, haze: 1.5, amp: 0.1, rain: 0 },
  tempete: { h: 14.5, cover: 0.86, haze: 2.5, amp: 0.95, rain: 1 },
  nuit: { h: 23, cover: 0.34, haze: 1.1, amp: 0.09, rain: 0 },
  aube: { h: 6.65, cover: 0.42, haze: 2.4, amp: 0.08, rain: 0 },
};
const DEG = Math.PI / 180;
function sunAt(h) { const a = (h - 6) / 14 * Math.PI, el = (h > 6 && h < 20 ? Math.sin(a) * 60 : -Math.sin((((h - 20) + 24) % 24) / 10 * Math.PI) * 32) * DEG, az = (24 + clamp((h - 6) / 14, -0.4, 1.4) * 132) * DEG; return new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); }
function moonAt(h) { const k = (((h - 18) + 24) % 24) / 12, el = Math.sin(clamp(k, 0, 1) * Math.PI) * 36 * DEG, az = (125 - k * 90) * DEG; return new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); }
/** Couleur du soleil après traversée de l'atmosphère (mêmes coefficients que le shader). */
function transmittance(el, haze, h0 = 0.05) {
  const R = 6360, s = Math.max(el, -0.02), c = Math.sqrt(1 - s * s), L = -(R + h0) * s + Math.sqrt(((R + h0) * s) ** 2 + 100 * 2 * R), N = 60; let r = 0, m = 0, o = 0, prev = 0;
  for (let i = 1; i <= N; i++) { const t = L * (i / N) ** 2, tm = (t + prev) / 2, dt = t - prev; prev = t; const h = Math.max(0, Math.hypot(c * tm, R + h0 + s * tm) - R); r += Math.exp(-h / 8) * dt; m += Math.exp(-h / 1.2) * dt; o += Math.max(0, 1 - Math.abs(h - 25) / 15) * dt; }
  return [[5.8e-3, 0.65e-3], [13.5e-3, 1.88e-3], [33.1e-3, 0.085e-3]].map(([a, b]) => Math.exp(-(r * a + m * 4.4e-3 * haze + o * b)));
}

/** Bruit 3D périodique (valeur + Worley) pour les nuages. */
function cloudNoise() {
  const N = 64, r = rng(77), out = new Uint8Array(N ** 3), F = new Float32Array(N ** 3);
  const lat = [4, 8, 16, 32].map(p => ({ p, v: Float32Array.from({ length: p ** 3 }, r) })), wor = [5, 10, 20].map(p => ({ p, v: Float32Array.from({ length: p ** 3 * 3 }, r) }));
  const s = t => t * t * (3 - 2 * t);
  const value = ({ p, v }, x, y, z) => { x *= p; y *= p; z *= p; const i = x | 0, j = y | 0, k = z | 0, a = s(x - i), b = s(y - j), c = s(z - k), i1 = (i + 1) % p, j1 = (j + 1) % p, k1 = (k + 1) % p, q = (a1, b1, c1) => v[(c1 * p + b1) * p + a1]; return lerp(lerp(lerp(q(i, j, k), q(i1, j, k), a), lerp(q(i, j1, k), q(i1, j1, k), a), b), lerp(lerp(q(i, j, k1), q(i1, j, k1), a), lerp(q(i, j1, k1), q(i1, j1, k1), a), b), c); };
  const worley = ({ p, v }, x, y, z) => { x *= p; y *= p; z *= p; const i = x | 0, j = y | 0, k = z | 0; let d = 9; for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const n = (((k + c + p) % p * p + (j + b + p) % p) * p + (i + a + p) % p) * 3, dx = i + a + v[n] - x, dy = j + b + v[n + 1] - y, dz = k + c + v[n + 2] - z; d = Math.min(d, dx * dx + dy * dy + dz * dz); } return 1 - Math.min(1, Math.sqrt(d)); };
  let lo = 9, hi = -9;
  for (let k = 0, n = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, n++) {
    const x = i / N, y = j / N, z = k / N; let f = 0;
    lat.forEach((l, o) => { f += value(l, x, y, z) * 0.5 ** o * 0.55; }); wor.forEach((l, o) => { f += worley(l, x, y, z) * 0.5 ** o * 0.62; });
    F[n] = f; lo = Math.min(lo, f); hi = Math.max(hi, f);
  }
  for (let n = 0; n < F.length; n++) out[n] = clamp((F[n] - lo) / (hi - lo), 0, 1) * 255;
  const t = new THREE.Data3DTexture(out, N, N, N); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  // coupe 2D du même bruit : ombres des nuages au sol
  const flat = new THREE.DataTexture(out.slice(0, N * N), N, N, THREE.RedFormat); flat.wrapS = flat.wrapT = THREE.RepeatWrapping; flat.minFilter = flat.magFilter = THREE.LinearFilter; flat.unpackAlignment = 1; flat.needsUpdate = true;
  return { t, flat };
}

const ATMO = `
  uniform vec3 uSun, uMoon; uniform float uSunI, uMoonI, uHaze, uStorm;
  const float RE = 6360.0; const vec3 BR = vec3(5.8e-3, 13.5e-3, 33.1e-3), BO = vec3(0.65e-3, 1.88e-3, 0.085e-3);
  float shell(float s, float h0, float h1){ float b = (RE + h0) * s; return -b + sqrt(max(0.0, b * b + (h1 - h0) * (h0 + h1 + 2.0 * RE))); }
  vec3 dens(float h){ return vec3(exp(-h / 8.0), exp(-h / 1.2), max(0.0, 1.0 - abs(h - 25.0) / 15.0)); }
  float altitude(float h0, float s, float t){ float r = RE + h0; return max(0.0, (t * t + 2.0 * r * s * t) / (sqrt(r * r + t * t + 2.0 * r * s * t) + r) + h0); }
  vec3 tau(vec3 d){ return d.x * BR + d.y * 4.4e-3 * uHaze + d.z * BO; }
  vec3 toSun(float h, float s){ float L = shell(s, h, 100.0), p = 0.0; vec3 o = vec3(0.0); for (int i = 1; i <= 7; i++) { float t = L * pow(float(i) / 7.0, 2.0); o += dens(altitude(h, s, (t + p) * 0.5)) * (t - p); p = t; } return o; }
  vec3 atmos(vec3 rd, vec3 l){
    float s = max(rd.y, 0.0), L = shell(s, 0.1, 100.0), p = 0.0, mu = dot(rd, l);
    float pr = 0.0597 * (1.0 + mu * mu), g = 0.78, pm = 0.1194 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
    vec3 od = vec3(0.0), sum = vec3(0.0);
    for (int i = 1; i <= 18; i++) {
      float t = L * pow(float(i) / 18.0, 2.0), dt = t - p, tm = (t + p) * 0.5; p = t;
      float h = altitude(0.1, s, tm), up = (l.y * (RE + 0.1) + mu * tm) / (RE + h);
      vec3 d = dens(h) * dt; od += d;
      float horizon = smoothstep(-0.035, 0.03, up + sqrt(2.0 * h / RE));
      vec3 T = tau(od + toSun(h, max(up, -sqrt(2.0 * h / RE) + 0.002)));
      vec3 sR = d.x * BR; float sM = d.y * 3.9e-3 * uHaze;
      sum += (exp(-T) * (sR * pr + sM * pm) + exp(-T * 0.32) * (sR + sM) * 0.028) * horizon;
    }
    return sum;
  }
  vec3 skyColor(vec3 rd){
    vec3 c = atmos(rd, uSun) * uSunI + atmos(rd, uMoon) * uMoonI * vec3(0.62, 0.8, 1.15) + vec3(0.0016, 0.0026, 0.0052);
    return mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))) * vec3(0.4, 0.45, 0.5), uStorm * 0.85);
  }`;

export function createSky(scene, renderer, ocean, M, q) {
  const { t: noise3, flat } = cloudNoise(); G.gCloud.value = flat;
  const W = { low: 2048, med: 3072, high: 4096, ultra: 6144 }[q], H = W / 4;
  const u = {
    uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3() }, uSunI: { value: 0 }, uMoonI: { value: 0 }, uHaze: { value: 1 }, uStorm: { value: 0 },
    uSunC: { value: new THREE.Color() }, uCover: { value: 0.4 }, uDrift: { value: new THREE.Vector2() }, tN: { value: noise3 },
  };
  // --- voûte (hémisphère, élévation en racine carrée pour garder du détail à l'horizon) : rgb + transparence des nuages
  const map = () => { const t = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false }); t.texture.wrapS = THREE.RepeatWrapping; t.scissorTest = true; return t; };
  const maps = [map(), map()];
  const FS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const bake = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false,
    vertexShader: `${ATMO} varying vec2 vUv; flat varying vec3 vZen; void main(){ vUv = uv; vZen = skyColor(normalize(vec3(0.0, 1.0, 0.2))); gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `${ATMO} uniform highp sampler3D tN; uniform vec3 uSunC; uniform float uCover; uniform vec2 uDrift; varying vec2 vUv; flat varying vec3 vZen;
      const float LO = 1.3, HI = 3.5;
      float cloud(vec3 p, float h, bool fine){
        p.xz += uDrift;
        float big = textureLod(tN, vec3(p.x * 0.014, 0.37, p.z * 0.014), 0.0).r, b = textureLod(tN, p * vec3(0.066, 0.085, 0.066), 0.0).r;
        float prof = smoothstep(0.0, 0.1, h) * mix(smoothstep(1.0, 0.25, h), smoothstep(1.0, 0.75, h), uStorm);
        float d = b * 0.72 + big * 0.42 - (1.02 - uCover * 0.82) + (prof - 1.0) * 0.42;
        if (d <= 0.0 || !fine) return max(d, 0.0) * 5.0;
        float e = textureLod(tN, p * 0.31, 0.0).r * 0.55 + textureLod(tN, p * 0.97, 0.0).r * 0.3 + textureLod(tN, p * 2.7, 0.0).r * 0.15;
        return max(0.0, d - (1.0 - e) * 0.19) * 8.5;
      }
      float hg(float m, float g){ return 0.0796 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * m, 1.5); }
      void main(){
        float e = vUv.y * vUv.y * 1.5707963, a = (vUv.x - 0.5) * 6.2831853; vec3 rd = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a));
        vec3 sky = skyColor(rd), col = vec3(0.0); float T = 1.0;
        vec3 l = uSun.y > -0.05 ? normalize(vec3(uSun.x, max(uSun.y, 0.02), uSun.z)) : uMoon;
        // cirrus
        { float t = shell(rd.y, 0.1, 8.5); vec2 p = rd.xz * t + uDrift * 1.6; float s = textureLod(tN, vec3(p.x * 0.012, 0.7, p.y * 0.045), 0.0).r * 0.6 + textureLod(tN, vec3(p.x * 0.05, 0.2, p.y * 0.17), 0.0).r * 0.4;
          float c = smoothstep(0.52, 0.9, s) * 0.5 * exp(-t * 0.012) * (1.0 - uStorm); sky = mix(sky, uSunC * (0.16 + hg(dot(rd, l), 0.6)) + vZen * 0.8, c); }
        if (rd.y > 0.004) {
          float t0 = shell(rd.y, 0.1, LO), t1 = min(shell(rd.y, 0.1, HI), t0 + 26.0), mu = dot(rd, l); const int N = 56;
          float dt = (t1 - t0) / float(N), j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
          float phase = mix(hg(mu, 0.75), hg(mu, -0.15), 0.45) + 0.035;
          for (int i = 0; i < N && T > 0.02; i++) {
            float t = t0 + (float(i) + j) * dt, y = altitude(0.1, rd.y, t), h = (y - LO) / (HI - LO); vec3 p = vec3(rd.x * t, y, rd.z * t);
            float d = cloud(p, h, true); if (d <= 0.0) continue;
            float o = 0.0; for (int k = 1; k <= 5; k++) { float s = 0.07 * float(k * k); vec3 pl = p + l * s; float hl = (pl.y - LO) / (HI - LO); if (hl < 1.0) o += cloud(pl, hl, k < 3) * 0.07 * float(2 * k - 1); }
            o *= 5.5;
            vec3 li = uSunC * (exp(-o) + 0.42 * exp(-o * 0.22)) * (1.0 - 0.6 * exp(-d * 4.0)) * phase * 15.0 + vZen * mix(0.9, 2.2, h) + sky * 0.12;
            li *= mix(1.0, 0.42, uStorm * (1.0 - h * 0.6));
            float a1 = 1.0 - exp(-d * dt * 5.5); col += T * a1 * li; T *= 1.0 - a1;
          }
          float far = exp(-t0 * 0.02) * smoothstep(0.004, 0.05, rd.y); col = mix(sky * (1.0 - T), col, far);
        }
        gl_FragColor = vec4(sky * T + col, T);
      }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bake); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const TX = 8, TY = 8;
  function tiles(rt, from, to) {
    const auto = renderer.autoClear, prev = renderer.getRenderTarget(); renderer.autoClear = false; quad.material = bake;
    for (let i = from; i < to; i++) { rt.scissor.set(i % TX * W / TX, (i / TX | 0) * H / TY, W / TX, H / TY); renderer.setRenderTarget(rt); renderer.render(qs, cam); }
    renderer.setRenderTarget(prev); renderer.autoClear = auto;
  }
  const lookup = 'vec2 dome(vec3 d){ return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, sqrt(clamp(asin(clamp(d.y, 0.0, 1.0)) * 0.63661977, 0.0, 1.0))); }';

  const du = { ...u, tA: { value: maps[0].texture }, tB: { value: maps[1].texture }, uK: { value: 0 }, uTx: { value: new THREE.Vector2(1.3 / W, 1.3 / H) }, uNight: { value: 0 }, uSunT: { value: new THREE.Color() }, uTurn: { value: 0 }, gFlash: G.gFlash };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), new THREE.ShaderMaterial({
    uniforms: du, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform sampler2D tA, tB; uniform vec3 uSun, uMoon, uSunT; uniform vec2 uTx; uniform float uK, uNight, uTurn, gFlash; varying vec3 vD; ${lookup}
      vec3 h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float r = 0.0; for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, k >> 1 & 1, k >> 2); r += h3(i + o).x * mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) * mix(1.0 - f.z, f.z, o.z); } return r; }
      vec3 stars(vec3 d, float n, float dens, float w){ vec3 p = d * n, i = floor(p), r = h3(i); if (r.x > dens) return vec3(0.0); vec3 c = i + 0.3 + 0.4 * h3(i + 7.0); float b = pow(r.y, 5.0) * 0.9 + 0.1; return mix(vec3(1.0, 0.78, 0.6), vec3(0.65, 0.8, 1.0), r.z) * b * smoothstep(w, w * 0.25, length(p - c)); }
      void main(){
        vec3 d = normalize(vD); vec2 uv = dome(d); vec4 m = vec4(0.0); for (int i = 0; i < 4; i++) { vec2 o = (vec2(i & 1, i >> 1) - 0.5) * uTx; m += mix(textureLod(tA, uv + o, 0.0), textureLod(tB, uv + o, 0.0), uK) * 0.25; }
        vec3 c = m.rgb; float T = m.a * m.a;
        if (uNight > 0.01 && d.y > 0.0) {
          float ca = cos(uTurn), sa = sin(uTurn); vec3 s = vec3(d.x, d.y * ca - d.z * sa, d.y * sa + d.z * ca);
          float band = exp(-pow(dot(s, normalize(vec3(0.5, 0.35, -0.6))) * 3.6, 2.0)), dust = vn(s * 5.0) * 0.6 + vn(s * 13.0) * 0.4;
          vec3 st = stars(s, 170.0, 0.035, 0.24) * 2.2 + stars(s, 340.0, 0.03 + band * 0.12, 0.3) * 0.5;
          st += band * smoothstep(0.3, 0.8, dust) * mix(vec3(0.012, 0.014, 0.024), vec3(0.03, 0.022, 0.02), vn(s * 3.0)) * 0.9;
          c += st * T * uNight * smoothstep(0.0, 0.25, d.y);
        }
        float cs = dot(d, uSun); c += uSunT * T * (smoothstep(0.99995, 0.99998, cs) * 260.0 + pow(max(cs, 0.0), 3000.0) * 3.0) * smoothstep(-0.01, 0.004, d.y);
        float cm = dot(d, uMoon);
        if (cm > 0.9995 && uNight > 0.0) {
          vec3 x = normalize(cross(uMoon, vec3(0.0, 1.0, 0.0))), y = cross(x, uMoon); vec2 p = vec2(dot(d, x), dot(d, y)) / 0.0165; float r2 = dot(p, p);
          vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r2))); float mare = vn(n * 2.3 + 4.0) * 0.6 + vn(n * 6.0) * 0.25 + vn(n * 19.0) * 0.15;
          c = mix(c, vec3(1.0, 0.95, 0.86) * mix(0.35, 1.15, smoothstep(0.3, 0.62, mare)) * 2.6, smoothstep(1.0, 0.94, sqrt(r2)) * T * smoothstep(0.0, 0.4, uNight));
        }
        c += vec3(0.4, 0.5, 0.75) * pow(max(cm, 0.0), 260.0) * 0.12 * uNight * T;
        c += vec3(0.7, 0.8, 1.0) * gFlash * (0.25 + 0.75 * (1.0 - m.a));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -1; dome.userData.ciel = true; scene.add(dome);

  // --- panorama équirectangulaire tiré de la voûte : ambiance, reflets de la mer, couleur de la brume
  const eq = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  eq.texture.mapping = THREE.EquirectangularReflectionMapping; eq.texture.wrapS = THREE.RepeatWrapping;
  const eqMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tA: { value: null } }, vertexShader: FS, fragmentShader: `uniform sampler2D tA; varying vec2 vUv; ${lookup}
    void main(){ float a = (vUv.x - 0.5) * 6.2831853, e = (vUv.y - 0.5) * 3.14159265; vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)); vec3 c = textureLod(tA, dome(vec3(d.x, max(d.y, 0.012), d.z)), 0.0).rgb;
      if (d.y < 0.0) c *= mix(1.0, 0.3, smoothstep(0.0, 0.5, -d.y)); gl_FragColor = vec4(min(c, vec3(40.0)), 1.0); }` });
  const pmrem = new THREE.PMREMGenerator(renderer); let env = null;
  function ambience(rt) {
    const prev = renderer.getRenderTarget(); quad.material = eqMat; eqMat.uniforms.tA.value = rt.texture; renderer.setRenderTarget(eq); renderer.render(qs, cam); renderer.setRenderTarget(prev);
    env = pmrem.fromEquirectangular(eq.texture, env); scene.environment = env.texture;
  }

  // --- soleil (ou lune) : cascade proche fine + carte de l'île entière
  const size = q === 'low' ? 2048 : 4096;
  const light = (half, n, bias) => { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; l.shadow.mapSize.set(n, n); Object.assign(l.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 520 }); l.shadow.bias = -0.0002; l.shadow.normalBias = bias; l.shadow.radius = 2.2; scene.add(l, l.target); return l; };
  const sun = light(38, size, 0.03), far = light(150, size, 0.12); far.shadow.autoUpdate = false;

  // --- pluie
  const r = rng(3), drops = 14000, rp = new Float32Array(drops * 6);
  for (let i = 0; i < drops; i++) { const x = (r() - 0.5) * 60, y = r() * 30, z = (r() - 0.5) * 60; rp.set([x, y, z, x + 0.12, y - 0.75, z], i * 6); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x8c99a8, transparent: true, opacity: 0.22, depthWrite: false })); rain.frustumCulled = false; scene.add(rain);

  const dir = new THREE.Vector3(), S = { ...PRESETS.jour };
  let tile = 0, front = 0, fade = 1, drift = 0, bolt = 0, nextBolt = 4, farAge = 0;
  const sky = {
    name: 'jour', state: S, sun, far, rain, eq, dir, uniforms: du, cycle: false, half: 38, exposure: 0.4, night: 0, get preset() { return { rain: S.rain, amp: S.amp, night: this.night, exp: this.exposure }; },
    /** Applique l'heure et la météo courantes aux lumières et aux uniformes. */
    apply() {
      const s = sunAt(S.h), m = moonAt(S.h), day = smoothstep(-0.03, 0.05, s.y), t = transmittance(s.y, S.haze), storm = S.rain;
      this.night = Math.max(smoothstep(0.13, -0.02, s.y), storm * 0.75);
      u.uSun.value.copy(s); u.uMoon.value.copy(m); u.uSunI.value = 11; u.uMoonI.value = 0.11 * smoothstep(0.02, -0.12, s.y) * smoothstep(0, 0.2, m.y); u.uHaze.value = S.haze; u.uStorm.value = storm; u.uCover.value = S.cover;
      const moonlight = smoothstep(-0.06, -0.16, s.y) * smoothstep(0.02, 0.2, m.y), high = transmittance(Math.max(s.y, 0.004) + 0.02, S.haze * 0.6, 2);
      du.uSunT.value.setRGB(...t).multiplyScalar(day * (1 - storm)); du.uNight.value = smoothstep(0.02, -0.14, s.y);
      u.uSunC.value.setRGB(...high).multiplyScalar(1.15 * smoothstep(-0.07, 0.04, s.y) * lerp(1, 0.42, storm)); if (moonlight > 0) u.uSunC.value.add(new THREE.Color(0.012, 0.016, 0.024).multiplyScalar(moonlight));
      const c = new THREE.Color().setRGB(...t).multiplyScalar(9.5 * day * lerp(1, 0.05, storm)).add(new THREE.Color(0.105, 0.15, 0.235).multiplyScalar(moonlight));
      dir.copy(moonlight > 0 ? m : s); dir.y = Math.max(dir.y, 0.06); dir.normalize();
      for (const l of [sun, far]) { l.color.copy(c); l.intensity = 1; }
      const el = Math.asin(s.y) / DEG;
      this.exposure = lerp(lerp(lerp(3.4, 2, smoothstep(-12, -3, el)), 0.95, smoothstep(-3, 7, el)), 0.52, smoothstep(7, 38, el)) * lerp(1, 1.75, storm);
      scene.environmentIntensity = lerp(1.15, 1, day);
      G.gSunDir.value.copy(dir); G.gSunCol.value.copy(c); G.gNight.value = this.night; G.gWet.value = storm; G.gCloudAmt.value = 0.72 * (1 - storm) * day;
      sea.amp = S.amp; rain.visible = storm > 0.02; rain.material.opacity = 0.22 * storm;
      const o = ocean.uniforms; o.uEnv.value = eq.texture; o.uAmp.value = S.amp; o.uStorm.value = storm;
      M.lampe.emissiveIntensity = 0.12 + this.night * 5; M.ampoule.emissiveIntensity = 0.25 + this.night * 9;
    },
    set(name) {
      Object.assign(S, PRESETS[name]); this.name = name; this.cycle = false; this.apply();
      const b = maps[front]; tiles(b, 0, TX * TY); ambience(b); du.uK.value = front; fade = 1; tile = 0; far.shadow.needsUpdate = true;
    },
    update(dt, t, camera, focus, wide) {
      if (this.cycle) { S.h = (S.h + dt * 0.22) % 24; this.apply(); farAge += dt; if (farAge > 0.5) { farAge = 0; far.shadow.needsUpdate = true; } }
      drift += dt; u.uDrift.value.set(drift * 0.004, drift * 0.0016); G.gCloudOff.value.set(drift * 0.0022, drift * 0.0009); du.uTurn.value = S.h * 0.26;
      // la voûte suivante est calculée par petits morceaux, puis fondue avec la précédente
      if (fade < 1) { fade = Math.min(1, fade + dt / 1.2); du.uK.value = front ? fade : 1 - fade; }
      else { tiles(maps[1 - front], tile, tile + 1); if (++tile >= TX * TY) { tile = 0; front = 1 - front; fade = 0; ambience(maps[front]); } }
      // éclairs
      if (S.rain > 0.5) { nextBolt -= dt; if (nextBolt < 0) { nextBolt = 5 + Math.random() * 9; bolt = 1; this.onBolt?.(); } }
      bolt = Math.max(0, bolt - dt * 1.7); G.gFlash.value = bolt * bolt * (0.55 + 0.45 * Math.sin(t * 70)) * 0.75 * S.rain;

      dome.position.copy(camera.position);
      if (Math.abs(wide - this.half) > 6) { this.half = wide; Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = 0.0008 * wide; }
      // calage sur les texels, dans le repère de la lumière, pour éviter le scintillement
      const place = (l, x, y, z, half) => {
        const f = dir, rx = new THREE.Vector3(f.z, 0, -f.x).normalize(), up = new THREE.Vector3().crossVectors(f, rx), st = half * 2 / size, p = new THREE.Vector3(x, y, z);
        const a = p.dot(rx), b = p.dot(up); p.addScaledVector(rx, Math.round(a / st) * st - a).addScaledVector(up, Math.round(b / st) * st - b);
        l.target.position.copy(p); l.position.copy(p).addScaledVector(f, 260); l.updateMatrixWorld(); l.target.updateMatrixWorld();
      };
      place(sun, focus.x, focus.y, focus.z, this.half); place(far, 0, 0, -8, 150);
      if (rain.visible) rain.position.set(camera.position.x, camera.position.y - 12 - (t * 24) % 8, camera.position.z);
    },
  };
  return sky;
}
