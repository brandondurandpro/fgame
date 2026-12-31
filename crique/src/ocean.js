// Gerstner-wave sea. The same wave set drives the shader and the CPU (buoyancy, swimming).
import * as THREE from 'three';
import { WORLD, OUTER, heightAt } from './layout.js';
import { G, LIGHT_GLSL } from './lighting.js';
import { rng, smoothstep, lerp, noise2 } from '../../src/util.js';

// [heading (rad), wavelength (m), amplitude at storm strength (m), steepness]
const SET = [[-2.05, 71, 1.15, 0.55], [-2.45, 43, 0.72, 0.6], [-1.6, 29, 0.46, 0.65], [-2.8, 18, 0.27, 0.6],
  [-1.25, 11.5, 0.17, 0.55], [-2.15, 7.3, 0.11, 0.5], [-0.9, 4.9, 0.065, 0.4]];
const WAVES = SET.map(([a, L, A, Q]) => ({ dx: Math.cos(a), dz: Math.sin(a), k: 2 * Math.PI / L, w: Math.sqrt(9.81 * 2 * Math.PI / L), A, Q, L }));

/** 0..1: how exposed to open-sea swell a point is (the sound and harbour are sheltered). */
function exposure(x, z) { return lerp(0.42, 1, Math.max(smoothstep(260, 520, x), smoothstep(330, 620, z))); }

export const sea = { time: 0, amp: 0.15 };
export function waveHeight(x, z) {
  const damp = smoothstep(0.1, 5, -heightAt(x, z)) * exposure(x, z) * sea.amp;
  let h = 0;
  if (damp > 0.001) for (const w of WAVES) h += w.A * Math.sin(w.k * (w.dx * x + w.dz * z) - w.w * sea.time);
  return h * damp;
}

/** Tileable normal + foam noise texture generated from periodic waves. */
function detailTexture() {
  const N = 256, r = rng(9), comps = [];
  for (let i = 0; i < 70; i++) {
    let fx = 0, fy = 0;
    while (!fx && !fy) { fx = Math.round((r() - 0.5) * 36); fy = Math.round((r() - 0.5) * 36); }
    comps.push([fx, fy, r() * 6.283, 1 / Math.pow(Math.hypot(fx, fy), 1.55)]);
  }
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let s = 0;
    for (const [fx, fy, p, a] of comps) s += a * Math.sin(2 * Math.PI * (fx * x + fy * y) / N + p);
    h[y * N + x] = s;
  }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const gx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * 2.4, gy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * 2.4;
    const l = Math.hypot(gx, gy, 1), i = (y * N + x) * 4;
    // foam: lacy cells from layered value noise, periodic over the tile
    const f = (s) => 1 - Math.abs(noise2(x / N * s + 3, y / N * s + 7) * 2 - 1);
    const foam = Math.pow(f(16) * 0.5 + f(32) * 0.3 + f(64) * 0.2, 3);
    data[i] = (-gx / l * 0.5 + 0.5) * 255; data[i + 1] = (-gy / l * 0.5 + 0.5) * 255; data[i + 2] = (1 / l * 0.5 + 0.5) * 255; data[i + 3] = Math.min(255, foam * 330);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Altitude du fond et des îlots au large, 3 m par case. */
function outerHeights() {
  const N = 600, a = new Uint16Array(N * N), st = OUTER * 2 / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) a[j * N + i] = THREE.DataUtils.toHalfFloat(heightAt(-OUTER + (i + 0.5) * st, -OUTER + (j + 0.5) * st));
  const t = new THREE.DataTexture(a, N, N, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export function createOcean(scene, heightTex, quality) {
  const rings = { low: 150, med: 210, high: 300, ultra: 420 }[quality], segs = { low: 220, med: 320, high: 480, ultra: 640 }[quality];
  const pos = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, rad = 260 * t + 5200 * Math.pow(t, 4.5);
    for (let j = 0; j <= segs; j++) {
      const a = j / segs * Math.PI * 2;
      pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = i * (segs + 1) + j, b = a + 1, c = a + segs + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);

  const uniforms = {
    uTime: { value: 0 }, uAmp: { value: 0.15 }, uStorm: { value: 0 }, uOffset: { value: new THREE.Vector2() },
    uHeight: { value: heightTex }, uDetail: { value: detailTexture() }, uEnv: { value: null }, uEnvInt: { value: 1 },
    ...G, uHeight2: { value: outerHeights() }, tNear: { value: null }, tFar: { value: null }, uNearM: { value: new THREE.Matrix4() }, uFarM: { value: new THREE.Matrix4() },
    uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflAmt: { value: 0 },
  };
  const waveGLSL = WAVES.map(w => `wave(vec2(${w.dx.toFixed(5)},${w.dz.toFixed(5)}),${w.k.toFixed(5)},${w.w.toFixed(5)},${w.A.toFixed(4)},${w.Q.toFixed(3)},${w.L.toFixed(2)},p,damp,dist,disp,grad,pinch);`).join('\n');
  const common = `
    uniform float uTime, uAmp, uStorm; uniform sampler2D uHeight, uHeight2;
    float groundH(vec2 p){
      vec2 uv = (p - vec2(${WORLD.x0.toFixed(1)}, ${WORLD.z0.toFixed(1)})) / vec2(${(WORLD.x1 - WORLD.x0).toFixed(1)}, ${(WORLD.z1 - WORLD.z0).toFixed(1)});
      vec2 o = abs(uv - 0.5); if (max(o.x, o.y) < 0.498) return textureLod(uHeight, uv, 0.0).r;
      vec2 q = p / ${(2 * OUTER).toFixed(1)} + 0.5; o = abs(q - 0.5);
      return mix(textureLod(uHeight2, q, 0.0).r, -14.0, smoothstep(0.47, 0.499, max(o.x, o.y)));
    }
    float dampAt(vec2 p){
      float expo = mix(0.42, 1.0, max(smoothstep(260.0, 520.0, p.x), smoothstep(330.0, 620.0, p.y)));
      return smoothstep(0.1, 5.0, -groundH(p)) * expo * uAmp;
    }
    void wave(vec2 d, float k, float w, float A, float Q, float L, vec2 p, float damp, float dist, inout vec3 disp, inout vec2 grad, inout float pinch){
      float a = A * damp * (1.0 - smoothstep(L * 14.0, L * 34.0, dist));
      float th = k * dot(d, p) - w * uTime, s = sin(th), c = cos(th);
      disp += vec3(d.x * Q * a * c, a * s, d.y * Q * a * c);
      grad += d * k * a * c;
      pinch += Q * k * a * s;
    }`;
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, side: THREE.DoubleSide,
    vertexShader: `${common}
      uniform vec2 uOffset;
      varying vec3 vW; varying vec2 vP; varying float vDamp;
      void main(){
        vec2 p = position.xz + uOffset;
        float damp = dampAt(p), dist = distance(p, cameraPosition.xz);
        vec3 disp = vec3(0.0); vec2 grad = vec2(0.0); float pinch = 0.0;
        ${waveGLSL}
        vec3 w = vec3(p.x, 0.0, p.y) + disp;
        vW = w; vP = p; vDamp = damp;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `${common} ${LIGHT_GLSL}
      uniform sampler2D uDetail, uEnv, uRefl; uniform mat4 uReflMat, uNearM, uFarM; uniform float uReflAmt; uniform sampler2DShadow tNear, tFar;
      varying vec3 vW; varying vec2 vP; varying float vDamp;
      vec2 eq(vec3 d){ return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }
      float sunLit(vec3 w){ vec3 c = (uNearM * vec4(w, 1.0)).xyz; if (all(lessThan(abs(c.xy - 0.5), vec2(0.49)))) return texture(tNear, c); c = (uFarM * vec4(w, 1.0)).xyz; return all(lessThan(abs(c.xy - 0.5), vec2(0.495))) ? texture(tFar, c) : 1.0; }
      float ggx(float nh, float a){ float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }
      void main(){
        float ground = groundH(vW.xz), depth = vW.y - ground; if (depth < -0.02) discard;
        vec2 p = vP; float damp = vDamp, dist = distance(vW.xz, cameraPosition.xz), far = length(cameraPosition - vW);
        vec3 disp = vec3(0.0); vec2 grad = vec2(0.0); float pinch = 0.0;
        ${waveGLSL}
        // rides du vent à quatre échelles, atténuées avec la distance
        float rip = 0.5 + uStorm * 0.8, t = uTime;
        vec3 d1 = texture2D(uDetail, vW.xz / 17.0 + t * vec2(-0.017, -0.026)).rgb * 2.0 - 1.0, d2 = texture2D(uDetail, vW.zx / 5.3 + t * vec2(-0.052, -0.021)).rgb * 2.0 - 1.0, d3 = texture2D(uDetail, vW.xz / 61.0 + t * vec2(-0.006, -0.009)).rgb * 2.0 - 1.0, d4 = texture2D(uDetail, vW.xz / 1.9 + t * vec2(0.09, -0.06)).rgb * 2.0 - 1.0;
        float gust = 0.55 + 0.9 * texture2D(uDetail, vW.xz / 410.0 + t * 0.0016).a;
        vec2 det = (d1.xy * 0.34 + d2.xy * 0.24 / (1.0 + far * 0.015) + d3.xy * 0.24 + d4.xy * 0.12 / (1.0 + far * 0.06)) * rip * gust / (1.0 + far * 0.0016);
        // souffle du rotor : anneaux concentriques et embruns
        float wash = 0.0, spray = 0.0;
        if (gWash.w > 0.0) { vec2 q = vW.xz - gWash.xz; float r = length(q); wash = gWash.w * exp(-pow((r - 7.0) / 7.0, 2.0)); det += q / max(r, 0.1) * sin(r * 3.4 - t * 15.0 + d1.x * 3.0) * 0.4 * wash + d2.yx * wash * 0.8; spray = 0.6 * wash * smoothstep(0.25, 0.8, texture2D(uDetail, vec2(atan(q.y, q.x) * 1.2, r * 0.11 - t * 0.9)).a); }
        if (gWakeK > 0.01) { // deux traînées derrière les flotteurs, puis un V de vaguelettes
          vec2 q = vW.xz - gWake.xy, dr = gWake.zw; float b = -dot(q, dr), s = abs(q.x * dr.y - q.y * dr.x); if (b > -3.0 && b < 110.0) { float f = gWakeK * exp(-max(b, 0.0) / 34.0) * smoothstep(-3.0, 1.0, b), wd = 0.35 + max(b, 0.0) * 0.045; spray = max(spray, f * exp(-pow((s - 1.36 - max(b, 0.0) * 0.03) / wd, 2.0)) * (0.45 + texture2D(uDetail, vW.xz / 3.0).a)); det += (q - dr * dot(q, dr)) / max(s, 0.3) * sin(s * 3.0 - b * 1.1) * 0.35 * f * smoothstep(b * 0.42 + 4.0, b * 0.36 + 1.0, s); } }
        if (gWet > 0.0 && far < 60.0) { vec2 c = vW.xz * 2.2, i = floor(c); float h = fract(sin(dot(i, vec2(12.99, 78.23))) * 43758.5), a = fract(t * 1.3 + h); vec2 q = fract(c) - 0.5; float r = length(q); det += q / max(r, 0.02) * sin((r - a * 0.45) * 60.0) * smoothstep(0.09, 0.0, abs(r - a * 0.45)) * (1.0 - a) * 0.5 * gWet; }
        vec3 N = normalize(vec3(-grad.x - det.x, 1.0, -grad.y - det.y)), V = (cameraPosition - vW) / far;
        bool under = !gl_FrontFacing; if (under) N = -N;
        float ndv = max(dot(N, V), 0.0), F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0) / (1.0 + dist * 0.0006);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.015; R = normalize(R);
        vec3 refl = min(textureLod(uEnv, eq(R), min(3.0, far * 0.004)).rgb, vec3(8.0));
        if (uReflAmt > 0.0 && !under) {
          vec4 rc = uReflMat * vec4(vW.x, 0.0, vW.z, 1.0); vec2 b = rc.xy / rc.w, k = N.xz * vec2(0.05, 0.11) / (1.0 + dist * 0.012); vec3 pl = vec3(0.0); float n = fract(52.98 * fract(dot(gl_FragCoord.xy + gFrame * 5.588, vec2(0.0671, 0.00584))));
          for (int i = 0; i < 4; i++) { float f = (float(i) + n) / 4.0; pl += min(texture2D(uRefl, clamp(b + k * (0.55 + f * 0.9) + vec2(0.0, (f - 0.5) * 0.035 * rip), 0.002, 0.998)).rgb, vec3(12.0)); }
          refl = mix(refl, pl / 4.0, uReflAmt);
        }
        float lit = sunLit(vW) * cloudShadow(vW), mu = max(dot(V, -gSunDir), 0.0);
        vec3 amb = textureLod(uEnv, vec2(0.5, 0.8), 5.0).rgb * 0.7 + textureLod(uEnv, vec2(0.0, 0.62), 5.0).rgb * 0.45, light = gSunCol * max(gSunDir.y, 0.0) * 0.3183 * (0.25 + 0.75 * lit) + amb + vec3(0.5, 0.6, 0.8) * gFlash;
        // absorption : le rouge disparaît d'abord, puis le vert
        float path = max(depth, 0.0) * (1.0 + 0.6 / max(V.y, 0.25)); vec3 ab = exp(-path * vec3(0.42, 0.075, 0.055) * mix(1.0, 1.5, uStorm));
        vec3 body = light * mix(vec3(0.009, 0.05, 0.075), vec3(0.075, 0.42, 0.40), ab * vec3(0.4, 1.0, 1.0) * exp(-path * 0.11)) * mix(1.0, 0.7, uStorm);
        float crest = clamp(disp.y / max(2.4 * damp, 0.05), 0.0, 1.0);
        body += gSunCol * lit * vec3(0.02, 0.16, 0.13) * (crest * crest * 0.5 + 0.06) * pow(mu, 3.0);
        vec3 col = mix(body, refl, F), H = normalize(V + gSunDir);
        float al = clamp(0.045 + far * 0.00016 + uStorm * 0.05, 0.03, 0.2); col += gSunCol * lit * min(ggx(max(dot(N, H), 0.0), al) * F * 0.32, 60.0) * step(0.0, dot(N, gSunDir));
        // reflets des lampes et des projecteurs
        vec3 L;
        if (gNight > 0.0) { ivec4 id = lampsAt(vW); for (int i = 0; i < 4; i++) { if (id[i] == 0) break; vec3 c = lamp(id[i], vW, L); L = normalize(L); col += c * (ggx(max(dot(N, normalize(V + L)), 0.0), 0.16) * 0.05 + 0.012); } }
        for (int i = 0; i < 2; i++) if (gSpotCol[i].r > 0.0) { vec3 c = spot(i, vW, L); L = normalize(L); col += c * max(L.y, 0.0) * (ggx(max(dot(N, normalize(V + L)), 0.0), 0.2) * 0.08 + vec3(0.012, 0.05, 0.05)); }

        // écume : ressac, crêtes, traînées de tempête, embruns du rotor
        float lace = texture2D(uDetail, vW.xz / 6.0 + t * vec2(0.008, -0.012)).a, lace2 = texture2D(uDetail, vW.zx / 23.0 - t * vec2(0.004, 0.007)).a, lace3 = texture2D(uDetail, vW.xz / 2.1 + lace2 * 0.2).a;
        float surfW = 0.45 + uAmp * 2.6, band = pow(0.5 + 0.5 * sin(depth * 6.5 / surfW + t * 1.7 + lace2 * 3.0), 3.0);
        float shore = smoothstep(surfW, 0.0, depth) * (0.25 + 0.75 * band) + smoothstep(0.14, 0.0, depth) * 0.85;
        float caps = smoothstep(0.62, 1.05, pinch * 2.1 + crest * 0.45 + (lace2 - 0.3) * 0.5) * smoothstep(0.3, 0.9, uAmp);
        float streak = smoothstep(0.45, 0.9, texture2D(uDetail, vec2(dot(vW.xz, vec2(0.87, -0.49)) / 14.0, dot(vW.xz, vec2(0.49, 0.87)) / 95.0 + t * 0.02)).a) * uStorm * 0.55;
        float foam = clamp((shore + caps * 1.3 + streak) * smoothstep(0.02, 0.5, lace * 0.7 + lace3 * 0.3 + shore * 0.25 + caps * 0.35) + spray, 0.0, 1.0);
        vec3 fl = light * 0.62; if (gNight > 0.0) { ivec4 id = lampsAt(vW); for (int i = 0; i < 4; i++) { if (id[i] == 0) break; fl += lamp(id[i], vW, L) * 0.12; } } for (int i = 0; i < 2; i++) if (gSpotCol[i].r > 0.0) fl += spot(i, vW, L) * 0.2;
        col = mix(col, fl, foam);

        float alpha = max(max(1.0 - exp(-path * 0.55) * 0.86, F), foam) * smoothstep(-0.02, 0.06, depth);
        if (under) { col = mix(light * vec3(0.03, 0.2, 0.22), refl * 0.5, 1.0 - ndv); alpha = 0.72; }
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.userData.mobile = true;
  scene.add(mesh);
  // mirrored-camera render of everything above the water
  let target = null;
  const mirror = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const look = new THREE.Vector3(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  function reflect(renderer, camera, strength, scale, hidden) {
    uniforms.uReflAmt.value = strength;
    if (strength <= 0.01 || camera.position.y < 0.2) { uniforms.uReflAmt.value = 0; return; }
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(scale).floor();
    if (!target) { target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 2 }); uniforms.uRefl.value = target.texture; }
    else if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
    camera.updateMatrixWorld();
    mirror.position.copy(camera.position); mirror.position.y *= -1;
    camera.getWorldDirection(look).add(camera.position); look.y *= -1;
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion); mirror.up.y *= -1;
    mirror.lookAt(look);
    mirror.near = camera.near; mirror.far = camera.far;
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    uniforms.uReflMat.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
    // oblique near plane at sea level so nothing under water leaks into the reflection
    plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.05, 0)).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const P = mirror.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w;
    const shown = [mesh, ...hidden].filter(o => o && o.visible);
    for (const o of shown) o.visible = false;
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, mirror);
    renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = auto;
    for (const o of shown) o.visible = true;
  }
  return {
    reflect,
    mesh, uniforms,
    update(camera, t, sky) {
      uniforms.uTime.value = t;
      if (sky.sun.shadow.map) { uniforms.tNear.value = sky.sun.shadow.map.depthTexture; uniforms.tFar.value = sky.far.shadow.map?.depthTexture ?? null; uniforms.uNearM.value.copy(sky.sun.shadow.matrix); uniforms.uFarM.value.copy(sky.far.shadow.matrix); }
      uniforms.uOffset.value.set(Math.round(camera.position.x), Math.round(camera.position.z));
    },
  };
}
