// Gerstner-wave sea. The same wave set drives the shader and the CPU (buoyancy, swimming).
import * as THREE from 'three';
import { WORLD, POOL, heightAt } from './layout.js';
import { rng, smoothstep, lerp, noise2 } from './util.js';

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
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) }, uLight: { value: 1 },
    uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0 }, uFlash: { value: 0 },
    uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() },
    uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflAmt: { value: 0 },
  };
  const waveGLSL = WAVES.map(w => `wave(vec2(${w.dx.toFixed(5)},${w.dz.toFixed(5)}),${w.k.toFixed(5)},${w.w.toFixed(5)},${w.A.toFixed(4)},${w.Q.toFixed(3)},${w.L.toFixed(2)},p,damp,dist,disp,grad,pinch);`).join('\n');
  const common = `
    uniform float uTime, uAmp, uStorm; uniform sampler2D uHeight;
    float groundH(vec2 p){
      vec2 uv = (p - vec2(${WORLD.x0.toFixed(1)}, ${WORLD.z0.toFixed(1)})) / vec2(${(WORLD.x1 - WORLD.x0).toFixed(1)}, ${(WORLD.z1 - WORLD.z0).toFixed(1)});
      vec2 o = max(vec2(0.0), abs(uv - 0.5) - 0.5);
      float h = texture2D(uHeight, clamp(uv, 0.001, 0.999)).r;
      // beyond the modelled area: deep sea to the south/east, land elsewhere
      return mix(h, -14.0, clamp(max(o.x * step(0.5, uv.x), o.y * step(0.5, uv.y)) * 30.0, 0.0, 1.0));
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
    fragmentShader: `${common}
      uniform sampler2D uDetail, uEnv; uniform vec3 uSunDir, uSunColor, uFogColor, uDeep, uShallow;
      uniform float uEnvInt, uLight, uFogDensity, uFlash;
      uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uReflAmt;
      varying vec3 vW; varying vec2 vP; varying float vDamp;
      vec2 eq(vec3 d){ return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }
      void main(){
        if (vW.x > ${(POOL.x0 - 5).toFixed(1)} && vW.x < ${(POOL.x1 + 5).toFixed(1)} && vW.z > ${(POOL.z0 - 5).toFixed(1)} && vW.z < ${(POOL.z1 + 5).toFixed(1)}) discard;
        float ground = groundH(vW.xz);
        float depth = vW.y - ground;
        if (depth < -0.02) discard;
        vec2 p = vP; float damp = vDamp, dist = distance(vW.xz, cameraPosition.xz);
        vec3 disp = vec3(0.0); vec2 grad = vec2(0.0); float pinch = 0.0;
        ${waveGLSL}
        // wind ripples at three scales, faded with distance to avoid sparkle noise
        float rip = 0.55 + uStorm * 0.75;
        vec3 d1 = texture2D(uDetail, vW.xz / 17.0 + uTime * vec2(-0.017, -0.026)).rgb * 2.0 - 1.0;
        vec3 d2 = texture2D(uDetail, vW.zx / 5.3 + uTime * vec2(-0.052, -0.021)).rgb * 2.0 - 1.0;
        vec3 d3 = texture2D(uDetail, vW.xz / 61.0 + uTime * vec2(-0.006, -0.009)).rgb * 2.0 - 1.0;
        vec2 det = (d1.xy * 0.34 + d2.xy * 0.22 / (1.0 + dist * 0.02) + d3.xy * 0.22) * rip;
        det *= 1.0 / (1.0 + dist * 0.0022);
        vec3 N = normalize(vec3(-grad.x - det.x, 1.0, -grad.y - det.y));
        vec3 V = normalize(cameraPosition - vW);
        bool under = !gl_FrontFacing;
        if (under) N = -N;
        float ndv = max(dot(N, V), 0.0);
        float F = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.015; R = normalize(R);
        vec3 refl = texture2D(uEnv, eq(R)).rgb * uEnvInt;
        refl = min(refl, vec3(5.0));
        if (uReflAmt > 0.0 && !under) {
          vec4 rc = uReflMat * vec4(vW.x, 0.0, vW.z, 1.0);
          vec2 ruv = rc.xy / rc.w + N.xz * vec2(0.035, 0.085) / (1.0 + dist * 0.01);
          vec3 planar = min(texture2D(uRefl, clamp(ruv, 0.002, 0.998)).rgb, vec3(5.0));
          refl = mix(refl, planar, uReflAmt);
          F = min(1.0, F * 1.25 + 0.015);
        }
        vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 4.5, depth)) * uLight;
        float crest = clamp(disp.y / max(2.4 * damp, 0.05), 0.0, 1.0);
        body += uShallow * crest * crest * 0.55 * uLight * pow(max(dot(V, -vec3(uSunDir.x, 0.0, uSunDir.z)) * 0.5 + 0.5, 0.0), 2.0);
        vec3 col = mix(body, refl, F);
        vec3 H = normalize(V + uSunDir);
        float spec = pow(max(dot(N, H), 0.0), 520.0) * 9.0 + pow(max(dot(N, H), 0.0), 90.0) * 0.22;
        col += uSunColor * spec * (1.0 - uStorm) * step(0.0, uSunDir.y);

        // foam: surf at the shoreline, breaking crests in heavy weather, wind streaks
        float lace = texture2D(uDetail, vW.xz / 6.0 + uTime * vec2(0.008, -0.012)).a;
        float lace2 = texture2D(uDetail, vW.zx / 23.0 - uTime * vec2(0.004, 0.007)).a;
        float surfW = 0.45 + uAmp * 2.6;
        float band = pow(0.5 + 0.5 * sin(depth * 6.5 / surfW + uTime * 1.7 + lace2 * 3.0), 3.0);
        float shore = smoothstep(surfW, 0.0, depth) * (0.25 + 0.75 * band) + smoothstep(0.14, 0.0, depth) * 0.85;
        float caps = smoothstep(0.62, 1.05, pinch * 2.1 + crest * 0.45 + (lace2 - 0.3) * 0.5) * smoothstep(0.3, 0.9, uAmp);
        float streak = smoothstep(0.45, 0.9, texture2D(uDetail, vec2(dot(vW.xz, vec2(0.87,-0.49)) / 14.0, dot(vW.xz, vec2(0.49,0.87)) / 95.0 + uTime * 0.02)).a) * uStorm * 0.55;
        shore *= mix(1.0, smoothstep(-520.0, -440.0, vW.x), smoothstep(150.0, 90.0, vW.z - 150.0));
        float foam = clamp((shore + caps * 1.3 + streak) * smoothstep(0.02, 0.5, lace + shore * 0.25 + caps * 0.35), 0.0, 1.0);
        vec3 foamCol = vec3(0.62, 0.66, 0.68) * uLight * 1.25 + uSunColor * max(uSunDir.y, 0.0) * 0.12 * (1.0 - uStorm);
        col = mix(col, foamCol, foam);
        col += vec3(0.5, 0.56, 0.7) * uFlash * (F + foam * 0.5);

        float alpha = mix(0.3, 0.985, smoothstep(0.0, 2.4, depth));
        alpha = max(max(alpha, F), foam);
        alpha *= smoothstep(-0.02, 0.06, depth);
        if (under) { col = mix(uShallow * uLight * 0.7, refl * 0.5, 1.0 - ndv); alpha = 0.72; }
        float fd = length(cameraPosition - vW) * uFogDensity;
        col = mix(col, uFogColor, 1.0 - exp(-fd * fd));
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false; mesh.renderOrder = 1;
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
    update(camera, t) {
      uniforms.uTime.value = t;
      uniforms.uOffset.value.set(Math.round(camera.position.x), Math.round(camera.position.z));
    },
  };
}
