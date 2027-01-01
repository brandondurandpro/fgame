// Histoire : réveil, indices, journal (J), départ pour le refuge et retrouvailles.
// Contrat commun : touche(code), clic(bouton), maj(dt), etat(), restaurer(etat).
import * as THREE from 'three';
import { VILLE, TROTTOIR } from './relief.js';
import { IMMEUBLES, TOUR } from './plan.js';
import { Refuge, REFUGE } from './refuge.js';
import { equiper } from './matieres.js';

const PI = Math.PI, SOL = TROTTOIR + 0.015, F = 0.55, N1 = -3.45, V = (x, y, z) => new THREE.Vector3(x, y, z), $ = id => document.getElementById(id), doux = t => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t;
/** Sortie est de la ville : au-delà, le pick-up prend la route de Saint-Aubin. */
const SORTIE = { x: VILLE.x + 156, z: VILLE.z, demi: 14 };

// ------------------------------------------------------------------ les indices : l'ordre de découverte est libre
export const INDICES = [
  { id: 'mot', requis: true, titre: 'Le mot de Claire', ou: 'La chambre', libelle: 'Lire le mot posé sur le lit', piste: 'Chercher autour du lit', savoir: 'Claire, Léa et Tom sont partis vivants, avec un convoi civil.', forme: 'feuille',
    texte: ['Marc,', 'Trois jours que tu brûles de fièvre, et je n’arrive pas à te réveiller. Les morts remontent la route. Un convoi civil passe ce matin : j’emmène Léa et Tom, je ne peux pas faire autrement.', 'Je ne sais pas encore où ils nous conduisent. J’ai réglé le poste radio de l’abri, sous le débarras : écoute-le, j’y laisserai un message.', 'On t’attend. — Claire'] },
  { id: 'radio', requis: true, titre: 'Message radio enregistré', ou: 'L’abri sous la maison', libelle: 'Écouter l’enregistrement radio', piste: 'Écouter la radio de l’abri, sous le débarras (la trappe)', savoir: 'Le convoi est sorti de la ville par l’EST.', forme: 'radio',
    texte: ['« …ici le convoi civil de la vallée. La nationale est coupée : nous traversons la ville et nous sortons par l’EST. La liste des passagers est déposée au Crédit de la Vallée, dans le bureau du directeur. Je répète : à la banque. »', 'Puis une voix, tout près du micro : « Marc, c’est moi. Les enfants vont bien. Passe à la banque. »'] },
  { id: 'banque', requis: true, titre: 'La liste du convoi', ou: 'Crédit de la Vallée, bureau du directeur', libelle: 'Consulter le registre du convoi', piste: 'Trouver la liste du convoi à la banque, en ville', savoir: 'Pas de camp militaire : ils sont dans un petit refuge.', forme: 'registre',
    texte: ['REGISTRE DU CONVOI — copie', '14. LEMAIRE Claire · 15. LEMAIRE Léa, 9 ans · 16. LEMAIRE Tom, 6 ans', 'Dans la marge : « Le camp militaire est tombé. Nous montons à un petit refuge, chez des gens sûrs. La nuit d’avant le départ, la mère et les enfants ont dormi chez Mme Moreau, appartement 1A, Résidence des Tilleuls. »'] },
  { id: 'dessin', requis: true, titre: 'Le dessin de Léa', ou: 'Résidence des Tilleuls, appartement 1A', libelle: 'Regarder le dessin d’enfant', piste: 'Fouiller l’appartement 1A de la Résidence des Tilleuls, en ville', savoir: 'Le refuge s’appelle Saint-Aubin : un chalet au toit rouge parmi les sapins.', forme: 'dessin',
    texte: ['Un dessin aux crayons de couleur : un chalet au toit rouge, un grand feu, des sapins tout autour. En haut, en lettres qui penchent : « SAINT-AUBIN — on va là, papa ».', 'Au dos, de la main de Claire : « Le passeur de la planque, à l’entrée ouest de la ville, côté sud de la grand-rue, connaît la route. »'] },
  { id: 'carte', requis: true, titre: 'La carte du passeur', ou: 'La planque, à l’ouest de la ville', libelle: 'Déplier la carte annotée', piste: 'Chercher la planque du passeur, à l’entrée ouest de la ville', savoir: 'La route de Saint-Aubin : la grand-rue plein est, en pick-up.', forme: 'carte',
    texte: ['Une carte routière froissée. La grand-rue est surlignée en rouge jusqu’au bord de la feuille, vers l’est.', '« SAINT-AUBIN : sortir de la ville par l’est et ne pas s’arrêter. J’ai conduit la femme et les deux petits. Ils sont arrivés. »'] },
  { id: 'boite', requis: false, titre: 'La boîte enterrée', ou: 'La cour, au pied du ruban rouge', libelle: 'Déterrer la boîte au pied du ruban', piste: 'Un ruban rouge signale quelque chose dans la cour', savoir: 'Léa t’a laissé son bracelet. Ils ne t’ont pas abandonné.', forme: 'ruban',
    texte: ['Une boîte en fer. Dedans, une photo de vous quatre au bord d’un étang, et le bracelet de perles de Léa.', 'Au dos de la photo : « Pour que tu saches qu’on ne t’a pas laissé. »'] },
  { id: 'guet', requis: false, titre: 'Le carnet du guetteur', ou: 'Le toit du Sirocco', libelle: 'Lire le carnet du guetteur', piste: 'On voit loin depuis le toit du Sirocco', savoir: 'Une fumée s’élève à l’est : quelqu’un vit là-bas.', forme: 'carnet',
    texte: ['Des jumelles et un carnet : « Jour 3. Le convoi est parti vers l’est, tous les véhicules. »', '« Jour 5. Fumée claire au-dessus des sapins, là-bas, matin et soir. Quelqu’un y vit. »'] },
];
const REQUIS = INDICES.filter(i => i.requis);

// ------------------------------------------------------------------ objets des indices
function dessinToile(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const lignes = (g, x0, x1, y0, n, pas, c = '#3a3a52') => { g.strokeStyle = c; g.lineWidth = 3; for (let i = 0; i < n; i++) { g.beginPath(); let x = x0; g.moveTo(x, y0 + i * pas); const fin = x1 - (i * 53 % 70); while (x < fin) { x += 9; g.lineTo(x, y0 + i * pas + Math.sin(x * 0.7 + i) * 3); } g.stroke(); } };
const ART = {
  feuille: (g, w, h) => { g.fillStyle = '#e8e0c8'; g.fillRect(0, 0, w, h); lignes(g, 24, w - 24, 50, 11, 26); },
  registre: (g, w, h) => { g.fillStyle = '#d8ceae'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a7a5a'; g.lineWidth = 2; for (let y = 40; y < h; y += 30) { g.beginPath(); g.moveTo(12, y); g.lineTo(w - 12, y); g.stroke(); } lignes(g, 30, w - 30, 60, 9, 30, '#2a2a3a'); g.fillStyle = '#8c1d18'; g.fillRect(16, 10, w - 32, 12); },
  dessin: (g, w, h) => { g.fillStyle = '#f2eee0'; g.fillRect(0, 0, w, h); g.lineWidth = 8; g.fillStyle = '#b8782a'; g.fillRect(60, 180, 110, 90); g.fillStyle = '#c8281c'; g.beginPath(); g.moveTo(45, 180); g.lineTo(115, 110); g.lineTo(185, 180); g.fill(); g.fillStyle = '#e87818'; g.beginPath(); g.moveTo(195, 270); g.lineTo(215, 215); g.lineTo(235, 270); g.fill(); g.fillStyle = '#2a7a3a'; for (const x of [22, 228]) { g.beginPath(); g.moveTo(x - 20, 180); g.lineTo(x, 90); g.lineTo(x + 20, 180); g.fill(); } g.fillStyle = '#28447a'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText('SAINT-AUBIN', w / 2, 55); },
  carte: (g, w, h) => { g.fillStyle = '#d8d2b4'; g.fillRect(0, 0, w, h); g.strokeStyle = '#9a9478'; g.lineWidth = 4; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(0, i * 55 + 20); g.bezierCurveTo(80, i * 40, 170, i * 70, w, i * 50 + 10); g.stroke(); } g.strokeStyle = '#c01c10'; g.lineWidth = 10; g.beginPath(); g.moveTo(20, h / 2); g.lineTo(w, h / 2 - 20); g.stroke(); g.beginPath(); g.arc(w - 34, h / 2 - 20, 22, 0, 6.3); g.stroke(); },
};
function objet(forme) {
  const g = new THREE.Group(), m = (c, o = {}) => equiper(new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o }), { nom: o.map ? 'indice-dessin' : 'indice' }), B = (mat, w, h, d, x = 0, y = 0, z = 0, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; g.add(o); return o; };
  const plat = (art, w, d, y = 0.006) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m('#a8a498', { map: dessinToile(256, Math.round(256 * d / w), ART[art]) })); o.rotation.set(-PI / 2, 0, 0.25); o.position.y = y; o.receiveShadow = true; g.add(o); };
  if (forme === 'feuille') plat('feuille', 0.22, 0.3);
  if (forme === 'dessin') plat('dessin', 0.34, 0.4);
  if (forme === 'carte') plat('carte', 0.55, 0.4);
  if (forme === 'registre') { B(m('#3a1c14'), 0.46, 0.04, 0.34, 0, 0.02, 0, 0.25); plat('registre', 0.42, 0.3, 0.043); }
  if (forme === 'radio') { B(m('#2c3428', { roughness: 0.6 }), 0.34, 0.13, 0.2, 0, 0.065); for (const x of [-0.08, 0.06]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20), m('#a8a898', { metalness: 0.6 })); o.position.set(x, 0.136, 0); g.add(o); } B(m('#400800', { emissive: '#ff2a10', emissiveIntensity: 6 }), 0.018, 0.018, 0.018, 0.14, 0.14, 0.06); }
  if (forme === 'carnet') { B(m('#2a3a4a'), 0.2, 0.035, 0.27, 0, 0.018, 0, 0.3); for (const x of [-0.04, 0.04]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.044, 0.15, 14), m('#141412', { roughness: 0.4 })); o.rotation.x = PI / 2; o.position.set(0.24 + x, 0.045, 0); g.add(o); } }
  if (forme === 'ruban') { B(m('#4a3420'), 0.05, 0.75, 0.05, 0, 0.375); const r = m('#b01810', { emissive: '#500600', side: THREE.DoubleSide }); B(r, 0.09, 0.07, 0.09, 0, 0.66); for (const [x, a] of [[0.09, -0.5], [0.06, -0.9]]) { const o = B(r, 0.16, 0.05, 0.008, x, 0.6 - x * 0.6, 0.01); o.rotation.z = a; } const t = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 6, 0, PI * 2, 0, PI / 2), m('#3a2616', { roughness: 1 })); t.scale.y = 0.18; t.position.set(0.25, -0.01, 0.1); g.add(t); }
  return g;
}
let halo = null;
function lueur() { halo ??= new THREE.SpriteMaterial({ map: dessinToile(64, 64, g => { const d = g.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, 'rgba(255,214,130,1)'); d.addColorStop(0.35, 'rgba(255,190,70,.35)'); d.addColorStop(1, 'rgba(255,170,40,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); }), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }); const s = new THREE.Sprite(halo); s.scale.setScalar(0.14); return s; }

const STYLE = `
#hist-but { position: absolute; left: 28px; top: 84px; max-width: 300px; } #hist-but b { display: block; color: var(--ambre); font-size: 14px; } #hist-but small { display: flex; align-items: center; gap: 7px; margin-top: 6px; opacity: .85; font-size: 14px; }
.hist-voile { position: fixed; inset: 0; display: grid; place-content: safe center; padding: 16px; background: rgb(12 9 6 / .6); z-index: 5; }
.hist-voile section { width: min(720px, calc(100vw - 32px)); max-height: calc(100vh - 48px); overflow: auto; padding: 20px 26px; background: rgb(20 15 10 / .95); border: 1px solid rgb(239 230 210 / .3); border-top: 3px solid var(--ambre); }
.hist-voile h2 { margin: 0 0 4px; } .hist-voile h3 { margin: 16px 0 2px; font-size: 18px; color: var(--ambre); } .hist-voile p { margin: 7px 0; } .hist-voile em { font-style: normal; opacity: .65; font-size: 14px; } .hist-voile ul { margin: 6px 0; padding-left: 20px; }
.hist-voile footer { margin-top: 14px; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; opacity: .9; } .hist-voile button { padding: 9px 22px; border: 1px solid var(--ambre); background: none; color: var(--os); font: inherit; font-weight: 700; cursor: pointer; } .hist-voile button:first-child { background: var(--ambre); color: #1b1309; }
#hist-noir { position: fixed; inset: 0; background: #000; pointer-events: none; z-index: 3; }
#hist-dit { position: fixed; left: 50%; bottom: 12%; transform: translateX(-50%); width: min(720px, 90vw); text-align: center; font-size: 25px; text-shadow: var(--ombre); pointer-events: none; z-index: 4; } #hist-dit small { display: block; font-size: 14px; opacity: .6; margin-top: 10px; }
body.hist-recit #hud { visibility: hidden; }
#hist-neuf { padding: 12px 20px; border: 1px solid rgb(239 230 210 / .45); background: rgb(18 14 10 / .6); color: var(--os); font: inherit; cursor: pointer; }
@media (max-width: 760px) { #hist-but { top: 74px; max-width: 220px; font-size: 14px; } }`;

export class Histoire {
  constructor(o) {
    Object.assign(this, o); const u = new URLSearchParams(location.search); this.actif = !u.has('ville') && !u.has('cuire');
    this.reveille = false; this.fin = false; this.auRefuge = false; this.trouves = new Set(); this.lieuRefuge = null; this.ouvert = false; this.genre = null; this.intro = null; this.scenario = null; this.t = 0; this.pause = 0; this.cache = false; this.objets = new Map();
    if (!this.actif) return;
    this.ancienne = !u.has('neuf') && !!localStorage.getItem('fgame-cour-1'); const dl = document.querySelector('#menu dl'); if (dl && ![...dl.querySelectorAll('kbd')].some(k => k.textContent === 'J')) dl.insertAdjacentHTML('beforeend', '<dt><kbd>J</kbd></dt><dd>Journal : les indices pour retrouver sa famille</dd>');
    const st = document.createElement('style'); st.textContent = STYLE; document.head.append(st);
    const el = (tag, id, parent = document.body, cls = '') => { const e = document.createElement(tag); e.id = id; e.className = cls; e.hidden = true; parent.append(e); return e; };
    this.but = el('div', 'hist-but', $('hud')); this.noir = el('div', 'hist-noir'); this.dit = el('div', 'hist-dit'); this.page = el('div', 'hist-page', document.body, 'hist-voile'); this.page.setAttribute('role', 'dialog');
    const neuf = this.neuf = el('button', 'hist-neuf', $('choix') || document.body); neuf.textContent = 'Nouvelle partie'; neuf.onclick = () => { if (!this.sur) { this.sur = true; neuf.textContent = 'Effacer la partie ? Cliquer encore'; return; } this.recommencer(); };
    this.poser();
  }
  recommencer() { const u = new URLSearchParams(location.search); u.delete('ville'); u.delete('etage'); u.set('neuf', '1'); location.href = location.pathname + '?' + u; }

  /** Place les indices et leurs actions. Les immeubles bâtis à la demande ont leur place calculée d'avance. */
  poser() {
    const J = this.jeu, maison = (x, y, z) => this.maison.localToWorld(V(x, y, z)), ville = (u, y, v) => V(VILLE.x + u, y, VILLE.z + v), res = IMMEUBLES.find(b => b.cle === 'residence'), siro = IMMEUBLES.find(b => !b.cle || b.cle === 'sirocco'), sol = (x, z, y = 1) => this.monde.sol(x, z, y);
    this.maison.updateMatrixWorld(true);
    const cour = maison(-7, 0, 5.5); cour.y = sol(cour.x, cour.z);
    const PLACES = { mot: maison(-3.28, F + 0.56, -4.75), radio: maison(-13.3, N1 + 0.79, -5.75), banque: ville(-9.75, SOL + 0.765, -23.55), dessin: V(res.x + 8.75, TOUR.F[1] + 0.77, res.z + 5.75), carte: ville(-91.7, SOL + 0.765, 18.1), boite: cour, guet: V((siro?.x ?? 296) + 3.2, TOUR.TOIT, (siro?.z ?? -29) + 3.2) };
    for (const I of INDICES) {
      const p = PLACES[I.id], o = objet(I.forme), h = lueur(); o.position.copy(p); o.name = 'indice-' + I.id; this.scene.add(o); h.position.set(p.x, p.y + (I.id === 'boite' ? 0.92 : 0.17), p.z); this.scene.add(h);
      const a = { type: 'indice', id: I.id, w: V(p.x, p.y + (I.id === 'boite' ? 0.7 : 0.1), p.z), rayon: 1.5, libelle: I.libelle, utiliser: () => this.lire(I.id) }; J.actions.push(a); this.objets.set(I.id, { o, h, a, p, I });
    }
  }
  /** Découvre un indice (sans effet s'il est déjà connu) ; renvoie vrai la première fois. */
  trouver(id) {
    if (!this.actif || this.trouves.has(id) || !this.objets.has(id)) return false; this.trouves.add(id); this.relibeller(id); this.jeu.son?.jouer('relais', 2); this.jeu.sauvegarde?.ecrire(); return true;
  }
  relibeller(id) { const q = this.objets.get(id); q.a.libelle = 'Relire : ' + q.I.titre[0].toLowerCase() + q.I.titre.slice(1); }
  lire(id) { const neuf = this.trouver(id), I = this.objets.get(id).I; const c = this.jeu.pelle?.caches?.find(c => c.id === id); if (c) this.jeu.pelle.deterrer(c); this.afficher('indice', `<em>${neuf ? 'Nouvel indice · ' : ''}${I.ou}</em><h2>${I.titre}</h2>${I.texte.map(t => `<p>${t}</p>`).join('')}<h3>Ce que je retiens</h3><p>${I.savoir}</p><p><em>Et maintenant : ${this.objectif()}</em></p><footer><kbd>E</kbd> fermer &nbsp; <kbd>J</kbd> journal</footer>`); }

  pret() { return REQUIS.every(i => this.trouves.has(i.id)); }
  objectif() {
    if (this.fin) return 'La famille est réunie. Explorer librement.';
    if (this.auRefuge) return 'Rejoindre sa famille, près du feu.';
    const manque = REQUIS.find(i => !this.trouves.has(i.id)); if (manque) return manque.piste + '.';
    return this.jeu.mode === 'volant' ? 'Suivre la grand-rue de la ville vers l’est, jusqu’au bout.' : 'Prendre le pick-up et sortir de la ville par l’est, vers Saint-Aubin.';
  }
  journal() {
    const T = INDICES.filter(i => this.trouves.has(i.id)), n = REQUIS.filter(i => this.trouves.has(i.id)).length;
    this.afficher('journal', `<h2>Journal de Marc</h2><p>Retrouver Claire, Léa et Tom.</p><p><em>Pistes : ${n} / ${REQUIS.length} — indices notés : ${T.length} / ${INDICES.length}</em></p><h3>Et maintenant</h3><p>${this.objectif()}</p>${T.length ? `<h3>Ce que je sais</h3><ul>${T.map(i => `<li>${i.savoir}</li>`).join('')}</ul>` : ''}${T.map(i => `<h3>${i.titre}</h3><em>${i.ou}</em>${i.texte.map(t => `<p>${t}</p>`).join('')}`).join('')}<footer><kbd>J</kbd> fermer &nbsp; <kbd>Z</kbd> <kbd>S</kbd> faire défiler</footer>`);
  }
  afficher(genre, html) { this.ouvert = true; this.genre = genre; this.page.innerHTML = `<section>${html}</section>`; this.page.hidden = false; this.jeu.T.clear(); this.jeu.arme.vise = false; if (genre === 'fin') { this.jeu.verrou = false; document.exitPointerLock?.(); } /* l’écran final a des boutons : la souris est rendue */ }
  fermer() { this.ouvert = false; this.genre = null; this.page.hidden = true; this.jeu.T.clear(); }

  touche(k) {
    if (!this.actif) return false; const J = this.jeu;
    if (this.genre === 'fin') { if (k === 'Enter' || k === 'Escape') this.continuer(); return true; }
    if (this.ouvert) { if (k === 'KeyE' || k === 'KeyJ' || k === 'Escape' || k === 'Enter') { this.fermer(); if (k !== 'Escape' && !document.pointerLockElement) J.verrouiller(); } else if (k === 'KeyS' || k === 'ArrowDown') this.page.firstChild.scrollTop += 140; else if (k === 'KeyW' || k === 'ArrowUp') this.page.firstChild.scrollTop -= 140; return true; }
    if (J.mode === 'recit') { if (k === 'Escape') return false; if (this.intro && this.intro.t > 0.4 && (k === 'Space' || k === 'Enter' || k === 'KeyE')) this.lever(); return true; }
    if (k === 'KeyJ' && (J.mode === 'pied' || J.mode === 'volant') && !J.inventaire?.ouvert) { this.journal(); return true; }
    if (k === 'KeyE' && this.auRefuge && J.mode === 'pied' && J.cible?.type === 'camion') { this.repartir(); return true; }
    return false;
  }
  clic() { if (!this.actif) return false; if (this.ouvert || this.jeu.mode === 'recit') { if (this.intro && this.intro.t > 0.4) this.lever(); return true; } return false; }

  // ---------------------------------------------------------------- le réveil
  commencer() {
    if (!this.actif || this.reveille || this.intro) return; const J = this.jeu, w = this.maison.localToWorld(V(-2.72, F, -4.62)), vers = this.maison.localToWorld(V(-3.3, F, -4.75));
    J.x = w.x; J.z = w.z; J.y = J.py = J.pivotY = w.y; J.vx = J.vz = J.vy = 0; J.cap = J.cy = Math.atan2(vers.x - w.x, vers.z - w.z); J.cp = -0.45; J.mode = 'recit'; J.T.clear(); J.S.reset = true; this.perso.racine.visible = false; this.fov = this.camera.fov; this.intro = { t: 0 }; document.body.classList.add('hist-recit'); this.noir.hidden = this.dit.hidden = false; this.camera.fov = 62; this.camera.updateProjectionMatrix(); this.animerIntro(0);
  }
  animerIntro(dt) {
    const I = this.intro, t = (I.t += dt), C = this.camera, m = this.maison, k = (a, b) => doux(Math.min(1, Math.max(0, (t - a) / (b - a))));
    // sur l'oreiller, puis assis, puis debout au bord du lit
    const assis = k(5.5, 8.5), debout = k(9.5, 12.5), tete = V(-3.62, F + 0.80, -5.55), a1 = V(-3.45, F + 1.20, -4.95), a2 = V(-2.72, F + 1.62, -4.45);
    const p = tete.lerp(a1, assis).lerp(a2, debout), c1 = V(-3.45, F + 2.6, -4.7), c2 = V(-1.9, F + 1.1, -3.4), c3 = V(-3.3, F + 0.6, -4.8); const c = c1.lerp(c2, assis).lerp(c3, debout); c.x += Math.sin(t * 1.3) * 0.25 * (1 - debout) * k(3, 5);
    C.position.copy(m.localToWorld(p)); C.lookAt(m.localToWorld(c));
    // les paupières
    this.noir.style.opacity = String(t < 1.2 ? 1 : t < 2.2 ? 1 - k(1.2, 2.2) * 0.85 : t < 2.8 ? 0.15 + k(2.2, 2.8) * 0.75 : 0.9 * (1 - k(2.8, 4.2)));
    const L = t < 3 ? '…' : t < 6 ? 'Ma tête… La fièvre est tombée. Combien de temps ai-je dormi ?' : t < 9.5 ? 'La maison est trop silencieuse. Claire ? Léa ? Tom ?' : 'Personne. Il faut que je les retrouve.'; if (L !== I.ligne) { I.ligne = L; this.dit.innerHTML = `${L}<small>Espace : se lever</small>`; }
    if (t > 13.5) this.lever();
  }
  lever() {
    const J = this.jeu; this.intro = null; this.reveille = true; J.mode = 'pied'; J.T.clear(); J.S.reset = true; this.perso.racine.visible = true; this.camera.fov = this.fov || 46; this.camera.updateProjectionMatrix(); this.noir.hidden = this.dit.hidden = true; document.body.classList.remove('hist-recit'); J.inventaire?.avis?.('Un mot est posé sur le lit. J : journal.'); J.sauvegarde?.ecrire();
  }

  // ---------------------------------------------------------------- Saint-Aubin
  voirRefuge(v) { if (this.lieuRefuge) this.lieuRefuge.o.visible = v; }
  batir() {
    if (this.lieuRefuge) return this.lieuRefuge; const R = this.lieuRefuge = new Refuge(this.scene, this.monde), c = this.maison.worldToLocal(V(REFUGE.x, 0, REFUGE.z));
    this.jeu.lieux.unshift({ nom: 'Saint-Aubin · Le refuge', x0: c.x - 120, x1: c.x + 120, z0: c.z - 120, z1: c.z + 120, y0: -10, y1: 60 }); return R;
  }
  garerPickup(x, z, cap) { const P = this.jeu.pickup; Object.assign(P, { x, z, cap, vx: 0, vz: 0, v: 0, moteur: false, frein: false, phares: false }); P.poser(true); P.appliquer(0.016, { gaz: 0 }); }
  /** Arrivée au refuge, à pied, le pick-up laissé à l'entrée. */
  arriver() {
    const J = this.jeu; this.batir(); this.auRefuge = true; this.ancien = J.refuge; this.garerPickup(REFUGE.x - 24, REFUGE.z - 0.6, PI / 2); this.scene.add(this.perso.racine); this.perso.racine.visible = true; this.monde.camionSolide = true; J.mode = 'pied';
    J.x = REFUGE.x - 17; J.z = REFUGE.z + 1.2; J.y = J.py = J.pivotY = 0; J.vx = J.vz = J.vy = 0; J.air = false; J.cap = J.cy = PI / 2; J.cp = -0.04; J.refuge = [J.x, J.z]; J.S.reset = true; J.T.clear();
  }
  /** Remonter dans le pick-up ramène à la sortie est de la ville. */
  repartir() {
    const J = this.jeu; J.son.jouer('portiere'); J.fondu(() => { this.auRefuge = false; J.refuge = this.ancien || [VILLE.x - 22, VILLE.z - 9.4]; this.garerPickup(VILLE.x + 150, VILLE.z - 3, -PI / 2); const P = J.pickup, r = this.perso.racine; P.moteur = true; J.mode = 'volant'; P.o.add(r); r.position.set(0.40, 0.615, 0); r.rotation.set(0, 0, 0); this.monde.camionSolide = false; J.cc = P.cap; J.oy = 0; J.op = -0.16; J.dc = 5; J.torche = false; J.arme.vise = false; J.x = P.x; J.z = P.z; J.y = J.py = J.pivotY = P.y; J.S.reset = true; });
  }
  retrouvailles() {
    const J = this.jeu, R = this.lieuRefuge, fx = REFUGE.x - 1.6, fz = REFUGE.z + 1.4; this.fin = true; J.mode = 'recit'; J.T.clear(); J.arme.vise = false; J.vx = J.vz = 0; J.cap = J.cy = Math.atan2(fx - J.x, fz - J.z); this.scenario = { t: 0, x: J.x, z: J.z }; document.body.classList.add('hist-recit'); this.dit.hidden = false; R.maj(0, J, true); J.sauvegarde?.ecrire();
  }
  animerScene(dt) {
    const J = this.jeu, S = this.scenario, t = (S.t += dt), fx = REFUGE.x - 1.6, fz = REFUGE.z + 1.4, dx = fx - S.x, dz = fz - S.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, k = doux(Math.min(1, t / 3));
    // la caméra passe de derrière Marc à leur côté
    this.camera.position.set(lerp(S.x - ux * 2.2, S.x + uz * 3.4 + ux * 0.6, k), 1.75 - k * 0.25, lerp(S.z - uz * 2.2, S.z - ux * 3.4 + uz * 0.6, k)); this.camera.lookAt(lerp(fx, S.x + ux * 1.0, k), 0.95, lerp(fz, S.z + uz * 1.0, k));
    const L = t < 2.6 ? 'Léa : « Papa ? … PAPA ! »' : t < 5 ? 'Tom : « Je l’avais dit, qu’il viendrait ! »' : t < 7.5 ? 'Claire : « Tu es là. Tu nous as trouvés. »' : 'Marc : « Je ne vous quitte plus. »'; if (L !== S.ligne) { S.ligne = L; this.dit.textContent = L; }
    if (t > 10.5 && !this.ouvert) { this.dit.hidden = true; this.afficher('fin', `<h2>Retrouvés</h2><p>Marc a traversé la vallée et suivi leurs traces jusqu’à Saint-Aubin. Claire, Léa et Tom sont vivants. Ce soir, autour du feu, la famille est de nouveau au complet.</p><p><em>Indices notés : ${this.trouves.size} / ${INDICES.length}</em></p><footer><button data-a="suite">Continuer à explorer</button><button data-a="neuf">Nouvelle partie</button> &nbsp; <kbd>Entrée</kbd> continuer</footer>`); this.page.querySelector('[data-a="suite"]').onclick = () => this.continuer(); this.page.querySelector('[data-a="neuf"]').onclick = () => this.recommencer(); J.verrou = false; document.exitPointerLock?.(); }
  }
  continuer() { const J = this.jeu; this.fermer(); this.scenario = null; this.dit.hidden = true; document.body.classList.remove('hist-recit'); if (J.mode === 'recit') J.mode = 'pied'; J.S.reset = true; J.verrouiller(); J.inventaire?.avis?.('Le pick-up vous ramène en ville quand vous voulez.'); J.sauvegarde?.ecrire(); }

  // ---------------------------------------------------------------- chaque image
  maj(dt) {
    if (!this.actif) return; const J = this.jeu, m = J.mode; this.t += dt; this.pause = Math.max(0, this.pause - dt);
    this.neuf.hidden = !(this.ancienne || this.reveille || this.trouves.size); if (m !== 'menu' && this.sur) { this.sur = false; this.neuf.textContent = 'Nouvelle partie'; }
    if (m === 'menu') { if (this.ouvert && this.genre !== 'fin') this.fermer(); this.page.style.visibility = this.dit.style.visibility = this.noir.style.visibility = 'hidden'; return; }
    this.page.style.visibility = this.dit.style.visibility = this.noir.style.visibility = '';
    if (this.ouvert) J.T.clear();
    if (this.intro && m === 'recit') this.animerIntro(dt);
    if (this.scenario && m === 'recit') this.animerScene(dt);
    // la boîte enterrée : la pelle la déterre aussi (les mains suffisent, l'histoire ne bloque jamais)
    if (!this.cache && J.sauvegarde?.prete && J.pelle?.cacher) { this.cache = true; if (!this.trouves.has('boite')) { const p = this.objets.get('boite').p; this.objets.get('boite').o.visible = false; this.repereDonne = true; J.pelle.cacher({ x: p.x, z: p.z, id: 'boite', trouver: () => { if (!this.trouves.has('boite')) this.lire('boite'); } }); } }
    const cam = this.camera.position, q = this.quartier;
    for (const [id, o] of this.objets) { const la = id === 'dessin' ? !!q?.tours.has('residence') : id !== 'boite' || !this.repereDonne || this.trouves.has(id); o.o.visible = la; o.h.visible = (la || id === 'boite') && !this.trouves.has(id) && o.h.position.distanceToSquared(cam) < 900; if (o.h.visible) o.h.scale.setScalar(0.12 + Math.sin(this.t * 3) * 0.035); }
    if (this.auRefuge) {
      const P = J.pickup; this.garerPickup(REFUGE.x - 24, REFUGE.z - 0.6, PI / 2); this.lieuRefuge.maj(dt, J, !!this.scenario);
      const dx = J.x - REFUGE.x, dz = J.z - REFUGE.z, d = Math.hypot(dx, dz); if (d > 42) { J.x = REFUGE.x + dx / d * 42; J.z = REFUGE.z + dz / d * 42; }
      if (!this.fin && m === 'pied' && !this.ouvert && Math.hypot(J.x - REFUGE.x + 1.6, J.z - REFUGE.z - 1.4) < 7) this.retrouvailles();
    } else if (m === 'volant' && !J.transition) {
      const P = J.pickup; if (P.x > SORTIE.x && Math.abs(P.z - SORTIE.z) < SORTIE.demi && P.vx > 0.4) { if (this.pret()) { this.fermer(); J.fondu(() => this.arriver()); } else if (!this.pause) { this.pause = 8; J.inventaire?.avis?.('La route continue vers l’est, mais je ne sais pas où chercher. Il me faut d’autres indices (J).'); } }
    }
    this.but.hidden = !this.reveille; if (this.reveille) { const h = `<b>Retrouver sa famille</b>${this.objectif()}<small><kbd>J</kbd> Journal · ${this.trouves.size} indice${this.trouves.size > 1 ? 's' : ''}</small>`; if (h !== this.html) this.but.innerHTML = this.html = h; }
  }
  etat() { return this.actif ? { reveille: this.reveille, trouves: [...this.trouves], fin: this.fin, auRefuge: this.auRefuge } : null; }
  restaurer(e) {
    if (!this.actif || !e) return; this.reveille = !!e.reveille; this.fin = !!e.fin; for (const id of e.trouves || []) if (this.objets.has(id)) { this.trouves.add(id); this.relibeller(id); }
    if (e.auRefuge) this.arriver();
  }
}
