import * as THREE from 'three';
import { makeTextures, makeMaterials, setAniso } from './textures.js';
import { World } from './world.js';
import { buildTerrain, buildVegetation } from './nature.js';
import { buildVillage } from './village.js';
import { createOcean, sea } from './ocean.js';
import { createSky, PRESETS } from './sky.js';
import { createPlayer } from './character.js';
import { clamp, smoothstep } from '../../src/util.js';
import { buildLife } from './life.js';
import { bakeObstacles } from './obstacles.js';
import { createFlight } from './flight.js';
import { ISLETS } from './layout.js';
import { createPipeline } from './pipeline.js';
import { G, enhance, bakeLamps, define } from './lighting.js';

const params = new URLSearchParams(location.search), $ = id => document.getElementById(id);
const VIEWS = {
  ensemble: { cam: [[62, 58, 128], [-4, 0, -12]] },
  port: { cam: [[-30, 9, 72], [4, 3, 18]] },
  quai: { cam: [[-19, 4.6, 33], [12, 2.6, 24]] },
  place: { cam: [[3, 8.5, 13], [-1, 2.5, -10]] },
  rue: { cam: [[1.5, 3.7, 31], [0, 3.2, -8]] },
  eglise: { cam: [[14, 14, -36], [-4, 14, -70]] },
  phare: { cam: [[66, 9, 44], [98, 11, 14]] },
  plage: { cam: [[-108, 6, 44], [-68, 1, 4]] },
  soir: { weather: 'soir', cam: [[24, 8, 66], [-6, 4, 6]] },
  nuit: { weather: 'nuit', cam: [[-15, 5.5, 58], [4, 3, 10]] },
  placenuit: { weather: 'nuit', cam: [[3, 8.5, 13], [-1, 2.5, -10]] },
  aube: { weather: 'aube', cam: [[-46, 16, 84], [30, 2, 0]] },
  large: { cam: [[-120, 60, 140], [240, 0, 120]] },
  couchant: { weather: 'soir', cam: [[60, 9, -30], [-20, 5, 12]] },
  tempete: { weather: 'tempete', cam: [[46, 6, 104], [20, 5, 30]] },
  marin: { player: [3, 25, 0.5, 0.1, 2.6], camYaw: 3.5 },
  visage: { at: [3, 25, 0.71], cam: [[3.3, 3.69, 25.55], [3, 3.64, 25]] },
  profil: { at: [3, 25, 0.71], cam: [[3.6, 3.69, 24.85], [3, 3.63, 25]] },
  pied: { at: [3, 25, 0.71], cam: [[4.55, 3.25, 26.8], [3, 2.92, 25]] },
  marche: { player: [1, 31, 3.14159, 0.08, 2.9], camYaw: 1.7, keys: ['KeyW'] },
  course: { player: [1, 31, 3.14159, 0.08, 3.2], camYaw: 1.7, keys: ['KeyW', 'ShiftLeft'] },
  portrait: { at: [3, 25, 0.71], cam: [[3.3, 3.67, 25.36], [3, 3.645, 25]] },
  troisquarts: { at: [3, 25, 0.71], cam: [[3.46, 3.69, 25.13], [3, 3.645, 25]] },
  helico: { cam: [[64.5, 4.6, 13.2], [72, 3.7, 23.4]] },
  helicodos: { cam: [[82, 7, 13], [72, 4, 25]] },
  avion: { cam: [[-3.5, 4.2, 75.5], [5.5, 1.9, 66]] },
  volhelico: { fly: ['helico', -6, 34, 84, 2.6, 26], keys: ['KeyW'] },
  volnuit: { weather: 'nuit', fly: ['helico', 6, 19, 60, 3.0, 8], lamp: true, keys: [] },
  volsoir: { weather: 'soir', fly: ['helico', 92, 30, -40, -1.1, 30], look: [0.5, 0.05], keys: ['KeyW'] },
  cockpithelico: { fly: ['helico', 10, 38, 120, 3.2, 22], inside: true, keys: ['KeyW'] },
  volavion: { fly: ['avion', -90, 46, 110, 2.0, 48], look: [0.7, 0.12], keys: ['KeyD'] },
  cockpitavion: { weather: 'soir', fly: ['avion', 60, 55, 190, 3.4, 48], inside: true, keys: [] },
  eau: { weather: 'aube', fly: ['avion', 4, 0, 90, 0.1, 17], look: [2.5, 0.08], keys: ['ShiftLeft'] },
  rasmer: { fly: ['helico', -60, 4.5, 110, 1.9, 9], look: [0.9, 0.16], keys: [] },
  amerri: { weather: 'aube', fly: ['helico', -30, 0.2, 112, 0.6, 0], look: [2.4, 0.12], keys: ['KeyC'] },
  nage: { player: [-14, 62, 1.6, 0.3, 4], keys: ['KeyW'] },
};

async function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const quality = ['low', 'med', 'high', 'ultra'].includes(params.get('q')) ? params.get('q') : 'high';
  // définition de l'image : 4K par défaut quel que soit l'écran ; la définition de calcul s'adapte à la carte graphique
  const outRatio = () => ({ low: Math.min(1, devicePixelRatio), med: devicePixelRatio, high: 0, ultra: 0 }[quality]) || Math.max(devicePixelRatio, Math.min(3840 / innerWidth, Math.sqrt(3840 * 2160 / (innerWidth * innerHeight))));
  renderer.setPixelRatio(outRatio()); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);
  setAniso(Math.min(16, renderer.capabilities.getMaxAnisotropy()));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.15, 9000), world = new World();
  let mark = null; const step0 = async s => { if (mark) performance.measure(mark, mark); performance.mark(mark = s); $('label').textContent = s; await new Promise(r => setTimeout(r, 0)); };

  await step0('Textures…'); const T = await makeTextures({ low: 1024, med: 2048, high: 2048, ultra: 4096 }[quality], renderer), M = makeMaterials(T);
  await step0('Île…'); const terrain = buildTerrain(scene, T);
  const ocean = createOcean(scene, terrain.heightTex, quality), sky = createSky(scene, renderer, ocean, M, quality);
  await step0('Village…'); const village = buildVillage(scene, M, world);
  await step0('Végétation…'); const veg = buildVegetation(scene, T, M, world, village.occupied, quality);
  const top = bakeObstacles(renderer, scene); world.isles = [[0, -8, 118, 92], ...ISLETS.map(s => [s.x, s.z, s.r, s.r])];
  await step0('Personnage…'); buildLife(scene, world);
  const player = createPlayer(scene, camera, world, renderer.domElement);
  player.holder.traverse(o => { for (const m of o.material ? [o.material].flat() : []) if (m.isMeshStandardMaterial) define(m, 'MASQUE', '0.5'); });
  await step0('Appareils…'); bakeLamps();
  const pipe = createPipeline(renderer, scene, camera, sky, quality), S = pipe.state, flight = createFlight(scene, camera, renderer.domElement, world, player, sky, pipe, top); S.movers = [flight.helico.model.group, player.holder, flight.avion.model.group];
  await step0('Lumières…'); enhance(scene); sky.onBolt = () => world.onBolt?.();
  S.scale = { low: 0.67, med: 0.8, high: 0.6, ultra: 1 }[quality];
  const resize = () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(outRatio()); renderer.setSize(innerWidth, innerHeight); const b = renderer.getDrawingBufferSize(new THREE.Vector2()); pipe.setSize(b.x, b.y); };
  addEventListener('resize', resize); resize();

  const setWeather = n => { sky.set(n); S.reset = true; };
  setWeather(PRESETS[params.get('weather')] ? params.get('weather') : 'jour');
  renderer.setRenderTarget(pipe.targets.scene); await renderer.compileAsync(scene, camera); renderer.setRenderTarget(null);
  let current = null, t = 0, last = performance.now(), fps = 60;
  addEventListener('keydown', e => {
    const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
    if (i >= 0) setWeather(['jour', 'soir', 'tempete', 'nuit', 'aube'][i]);
    if (e.code === 'KeyT' && !e.repeat) { const on = !sky.cycle; if (on && sky.state.rain) setWeather('jour'); sky.cycle = on; }
    if (e.code === 'KeyE' && !e.repeat) flight.active ? flight.leave() : current?.action();
    if (e.code === 'KeyH') $('hud').hidden = !$('hud').hidden;
  });
  const step = dt => {
    t += dt; sea.time = t; G.gTime.value = t;
    const walk = player.update(dt), focus = flight.update(dt, t) ?? walk;
    for (const u of world.updaters) u(dt, t, sky.preset.rain);
    const fwd = camera.getWorldDirection(new THREE.Vector3()), alt = Math.max(0, camera.position.y - 6);
    const wide = 38 + Math.min(52, alt * 0.7), aim = player.state.free ? camera.position.clone().addScaledVector(fwd, Math.min(wide * 0.8, alt * 1.5 + 14)) : focus.clone().addScaledVector(fwd, flight.active ? wide * 0.35 : 10);
    aim.y = clamp(aim.y, 0, 60);
    sky.update(dt, t, camera, aim, wide); ocean.update(camera, t, sky); veg.update(t, 0.6 + sky.preset.rain * 2.5, camera);
    current = null;
    if (!player.state.free && !flight.active) { let best = 1e9; for (const it of world.interactables) { const d = Math.hypot(it.x - player.state.pos.x, it.z - player.state.pos.z); if (d < it.r && d < best) { best = d; current = it; } } }
    $('prompt').hidden = !current; if (current) $('prompt').textContent = `E — ${current.label()}`;
    renderer.info.reset();
    const calm = (1 - smoothstep(0.2, 0.8, sky.preset.amp)) * smoothstep(130, 60, camera.position.y);
    if (quality !== 'low') ocean.reflect(renderer, camera, calm * 0.92, quality === 'ultra' ? 0.5 : 0.36, [sky.rain, ...veg.lawns]);
    pipe.render(dt);
  };
  // la définition de calcul suit la charge : descend vite si l'image saccade, remonte prudemment
  const STEPS = [0.4, 0.5, 0.6, 0.7, 0.85, 1]; let load = 16, hold = 90, ceiling = STEPS.length;
  const adapt = ms => {
    if (quality !== 'high' || ms > 200) return;
    load += (ms - load) * 0.06; if (--hold > 0) return;
    const i = STEPS.indexOf(S.scale);
    if (load > 21 && i > 0) { ceiling = i; pipe.setScale(STEPS[i - 1]); hold = 70; } else if (load < 17.3 && i + 1 < Math.min(STEPS.length, ceiling)) { pipe.setScale(STEPS[i + 1]); hold = 150; }
  };
  const loop = () => { const now = performance.now(), ms = now - last, dt = Math.min(0.05, ms / 1000); last = now; fps = fps * 0.95 + 0.05 * 1000 / Math.max(ms, 1); adapt(ms); step(dt); $('status').textContent = `${Math.round(fps)} images/s · ${S.out.x}×${S.out.y} · calcul ${Math.round(S.scale * 100)} %`; };
  renderer.setAnimationLoop(loop);

  window.GAME = {
    renderer, scene, camera, world, player, sky, pipe, flight, top, setWeather,
    view(name) {
      const v = VIEWS[name]; if (!v) throw new Error('vue inconnue ' + name);
      if (flight.active) { flight.active.grounded = true; flight.active.vel.set(0, 0, 0); player.leave(3, 2, 25, 0.5); flight.release(); } setWeather(v.weather || 'jour'); player.setKeys([]);
      if (v.fly) { const [n, x, y, z, yaw, sp] = v.fly, c = flight[n]; flight.board(c); flight.place(c, x, y, z, yaw, sp); c.lamp = !!v.lamp; flight.setKeys(v.keys); if (v.look) Object.assign(flight.look, { yaw: v.look[0], pitch: v.look[1], idle: -99 }); flight.cockpit = !!v.inside; return; }
      if (v.player) { const [x, z, yaw, pitch, dist] = v.player; player.state.free = false; player.teleport(x, z, yaw); Object.assign(player.state, { pitch, dist, yaw: v.camYaw ?? yaw }); if (v.keys) player.setKeys(v.keys); }
      else { if (v.at) { player.state.free = false; player.teleport(...v.at); } const [a, b] = v.cam; player.state.free = true; player.state.freePos.set(...a); const d = new THREE.Vector3(...b).sub(player.state.freePos).normalize(); player.state.yaw = Math.atan2(d.x, d.z); player.state.pitch = -Math.asin(d.y); }
    },
    stats() { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, trees: veg.count, quality, scale: S.scale, out: [S.out.x, S.out.y] }; },
    advance(n, dt = 1 / 30) { for (let i = 0; i < n; i++) step(dt); },
    stop() { renderer.setAnimationLoop(null); }, start() { last = performance.now(); renderer.setAnimationLoop(loop); },
  };
  await step0('Prêt');
  if (params.has('view')) GAME.view(params.get('view'));
  $('loading').hidden = true; $('hud').hidden = false; window.__ready = true;
}
start().catch(e => { console.error(e); $('label').textContent = 'Erreur : ' + e.message; window.__error = String(e.stack || e); });
