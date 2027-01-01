// L'eau : une seule couleur et une seule atténuation pour tout ce qui est immergé (la voûte, le fond, la faune, la
// base vue du dehors), les caustiques, les projecteurs et les lampes calculés dans les nuanceurs, la surface vue du
// dessous, les rais de soleil, la neige marine et les filets de courant. Aucun nuanceur global de three n'est touché :
// seules les matières passées à mouiller() changent.
import * as THREE from 'three';
import { rng } from '../../../src/util.js';

export const SURFACE = 36;
export const SOLEIL = new THREE.Vector3(0.3, 0.9, 0.28).normalize();
export const COURANT = new THREE.Vector3(1, 0, 0.34).normalize();
export const NPROJ = 16, NLAMP = 30, NBOITES = 16;

/** Motif de caustiques qui se répète sans couture : les frontières d'un pavage de cellules, un peu tordu. */
function motif() {
  const N = 256, G = 7, r = rng(12), pts = [], data = new Uint8Array(N * N * 4);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) pts.push([r() * 0.9, r() * 0.9]);
  for (let j = 0, n = 0; j < N; j++) for (let i = 0; i < N; i++, n += 4) {
    let x = i / N * G, y = j / N * G;
    const tx = x + 0.28 * Math.sin(y / G * Math.PI * 4), ty = y + 0.28 * Math.sin(x / G * Math.PI * 6);
    const cx = Math.floor(tx), cy = Math.floor(ty);
    let f1 = 9, f2 = 9;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const p = pts[((cy + b + G) % G) * G + (cx + a + G) % G], d = Math.hypot(cx + a + p[0] - tx, cy + b + p[1] - ty);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const v = Math.max(0, 1 - (f2 - f1) / 0.42);
    data[n] = data[n + 1] = data[n + 2] = v * v * 255; data[n + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export const COULEUR = `
  vec3 couleurEau(vec3 d) {
    vec3 c = d.y > 0.0 ? mix(vec3(0.022, 0.27, 0.36), vec3(0.14, 0.68, 0.74), pow(d.y, 0.8))
                       : mix(vec3(0.022, 0.27, 0.36), vec3(0.004, 0.07, 0.14), pow(-d.y, 0.55));
    float s = max(dot(d, uSoleil), 0.0);
    c += vec3(0.14, 0.4, 0.36) * s * s * s * s * s * s * 0.65;
    return c * mix(0.75, 1.12, clamp((cameraPosition.y + 18.0) / 54.0, 0.0, 1.0));
  }
  vec3 noyer(vec3 col, vec3 p) {
    vec3 v = p - cameraPosition; float l = length(v);
    vec3 T = exp(-max(l - 7.0, 0.0) * vec3(0.0150, 0.0064, 0.0056));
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

const FIN = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

export function creerEau() {
  const vide = (n, T) => Array.from({ length: n }, () => new T());
  const u = {
    uT: { value: 0 }, uDehors: { value: 0 }, uSoleil: { value: SOLEIL }, uCaust: { value: motif() },
    uProjPos: { value: vide(NPROJ, THREE.Vector4) }, uProjDir: { value: vide(NPROJ, THREE.Vector4) }, uProjCol: { value: vide(NPROJ, THREE.Vector3) },
    uLampPos: { value: vide(NLAMP, THREE.Vector4) }, uLampCol: { value: vide(NLAMP, THREE.Vector3) },
    uBoites: { value: vide(NBOITES, THREE.Vector4) }, uBoitesY: { value: vide(NBOITES, THREE.Vector2) },
    uEchelle: { value: 700 }, uNavireInv: { value: new THREE.Matrix4() }, uNavireOn: { value: 0 },
  };
  u.uBoitesY.value.forEach(v => v.set(1, 0));          // boîtes vides tant qu'on ne les remplit pas
  let nLampes = 0, nBoites = 0;

  /** Cône de lumière calculé dans les matières extérieures (pas de vraie lampe : aucun coût pour le reste). */
  function projecteur(i, pos, dir, couleur, portee, demiAngle) {
    u.uProjPos.value[i].set(pos.x, pos.y, pos.z, portee);
    u.uProjDir.value[i].set(dir.x, dir.y, dir.z, Math.cos(demiAngle));
    const c = new THREE.Color(couleur); u.uProjCol.value[i].set(c.r, c.g, c.b);
  }
  /** Lampe d'intérieur : elle n'éclaire que les matières { interieur: true }. */
  function lampe(x, y, z, couleur, force, portee) {
    if (nLampes >= NLAMP) throw new Error('trop de lampes');
    const c = new THREE.Color(couleur).multiplyScalar(force);
    u.uLampPos.value[nLampes].set(x, y, z, portee); u.uLampCol.value[nLampes++].set(c.r, c.g, c.b);
  }
  /** Volume où l'eau n'entre pas. */
  function boiteSeche(x0, z0, x1, z1, y0, y1) {
    u.uBoites.value[nBoites].set((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2);
    u.uBoitesY.value[nBoites++].set(y0, y1);
  }

  /**
   * Plonge une matière dans l'eau.
   * interieur : éclairée par les lampes, noyée seulement quand la caméra est dehors.
   * balancement : GLSL qui remplit `vec3 d` (déplacement en mètres, repère monde) à partir de base, h, ph.
   * local : GLSL libre qui modifie `transformed`.
   */
  function mouiller(mat, { interieur = false, caustiques = interieur ? 0 : 1, balancement = '', local = '' } = {}) {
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
      let code = '';
      if (standard) code += `vec3 nm = transformNormalByInverseViewMatrix(normal, viewMatrix);`;
      if (standard && caustiques) code += `
        { vec2 q = vMonde.xz - uSoleil.xz * vMonde.y;
          float c = min(texture2D(uCaust, q * 0.083 + vec2(uT * 0.019, uT * 0.012)).r, texture2D(uCaust, q * 0.059 - vec2(uT * 0.016, -uT * 0.021)).r);
          c *= smoothstep(0.35, 0.95, nm.y) * exp(-max(${SURFACE.toFixed(1)} - vMonde.y, 0.0) * 0.009) * ${caustiques.toFixed(2)};
          gl_FragColor.rgb += (diffuseColor.rgb * 0.8 + 0.035) * vec3(0.6, 1.0, 0.92) * c * 3.2; }`;
      if (standard && interieur) code += `
        { vec3 e = vec3(0.0);
          for (int i = 0; i < ${NLAMP}; i++) {
            vec3 L = uLampPos[i].xyz - vMonde; float l2 = dot(L, L), p = uLampPos[i].w;
            if (l2 >= p * p) continue;
            float l = sqrt(l2), q = 1.0 - l2 / (p * p);
            e += uLampCol[i] * q * q / (1.0 + l2 * 0.08) * (0.25 + 0.75 * max(dot(nm, L / max(l, 1e-3)), 0.0));
          }
          gl_FragColor.rgb += (diffuseColor.rgb * 0.92 + 0.012) * e; }`;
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
        uniform vec4 uLampPos[${NLAMP}]; uniform vec3 uLampCol[${NLAMP}];
        ${COULEUR}\n` + s.fragmentShader.replace('#include <tonemapping_fragment>', `{ ${code} }\n#include <tonemapping_fragment>`);
    };
    const cle = `abysses|${standard}|${interieur}|${caustiques}|${balancement}|${local}`;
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
          vec2 g = vec2(0.0);
          for (int i = 0; i < 6; i++) {
            float f = float(i), a = f * 2.4;
            vec2 k = vec2(cos(a), sin(a)) * (0.16 + f * 0.13);
            g += k * cos(dot(k, vMonde.xz) + uT * (0.7 + f * 0.21) + f * 1.7) * (0.5 / (1.0 + f * 0.7));
          }
          vec3 n = normalize(vec3(g.x, -1.0, g.y));
          float c = clamp(dot(d, -n), 0.0, 1.0);
          vec3 vu = normalize(d + vec3(-g.x, 0.0, -g.y) * 1.2);
          vec3 ciel = vec3(0.4, 0.88, 0.96) + vec3(1.0, 0.94, 0.82) * pow(max(dot(vu, uSoleil), 0.0), 60.0) * 3.5;
          vec3 miroir = couleurEau(reflect(d, n)) * 1.15 + vec3(0.0, 0.025, 0.03);
          vec3 col = mix(miroir, ciel, smoothstep(0.52, 0.8, c));
          col += vec3(0.16, 0.42, 0.42) * texture2D(uCaust, vMonde.xz * 0.022 + vec2(uT * 0.008, uT * 0.005)).r * 0.45;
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
          float bord = smoothstep(0.0, 0.45, vUv.x) * smoothstep(1.0, 0.55, vUv.x);
          float strie = 0.6 + 0.4 * sin(vUv.x * 19.0 + vPh + uT * 0.6) * sin(vUv.x * 7.0 - uT * 0.43 + vPh * 2.0);
          float a = bord * strie * smoothstep(0.0, 0.07, vUv.y) * (1.0 - smoothstep(0.3, 1.0, vUv.y)) * vF;
          gl_FragColor = vec4(vec3(0.24, 0.72, 0.68) * a * 0.17, 1.0); ${FIN}
        }`,
    }));
    m.frustumCulled = false; m.renderOrder = 8;
    return m;
  }

  /** Neige marine emportée par le courant, enroulée autour de la caméra. */
  function neige(n) {
    const r = rng(6), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aG', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, () => r()), 4));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uT, uEchelle; attribute vec4 aG; varying float vA; ${DEDANS}
        void main() {
          vec3 L = vec3(64.0, 40.0, 64.0);
          vec3 p = aG.xyz * L + vec3(${COURANT.x.toFixed(3)}, 0.0, ${COURANT.z.toFixed(3)}) * uT * (0.7 + aG.w * 0.9);
          p += vec3(sin(uT * 0.5 + aG.w * 40.0), sin(uT * 0.37 + aG.x * 50.0), cos(uT * 0.43 + aG.y * 40.0)) * 0.7;
          p = mod(p - cameraPosition + L * 0.5, L) + cameraPosition - L * 0.5;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float l = -mv.z;
          vA = smoothstep(0.6, 2.5, l) * smoothstep(32.0, 16.0, l) * (0.35 + 0.65 * aG.w);
          if (dedans(p) || p.y > ${(SURFACE - 0.5).toFixed(1)}) vA = 0.0;
          gl_PointSize = clamp((0.022 + aG.w * aG.w * 0.05) * uEchelle / max(l, 0.1), 1.0, 14.0);
          gl_Position = vA > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `varying float vA;
        void main() {
          float a = smoothstep(0.5, 0.12, length(gl_PointCoord - 0.5)) * vA;
          gl_FragColor = vec4(vec3(0.5, 0.86, 0.85) * a * 0.55, 1.0); ${FIN}
        }`,
    }));
    m.frustumCulled = false; m.renderOrder = 9;
    return m;
  }

  /** Les filets de courant : des rubans très fins qui ondulent, parcourus de traits clairs. */
  function filets(n = 90) {
    const S = 36, r = rng(9), pos = new Float32Array(n * (S + 1) * 2 * 3), aS = new Float32Array(n * (S + 1) * 2 * 2), aG = new Float32Array(n * (S + 1) * 2 * 4), idx = [];
    for (let f = 0, v = 0; f < n; f++) {
      const graine = [r(), r(), r(), r()];
      for (let s = 0; s <= S; s++) for (const c of [-1, 1]) {
        aS.set([s / S, c], v * 2); aG.set(graine, v * 4);
        if (c === 1 && s < S) { const a = v - 1; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        v++;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(aS, 2)); g.setAttribute('aG', new THREE.BufferAttribute(aG, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `uniform float uT; attribute vec2 aS; attribute vec4 aG; varying float vA; ${DEDANS}
        vec3 meandre(vec3 q) { return vec3(sin(q.z * 0.12 + uT * 0.45) * 1.1, sin(q.x * 0.1 - uT * 0.6) * 1.5 + sin(q.x * 0.27 + uT * 0.9) * 0.45, sin(q.x * 0.075 + uT * 0.33) * 2.4); }
        void main() {
          vec3 dir = vec3(${COURANT.x.toFixed(3)}, 0.0, ${COURANT.z.toFixed(3)});
          vec3 a = aG.xyz * vec3(120.0, 34.0, 120.0) + dir * uT * (1.8 + aG.w * 1.6);
          a.xz = mod(a.xz - cameraPosition.xz + 60.0, 120.0) + cameraPosition.xz - 60.0;
          a.y = -14.0 + aG.y * 32.0;
          float s = aS.x * (6.0 + aG.w * 12.0);
          vec3 q = a + dir * s, p = q + meandre(q);
          vec3 q2 = q + dir * 0.4, t = q2 + meandre(q2) - p;
          vec3 cote = normalize(cross(t, cameraPosition - p));
          float bout = sin(aS.x * 3.14159);
          p += cote * aS.y * (0.025 + 0.045 * aG.x) * bout;
          float l = length(p - cameraPosition);
          vA = bout * (0.18 + 0.82 * smoothstep(0.55, 1.0, fract(aS.x * 1.6 - uT * 0.55 + aG.x * 7.0))) * smoothstep(3.0, 11.0, l) * smoothstep(75.0, 35.0, l);
          if (dedans(p)) vA = 0.0;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying float vA;
        void main() { gl_FragColor = vec4(vec3(0.45, 0.88, 0.9) * vA * 0.24, 1.0); ${FIN} }`,
    }));
    m.frustumCulled = false; m.renderOrder = 9;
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
          float a = f * f * pow(1.0 - vL, 1.6) * smoothstep(0.0, 0.03, vL) * smoothstep(1.0, 6.0, length(vV));
          gl_FragColor = vec4(uCouleur * a * uForce, 1.0); ${FIN}
        }`,
    }));
    m.renderOrder = 7;
    return m;
  }

  return { uniforms: u, mouiller, projecteur, lampe, boiteSeche, voute, surface, rayons, neige, filets, verre, faisceau };
}
