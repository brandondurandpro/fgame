// Ciel : dégradé, brume d'horizon (la même couleur que le brouillard), soleil voilé et quelques nuages.
import * as THREE from 'three';
import { rng } from '../../src/util.js';

export const HORIZON = new THREE.Color(0xa6c1d3);
export const SOLEIL = new THREE.Vector3(-0.76, 0.46, 0.3).normalize();

/** Bruit blanc répétable, lissé par le filtrage de la texture. */
function grain() {
  const r = rng(31), data = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < data.length; i++) data[i] = r() * 256;
  const t = new THREE.DataTexture(data, 256, 256); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
const GRAIN = grain();

export function creerCiel(nuages = 1, octaves = 6) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uH: { value: HORIZON }, uMid: { value: new THREE.Color(0x5b8fbd) }, uTop: { value: new THREE.Color(0x24507f) }, uSun: { value: SOLEIL }, tN: { value: GRAIN }, uN: { value: nuages } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform vec3 uH, uMid, uTop, uSun; uniform sampler2D tN; uniform float uN; varying vec3 vW;
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return textureLod(tN, (i + f + 0.5) / 256.0, 0.0).r; }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < ${octaves}; i++) { s += a * noise(p); p = p * 2.13 + 3.1; a *= 0.52; } return s; }
      void main(){
        vec3 d = normalize(vW - cameraPosition);
        float h = max(d.y, 0.0);
        vec3 c = mix(uH, uMid, smoothstep(0.0, 0.13, h));
        c = mix(c, uTop, smoothstep(0.1, 0.55, h));
        vec2 p = d.xz / (h + 0.07);
        float n = fbm(p * 0.75 + vec2(11.0, 4.0)) + (fbm(p * 3.2) - 0.5) * 0.28;
        float nuage = smoothstep(0.55, 0.86, n + d.x * 0.07) * smoothstep(0.02, 0.11, h);
        c = mix(c, vec3(0.78, 0.82, 0.86), nuage * 0.8 * uN);
        float s = max(dot(d, uSun), 0.0);
        c += vec3(1.0, 0.9, 0.72) * (pow(s, 900.0) * 3.0 + pow(s, 8.0) * 0.12);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const ciel = new THREE.Mesh(new THREE.SphereGeometry(30000, 32, 16), m);
  ciel.frustumCulled = false; ciel.renderOrder = -1;
  return ciel;
}
