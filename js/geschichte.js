// Eine kleine Bildergeschichte: Die Bilder werden nacheinander locker aufeinandergelegt, wie von Hand –
// jedes gleitet im Bogen herein, dreht sich dabei und bleibt leicht schief liegen. Darunter steht je ein Satz.
// Antippen legt sofort das nächste Bild hin.
const HOLD = 5200, FLY = 1500;    // ms: Zeit pro Bild · Hereingleiten
// Woher ein Bild kommt (Anteil der Bildbreite/-höhe), Drehung am Anfang und am Ende, Ruhelage in px
const MOVES = [
  { x: 0.9, y: 0.75, from: 24, to: -3.2, dx: -3, dy: 2 },
  { x: -1.1, y: 0.35, from: -26, to: 2.8, dx: 5, dy: -4 },
  { x: 0.7, y: -0.95, from: 20, to: -1.8, dx: -5, dy: 5 },
  { x: -0.8, y: 0.85, from: -20, to: 2.2, dx: 3, dy: -2 },
];

const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  parent?.append(e);
  return e;
};

export function createStory(urls) {
  const box = el('div', '', document.body); box.id = 'geschichte';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  const stack = el('div', 'stack', box);
  const cards = urls.map(u => { const c = el('div', 'bild', stack), i = el('img', '', el('div', 'aus', c)); i.alt = ''; i.src = u; return c; });
  const text = el('p', '', box), ok = el('button', '', box); ok.type = 'button';
  let open = false, at = -1, since = 0, timer = 0, lines = [];

  const lay = i => {
    at = i; since = performance.now();
    const c = cards[i], m = MOVES[i % MOVES.length], w = innerWidth, h = innerHeight;
    c.style.visibility = 'visible';
    // x, y und Drehung bremsen verschieden stark: dadurch wird aus dem Weg ein Bogen
    const frames = Array.from({ length: 31 }, (_, k) => {
      const t = k / 30, ex = 1 - (1 - t) ** 2.4, ey = 1 - (1 - t) ** 4.5, er = 1 - (1 - t) ** 3;
      return {
        transform: `translate(${m.dx + m.x * w * (1 - ex)}px, ${m.dy + m.y * h * (1 - ey)}px) rotate(${m.to + (m.from - m.to) * (1 - er)}deg) scale(${1 + 0.14 * (1 - er)})`,
        opacity: Math.min(1, t * 5),
      };
    });
    c.animate(frames, { duration: FLY, fill: 'both' });
    c.querySelector('img').animate([{ transform: 'scale(1.01)' }, { transform: 'scale(1.09)' }], { duration: HOLD * 1.6, fill: 'both', easing: 'ease-out' });
    text.classList.remove('in');
    setTimeout(() => { if (open && at === i) { text.textContent = lines[i] || ''; text.classList.add('in'); } }, 650);
    clearTimeout(timer);
    timer = setTimeout(() => (i < cards.length - 1 ? lay(i + 1) : box.classList.add('ready')), i < cards.length - 1 ? HOLD : 2600);
  };
  box.addEventListener('click', e => {
    if (open && e.target !== ok && at >= 0 && at < cards.length - 1 && performance.now() - since > 700) lay(at + 1);
  });

  return {
    get open() { return open; },
    // Löst auf, wenn sie am Ende weitertippt; das letzte Bild bleibt liegen, bis hide() alles ausblendet
    async play(sentences, label) {
      open = true; at = -1; lines = sentences;
      text.textContent = ''; text.classList.remove('in'); ok.textContent = label;
      for (const c of cards) { c.getAnimations().forEach(a => a.cancel()); c.style.visibility = 'hidden'; }
      box.className = 'show';
      // kurz warten, bis die Bilder da sind – aber nie hängen bleiben
      await Promise.race([Promise.allSettled(cards.map(c => c.querySelector('img').decode())), new Promise(r => setTimeout(r, 4000))]);
      timer = setTimeout(() => lay(0), 500);
      await new Promise(r => ok.addEventListener('click', r, { once: true }));
    },
    hide() { clearTimeout(timer); box.classList.remove('show'); setTimeout(() => { open = false; }, 900); },
  };
}
