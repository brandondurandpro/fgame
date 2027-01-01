// Néréide : une cité sur l'océan, à survoler librement.
import * as THREE from 'three';
import { clamp } from '../../src/util.js';
import { creerCiel, HORIZON, SOLEIL } from './ciel.js';
import { creerMer } from './mer.js';
import { batirCite } from './cite.js';

const params = new URLSearchParams(location.search), $ = id => document.getElementById(id);
const VIEWS = {
  reference: { cam: [0, 390, 1800], vers: [0, 60.5, 0] },
  rasante: { cam: [-720, 34, 780], vers: [0, 120, 0] },
  centre: { cam: [430, 215, 650], vers: [-20, 195, -20] },
  pres: null,   // cadré sur un pont et un jardin réellement construits
};

async function start() {
  const q = ['low', 'med', 'high'].includes(params.get('q')) ? params.get('q') : 'high';
  const renderer = new THREE.WebGLRenderer({ antialias: q !== 'low', powerPreference: 'high-performance' });
  const ratio = () => ({ low: 0.75, med: 1, high: Math.min(devicePixelRatio, 2) })[q];
  renderer.setPixelRatio(ratio()); renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = q !== 'low'; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; renderer.info.autoReset = false;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 3, 70000);
  scene.fog = new THREE.FogExp2(HORIZON, 0.000115);
  const step0 = async s => { $('label').textContent = s; await new Promise(res => setTimeout(res, 0)); };

  await step0('Ciel…');
  // deux voûtes : la mer ne reflète que la première (calque 0), sans nuages, pour rester d'un bleu uni
  const ciel = creerCiel(0), nuages = creerCiel(1); nuages.layers.set(1); nuages.renderOrder = -0.5; camera.layers.enable(1); scene.add(ciel, nuages);
  // environnement : le ciel lui-même, pour que le métal le reflète
  const pmrem = new THREE.PMREMGenerator(renderer), env = new THREE.Scene(); env.add(creerCiel(1));
  scene.environment = pmrem.fromScene(env, 0, 1, 60000).texture; scene.environmentIntensity = 0.6; pmrem.dispose();

  const soleil = new THREE.DirectionalLight(0xffe7c8, 6.2);
  soleil.position.copy(SOLEIL).multiplyScalar(2200); soleil.castShadow = true;
  Object.assign(soleil.shadow.camera, { left: -960, right: 960, top: 960, bottom: -960, near: 800, far: 3800 });
  soleil.shadow.mapSize.setScalar(q === 'high' ? 4096 : 2048); soleil.shadow.bias = -0.0002; soleil.shadow.normalBias = 0.5;
  scene.add(soleil, new THREE.HemisphereLight(0xb4d2f0, 0x3a4c60, 0.75));

  await step0('Océan…'); const mer = creerMer(scene, q);
  await step0('Cité…'); const cite = batirCite(scene, q, Math.min(8, renderer.capabilities.getMaxAnisotropy()));

  // --- caméra libre ---
  const etat = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, vitesse: 140 }, keys = new Set();
  VIEWS.pres = cite.pres;
  const view = name => {
    const v = typeof name === 'object' ? name : VIEWS[name]; if (!v) throw new Error('vue inconnue ' + name);
    etat.pos.set(...v.cam); const d = new THREE.Vector3(...v.vers).sub(etat.pos).normalize();
    etat.yaw = Math.atan2(-d.x, -d.z); etat.pitch = Math.asin(d.y); keys.clear();
  };
  view('reference');
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey) return;
    keys.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (i >= 0) view(Object.keys(VIEWS)[i]);
    if (e.code === 'KeyH') $('hud').hidden = !$('hud').hidden;
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  renderer.domElement.addEventListener('click', () => renderer.domElement.requestPointerLock());
  addEventListener('mousemove', e => {
    if (document.pointerLockElement !== renderer.domElement) return;
    etat.yaw -= e.movementX * 0.0022; etat.pitch = clamp(etat.pitch - e.movementY * 0.0022, -1.5, 1.5);
  });
  addEventListener('wheel', e => { etat.vitesse = clamp(etat.vitesse * (e.deltaY < 0 ? 1.15 : 0.87), 20, 900); });

  const resize = () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(ratio()); renderer.setSize(innerWidth, innerHeight); };
  addEventListener('resize', resize);

  let t = 0, last = performance.now(), fps = 60;
  const k = (...codes) => codes.some(c => keys.has(c)) ? 1 : 0;
  const step = dt => {
    t += dt;
    const av = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), cote = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), haut = k('Space') - k('KeyC');
    const v = etat.vitesse * (k('ShiftLeft', 'ShiftRight') ? 4 : 1) * dt, cp = Math.cos(etat.pitch), sy = Math.sin(etat.yaw), cy = Math.cos(etat.yaw);
    etat.pos.x += (-sy * cp * av + cy * cote) * v; etat.pos.z += (-cy * cp * av - sy * cote) * v; etat.pos.y += (Math.sin(etat.pitch) * av + haut) * v;
    etat.pos.y = clamp(etat.pos.y, 4, 2500); etat.pos.x = clamp(etat.pos.x, -6000, 6000); etat.pos.z = clamp(etat.pos.z, -6000, 6000);
    camera.position.copy(etat.pos); camera.rotation.set(etat.pitch, etat.yaw, 0, 'YXZ');
    ciel.position.copy(camera.position); nuages.position.copy(camera.position); mer(t);
    renderer.info.reset(); renderer.render(scene, camera);
  };
  await step0('Lumières…');
  renderer.shadowMap.needsUpdate = true; await renderer.compileAsync(scene, camera); step(0);

  const loop = () => {
    const now = performance.now(), ms = now - last; last = now; fps = fps * 0.95 + 0.05 * 1000 / Math.max(ms, 1);
    step(Math.min(0.05, ms / 1000)); $('status').textContent = `${Math.round(fps)} images/s · qualité ${q}`;
  };
  renderer.setAnimationLoop(loop);

  window.GAME = {
    renderer, scene, camera, view, cite,
    advance(n, dt = 1 / 30) { for (let i = 0; i < n; i++) step(dt); },
    stats() { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ...cite.stats, quality: q }; },
    stop() { renderer.setAnimationLoop(null); }, start() { last = performance.now(); renderer.setAnimationLoop(loop); },
  };
  if (params.has('view')) view(params.get('view'));
  $('loading').hidden = true; $('hud').hidden = false; window.__ready = true;
}
start().catch(e => { console.error(e); $('label').textContent = 'Erreur : ' + e.message; window.__error = String(e.stack || e); });
