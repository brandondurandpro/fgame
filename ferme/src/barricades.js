// Barricades et murs : mode construction (B), pièces qui cèdent sous les coups, et le chemin que suivent les morts jusqu'à la proie.
import { village } from './relief.js';
import * as THREE from 'three';
import { clamp } from './outils.js';
import { IMMEUBLES } from './plan.js';

const HAUT = 1.9, EPAIS = 0.22, MUR = 2, PORTEE = 7.6, R = 0.28, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const dist = (b, x, z) => Math.hypot(Math.max(0, b.x0 - x, x - b.x1), Math.max(0, b.z0 - z, z - b.z1));
const croise = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const gonfle = (b, m) => ({ x0: b.x0 - m, x1: b.x1 + m, z0: b.z0 - m, z1: b.z1 + m });
/** Vrai si le segment (ax, az)-(bx, bz) traverse la boîte. */
function coupe(q, ax, az, bx, bz) { let a = 0, e = 1; for (const [o, d, m, M] of [[ax, bx - ax, q.x0, q.x1], [az, bz - az, q.z0, q.z1]]) { if (Math.abs(d) < 1e-6) { if (o < m || o > M) return false; continue; } const p = (m - o) / d, s = (M - o) / d; a = Math.max(a, Math.min(p, s)); e = Math.min(e, Math.max(p, s)); if (a > e) return false; } return true; }
/** Boîtes dures (bâtiments, meubles, garde-corps ; pas les barricades) qui touchent le rectangle entre les hauteurs ya et yb. poses : ce qu'on retient des volumes bâtis (par défaut les soubassements). */
export function solides(monde, zone, ya, yb, poses = b => b.dur) {
  const L = [], garder = (b, x = 0, z = 0) => { if (b.piece || b.off || b.y1 <= ya || b.y0 >= yb) return; const q = { x0: b.x0 + x, x1: b.x1 + x, z0: b.z0 + z, z1: b.z1 + z }; if (croise(q, zone)) L.push(q); };
  for (const l of [monde.blocs, monde.gardes]) for (const b of l) garder(b);
  for (const b of monde.poses) if (poses(b)) garder(b);
  for (const T of monde.tours) { if (!croise(T, zone)) continue; for (let i = Math.max(0, Math.floor(ya / 2)); i <= Math.min(15, Math.floor(yb / 2)); i++) for (const b of T.murs[i]) garder(b, T.x0, T.z0); }
  return L;
}

/** Volumes d'une pièce cassable qui arrêtent quelqu'un debout à la hauteur y (une porte ouverte n'en est plus). */
const actifs = (p, y) => p.boites.filter(b => !b.off && b.y1 > y + 0.4 && b.y0 < y + 1.6);

const PAS = 0.35, N = 160, PEINE = 120;
/** Grille autour de la proie : distances par Dijkstra. Les murs arrêtent, les pièces posées coûtent cher : on contourne si c'est ouvert, sinon on casse. */
class Chemins {
  constructor(monde, pieces) { Object.assign(this, { monde, pieces, dur: new Uint8Array(N * N), bois: new Uint8Array(N * N), d: new Int32Array(N * N), t: -9, x: 0, z: 0, y: 0, sale: true }); }
  maj(J, t) { if (!this.sale && t - this.t < 0.6 && (Math.hypot(J.x - this.x, J.z - this.z) < 0.4 || t - this.t < 0.25) && Math.abs(J.y - this.y) < 0.8) return; this.t = t; this.x = J.x; this.z = J.z; this.y = J.y; this.sale = false; this.batir(); }
  batir() {
    const { dur, bois, d, monde } = this, x0 = this.x0 = (Math.round(this.x / PAS) - N / 2) * PAS, z0 = this.z0 = (Math.round(this.z / PAS) - N / 2) * PAS, zone = { x0, x1: x0 + N * PAS, z0, z1: z0 + N * PAS }, ya = this.y + 0.4, yb = this.y + 1.6; dur.fill(0); bois.fill(0);
    const marquer = (T, q, m = R - 0.01) => { for (let j = Math.max(0, Math.ceil((q.z0 - m - z0) / PAS - 0.5)); j <= Math.min(N - 1, Math.floor((q.z1 + m - z0) / PAS - 0.5)); j++) for (let i = Math.max(0, Math.ceil((q.x0 - m - x0) / PAS - 0.5)); i <= Math.min(N - 1, Math.floor((q.x1 + m - x0) / PAS - 0.5)); i++) T[j * N + i] = 1; };
    for (const q of solides(monde, zone, ya, yb)) marquer(dur, q);
    const rond = (x, z, r) => marquer(dur, { x0: x - r, x1: x + r, z0: z - r, z1: z + r }, R * 0.7);
    for (const o of monde.obstacles) { if (o.y1 <= ya || o.y0 >= yb) continue; if (!o.a) rond(o.x, o.z, o.r); else { const n = Math.ceil(Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]) / PAS) || 1; for (let k = 0; k <= n; k++) rond(o.a[0] + (o.b[0] - o.a[0]) * k / n, o.a[1] + (o.b[1] - o.a[1]) * k / n, o.r); } }
    for (const o of monde.troncs) rond(o.x, o.z, o.r);
    for (const p of this.pieces) if (Math.abs(p.y - this.y) < 1.2) for (const b of actifs(p, this.y)) marquer(bois, b, p.marge || R + 0.08);
    // Dijkstra depuis la proie (tas binaire)
    d.fill(0x7fffffff); const tas = [], mettre = (c, i) => { d[i] = c; let k = tas.length; tas.push(0); while (k > 0) { const p = (k - 1) >> 1; if (tas[p][0] <= c) break; tas[k] = tas[p]; k = p; } tas[k] = [c, i]; }, tirer = () => { const h = tas[0], q = tas.pop(); if (tas.length) { let k = 0; for (;;) { let f = 2 * k + 1; if (f >= tas.length) break; if (f + 1 < tas.length && tas[f + 1][0] < tas[f][0]) f++; if (tas[f][0] >= q[0]) break; tas[k] = tas[f]; k = f; } tas[k] = q; } return h; };
    const s = this.libre(this.case(this.x, this.z)); if (s < 0) return; mettre(0, s);
    while (tas.length) { const [c, i] = tirer(); if (c > d[i]) continue; const a = i % N, b = i / N | 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { if (!u && !v || a + u < 0 || a + u >= N || b + v < 0 || b + v >= N) continue; const j = i + u + v * N; if (dur[j] || (u && v && (dur[i + u] || dur[i + v * N] || bois[i + u] || bois[i + v * N]))) continue; const e = c + (u && v ? 14 : 10) + (bois[j] ? PEINE : 0); if (e < d[j]) mettre(e, j); } }
  }
  case(x, z) { const i = Math.floor((x - this.x0) / PAS), j = Math.floor((z - this.z0) / PAS); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; }
  /** La case elle-même ou, si elle est dans un mur, la plus proche qui ne l'est pas. */
  libre(c) { if (c < 0 || !this.dur[c]) return c; for (let r = 1; r < 4; r++) for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const j = c + u + v * N; if (j >= 0 && j < N * N && !this.dur[j]) return j; } return -1; }
  droit(ax, az, bx, bz) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / PAS * 2); for (let k = 1; k <= n; k++) { const c = this.case(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (c >= 0 && (this.dur[c] || this.bois[c])) return false; } return true; }
  /** Vrai si la descente depuis cette case atteint la proie sans traverser de pièce. */
  ouvert(c) { const { d } = this; for (let k = 0; k < 400 && !this.bois[c]; k++) { let m = c; for (const u of [-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1]) if (d[c + u] < d[m]) m = c + u; if (m === c) return d[c] < 20; c = m; } return false; }
  /** Prochain point à viser pour rejoindre la proie, ou null s'il suffit d'aller tout droit. */
  vers(x, z) {
    const c0 = this.case(x, z); if (c0 < 0 || this.droit(x, z, this.x, this.z)) return null; let c = this.libre(c0); if (c < 0) return null; const { d } = this, centre = i => [this.x0 + (i % N + 0.5) * PAS, this.z0 + ((i / N | 0) + 0.5) * PAS]; let but = null;
    // au ras d'une pièce : si une case voisine, du même côté, mène à la proie sans rien casser, on contourne ; sinon on fonce dedans
    if (this.bois[c]) { let m = -1; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const j = c0 + u + v * N; if (j < 0 || j >= N * N || this.dur[j] || this.bois[j] || (m >= 0 && d[j] >= d[m]) || !this.ouvert(j)) continue; const [a, b] = centre(j); if (!this.pieces.some(p => actifs(p, this.y).some(q => coupe(gonfle(q, R - 0.04), x, z, a, b)))) m = j; } if (m >= 0) { c = m; but = centre(m); } }
    for (let k = 0; k < 12; k++) { let m = c; for (const u of [-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1]) if (d[c + u] < d[m]) m = c + u; if (m === c) break; c = m; const p = centre(c); if (but && !this.droit(x, z, p[0], p[1])) break; but = p; if (this.bois[c]) break; }
    return but;
  }
}

export class Barricades {
  constructor({ jeu, scene, M, monde, entrees = [] }) {
    Object.assign(this, { jeu, scene, M, monde, pieces: [], /* tout ce que les morts peuvent casser : barricades et parois bâties */ tous: [], debris: [], actif: false, sorte: 'porte', rot: 0, texte: '', projet: null, t: 0 });
    // les portes connues : celles que la ville annonce, et l'entrée nord de chaque grand immeuble
    this.entrees = [...entrees, ...IMMEUBLES.map(b => { const [a0, a1] = b.baies.nord[0][1]; return { x: b.x + (a0 + a1) / 2, y: 0.17, z: b.z + 0.15, nx: 0, nz: -1, l: a1 - a0 }; })];
    this.chemins = new Chemins(monde, this.tous); this.chemins2 = new Chemins(monde, this.tous);
    const mat = c => M.simple(c, { roughness: 0.88, emissive: c, emissiveIntensity: 0.05 }); this.mats = [mat(0x8a6a44), mat(0x6e5234), mat(0x9a7c54)]; this.fer = M.simple(0x34302a, { metalness: 0.6, roughness: 0.5 });
    const voile = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.34, depthWrite: false }); this.voiles = { oui: voile(0x35d455), non: voile(0xe0392c), demonter: voile(0xf0b429) };
    this.fantome = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.voiles.oui); this.fantome.renderOrder = 8; this.fantome.visible = false; scene.add(this.fantome);
  }
  get inv() { return this.jeu.inventaire; }
  /** Les chemins sont à recalculer. */
  sale() { this.chemins.sale = this.chemins2.sale = true; }
  rebatir() { this.tous.length = 0; this.tous.push(...this.pieces, ...this.jeu.construction?.cassables || [], ...this.jeu.portes?.fermees() || []); this.sale(); }
  // ------------------------------------------------------------------ mode construction
  ouvrir() { if (this.jeu.mode !== 'pied' || this.jeu.transition) return; this.actif = true; this.jeu.arme.vise = false; this.maj(0); }
  fermer() { this.actif = false; this.fantome.visible = false; this.texte = ''; this.projet = null; }
  /** Touche prise par la construction : renvoie vrai. */
  touche(k) { if (k === 'Digit1' || k === 'Digit2') { this.sorte = k === 'Digit1' ? 'porte' : 'mur'; this.rot = 0; } else if (k === 'KeyR') this.rot ^= 1; else if (k === 'KeyE') this.valider(); else return false; this.maj(0); return true; }
  valider() { const q = this.projet; if (!q) return; if (q.piece) this.demonter(q.piece); else if (q.raison) { this.jeu.son.jouer('vide'); this.inv.avis(q.raison); } else this.poser(q); this.maj(0); }

  /** Ajuste une barricade entre les deux montants les plus serrés autour du point : { x, z, l } ou null. axe : direction de la pièce. */
  ajuster(px, pz, axe, y) {
    const S = solides(this.monde, { x0: px - 9, x1: px + 9, z0: pz - 9, z1: pz + 9 }, y + 0.95, y + 1.05, b => b.mur), plein = (x, z) => S.some(q => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1), X = axe === 'x', L = [];
    for (let o = -0.9; o <= 0.9; o += 0.06) { const cx = X ? px : px + o, cz = X ? pz + o : pz; if (plein(cx, cz)) continue; const bout = s => { for (let a = 0.03; a <= PORTEE; a += 0.03) if (plein(cx + (X ? s * a : 0), cz + (X ? 0 : s * a))) return a; return 99; }, a = bout(-1), b = bout(1), l = a + b; if (l > 0.7 && l <= PORTEE) L.push({ o, l, m: (b - a) / 2 }); }
    if (!L.length) return null; const min = Math.min(...L.map(q => q.l)), B = L.filter(q => q.l < min + 0.12), q = B[B.length >> 1], o = (B[0].o + B[B.length - 1].o) / 2; return { x: X ? px + q.m : px + o, z: X ? pz + o : pz + q.m, l: min + 0.14 };
  }
  /** Ce que donnerait une pose devant le personnage : { x, y, z, axe, l, cout, raison } ou { piece } s'il vise une pièce. */
  viser() {
    const J = this.jeu, fx = Math.sin(J.cy), fz = Math.cos(J.cy), ax = J.x + fx * 1.3, az = J.z + fz * 1.3;
    const vu = this.pieces.find(p => Math.abs(p.y - J.y) < 1 && (dist(p.bloc, ax, az) < 0.15 || coupe(p.bloc, J.x, J.z, ax, az))); if (vu) return { piece: vu, ...vu };
    let axe = (Math.abs(fz) >= Math.abs(fx)) !== !!this.rot ? 'x' : 'z', x, z, l = MUR, raison = '';
    if (this.sorte === 'porte') {
      const e = [...this.entrees, ...J.construction?.entrees() || []].filter(e => Math.abs(e.y - J.y) < 1 && Math.hypot(e.x - ax, e.z - az) < 1.8).sort((a, b) => Math.hypot(a.x - ax, a.z - az) - Math.hypot(b.x - ax, b.z - az))[0];
      let q = null; if (e) { axe = Math.abs(e.nz) >= Math.abs(e.nx) ? 'x' : 'z'; q = this.ajuster(e.x, e.z, axe, J.y) || { x: e.x, z: e.z, l: e.l + 0.14 }; } else { q = this.ajuster(ax, az, axe, J.y); if (!q) { const a2 = axe === 'x' ? 'z' : 'x', q2 = this.ajuster(ax, az, a2, J.y); if (q2) { q = q2; axe = a2; } } }
      if (q) ({ x, z, l } = q); else { raison = 'Aucune ouverture à barricader ici'; x = ax; z = az; l = 1.5; }
    } else { x = Math.round((J.x + fx * 1.5) * 4) / 4; z = Math.round((J.z + fz * 1.5) * 4) / 4; }
    const y = this.monde.sol(x, z, J.y + 0.1), q = { x, y, z, axe, l, sorte: this.sorte, cout: this.sorte === 'mur' ? 3 : Math.max(2, Math.ceil(l * 1.4)) }; q.raison = raison || this.refus(q); return q;
  }
  boite({ x, y, z, axe, l }) { const a = l / 2, e = EPAIS / 2, X = axe === 'x'; return { x0: x - (X ? a : e), x1: x + (X ? a : e), z0: z - (X ? e : a), z1: z + (X ? e : a), y0: y - 0.2, y1: y + HAUT, piece: true }; }
  refus(q) {
    if (village(q.x, q.z, 3)) return 'On ne construit pas chez les autres';
    const J = this.jeu, b = this.boite(q), X = q.axe === 'x', a = q.l / 2 - 0.15, pts = [-1, 0, 1].map(k => [q.x + (X ? k * a : 0), q.z + (X ? 0 : k * a)]), stock = this.inv.compter('planches');
    if (stock < q.cout) return `Il faut ${q.cout} planches (${stock} dans le sac)`;
    if (Math.abs(q.y - J.y) > 0.5 || pts.some(([x, z]) => Math.abs(this.monde.sol(x, z, q.y + 0.1) - q.y) > 0.3)) return 'Le sol n’est pas plat ici';
    if (this.pieces.some(p => Math.abs(p.y - q.y) < 1 && croise(p.bloc, b))) return 'Il y a déjà une pièce ici';
    if (dist(b, J.x, J.z) < 0.28) return 'Recule : tu es sur l’emplacement';
    if (J.horde?.L.some(m => m.etat !== 'mort' && Math.abs(m.y - q.y) < 1.2 && dist(b, m.x, m.z) < R + 0.04)) return 'Un mort est sur le passage';
    for (const P of J.engins) { const s = Math.sin(P.cap), c = Math.cos(P.cap), n = Math.ceil(q.l / 0.2); for (let i = 0; i <= n; i++) { const k = -q.l / 2 + q.l * i / n, dx = q.x + (X ? k : 0) - P.x, dz = q.z + (X ? 0 : k) - P.z, u = dx * c - dz * s, v = dx * s + dz * c; if (Math.abs(u) < 1.25 && v > -2.75 && v < 2.9 && Math.abs(P.y - q.y) < 2) return P === J.pickup ? 'Le pick-up gêne' : 'Le tracteur gêne'; } }
    if (this.inv.objets.some(o => Math.abs(o.y - q.y) < 1.4 && dist(b, o.x, o.z) < 0.08)) return 'Un objet est posé là';
    if (q.sorte === 'mur') { const c = { x0: b.x0 + (X ? 0.3 : 0.05), x1: b.x1 - (X ? 0.3 : 0.05), z0: b.z0 + (X ? 0.05 : 0.3), z1: b.z1 - (X ? 0.05 : 0.3) }; if (solides(this.monde, c, q.y + 0.4, q.y + 1.6, b => b.mur || b.porte || b.dur).length) return 'Un mur occupe la place'; }
    const o = V(J.x, q.y + 1.3, J.z); if (pts.every(([x, z]) => { const d = V(x, q.y + 1.3, z).sub(o), l = d.length(); return this.monde.libre(o, d.divideScalar(l), l, 0.01) < l - 0.25; })) return 'Un mur te sépare de l’emplacement';
    return '';
  }
  // ------------------------------------------------------------------ poser, abîmer, retirer
  poser(q) {
    this.inv.retirer('planches', q.cout); const p = this.creer(q); this.jeu.son.jouer('coup'); this.jeu.son.jouer('craque'); this.jeu.horde?.appel(q.x, q.z, 10, q.y); return p;
  }
  /** Monte la pièce sans rien payer ; etat : solidité restante (restauration). */
  creer(q, etat) {
    const X = q.axe === 'x', pv = q.sorte === 'mur' ? 9 : 7 + Math.round(q.l), g = new THREE.Group(), planches = [], h = Math.random;
    g.position.set(q.x, q.y, q.z); g.rotation.y = X ? 0 : Math.PI / 2; g.name = 'barricade';
    const piece = (w, hh, d, x, y, z, rz = 0, m = this.mats[h() * 3 | 0]) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = o.receiveShadow = true; o.layers.enable(1); g.add(o); return o; };
    for (const x of q.sorte === 'mur' ? [-1, 0, 1] : [-1, 1]) piece(0.11, HAUT, 0.13, x * (q.l / 2 - 0.07), HAUT / 2, 0);
    const nb = q.sorte === 'mur' ? 9 : 6; for (let i = 0; i < nb; i++) { const y = q.sorte === 'mur' ? 0.11 + i * 0.207 : 0.16 + i * 0.31, z = (i % 2 ? 1 : -1) * 0.075, o = piece(q.l - h() * 0.08, q.sorte === 'mur' ? 0.19 : 0.2, 0.05, (h() - 0.5) * 0.05, y, z, (h() - 0.5) * (q.sorte === 'mur' ? 0.015 : 0.07) * Math.min(1, 2 / q.l)); planches.push(o); for (const s of [-1, 1]) { const c = piece(0.035, 0.035, 0.02, s * (q.l / 2 - 0.09), y, z + Math.sign(z) * 0.03, 0, this.fer); o.userData.clous = [...(o.userData.clous || []), c]; } }
    if (q.sorte === 'porte') planches.push(piece(Math.hypot(q.l - 0.2, 1.3), 0.15, 0.04, 0, 0.92, 0.12, Math.atan2(1.3, q.l - 0.2)));
    this.scene.add(g);
    const p = { sorte: q.sorte, x: q.x, y: q.y, z: q.z, axe: q.axe, l: q.l, cout: q.cout, pv: etat ?? pv, max: pv, g, planches, secoue: 0, bloc: this.boite(q) }; p.boites = [p.bloc];
    if (p.pv < p.max) { const reste = Math.ceil(planches.length * clamp(0.25 + 0.75 * p.pv / p.max, 0, 1)); while (planches.length > reste) { const o = planches.pop(); for (const c of o.userData.clous || []) g.remove(c); g.remove(o); } }
    p.action = { w: V(q.x, q.y + 1, q.z), rayon: 1.35, get libelle() { return `Démonter ${p.sorte === 'mur' ? 'le mur' : 'la barricade'}${p.pv < p.max ? ` (état ${Math.ceil(p.pv / p.max * 100)} %)` : ''}`; }, utiliser: () => this.demonter(p) };
    this.monde.poses.push(p.bloc); this.pieces.push(p); this.jeu.actions.push(p.action); this.rebatir(); return p;
  }
  retirer(p) { const oter = (L, x) => { const i = L.indexOf(x); if (i >= 0) L.splice(i, 1); }; oter(this.pieces, p); oter(this.monde.poses, p.bloc); oter(this.jeu.actions, p.action); if (this.jeu.cible === p.action) this.jeu.cible = null; this.scene.remove(p.g); this.rebatir(); p.pv = 0; }
  demonter(p) {
    if (!this.pieces.includes(p)) return; const n = Math.max(1, Math.floor(p.cout * p.pv / p.max)), pris = this.inv.mettre('planches', n); if (n > pris) this.inv.ajouter([{ x: this.jeu.x, y: this.jeu.y, z: this.jeu.z, objet: 'planches', n: n - pris }]);
    this.retirer(p); p.g.traverse(o => o.geometry?.dispose()); this.jeu.son.jouer('craque'); this.jeu.son.jouer('douille'); this.inv.avis(`+ ${n} planches récupérées`);
  }
  /** Un mort (ou le pick-up) cogne : la pièce se déglingue, puis tombe. */
  frapper(p, k = 1) {
    if (p.porte) return this.jeu.portes.frapper(p, k);
    if (p.maison) return this.jeu.construction.frapper(p, k);
    if (!this.pieces.includes(p)) return; p.pv -= k; p.secoue = 0.3; const J = this.jeu, loin = Math.hypot(p.x - J.x, p.z - J.z) * 0.3; J.son.jouer('coup', loin); J.son.jouer('craque', loin);
    const n = p.planches.length, reste = p.pv <= 0 ? 0 : Math.ceil(n * clamp(0.25 + 0.75 * p.pv / p.max, 0, 1)); while (p.planches.length > reste) this.tomber(p, p.planches.splice(Math.random() * p.planches.length | 0, 1)[0]);
    for (const o of p.planches) if (p.pv < p.max) o.rotation.z += (Math.random() - 0.5) * 0.09 * Math.min(1, 2 / p.l);
    if (p.pv <= 0) { for (const o of [...p.g.children]) this.tomber(p, o); this.retirer(p); J.son.jouer('choc', loin); if (Math.hypot(p.x - J.x, p.z - J.z) < 14) this.inv.avis(p.sorte === 'mur' ? 'Un mur a cédé' : 'Une barricade a cédé'); }
  }
  tomber(p, o) { for (const c of o.userData.clous || []) p.g.remove(c); this.scene.attach(o); const s = Math.random() < 0.5 ? -1 : 1, X = p.axe === 'x'; this.debris.push({ o, sol: p.y + 0.04, vx: (X ? 0 : s) * (0.4 + Math.random()), vz: (X ? s : 0) * (0.4 + Math.random()), vy: Math.random() * 1.2, r: (Math.random() - 0.5) * 6, t: 5 }); }
  // ------------------------------------------------------------------ ce que les morts demandent
  /** Point à viser pour atteindre la proie en passant par les portes, ou null (tout droit). */
  route(z, J, t) {
    const dy = Math.abs(z.y - J.y); if (dy > 0.3) { const q = J.construction?.passage(z, J); /* engagé sur les marches, il les suit jusqu’au bout */ if (q?.droit) return q.droit; if (q && dy > 1.2) { this.chemins2.maj(q.vers, t); return this.chemins2.vers(z.x, z.z) || [q.vers.x, q.vers.z]; } }
    if (dy > 1.5) return null; this.chemins.maj(J, t); return this.chemins.vers(z.x, z.z); }
  /** Pièce contre laquelle le mort se tient, et qu'il pousse de face ou qui le coince depuis un moment : { p, x, z } (point le plus proche). */
  obstacle(z, but) {
    if (!z.ancre || Math.hypot(z.x - z.ancre.x, z.z - z.ancre.z) > 0.15) z.ancre = { x: z.x, z: z.z, t: this.t }; const coince = this.t - z.ancre.t > 1.5, bx = but[0] - z.x, bz = but[1] - z.z, l = Math.hypot(bx, bz) || 1;
    for (const p of this.tous) { if (Math.abs(p.y - z.y) > 1.2 || p.marge) continue; /* une porte ouverte se franchit, on ne cogne pas son cadre */ for (const b of actifs(p, z.y)) { const x = clamp(z.x, b.x0, b.x1), w = clamp(z.z, b.z0, b.z1); if (Math.hypot(x - z.x, w - z.z) >= R + 0.16) continue; let face = coince; for (let s = 0.06; s <= 0.6 && !face; s += 0.06) face = dist(b, z.x + bx / l * s, z.z + bz / l * s) < R - 0.03; if (face) return { p, x, z: w }; } } return null;
  }
  /** Vrai si une pièce posée est entre les deux points. */
  separe(a, b) { return this.tous.some(p => Math.abs(p.y - a.y) < 1.2 && actifs(p, a.y).some(q => coupe(q, a.x, a.z, b.x, b.z))); }
  // ------------------------------------------------------------------ une image
  maj(dt) {
    const J = this.jeu; this.t += dt;
    for (let i = this.debris.length - 1; i >= 0; i--) { const q = this.debris[i], o = q.o; if ((q.t -= dt) < 0) { this.scene.remove(o); o.geometry.dispose(); this.debris.splice(i, 1); } else if (o.position.y > q.sol) { q.vy -= 9.81 * dt; o.position.x += q.vx * dt; o.position.z += q.vz * dt; o.position.y = Math.max(q.sol, o.position.y + q.vy * dt); o.rotation.x += q.r * dt; if (o.position.y === q.sol) o.rotation.set(Math.PI / 2, 0, q.r, 'YXZ'); } }
    const P = J.engin, volant = J.mode === 'volant' && P.choc > 1.2;
    for (let i = this.pieces.length - 1; i >= 0; i--) { const p = this.pieces[i], b = p.bloc, w = p.action.w; w.set(clamp(J.x, b.x0, b.x1), p.y + 1, clamp(J.z, b.z0, b.z1)); if (p.secoue > 0) { p.secoue = Math.max(0, p.secoue - dt); const s = Math.sin(p.secoue * 70) * p.secoue * 0.12; p.g.position.set(p.x + (p.axe === 'x' ? 0 : s), p.y, p.z + (p.axe === 'x' ? s : 0)); } if (volant && [1.62, 0, -1.62].some(k => dist(b, P.x + Math.sin(P.cap) * k, P.z + Math.cos(P.cap) * k) < 1.15)) this.frapper(p, P.choc * 2); }
    if (!this.actif) return; if (J.mode !== 'pied' || J.transition || this.inv.ouvert) return this.fermer();
    if (J.construction?.choix) { this.fantome.visible = false; this.projet = null; return; } /* une pièce de maison est en main : construction.js s'en charge */
    const q = this.projet = this.viser(), f = this.fantome; f.visible = true; f.material = this.voiles[q.piece ? 'demonter' : q.raison ? 'non' : 'oui']; f.position.set(q.x, q.y + HAUT / 2, q.z); f.scale.set(q.l + 0.03, HAUT + 0.03, EPAIS + 0.07); f.rotation.y = q.axe === 'x' ? 0 : Math.PI / 2;
    this.texte = q.piece ? q.piece.action.libelle : q.raison || `${q.sorte === 'mur' ? 'Poser un mur' : 'Barricader l’ouverture'} : ${q.cout} planches sur ${this.inv.compter('planches')}`;
  }
}
