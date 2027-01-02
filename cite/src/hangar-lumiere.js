// La lumière du hangar, commune à tout ce qui s'y trouve (charpente, sol, flotte, vaisseau du voyageur) : des lampes
// calculées dans les nuanceurs (aucune lumière ajoutée à la ville), le ciel étouffé sous le toit, et l'occlusion des
// passerelles et des pieds de mur. Repère du hangar : centre au sol de la nef, y depuis la dalle, porte vers -z.
import * as THREE from 'three';

// [x, y, z, portée, r, v, b, cône (1 : vers le bas seulement)]
const L = [];
for (const z of [-22, -8.5, 5, 18.5]) for (const s of [-1, 1]) L.push([s * 14.6, 10.2, z, 18, 6.9, 7.5, 8.5, 0.9]);
for (const s of [-1, 1]) L.push([s * 6.4, 13.6, -8, 20, 10.5, 9.9, 8.6, 1]);          // projecteurs de la fente, sur le poste
for (const s of [-1, 1]) for (const z of [-24, 11]) L.push([s * 6.4, 13.6, z, 19, 8, 7.7, 7.1, 1]);   // et sur l'allée
for (const s of [-1, 1]) L.push([s * 7.5, 8.6, 25.5, 16, 5.2, 3.9, 2.5, 0.5]);      // le fond, autour de l'ascenseur
for (const s of [-1, 1]) for (const z of [-15.2, 11.7]) L.push([s * 21.2, 4.55, z, 10.5, 3.4, 2.1, 0.95, 0.25]);   // sous les passerelles
export const LAMPES = L;

// Vingt lampes par pixel coûteraient trop cher : la nef est découpée en cases qui ne retiennent chacune que les huit
// lampes qui comptent chez elles (ce qu'on néglige pèse moins d'un centième).
const NX = 6, NZ = 12, K = 8, X0 = -24, LARG = 48, Z0 = -36, LONG = 68;
function cases() {
  const doux = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const apport = (l, x, y, z) => {
    const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, l2 = dx * dx + dy * dy + dz * dz;
    if (l2 >= l[3] * l[3]) return 0;
    const q = 1 - l2 / (l[3] * l[3]);
    return (l[4] + l[5] + l[6]) / 3 * q * q / (1 + l2 * 0.045) * (1 + (doux(0.15, 0.85, dy / Math.sqrt(l2)) - 1) * l[7]);
  };
  const table = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const forces = L.map((l, n) => {
      let m = 0;
      for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) for (const y of [0, 2, 5, 8, 11]) m = Math.max(m, apport(l, X0 + (i + a / 4) * LARG / NX, y, Z0 + (j + b / 4) * LONG / NZ));
      return [m, n];
    }).filter(f => f[0] > 0.004).sort((a, b) => b[0] - a[0]).slice(0, K).map(f => f[1]);
    while (forces.length < K) forces.push(-1);
    for (let k = 0; k < K; k += 4) table.push(new THREE.Vector4(...forces.slice(k, k + 4)));
  }
  return table;
}

export const lumiere = {
  uLpPos: { value: L.map(() => new THREE.Vector4(0, -1e4, 0, 1)) },
  uLpCol: { value: L.map(l => new THREE.Vector4(l[4], l[5], l[6], l[7])) },
  uLpInv: { value: new THREE.Matrix4() },
  uLpCases: { value: cases() },
};
/** repere : l'objet dont la matrice monde place le hangar (y = 0 sur la dalle). */
export function placerLampes(repere) {
  repere.updateWorldMatrix(true, false);
  L.forEach(([x, y, z, portee], i) => { const p = new THREE.Vector3(x, y, z).applyMatrix4(repere.matrixWorld); lumiere.uLpPos.value[i].set(p.x, p.y, p.z, portee); });
  lumiere.uLpInv.value.copy(repere.matrixWorld).invert();
}

const DECL = `
  uniform vec4 uLpPos[${L.length}]; uniform vec4 uLpCol[${L.length}]; uniform vec4 uLpCases[${NX * NZ * K / 4}]; uniform mat4 uLpInv; varying vec3 vLpM;
  vec3 lpLocal; float lpDedans, lpCiel, lpSousPasserelle;
`;
// après lights_fragment_end : sous le toit, le ciel ne fait plus que teinter ; le jour entre par la porte et les baies
const AMBIANCE = `
  {
    lpLocal = (uLpInv * vec4(vLpM, 1.0)).xyz;
    vec3 a = abs(lpLocal);
    lpDedans = (1.0 - smoothstep(23.05, 23.5, a.x)) * (1.0 - smoothstep(31.05, 31.5, lpLocal.z)) * smoothstep(-32.5, -30.5, lpLocal.z) * (1.0 - smoothstep(16.2, 16.8, lpLocal.y));
    float porte = exp(-max(lpLocal.z + 31.0, 0.0) / 10.0) * (1.0 - smoothstep(9.0, 13.0, lpLocal.y));
    float fente = (1.0 - smoothstep(5.0, 13.0, a.x)) * smoothstep(0.0, 14.0, lpLocal.y + 3.0);
    float jour = clamp(0.3 + 0.55 * porte + 0.35 * fente, 0.0, 1.0);
    lpSousPasserelle = smoothstep(20.2, 21.4, a.x) * (1.0 - smoothstep(4.7, 5.15, lpLocal.y)) * lpDedans;
    // le pied des parois et des poteaux
    float pied = 1.0 - 0.4 * (1.0 - smoothstep(0.0, 1.4, lpLocal.y)) * smoothstep(20.0, 23.0, max(a.x, a.z - 8.0));
    lpCiel = mix(1.0, jour * pied * (1.0 - 0.5 * lpSousPasserelle), lpDedans);
    reflectedLight.indirectDiffuse *= lpCiel;
    reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, vec3(dot(reflectedLight.indirectDiffuse, vec3(0.3, 0.6, 0.1))), 0.7 * lpDedans);
    reflectedLight.indirectSpecular *= mix(1.0, jour * 0.75, lpDedans);
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(dot(reflectedLight.indirectSpecular, vec3(0.3, 0.6, 0.1))), 0.55 * lpDedans);
  }
`;
// juste avant le mappage des tons : les lampes, diffuses et spéculaires (GGX)
const LAMPES_GLSL = `
  if (lpDedans > 0.001) {
    vec3 n = transformNormalByInverseViewMatrix(normal, viewMatrix), vue = normalize(cameraPosition - vLpM);
    float al = max(roughnessFactor * roughnessFactor, 0.03), a2 = al * al, nv = max(dot(n, vue), 0.05);
    vec3 diff = vec3(0.0), spec = vec3(0.0);
    int caseN = (clamp(int((lpLocal.z - (${Z0}.0)) * ${(NZ / LONG).toFixed(6)}), 0, ${NZ - 1}) * ${NX} + clamp(int((lpLocal.x - (${X0}.0)) * ${(NX / LARG).toFixed(6)}), 0, ${NX - 1})) * ${K / 4};
    for (int k = 0; k < ${K}; k++) {
      int i = int(uLpCases[caseN + k / 4][k - k / 4 * 4]);
      if (i < 0) break;
      vec3 d = uLpPos[i].xyz - vLpM; float l2 = dot(d, d), r = uLpPos[i].w;
      if (l2 >= r * r) continue;
      vec3 l = d * inversesqrt(max(l2, 1e-4));
      float q = 1.0 - l2 / (r * r), att = q * q / (1.0 + l2 * 0.045);
      att *= mix(1.0, smoothstep(0.15, 0.85, l.y), uLpCol[i].w);
      // sous les passerelles, les lampes hautes ne passent pas
      if (uLpPos[i].w > 11.0) att *= 1.0 - 0.72 * lpSousPasserelle;
      float nl = max(dot(n, l), 0.0);
      diff += uLpCol[i].rgb * att * (nl * 0.92 + 0.03);
      vec3 h = normalize(l + vue); float nh = max(dot(n, h), 0.0), den = nh * nh * (a2 - 1.0) + 1.0;
      spec += uLpCol[i].rgb * att * nl * min(a2 / (3.1416 * den * den) * 0.25 / (nv * 0.7 + 0.3), 12.0);
    }
    vec3 f0 = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor);
    gl_FragColor.rgb += (diffuseColor.rgb * (1.0 - metalnessFactor * 0.6) * diff * OCC_DIFF + f0 * spec * OCC_SPEC) * lpDedans;
  }
`;

/**
 * Greffe la lumière du hangar sur une matière standard (ou sur la matière « air » du vaisseau).
 * extra : { cle, uniforms, decl, vertex, fragment(source) → source, diff, spec }.
 */
export function eclairerHangar(mat, extra = {}) {
  const avant = mat.onBeforeCompile, cle = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (s, r) => {
    avant?.call(mat, s, r);
    Object.assign(s.uniforms, lumiere, extra.uniforms);
    s.vertexShader = `varying vec3 vLpM;\n${s.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
      {
        vec4 lp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
        #endif
        vLpM = (modelMatrix * lp).xyz;
      }`);
    let f = DECL + (extra.decl ?? '') + s.fragmentShader;
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${AMBIANCE}${extra.ambiance ?? ''}`);
    f = f.replace('#include <tonemapping_fragment>', `${LAMPES_GLSL.replace('OCC_DIFF', extra.diff ?? '1.0').replace('OCC_SPEC', extra.spec ?? '1.0')}\n#include <tonemapping_fragment>`);
    s.fragmentShader = extra.fragment ? extra.fragment(f) : f;
  };
  mat.customProgramCacheKey = () => (cle ? cle() : '') + '|hangar|' + (extra.cle ?? '');
  return mat;
}

/**
 * La matière du vaisseau à l'air libre, pour tout ce que le hangar contient : on y ajoute les lampes du hangar, des
 * tôles de teintes inégales, la crasse des bas de parois et la poussière des dessus.
 */
export function matiereHangar(mat, { charpente = false } = {}) {
  // les six lampes et, pour la charpente, les lampes de cabine de la matière du vaisseau ne servent pas ici
  const alleger = f => {
    f = f.replace('for (int i = 0; i < 6; i++) {', 'for (int i = 0; i < 0; i++) {');
    return charpente ? f.replace('if (cabine) {\n            // lampes', 'if (false) {\n            // lampes') : f;
  };
  return eclairerHangar(mat, {
    cle: charpente ? 'charpente' : 'vaisseau',
    // la cabine (zones 10 à 19) a ses propres lampes : celles du hangar n'y traversent pas la coque
    ...(!charpente && { diff: '(zi >= 10 && zi < 20 ? 0.04 : 1.0)', spec: '(zi >= 10 && zi < 20 ? 0.0 : 1.0)' }),
    fragment: f => !charpente ? alleger(f) : alleger(f).replace('diffuseColor.rgb = clamp(base, 0.0, 1.0);', `
      if (zi < 20) {
        // chaque tôle a sa teinte et son poli : rien n'est uni
        vec3 c = floor(vObj * vec3(0.83, 0.9, 0.41) + vec3(0.31, 0.57, 0.13));
        float h = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        base *= 0.86 + 0.3 * h; rugo += (fract(h * 7.31) - 0.5) * 0.22;
        vec4 grand = tri(uDetail, 0.083, 0.61);
        base *= 0.72 + 0.56 * smoothstep(0.25, 0.75, grand.r);
        // le bas des parois, éclaboussé ; les dessus, poussiéreux
        float bas = (1.0 - smoothstep(0.05, 1.9, vObj.y)) * smoothstep(0.32, 0.66, det.r * 0.6 + det2.g * 0.5);
        base = mix(base, vec3(0.045, 0.037, 0.028), bas * 0.75); rugo += bas * 0.25; metal *= 1.0 - bas * 0.6;
        float poussiere = smoothstep(0.7, 0.95, nObj.y) * smoothstep(0.35, 0.65, grand.g);
        base = mix(base, vec3(0.16, 0.14, 0.11), poussiere * 0.35); rugo += poussiere * 0.2;
        // suintements de rouille sous la boulonnerie
        float rouille = smoothstep(0.68, 0.82, grand.r * 0.5 + det.a * 0.65) * (1.0 - smoothstep(0.5, 0.8, abs(nObj.y)));
        base = mix(base, vec3(0.14, 0.055, 0.018), rouille * 0.7); rugo += rouille * 0.2; metal *= 1.0 - rouille * 0.7;
      }
      diffuseColor.rgb = clamp(base, 0.0, 1.0);`),
  });
}
