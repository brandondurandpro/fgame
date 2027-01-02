// La chaîne d'images des niveaux haute et ultra : la scène est dessinée dans une cible, puis occlusion ambiante,
// halo, anticrénelage et étalonnage. En basse et moyenne, rien de tout cela : on dessine directement à l'écran.
//
// La cible se fait passer pour l'écran (isXRRenderTarget + sRGB) : les matières y appliquent leur exposition et leur
// mappage des tons et les mélanges se font comme à l'écran. Les couleurs sont donc celles du rendu direct, scène par
// scène, bien que chaque monde ait sa propre exposition. En demi-flottants : les lueurs cumulées dépassent 1.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const passe = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false }));
const U = v => ({ value: v });

/** Les échelles de l'occlusion : rayon = distance × k borné à [min, max] mètres, éteinte au-delà de `fin`. */
export const OCCLUSION = {
  salle: { k: 0.08, min: 0.25, max: 1.3, fin: 180, force: 0.95 },
  ville: { k: 0.018, min: 2.5, max: 16, fin: 4500, force: 1.1 },
  planete: { k: 0.05, min: 0.3, max: 3, fin: 260, force: 1.1 },
  abysses: { k: 0.06, min: 0.25, max: 1.2, fin: 32, force: 0.75 },   // éteinte tôt : au loin elle salirait le bleu de l'eau
};

/**
 * three dimensionne les particules d'après la toile, pas d'après la cible où l'on dessine : sur-échantillonnées, elles
 * seraient deux fois trop petites. On corrige leur taille juste avant chaque dessin.
 */
function ajusterParticules() {
  const toile = new THREE.Vector2();
  THREE.Points.prototype.onBeforeRender = function (renderer, scene, camera, geometry, material) {
    const cible = renderer.getRenderTarget();
    material.userData.taille ??= material.size;
    material.size = material.userData.taille * (cible ? cible.height / renderer.getDrawingBufferSize(toile).y : 1);
  };
}

export function creerRendu(renderer, effets) {
  if (effets?.surech) ajusterParticules();
  const ecran = new THREE.Vector2();
  const interne = () => {
    renderer.getDrawingBufferSize(ecran);
    // sur-échantillonnage : jusqu'à la définition visée, au plus le double de la fenêtre
    const k = effets?.surech ? THREE.MathUtils.clamp(Math.sqrt(effets.surech / (ecran.x * ecran.y)), 1, 2) : 1;
    return [Math.round(ecran.x * k), Math.round(ecran.y * k)];
  };
  // amorcer : un dessin d'un seul pixel dans la cible de la scène, pour que le pilote graphique achève un nuanceur
  // avant qu'on en ait besoin
  if (!effets) return {
    image: dessiner => dessiner(), taille: () => interne().join('x'), dispose() { },
    amorcer(dessiner) { renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); dessiner(); renderer.setScissorTest(false); },
  };

  const cibleSimple = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const scene = cibleSimple({ depthBuffer: true, samples: effets.msaa });
  scene.texture.colorSpace = THREE.SRGBColorSpace;
  scene.isXRRenderTarget = true;
  const a = cibleSimple(), b = effets.smaa ? cibleSimple() : null;
  const halo = effets.halo ? new UnrealBloomPass(new THREE.Vector2(256, 256), effets.halo, 0.35, 0.98) : null;
  const smaa = effets.smaa ? new SMAAPass() : null;

  let ao = null, flou = null, cibleAO = null;
  if (effets.occlusion) {
    scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    cibleAO = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    ao = passe({ tDepth: U(scene.depthTexture), uProj: U(new THREE.Matrix4()), uProjInv: U(new THREE.Matrix4()), uTexel: U(new THREE.Vector2()), uK: U(0.05), uMin: U(0.3), uMax: U(2), uFin: U(200), uForce: U(1) }, `
      uniform sampler2D tDepth; uniform mat4 uProj, uProjInv; uniform vec2 uTexel; uniform float uK, uMin, uMax, uFin, uForce; varying vec2 vUv;
      vec3 vue(vec2 uv) {
        // à demi-définition, vUv tombe sur la frontière entre deux texels : sans ce quart de décalage, l'arrondi rayait les sols
        vec2 n = vec2(textureSize(tDepth, 0)); uv = (floor(uv * n - 0.25) + 0.5) / n;
        vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0, 1.0); return p.xyz / p.w;
      }
      void main() {
        if (textureLod(tDepth, vUv, 0.0).x >= 1.0) { gl_FragColor = vec4(1.0); return; }
        vec3 P = vue(vUv);
        vec3 g = vue(vUv - vec2(uTexel.x, 0.0)), d = vue(vUv + vec2(uTexel.x, 0.0)), bas = vue(vUv - vec2(0.0, uTexel.y)), haut = vue(vUv + vec2(0.0, uTexel.y));
        vec3 N = normalize(cross(abs(d.z - P.z) < abs(g.z - P.z) ? d - P : P - g, abs(haut.z - P.z) < abs(bas.z - P.z) ? haut - P : P - bas));
        float rayon = clamp(-P.z * uK, uMin, uMax), r = min(rayon * uProj[1][1] / -P.z * 0.5, 0.18);
        float bruit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        P += N * -P.z * 0.001;
        float occ = 0.0;
        // horizons : trois tranches, les deux côtés, cinq pas resserrés près du point
        for (int s = 0; s < 3; s++) {
          float an = (float(s) + bruit) * 1.0471976; vec2 dir = vec2(cos(an) * uProj[0][0] / uProj[1][1], sin(an));
          for (int c = -1; c <= 1; c += 2) {
            float h = 0.0;
            for (int i = 0; i < 5; i++) {
              float t = (float(i) + fract(bruit * 7.0 + float(s) * 0.37) + 0.15) / 5.0;
              vec3 v = vue(vUv + dir * float(c) * t * t * r) - P; float l = length(v);
              h = max(h, (dot(N, v) / max(l, 1e-4) - 0.08) * smoothstep(rayon * 1.7, rayon * 0.4, l));
            }
            occ += h;
          }
        }
        float o = clamp(1.0 - occ / 6.0 * uForce, 0.0, 1.0);
        gl_FragColor = vec4(vec3(mix(o, 1.0, smoothstep(uFin * 0.5, uFin, -P.z))), 1.0);
      }`);
    // débruitage : moyenne 3 x 3 qui ne traverse pas les arêtes, puis assombrissement de l'image (codée en sRGB)
    flou = passe({ tImage: U(scene.texture), tAO: U(cibleAO.texture), tDepth: U(scene.depthTexture), uTexel: U(new THREE.Vector2()), uProj: ao.material.uniforms.uProj }, `
      uniform sampler2D tImage, tAO, tDepth; uniform vec2 uTexel; uniform mat4 uProj; varying vec2 vUv;
      float loin(vec2 uv) { return uProj[3][2] / (textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0 + uProj[2][2]); }
      void main() {
        vec4 c = texture2D(tImage, vUv);
        if (textureLod(tDepth, vUv, 0.0).x < 1.0) {
          float z = loin(vUv), somme = 0.0, poids = 0.0;
          for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
            vec2 uv = vUv + vec2(i, j) * uTexel * 1.25;
            float k = exp(-abs(loin(uv) - z) / (0.015 * abs(z) + 0.02)) + 1e-4;
            somme += texture2D(tAO, uv).r * k; poids += k;
          }
          float o = somme / poids, vif = smoothstep(0.85, 1.1, dot(c.rgb, vec3(0.299, 0.587, 0.114)));   // les lampes ne s'assombrissent pas
          c.rgb *= pow(mix(o, 1.0, vif), 1.0 / 2.2);
        }
        gl_FragColor = vec4(min(c.rgb, vec3(1.35)), 1.0);      // les faisceaux cumulés ne doivent pas noyer le halo
      }`);
  }
  const copie = passe({ tImage: U(null) }, 'uniform sampler2D tImage; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(tImage, vUv).rgb, vec3(1.35)), 1.0); }');
  // dernière passe, vers l'écran : réduction (quatre prises), léger étalonnage et tramage contre les bandes des ciels
  const fin = passe({ tImage: U(null), uPas: U(new THREE.Vector2()), uEtal: U(effets.etalonnage ? 1 : 0) }, `
    uniform sampler2D tImage; uniform vec2 uPas; uniform float uEtal; varying vec2 vUv;
    void main() {
      vec3 c = 0.25 * (texture2D(tImage, vUv + uPas).rgb + texture2D(tImage, vUv - uPas).rgb
        + texture2D(tImage, vUv + vec2(uPas.x, -uPas.y)).rgb + texture2D(tImage, vUv - vec2(uPas.x, -uPas.y)).rgb);
      c = clamp(c, 0.0, 1.0);
      if (uEtal > 0.5) {
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.07);                                        // contraste doux
        c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.04);                       // saturation
        vec2 d = vUv - 0.5; c *= 1.0 - 0.09 * smoothstep(0.25, 0.65, dot(d, d) * 1.6);    // coins à peine fermés
        c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
      }
      gl_FragColor = vec4(c, 1.0);
    }`);

  let W = 0, H = 0;
  function ajuster() {
    const [w, h] = interne();
    if (w !== W || h !== H) {
      W = w; H = h;
      const n = w * h > 5e6 ? Math.min(effets.msaa, 2) : effets.msaa;
      if (scene.samples !== n) { scene.samples = n; scene.dispose(); }
      scene.setSize(w, h); a.setSize(w, h); b?.setSize(w, h);
      halo?.setSize(w, h); smaa?.setSize(w, h);
      if (ao) {
        cibleAO.setSize(w >> 1, h >> 1);
        ao.material.uniforms.uTexel.value.set(1 / w, 1 / h); flou.material.uniforms.uTexel.value.set(2 / w, 2 / h);
      }
    }
    // quatre prises au quart d'un pixel d'écran quand on réduit ; une seule (au même endroit) sinon
    const e = w > ecran.x ? 0.25 : 0;
    fin.material.uniforms.uPas.value.set(e / ecran.x, e / ecran.y);
  }
  const vers = (cible, quad) => { renderer.setRenderTarget(cible); quad.render(renderer); };

  return {
    /** Dessine une image : `dessiner` remplit la cible courante avec `camera` ; `echelle` règle l'occlusion. */
    image(dessiner, camera, echelle = OCCLUSION.salle) {
      ajuster();
      renderer.setRenderTarget(scene);
      dessiner();
      if (ao) {
        const u = ao.material.uniforms;
        u.uProj.value.copy(camera.projectionMatrix); u.uProjInv.value.copy(camera.projectionMatrixInverse);
        u.uK.value = echelle.k; u.uMin.value = echelle.min; u.uMax.value = echelle.max; u.uFin.value = echelle.fin; u.uForce.value = echelle.force * effets.occlusion;
        vers(cibleAO, ao); vers(a, flou);
      } else { copie.material.uniforms.tImage.value = scene.texture; vers(a, copie); }
      halo?.render(renderer, null, a, 0, false);
      let image = a;
      if (smaa) { smaa.render(renderer, b, a); image = b; }
      fin.material.uniforms.tImage.value = image.texture;
      vers(null, fin);
    },
    taille: () => `${W}x${H}`,
    amorcer(dessiner) {
      ajuster();
      scene.scissorTest = true; scene.scissor.set(0, 0, 1, 1);
      renderer.setRenderTarget(scene); dessiner(); renderer.setRenderTarget(null);
      scene.scissorTest = false;
    },
    dispose() {
      for (const t of [scene, a, b, cibleAO]) t?.dispose();
      scene.depthTexture?.dispose(); halo?.dispose(); smaa?.dispose();
      for (const q of [ao, flou, copie, fin]) { q?.material.dispose(); q?.dispose(); }
    },
  };
}
