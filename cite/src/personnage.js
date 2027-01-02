// Le personnage jouable à partir du modèle posé dans cite/modeles/personnage.glb : habillé par tenue.js et animé ici,
// sans aucune animation enregistrée. Le fichier n'est pas dans le dépôt (sa licence interdit de le redistribuer) :
// quand il manque, chargerPersonnage() rend null et joueur.js garde le personnage de figurine.js.
// Crédit et licence : CREDITS.md.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { clamp, smoothstep } from '../../src/util.js';
import { tailler, EPAISSEUR_SEMELLE } from './tenue.js';

const ADRESSE = new URL('../modeles/personnage.glb', import.meta.url);
const TAILLE_M = 1.8;

/** Le modèle lu, ou null (fichier absent ou illisible : ce n'est pas une erreur). */
export async function chargerPersonnage() {
  try {
    const r = await fetch(ADRESSE);
    if (!r.ok) return null;
    const octets = await r.arrayBuffer();
    if (new DataView(octets).getUint32(0, true) !== 0x46546c67) return null;       // « glTF »
    return await new GLTFLoader().parseAsync(octets, new URL('.', ADRESSE).href);
  } catch (e) {
    console.warn('Personnage : modèle non chargé, on garde la figurine.', e);
    return null;
  }
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), BAS = new THREE.Vector3(0, -1, 0);
const rx = a => new THREE.Quaternion().setFromAxisAngle(X, a), ry = a => new THREE.Quaternion().setFromAxisAngle(Y, a), rz = a => new THREE.Quaternion().setFromAxisAngle(Z, a);
const lisser = (x, but, vitesse, dt) => dt > 0 ? x + (but - x) * Math.min(1, dt * vitesse) : but;

/** Monte le personnage : { root, animer(dt, etat, monde) } ; null si le fichier n'a pas le squelette attendu. */
export function monterPersonnage(gltf) {
  const scene = clone(gltf.scene), root = new THREE.Group();
  root.add(scene); root.updateMatrixWorld(true);
  let corps = null; const os = {};
  scene.traverse(o => {
    if (o.isSkinnedMesh) corps = o;
    if (o.isBone) os[o.name.replace(/^mixamorig:?/, '').replace(/_\d+$/, '')] = o;
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; }
  });
  if (!corps || !['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftHandMiddle1', 'RightHandMiddle1',
    'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'].every(n => os[n])) return null;

  // --- la tenue : même squelette que le corps, liée dans la pose de repos ---
  const { geometrie, peau, matiere } = tailler(corps, os);
  corps.geometry = corps.geometry.clone(); corps.geometry.setIndex(peau);
  const habit = new THREE.SkinnedMesh(geometrie, matiere);
  habit.name = 'tenue'; habit.castShadow = true; habit.receiveShadow = true; habit.frustumCulled = false;
  root.add(habit); habit.bind(new THREE.Skeleton(corps.skeleton.bones), new THREE.Matrix4());
  corps.material.side = THREE.FrontSide;

  // --- repères du squelette au repos, dans l'espace du personnage ---
  const monde0 = n => os[n].getWorldPosition(new THREE.Vector3());
  const repos = new Map();
  for (const b of Object.values(os)) {
    const p = b.parent.getWorldQuaternion(new THREE.Quaternion());
    repos.set(b, { p, pi: p.clone().invert(), q: b.quaternion.clone() });
  }
  /** Tourne un os de D, exprimé dans les axes du personnage au repos (ses parents ajoutent leur propre mouvement). */
  const tourner = (nom, D) => { const b = os[nom]; if (!b) return; const r = repos.get(b); b.quaternion.copy(r.pi).multiply(D).multiply(r.p).multiply(r.q); };

  const hanches = os.Hips, hanches0 = hanches.position.clone(), versLocal = new THREE.Matrix3().setFromMatrix4(hanches.parent.matrixWorld).invert();
  const J0 = monde0('Hips'), dec = new THREE.Vector3();

  // jambes : longueurs et angles au repos dans le plan de marche
  const jambes = ['Left', 'Right'].map((c, i) => {
    const h = monde0(c + 'UpLeg'), g = monde0(c + 'Leg'), p = monde0(c + 'Foot'), s = i ? -1 : 1;
    return { c, s, h, p, l1: Math.hypot(g.y - h.y, g.z - h.z), l2: Math.hypot(p.y - g.y, p.z - g.z), a1: Math.atan2(g.z - h.z, h.y - g.y), a2: Math.atan2(p.z - g.z, g.y - p.y), sol: 0 };
  });
  // bras : de la pose écartée du modèle à des bras qui pendent, coudes à peine pliés, doigts relâchés
  const bras = ['Left', 'Right'].map((c, i) => {
    const s = i ? -1 : 1, e = monde0(c + 'Arm'), co = monde0(c + 'ForeArm'), po = monde0(c + 'Hand');
    const A = new THREE.Quaternion().setFromUnitVectors(co.clone().sub(e).normalize(), new THREE.Vector3(s * 0.15, -1, 0.0).normalize());
    const but = new THREE.Vector3(s * 0.07, -1, 0.1).normalize();
    const F = new THREE.Quaternion().setFromUnitVectors(po.clone().sub(co).normalize(), but.applyQuaternion(A.clone().invert()));
    // la paume regarde la cuisse : les doigts se ferment vers elle
    const paume = new THREE.Vector3(-s, 0, 0).applyQuaternion(A.clone().multiply(F).invert());
    for (const doigt of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) for (let k = 1; k <= 3; k++) {
      const b = os[`${c}Hand${doigt}${k}`], suite = os[`${c}Hand${doigt}${k + 1}`]; if (!b || !suite) continue;
      const u = suite.getWorldPosition(new THREE.Vector3()).sub(b.getWorldPosition(new THREE.Vector3())).normalize(), axe = u.cross(paume).normalize();
      b.userData.pli = new THREE.Quaternion().setFromAxisAngle(axe, doigt === 'Thumb' ? 0.08 : 0.16 + k * 0.07 + (doigt === 'Pinky' ? 0.08 : doigt === 'Index' ? -0.06 : 0));
    }
    return { c, s, A, Ai: A.clone().invert(), F };
  });
  for (const [nom, b] of Object.entries(os)) if (b.userData.pli) tourner(nom, b.userData.pli);

  // le modèle est debout sur y = 0 ; ses semelles le rehaussent un peu
  const boite = new THREE.Box3().setFromObject(corps, true), haut = boite.max.y + EPAISSEUR_SEMELLE;
  const k = TAILLE_M / haut;
  root.scale.setScalar(k); root.position.y = EPAISSEUR_SEMELLE * k;

  // --- animation ---
  let phase = 0, marche = 0, course = 0, air = 0, t = 0;
  const essai = new THREE.Vector3();

  /** dt = 0 (le personnage vient d'être placé) : la pose de repos, sans transition. */
  function animer(dt, etat, monde) {
    const v = etat.allure || 0, assis = etat.assis ? 1 : 0;
    t += dt;
    marche = lisser(marche, assis ? 0 : clamp(v / 1.1, 0, 1), 9, dt);
    course = lisser(course, clamp((v - 3.4) / 2.6, 0, 1), 6, dt);
    air = lisser(air, etat.auSol || assis ? 0 : 1, etat.auSol ? 18 : 10, dt);
    if (dt === 0) for (const j of jambes) j.sol = 0;

    // cadence et durée d'appui : le pied posé recule exactement à la vitesse du corps, il ne glisse pas
    const cadence = v < 3.2 ? 0.85 + 0.85 * clamp(v / 3.2, 0, 1) : 1.7 + 0.12 * clamp((v - 3.2) / 3.6, 0, 1);
    const appui = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.62, 0.4, clamp(v / 3.2, 0, 1)), 0.23, course);
    const foulee = Math.min(v * appui / cadence / k, 1.0);                           // en unités du modèle
    if (v > 0.08 && etat.auSol) phase = (phase + dt * cadence) % 1; else if (marche < 0.02) phase = 0.3;

    // où chaque cheville doit être, par rapport au repos
    const cibles = jambes.map((j, i) => {
      const u = (phase + i * 0.5) % 1; let z, y, tang;
      if (u < appui) {
        const s = u / appui;
        z = foulee * (0.5 - s);
        const decolle = smoothstep(0.55, 1, s), pose = 1 - smoothstep(0, 0.25, s);
        y = decolle * (0.115 + 0.05 * course) + pose * 0.016 * (1 - course);    // talon levé en poussant : la pointe ne s'enfonce pas
        tang = decolle * (0.55 + 0.25 * course) - pose * 0.28 * (1 - course);      // pointe vers le bas en poussant, levée au talon
      } else {
        const s = (u - appui) / (1 - appui), e = s * s * (3 - 2 * s);
        z = foulee * (e - 0.5) - course * 0.2 * Math.sin(Math.PI * s) * (1 - s);
        y = (0.115 + 0.05 * course) * (1 - e) + 0.016 * (1 - course) * smoothstep(0.6, 1, s) + Math.sin(Math.PI * s) * (0.09 + 0.24 * course);
        tang = (0.55 + 0.25 * course) * (1 - smoothstep(0, 0.6, s)) - 0.28 * (1 - course) * smoothstep(0.6, 1, s) + course * 0.4 * Math.sin(Math.PI * s);
      }
      z = z * marche + (i ? -0.012 : 0.022) * (1 - marche); y *= marche; tang *= marche;
      if (air > 0.001) {
        const monte = etat.vy > -1.5 ? 1 : 0.45;
        z = THREE.MathUtils.lerp(z, i ? -0.13 : 0.16, air); y = THREE.MathUtils.lerp(y, (i ? 0.17 : 0.3) * monte, air); tang = THREE.MathUtils.lerp(tang, i ? 0.6 : 0.15, air);
      }
      if (assis) { z = 0.46; y = 0.03; tang = 0; }
      // le sol sous ce pied (marches, rampes)
      let sol = 0;
      if (monde && monde.actuel !== null && etat.auSol && !assis && etat.pos) {
        const x = j.p.x * k * 0.75, av = z * k, c = Math.cos(etat.cap), s = Math.sin(etat.cap);
        essai.set(etat.pos.x + x * c + av * s, etat.pos.y, etat.pos.z - x * s + av * c);
        const h = monde.sol(essai.x, essai.z, etat.pos.y) - etat.pos.y;
        if (Math.abs(h) < 0.42) sol = h / k;
      }
      j.sol = lisser(j.sol, sol, 16, dt);
      return { z, y: y + j.sol, tang, u };
    });

    // bassin : il monte et descend avec le pas, et descend assez pour que les deux pieds posés soient atteints
    const onde = Math.cos(4 * Math.PI * (phase - appui / 2));
    let dy = -0.01 + marche * (-0.035 - 0.015 * course + onde * THREE.MathUtils.lerp(0.018, -0.032, course));
    dy += Math.min(0, jambes[0].sol, jambes[1].sol) * 0.6;
    const souffle = Math.sin(t * 1.7), balance = Math.sin(t * 0.43);
    const dx = balance * 0.007 * (1 - marche) + Math.sin(2 * Math.PI * (phase - appui / 2)) * 0.012 * marche * (1 - course);
    if (air < 0.5 && !assis) jambes.forEach((j, i) => {
      const c = cibles[i]; if (c.u >= appui && marche > 0.5) return;
      const L = (j.l1 + j.l2) * 0.9985, ez = j.p.z + c.z - j.h.z;
      const possible = j.p.y + c.y + Math.sqrt(Math.max(0.05, L * L - ez * ez)) - j.h.y;
      dy = Math.min(dy, possible);
    });
    dy = Math.max(dy, -0.2);
    if (assis) dy = -0.47;
    const dzH = assis ? -0.04 : 0;
    hanches.position.copy(hanches0).add(dec.set(dx, dy, dzH).applyMatrix3(versLocal));
    const vrille = Math.sin(2 * Math.PI * phase) * marche * (0.06 + 0.05 * course);
    tourner('Hips', ry(-vrille * 0.6));

    // jambes : cinématique inverse à deux os
    jambes.forEach((j, i) => {
      const c = cibles[i];
      const ez = j.p.z + c.z - (j.h.z + dzH), ey = j.p.y + c.y - (j.h.y + dy);
      const d = clamp(Math.hypot(ez, ey), Math.abs(j.l1 - j.l2) + 0.02, (j.l1 + j.l2) * 0.999);
      const a1 = Math.atan2(ez, -ey) + Math.acos(clamp((j.l1 * j.l1 + d * d - j.l2 * j.l2) / (2 * j.l1 * d), -1, 1));
      const a2 = Math.atan2(ez - j.l1 * Math.sin(a1), -(ey + j.l1 * Math.cos(a1)));
      const cuisse = -(a1 - j.a1), tibia = -(a2 - j.a2) - cuisse;
      const serre = rz(-j.s * 0.05);                                               // les pieds un peu moins écartés qu'au repos
      tourner(j.c + 'UpLeg', ry(vrille * 0.6).multiply(rx(cuisse)).multiply(serre));
      tourner(j.c + 'Leg', rx(tibia));
      tourner(j.c + 'Foot', rz(j.s * 0.05).multiply(rx(c.tang - cuisse - tibia)));
      tourner(j.c + 'ToeBase', rx(-Math.max(0, c.tang) * 0.7 * (c.u < appui ? 1 : 0.2)));
    });

    // buste : penché en courant, épaules opposées au bassin, respiration au repos
    const pente = clamp((jambes[0].sol + jambes[1].sol) * 0.25, -0.05, 0.08);
    const penche = marche * (0.045 + 0.17 * course) + air * 0.07 + pente;
    const repit = souffle * 0.011 * (1 - marche);
    tourner('Spine', rx(penche * 0.4).multiply(ry(vrille * 0.5)));
    tourner('Spine1', rx(penche * 0.35 + repit).multiply(ry(vrille * 0.5)));
    tourner('Spine2', rx(penche * 0.25 - repit * 1.6).multiply(ry(vrille * 0.4)));
    const coup = Math.sin(t * 0.31) * Math.sin(t * 0.17 + 2) * 0.3 * (1 - marche);
    tourner('Neck', rx(-penche * 0.35 + repit).multiply(ry(-vrille * 0.4 + coup * 0.4)));
    tourner('Head', rx(-penche * 0.4).multiply(ry(-vrille * 0.4 + coup * 0.6)));

    // bras : à l'opposé de la jambe du même côté
    bras.forEach((b, i) => {
      const u = cibles[i].u, onde2 = Math.cos(2 * Math.PI * (u - appui * 0.1));
      let avantArriere = onde2 * marche * (0.34 + 0.42 * course) + penche * -0.25;       // + : vers l'arrière
      let ecart = b.s * (0.012 * souffle * (1 - marche) + 0.05 * course * marche);
      let pli = 0.12 + marche * (0.18 + 1.15 * course) + Math.max(0, -onde2) * marche * (0.35 + 0.2 * course);
      if (air > 0.001) { avantArriere = THREE.MathUtils.lerp(avantArriere, -0.35 + (i ? 0.3 : -0.1), air); ecart = THREE.MathUtils.lerp(ecart, b.s * (etat.vy > -2 ? 0.38 : 0.6), air); pli = THREE.MathUtils.lerp(pli, 0.8, air); }
      if (assis) { avantArriere = -0.55; ecart = 0; pli = 1.0; }
      const clavicule = os[b.c + 'Shoulder'] ? rz(b.s * (-0.035 + 0.012 * souffle * (1 - marche) + 0.06 * air)).multiply(ry(b.s * avantArriere * 0.08)) : null;
      if (clavicule) tourner(b.c + 'Shoulder', clavicule);
      tourner(b.c + 'Arm', rx(avantArriere).multiply(rz(ecart)).multiply(b.A));
      tourner(b.c + 'ForeArm', b.Ai.clone().multiply(rx(-pli)).multiply(b.A).multiply(b.F));
    });
  }

  animer(0, { allure: 0, auSol: true, cap: 0, vy: 0 });
  return { root, animer, corps, habit, os };
}
