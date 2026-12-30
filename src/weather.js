// Sky, sun, fog, rain and lightning for the three weather presets.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { HANGARS, POOL_HALL, HQ } from './layout.js';
import { sea } from './ocean.js';
import { HD } from './assets.js';
import { CSM } from 'three/addons/csm/CSM.js';
import { rng } from './util.js';

export const PRESETS = {
  clear: { label: 'Clear', hdr: 'clear', exposure: 0.92, sun: 3.4, sunColor: 0xfff1de, env: 0.85, bg: 0.95, fog: 0.00028, fogMul: 1.0, fogColor: null,
    waves: 0.14, wind: 0.3, rain: 0, wet: 0, storm: 0, deep: 0x06222b, shallow: 0x1d5a52, light: 1 },
  overcast: { label: 'Overcast', hdr: 'overcast', exposure: 0.95, sun: 0.75, sunColor: 0xdfe6ee, env: 1.05, bg: 0.9, fog: 0.0017, fogMul: 0.6, fogColor: null,
    waves: 0.36, wind: 0.75, rain: 0, wet: 0.2, storm: 0.15, deep: 0x0d2226, shallow: 0x37534c, light: 0.85 },
  storm: { label: 'Storm', hdr: 'overcast', exposure: 0.95, sun: 0.35, sunColor: 0x9fb0c8, env: 0.4, bg: 0.12, fog: 0.0048, fogMul: 1, fogColor: 0x3d464d,
    waves: 1.35, wind: 2.0, rain: 1, wet: 1, storm: 1, deep: 0x07151a, shallow: 0x1e3a38, light: 0.42 },
};

/** Sun direction (brightest texel), horizon colour, and an energy-clamped copy for lighting. */
function analyse(tex) {
  const { width: w, height: h, data } = tex.image;
  let best = -1, bx = 0, by = 0;
  const hor = [0, 0, 0]; let n = 0;
  const clamped = new Float32Array(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const l = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
    if (y < h / 2 && l > best) { best = l; bx = x; by = y; }
    if (y > h * 0.455 && y < h * 0.497) { hor[0] += Math.min(data[i], 4); hor[1] += Math.min(data[i + 1], 4); hor[2] += Math.min(data[i + 2], 4); n++; }
    const k = l > 6 ? 6 / l : 1;
    clamped[i] = data[i] * k; clamped[i + 1] = data[i + 1] * k; clamped[i + 2] = data[i + 2] * k; clamped[i + 3] = 1;
  }
  // texture rows run from the zenith (row 0) to the nadir
  const el = Math.PI / 2 - (by + 0.5) / h * Math.PI, az = (bx + 0.5) / w * Math.PI * 2 - Math.PI;
  const sunDir = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  const env = new THREE.DataTexture(clamped, w, h, THREE.RGBAFormat, THREE.FloatType);
  env.mapping = THREE.EquirectangularReflectionMapping; env.flipY = true;
  env.magFilter = env.minFilter = THREE.LinearFilter; env.needsUpdate = true;
  return { sunDir, horizon: new THREE.Color(hor[0] / n, hor[1] / n, hor[2] / n), env };
}

export async function createWeather(scene, renderer, ocean, terrain, materials, quality, camera) {
  const loader = new HDRLoader().setDataType(THREE.FloatType);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skies = {};
  await Promise.all([...new Set(Object.values(PRESETS).map(p => p.hdr))].map(async hdr => {
    const tex = await loader.loadAsync(`assets/${HD.ultra ? 'uhd/' : ''}hdri/${hdr}.hdr`);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.wrapS = THREE.RepeatWrapping;
    const a = analyse(tex);
    a.env.wrapS = THREE.RepeatWrapping;
    a.pmrem = pmrem.fromEquirectangular(a.env).texture;
    a.tex = tex;
    skies[hdr] = a;
  }));

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  const sm = quality === 'high' ? 4096 : 2048;
  sun.shadow.mapSize.set(sm, sm);
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.06;
  let csm = null;
  if ((quality === 'high' || quality === 'ultra') && !/[?&]csm=0/.test(location.search)) {
    csm = new CSM({ camera, parent: scene, cascades: quality === 'ultra' ? 4 : 3, maxFar: 420, shadowMapSize: quality === 'ultra' ? 4096 : 2048, lightMargin: 250, lightFar: 2600, mode: 'practical', lightDirection: new THREE.Vector3(-0.4, -0.7, -0.3).normalize() });
    csm.fade = true;
    csm.lights.forEach((l, i) => { l.shadow.bias = -0.00004 * (i + 1); l.shadow.normalBias = 0.02 + i * 0.05; l.shadow.radius = 1.6; });
  } else scene.add(sun, sun.target);
  const flashLight = new THREE.DirectionalLight(0xcdd8ff, 0);
  flashLight.position.set(120, 200, 80);
  scene.add(flashLight);

  const skyU = {
    uMap: { value: null }, uInt: { value: 1 }, uStorm: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 },
    uFogColor: { value: new THREE.Color() }, uHaze: { value: 0 },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform sampler2D uMap; uniform float uInt, uStorm, uTime, uFlash, uHaze; uniform vec3 uFogColor; varying vec3 vD;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.07+11.3; a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vD);
        vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
        vec3 col = textureLod(uMap, uv, 0.0).rgb * uInt;
        if (uStorm > 0.5) {
          vec2 q = d.xz / (max(d.y, 0.0) + 0.13);
          float n = fbm(q * 1.3 + uTime * vec2(-0.05, -0.085) + fbm(q * 0.8 - uTime * 0.03) * 1.6);
          float m = smoothstep(0.3, 0.8, n);
          float g = dot(col, vec3(0.3, 0.6, 0.1));
          col = mix(vec3(g), col, 0.35) * vec3(0.82, 0.9, 1.0);
          col *= mix(2.1, 0.25, m);
          col += vec3(0.45, 0.52, 0.75) * uFlash * (0.25 + 1.4 * smoothstep(0.55, 0.9, fbm(q * 2.3)));
        }
        col = mix(col, uFogColor, clamp(uHaze * smoothstep(0.32, 0.0, d.y) + smoothstep(0.035, -0.01, d.y), 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  // ---- rain: streaks in a box that follows the camera, clipped out of roofed buildings
  const drops = quality === 'low' ? 7000 : quality === 'ultra' ? 30000 : 18000, r = rng(3);
  const rp = new Float32Array(drops * 6), rt = new Float32Array(drops * 2);
  for (let i = 0; i < drops; i++) {
    const x = r() * 70, y = r() * 35, z = r() * 70;
    rp.set([x, y, z, x, y, z], i * 6); rt.set([0, 1], i * 2);
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rg.setAttribute('tail', new THREE.BufferAttribute(rt, 1));
  const roofs = [...HANGARS, POOL_HALL, HQ].map(b => new THREE.Vector4(b.x, b.z, b.w / 2 + 0.4, b.d / 2 + 0.4));
  const rainU = { uTime: skyU.uTime, uRoofs: { value: roofs }, uOpacity: { value: 0 } };
  const rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({
    uniforms: rainU, transparent: true, depthWrite: false,
    vertexShader: `
      attribute float tail; uniform float uTime; uniform vec4 uRoofs[${roofs.length}]; varying float vA;
      void main(){
        vec3 vel = vec3(-7.0, -17.0, -10.0);
        vec3 box = vec3(70.0, 35.0, 70.0);
        vec3 o = cameraPosition - box * 0.5;
        vec3 p = mod(position + vel * uTime - o, box) + o;
        vA = (1.0 - tail) * 0.9 + 0.1;
        p += normalize(vel) * tail * -0.75;
        for (int i = 0; i < ${roofs.length}; i++) { vec4 q = uRoofs[i]; if (abs(p.x - q.x) < q.z && abs(p.z - q.y) < q.w && p.y < 17.0) vA = 0.0; }
        if (p.y < 0.0) vA = 0.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float uOpacity; varying float vA; void main(){ gl_FragColor = vec4(0.55, 0.62, 0.72, vA * uOpacity); }`,
  }));
  rain.frustumCulled = false; rain.renderOrder = 3;
  scene.add(rain);

  const bolt = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: new THREE.Color(9, 10, 14), fog: false }));
  bolt.frustumCulled = false; bolt.visible = false;
  scene.add(bolt);

  scene.fog = new THREE.FogExp2(0x999999, 0.001);
  const W = { name: 'clear', preset: PRESETS.clear, sun, sunDir: new THREE.Vector3(0, 1, 0), wind: { value: 0.3 }, flash: 0, nextFlash: 2.5 };

  W.set = name => {
    const p = PRESETS[name], s = skies[p.hdr];
    W.name = name; W.preset = p;
    scene.environment = s.pmrem; scene.environmentIntensity = p.env;
    renderer.toneMappingExposure = p.exposure;
    W.sunDir.copy(s.sunDir);
    if (W.sunDir.y < 0.45) { W.sunDir.y = 0.45; W.sunDir.normalize(); }
    sun.intensity = p.sun; sun.color.set(p.sunColor);
    if (csm) { csm.lightDirection.copy(W.sunDir).negate(); for (const l of csm.lights) { l.intensity = p.sun; l.color.set(p.sunColor); } }
    if (p.fogColor) scene.fog.color.set(p.fogColor); else scene.fog.color.copy(s.horizon).multiplyScalar(p.fogMul);
    scene.fog.density = p.fog;
    skyU.uMap.value = s.tex; skyU.uInt.value = p.bg; skyU.uStorm.value = p.storm === 1 ? 1 : 0;
    skyU.uFogColor.value.copy(scene.fog.color); skyU.uHaze.value = name === 'storm' ? 0.95 : name === 'overcast' ? 0.75 : 0.25;
    const u = ocean.uniforms;
    u.uAmp.value = sea.amp = p.waves; u.uStorm.value = p.storm;
    u.uEnv.value = s.env; u.uEnvInt.value = name === 'storm' ? 0.13 : p.env;
    u.uSunDir.value.copy(W.sunDir); u.uSunColor.value.set(p.sunColor).multiplyScalar(p.sun / 3);
    u.uLight.value = p.light;
    u.uFogColor.value.copy(scene.fog.color); u.uFogDensity.value = p.fog;
    u.uDeep.value.set(p.deep); u.uShallow.value.set(p.shallow);
    terrain.uniforms.uWet.value = p.wet;
    for (const m of Object.values(materials)) {
      if (!['asphalt', 'pavement', 'deck', 'concrete', 'gravel', 'shingle', 'shingleRed', 'planks'].includes(m.name)) continue;
      m.userData.dryRough ??= m.roughness;
      m.userData.dryColor ??= m.color.clone();
      m.roughness = m.userData.dryRough * (1 - 0.6 * p.wet);
      m.color.copy(m.userData.dryColor).multiplyScalar(1 - 0.28 * p.wet);
    }
    materials.glassLit.emissiveIntensity = name === 'storm' ? 1.6 : name === 'overcast' ? 0.35 : 0;
    W.wind.value = p.wind;
    rain.visible = p.rain > 0; rainU.uOpacity.value = 0.34 * p.rain;
  };

  W.update = (dt, t, camera) => {
    skyU.uTime.value = t % 1000;
    let flash = 0;
    if (W.preset.storm === 1) {
      W.nextFlash -= dt;
      if (W.nextFlash < 0) {
        W.nextFlash = 3 + Math.random() * 7; W.flash = 1;
        const a = Math.atan2(camera.getWorldDirection(new THREE.Vector3()).z, camera.getWorldDirection(new THREE.Vector3()).x) + (Math.random() - 0.5) * 1.4;
        const bx = camera.position.x + Math.cos(a) * 700, bz = camera.position.z + Math.sin(a) * 700;
        const pts = []; let x = bx, z = bz;
        for (let y = 320; y >= 0; y -= 16) { pts.push(new THREE.Vector3(x, y, z)); x += (Math.random() - 0.5) * 22; z += (Math.random() - 0.5) * 22; }
        bolt.geometry.dispose(); bolt.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      }
      W.flash = Math.max(0, W.flash - dt * 2.6);
      flash = W.flash * (Math.sin(W.flash * 34) * 0.4 + 0.6);
    } else W.flash = 0;
    bolt.visible = W.flash > 0.72;
    flashLight.intensity = flash * 5;
    skyU.uFlash.value = flash; ocean.uniforms.uFlash.value = flash;
  };

  /** Keep the shadow frustum centred on the area being looked at; widen it from altitude. */
  W.follow = (focus, camHeight) => {
    if (csm) {
      const far = THREE.MathUtils.clamp(320 + camHeight * 4, 320, 1800);
      if (Math.abs(csm.maxFar - far) > far * 0.12 || csm.aspect !== camera.aspect) { csm.maxFar = far; csm.aspect = camera.aspect; csm.updateFrustums(); }
      camera.updateMatrixWorld();
      csm.update();
      return;
    }
    const ext = THREE.MathUtils.clamp(55 + camHeight * 1.3, 60, 420);
    const c = sun.shadow.camera;
    if (Math.abs(c.right - ext) > ext * 0.08) { c.left = c.bottom = -ext; c.right = c.top = ext; c.near = 10; c.far = 1400; c.updateProjectionMatrix(); }
    // snap to shadow texels so edges don't crawl
    const texel = 2 * c.right / sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
    sun.target.position.set(fx, 2, fz);
    sun.position.set(fx, 2, fz).addScaledVector(W.sunDir, 650);
  };
  /** Every lit material must know about the cascades; keep its own shader patch as well. */
  W.patchShadows = () => {
    if (!csm) return;
    const done = new Set();
    scene.traverse(o => {
      for (const m of [].concat(o.material || [])) {
        if (!m.isMeshStandardMaterial || done.has(m)) continue;
        done.add(m);
        const own = m.onBeforeCompile, key = m.customProgramCacheKey();
        csm.setupMaterial(m);
        const cascade = m.onBeforeCompile;
        m.onBeforeCompile = (s, r) => { own.call(m, s, r); cascade.call(m, s, r); };
        m.customProgramCacheKey = () => 'csm|' + key;
        m.needsUpdate = true;
      }
    });
  };
  return W;
}
