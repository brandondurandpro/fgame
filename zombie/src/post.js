// Chaîne de rendu HDR : occlusion ambiante, poussière volumétrique, reconstruction temporelle, halo, étalonnage, blessures.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { G, SHARED } from './materials.js';
import { SUN, SUN_COLOR, MOOD } from './sky.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const NOISE = 'uniform float uFrame; float ign(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(uFrame, 64.0) * 5.588238, vec2(0.06711056, 0.00583715)))); }';
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const M4 = () => ({ value: new THREE.Matrix4() }), V2 = () => ({ value: new THREE.Vector2() }), T = () => ({ value: null });
const pass = (uniforms, fragmentShader, vertexShader = VS) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false }));
export const HALOS = 10;

export function createPipeline(renderer, scene, camera, sky, quality) {
  const low = quality === 'low', rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const R = { scene: rt({ depthBuffer: true }), ao: rt({ type: THREE.UnsignedByteType }), vol: rt(), comp: rt(), hist: [rt(), rt()], bloom: Array.from({ length: 6 }, () => rt()) };
  R.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
  const uFrame = { value: 0 }, tDepth = { value: R.scene.depthTexture }, uInv = M4(), uProj = M4(), uProjInv = M4(), uCam = { value: new THREE.Vector3() };
  const S = { scale: 1, out: new THREE.Vector2(), low: new THREE.Vector2(), reset: true, exposure: 1, cave: 0, hurt: 0, heal: 1, fade: 0, dust: 1, blur: 0, grey: 0,
    halos: Array.from({ length: HALOS }, () => ({ p: new THREE.Vector4(), c: new THREE.Vector3() })), beam: { on: 0, pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1), light: null } };

  const ao = pass({ uFrame, tDepth, uProj, uProjInv, uTexel: V2() }, `${NOISE}
    uniform sampler2D tDepth; uniform mat4 uProj, uProjInv; uniform vec2 uTexel; varying vec2 vUv;
    vec3 vp(vec2 uv){ vec2 sz = vec2(textureSize(tDepth, 0)); uv = (floor(uv * sz - 0.25) + 0.5) / sz; float d = textureLod(tDepth, uv, 0.0).x; vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    void main(){
      if (textureLod(tDepth, vUv, 0.0).x >= 0.999999) { gl_FragColor = vec4(1.0); return; }
      vec3 P = vp(vUv), a = vp(vUv + vec2(uTexel.x, 0.0)) - P, b = P - vp(vUv - vec2(uTexel.x, 0.0)), c = vp(vUv + vec2(0.0, uTexel.y)) - P, d = P - vp(vUv - vec2(0.0, uTexel.y));
      vec3 N = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d)); P += N * -P.z * 0.0015;
      float rad = clamp(-P.z * 0.09, 0.12, 1.5), rs = min(rad * uProj[1][1] / -P.z * 0.5, 0.25), n = ign(), occ = 0.0;
      for (int s = 0; s < 3; s++) {
        float an = (float(s) + n) * 1.0471976; vec2 dir = vec2(cos(an) * uProj[0][0] / uProj[1][1], sin(an));
        for (int k = -1; k <= 1; k += 2) { float h = 0.0; for (int i = 1; i <= 4; i++) { float t = (float(i) - fract(n * 7.0 + float(s) * 0.37)) / 4.0; vec3 v = vp(vUv + dir * float(k) * t * t * rs) - P; float l = length(v); h = max(h, (dot(N, v) / max(l, 1e-4) - 0.07) * smoothstep(rad * 1.6, rad * 0.3, l)); } occ += h; }
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - occ / 6.0 * 1.35, 0.0, 1.0)), 1.0);
    }`);

  // brume de poussière : soleil à travers les ombres, halos des lampes, faisceau de la lanterne
  const vol = pass({ ...G, uFrame, tDepth, uInv, uCam, tNear: T(), tFar: T(), tSpot: T(), uNearM: M4(), uFarM: M4(), uSpotM: M4(), tSky: { value: sky.eq.texture }, uFog: { value: 0.006 }, uMist: { value: 0.013 }, uSunCol: { value: SUN_COLOR.clone().multiplyScalar(MOOD.power) },
    uHaloP: { value: S.halos.map(h => h.p) }, uHaloC: { value: S.halos.map(h => h.c) }, uBeam: { value: 0 }, uBeamP: { value: S.beam.pos }, uBeamD: { value: S.beam.dir } }, `${NOISE} ${SHARED}
    uniform sampler2D tDepth, tSky; uniform sampler2DShadow tNear, tFar, tSpot; uniform mat4 uInv, uNearM, uFarM, uSpotM; uniform vec3 uCam, uSunCol, uBeamP, uBeamD; uniform float uFog, uMist, uBeam; uniform vec4 uHaloP[${HALOS}]; uniform vec3 uHaloC[${HALOS}]; varying vec2 vUv;
    float sunAt(vec3 w){
      vec3 c = (uNearM * vec4(w, 1.0)).xyz; if (all(lessThan(abs(c.xy - 0.5), vec2(0.49)))) return texture(tNear, c);
      c = (uFarM * vec4(w, 1.0)).xyz; return all(lessThan(abs(c.xy - 0.5), vec2(0.495))) && c.z < 1.0 ? texture(tFar, c) : 1.0;
    }
    float hg(float m, float g){ return 0.0796 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * m, 1.5); }
    float dens(vec3 w){ float a = textureLod(gNoise, w.xz * 0.021 + vec2(gTime * 0.007, w.y * 0.02), 0.0).r, b = textureLod(gNoise, w.xz * 0.083 + vec2(gTime * 0.021, w.y * 0.09), 0.0).g; return smoothstep(0.28, 0.75, a * 0.62 + b * 0.38) * 1.75; }
    void main(){
      float d = textureLod(tDepth, vUv, 0.0).x; vec4 p = uInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec3 rd = p.xyz / p.w - uCam; float t = length(rd); rd /= t;
      bool sky = d >= 0.999999; float n = ign(); vec3 col = vec3(0.0); float Tr = 1.0, out0 = 1.0 - gCave;
      if (!sky) {
        const float H = 26.0; float k = rd.y / H, od = uFog * exp(-max(uCam.y, 0.0) / H) * (abs(k * t) < 1e-3 ? t : (1.0 - exp(-k * t)) / k); od += 0.00032 * t; Tr = mix(exp(-min(od, 20.0)), exp(-t * 0.010), gCave);
        vec2 q = vec2(atan(rd.z, rd.x) * 0.15915494 + 0.5, 0.512); col = textureLod(tSky, q, 3.0).rgb * (1.0 - Tr) * 0.80 * out0;
      }
      if (out0 > 0.001) {
        float L = min(t, 95.0), s = 0.0; const int N = ${low ? 10 : 20}; float mu = dot(rd, gSunDir);
        for (int i = 0; i < N; i++) { float a = (float(i) + n) / float(N), x = L * a * a; vec3 w = uCam + rd * x; s += sunAt(w) * dens(w) * exp(-max(w.y, 0.0) / 9.0) * exp(-x * uMist * 0.7) * 2.0 * a; }
        col += uSunCol * (hg(mu, 0.68) * 0.75 + hg(mu, 0.15) * 0.30) * s / float(N) * L * uMist * out0;
      }
      float thick = mix(uMist * 0.45, 0.0052, gCave);
      for (int i = 0; i < ${HALOS}; i++) { if (uHaloC[i].r <= 0.0) continue; vec3 q = uCam - uHaloP[i].xyz; float b = dot(q, rd), c = 1.0 / sqrt(max(dot(q, q) - b * b, 0.006)); col += uHaloC[i] * c * (atan((t + b) * c) - atan(b * c)) * thick * 0.085; }
      if (uBeam > 0.0) {
        float L = min(t, 16.0); vec3 s = vec3(0.0); const int N = ${low ? 7 : 12};
        for (int i = 0; i < N; i++) { float a = (float(i) + n) / float(N), x = 0.15 + L * a * a; vec3 w = uCam + rd * x, e = w - uBeamP; float l2 = dot(e, e), c = dot(e, uBeamD) / sqrt(l2), m = smoothstep(0.80, 0.93, c); if (m <= 0.0) continue; vec4 sc = uSpotM * vec4(w, 1.0); sc.xyz /= sc.w; float dn = 0.45 + textureLod(gNoise, w.xz * 0.35 + vec2(gTime * 0.02, w.y * 0.3), 0.0).r * textureLod(gNoise, w.zy * 0.9 + gTime * 0.013, 0.0).g * 2.4; s += vec3(1.0, 0.66, 0.34) * m * dn * texture(tSpot, sc.xyz - vec3(0.0, 0.0, 0.0008)) / (l2 + 0.35) * 2.0 * a; }
        col += s / float(N) * L * uBeam * thick * hg(dot(rd, uBeamD), 0.35);
      }
      gl_FragColor = vec4(min(col, vec3(60.0)), Tr);
    }`);

  const comp = pass({ tDepth, tColor: { value: R.scene.texture }, tAO: { value: R.ao.texture }, tVol: { value: R.vol.texture }, uHalf: V2(), uNear: { value: 0.1 }, uFar: { value: 9000 } }, `
    uniform sampler2D tColor, tAO, tVol, tDepth; uniform vec2 uHalf; uniform float uNear, uFar; varying vec2 vUv;
    float lin(vec2 uv){ float d = textureLod(tDepth, uv, 0.0).x; return uNear * uFar / (uFar - d * (uFar - uNear)); }
    void main(){
      vec4 c = textureLod(tColor, vUv, 0.0); float z = lin(vUv), W = 0.0, A = 0.0; vec4 v = vec4(0.0); vec2 b = (floor(vUv * uHalf - 0.5) + 0.5) / uHalf, f = fract(vUv * uHalf - 0.5);
      for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1), uv = b + o / uHalf; float w = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) * (exp(-abs(lin(uv) - z) / (0.03 * z + 0.02)) + 1e-4); W += w; A += textureLod(tAO, uv, 0.0).r * w; v += textureLod(tVol, uv, 0.0) * w; }
      A /= W; v /= W; float l = dot(c.rgb, vec3(0.3, 0.6, 0.1)); A = mix(A, 1.0, smoothstep(3.0, 9.0, l)); A = mix(A, 1.0, smoothstep(120.0, 300.0, z));
      vec3 al = clamp(c.rgb * 0.6, 0.0, 0.8); vec3 ao = max(vec3(A), ((A * (2.04 * al - 0.33) - (4.8 * al - 0.64)) * A + (2.76 * al + 0.69)) * A);
      gl_FragColor = vec4(min(c.rgb * ao * v.a + v.rgb, vec3(300.0)), c.a);
    }`);

  const taa = pass({ tDepth, tCur: { value: R.comp.texture }, tHist: T(), uLow: V2(), uOut: V2(), uJit: V2(), uInvU: M4(), uPrev: M4(), uReset: { value: 1 } }, `
    uniform sampler2D tCur, tDepth, tHist; uniform vec2 uLow, uOut, uJit; uniform mat4 uInvU, uPrev; uniform float uReset; varying vec2 vUv;
    vec3 enc(vec3 c){ c = c / (1.0 + max(c.r, max(c.g, c.b))); return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
    vec3 rgb(vec3 y){ return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
    vec3 ycc(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
    vec3 hist(vec2 uv){
      vec2 p = uv * uOut, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w = w1 + w2;
      vec2 m = (c + w2 / w) / uOut, a = (c - 1.0) / uOut, b = (c + 2.0) / uOut; float s0 = w.x * w0.y, s1 = w0.x * w.y, s2 = w.x * w.y, s3 = w3.x * w.y, s4 = w.x * w3.y;
      return max((textureLod(tHist, vec2(m.x, a.y), 0.0).rgb * s0 + textureLod(tHist, vec2(a.x, m.y), 0.0).rgb * s1 + textureLod(tHist, m, 0.0).rgb * s2 + textureLod(tHist, vec2(b.x, m.y), 0.0).rgb * s3 + textureLod(tHist, vec2(m.x, b.y), 0.0).rgb * s4) / (s0 + s1 + s2 + s3 + s4), 0.0);
    }
    void main(){
      vec2 p = vUv * uLow + uJit; ivec2 c = ivec2(floor(p)), mx = ivec2(uLow) - 1, best = c; float W = 0.0, near = 2.0, wc = 0.0, tag = 1.0; vec3 s = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        ivec2 q = clamp(c + ivec2(i, j), ivec2(0), mx); vec4 raw = texelFetch(tCur, q, 0); vec3 v = enc(raw.rgb); vec2 o = vec2(q) + 0.5 - p; float w = exp(-2.3 * dot(o, o)); s += v * w; W += w; wc = max(wc, w); m1 += v; m2 += v * v; tag = min(tag, raw.a);
        float d = texelFetch(tDepth, q, 0).x; if (d < near) { near = d; best = q; }
      }
      s /= W; m1 /= 9.0; vec3 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
      vec2 uv = (vec2(best) + 0.5 - uJit) / uLow; vec2 hv = vUv; float hands = step(tag, 0.2), body = (1.0 - hands) * step(tag, 0.8);
      if (hands < 0.5) { vec4 w = uInvU * vec4(uv * 2.0 - 1.0, near * 2.0 - 1.0, 1.0); vec4 q = uPrev * (w / w.w); hv = vUv - (uv - (q.xy / q.w * 0.5 + 0.5)); }
      float speed = length((hv - vUv) * uOut);
      if (uReset > 0.5 || any(lessThan(hv, vec2(0.0))) || any(greaterThan(hv, vec2(1.0)))) { gl_FragColor = vec4(rgb(s), 1.0); return; }
      vec3 h = ycc(hist(hv)), e = sd * mix(mix(1.35, 0.95, clamp(speed / 30.0, 0.0, 1.0)), 0.85, max(hands, body)) + 0.002, dl = h - m1; float k = max(1.0, max(abs(dl.x) / e.x, max(abs(dl.y) / e.y, abs(dl.z) / e.z))); h = m1 + dl / k;
      float a = mix(0.04, 0.12, wc) + min(speed * 0.004, 0.08) + body * 0.10 + hands * 0.14;
      gl_FragColor = vec4(max(rgb(mix(h, s, min(a, 0.5))), 0.0), 1.0);
    }`);

  const DEC = 'vec3 dec(vec3 c){ return min(c / max(1.0 - max(c.r, max(c.g, c.b)), 0.004), vec3(120.0)); }';
  const down = pass({ tIn: T(), uTexel: V2(), uFirst: { value: 0 } }, `uniform sampler2D tIn; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv; ${DEC}
    vec3 g(float x, float y){ vec3 c = textureLod(tIn, vUv + vec2(x, y) * uTexel, 0.0).rgb; return uFirst > 0.5 ? dec(c) : c; }
    vec3 box(vec3 a, vec3 b, vec3 c, vec3 d){ vec3 s = (a + b + c + d) * 0.25; return uFirst > 0.5 ? s / (1.0 + max(s.r, max(s.g, s.b)) * 0.10) : s; }
    void main(){ vec3 a = g(-2., 2.), b = g(0., 2.), c = g(2., 2.), d = g(-2., 0.), e = g(0., 0.), f = g(2., 0.), h = g(-2., -2.), i = g(0., -2.), j = g(2., -2.);
      gl_FragColor = vec4(box(g(-1., 1.), g(1., 1.), g(-1., -1.), g(1., -1.)) * 0.5 + (box(a, b, d, e) + box(b, c, e, f) + box(d, e, h, i) + box(e, f, i, j)) * 0.125, 1.0); }`);
  const up = pass({ tIn: T(), uTexel: V2() }, `uniform sampler2D tIn; uniform vec2 uTexel; varying vec2 vUv;
    void main(){ vec3 s = vec3(0.0); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += textureLod(tIn, vUv + vec2(i, j) * uTexel, 0.0).rgb * float((2 - abs(i)) * (2 - abs(j))); gl_FragColor = vec4(s / 16.0, 1.0); }`);
  Object.assign(up.material, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });

  const fin = pass({ tIn: T(), tBloom: { value: R.bloom[0].texture }, gNoise: G.gNoise, uTexel: V2(), uExp: { value: 1 }, uBloom: { value: 0.05 }, uFrame, uAsp: { value: 1 }, uHurt: { value: 0 }, uLife: { value: 1 }, uFade: { value: 0 }, uCave: { value: 0 }, uBlur: { value: 0 }, uGrey: { value: 0 }, uCool: { value: MOOD.night ? 1 : 0 }, uTime: G.gTime }, `${NOISE}
    uniform sampler2D tIn, tBloom, gNoise; uniform vec2 uTexel; uniform float uExp, uCool, uBloom, uAsp, uHurt, uLife, uFade, uCave, uBlur, uGrey, uTime; varying vec2 vUv; ${DEC}
    vec3 aces(vec3 v){ v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v; v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0); }
    void main(){
      vec2 q = vUv - 0.5; float r2 = dot(q, q); vec2 ca = q * r2 * (0.006 + uHurt * 0.03);
      vec3 c = textureLod(tIn, vUv, 0.0).rgb, a = textureLod(tIn, vUv + vec2(uTexel.x, 0.0), 0.0).rgb, b = textureLod(tIn, vUv - vec2(uTexel.x, 0.0), 0.0).rgb, d = textureLod(tIn, vUv + vec2(0.0, uTexel.y), 0.0).rgb, e = textureLod(tIn, vUv - vec2(0.0, uTexel.y), 0.0).rgb;
      vec3 mn = min(c, min(min(a, b), min(d, e))), mx = max(c, max(max(a, b), max(d, e))); c = clamp(c + (c * 4.0 - a - b - d - e) * 0.24, mn, mx);
      c.r = mix(c.r, textureLod(tIn, vUv + ca, 0.0).r, 0.8); c.b = mix(c.b, textureLod(tIn, vUv - ca, 0.0).b, 0.8);
      if (uBlur > 0.0) { vec3 s = c; for (int i = 1; i < 8; i++) s += textureLod(tIn, vUv - q * float(i) * 0.011 * uBlur, 0.0).rgb; c = s / 8.0; }
      c = dec(c); c = mix(c, textureLod(tBloom, vUv, 0.0).rgb, uBloom); c *= uExp;
      c = aces(c * 1.5); float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // étalonnage : ombres froides et sales, hautes lumières cuivrées, couleurs retenues
      c = mix(vec3(l), c, mix(0.86, 0.80, uCave) * (1.0 - 0.75 * uGrey) * mix(0.35, 1.0, smoothstep(0.0, 0.45, uLife))); c = mix(c, c * c * (3.0 - 2.0 * c), 0.30); c *= mix(vec3(0.93, 1.0, 1.05), mix(vec3(1.05, 1.0, 0.92), vec3(1.01, 1.0, 0.985), uCool), smoothstep(0.05, 0.6, l)); c += vec3(0.004, 0.005, 0.008) * (1.0 - l);
      c *= 1.0 - r2 * mix(0.75, 1.05, uCave);
      // voile de sang : veines depuis les bords, battement de cœur quand la vie est basse
      float lowL = 1.0 - smoothstep(0.0, 0.5, uLife), beat = pow(0.5 + 0.5 * sin(uTime * 6.6), 6.0), nz = textureLod(gNoise, vUv * vec2(uAsp, 1.0) * 0.55, 0.0).r, vn = 1.0 - abs(textureLod(gNoise, vUv * vec2(uAsp, 1.0) * 1.3, 0.0).g * 2.0 - 1.0), edge = smoothstep(0.10, 0.42, r2 + (nz - 0.5) * 0.22 + smoothstep(0.86, 1.0, vn) * 0.05);
      float bl = clamp(edge * (lowL * (0.62 + 0.25 * beat) + uHurt * 0.75), 0.0, 1.0); c = mix(c, vec3(0.20, 0.008, 0.004) * (0.35 + l), bl); c *= 1.0 - uFade;
      c = pow(max(c, 0.0), vec3(1.0 / 2.2)); c += (ign() - 0.5) * (0.034 * (1.0 - l) + 0.006);
      gl_FragColor = vec4(c, 1.0);
    }`);

  const draw = (p, target) => { renderer.setRenderTarget(target); p.render(renderer); };
  const prevVP = new THREE.Matrix4(), vp = new THREE.Matrix4(), base = new THREE.Matrix4(); let flip = 0, frame = 0;
  function resize() {
    const w = Math.max(16, Math.round(S.out.x * S.scale)), h = Math.max(16, Math.round(S.out.y * S.scale)); S.low.set(w, h);
    R.scene.setSize(w, h); R.comp.setSize(w, h); R.ao.setSize(w >> 1, h >> 1); R.vol.setSize(w >> 1, h >> 1); comp.material.uniforms.uHalf.value.set(w >> 1, h >> 1); ao.material.uniforms.uTexel.value.set(1 / w, 1 / h);
  }
  return {
    state: S, targets: R, passes: { ao, vol, comp, taa, down, up, fin },
    setSize(w, h) { S.out.set(w, h); for (const x of R.hist) x.setSize(w, h); R.bloom.forEach((x, i) => x.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); fin.material.uniforms.uTexel.value.set(1 / w, 1 / h); S.reset = true; resize(); },
    setScale(s) { S.scale = s; resize(); },
    render() {
      frame++; const seq = Math.min(64, Math.ceil(16 / (S.scale * S.scale))), k = frame % seq + 1, jx = halton(k, 2) - 0.5, jy = halton(k, 3) - 0.5, w = S.low.x, h = S.low.y;
      uFrame.value = G.gFrame.value = frame % 64; G.gCave.value = S.cave;
      camera.updateMatrixWorld(); base.copy(camera.projectionMatrix); vp.multiplyMatrices(base, camera.matrixWorldInverse);
      const tu = taa.material.uniforms, vu = vol.material.uniforms, fu = fin.material.uniforms; tu.uInvU.value.copy(vp).invert();
      camera.projectionMatrix.elements[8] -= 2 * jx / w; camera.projectionMatrix.elements[9] -= 2 * jy / h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      uProj.value.copy(camera.projectionMatrix); uProjInv.value.copy(camera.projectionMatrixInverse); uInv.value.copy(camera.matrixWorld).multiply(uProjInv.value); uCam.value.setFromMatrixPosition(camera.matrixWorld);
      renderer.setRenderTarget(R.scene); renderer.clear(); renderer.render(scene, camera);
      if (!low) draw(ao, R.ao); else if (S.reset) { renderer.setRenderTarget(R.ao); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.setClearColor(0, 1); }
      const sp = S.beam.light; vu.tNear.value = sky.sun.shadow.map.depthTexture; vu.tFar.value = sky.far.shadow.map.depthTexture; vu.uNearM.value.copy(sky.sun.shadow.matrix); vu.uFarM.value.copy(sky.far.shadow.matrix); vu.tSpot.value = sp.shadow.map.depthTexture; vu.uSpotM.value.copy(sp.shadow.matrix); vu.uBeam.value = S.beam.on;
      vu.uFog.value = 0.0040 * S.dust; vu.uMist.value = 0.0072 * S.dust; draw(vol, R.vol);
      comp.material.uniforms.uNear.value = camera.near; comp.material.uniforms.uFar.value = camera.far; draw(comp, R.comp);
      tu.tHist.value = R.hist[flip].texture; tu.uLow.value.copy(S.low); tu.uOut.value.copy(S.out); tu.uJit.value.set(jx, jy); tu.uPrev.value.copy(prevVP); tu.uReset.value = S.reset ? 1 : 0;
      flip = 1 - flip; draw(taa, R.hist[flip]); S.reset = false; const cur = R.hist[flip].texture;
      const du = down.material.uniforms, uu = up.material.uniforms;
      R.bloom.forEach((b, i) => { du.tIn.value = i ? R.bloom[i - 1].texture : cur; du.uFirst.value = i ? 0 : 1; du.uTexel.value.set(i ? 1 / R.bloom[i - 1].width : 1 / S.out.x, i ? 1 / R.bloom[i - 1].height : 1 / S.out.y); draw(down, b); });
      const auto = renderer.autoClear; renderer.autoClear = false;
      for (let i = R.bloom.length - 1; i > 0; i--) { uu.tIn.value = R.bloom[i].texture; uu.uTexel.value.set(1 / R.bloom[i].width, 1 / R.bloom[i].height); draw(up, R.bloom[i - 1]); }
      renderer.autoClear = auto;
      fu.tIn.value = cur; fu.uAsp.value = S.out.x / S.out.y; fu.uExp.value = S.exposure; fu.uHurt.value = S.hurt; fu.uLife.value = S.heal; fu.uFade.value = S.fade; fu.uCave.value = S.cave; fu.uBlur.value = S.blur; fu.uGrey.value = S.grey; fu.uBloom.value = 0.022 + S.cave * 0.012;
      draw(fin, null);
      camera.projectionMatrix.copy(base); camera.projectionMatrixInverse.copy(base).invert(); prevVP.copy(vp);
    },
  };
}
