// Carte des sommets : toits, arbres, mâts et rochers vus du dessus par le GPU, relus une fois pour les collisions en vol.
import * as THREE from 'three';
import { WORLD, ISLETS, heightAt } from './layout.js';

export function bakeObstacles(renderer, scene) {
  const areas = [{ x0: WORLD.x0, x1: WORLD.x1, z0: WORLD.z0, z1: WORLD.z1, res: 0.5 }, ...ISLETS.map(s => ({ x0: s.x - s.r * 1.5, x1: s.x + s.r * 1.5, z0: s.z - s.r * 1.5, z1: s.z + s.r * 1.5, res: 1 }))];
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying float vY; void main(){ vec4 p = vec4(position, 1.0);
    #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    #endif
    p = modelMatrix * p; vY = p.y; gl_Position = projectionMatrix * viewMatrix * p; }`, fragmentShader: 'varying float vY; void main(){ gl_FragColor = vec4(vY, 0.0, 0.0, 1.0); }' });
  const hidden = []; scene.traverse(o => { if (o.visible && (o.userData.mobile || o.userData.ciel || o.isLineSegments || o.isSprite)) { o.visible = false; hidden.push(o); } });
  const auto = renderer.shadowMap.autoUpdate, clear = renderer.getClearColor(new THREE.Color()); renderer.shadowMap.autoUpdate = false; scene.overrideMaterial = mat; renderer.setClearColor(new THREE.Color(0, 0, 0), 1);
  for (const a of areas) {
    a.w = Math.round((a.x1 - a.x0) / a.res); a.h = Math.round((a.z1 - a.z0) / a.res);
    const cam = new THREE.OrthographicCamera((a.x0 - a.x1) / 2, (a.x1 - a.x0) / 2, (a.z1 - a.z0) / 2, (a.z0 - a.z1) / 2, 1, 300), rt = new THREE.WebGLRenderTarget(a.w, a.h, { type: THREE.FloatType });
    cam.position.set((a.x0 + a.x1) / 2, 200, (a.z0 + a.z1) / 2); cam.up.set(0, 0, -1); cam.lookAt(cam.position.x, 0, cam.position.z); cam.updateMatrixWorld();
    const px = new Float32Array(a.w * a.h * 4); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, a.w, a.h, px);
    a.top = new Float32Array(a.w * a.h); for (let i = 0; i < a.top.length; i++) a.top[i] = px[i * 4]; rt.dispose();
  }
  renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = auto; renderer.setClearColor(clear, 1); scene.overrideMaterial = null; for (const o of hidden) o.visible = true; mat.dispose();
  /** Altitude du point le plus haut à cet endroit (relief compris). */
  return (x, z) => {
    const g = heightAt(x, z);
    for (const a of areas) if (x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1) { const i = Math.min(a.w - 1, (x - a.x0) / a.res | 0), j = Math.min(a.h - 1, (a.z1 - z) / a.res | 0); return Math.max(g, a.top[j * a.w + i]); }
    return g;
  };
}
