import * as THREE from 'three';
import { createMaterials, setAnisotropy, HD } from './assets.js';
import { buildDetails } from './details.js';
import { World } from './world.js';
import { buildTerrain, buildRoads } from './terrain.js';
import { createOcean, sea } from './ocean.js';
import { createWeather, PRESETS } from './weather.js';
import { buildBase } from './base.js';
import { buildTown } from './town.js';
import { buildMarina, buildLighthouse, buildWaterfront } from './marina.js';
import { buildHelicopters } from './helicopter.js';
import { buildVegetation } from './vegetation.js';
import { buildProps } from './props.js';
import { createPlayer } from './player.js';
import { createComposer } from './post.js';
import { createHud } from './hud.js';
import { HANGARS, POOL_HALL } from './layout.js';
import { VIEWS } from './views.js';

const params = new URLSearchParams(location.search);
const hud = createHud();

function detectQuality(renderer) {
  const q = params.get('q');
  if (['low', 'med', 'high', 'ultra'].includes(q)) return q;
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
  if (/RTX [45]0[89]0/i.test(name)) return 'ultra';
  if (/RTX [2-9]0[6-9]0|RTX [345]0[78]0|RX [679][6-9]\d0|Apple M[2-9] (Pro|Max|Ultra)/i.test(name)) return 'high';
  if (/SwiftShader|llvmpipe|Intel\(R\) (U?HD)|Radeon (6[0-9]0M|7[0-9]0M|Vega|Graphics)/i.test(name)) return 'low';
  return 'med';
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const quality = detectQuality(renderer);
  // ultra always renders at 4K (supersampling smaller screens)
  const ratio = { low: 0.75, med: 1, high: Math.min(devicePixelRatio, 1.5), ultra: Math.min(2.5, Math.max(devicePixelRatio, 3840 / innerWidth)) }[quality];
  HD.on = (quality === 'high' || quality === 'ultra') && params.get('hd') !== '0';
  // the 4K set is not published online: fall back to the 2K one
  HD.ultra = HD.on && quality === 'ultra' && await fetch('assets/uhd/hdri/clear.hdr', { method: 'HEAD' }).then(r => r.ok, () => false);
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);
  setAnisotropy(Math.min(quality === 'low' ? 4 : 12, renderer.capabilities.getMaxAnisotropy()));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.25, 8000);
  const world = new World();

  hud.progress('Scanned materials', 0.05);
  const assets = await createMaterials();
  const { M } = assets;
  hud.progress('Terrain and roads', 0.2);
  const terrain = await buildTerrain(scene);
  buildRoads(scene, M, world);
  hud.progress('Ocean and sky', 0.35);
  const ocean = createOcean(scene, terrain.heightTex, quality);
  const weather = await createWeather(scene, renderer, ocean, terrain, M, quality, camera);
  hud.progress('Air station', 0.5);
  const props = [], lamps = [];
  buildBase(scene, M, world, props);
  buildHelicopters(scene, M, world);
  hud.progress('Town, marina, lighthouse', 0.65);
  buildTown(scene, M, world, props, lamps);
  buildDetails(scene, M, world, props);
  buildMarina(scene, M, world, props);
  buildLighthouse(scene, M, world, props);
  buildWaterfront(scene, M, world, props);
  hud.progress('Scanned props', 0.75);
  await buildProps(scene, world, props, lamps);
  hud.progress('Vegetation', 0.85);
  const vegetation = await buildVegetation(scene, assets, world, quality);
  hud.progress('Rescue swimmer', 0.95);
  const player = await createPlayer(scene, camera, world, renderer.domElement);

  weather.patchShadows();
  const composer = createComposer(renderer, scene, camera, quality);
  const rain = scene.children.find(o => o.isLineSegments);
  const reflectScale = { low: 0, med: 0.35, high: 0.5, ultra: 0.6 }[quality];
  const resize = () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setPixelRatio(ratio); composer.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', resize); resize();

  const setWeather = name => { weather.set(name); hud.weather(name); };
  setWeather(PRESETS[params.get('weather')] ? params.get('weather') : 'clear');
  hud.onWeather(setWeather);

  let current = null;
  addEventListener('keydown', e => {
    const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (i >= 0) setWeather(['clear', 'overcast', 'storm'][i]);
    if (e.code === 'KeyE' && !e.repeat && current) current.action();
    if (e.code === 'KeyH') hud.toggle();
  });

  let exposureGain = 1;
  let t = 0, last = performance.now(), frames = 0, acc = 0, fps = 0;
  const step = dt => {
    t += dt; sea.time = t;
    const focus = player.update(dt);
    for (const u of world.updaters) u(dt, t, weather.wind.value, weather.name, camera);
    weather.update(dt, t, camera);
    ocean.update(camera, t);
    vegetation.update(camera, t, weather.wind.value);
    // shadows follow what is on screen: the player, or the ground ahead of the free camera
    const fwd = camera.getWorldDirection(new THREE.Vector3());
    const ahead = player.state.free ? camera.position.clone().addScaledVector(fwd, Math.min(220, camera.position.y * 1.6 + 20)) : focus;
    weather.follow(ahead, player.state.free ? camera.position.y : 0);
    const under = camera.position.y < -0.05 + (Math.abs(camera.position.x + 152) < 9 ? 2.6 : 0) && player.state.free === false && player.state.swimming;
    scene.fog.density = under ? 0.09 : weather.preset.fog;
    // interaction prompt
    current = null;
    if (!player.state.free) {
      let best = 1e9;
      for (const it of world.interactables) {
        const d = Math.hypot(it.x - player.state.pos.x, it.z - player.state.pos.z);
        if (d < it.r && d < best && Math.abs(it.y - player.state.pos.y) < 3) { best = d; current = it; }
      }
    }
    const c = camera.position;
    const indoors = [...HANGARS, POOL_HALL].some(b => Math.abs(c.x - b.x) < b.w / 2 && Math.abs(c.z - b.z) < b.d / 2 && c.y < 16);
    exposureGain += ((indoors ? 1.7 : 1) - exposureGain) * Math.min(1, dt * 3);
    renderer.toneMappingExposure = weather.preset.exposure * exposureGain;
    renderer.info.reset();
    // mirror-like reflections fade out as the sea gets rough
    const calm = 1 - THREE.MathUtils.smoothstep(weather.preset.waves, 0.25, 0.9);
    if (reflectScale) ocean.reflect(renderer, camera, calm * 0.92, reflectScale, [rain, ...vegetation.carpet()]);
    composer.render(dt);
    frames++; acc += dt;
    if (acc > 0.5) { fps = frames / acc; frames = 0; acc = 0; }
    hud.update(player, camera, current, fps);
  };
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now; step(dt);
  });

  // automation hooks used by tools/shoot.py
  window.GAME = {
    quality, renderer, scene, camera, world, player, weather, setWeather, vegetation,
    view(name) {
      const v = VIEWS[name];
      if (!v) throw new Error('unknown view ' + name);
      setWeather(v.weather || 'clear');
      player.setKeys([]);
      if (v.player) {
        player.state.free = false;
        const [x, z, yaw, pitch = 0.16, dist = 4.6, y] = v.player;
        player.teleport(x, z, yaw, y); player.state.pitch = pitch; player.state.dist = dist;
        if (v.camYaw !== undefined) player.state.yaw = v.camYaw;
        if (v.keys) player.setKeys(v.keys);
      } else {
        const [from, to] = v.cam;
        player.state.free = true;
        player.state.freePos.set(...from);
        const d = new THREE.Vector3(...to).sub(player.state.freePos).normalize();
        player.state.yaw = Math.atan2(d.x, d.z); player.state.pitch = -Math.asin(d.y);
      }
    },
    stats() { const i = renderer.info; return { fps: +fps.toFixed(1), calls: i.render.calls, tris: i.render.triangles, trees: vegetation.treeCount, quality }; },
    advance(n, dt = 1 / 30) { for (let k = 0; k < n; k++) step(dt); },
    stop() { renderer.setAnimationLoop(null); },
  };
  if (params.has('view')) window.GAME.view(params.get('view'));
  hud.ready();
  window.__ready = true;
}

start().catch(err => { console.error(err); hud.error(err); window.__error = String(err.stack || err); });
