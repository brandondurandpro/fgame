// Le personnage : marche, course, saut, gravité, collisions, animation et caméras (subjective ou par-dessus l'épaule).
import * as THREE from 'three';
import { clamp } from '../../src/util.js';
import { figure } from './figurine.js';
import { TAILLE } from './monde.js';
import { chargerPersonnage, monterPersonnage } from './personnage.js';

const PAS = 1 / 120;
// le modèle habillé, s'il est là (il n'est pas dans le dépôt) : attendu ici, creerJoueur reste synchrone
const modele = await chargerPersonnage();

/** Le personnage habillé ou, à défaut, la figurine. */
function silhouette() {
  try { const p = modele && monterPersonnage(modele); if (p) return p; } catch (e) { console.warn('Personnage : montage impossible, on garde la figurine.', e); }
  return figure();
}

export function creerJoueur(scene, monde) {
  const F = silhouette(), corps = new THREE.Group(); corps.add(F.root); scene.add(corps);
  const pos = new THREE.Vector3(), vel = new THREE.Vector2();
  const etat = { pos, vy: 0, auSol: true, cap: Math.PI, phase: 0, t: 0, allure: 0, vue: 'ext' };

  function physique(h, ctl, yaw) {
    const porte = monde.dansCabine(pos), dy = monde.ascenseur(h, pos);
    if (porte) pos.y += dy;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    let dx = -s * ctl.av + c * ctl.cote, dz = -c * ctl.av - s * ctl.cote; const l = Math.hypot(dx, dz);
    if (l > 1) { dx /= l; dz /= l; }
    const vmax = ctl.course ? 6.8 : 3.2, k = Math.min(1, h * (etat.auSol ? 14 : 3));
    vel.x += (dx * vmax - vel.x) * k; vel.y += (dz * vmax - vel.y) * k;
    const ax = pos.x, az = pos.z;
    pos.x += vel.x * h; pos.z += vel.y * h;
    monde.pousser(pos, pos.y);
    etat.allure += (Math.hypot(pos.x - ax, pos.z - az) / h - etat.allure) * Math.min(1, h * 12);   // vitesse réelle : pas de course sur place
    if (etat.auSol) {
      const sol = monde.sol(pos.x, pos.z, pos.y);
      if (sol > pos.y - 0.55) pos.y = sol; else etat.auSol = false;
    }
    if (etat.auSol && ctl.saut) { etat.vy = 4.4; etat.auSol = false; }
    if (!etat.auSol) {
      etat.vy -= 13 * h; pos.y += etat.vy * h;
      const toit = monde.plafond(pos.x, pos.z, pos.y) - TAILLE;
      if (pos.y > toit && etat.vy > 0) { pos.y = toit; etat.vy = 0; }
      const sol = monde.sol(pos.x, pos.z, pos.y);
      if (pos.y <= sol) { pos.y = sol; if (etat.vy <= 0) { etat.vy = 0; etat.auSol = true; } }
    }
    if (l > 0.1) {
      const but = Math.atan2(dx, dz), d = Math.atan2(Math.sin(but - etat.cap), Math.cos(but - etat.cap));
      etat.cap += d * Math.min(1, h * 12);
    }
  }

  function animer(dt) {
    if (F.animer) { F.animer(dt, etat, monde); corps.position.copy(pos); corps.rotation.y = etat.cap; return; }
    const v = etat.allure, cours = clamp((v - 2.6) / 3, 0, 1), w = etat.auSol ? clamp(v / 1.4, 0, 1) : 0;
    etat.phase += dt * (3.2 + v * 1.45) * (v > 0.1 ? 1 : 0); etat.t += dt;
    const s = Math.sin(etat.phase), souffle = Math.sin(etat.t * 1.8) * 0.012;
    F.spine.rotation.set(souffle + cours * 0.2 * w, s * 0.1 * w, 0);
    F.hips.position.y = 0.94 + Math.abs(Math.cos(etat.phase)) * (0.03 + cours * 0.05) * w - 0.03 * w;
    F.neck.rotation.x = -cours * 0.12 * w;
    for (const [n, cote] of [['L', 1], ['R', -1]]) {
      const ph = etat.phase + (cote > 0 ? 0 : Math.PI), a = Math.sin(ph);
      F['leg' + n].rotation.set(-a * (0.5 + cours * 0.35) * w, 0, 0);
      F['shin' + n].rotation.x = (Math.max(0, Math.cos(ph)) * (0.8 + cours * 0.8) + 0.05) * w;
      F['arm' + n].rotation.set(a * (0.4 + cours * 0.5) * w, 0, cote * 0.08);
      F['fore' + n].rotation.x = -(0.15 + cours * 1.2 * w + Math.max(0, -a) * 0.3 * w);
      if (!etat.auSol) {             // en l'air : genoux repliés, bras ouverts
        F['leg' + n].rotation.x = cote > 0 ? -0.75 : -0.15; F['shin' + n].rotation.x = cote > 0 ? 1.15 : 0.5;
        F['arm' + n].rotation.set(-0.35, 0, cote * 0.5); F['fore' + n].rotation.x = -0.5;
      }
    }
    F.eyes.forEach(e => e.rotation.set(Math.sin(etat.t * 0.9) * 0.03, Math.round(Math.sin(etat.t * 0.6) * 1.4) * 0.07, 0));
    corps.position.copy(pos); corps.rotation.y = etat.cap;
  }

  const cible = new THREE.Vector3(), essai = new THREE.Vector3(), avant = new THREE.Vector3();
  function cadrer(camera, yaw, pitch) {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    if (etat.vue === 'subj') { camera.position.set(pos.x, pos.y + 1.66, pos.z); corps.visible = false; return; }
    avant.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    cible.set(pos.x, pos.y + 1.6, pos.z);
    essai.set(cible.x + Math.cos(yaw) * 0.45, cible.y, cible.z - Math.sin(yaw) * 0.45);
    if (!monde.plein(essai, pos.y)) cible.copy(essai);
    let d = 0.1;
    for (; d < 4.05; d += 0.1) if (monde.plein(essai.copy(cible).addScaledVector(avant, -d), pos.y)) { d -= 0.2; break; }
    d = clamp(d, 0.02, 3.8);
    camera.position.copy(cible).addScaledVector(avant, -d);
    corps.visible = d > 0.65;
  }

  return {
    etat, pos, figure: F, corps, cadrer,
    placer(x, y, z, cap = Math.PI) { pos.set(x, y, z); vel.set(0, 0); etat.vy = 0; etat.auSol = true; etat.cap = cap; etat.allure = 0; animer(0); },
    avancer(dt, ctl, yaw) {
      for (let reste = dt; reste > 1e-6; reste -= PAS) physique(Math.min(PAS, reste), ctl, yaw);
      if (etat.vue === 'subj') etat.cap = yaw + Math.PI;
      animer(dt);
    },
  };
}
