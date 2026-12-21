import * as THREE from 'three';
import { animated } from './world.js';
import { loadText, loadImage } from './geheim.js';

// Versteckte Geschenke abseits des Weges. Läuft Chaska hinein, hüpft sie und ein Foto erscheint.
const SPOTS = {
  u1: [12.8, 137.6],  // hinter der Hütte
  u2: [12.6, 91.5],   // am Felsen im Wald
  u3: [55.0, 114.5],  // am Ende der Eisfläche
  u4: [46.5, 71.5],   // am Felsen im Osten
  u5: [39.0, 17.5],   // hinter dem Haus am Dorfplatz
  u6: [21.0, 29.5],   // neben dem Café Tatti
};
const REACH = 1.1;
const SAVE_KEY = 'chaska-ueberraschungen';

export function createSurprises(scene, player, password) {
  const ids = Object.keys(SPOTS);
  if (new URLSearchParams(location.search).has('reset')) localStorage.removeItem(SAVE_KEY);
  let opened = new Set();
  try { opened = new Set(JSON.parse(localStorage.getItem(SAVE_KEY) || '[]')); } catch {}

  // Inhalte im Hintergrund entschlüsseln
  let texts = {};
  const images = {};
  loadText('texte.bin', password).then(t => { texts = t; }).catch(e => console.warn(e));
  for (const id of ids) loadImage(id + '.bin', password).then(u => { images[id] = u; }).catch(e => console.warn(e));

  const gifts = ids.filter(id => !opened.has(id)).map(id => makeGift(scene, id, SPOTS[id]));

  const box = document.getElementById('surprise');
  const img = box.querySelector('img'), title = box.querySelector('h3'), text = box.querySelector('p'), count = box.querySelector('.count');
  let busy = false, timer = 0, pendingId = null;

  box.querySelector('button').addEventListener('click', () => {
    if (!box.classList.contains('show')) return;
    box.classList.remove('show');
    player.locked = false;
    busy = false;
  });

  const show = id => {
    const t = texts[id] || { title: 'Überraschung!', text: '' };
    title.textContent = t.title; text.textContent = t.text;
    count.textContent = `Überraschung ${opened.size} / ${ids.length}`;
    if (images[id]) { img.src = images[id]; img.hidden = false; } else img.hidden = true;
    box.classList.add('show');
  };

  return {
    update(dt) {
      if (busy) {
        if (pendingId && (timer -= dt) <= 0) { show(pendingId); pendingId = null; }
        return;
      }
      if (player.locked) return;
      for (const g of gifts) {
        if (g.state !== 'on') continue;
        if (Math.hypot(g.x - player.pos.x, g.z - player.pos.z) > REACH) continue;
        g.state = 'pop';
        opened.add(g.id);
        localStorage.setItem(SAVE_KEY, JSON.stringify([...opened]));
        busy = true;
        player.locked = true;
        player.vel.set(0, 0, 0);
        player.faceTo(g.x, g.z);
        timer = player.playOnce('hop') ? 1.1 : 0.4;
        pendingId = g.id;
        break;
      }
    },
  };
}

// Kleines Geschenk aus einfachen Formen: rote Schachtel, goldenes Band, Schleife, Glitzern
function makeGift(scene, id, [x, z]) {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  const red = new THREE.MeshStandardMaterial({ color: 0xc8323c, roughness: 0.55, emissive: 0x3a0508 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.35, metalness: 0.3, emissive: 0x4a3000 });
  const inner = new THREE.Group();
  const S = 0.55;
  inner.add(new THREE.Mesh(new THREE.BoxGeometry(S, S, S), red));
  const band1 = new THREE.Mesh(new THREE.BoxGeometry(S + 0.02, S + 0.02, 0.1), gold);
  const band2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, S + 0.02, S + 0.02), gold);
  inner.add(band1, band2);
  for (const r of [0.6, -0.6]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 8, 16), gold);
    loop.position.set(r * 0.16, S / 2 + 0.08, 0); loop.rotation.set(0, Math.PI / 2, r * 0.6);
    inner.add(loop);
  }
  inner.position.y = S / 2 + 0.05;
  grp.add(inner);

  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,235,180,.5)'); grd.addColorStop(1, 'rgba(255,220,150,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: 0xffe3a0, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(1.6, 1.6, 1); glow.position.y = 0.45;
  grp.add(glow);
  scene.add(grp);

  const gift = { id, x, z, state: 'on', t: 0 };
  const ph = x * 0.7 + z;
  animated.push({ update: (dt, t) => {
    if (gift.state === 'off') { grp.visible = false; return; }
    if (gift.state === 'pop') {
      gift.t += dt;
      const k = Math.min(1, gift.t / 0.6);
      inner.position.y = S / 2 + 0.05 + k * 1.2;
      inner.scale.setScalar(1 - k);
      glow.material.opacity = 0.9 * (1 - k); glow.scale.setScalar(1.6 + k * 2);
      if (k >= 1) gift.state = 'off';
      return;
    }
    inner.position.y = S / 2 + 0.05 + 0.08 * Math.sin(t * 2 + ph);
    inner.rotation.y = t * 0.6 + ph;
    glow.material.opacity = 0.45 + 0.25 * Math.sin(t * 3 + ph);
  } });
  return gift;
}
