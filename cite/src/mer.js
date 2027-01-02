// Océan : miroir animé (Water de three) sur une houle calculée ; en qualité basse, une simple surface brillante.
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { houle } from './textures.js';
import { SOLEIL } from './ciel.js';
import { PROFILS } from './qualite.js';

export function creerMer(scene, q) {
  const normales = houle(PROFILS[q].houle), geo = new THREE.PlaneGeometry(90000, 90000);
  if (q === 'low') {
    normales.repeat.set(300, 300);
    const mer = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x0a2c47, roughness: 0.25, metalness: 0.1, normalMap: normales, normalScale: new THREE.Vector2(0.5, 0.5) }));
    mer.rotation.x = -Math.PI / 2; scene.add(mer);
    return t => normales.offset.set(t * 0.012, t * 0.007);
  }
  const taille = PROFILS[q].miroirMer;
  const eau = new Water(geo, { textureWidth: taille, textureHeight: taille, waterNormals: normales, sunDirection: SOLEIL.clone(), sunColor: 0x5a554c, waterColor: 0x0d3a5e, distortionScale: 9, fog: true });
  eau.rotation.x = -Math.PI / 2;
  eau.material.uniforms.size.value = 3.1;
  // au loin les vaguelettes scintillent : on aplatit la normale avec la distance
  eau.material.fragmentShader = eau.material.fragmentShader.replace('vec3 diffuseLight = vec3(0.0);',
    `surfaceNormal = normalize(mix(vec3(0.0, 1.0, 0.0), surfaceNormal, mix(0.5, 0.12, smoothstep(900.0, 6000.0, distance(eye, worldPosition.xyz)))));
     vec3 diffuseLight = vec3(0.0);`);
  eau.material.fragmentShader = eau.material.fragmentShader.replace('reflectionSample + specularLight * shadowMask, reflectance',
    'reflectionSample * vec3(0.5, 0.68, 0.85) + specularLight * shadowMask, reflectance * 0.85');
  scene.add(eau);
  // h : hauteur de la caméra. Au ras de l'eau (le Cauri qui flotte), la distorsion irait lire hors du miroir.
  return (t, h = 10) => { eau.material.uniforms.time.value = t * 0.55; eau.material.uniforms.distortionScale.value = 9 * THREE.MathUtils.clamp((h - 0.4) / 3.6, 0.08, 1); };
}
