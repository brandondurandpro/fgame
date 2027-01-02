// Reflets des dallages polis (ultra) : l'intérieur est redessiné vu de sous le sol, dans une image à demi-définition dont
// les réductions (mipmaps) donnent le flou ; chaque matière de sol l'ajoute selon sa rugosité et l'angle du regard.
import * as THREE from 'three';

export function creerRefletSol(renderer, materiaux) {
  const cible = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
  const vide = new THREE.DataTexture(new Uint8Array(4), 1, 1); vide.needsUpdate = true;
  // uSolY : le plancher de l'étage où l'on est ; les autres sols ne reflètent rien
  const u = { tReflet: { value: vide }, uReflet: { value: new THREE.Matrix4() }, uSolY: { value: -1e6 } };

  for (const m of materiaux) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = 'varying vec3 vReflet;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 pr = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          pr = instanceMatrix * pr;
        #endif
        vReflet = (modelMatrix * pr).xyz;`);
      s.fragmentShader = 'uniform sampler2D tReflet; uniform mat4 uReflet; uniform float uSolY; varying vec3 vReflet;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        if (abs(vReflet.y - uSolY) < 0.03) {
          vec4 q = uReflet * vec4(vReflet.x, uSolY, vReflet.z, 1.0);
          vec3 nm = inverseTransformDirection(normal, viewMatrix);
          vec2 uv = q.xy / q.w + nm.xz * 0.012;
          float lisse = 1.0 - smoothstep(0.3, 0.72, roughnessFactor), niveau = 0.3 + roughnessFactor * 4.0;
          vec2 pas = exp2(niveau) / vec2(textureSize(tReflet, 0)) * 0.6;
          vec4 r = 0.25 * (textureLod(tReflet, uv + pas, niveau) + textureLod(tReflet, uv - pas, niveau)
            + textureLod(tReflet, uv + vec2(pas.x, -pas.y), niveau) + textureLod(tReflet, uv - vec2(pas.x, -pas.y), niveau));
          float f = (0.16 + 0.6 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0)) * lisse * r.a;
          outgoingLight = outgoingLight * (1.0 - 0.2 * f) + min(r.rgb, vec3(4.0)) * f;
        }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'reflet-sol';
    m.needsUpdate = true;
  }

  const virtuelle = new THREE.PerspectiveCamera(), plan = new THREE.Plane(), taille = new THREE.Vector2();
  const oeil = new THREE.Vector3(), vise = new THREE.Vector3(), haut = new THREE.Vector3(), pince = new THREE.Vector4(), q = new THREE.Vector4();
  return {
    /** Avant de dessiner `scene` vue par `camera` : prépare le reflet du plancher à la hauteur `sol` (null : aucun). */
    rendre(scene, camera, sol) {
      if (sol === null) { u.uSolY.value = -1e6; return; }           // étage sans dallage poli
      camera.updateMatrixWorld();
      oeil.setFromMatrixPosition(camera.matrixWorld);
      if (oeil.y <= sol + 0.05) { u.uSolY.value = -1e6; return; }
      renderer.getDrawingBufferSize(taille);
      const w = Math.round(taille.x / 2), h = Math.round(taille.y / 2);
      if (cible.width !== w || cible.height !== h) cible.setSize(w, h);
      // la caméra symétrique par rapport au plancher
      camera.getWorldDirection(vise); haut.set(0, 1, 0).applyQuaternion(camera.quaternion);
      virtuelle.position.set(oeil.x, 2 * sol - oeil.y, oeil.z);
      virtuelle.up.set(haut.x, -haut.y, haut.z);
      virtuelle.lookAt(oeil.x + vise.x, 2 * sol - oeil.y - vise.y, oeil.z + vise.z);
      virtuelle.near = camera.near; virtuelle.far = camera.far; virtuelle.updateMatrixWorld();
      virtuelle.projectionMatrix.copy(camera.projectionMatrix);
      u.uReflet.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(virtuelle.projectionMatrix).multiply(virtuelle.matrixWorldInverse);
      // plan proche oblique : rien de ce qui est sous le plancher n'entre dans le reflet (comme le Reflector de three)
      plan.set(haut.set(0, 1, 0), -sol - 0.01).applyMatrix4(virtuelle.matrixWorldInverse);
      pince.set(plan.normal.x, plan.normal.y, plan.normal.z, plan.constant);
      const p = virtuelle.projectionMatrix.elements;
      q.set((Math.sign(pince.x) + p[8]) / p[0], (Math.sign(pince.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
      pince.multiplyScalar(2 / pince.dot(q));
      p[2] = pince.x; p[6] = pince.y; p[10] = pince.z + 1; p[14] = pince.w;

      const avant = { cible: renderer.getRenderTarget(), auto: renderer.autoClear, alpha: renderer.getClearAlpha() };
      u.tReflet.value = vide; u.uSolY.value = -1e6;                 // la cible ne se lit pas pendant qu'on l'écrit
      renderer.setRenderTarget(cible); renderer.autoClear = true; renderer.setClearAlpha(0);
      renderer.render(scene, virtuelle);
      renderer.setRenderTarget(avant.cible); renderer.autoClear = avant.auto; renderer.setClearAlpha(avant.alpha);
      u.tReflet.value = cible.texture; u.uSolY.value = sol;
    },
    dispose() { cible.dispose(); vide.dispose(); },
  };
}
