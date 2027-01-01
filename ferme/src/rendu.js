// Chaîne de rendu HDR : reflets des flaques, occlusion ambiante, brume et rais de soleil, reconstruction temporelle, halo, exposition automatique, étalonnage.
// Adaptée de zombie/src/post.js.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { G } from './matieres.js';
import { EAU } from './relief.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const NOISE = 'uniform float uFrame; float ign(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(uFrame, 64.0) * 5.588238, vec2(0.06711056, 0.00583715)))); }';
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const M4 = () => ({ value: new THREE.Matrix4() }), V2 = () => ({ value: new THREE.Vector2() }), T = () => ({ value: null });
const pass = (uniforms, fragmentShader, vertexShader = VS) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false }));
export const HALOS = 8;
const BRUIT = 'uniform sampler2D gBruit; uniform float gTemps;';

export function creerRendu(renderer, scene, camera, { soleil, phares, horizon, sol, qualite, refleter }) {
  const low = qualite === 'low', miroir = !low, rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const R = { scene: rt({ depthBuffer: true }), ao: rt({ type: THREE.UnsignedByteType }), vol: rt(), comp: rt(), hist: [rt(), rt()], bloom: Array.from({ length: 6 }, () => rt()), expo: [rt({ type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), rt({ type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })], reflet: miroir ? rt({ depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) : null }; for (const x of R.expo) x.setSize(1, 1);
  R.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
  const uFrame = { value: 0 }, tDepth = { value: R.scene.depthTexture }, uInv = M4(), uProj = M4(), uProjInv = M4(), uCam = { value: new THREE.Vector3() };
  const S = { scale: 1, out: new THREE.Vector2(), low: new THREE.Vector2(), reset: true, gain: 1, fondu: 0, brume: 1, voile: 0, sous: 0, dedans: 0, eau: EAU, dt: 1 / 60, flou: 0,
    halos: Array.from({ length: HALOS }, () => ({ p: new THREE.Vector4(), c: new THREE.Vector3() })), phares: 0, ombreTorche: false, phP: new THREE.Vector3(), phD: new THREE.Vector3(0, 0, 1), torche: { on: 0, pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, -1) },
    corps: [{ m: new THREE.Matrix4(), avant: new THREE.Matrix4() }, { m: new THREE.Matrix4(), avant: new THREE.Matrix4() }] };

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

  // brume : air bleuté du lointain, soleil à travers les ombres (cour, fenêtres), halos des lampes, faisceaux des phares et de la torche
  const vol = pass({ uFrame, tDepth, uInv, uCam, gBruit: G.gBruit, gTemps: G.gTemps, tSun: T(), tSpot: T(), uSunM: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, uSunZ: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uAxe: { value: new THREE.Vector3() }, uSpotM: M4(), tHorizon: { value: horizon }, uSunDir: { value: soleil.position.clone().normalize() }, uSunCol: { value: soleil.color.clone().multiplyScalar(soleil.intensity) }, uSous: { value: 0 }, uBrume: { value: 1 }, uVoile: { value: 0 },
    uHaloP: { value: S.halos.map(h => h.p) }, uHaloC: { value: S.halos.map(h => h.c) }, uPhares: { value: 0 }, uOt: { value: 0 }, uPhP: { value: S.phP }, uPhD: { value: S.phD }, uPhX: { value: new THREE.Vector3() }, uTorche: { value: 0 }, uToP: { value: S.torche.pos }, uToD: { value: S.torche.dir } }, `${NOISE} ${BRUIT}
    uniform sampler2D tDepth, tHorizon; uniform sampler2DShadow tSun, tSpot; uniform mat4 uInv, uSunM[2], uSpotM; uniform vec4 uSunZ[2]; uniform vec3 uCam, uAxe, uSunDir, uSunCol, uPhP, uPhD, uPhX, uToP, uToD; uniform float uSous, uBrume, uVoile, uPhares, uTorche, uOt; uniform vec4 uHaloP[${HALOS}]; uniform vec3 uHaloC[${HALOS}]; varying vec2 vUv;
    float soleil(vec3 w){ float z = dot(w - uCam, uAxe); if (w.y < -0.3 || z > uSunZ[1].y) return w.y < -0.3 ? 0.0 : 1.0; vec3 c = (z < uSunZ[0].z ? uSunM[0] * vec4(w, 1.0) : uSunM[1] * vec4(w, 1.0)).xyz; return texture(tSun, c - vec3(0.0, 0.0, 0.0006)); }
    float hg(float m, float g){ return 0.0796 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * m, 1.5); }
    float dens(vec3 w){ float a = textureLod(gBruit, w.xz * 0.021 + vec2(gTemps * 0.006, w.y * 0.02), 0.0).r, b = textureLod(gBruit, w.xz * 0.083 + vec2(gTemps * 0.017, w.y * 0.09), 0.0).g; return 0.35 + smoothstep(0.28, 0.75, a * 0.62 + b * 0.38) * 1.3; }
    void main(){
      float d = textureLod(tDepth, vUv, 0.0).x; vec4 p = uInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec3 rd = p.xyz / p.w - uCam; float t = length(rd); rd /= t;
      bool ciel = d >= 0.999999; float n = ign(), mu = dot(rd, uSunDir), dehors = 1.0 - uSous; vec3 col = vec3(0.0); float Tr = 1.0;
      vec3 hz = textureLod(tHorizon, vec2(atan(rd.z, rd.x) * 0.15915494 + 0.5, 0.5), 0.0).rgb;
      vec3 gris = vec3(0.50, 0.50, 0.485) * (0.80 + 0.35 * smoothstep(-0.1, 0.9, rd.y) + 0.10 * smoothstep(0.0, 1.0, mu)); if (uVoile > 0.0 && ciel) { vec2 np = rd.xz / (max(rd.y, 0.0) + 0.16) * 0.10; float a = textureLod(gBruit, np + gTemps * 0.0004, 0.0).r, b = textureLod(gBruit, np * 2.7 + gTemps * 0.0007, 0.0).g; gris *= 0.80 + 0.42 * smoothstep(0.25, 0.75, a * 0.65 + b * 0.35); }
      if (!ciel) {
        const float H = 55.0; float k = rd.y / H, od = 0.0009 * uBrume * exp(-max(uCam.y, 0.0) / H) * (abs(k * t) < 1e-3 ? t : (1.0 - exp(-k * t)) / k); od += 0.00030 * t + uVoile * 0.0019 * max(t - 25.0, 0.0) * exp(-max(uCam.y + rd.y * t * 0.5, 0.0) / 150.0); Tr = mix(exp(-min(od, 20.0)), exp(-t * 0.012), uSous);
        col = mix(hz * mix(vec3(0.52, 0.66, 0.90), vec3(1.0, 0.90, 0.76), smoothstep(0.2, 1.0, mu)) * 0.80, gris, uVoile) * (1.0 - Tr) * dehors;
      } else { float v = exp(-max(rd.y, 0.0) * 13.0) * 0.55; Tr = 1.0 - v; col = hz * mix(vec3(0.78, 0.86, 0.96), vec3(1.0, 0.94, 0.84), smoothstep(0.2, 1.0, mu)) * v * dehors; col = mix(col, gris, uVoile); Tr *= 1.0 - uVoile; }
      if (dehors > 0.001) {
        float L = min(t, 70.0), s = 0.0; const int N = ${low ? 10 : 20};
        for (int i = 0; i < N; i++) { float a = (float(i) + n) / float(N), x = L * a * a; vec3 w = uCam + rd * x; s += soleil(w) * dens(w) * exp(-max(w.y, 0.0) / 7.0) * exp(-x * 0.008) * 2.0 * a; }
        col += uSunCol * (hg(mu, 0.66) * 0.8 + hg(mu, 0.12) * 0.16) * s / float(N) * L * 0.0026 * uBrume * dehors * (1.0 - 0.9 * uVoile);
      }
      float ep = mix(0.0010, 0.0012, uSous);
      for (int i = 0; i < ${HALOS}; i++) { if (uHaloC[i].r <= 0.0) continue; vec3 q = uCam - uHaloP[i].xyz; float b = dot(q, rd), c = 1.0 / sqrt(max(dot(q, q) - b * b, 0.006)); col += uHaloC[i] * c * (atan((t + b) * c) - atan(b * c)) * ep; }
      if (uPhares + uTorche > 0.0) {
        float L = min(t, 26.0); vec3 s = vec3(0.0); const int N = ${low ? 8 : 14};
        for (int i = 0; i < N; i++) { float a = (float(i) + n) / float(N), x = 0.10 + L * a * a; vec3 w = uCam + rd * x; float dn = 0.35 + textureLod(gBruit, w.xz * 0.35 + vec2(gTemps * 0.02, w.y * 0.3), 0.0).r * textureLod(gBruit, w.zy * 0.9 + gTemps * 0.013, 0.0).g * 2.6;
          vec4 sc = uSpotM * vec4(w, 1.0); sc.xyz /= sc.w; float om = sc.w > 0.0 ? texture(tSpot, sc.xyz - vec3(0.0, 0.0, 0.0008)) : 0.0;
          if (uPhares > 0.0) { float sh = mix(om, 1.0, uOt); for (int k = -1; k <= 1; k += 2) { vec3 e = w - uPhP - uPhX * float(k); float l2 = dot(e, e), c = dot(e, uPhD) / sqrt(l2); s += vec3(1.0, 0.80, 0.52) * uPhares * smoothstep(0.88, 0.985, c) * sh * dn / (l2 + 0.25) * 2.0 * a; } }
          if (uTorche > 0.0) { vec3 e = w - uToP; float l2 = dot(e, e), c = dot(e, uToD) / sqrt(l2); s += vec3(1.0, 0.90, 0.72) * uTorche * smoothstep(0.90, 0.985, c) * mix(1.0, om, uOt) * dn / (l2 + 0.4) * 2.0 * a; } }
        col += s / float(N) * L * ep * 2.2;
      }
      gl_FragColor = vec4(min(col, vec3(60.0)), Tr);
    }`);

  const comp = pass({ tDepth, tColor: { value: R.scene.texture }, tAO: { value: R.ao.texture }, tVol: { value: R.vol.texture }, uHalf: V2(), uNear: { value: 0.1 }, uFar: { value: 9000 } }, `
    uniform sampler2D tColor, tAO, tVol, tDepth; uniform vec2 uHalf; uniform float uNear, uFar; varying vec2 vUv;
    float lin(vec2 uv){ float d = textureLod(tDepth, uv, 0.0).x; return uNear * uFar / (uFar - d * (uFar - uNear)); }
    void main(){
      vec4 c = textureLod(tColor, vUv, 0.0); float z = lin(vUv), W = 0.0, A = 0.0; vec4 v = vec4(0.0); vec2 b = (floor(vUv * uHalf - 0.5) + 0.5) / uHalf, f = fract(vUv * uHalf - 0.5);
      for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1), uv = b + o / uHalf; float w = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) * (exp(-abs(lin(uv) - z) / (0.03 * z + 0.02)) + 1e-4); W += w; A += textureLod(tAO, uv, 0.0).r * w; v += textureLod(tVol, uv, 0.0) * w; }
      A /= W; v /= W; float l = dot(c.rgb, vec3(0.3, 0.6, 0.1)); A = mix(A, 1.0, smoothstep(3.0, 9.0, l)); A = mix(A, 1.0, smoothstep(90.0, 220.0, z));
      vec3 al = clamp(c.rgb * 0.6, 0.0, 0.8); vec3 ao = max(vec3(A), ((A * (2.04 * al - 0.33) - (4.8 * al - 0.64)) * A + (2.76 * al + 0.69)) * A);
      gl_FragColor = vec4(min(c.rgb * ao * v.a + v.rgb, vec3(300.0)), c.a);
    }`);

  const taa = pass({ tDepth, tCur: { value: R.comp.texture }, tHist: T(), uLow: V2(), uOut: V2(), uJit: V2(), uInvU: M4(), uPrev: M4(), uPrevCorps: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, uReset: { value: 1 } }, `
    uniform sampler2D tCur, tDepth, tHist; uniform vec2 uLow, uOut, uJit; uniform mat4 uInvU, uPrev, uPrevCorps[2]; uniform float uReset; varying vec2 vUv;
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
      vec2 uv = (vec2(best) + 0.5 - uJit) / uLow; vec2 hv = vUv; float cam = step(tag, 0.45), body = (1.0 - cam) * step(tag, 0.8), vif = step(0.8, tag) * step(tag, 0.95);
      { vec4 w = uInvU * vec4(uv * 2.0 - 1.0, near * 2.0 - 1.0, 1.0); w /= w.w; vec4 q = cam > 0.5 ? uPrevCorps[0] * w : body > 0.5 ? uPrevCorps[1] * w : uPrev * w; hv = vUv - (uv - (q.xy / q.w * 0.5 + 0.5)); }
      float speed = length((hv - vUv) * uOut);
      if (uReset > 0.5 || any(lessThan(hv, vec2(0.0))) || any(greaterThan(hv, vec2(1.0)))) { gl_FragColor = vec4(rgb(s), 1.0); return; }
      vec3 h = ycc(hist(hv)), e = sd * mix(mix(1.35, 0.95, clamp(speed / 30.0, 0.0, 1.0)), 0.85, max(body, vif)) + 0.002, dl = h - m1; float k = max(1.0, max(abs(dl.x) / e.x, max(abs(dl.y) / e.y, abs(dl.z) / e.z))); h = m1 + dl / k;
      float a = mix(0.04, 0.12, wc) + min(speed * 0.004, 0.08) + body * 0.10 + vif * 0.14 + cam * 0.02;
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

  // exposition : luminance moyenne de l'image, suivie en douceur
  const expo = pass({ tIn: { value: R.bloom[5].texture }, tAvant: T(), uPas: { value: 1 }, uSous: { value: 0 }, uDedans: { value: 0 } }, `uniform sampler2D tIn, tAvant; uniform float uPas, uSous, uDedans; void main(){ float s = 0.0, w = 0.0; for (int j = 0; j < 8; j++) for (int i = 0; i < 12; i++) { vec2 u = (vec2(i, j) + 0.5) / vec2(12.0, 8.0); float k = exp(-dot(u - 0.5, u - 0.5) * 3.0); vec3 c = textureLod(tIn, u, 0.0).rgb; s += log(dot(c, vec3(0.3, 0.6, 0.1)) + 0.004) * k; w += k; } float L = exp(s / w), v = clamp(0.92 * pow(0.34 / L, 0.62), 0.62, mix(3.4, 6.0, uSous)) * mix(1.0, 1.28, uDedans); float a = texelFetch(tAvant, ivec2(0), 0).r; gl_FragColor = vec4(uPas > 0.999 ? v : mix(a, v, uPas * (v < a ? 1.6 : 1.0)), L, 0.0, 1.0); }`);

  const fin = pass({ tIn: T(), tBloom: { value: R.bloom[0].texture }, tExpo: T(), uTexel: V2(), uGain: { value: 1 }, uFrame, uFondu: { value: 0 }, uSous: { value: 0 }, uDedans: { value: 0 }, uFlou: { value: 0 } }, `${NOISE}
    uniform sampler2D tIn, tBloom, tExpo; uniform vec2 uTexel; uniform float uGain, uFondu, uSous, uFlou, uDedans; varying vec2 vUv; ${DEC}
    vec3 aces(vec3 v){ v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v; v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0); }
    void main(){
      vec2 q = vUv - 0.5; float r2 = dot(q, q); vec2 ca = q * r2 * 0.005;
      vec3 c = textureLod(tIn, vUv, 0.0).rgb, a = textureLod(tIn, vUv + vec2(uTexel.x, 0.0), 0.0).rgb, b = textureLod(tIn, vUv - vec2(uTexel.x, 0.0), 0.0).rgb, d = textureLod(tIn, vUv + vec2(0.0, uTexel.y), 0.0).rgb, e = textureLod(tIn, vUv - vec2(0.0, uTexel.y), 0.0).rgb;
      vec3 mn = min(c, min(min(a, b), min(d, e))), mx = max(c, max(max(a, b), max(d, e))); c = clamp(c + (c * 4.0 - a - b - d - e) * 0.24, mn, mx);
      c.r = mix(c.r, textureLod(tIn, vUv + ca, 0.0).r, 0.8); c.b = mix(c.b, textureLod(tIn, vUv - ca, 0.0).b, 0.8);
      if (uFlou > 0.0) { vec3 s = c; for (int i = 1; i < 8; i++) s += textureLod(tIn, vUv - q * float(i) * 0.011 * uFlou, 0.0).rgb; c = s / 8.0; }
      c = dec(c); c = mix(c, textureLod(tBloom, vUv, 0.0).rgb, 0.035); c *= uGain * texelFetch(tExpo, ivec2(0), 0).r * mix(vec3(1.0), vec3(0.86, 1.02, 1.34), uDedans); // l'œil s'habitue aux ampoules
      c = aces(c * 1.5); float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // étalonnage : ombres légèrement froides, hautes lumières de miel, couleurs retenues
      c = mix(vec3(l), c, 0.96); c = mix(c, c * c * (3.0 - 2.0 * c), 0.50); c *= mix(vec3(0.95, 1.0, 1.03), vec3(1.03, 1.0, 0.95), smoothstep(0.05, 0.6, l)); c += vec3(0.002, 0.0025, 0.0035) * (1.0 - l);
      c *= 1.0 - r2 * mix(0.50, 0.75, uSous); c *= 1.0 - uFondu;
      c = pow(max(c, 0.0), vec3(1.0 / 2.2)); c += (ign() - 0.5) * (0.028 * (1.0 - l) + 0.006);
      gl_FragColor = vec4(c, 1.0);
    }`);

  const draw = (p, target) => { renderer.setRenderTarget(target); p.render(renderer); };
  const prevVP = new THREE.Matrix4(), vp = new THREE.Matrix4(), base = new THREE.Matrix4(), tmp = new THREE.Matrix4(); let flip = 0, ex = 0, frame = 0, vuReflet = false;
  function resize() {
    const w = Math.max(16, Math.round(S.out.x * S.scale)), h = Math.max(16, Math.round(S.out.y * S.scale)); S.low.set(w, h);
    R.scene.setSize(w, h); R.comp.setSize(w, h); R.ao.setSize(w >> 1, h >> 1); R.vol.setSize(w >> 1, h >> 1); comp.material.uniforms.uHalf.value.set(w >> 1, h >> 1); ao.material.uniforms.uTexel.value.set(1 / w, 1 / h); 
  }
  // ---- reflet des flaques : la scène vue depuis le dessous du plan d'eau
  const cam2 = new THREE.PerspectiveCamera(), pl = new THREE.Plane(), cp = new THREE.Vector4(), q4 = new THREE.Vector4(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), rot = new THREE.Matrix4(); cam2.layers.set(1); cam2.matrixAutoUpdate = false;
  function refletEau() {
    camera.getWorldPosition(v1); camera.getWorldDirection(v2); cam2.position.set(v1.x, 2 * S.eau - v1.y, v1.z); rot.extractRotation(camera.matrixWorld); cam2.up.set(0, 1, 0).applyMatrix4(rot); cam2.up.y *= -1; v2.y *= -1; v2.add(cam2.position); cam2.lookAt(v2); cam2.far = camera.far; cam2.updateMatrix(); cam2.matrixWorld.copy(cam2.matrix); cam2.matrixWorldInverse.copy(cam2.matrixWorld).invert(); cam2.projectionMatrix.copy(base); sol.uni.uRefM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(base).multiply(cam2.matrixWorldInverse);
    pl.setFromNormalAndCoplanarPoint(v1.set(0, 1, 0), v2.set(0, S.eau - 0.01, 0)).applyMatrix4(cam2.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = cam2.projectionMatrix.elements; q4.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q4)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; cam2.projectionMatrixInverse.copy(cam2.projectionMatrix).invert();
    const am = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; refleter(true); renderer.setRenderTarget(R.reflet); renderer.clear(); renderer.render(scene, cam2); refleter(false); renderer.shadowMap.autoUpdate = am;
  }
  return {
    state: S, targets: R, passes: { ao, vol, comp, taa, down, up, fin, expo },
    setSize(w, h) { S.out.set(w, h); for (const x of R.hist) x.setSize(w, h); if (R.reflet) R.reflet.setSize(Math.max(64, w >> 1), Math.max(64, h >> 1)); R.bloom.forEach((x, i) => x.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); fin.material.uniforms.uTexel.value.set(1 / w, 1 / h); S.reset = true; resize(); },
    setScale(s) { S.scale = s; resize(); },
    /** reflet : calcule l'image vue dans les flaques. */
    render(reflet) {
      frame++; const seq = Math.min(64, Math.ceil(16 / (S.scale * S.scale))), k = frame % seq + 1, jx = halton(k, 2) - 0.5, jy = halton(k, 3) - 0.5, w = S.low.x, h = S.low.y;
      uFrame.value = G.gImage.value = frame % 64;
      camera.updateMatrixWorld(); base.copy(camera.projectionMatrix); vp.multiplyMatrices(base, camera.matrixWorldInverse);
      const tu = taa.material.uniforms, vu = vol.material.uniforms, fu = fin.material.uniforms, xu = expo.material.uniforms; tu.uInvU.value.copy(vp).invert();
      // ombres du soleil et reflet des flaques une image sur deux, à tour de rôle ; chacun garde ses matrices, donc rien ne glisse
      const tour = frame & 1; soleil.shadow.autoUpdate = S.reset || tour === 0 || !soleil.shadow.map; const voulu = reflet && miroir && !!soleil.shadow.map; sol.uni.uReflet.value = 0; if (voulu && (S.reset || tour === 1 || !vuReflet)) { sol.uni.tReflet.value = null; refletEau(); sol.uni.tReflet.value = R.reflet.texture; } vuReflet = voulu; sol.uni.uReflet.value = voulu ? 1 : 0;
      camera.projectionMatrix.elements[8] -= 2 * jx / w; camera.projectionMatrix.elements[9] -= 2 * jy / h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      uProj.value.copy(camera.projectionMatrix); uProjInv.value.copy(camera.projectionMatrixInverse); uInv.value.copy(camera.matrixWorld).multiply(uProjInv.value); uCam.value.setFromMatrixPosition(camera.matrixWorld);
      renderer.setRenderTarget(R.scene); renderer.clear(); renderer.render(scene, camera);
      if (!low) draw(ao, R.ao); else if (S.reset) { renderer.setRenderTarget(R.ao); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.setClearColor(0, 1); }
      const sh = soleil.shadow; vu.tSun.value = sh.map.depthTexture; for (let i = 0; i < 2; i++) { vu.uSunM.value[i].copy(sh.getMatrix(i)); vu.uSunZ.value[i].copy(sh._cascadeData[i]); } camera.getWorldDirection(vu.uAxe.value);
      vu.tSpot.value = phares.shadow.map.depthTexture; vu.uSpotM.value.copy(phares.shadow.matrix); vu.uPhares.value = S.phares; vu.uOt.value = S.ombreTorche ? 1 : 0; vu.uPhX.value.set(vu.uPhD.value.z, 0, -vu.uPhD.value.x).normalize().multiplyScalar(0.75); vu.uTorche.value = S.torche.on; vu.uSous.value = S.sous; vu.uBrume.value = S.brume; vu.uVoile.value = S.voile; draw(vol, R.vol);
      comp.material.uniforms.uNear.value = camera.near; comp.material.uniforms.uFar.value = camera.far; draw(comp, R.comp);
      tu.tHist.value = R.hist[flip].texture; tu.uLow.value.copy(S.low); tu.uOut.value.copy(S.out); tu.uJit.value.set(jx, jy); tu.uPrev.value.copy(prevVP); S.corps.forEach((c, i) => { tu.uPrevCorps.value[i].copy(prevVP).multiply(c.avant).multiply(tmp.copy(c.m).invert()); c.avant.copy(c.m); }); tu.uReset.value = S.reset ? 1 : 0;
      flip = 1 - flip; draw(taa, R.hist[flip]); const cur = R.hist[flip].texture;
      const du = down.material.uniforms, uu = up.material.uniforms;
      R.bloom.forEach((b, i) => { du.tIn.value = i ? R.bloom[i - 1].texture : cur; du.uFirst.value = i ? 0 : 1; du.uTexel.value.set(i ? 1 / R.bloom[i - 1].width : 1 / S.out.x, i ? 1 / R.bloom[i - 1].height : 1 / S.out.y); draw(down, b); });
      xu.tAvant.value = R.expo[ex].texture; ex = 1 - ex; xu.uPas.value = S.reset ? 1 : 1 - Math.exp(-S.dt * 1.9); xu.uSous.value = Math.max(S.sous, S.dedans); xu.uDedans.value = S.dedans * (1 - S.sous); draw(expo, R.expo[ex]); S.reset = false;
      const auto = renderer.autoClear; renderer.autoClear = false;
      for (let i = R.bloom.length - 1; i > 0; i--) { uu.tIn.value = R.bloom[i].texture; uu.uTexel.value.set(1 / R.bloom[i].width, 1 / R.bloom[i].height); draw(up, R.bloom[i - 1]); }
      renderer.autoClear = auto;
      fu.tIn.value = cur; fu.tExpo.value = R.expo[ex].texture; fu.uGain.value = S.gain; fu.uFondu.value = S.fondu; fu.uSous.value = S.sous; fu.uDedans.value = S.dedans * (S.sous ? 0.5 : 1); fu.uFlou.value = S.flou; draw(fin, null);
      camera.projectionMatrix.copy(base); camera.projectionMatrixInverse.copy(base).invert(); prevVP.copy(vp);
    },
  };
}

/** Bande de couleur de l'horizon, tirée du ciel, pour teinter la brume. */
export function bandeHorizon(hdr, tour) {
  const { data, width: w, height: n } = hdr.image, N = 64, o = new Float32Array(N * 4), f = v => hdr.type === THREE.HalfFloatType ? THREE.DataUtils.fromHalfFloat(v) : v;
  for (let i = 0; i < N; i++) { const s = [0, 0, 0]; let k = 0; for (let j = -6; j <= 6; j++) for (let y = 0; y < 8; y++) { const a = ((i + 0.5 + j * 0.5) / N - 0.5) * Math.PI * 2 + tour, u = ((a / (Math.PI * 2) + 0.5) % 1 + 1) % 1, X = Math.min(w - 1, Math.floor(u * w)), Y = Math.floor(n * (0.5 - 0.02 - y * 0.008)), q = (Y * w + X) * 4; for (let c = 0; c < 3; c++) s[c] += Math.min(f(data[q + c]), 6); k++; } for (let c = 0; c < 3; c++) o[i * 4 + c] = s[c] / k; o[i * 4 + 3] = 1; }
  const t = new THREE.DataTexture(o, N, 1, THREE.RGBAFormat, THREE.FloatType); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
