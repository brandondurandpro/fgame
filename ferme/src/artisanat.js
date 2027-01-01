// Menu de fabrication (touche C) : des ingrédients du sac à l’objet fini.
// Contrat commun : constructor({ jeu, scene, M, monde, maison, nature, perso, sol, solV, terrain, renderer, camera }), maj(dt), touche(code) -> vrai si prise,
// clic(bouton) -> vrai si pris, etat() -> objet JSON, restaurer(etat).
import { OBJETS, ICONES } from './inventaire.js';

const $ = id => document.getElementById(id);
/** cout : { objet: quantité } ; donne : [objet, quantité] rangé dans le sac, ou outil gardé à part. */
export const RECETTES = [
  { nom: 'Planches', donne: ['planches', 3], cout: { bois: 1 }, texte: 'Une bûche fendue et débitée.' },
  { nom: 'Pelle', outil: 'pelle', cout: { bois: 1, planches: 2 }, texte: 'Un manche, un fer taillé. Pour creuser.' },
  { nom: 'Bandage', donne: ['bandage', 1], cout: { bois: 1, eau: 1 }, texte: 'De l’écorce bouillie dans un linge propre.' },
  { nom: 'Repas chaud', donne: ['repas', 1], cout: { bois: 1, conserve: 1 }, texte: 'Un petit feu, et la conserve devient un repas.' },
  { nom: 'Cartouches', donne: ['munitions', 12], cout: { batterie: 1, pierre: 2 }, texte: 'Le plomb de la batterie, fondu entre deux pierres.' }
];

export class Artisanat {
  constructor(o) {
    Object.assign(this, o); this.ouvert = false; const p = $('atelier'); p.onclick = e => { const b = e.target.closest?.('button[data-r]'); if (b) this.fabriquer(+b.dataset.r); else if (e.target === p) this.fermer(); }; p.oncontextmenu = e => e.preventDefault();
    document.addEventListener('pointerlockchange', () => { if (this.ouvert && document.pointerLockElement) document.exitPointerLock(); });
  }
  maj(dt) {}
  /** Ouvert, le menu garde toutes les touches. */
  touche(k) {
    const j = this.jeu; if (this.ouvert) { const n = /^(?:Digit|Numpad)(\d)$/.exec(k); if (k === 'Escape' || k === 'KeyC') this.fermer(); else if (n) this.fabriquer(+n[1] - 1); return true; }
    if (k !== 'KeyC' || j.mode !== 'pied' || j.transition || j.inventaire?.ouvert || j.barricades?.actif || j.construction?.actif) return false; this.ouvrir(); return true;
  }
  clic(b) { return this.ouvert; }
  ouvrir() { const j = this.jeu; this.ouvert = true; j.T.clear(); j.arme.vise = false; j.verrou = false; document.exitPointerLock?.(); this.dessiner(); $('atelier').hidden = false; }
  fermer(reprendre = true) { if (!this.ouvert) return; this.ouvert = false; $('atelier').hidden = true; if (reprendre) this.jeu.verrouiller(); }
  manque(r) { const inv = this.jeu.inventaire; return Object.entries(r.cout).filter(([o, n]) => inv.compter(o) < n); }
  fabriquer(i) {
    const r = RECETTES[i], j = this.jeu, inv = j.inventaire; if (!r) return;
    if (r.outil && j.outillage.a(r.outil)) return inv.avis('Tu en as déjà une');
    const m = this.manque(r); if (m.length) { j.son.jouer('vide'); return inv.avis('Il manque : ' + m.map(([o, n]) => `${OBJETS[o].nom.toLowerCase()} (${inv.compter(o)}/${n})`).join(', ')); }
    const avant = inv.sac.map(s => s && { ...s }); for (const [o, n] of Object.entries(r.cout)) inv.retirer(o, n);
    if (r.donne && inv.mettre(...r.donne) < r.donne[1]) { inv.sac = avant; return inv.avis('Le sac est plein'); }
    j.son.jouer('chargeur'); j.son.jouer('craque'); if (r.outil) j.outillage.donner(r.outil); else inv.avis(`+ ${r.donne[1]} × ${OBJETS[r.donne[0]].nom}`); this.dessiner();
  }
  dessiner() {
    const j = this.jeu, inv = j.inventaire, icone = k => `<svg viewBox="0 0 24 24">${ICONES[k]}</svg>`;
    $('atelier-stock').textContent = ['bois', 'planches', 'pierre', 'terre'].map(o => `${OBJETS[o].nom} : ${inv.compter(o)}`).join('   ');
    $('atelier-recettes').innerHTML = RECETTES.map((r, i) => { const fait = r.outil && j.outillage.a(r.outil), ok = !fait && !this.manque(r).length; return `<li class="${ok ? '' : 'non'}"><kbd>${i + 1}</kbd>${icone(r.outil || r.donne[0])}<div><strong>${r.nom}${r.donne?.[1] > 1 ? ' × ' + r.donne[1] : ''}</strong><p>${r.texte}</p><small>${Object.entries(r.cout).map(([o, n]) => `<span class="${inv.compter(o) < n ? 'court' : ''}">${OBJETS[o].nom.toLowerCase()} ${inv.compter(o)}/${n}</span>`).join(' · ')}</small></div><button data-r="${i}">${fait ? 'Acquise' : 'Fabriquer'}</button></li>`; }).join('');
  }
  etat() { return null; }
  restaurer(e) {}
}
