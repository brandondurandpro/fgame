// Vie du village : mouettes, chats, fumées et sons synthétisés.
import * as THREE from 'three';
import { rng } from '../../src/util.js';

export function buildLife(scene, world) {
  const r = rng(12);
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.7, side: THREE.DoubleSide }), grey = new THREE.MeshStandardMaterial({ color: 0x6d747c, side: THREE.DoubleSide }), beak = new THREE.MeshStandardMaterial({ color: 0xe9a21f });
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const wingGeo = s => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.14, s * 0.75, 0, -0.04, 0, 0, -0.14], 3)); g.computeVertexNormals(); return g; };
  const gulls = Array.from({ length: 22 }, () => {
    const g = new THREE.Group();
    add(g, new THREE.SphereGeometry(0.13, 12, 8).scale(0.8, 0.75, 2), white); add(g, new THREE.SphereGeometry(0.08, 10, 8), white, 0, 0.06, 0.27);
    add(g, new THREE.ConeGeometry(0.028, 0.12, 6).rotateX(Math.PI / 2), beak, 0, 0.05, 0.38);
    const wings = [-1, 1].map(s => { const w = add(g, wingGeo(s), white, s * 0.07, 0.03, 0); add(w, new THREE.SphereGeometry(0.05, 6, 4).scale(2, 0.2, 0.6), grey, s * 0.65, 0, -0.04); return w; });
    scene.add(g);
    return { g, wings, rad: 14 + r() * 50, h: 12 + r() * 18, sp: (0.12 + r() * 0.12) * (r() < 0.5 ? -1 : 1), a: r() * 6.28, cx: (r() - 0.5) * 60, cz: 10 + (r() - 0.5) * 60 };
  });

  const cats = [[-3, 2.5, 34.8], [13, 2.5, 8], [-15, 2.95, -7.6], [27, 2, 29]].map(([x, y, z], i) => {
    const fur = new THREE.MeshStandardMaterial({ color: [0x2a2623, 0xc9772f, 0x8d8a84, 0xe9e2d4][i], roughness: 0.95 });
    const g = new THREE.Group();
    add(g, new THREE.CapsuleGeometry(0.1, 0.16, 6, 12), fur, 0, 0.17, -0.02).rotation.x = -0.55;
    const head = add(g, new THREE.SphereGeometry(0.085, 14, 10), fur, 0, 0.38, 0.08);
    for (const s of [-1, 1]) { add(head, new THREE.ConeGeometry(0.032, 0.07, 6), fur, s * 0.048, 0.085, 0); add(head, new THREE.SphereGeometry(0.012, 6, 6), beak, s * 0.03, 0.01, 0.078); add(g, new THREE.CapsuleGeometry(0.028, 0.17, 4, 8), fur, s * 0.05, 0.11, 0.09); }
    const tail = add(g, new THREE.TorusGeometry(0.14, 0.025, 8, 16, 2.6).rotateY(Math.PI / 2), fur, 0, 0.14, -0.22);
    g.position.set(x, world.groundAt(x, z, y + 0.6), z); g.rotation.y = r() * 6; scene.add(g);
    world.interactables.push({ x, z, y: g.position.y, r: 1.8, label: () => 'Caresser le chat', action: () => world.onCat?.() });
    return { head, tail };
  });

  // fumée : petites volutes en sprites
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const cg = c.getContext('2d'), gr = cg.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); cg.fillStyle = gr; cg.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const puffs = world.smoke.flatMap(p => Array.from({ length: 8 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xb9bcc2 })); scene.add(s);
    return { s, p, o: i / 8 };
  }));

  // sons synthétisés (démarrés au premier clic)
  let ctx = null, master, surf, muted = false;
  const tone = (f0, f1, dur, vol, type = 'sine', delay = 0) => {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur);
  };
  const start = () => {
    if (ctx) return;
    ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ctx.destination);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < d.length; i++) { last = (last + (Math.random() * 2 - 1) * 0.03) / 1.02; d[i] = last * 3; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 800; surf = ctx.createGain(); surf.gain.value = 0.2; surf.noise = buf;
    src.connect(lp).connect(surf).connect(master); src.start();
  };
  addEventListener('pointerdown', start);
  addEventListener('keydown', e => { start(); if (e.code === 'KeyM') { muted = !muted; master.gain.value = muted ? 0 : 0.7; } });
  world.audio = () => ctx && { ctx, master };
  world.onBolt = () => { if (!ctx) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + 0.5 + Math.random() * 1.5; s.buffer = surf.noise; f.type = 'lowpass'; f.frequency.value = 160; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.6, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 3.7); };
  world.onBell = () => { for (let i = 0; i < 3; i++) for (const [f, v] of [[392, 0.22], [587, 0.1], [988, 0.05]]) tone(f, f * 0.995, 2.2, v, 'sine', i * 1.1); };
  world.onCat = () => { tone(520, 880, 0.18, 0.12, 'triangle'); tone(880, 430, 0.4, 0.12, 'triangle', 0.17); };

  let nextGull = 3;
  world.updaters.push((dt, t, storm) => {
    for (const b of gulls) {
      b.a += b.sp * dt;
      b.g.position.set(b.cx + Math.cos(b.a) * b.rad, b.h + Math.sin(t * 0.5 + b.rad) * 1.5, b.cz + Math.sin(b.a) * b.rad);
      b.g.rotation.set(0, Math.atan2(-Math.sin(b.a) * b.sp, Math.cos(b.a) * b.sp), -b.sp);
      const flap = Math.sin(t * 7 + b.rad) * Math.max(0.08, Math.sin(t * 0.6 + b.h)) * 0.7;
      b.wings[0].rotation.z = -flap; b.wings[1].rotation.z = flap;
    }
    cats.forEach((c, i) => { c.head.rotation.y = Math.sin(t * 0.5 + i * 2) * 0.7; c.tail.rotation.z = Math.sin(t * 1.6 + i) * 0.3; });
    for (const f of puffs) {
      const a = (t * 0.17 + f.o) % 1;
      f.s.position.set(f.p.x + a * a * (1.5 + storm * 6), f.p.y + a * 3.2, f.p.z + Math.sin(a * 9 + f.o * 20) * 0.15);
      f.s.scale.setScalar(0.35 + a * 1.6); f.s.material.opacity = (1 - a) * 0.55;
    }
    if (ctx) {
      surf.gain.value = 0.18 + storm * 0.5 + Math.sin(t * 0.7) * 0.07;
      if (t > nextGull) { nextGull = t + 4 + Math.random() * 9; for (let i = 0; i < 3; i++) tone(1500, 900, 0.28, 0.035, 'sawtooth', i * 0.32); }
    }
  });
}
