// L'eau : une seule couleur et une seule atténuation pour tout ce qui est immergé (la voûte, le fond, la faune, la
// base vue du dehors), les caustiques, les projecteurs et les lampes calculés dans les nuanceurs, la surface vue du
// dessous, les rais de soleil et la neige marine que le courant rassemble en traînées. Aucun nuanceur global de three
// n'est touché : seules les matières passées à mouiller() changent.
import * as THREE from 'three';
import { rng } from '../../../src/util.js';

export const SURFACE = 36;
export const SOLEIL = new THREE.Vector3(0.3, 0.9, 0.28).normalize();
export const COURANT = new THREE.Vector3(1, 0, 0.34).normalize();
export const NPROJ = 16, NLAMP = 72, NBOITES = 16;
// les lampes sont rangées dans une grille de cases de 4 m : chaque fragment ne voit que celles de sa case
const CASE = 4, X0 = -36, Z0 = -60, NX = 19, NZ = 26, PAR_CASE = 12;

/** Caustiques : une grille de rayons réfractée par une houle périodique, dont on compte les impacts. Filaments fins,
 *  répétés sans couture (les ondes ont des nombres d'onde entiers). */
function motif() {
  const N = 512, M = 1024, T = 1024, r = rng(12);
  const SIN = new Float32Array(T); for (let i = 0; i < T; i++) SIN[i] = Math.sin(i / T * Math.PI * 2);
  const ondes = [[3, 1], [1, 4], [-4, 2], [2, -5], [5, 3], [-3, -6], [7, -1], [1, 7], [-6, 5]].map(([kx, ky]) => [kx, ky, r() * T | 0, 0.026 / Math.hypot(kx, ky) ** 1.6]);
  const dens = new Float32Array(N * N);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const u = (i + r()) / M, v = (j + r()) / M;
    let dx = 0, dy = 0;
    for (let k = 0; k < ondes.length; k++) { const o = ondes[k], w = SIN[((o[0] * u + o[1] * v) * T + o[2] + T * 32 | 0) & (T - 1)] * o[3]; dx += w * o[0]; dy += w * o[1]; }
    const x = (u + dx + 1) * N % N, y = (v + dy + 1) * N % N, xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, x1 = (xi + 1) % N, y1 = (yi + 1) % N;
    dens[yi * N + xi] += (1 - fx) * (1 - fy); dens[yi * N + x1] += fx * (1 - fy); dens[y1 * N + xi] += (1 - fx) * fy; dens[y1 * N + x1] += fx * fy;
  }
  const data = new Uint8Array(N * N * 4), moy = M * M / (N * N);
  for (let y = 0, n = 0; y < N; y++) for (let x = 0; x < N; x++, n += 4) {
    let d = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) d += dens[((y + b + N) % N) * N + (x + a + N) % N] * (a && b ? 1 : a || b ? 2 : 4);
    data[n] = data[n + 1] = data[n + 2] = 255 * Math.min(1, Math.max(0, (d / 16 / moy - 0.75) * 0.3)) ** 0.85; data[n + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export const COULEUR = `
  vec3 couleurEau(vec3 d) {
    vec3 c = d.y > 0.0 ? mix(vec3(0.024, 0.235, 0.33), vec3(0.16, 0.58, 0.68), pow(d.y, 0.8))
                       : mix(vec3(0.024, 0.235, 0.33), vec3(0.004, 0.06, 0.125), pow(-d.y, 0.55));
    float s = max(dot(d, uSoleil), 0.0);
    c += vec3(0.14, 0.4, 0.36) * s * s * s * s * s * s * 0.65;
    return c * mix(0.75, 1.12, clamp((cameraPosition.y + 18.0) / 54.0, 0.0, 1.0));
  }
  vec3 noyer(vec3 col, vec3 p) {
    vec3 v = p - cameraPosition; float l = length(v);
    vec3 T = exp(-max(l - 6.0, 0.0) * vec3(0.030, 0.0068, 0.0056));     // le rouge s'éteint le premier
    return col * T + couleurEau(v / max(l, 1e-3)) * (1.0 - T.g);
  }`;

/** L'intérieur du vaisseau, en repère du vaisseau : l'eau n'y entre pas. */
export const DANS_NAVIRE = `
  uniform mat4 uNavireInv; uniform float uNavireOn;
  bool dansNavire(vec3 p) {
    if (uNavireOn < 0.5) return false;
    vec3 q = (uNavireInv * vec4(p, 1.0)).xyz;
    return abs(q.x) < 1.8 && q.y > 0.15 && q.y < 2.8 && q.z < 4.1 && q.z > q.y - 4.95;
  }`;

const DEDANS = DANS_NAVIRE + `
  uniform vec4 uBoites[${NBOITES}]; uniform vec2 uBoitesY[${NBOITES}];
  bool dedans(vec3 p) {
    if (dansNavire(p)) return true;
    for (int i = 0; i < ${NBOITES}; i++)
      if (abs(p.x - uBoites[i].x) < uBoites[i].z && abs(p.z - uBoites[i].y) < uBoites[i].w && p.y > uBoitesY[i].x && p.y < uBoitesY[i].y) return true;
    return false;
  }`;

/** Les lampes (toutes les pièces), calculées dans les nuanceurs : diffus dans e, reflet dans sp. La dernière
 *  composante de la couleur resserre le faisceau vers le bas. Au hangar, le bassin éclaire en plus par-dessous. */
export const LAMPES = `
  uniform vec4 uLampPos[${NLAMP}]; uniform vec4 uLampCol[${NLAMP}]; uniform sampler2D uGrille;
  void lampes(vec3 P, vec3 n, vec3 v, float brillant, inout vec3 e, inout vec3 sp) {
    ivec2 c0 = clamp(ivec2(floor((P.xz - vec2(${X0}.0, ${Z0}.0)) / ${CASE}.0)), ivec2(0), ivec2(${NX - 1}, ${NZ - 1}));
    for (int k = 0; k < ${PAR_CASE}; k++) {
      int i = int(texelFetch(uGrille, ivec2(k, c0.y * ${NX} + c0.x), 0).r * 255.0 + 0.5);
      if (i == 255) break;
      vec3 L = uLampPos[i].xyz - P; float l2 = dot(L, L), p = uLampPos[i].w;
      if (l2 >= p * p) continue;
      vec3 l = L * inversesqrt(max(l2, 1e-4)); float q = 1.0 - l2 / (p * p), nd = max(dot(n, l), 0.0);
      vec3 c = uLampCol[i].rgb * (q * q / (1.0 + l2 * 0.08) * mix(1.0, smoothstep(0.1, 0.85, l.y), uLampCol[i].w));
      e += c * (0.12 + 0.88 * nd);
      sp += c * (pow(max(dot(n, normalize(l + v)), 0.0), brillant) * nd);
    }
    if (P.z < -31.9 && abs(P.x) < 13.2 && P.y < 10.3) {      // le puits de lune renvoie des reflets mouvants
      float d = length(max(abs(P.xz - vec2(0.0, -45.0)) - vec2(5.4, 6.4), 0.0));
      float bas = max(-n.y, 0.0), vers = max(dot(n.xz, normalize(vec2(0.0, -45.0) - P.xz + 1e-4)), 0.0);
      float k = exp(-d * 0.3 - max(P.y, 0.0) * 0.14) * (0.1 + 0.9 * bas + 0.45 * vers);
      vec2 q = vec2(P.x + P.y * 0.8, P.z - P.y * 0.6) * 0.16;
      float c = min(texture2D(uCaust, q + vec2(uT * 0.017, uT * 0.011)).r, texture2D(uCaust, q * 0.83 - vec2(uT * 0.013, -uT * 0.019)).r);
      e += vec3(0.1, 0.55, 0.62) * (0.18 + 1.9 * c) * k;
    }
  }`;

/** Sous le toit : un ciel d'ambiance calculé en trois teintes à la place de la carte d'environnement (bien moins cher). */
export const AMBIANCE = `
  {
    vec3 nw = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
    vec3 rw = transformNormalByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    float ya = mix(rw.y, nw.y, material.roughness);
    vec3 mer = vec3(0.03, 0.24, 0.32);
    irradiance += mix(mer, nw.y > 0.0 ? vec3(0.2, 0.75, 0.8) : vec3(0.012, 0.07, 0.1), abs(nw.y)) * 1.65;
    radiance += mix(mer, ya > 0.0 ? vec3(0.2, 0.75, 0.8) : vec3(0.012, 0.07, 0.1), abs(ya)) * 0.52;
  }`;

const FIN = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

export function creerEau() {
  const vide = (n, T) => Array.from({ length: n }, () => new T());
  const grille = new THREE.DataTexture(new Uint8Array(PAR_CASE * NX * NZ).fill(255), PAR_CASE, NX * NZ, THREE.RedFormat);
  const u = {
    uT: { value: 0 }, uDehors: { value: 0 }, uSoleil: { value: SOLEIL }, uCaust: { value: motif() },
    uProjPos: { value: vide(NPROJ, THREE.Vector4) }, uProjDir: { value: vide(NPROJ, THREE.Vector4) }, uProjCol: { value: vide(NPROJ, THREE.Vector3) },
    uLampPos: { value: vide(NLAMP, THREE.Vector4) }, uLampCol: { value: vide(NLAMP, THREE.Vector4) },
    uBoites: { value: vide(NBOITES, THREE.Vector4) }, uBoitesY: { value: vide(NBOITES, THREE.Vector2) },
    uEchelle: { value: 700 }, uNavireInv: { value: new THREE.Matrix4() }, uNavireOn: { value: 0 },
    // le sol mouillé du hangar : sa carte (ombres, flaques, crasse, peinture), son reflet, l'ombre du vaisseau à quai
    uCarte: { value: null }, uSonde: { value: null }, uSondeOn: { value: 0 }, uQuai: { value: 1 },
    uGrille: { value: grille },
  };
  u.uBoitesY.value.forEach(v => v.set(1, 0));          // boîtes vides tant qu'on ne les remplit pas
  let nLampes = 0, nBoites = 0;

  /** Cône de lumière calculé dans les matières extérieures (pas de vraie lampe : aucun coût pour le reste). */
  function projecteur(i, pos, dir, couleur, portee, demiAngle) {
    u.uProjPos.value[i].set(pos.x, pos.y, pos.z, portee);
    u.uProjDir.value[i].set(dir.x, dir.y, dir.z, Math.cos(demiAngle));
    const c = new THREE.Color(couleur); u.uProjCol.value[i].set(c.r, c.g, c.b);
  }
  /** Lampe d'intérieur : elle n'éclaire que les matières { interieur: true }. cone : 1 = dirigée vers le bas. */
  function lampe(x, y, z, couleur, force, portee, cone = 0) {
    if (nLampes >= NLAMP) throw new Error('trop de lampes');
    const c = new THREE.Color(couleur).multiplyScalar(force * 1.8);     // le ciel et le soleil n'entrent presque plus
    u.uLampPos.value[nLampes].set(x, y, z, portee); u.uLampCol.value[nLampes++].set(c.r, c.g, c.b, cone);
  }
  /** À appeler quand toutes les lampes sont posées : range dans chaque case les plus fortes de celles qui l'atteignent. */
  function rangerLampes() {
    const data = grille.image.data.fill(255);
    let plein = 0;
    for (let cz = 0; cz < NZ; cz++) for (let cx = 0; cx < NX; cx++) {
      const x0 = X0 + cx * CASE, z0 = Z0 + cz * CASE, ici = [];
      for (let i = 0; i < nLampes; i++) {
        const p = u.uLampPos.value[i], c = u.uLampCol.value[i];
        const dx = Math.max(x0 - p.x, 0, p.x - x0 - CASE), dz = Math.max(z0 - p.z, 0, p.z - z0 - CASE), d2 = dx * dx + dz * dz;
        if (d2 >= p.w * p.w) continue;
        const q = 1 - d2 / (p.w * p.w);
        ici.push([i, (c.x + c.y + c.z) * q * q / (1 + d2 * 0.08)]);
      }
      ici.sort((a, b) => b[1] - a[1]);
      plein = Math.max(plein, ici.length);
      ici.slice(0, PAR_CASE).forEach(([i], k) => { data[(cz * NX + cx) * PAR_CASE + k] = i; });
    }
    grille.needsUpdate = true;
    return { lampes: nLampes, parCaseMax: plein };
  }
  /** Volume où l'eau n'entre pas. */
  function boiteSeche(x0, z0, x1, z1, y0, y1) {
    u.uBoites.value[nBoites].set((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2);
    u.uBoitesY.value[nBoites++].set(y0, y1);
  }

  /**
   * Plonge une matière dans l'eau.
   * interieur : ciel et soleil très atténués, éclairée par les lampes, noyée seulement quand la caméra est dehors.
   * sol : le pont mouillé du hangar (carte d'ombres et de flaques, reflet de la sonde).
   * balancement : GLSL qui remplit `vec3 d` (déplacement en mètres, repère monde) à partir de base, h, ph.
   * local : GLSL libre qui modifie `transformed`.
   */
  function mouiller(mat, { interieur = false, caustiques = interieur ? 0 : 1, balancement = '', local = '', sol = false } = {}) {
    mat.fog = false;
    const standard = !!mat.isMeshStandardMaterial;
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      let bouge = local;
      if (balancement) bouge += `
        #ifdef USE_INSTANCING
        { vec3 base = instanceMatrix[3].xyz; float h = position.y; float ph = base.x * 0.13 + base.z * 0.17; vec3 d = vec3(0.0);
          ${balancement}
          transformed += inverse(mat3(instanceMatrix)) * d; }
        #endif`;
      s.vertexShader = 'uniform float uT;\nvarying vec3 vMonde;\n' + s.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + bouge)
        .replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 wm = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              wm = instanceMatrix * wm;
            #endif
            vMonde = (modelMatrix * wm).xyz; }`);
      let f = s.fragmentShader, code = '';
      if (standard) code += `vec3 nm = transformNormalByInverseViewMatrix(normal, viewMatrix);`;
      if (standard && caustiques) code += `
        { vec2 q = vMonde.xz - uSoleil.xz * vMonde.y;
          float fond = max(${SURFACE.toFixed(1)} - vMonde.y, 0.0), flou = smoothstep(25.0, 60.0, fond) * 1.4;
          float a = texture2D(uCaust, q * 0.19 + vec2(uT * 0.031, uT * 0.019), flou).r, b = texture2D(uCaust, q * 0.137 - vec2(uT * 0.026, -uT * 0.034), flou).r;
          float c = (min(a, b) * 1.7 + a * 0.22) * smoothstep(0.45, 0.95, nm.y) * exp(-fond * 0.024) * ${caustiques.toFixed(2)};
          gl_FragColor.rgb += (diffuseColor.rgb * 0.8 + 0.035) * vec3(0.6, 1.0, 0.92) * c * 3.4; }`;
      if (standard && interieur) {
        f = f.replace('#include <lights_fragment_maps>', AMBIANCE).replace('#include <aomap_fragment>', `#include <aomap_fragment>
          reflectedLight.directDiffuse *= 0.1; reflectedLight.directSpecular *= 0.1; reflectedLight.indirectDiffuse *= 0.34; reflectedLight.indirectSpecular *= 0.42;`);
        code += `
        { vec3 e = vec3(0.0), sp = vec3(0.0), v = normalize(cameraPosition - vMonde);
          float brillant = mix(140.0, 6.0, sqrt(roughnessFactor));
          lampes(vMonde, nm, v, brillant, e, sp);
          vec3 f0 = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor);
          gl_FragColor.rgb += (diffuseColor.rgb * (1.0 - metalnessFactor * 0.5) + 0.004) * e + f0 * sp * (brillant * 0.025 + 0.4) * (1.0 - roughnessFactor * 0.7); }`;
      }
      if (sol) {
        f = f.replace('#include <map_fragment>', `#include <map_fragment>
          vec4 carte = texture2D(uCarte, (vMonde.xz - vec2(-13.0, -57.0)) / 26.0);
          float flaque = carte.g;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.29, 0.03), carte.a * 0.85) * carte.b * (1.0 - flaque * 0.45);`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.05, flaque);`)
          .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          metalnessFactor *= 1.0 - flaque * 0.6;`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), flaque * 0.96));`);
        code += `
        { vec3 v = normalize(cameraPosition - vMonde), r = reflect(-v, nm);
          vec3 t = (mix(vec3(-13.0, -0.6, -56.0), vec3(13.0, 10.0, -32.0), step(0.0, r)) - vMonde) / r;
          vec3 d = vMonde + r * min(min(t.x, t.y), t.z) - vec3(0.0, 3.0, -44.0);
          float F = 0.04 + 0.96 * pow(1.0 - max(dot(nm, v), 0.0), 5.0);
          gl_FragColor.rgb += textureLod(uSonde, d, roughnessFactor * 6.5).rgb * mix((F * 0.5 + 0.015) * (1.0 - roughnessFactor), F * 0.85 + 0.07, flaque) * uSondeOn;
          // la rampe posée et la queue du vaisseau : leur ombre part avec lui
          float ombre = smoothstep(1.5, 0.0, length(max(abs(vMonde.xz - vec2(0.0, -38.5)) - vec2(0.7, 0.4), 0.0))) * uQuai;
          gl_FragColor.rgb *= carte.r * (1.0 - 0.55 * ombre * step(-0.05, nm.y)); }`;
      }
      if (standard && !interieur) code += `
        { vec3 e = vec3(0.0);
          for (int i = 0; i < ${NPROJ}; i++) {
            vec3 L = vMonde - uProjPos[i].xyz; float l = length(L), p = uProjPos[i].w;
            if (l >= p) continue;
            vec3 r = L / max(l, 1e-3); float c0 = uProjDir[i].w;
            float a = smoothstep(c0, mix(c0, 1.0, 0.6), dot(r, uProjDir[i].xyz));
            float q = 1.0 - l / p;
            e += uProjCol[i] * a * q * (0.3 + 0.7 * max(dot(nm, -r), 0.0));
          }
          gl_FragColor.rgb += (diffuseColor.rgb * 0.85 + 0.03) * e; }`;
      code += interieur ? `\n if (uDehors > 0.5) gl_FragColor.rgb = noyer(gl_FragColor.rgb, vMonde);` : `\n gl_FragColor.rgb = noyer(gl_FragColor.rgb, vMonde);`;
      s.fragmentShader = `uniform float uT, uDehors; uniform vec3 uSoleil; uniform sampler2D uCaust; varying vec3 vMonde;
        uniform vec4 uProjPos[${NPROJ}]; uniform vec4 uProjDir[${NPROJ}]; uniform vec3 uProjCol[${NPROJ}];
        ${sol ? 'uniform sampler2D uCarte; uniform samplerCube uSonde; uniform float uSondeOn, uQuai;' : ''}
        ${interieur ? LAMPES : ''}
        ${COULEUR}\n` + f.replace('#include <tonemapping_fragment>', `{ ${code} }\n#include <tonemapping_fragment>`);
    };
    const cle = `abysses|${standard}|${interieur}|${caustiques}|${sol}|${balancement}|${local}`;
    mat.customProgramCacheKey = () => cle;
    return mat;
  }

  // ------------------------------------------------------------ le grand bleu
  function voute() {
    const m = new THREE.Mesh(new THREE.SphereGeometry(520, 48, 32), new THREE.ShaderMaterial({
      uniforms: u, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT; uniform vec3 uSoleil; varying vec3 vD; ${COULEUR}
        void main() {
          vec3 d = normalize(vD);
          vec3 c = couleurEau(d);
          // de lentes nappes plus claires : l'eau n'est jamais tout à fait unie
          float a = atan(d.x, d.z);
          c *= 1.0 + 0.09 * sin(a * 7.0 + uT * 0.11 + d.y * 9.0) * sin(a * 3.0 - uT * 0.07) * (1.0 - abs(d.y));
          gl_FragColor = vec4(c, 1.0); ${FIN}
        }`,
    }));
    m.frustumCulled = false; m.renderOrder = 5;
    return m;
  }

  /** La surface vue du dessous : la fenêtre de ciel au-dessus de la tête, le miroir de l'eau au loin. */
  function surface() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: 'varying vec3 vMonde; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vMonde = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT; uniform vec3 uSoleil; uniform sampler2D uCaust; varying vec3 vMonde; ${COULEUR}
        void main() {
          vec3 d = normalize(vMonde - cameraPosition);
          vec2 g = vec2(0.0), p = vMonde.xz + vec2(sin(vMonde.z * 0.071 + uT * 0.13), sin(vMonde.x * 0.059 - uT * 0.11)) * 2.4;
          float loin = length(vMonde - cameraPosition), f = 0.2, grain = length(fwidth(vMonde.xz));
          for (int i = 0; i < 11; i++) {           // de la houle au clapot ; une onde trop fine pour l'écran s'efface
            float a = float(i) * 2.4;
            vec2 k = vec2(cos(a), sin(a));
            g += k * cos(dot(k, p) * f + uT * sqrt(9.8 * f) * 0.55 + float(i) * 1.7) * (0.07 / (1.0 + loin * f * 0.012)) * (1.0 - float(i) * 0.04)
              * smoothstep(2.6, 1.0, grain * f);
            f *= 1.37;
          }
          vec3 n = normalize(vec3(g.x, -1.0, g.y));
          float c = clamp(dot(d, -n), 0.0, 1.0);
          vec3 vu = normalize(d + vec3(-g.x, 0.0, -g.y) * 1.2);
          // le ciel par la fenêtre de Snell : bleu-vert, plus clair au zénith, parcouru d'un fin réseau de rides
          float ride = texture2D(uCaust, p * 0.055 + g * 0.5 + vec2(uT * 0.009, -uT * 0.006)).r * smoothstep(0.9, 0.15, grain);
          vec3 ciel = mix(vec3(0.15, 0.57, 0.74), vec3(0.29, 0.76, 0.88), smoothstep(0.62, 0.98, c)) * (0.86 + ride * 0.7)
            + vec3(1.0, 0.94, 0.82) * pow(max(dot(vu, uSoleil), 0.0), 90.0) * 3.0;
          vec3 miroir = couleurEau(reflect(d, n)) * 1.15 + vec3(0.0, 0.025, 0.03);
          vec3 col = mix(miroir, ciel, smoothstep(0.6, 0.74, c));      // un bord net : le miroir brisé par la houle
          vec3 v = vMonde - cameraPosition; float T = exp(-max(length(v) - 12.0, 0.0) * 0.0058);
          gl_FragColor = vec4(col * T + couleurEau(d) * (1.0 - T), 1.0); ${FIN}
        }`,
    }));
    m.position.y = SURFACE; m.frustumCulled = false;
    return m;
  }

  /** Rais de soleil : de grands voiles obliques qui accompagnent la caméra. */
  function rayons(n = 46) {
    const L = 170, r = rng(27), g = new THREE.InstancedBufferGeometry();
    const base = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    g.setAttribute('position', base.attributes.position); g.setIndex(base.index);
    g.setAttribute('aBase', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => i % 4 < 2 ? r() * L : r()), 4));
    g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `uniform float uT; uniform vec3 uSoleil; attribute vec4 aBase; varying vec2 vUv; varying vec3 vMonde; varying float vF; varying float vPh;
        void main() {
          vec2 o = mod(aBase.xy - cameraPosition.xz + ${(L / 2).toFixed(1)}, ${L.toFixed(1)}) - ${(L / 2).toFixed(1)};
          vec3 tete = vec3(cameraPosition.x + o.x + sin(uT * 0.13 + aBase.w * 6.0) * 4.0, ${SURFACE.toFixed(1)}, cameraPosition.z + o.y);
          vec3 axe = -uSoleil;
          vec3 p = tete + axe * position.y * (34.0 + aBase.z * 26.0);
          vec3 cote = normalize(cross(axe, cameraPosition - p));
          p += cote * position.x * (2.0 + aBase.w * 6.0) * (0.5 + position.y);
          vUv = vec2(position.x + 0.5, position.y); vMonde = p; vPh = aBase.w * 30.0;
          vF = smoothstep(${(L / 2).toFixed(1)}, ${(L / 3).toFixed(1)}, length(o)) * smoothstep(5.0, 22.0, length(p - cameraPosition));
          vF *= 0.55 + 0.45 * sin(uT * 0.35 + vPh);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `uniform float uT; varying vec2 vUv; varying vec3 vMonde; varying float vF; varying float vPh; ${DEDANS}
        void main() {
          if (dedans(vMonde)) discard;
          float bord = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
          bord *= bord;
          float strie = 0.55 + 0.45 * sin(vUv.x * 31.0 + vPh + uT * 0.6) * sin(vUv.x * 13.0 - uT * 0.43 + vPh * 2.0);
          float a = bord * strie * smoothstep(0.0, 0.07, vUv.y) * (1.0 - smoothstep(0.3, 1.0, vUv.y)) * vF;
          gl_FragColor = vec4(vec3(0.26, 0.66, 0.68) * a * 0.11, 1.0); ${FIN}
        }`,
    }));
    m.frustumCulled = false; m.renderOrder = 8;
    return m;
  }

  /** Neige marine : des flocons épars, et des traînées de particules que le courant rassemble et fait onduler. */
  function neige(n) {
    const r = rng(6), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aG', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, () => r()), 4));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uT, uEchelle; attribute vec4 aG; varying float vA; varying vec2 vAxe; varying float vLong; ${DEDANS}
        const vec3 DIR = vec3(${COURANT.x.toFixed(3)}, 0.0, ${COURANT.z.toFixed(3)});
        vec3 meandre(vec3 q) { return vec3(sin(q.z * 0.12 + uT * 0.45) * 1.1, sin(q.x * 0.1 - uT * 0.6) * 1.5 + sin(q.x * 0.27 + uT * 0.9) * 0.45, sin(q.x * 0.075 + uT * 0.33) * 2.4); }
        void main() {
          vec3 L = vec3(72.0, 40.0, 72.0), p;
          bool filet = fract(float(gl_VertexID) * 0.618) > 0.45;
          vec3 long_ = vec3(-DIR.z, 0.0, DIR.x);
          if (filet) {
            // repère du courant : le long, en travers ; chaque traînée tient dans un tube fin
            float id = floor(aG.y * 26.0), h1 = fract(sin(id * 12.9898) * 43758.5), h2 = fract(sin(id * 78.233) * 12543.1);
            vec2 ici = vec2(dot(cameraPosition, DIR), dot(cameraPosition, long_));
            float a = aG.x * L.x + uT * (2.0 + h1 * 1.8), b = h2 * L.z;
            a = mod(a - ici.x + L.x * 0.5, L.x) + ici.x - L.x * 0.5;
            b = mod(b - ici.y + L.z * 0.5, L.z) + ici.y - L.z * 0.5;
            vec3 q = DIR * a + long_ * b; q.y = -12.0 + h1 * 30.0;
            float e = 0.25 + 0.9 * fract(aG.x * 7.0), an = aG.z * 6.283 + uT * 0.3;
            p = q + meandre(q) + (long_ * cos(an) + vec3(0.0, sin(an), 0.0)) * (aG.w * aG.w * e * 1.5);
          } else {
            p = aG.xyz * L + DIR * uT * (0.7 + aG.w * 0.9);
            p += vec3(sin(uT * 0.5 + aG.w * 40.0), sin(uT * 0.37 + aG.x * 50.0), cos(uT * 0.43 + aG.y * 40.0)) * 0.7;
            p = mod(p - cameraPosition + L * 0.5, L) + cameraPosition - L * 0.5;
          }
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float l = -mv.z;
          vA = smoothstep(0.6, 2.5, l) * smoothstep(34.0, 16.0, l) * (0.35 + 0.65 * aG.w) * (filet ? 0.8 : 1.0);
          if (dedans(p) || p.y > ${(SURFACE - 0.5).toFixed(1)}) vA = 0.0;
          vec2 ax = (viewMatrix * vec4(DIR, 0.0)).xy;
          vLong = filet ? 1.0 + 2.6 * clamp(length(ax), 0.0, 1.0) : 1.0;
          vAxe = normalize(vec2(ax.x, -ax.y) + vec2(1e-4, 0.0));
          gl_PointSize = clamp((0.016 + aG.w * aG.w * 0.04) * uEchelle / max(l, 0.1) * vLong, 1.0, 22.0);
          gl_Position = vA > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `varying float vA; varying vec2 vAxe; varying float vLong;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          d = vec2(dot(d, vAxe), (d.y * vAxe.x - d.x * vAxe.y) * vLong);
          float a = smoothstep(0.5, 0.08, length(d)) * vA;
          gl_FragColor = vec4(vec3(0.52, 0.84, 0.85) * a * 0.5, 1.0); ${FIN}
        }`,
    }));
    m.frustumCulled = false; m.renderOrder = 9;
    // taille des flocons d'après l'image où l'on dessine, qui peut être plus fine que la toile (sur-échantillonnage)
    const toile = new THREE.Vector2();
    m.onBeforeRender = (renderer, scene, camera) => {
      const cible = renderer.getRenderTarget();
      u.uEchelle.value = (cible ? cible.height : renderer.getDrawingBufferSize(toile).y) * 0.5 / Math.tan(camera.fov * Math.PI / 360);
    };
    return m;
  }

  /** Vitrage : presque invisible de face, un voile et quelques reflets en rasant. */
  function verre(teinte = 0x9fe8ff, voile = 0.022) {
    return new THREE.ShaderMaterial({
      uniforms: { uTeinte: { value: new THREE.Color(teinte) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vMonde; varying vec3 vN;
        void main() { vec4 w = modelMatrix * vec4(position, 1.0); vMonde = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uTeinte; varying vec3 vMonde; varying vec3 vN;
        void main() {
          float f = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vMonde))), 4.0);
          float reflet = smoothstep(0.93, 1.0, sin((vMonde.x - vMonde.z) * 0.75 + vMonde.y * 0.95));
          gl_FragColor = vec4(uTeinte * (0.55 + f * 0.6), ${voile.toFixed(3)} + f * 0.2 + reflet * 0.018); ${FIN}
        }`,
    });
  }

  /** Faisceau visible d'un projecteur : un cône additif, plus dense près de la lampe. */
  function faisceau(longueur, demiAngle, couleur = 0x9ff0ff, force = 0.09) {
    const g = new THREE.ConeGeometry(Math.tan(demiAngle) * longueur * 0.8, longueur, 24, 1, true).translate(0, -longueur / 2, 0);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uCouleur: { value: new THREE.Color(couleur) }, uForce: { value: force } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV;
        void main() { vL = -position.y / ${longueur.toFixed(2)}; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uCouleur; uniform float uForce; varying float vL; varying vec3 vN; varying vec3 vV;
        void main() {
          float f = abs(dot(normalize(vN), normalize(vV)));
          float a = f * f * f * pow(1.0 - vL, 2.0) * smoothstep(0.0, 0.05, vL) * smoothstep(1.0, 6.0, length(vV)) * 0.85;
          gl_FragColor = vec4(uCouleur * a * uForce, 1.0); ${FIN}
        }`,
    }));
    m.renderOrder = 7;
    return m;
  }

  return { uniforms: u, mouiller, projecteur, lampe, rangerLampes, boiteSeche, voute, surface, rayons, neige, verre, faisceau };
}
