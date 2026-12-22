import * as THREE from 'three';
import { animated } from './world.js';

// Das Buchstabenrätsel: Jedes Geschenk schenkt einen goldenen Buchstaben (Leiste unter dem Zähler),
// das Finale den letzten. Dann erscheint ein Gedicht, und die Buchstaben wollen sortiert werden.
// Lösungswort, Reihenfolge und Gedicht stehen nur verschlüsselt in assets/geheim/texte.bin:
//   raetsel: { wort, reihenfolge, gedicht: [Zeilen], aufgabe, schluss, knopf }
const HELP_FIRST = 30, HELP_NEXT = 12;    // Sekunden, bis das Spiel einen Buchstaben selbst setzt

const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  parent?.append(e);
  return e;
};
const wait = ms => new Promise(r => setTimeout(r, ms));

export function createRiddle() {
  const bar = el('div', '', document.body); bar.id = 'letters';
  const box = el('div', '', document.body); box.id = 'raetsel';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  let data = null, shown = 0;

  const drawBar = (n, solved) => {
    if (!data) return;
    bar.replaceChildren(...[...(solved ? data.wort : data.reihenfolge)].map((ch, i) => {
      const s = el('span', i < n ? 'on' : '');
      s.textContent = i < n ? ch : '';
      return s;
    }));
    bar.classList.toggle('show', n > 0);
    bar.classList.toggle('solved', !!solved);
    shown = n;
  };

  return {
    // Stand beim Start herstellen
    init(d, count, solved) { data = d; drawBar(solved ? d.wort.length : count, solved); },

    // Neuer Buchstabe: erscheint groß in der Mitte und fliegt in sein Feld
    async award(n) {
      if (!data || n <= shown || n > data.wort.length) return;
      const ch = data.reihenfolge[n - 1];
      drawBar(n);
      const slot = bar.children[n - 1];
      slot.classList.add('wait');
      const big = el('div', 'flyletter', document.body, ch);
      const r = slot.getBoundingClientRect();
      const dx = r.left + r.width / 2 - innerWidth / 2, dy = r.top + r.height / 2 - document.body.clientHeight * 0.42;
      const c = 'translate(-50%, -50%)';
      await big.animate([
        { transform: `${c} scale(0) rotate(-40deg)`, opacity: 0 },
        { transform: `${c} scale(1.15) rotate(6deg)`, opacity: 1, offset: 0.25, easing: 'ease-in-out' },
        { transform: `${c} scale(1) rotate(0deg)`, opacity: 1, offset: 0.6, easing: 'ease-in' },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.2)`, opacity: 1 },
      ], { duration: 1700, fill: 'forwards' }).finished;
      big.remove();
      slot.classList.remove('wait'); slot.classList.add('pop');
    },

    // Finale; löst auf, sobald das Wort steht und sie weitertippt. onSolved: sofort speichern
    async play(onSolved) {
      const word = [...data.wort], n = word.length;
      box.replaceChildren(); box.className = '';
      const inner = el('div', 'inner', box);
      const poem = el('div', 'poem', inner);
      const lines = data.gedicht.map(l => el('p', '', poem, l));
      const task = el('div', 'task', inner, data.aufgabe);
      const row = el('div', 'slots', inner);
      const slots = word.map(() => ({ el: el('button', 'slot', row), tile: null, fixed: false }));
      const pool = el('div', 'pool', inner);
      const tiles = [...data.reihenfolge].map(ch => ({ ch, el: el('button', 'tile', pool, ch), slot: null }));
      const end = el('div', 'end', inner);
      el('div', 'final', end, data.schluss);
      const ok = el('button', 'go', end, data.knopf);
      for (const b of box.querySelectorAll('button')) b.type = 'button';
      box.classList.add('show');

      for (const l of lines) { await wait(1100); l.classList.add('in'); }
      await wait(1300);
      box.classList.add('sort');

      await new Promise(resolve => {
        let left = HELP_FIRST, done = false, pause = false;
        const put = (t, s) => { t.slot = s; s.tile = t; s.el.textContent = t.ch; s.el.classList.add('full'); t.el.classList.add('used'); };
        const back = s => { if (!s.tile) return; s.tile.el.classList.remove('used'); s.tile.slot = null; s.tile = null; s.el.textContent = ''; s.el.classList.remove('full'); };
        const fix = s => { s.fixed = true; s.el.classList.add('fixed'); };
        const check = async () => {
          if (slots.some(s => !s.tile)) return;
          const wrong = slots.filter((s, i) => s.tile.ch !== word[i]);
          if (!wrong.length) { done = true; clearInterval(clock); resolve(); return; }
          // Richtige bleiben golden liegen, falsche springen zurück
          pause = true;
          row.classList.add('shake');
          await wait(550);
          row.classList.remove('shake');
          for (const s of slots) if (wrong.includes(s)) back(s); else fix(s);
          pause = false;
        };
        const help = () => {
          const i = slots.findIndex((s, k) => !s.fixed && s.tile?.ch !== word[k]);
          if (i < 0) return;
          back(slots[i]);
          const free = tiles.find(t => t.ch === word[i] && !t.slot) || tiles.find(t => t.ch === word[i] && t.slot && !t.slot.fixed && word[slots.indexOf(t.slot)] !== t.ch);
          if (free.slot) back(free.slot);
          put(free, slots[i]); fix(slots[i]);
          check();
        };
        const clock = setInterval(() => { if (!pause && !done && !document.hidden && --left <= 0) { left = HELP_NEXT; help(); } }, 1000);
        const touched = () => { left = Math.max(left, HELP_NEXT); };
        for (const t of tiles) t.el.addEventListener('click', () => {
          const s = slots.find(x => !x.tile);
          if (done || pause || t.slot || !s) return;
          touched(); put(t, s); check();
        });
        for (const s of slots) s.el.addEventListener('click', () => {
          if (done || pause || s.fixed || !s.tile) return;
          touched(); back(s);
        });
      });

      onSolved?.();
      slots.forEach((s, i) => { s.el.style.animationDelay = i * 0.09 + 's'; });
      box.classList.add('solved');
      drawBar(n, true);
      await wait(1900);
      box.classList.add('ended');
      await new Promise(r => ok.addEventListener('click', r, { once: true }));
      box.classList.remove('show');
    },
  };
}

// Großes goldenes Herz, das über Chaska aufsteigt
export function createGoldHeart(scene) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.25, -0.25, -0.62, 0.0, -0.55, 0.3);
  s.bezierCurveTo(-0.48, 0.6, -0.12, 0.6, 0, 0.3);
  s.bezierCurveTo(0.12, 0.6, 0.48, 0.6, 0.55, 0.3);
  s.bezierCurveTo(0.62, 0.0, 0.25, -0.25, 0, -0.5);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 5, curveSegments: 20 });
  geo.center();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xf2b53c, roughness: 0.3, metalness: 0.25, emissive: 0x8a5200, emissiveIntensity: 0.7 }));
  mesh.visible = false;
  scene.add(mesh);
  let t = -1; const base = new THREE.Vector3();
  animated.push({ update: dt => {
    if (t < 0) return;
    t += dt;
    const k = Math.min(1, t / 1.6), e = 1 - (1 - k) ** 3;
    mesh.scale.setScalar(0.62 * e * (1 + 0.05 * Math.sin(t * 5)));
    mesh.position.set(base.x, base.y + 0.9 + 1.0 * e + 0.05 * Math.sin(t * 2), base.z);
    mesh.rotation.y = (1 - e) * 7 + 0.45 * Math.sin(t * 1.4);
  } });
  return { show(p) { base.copy(p); t = 0; mesh.visible = true; } };
}
