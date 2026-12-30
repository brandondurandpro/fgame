// HDR scene render (MSAA) + depth-based ambient occlusion, bloom, tone mapping.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

class SceneAOPass extends Pass {
  constructor(scene, camera, quality) {
    super();
    this.scene = scene; this.camera = camera; this.needsSwap = true;
    this.samples = quality === 'ultra' ? 20 : quality === 'high' ? 16 : 10;
    this.enabledAO = quality !== 'low';
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality === 'low' ? 0 : 4 });
    this.rt.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);
    this.ao = new THREE.WebGLRenderTarget(1, 1);
    this.aoQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() } },
      vertexShader: VS,
      fragmentShader: `
        uniform sampler2D tDepth; uniform mat4 uProj, uProjInv; varying vec2 vUv;
        vec3 viewPos(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
        void main(){
          float d = texture2D(tDepth, vUv).x;
          if (d >= 0.99999) { gl_FragColor = vec4(1.0); return; }
          vec3 P = viewPos(vUv);
          vec3 N = normalize(cross(dFdx(P), dFdy(P)));
          float radius = clamp(-P.z * 0.05, 0.35, 1.6);
          float rScreen = radius * uProj[1][1] / (-P.z) * 0.5;
          float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float occ = 0.0;
          for (int i = 0; i < ${this.samples}; i++) {
            float t = (float(i) + noise) / float(${this.samples});
            float a = float(i) * 2.39996 + noise * 6.283;
            vec2 uv = vUv + vec2(cos(a) * uProj[0][0] / uProj[1][1], sin(a)) * t * rScreen;
            vec3 v = viewPos(uv) - P;
            float l = length(v);
            occ += max(dot(N, v / max(l, 1e-4)) - 0.08, 0.0) * smoothstep(radius * 2.0, radius * 0.4, l);
          }
          float ao = 1.0 - occ / float(${this.samples}) * 1.9;
          ao = mix(clamp(ao, 0.0, 1.0), 1.0, smoothstep(120.0, 260.0, -P.z));
          gl_FragColor = vec4(vec3(ao), 1.0);
        }`,
    }));
    this.mixQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, tAO: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uOn: { value: 1 } },
      vertexShader: VS,
      fragmentShader: `
        uniform sampler2D tColor, tAO, tDepth; uniform vec2 uTexel; uniform float uNear, uOn; varying vec2 vUv;
        float lin(vec2 uv){ return uNear / max(1.0 - texture2D(tDepth, uv).x, 1e-7); }
        void main(){
          vec4 c = texture2D(tColor, vUv);
          if (uOn > 0.5) {
            float z = lin(vUv), sum = 0.0, w = 0.0;
            for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) {
              vec2 uv = vUv + (vec2(i, j) + 0.5) * uTexel;
              float k = exp(-abs(lin(uv) - z) / (0.02 * z + 0.05));
              sum += texture2D(tAO, uv).r * k; w += k;
            }
            c.rgb *= w > 0.001 ? sum / w : 1.0;
          }
          gl_FragColor = c;
        }`,
    }));
  }
  setSize(w, h) {
    this.rt.setSize(w, h);
    this.ao.setSize(w >> 1, h >> 1);
    this.mixQuad.material.uniforms.uTexel.value.set(2 / w, 2 / h);
  }
  render(renderer, writeBuffer) {
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    const a = this.aoQuad.material.uniforms, m = this.mixQuad.material.uniforms;
    if (this.enabledAO) {
      a.tDepth.value = this.rt.depthTexture;
      a.uProj.value.copy(this.camera.projectionMatrix);
      a.uProjInv.value.copy(this.camera.projectionMatrixInverse);
      renderer.setRenderTarget(this.ao);
      this.aoQuad.render(renderer);
    }
    m.tColor.value = this.rt.texture; m.tAO.value = this.ao.texture; m.tDepth.value = this.rt.depthTexture;
    m.uNear.value = this.camera.near; m.uOn.value = this.enabledAO ? 1 : 0;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.mixQuad.render(renderer);
  }
}

export function createComposer(renderer, scene, camera, quality) {
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
  composer.addPass(new SceneAOPass(scene, camera, quality));
  if (quality !== 'low') composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.16, 0.45, 1.6));
  composer.addPass(new OutputPass());
  return composer;
}
