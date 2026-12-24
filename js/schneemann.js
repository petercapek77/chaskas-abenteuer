import * as THREE from 'three';
import { animated, props } from './world.js';
import { L } from './layout.js';

// Der neugierige Schneemann (Geschenk G2): Er spricht Chaska an und stellt ihr Fragen, sie tippt eine Antwort an.
// Bei falschen Antworten schüttelt er den Kopf und hat einen Spruch parat, dann darf sie nochmal.
const [SX, SZ] = L.snowman;
const STAND = [SX - 1.3, SZ - 0.15];                       // hier steht Chaska neben ihm
const SHOT = { yaw: -0.5, dist: 5, deg: 9, lookY: 0.62, dx: (SX - STAND[0]) / 2, dz: (SZ - STAND[1]) / 2 };
const HEAD = new THREE.Vector3(SX, 1.78, SZ);

const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  parent?.append(e);
  return e;
};

export function createSnowman(player, camera) {
  const box = el('div', '', document.body); box.id = 'schneemann';
  const bubble = el('div', 'blase', box), said = el('span', '', bubble);
  const list = el('div', 'antworten', box);
  let open = false, mood = '', t = 0, skip = null;
  const v = new THREE.Vector3();

  // Weiter geht es nur, wenn sie irgendwo tippt (kleiner Pfeil in der Sprechblase).
  // Ganz kurz nach einem neuen Satz zählt ein Tippen noch nicht, damit ein Doppeltipp nichts überspringt
  const tapped = () => new Promise(r => {
    const from = performance.now();
    bubble.classList.add('wartet');
    skip = () => { if (performance.now() - from < 350) return; skip = null; bubble.classList.remove('wartet'); r(); };
  });
  box.addEventListener('click', e => { if (e.target.tagName !== 'BUTTON') skip?.(); });

  const feel = m => { mood = m; t = 0; };
  const say = (text, m = 'redet') => {
    said.textContent = text; feel(m);
    bubble.classList.remove('in'); void bubble.offsetWidth; bubble.classList.add('in');
  };

  const ask = q => new Promise(resolve => {
    const put = () => {
      say(q.frage);
      list.classList.add('in');
    };
    list.replaceChildren(...q.antworten.map(a => {
      const b = el('button', '', null, a.text); b.type = 'button';
      b.addEventListener('click', async () => {
        if (!list.classList.contains('in')) return;
        b.classList.add(a.richtig ? 'richtig' : 'falsch');
        list.classList.remove('in');
        say(a.sagt, a.richtig ? 'freut' : 'nein');
        await tapped();
        if (a.richtig) resolve(); else { b.disabled = true; put(); }
      });
      return b;
    }));
    put();
  });

  animated.push({ update: dt => {
    const o = props.snowman;
    if (!o) return;
    o.userData.ry ??= o.rotation.y; o.userData.s ??= o.scale.y;
    if (!open) return;
    t += dt;
    const fade = Math.max(0, 1 - t / 1.3);
    o.rotation.y = o.userData.ry + (mood === 'nein' ? Math.sin(t * 11) * 0.3 * fade : 0);
    o.rotation.z = mood === 'freut' ? Math.sin(t * 9) * 0.09 * fade : Math.sin(t * 1.6) * 0.012;
    o.position.y = mood === 'freut' ? Math.abs(Math.sin(t * 6.5)) * 0.22 * fade : 0;
    o.scale.y = o.userData.s * (1 + (mood === 'redet' ? Math.sin(t * 13) * 0.018 * fade : 0));
    // Sprechblase über seinem Kopf
    const h = document.body.clientHeight || innerHeight;
    v.copy(HEAD).project(camera);
    bubble.style.bottom = h * (0.5 + v.y * 0.5) + 16 + 'px';
    bubble.style.setProperty('--spitze', Math.min(innerWidth - 60, Math.max(60, (v.x * 0.5 + 0.5) * innerWidth)) - 18 + 'px');
  } });

  return {
    // d: { hallo: [Sätze], fragen: [{ frage, antworten: [{ text, sagt, richtig }] }], schluss }
    async play(d) {
      open = true;
      player.shot = SHOT;
      document.body.classList.add('scene');
      list.replaceChildren(); list.className = 'antworten'; bubble.classList.remove('in', 'wartet');
      await new Promise(r => player.walkTo(STAND[0], STAND[1], r));
      player.faceTo(SX - 0.55, SZ + 0.75);                  // zu ihm gedreht, Gesicht noch zu sehen
      await new Promise(r => setTimeout(r, 700));
      box.classList.add('show');
      for (const h of d.hallo) { say(h); await tapped(); }
      for (const q of d.fragen) { await ask(q); list.classList.remove('in'); }
      say(d.schluss, 'freut');
      player.playOnce('hop');
      await tapped();
      box.classList.remove('show');
      open = false;
      const o = props.snowman;
      if (o) { o.rotation.y = o.userData.ry; o.rotation.z = 0; o.position.y = 0; o.scale.y = o.userData.s; }
      player.shot = null;
      document.body.classList.remove('scene');
    },
  };
}
