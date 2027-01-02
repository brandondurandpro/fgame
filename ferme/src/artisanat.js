// Menu de fabrication (touche C) : des ingrédients du sac à l’objet fini.
// Contrat commun : constructor({ jeu, scene, M, monde, maison, nature, perso, sol, solV, terrain, renderer, camera }), maj(dt), touche(code) -> vrai si prise,
// clic(bouton) -> vrai si pris, etat() -> objet JSON, restaurer(etat).
import { OBJETS, ICONES } from './inventaire.js';

const $ = id => document.getElementById(id);
/** cout : { objet: quantité } ; donne : [objet, quantité] rangé dans le sac, ou outil gardé à part.
 * D'autres modules ajoutent leurs recettes avec RECETTES.push({ nom, cat, texte, cout, icone, ... }) ; cat : l'onglet (CATEGORIES), 9 recettes au plus par onglet.
 * faire(jeu) : fabrique autre chose qu'un objet du sac, rend un message d'erreur ou rien ; deja(jeu) : déjà acquis.
 * differe : rien n'est payé ici, le menu se ferme et faire(jeu) se charge du reste (pose d'une construction : il paie à la pose). icone : clé de ICONES. */
export const RECETTES = [
  { nom: 'Planches', donne: ['planches', 3], cout: { bois: 1 }, texte: 'Une bûche fendue et débitée.' },
  { nom: 'Pelle', outil: 'pelle', cout: { bois: 1, planches: 2 }, texte: 'Un manche, un fer taillé. Pour creuser.' },
  { nom: 'Bandage', donne: ['bandage', 1], cout: { bois: 1, eau: 1 }, texte: 'De l’écorce bouillie dans un linge propre.' },
  { nom: 'Repas chaud', donne: ['repas', 1], cout: { bois: 1, conserve: 1 }, texte: 'Un petit feu, et la conserve devient un repas.' },
  { nom: 'Cartouches', donne: ['munitions', 12], cout: { batterie: 1, pierre: 2 }, texte: 'Le plomb de la batterie, fondu entre deux pierres.' }
];

export const CATEGORIES = [['objets', 'Objets'], ['armes', 'Armes'], ['constructions', 'Constructions']];

export class Artisanat {
  constructor(o) {
    Object.assign(this, o); this.ouvert = false; this.cat = 'objets'; this.sel = 0; /* le bâtiment regardé */ const p = $('atelier'); p.onclick = e => { if (!this.ouvert) return; /* Entrée sur un bouton le reclique après coup */ const b = e.target.closest?.('button[data-r]'), c = e.target.closest?.('button[data-c]'), s = e.target.closest?.('li[data-s]'); if (b) this.fabriquer(+b.dataset.r); else if (s) this.choisir(+s.dataset.s); else if (c) { this.cat = c.dataset.c; this.dessiner(); } else if (e.target === p) this.fermer(); }; p.oncontextmenu = e => e.preventDefault();
    document.addEventListener('pointerlockchange', () => { if (this.ouvert && document.pointerLockElement) document.exitPointerLock(); });
  }
  /** La vue tournante avance avec le jeu. */
  maj(dt) { const r = this.ouvert && this.cat === 'constructions' && this.liste()[this.sel]; if (r?.plan) { const C = this.jeu.construction; C.images.tourner(C.modele(r.plan), $('atelier-3d')); } }
  /** Ouvert, le menu garde toutes les touches. */
  touche(k) {
    const j = this.jeu; if (this.ouvert) { const n = /^(?:Digit|Numpad)(\d)$/.exec(k); const B = this.cat === 'constructions', h = ['KeyW', 'ArrowUp'].includes(k) ? -1 : ['KeyS', 'ArrowDown'].includes(k) ? 1 : 0; /* les bâtiments : un chiffre montre, Entrée pose */ if (k === 'Escape' || k === 'KeyC') this.fermer(); else if (n) B ? this.choisir(+n[1] - 1) : this.fabriquer(+n[1] - 1); else if (B && h) this.choisir((this.sel + h + this.liste().length) % this.liste().length); else if (B && (k === 'Enter' || k === 'NumpadEnter')) this.fabriquer(this.sel); else if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) this.tourner(k === 'KeyA' || k === 'ArrowLeft' ? -1 : 1); return true; }
    if (k !== 'KeyC' || j.mode !== 'pied' || j.transition || j.inventaire?.ouvert || j.barricades?.actif) return false; this.ouvrir(); return true;
  }
  clic(b) { return this.ouvert; }
  ouvrir() { const j = this.jeu; this.ouvert = true; j.T.clear(); j.arme.vise = false; j.verrou = false; document.exitPointerLock?.(); this.dessiner(); $('atelier').hidden = false; }
  fermer(reprendre = true) { if (!this.ouvert) return; this.ouvert = false; $('atelier').hidden = true; if (reprendre) this.jeu.verrouiller(); }
  manque(r) { const inv = this.jeu.inventaire; return Object.entries(r.cout).filter(([o, n]) => inv.compter(o) < n); }
  /** Les recettes de l'onglet ouvert. */
  liste() { return RECETTES.filter(r => (r.cat || 'objets') === this.cat); }
  tourner(s) { const L = CATEGORIES.filter(([c]) => RECETTES.some(r => (r.cat || 'objets') === c)).map(([c]) => c); this.cat = L[(L.indexOf(this.cat) + s + L.length) % L.length]; this.dessiner(); }
  choisir(i) { if (!this.liste()[i]) return; this.sel = i; this.dessiner(); }
  acquis(r) { return r.deja ? r.deja(this.jeu) : !!r.outil && this.jeu.outillage.a(r.outil); }
  fabriquer(i) {
    const r = this.liste()[i], j = this.jeu, inv = j.inventaire; if (!r) return;
    if (this.acquis(r)) return inv.avis('Tu l’as déjà');
    const m = this.manque(r); if (m.length) { j.son.jouer('vide'); return inv.avis('Il manque : ' + m.map(([o, n]) => `${OBJETS[o].nom.toLowerCase()} (${inv.compter(o)}/${n})`).join(', ')); }
    if (r.differe) { this.fermer(); const err = r.faire(j); if (err) { j.son.jouer('vide'); inv.avis(err); } return; }
    const avant = inv.sac.map(s => s && { ...s }); for (const [o, n] of Object.entries(r.cout)) inv.retirer(o, n);
    if (r.donne && inv.mettre(...r.donne) < r.donne[1]) { inv.sac = avant; return inv.avis('Le sac est plein'); }
    if (r.faire) { const err = r.faire(j); if (err) { inv.sac = avant; j.son.jouer('vide'); return inv.avis(err); } } j.son.jouer('chargeur'); j.son.jouer('craque'); if (r.outil) j.outillage.donner(r.outil); else if (r.donne) inv.avis(`+ ${r.donne[1]} × ${OBJETS[r.donne[0]].nom}`); this.dessiner();
  }
  dessiner() {
    const j = this.jeu, inv = j.inventaire, icone = k => `<svg viewBox="0 0 24 24">${ICONES[k]}</svg>`;
    $('atelier-onglets').innerHTML = CATEGORIES.filter(([c]) => RECETTES.some(r => (r.cat || 'objets') === c)).map(([c, n]) => `<button data-c="${c}" aria-pressed="${c === this.cat}">${n}</button>`).join('');
    $('atelier-stock').textContent = ['bois', 'planches', 'pierre', 'terre', 'ferraille'].map(o => `${OBJETS[o].nom} : ${inv.compter(o)}`).join('   ');
    const couts = r => Object.entries(r.cout).map(([o, n]) => `<span class="${inv.compter(o) < n ? 'court' : ''}">${OBJETS[o].nom.toLowerCase()} ${inv.compter(o)}/${n}</span>`).join(' · ');
    const L = this.liste(), bati = this.cat === 'constructions', C = j.construction; $('atelier').classList.toggle('large', bati); $('atelier-vue').hidden = !bati; this.sel = Math.max(0, Math.min(this.sel, L.length - 1));
    $('atelier-pied').innerHTML = (bati ? `<kbd>1</kbd> à <kbd>${L.length}</kbd> ou <kbd>↑</kbd> <kbd>↓</kbd> regarder &nbsp; <kbd>Entrée</kbd> poser` : '<kbd>1</kbd> à <kbd>9</kbd> fabriquer') + ' &nbsp; <kbd>Tab</kbd> onglet &nbsp; <kbd>C</kbd> <kbd>Échap</kbd> fermer &nbsp; Le temps continue de s’écouler.';
    $('atelier-recettes').innerHTML = L.map((r, i) => { const fait = this.acquis(r), ok = !fait && !this.manque(r).length, image = r.plan ? `<img src="${C.vignette(r.plan)}" alt="">` : icone(r.icone || r.outil || r.donne?.[0]);
      if (bati) return `<li data-s="${i}" class="${ok ? '' : 'non'}" aria-current="${i === this.sel}"><kbd>${i + 1}</kbd>${image}<div><strong>${r.nom}</strong><small>${couts(r)}</small></div></li>`;
      return `<li class="${ok ? '' : 'non'}"><kbd>${i + 1}</kbd>${image}<div><strong>${r.nom}${r.donne?.[1] > 1 ? ' × ' + r.donne[1] : ''}</strong><p>${r.texte}</p><small>${couts(r)}</small></div><button data-r="${i}">${fait ? 'Déjà là' : r.differe ? 'Poser' : 'Fabriquer'}</button></li>`; }).join('');
    const r = bati && L[this.sel]; if (!r) return; const F = r.plan && C.fiche(r.plan), ok = !this.manque(r).length;
    $('atelier-3d').hidden = !F; $('atelier-fiche').innerHTML = `<h3>${r.nom}</h3><p>${r.texte}</p>` + (F ? `<dl><dt>Taille</dt><dd>${F.taille}</dd><dt>Contient</dt><dd>${F.contenu}</dd><dt>Solidité</dt><dd>${F.solidite} <i>(coups encaissés)</i></dd><dt>Coût</dt><dd class="couts">${couts(r)}</dd></dl>` : '') + `<button data-r="${this.sel}" class="${ok ? '' : 'non'}">${ok ? 'Poser' : 'Il manque des matériaux'}</button>`;
  }
  etat() { return null; }
  restaurer(e) {}
}
