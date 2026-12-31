// Chaîne de rendu HDR : occlusion ambiante, lumière volumétrique, reconstruction temporelle 4K, halo, reflets d'objectif, étalonnage.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { G, LIGHT_GLSL, LAMPS } from './lighting.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const NOISE = 'uniform float uFrame; float ign(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(uFrame, 64.0) * 5.588238, vec2(0.06711056, 0.00583715)))); }';
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const M4 = () => ({ value: new THREE.Matrix4() }), V2 = () => ({ value: new THREE.Vector2() }), T = () => ({ value: null });
const pass = (uniforms, fragmentShader, vertexShader = VS, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, defines, depthTest: false, depthWrite: false }));

export function createPipeline(renderer, scene, camera, sky, quality) {
  const low = quality === 'low', rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const R = { scene: rt({ depthBuffer: true }), ao: rt({ type: THREE.UnsignedByteType }), vol: rt(), comp: rt(), hist: [rt(), rt()], rays: [rt(), rt()], bloom: Array.from({ length: 6 }, () => rt()) };
  R.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
  const uFrame = { value: 0 }, tDepth = { value: R.scene.depthTexture }, uInv = M4(), uProj = M4(), uProjInv = M4(), uCam = { value: new THREE.Vector3() };
  const S = { scale: 1, out: new THREE.Vector2(), low: new THREE.Vector2(), reset: true, fog: 1, shafts: 1, fade: 0, movers: [] };

  // ---------------------------------------------------------------- occlusion ambiante
  const ao = pass({ uFrame, tDepth, uProj, uProjInv, uTexel: V2() }, `${NOISE}
    uniform sampler2D tDepth; uniform mat4 uProj, uProjInv; uniform vec2 uTexel; varying vec2 vUv;
    // lecture ancrée au centre d'un pixel : à mi-définition, l'arrondi entre deux pixels dessinerait des lignes
    vec3 vp(vec2 uv){ vec2 sz = vec2(textureSize(tDepth, 0)); uv = (floor(uv * sz - 0.25) + 0.5) / sz; float d = textureLod(tDepth, uv, 0.0).x; vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    void main(){
      if (textureLod(tDepth, vUv, 0.0).x >= 0.999999) { gl_FragColor = vec4(1.0); return; }
      vec3 P = vp(vUv), a = vp(vUv + vec2(uTexel.x, 0.0)) - P, b = P - vp(vUv - vec2(uTexel.x, 0.0)), c = vp(vUv + vec2(0.0, uTexel.y)) - P, d = P - vp(vUv - vec2(0.0, uTexel.y));
      vec3 N = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d)), V = normalize(-P); P += N * -P.z * 0.0015;
      float rad = clamp(-P.z * 0.07, 0.5, 2.6), rs = min(rad * uProj[1][1] / -P.z * 0.5, 0.22), n = ign(), occ = 0.0;
      for (int s = 0; s < 3; s++) {
        float an = (float(s) + n) * 1.0471976; vec2 dir = vec2(cos(an) * uProj[0][0] / uProj[1][1], sin(an));
        for (int k = -1; k <= 1; k += 2) { float h = 0.0; for (int i = 1; i <= 4; i++) { float t = (float(i) - fract(n * 7.0 + float(s) * 0.37)) / 4.0; vec3 v = vp(vUv + dir * float(k) * t * t * rs) - P; float l = length(v); h = max(h, (dot(N, v) / max(l, 1e-4) - 0.06) * smoothstep(rad * 1.6, rad * 0.3, l)); } occ += h; }
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - occ / 6.0 * 1.25, 0.0, 1.0)), 1.0);
    }`);

  // ---------------------------------------------------------------- brume, rayons de soleil, faisceaux et halos de lampes
  const nL = Math.min(LAMPS.length, 40), lampU = { value: Array.from({ length: Math.max(nL, 1) }, (_, i) => LAMPS[i] ? new THREE.Vector4(LAMPS[i].x, LAMPS[i].y, LAMPS[i].z, LAMPS[i].power) : new THREE.Vector4()) };
  const lampC = { value: Array.from({ length: Math.max(nL, 1) }, (_, i) => LAMPS[i] ? new THREE.Vector3(LAMPS[i].r, LAMPS[i].g, LAMPS[i].b) : new THREE.Vector3()) };
  const vol = pass({ ...G, uFrame, tDepth, uInv, uCam, tNear: T(), tFar: T(), uNearM: M4(), uFarM: M4(), tSky: { value: sky.eq.texture }, uFog: { value: 0.0004 }, uMist: { value: 0.002 }, uLampP: lampU, uLampC: lampC }, `${NOISE} ${LIGHT_GLSL}
    uniform sampler2D tDepth, tSky; uniform sampler2DShadow tNear, tFar; uniform mat4 uInv, uNearM, uFarM; uniform vec3 uCam; uniform float uFog, uMist; uniform vec4 uLampP[${Math.max(nL, 1)}]; uniform vec3 uLampC[${Math.max(nL, 1)}]; varying vec2 vUv;
    float sunAt(vec3 w){
      vec3 c = (uNearM * vec4(w, 1.0)).xyz; if (all(lessThan(abs(c.xy - 0.5), vec2(0.49)))) return texture(tNear, c);
      c = (uFarM * vec4(w, 1.0)).xyz; return all(lessThan(abs(c.xy - 0.5), vec2(0.495))) && c.z < 1.0 ? texture(tFar, c) : 1.0;
    }
    float hg(float m, float g){ return 0.0796 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * m, 1.5); }
    void main(){
      float d = textureLod(tDepth, vUv, 0.0).x; vec4 p = uInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec3 rd = p.xyz / p.w - uCam; float t = length(rd); rd /= t;
      bool sky = d >= 0.999999; float n = ign(); vec3 col = vec3(0.0); float T = 1.0;
      // brume exponentielle en altitude, teintée par le ciel dans la même direction
      if (!sky) {
        const float H = 140.0; float k = rd.y / H, od = uFog * exp(-max(uCam.y, 0.0) / H) * (abs(k * t) < 1e-3 ? t : (1.0 - exp(-k * t)) / k); T = exp(-min(od, 20.0)) * smoothstep(5600.0, 2200.0, t);
        vec2 q = vec2(atan(rd.z, rd.x) * 0.15915494 + 0.5, 0.507); col = textureLod(tSky, q, 3.0).rgb * (1.0 - T);
      }
      // rayons : on avance dans les cartes d'ombre
      if (uMist > 0.0) {
        float L = min(t, 230.0), s = 0.0; const int N = ${low ? 10 : 22};
        for (int i = 0; i < N; i++) { float a = (float(i) + n) / float(N), x = L * a * a; vec3 w = uCam + rd * x; s += sunAt(w) * exp(-max(w.y, 0.0) / 38.0) * exp(-x * uMist * 0.6) * 2.0 * a; }
        float mu = dot(rd, gSunDir); col += gSunCol * (hg(mu, 0.72) + 0.03) * s / float(N) * L * uMist;
      }
      // faisceaux coniques : intersection exacte puis quelques pas
      for (int i = 0; i < 2; i++) if (gSpotCol[i].r > 0.0) {
        vec3 o = uCam - gSpotPos[i], ax = gSpotDir[i]; float c2 = gSpotCos[i].x * gSpotCos[i].x, a = dot(rd, ax), b = dot(o, ax);
        float A = a * a - c2, B = a * b - dot(o, rd) * c2, C = b * b - dot(o, o) * c2, D = B * B - A * C; if (D <= 0.0) continue;
        D = sqrt(D); float x0 = (-B - D) / A, x1 = (-B + D) / A; if (x0 > x1) { float s = x0; x0 = x1; x1 = s; }
        if (A > 0.0) { if (x0 > 0.0 && (i == 0 || b + x0 * a > 0.0)) { x1 = x0; x0 = 0.0; } else { x0 = max(x1, 0.0); x1 = 400.0; } }
        x0 = max(x0, 0.0); x1 = min(min(x1, t), x0 + 400.0); if (x1 <= x0) continue;
        vec3 s = vec3(0.0); for (int k = 0; k < 9; k++) { float x = mix(x0, x1, (float(k) + n) / 9.0); vec3 L, w = uCam + rd * x; if (i == 1 && dot(w - gSpotPos[1], ax) < 0.0) continue; vec3 e = spot(i, w, L); s += e * (hg(dot(rd, normalize(L)), 0.55) + 0.04); }
        col += s / 9.0 * (x1 - x0) * (uMist * 0.5 + 0.0016);
      }
      // halo autour des lampes (intégrale analytique le long du rayon)
      if (gNight > 0.02) { vec3 s = vec3(0.0); for (int i = 0; i < ${nL}; i++) { vec3 q = uCam - uLampP[i].xyz; float b = dot(q, rd), c = 1.0 / sqrt(max(dot(q, q) - b * b, 0.02)); s += uLampC[i] * c * (atan((t + b) * c) - atan(b * c)); } col += s * gNight * (0.00016 + uMist * 0.05); }
      gl_FragColor = vec4(min(col, vec3(60.0)), T);
    }`);

  const comp = pass({ tDepth, tColor: { value: R.scene.texture }, tAO: { value: R.ao.texture }, tVol: { value: R.vol.texture }, uHalf: V2(), uNear: { value: 0.1 }, uFar: { value: 9000 } }, `
    uniform sampler2D tColor, tAO, tVol, tDepth; uniform vec2 uHalf; uniform float uNear, uFar; varying vec2 vUv;
    float lin(vec2 uv){ float d = textureLod(tDepth, uv, 0.0).x; return uNear * uFar / (uFar - d * (uFar - uNear)); }
    void main(){
      vec4 c = textureLod(tColor, vUv, 0.0); float z = lin(vUv), W = 0.0, A = 0.0; vec4 v = vec4(0.0); vec2 b = (floor(vUv * uHalf - 0.5) + 0.5) / uHalf, f = fract(vUv * uHalf - 0.5);
      for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1), uv = b + o / uHalf; float w = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) * (exp(-abs(lin(uv) - z) / (0.03 * z + 0.02)) + 1e-4); W += w; A += textureLod(tAO, uv, 0.0).r * w; v += textureLod(tVol, uv, 0.0) * w; }
      A /= W; v /= W; float l = dot(c.rgb, vec3(0.3, 0.6, 0.1)); A = mix(A, 1.0, smoothstep(2.5, 9.0, l)); A = mix(A, 1.0, smoothstep(250.0, 600.0, z));
      vec3 al = clamp(c.rgb * 0.6, 0.0, 0.8); vec3 ao = max(vec3(A), ((A * (2.04 * al - 0.33) - (4.8 * al - 0.64)) * A + (2.76 * al + 0.69)) * A);
      gl_FragColor = vec4(min(c.rgb * ao * v.a + v.rgb, vec3(400.0)), c.a);
    }`);

  // ---------------------------------------------------------------- reconstruction temporelle : accumule les images décalées d'une fraction de pixel
  const taa = pass({ tDepth, tCur: { value: R.comp.texture }, tHist: T(), uLow: V2(), uOut: V2(), uJit: V2(), uInvU: M4(), uPrev: M4(), uMove: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] }, uReset: { value: 1 } }, `
    uniform sampler2D tCur, tDepth, tHist; uniform vec2 uLow, uOut, uJit; uniform mat4 uInvU, uPrev, uMove[3]; uniform float uReset; varying vec2 vUv;
    vec3 enc(vec3 c){ c = c / (1.0 + max(c.r, max(c.g, c.b))); return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
    vec3 rgb(vec3 y){ return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
    vec3 ycc(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
    vec3 hist(vec2 uv){ // Catmull-Rom en cinq lectures
      vec2 p = uv * uOut, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w = w1 + w2;
      vec2 m = (c + w2 / w) / uOut, a = (c - 1.0) / uOut, b = (c + 2.0) / uOut; float s0 = w.x * w0.y, s1 = w0.x * w.y, s2 = w.x * w.y, s3 = w3.x * w.y, s4 = w.x * w3.y;
      return max((textureLod(tHist, vec2(m.x, a.y), 0.0).rgb * s0 + textureLod(tHist, vec2(a.x, m.y), 0.0).rgb * s1 + textureLod(tHist, m, 0.0).rgb * s2 + textureLod(tHist, vec2(b.x, m.y), 0.0).rgb * s3 + textureLod(tHist, vec2(m.x, b.y), 0.0).rgb * s4) / (s0 + s1 + s2 + s3 + s4), 0.0);
    }
    void main(){
      vec2 p = vUv * uLow + uJit; ivec2 c = ivec2(floor(p)), mx = ivec2(uLow) - 1, best = c; float W = 0.0, near = 2.0, wc = 0.0; vec3 s = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        ivec2 q = clamp(c + ivec2(i, j), ivec2(0), mx); vec3 v = enc(texelFetch(tCur, q, 0).rgb); vec2 o = vec2(q) + 0.5 - p; float w = exp(-2.3 * dot(o, o)); s += v * w; W += w; wc = max(wc, w); m1 += v; m2 += v * v;
        float d = texelFetch(tDepth, q, 0).x; if (d < near) { near = d; best = q; }
      }
      s /= W; m1 /= 9.0; vec3 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
      vec2 uv = (vec2(best) + 0.5 - uJit) / uLow; vec4 w = uInvU * vec4(uv * 2.0 - 1.0, near * 2.0 - 1.0, 1.0); w /= w.w;
      float tag = texelFetch(tCur, best, 0).a; if (tag < 0.1) w = uMove[0] * w; else if (tag < 0.35) w = uMove[2] * w; else if (tag < 0.75) w = uMove[1] * w;
      vec4 q = uPrev * w; vec2 hv = vUv - (uv - (q.xy / q.w * 0.5 + 0.5)); float speed = length((hv - vUv) * uOut);
      if (uReset > 0.5 || any(lessThan(hv, vec2(0.0))) || any(greaterThan(hv, vec2(1.0)))) { gl_FragColor = vec4(rgb(s), 1.0); return; }
      vec3 h = ycc(hist(hv)), e = sd * mix(1.35, 0.95, clamp(speed / 30.0, 0.0, 1.0)) + 0.002, dl = h - m1; float k = max(1.0, max(abs(dl.x) / e.x, max(abs(dl.y) / e.y, abs(dl.z) / e.z))); h = m1 + dl / k;
      float a = mix(0.035, 0.11, wc) + min(speed * 0.004, 0.08);
      gl_FragColor = vec4(max(rgb(mix(h, s, a)), 0.0), 1.0);
    }`);

  // ---------------------------------------------------------------- halo lumineux (six niveaux) et rayons radiaux
  const DEC = 'vec3 dec(vec3 c){ return min(c / max(1.0 - max(c.r, max(c.g, c.b)), 0.004), vec3(120.0)); }';
  const down = pass({ tIn: T(), uTexel: V2(), uFirst: { value: 0 } }, `uniform sampler2D tIn; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv; ${DEC}
    vec3 g(float x, float y){ vec3 c = textureLod(tIn, vUv + vec2(x, y) * uTexel, 0.0).rgb; return uFirst > 0.5 ? dec(c) : c; }
    vec3 box(vec3 a, vec3 b, vec3 c, vec3 d){ vec3 s = (a + b + c + d) * 0.25; return uFirst > 0.5 ? s / (1.0 + max(s.r, max(s.g, s.b)) * 0.12) : s; }
    void main(){ vec3 a = g(-2., 2.), b = g(0., 2.), c = g(2., 2.), d = g(-2., 0.), e = g(0., 0.), f = g(2., 0.), h = g(-2., -2.), i = g(0., -2.), j = g(2., -2.);
      gl_FragColor = vec4(box(g(-1., 1.), g(1., 1.), g(-1., -1.), g(1., -1.)) * 0.5 + (box(a, b, d, e) + box(b, c, e, f) + box(d, e, h, i) + box(e, f, i, j)) * 0.125, 1.0); }`);
  const up = pass({ tIn: T(), uTexel: V2(), uK: { value: 1 } }, `uniform sampler2D tIn; uniform vec2 uTexel; uniform float uK; varying vec2 vUv;
    void main(){ vec3 s = vec3(0.0); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += textureLod(tIn, vUv + vec2(i, j) * uTexel, 0.0).rgb * float((2 - abs(i)) * (2 - abs(j))); gl_FragColor = vec4(s / 16.0 * uK, 1.0); }`);
  up.material.blending = THREE.CustomBlending; up.material.blendSrc = up.material.blendDst = THREE.OneFactor; up.material.blendEquation = THREE.AddEquation; up.material.transparent = true;
  const mask = pass({ tDepth, tIn: { value: R.comp.texture }, uSunP: V2(), uAsp: { value: 1 } }, `uniform sampler2D tDepth, tIn; uniform vec2 uSunP; uniform float uAsp; varying vec2 vUv;
    void main(){ float sky = step(0.999999, textureLod(tDepth, vUv, 0.0).x), r = length((vUv - uSunP) * vec2(uAsp, 1.0)); gl_FragColor = vec4(min(textureLod(tIn, vUv, 0.0).rgb, vec3(14.0)) * sky * smoothstep(0.75, 0.0, r), 1.0); }`);
  const radial = pass({ tIn: T(), uSunP: V2(), uLen: { value: 1 }, uFrame }, `${NOISE} uniform sampler2D tIn; uniform vec2 uSunP; uniform float uLen; varying vec2 vUv;
    void main(){ vec2 d = (uSunP - vUv) * uLen; float n = ign(); vec3 s = vec3(0.0); for (int i = 0; i < 14; i++) { float k = (float(i) + n) / 14.0; s += textureLod(tIn, vUv + d * k, 0.0).rgb * (1.0 - k * 0.6); } gl_FragColor = vec4(s / 10.0, 1.0); }`);

  // ---------------------------------------------------------------- image finale
  const fin = pass({ tIn: T(), tBloom: { value: R.bloom[0].texture }, tRays: { value: R.rays[1].texture }, tDepth, uSunP: V2(), uSunOn: { value: 0 }, uAsp: { value: 1 }, uTexel: V2(), uExp: { value: 1 }, uBloom: { value: 0.06 }, uRays: { value: 0 }, uFrame, uNight: { value: 0 }, uWarm: { value: 0 }, uFade: { value: 0 }, uSunC: { value: new THREE.Color() } }, `${NOISE}
    uniform sampler2D tIn, tBloom, tRays; uniform vec2 uTexel, uSunP; uniform float uExp, uBloom, uRays, uAsp, uNight, uWarm, uFade; uniform vec3 uSunC; varying vec2 vUv; flat varying float vVis; ${DEC}
    vec3 aces(vec3 v){ v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v; v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0); }
    vec3 flare(){ // reflets internes d'objectif, seulement si le soleil est visible
      if (vVis <= 0.001) return vec3(0.0); vec2 asp = vec2(uAsp, 1.0), a = (vUv - uSunP) * asp, dir = 0.5 - uSunP; vec3 s = vec3(0.0); float r = length(a), an = atan(a.y, a.x);
      s += vec3(1.0, 0.85, 0.65) * exp(-r * 9.0) * (0.5 + 0.5 * pow(abs(sin(an * 7.0 + 0.6)), 14.0)) * 0.55;
      for (int i = 0; i < 6; i++) { float k = float(i), t = 0.55 + k * 0.34, w = 0.022 + 0.03 * fract(k * 0.618 + 0.2); vec2 q = (vUv - uSunP - dir * t * 2.0) * asp; s += mix(vec3(0.4, 0.8, 0.6), vec3(0.95, 0.5, 0.35), fract(k * 0.37)) * smoothstep(w, w * 0.8, length(q)) * 0.035; }
      float h = length(vUv * asp - uSunP * asp - dir * asp * 2.0); s += vec3(1.0 - smoothstep(0.0, 0.035, abs(h - 0.52)), 1.0 - smoothstep(0.0, 0.035, abs(h - 0.535)), 1.0 - smoothstep(0.0, 0.035, abs(h - 0.55))) * 0.035;
      return s * vVis;
    }
    void main(){
      vec3 c = textureLod(tIn, vUv, 0.0).rgb, a = textureLod(tIn, vUv + vec2(uTexel.x, 0.0), 0.0).rgb, b = textureLod(tIn, vUv - vec2(uTexel.x, 0.0), 0.0).rgb, d = textureLod(tIn, vUv + vec2(0.0, uTexel.y), 0.0).rgb, e = textureLod(tIn, vUv - vec2(0.0, uTexel.y), 0.0).rgb;
      vec3 mn = min(c, min(min(a, b), min(d, e))), mx = max(c, max(max(a, b), max(d, e))); c = clamp(c + (c * 4.0 - a - b - d - e) * 0.22, mn, mx); // netteté bornée
      c = dec(c); c = mix(c, textureLod(tBloom, vUv, 0.0).rgb, uBloom); c += textureLod(tRays, vUv, 0.0).rgb * uRays;
      c *= uExp; c += flare() * uSunC;
      c = aces(c * 1.55);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.16 - uNight * 0.14); c = mix(c, c * c * (3.0 - 2.0 * c), 0.22); c += (vec3(1.02, 1.0, 0.95) - 1.0) * l * uWarm + vec3(-0.006, 0.0, 0.012) * (1.0 - l) * (0.4 + uNight * 0.6);
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.42; c *= 1.0 - uFade;
      c = pow(max(c, 0.0), vec3(1.0 / 2.2)); c += (ign() - 0.5) * (0.012 * (1.0 - l) + 0.004);
      gl_FragColor = vec4(c, 1.0);
    }`, `uniform sampler2D tDepth; uniform vec2 uSunP; uniform float uSunOn, uAsp; varying vec2 vUv; flat varying float vVis;
    void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); float v = 0.0; if (uSunOn > 0.0) for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = 0.011 * sqrt(float(i) / 12.0); vec2 p = uSunP + vec2(cos(a) / uAsp, sin(a)) * r; if (p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0) v += step(0.999999, textureLod(tDepth, p, 0.0).x) / 12.0; } vVis = v * uSunOn; }`);

  const draw = (p, target) => { renderer.setRenderTarget(target); p.render(renderer); };
  const prevVP = new THREE.Matrix4(), vp = new THREE.Matrix4(), base = new THREE.Matrix4(), sp = new THREE.Vector3(); let flip = 0, frame = 0;
  function resize() {
    const w = Math.max(16, Math.round(S.out.x * S.scale)), h = Math.max(16, Math.round(S.out.y * S.scale)); S.low.set(w, h);
    R.scene.setSize(w, h); R.comp.setSize(w, h); R.ao.setSize(w >> 1, h >> 1); R.vol.setSize(w >> 1, h >> 1); comp.material.uniforms.uHalf.value.set(w >> 1, h >> 1); ao.material.uniforms.uTexel.value.set(1 / w, 1 / h);
  }
  return {
    state: S, targets: R,
    setSize(w, h) { S.out.set(w, h); for (const x of R.hist) x.setSize(w, h); R.bloom.forEach((x, i) => x.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); for (const x of R.rays) x.setSize(w >> 2, h >> 2); fin.material.uniforms.uTexel.value.set(1 / w, 1 / h); S.reset = true; resize(); },
    setScale(s) { S.scale = s; resize(); },
    render() {
      frame++; const seq = Math.min(64, Math.ceil(16 / (S.scale * S.scale))), k = frame % seq + 1, jx = halton(k, 2) - 0.5, jy = halton(k, 3) - 0.5, w = S.low.x, h = S.low.y, asp = S.out.x / S.out.y;
      uFrame.value = G.gFrame.value = frame % 64;
      camera.updateMatrixWorld(); base.copy(camera.projectionMatrix); vp.multiplyMatrices(base, camera.matrixWorldInverse);
      const tu = taa.material.uniforms, vu = vol.material.uniforms, fu = fin.material.uniforms;
      tu.uInvU.value.copy(vp).invert();
      camera.projectionMatrix.elements[8] -= 2 * jx / w; camera.projectionMatrix.elements[9] -= 2 * jy / h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      uProj.value.copy(camera.projectionMatrix); uProjInv.value.copy(camera.projectionMatrixInverse); uInv.value.copy(camera.matrixWorld).multiply(uProjInv.value); uCam.value.setFromMatrixPosition(camera.matrixWorld);
      renderer.setRenderTarget(R.scene); renderer.clear(); renderer.render(scene, camera);

      if (!low) draw(ao, R.ao); else if (S.reset) { renderer.setRenderTarget(R.ao); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.setClearColor(0, 1); }
      vu.tNear.value = sky.sun.shadow.map.depthTexture; vu.tFar.value = sky.far.shadow.map.depthTexture; vu.uNearM.value.copy(sky.sun.shadow.matrix); vu.uFarM.value.copy(sky.far.shadow.matrix);
      const st = sky.state, lowSun = 1 - THREE.MathUtils.smoothstep(sky.dir.y, 0.1, 0.6); vu.uFog.value = (0.00016 + 0.0001 * st.haze + st.rain * 0.0032) * S.fog; vu.uMist.value = (0.00045 + lowSun * 0.0012 + st.rain * 0.002) * S.shafts * Math.min(2, st.haze);
      draw(vol, R.vol);
      comp.material.uniforms.uNear.value = camera.near; comp.material.uniforms.uFar.value = camera.far; draw(comp, R.comp);

      tu.tHist.value = R.hist[flip].texture; tu.uLow.value.copy(S.low); tu.uOut.value.copy(S.out); tu.uJit.value.set(jx, jy); tu.uPrev.value.copy(prevVP); tu.uReset.value = S.reset ? 1 : 0;
      S.movers.forEach((o, i) => { const m = tu.uMove.value[i]; m.copy(o.matrixWorld).invert().premultiply(o.userData.prevWorld ?? o.matrixWorld); (o.userData.prevWorld ??= new THREE.Matrix4()).copy(o.matrixWorld); });
      flip = 1 - flip; draw(taa, R.hist[flip]); S.reset = false; const cur = R.hist[flip].texture;

      const du = down.material.uniforms, uu = up.material.uniforms;
      R.bloom.forEach((b, i) => { du.tIn.value = i ? R.bloom[i - 1].texture : cur; du.uFirst.value = i ? 0 : 1; du.uTexel.value.set(i ? 1 / R.bloom[i - 1].width : 1 / S.out.x, i ? 1 / R.bloom[i - 1].height : 1 / S.out.y); draw(down, b); });
      const auto = renderer.autoClear; renderer.autoClear = false;
      for (let i = R.bloom.length - 1; i > 0; i--) { uu.tIn.value = R.bloom[i].texture; uu.uTexel.value.set(1 / R.bloom[i].width, 1 / R.bloom[i].height); uu.uK.value = 1; draw(up, R.bloom[i - 1]); }
      renderer.autoClear = auto;

      sp.copy(sky.dir).multiplyScalar(1000).add(uCam.value).applyMatrix4(vp); const ahead = sky.dir.dot(camera.getWorldDirection(new THREE.Vector3())) > 0.1, day = 1 - THREE.MathUtils.smoothstep(sky.uniforms.uNight.value, 0, 0.6);
      const sx = sp.x * 0.5 + 0.5, sy = sp.y * 0.5 + 0.5, on = ahead && sx > -0.4 && sx < 1.4 && sy > -0.5 && sy < 1.6 ? 1 - st.rain : 0;
      if (on && !low) {
        for (const p of [mask, radial, fin]) p.material.uniforms.uSunP.value.set(sx, sy); mask.material.uniforms.uAsp.value = asp;
        draw(mask, R.rays[1]); radial.material.uniforms.tIn.value = R.rays[1].texture; radial.material.uniforms.uLen.value = 0.28; draw(radial, R.rays[0]); radial.material.uniforms.tIn.value = R.rays[0].texture; radial.material.uniforms.uLen.value = 0.75; draw(radial, R.rays[1]);
      }
      fu.tIn.value = cur; fu.uAsp.value = asp; fu.uSunOn.value = on * day; fu.uRays.value = on && !low ? 0.05 + lowSun * 0.09 : 0; fu.uExp.value = sky.exposure; fu.uNight.value = sky.uniforms.uNight.value; fu.uWarm.value = lowSun * day; fu.uFade.value = S.fade; fu.uBloom.value = 0.012 + sky.night * 0.012;
      fu.uSunC.value.copy(sky.uniforms.uSunT.value);
      draw(fin, null);
      camera.projectionMatrix.copy(base); camera.projectionMatrixInverse.copy(base).invert(); prevVP.copy(vp);
    },
  };
}
