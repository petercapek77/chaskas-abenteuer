// Der hohle Baum (Geschenk G5): Im Baum ist es stockdunkel, ihr Finger ist die Laterne.
// Ein Brief gibt ihr ein Rätsel auf, die Lösung ist das Herz. Es ist anfangs noch gar nicht da:
// Erst wenn sie Eichhörnchen, Socke und die zwei Augen gefunden hat, ritzt es sich leuchtend ins Holz.
// baum.jpg zeigt den Baum ohne Herz, baum_herz.jpg ist der deckungsgleiche Ausschnitt mit Herz.
const HELP_AFTER = 14;           // Sekunden ohne neuen Fund, bis das nächste Ding im Dunkeln leise glimmt
const TAU = Math.PI * 2;
// Lage im Bild (Anteil an Breite/Höhe) und Radius (Anteil an der Breite)
const RATIO = 1536 / 2720;
const SPOTS = {
  herz: { x: 0.611, y: 0.515, r: 0.16 },
  eichhoernchen: { x: 0.326, y: 0.733, r: 0.17 },
  socke: { x: 0.2, y: 0.506, r: 0.13 },
  augen: { x: 0.83, y: 0.657, r: 0.075 },
};

const PATCH = { x: 600 / 1536, y: 1065 / 2720, w: 680 / 1536 };   // Lage von baum_herz.jpg
// Mitte der geschnitzten Rille, aus dem Bild abgenommen (Kerbe → links → Spitze → rechts → Kerbe), als feine Punktfolge
const GROOVE = (() => {
  const p = [[275,153],[248,121],[215,98],[180,85],[145,81],[106,92],[72,121],[53,160],[51,206],[64,252],[90,298],[129,338],[179,379],[234,423],[277,455],[306,476],
    [334,446],[383,396],[428,346],[463,300],[488,250],[500,200],[498,151],[480,107],[445,75],[400,60],[350,68],[312,96],[288,126],[275,153]];
  const out = [];
  for (const arc of [p.slice(0, 16), p.slice(15)]) for (let i = 0; i < arc.length - 1; i++) {
    const a = arc[Math.max(0, i - 1)], b = arc[i], c = arc[i + 1], d = arc[Math.min(arc.length - 1, i + 2)];
    for (let j = 0; j < 8; j++) {
      const t = j / 8, q = n => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      out.push([(660 + q(0)) / 1536, (1140 + q(1)) / 2720]);
    }
  }
  return out;
})();

const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  parent?.append(e);
  return e;
};

export function createTree(url, heartUrl) {
  const box = el('div', '', document.body); box.id = 'baum';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  const img = el('img', '', box); img.alt = ''; img.draggable = false;
  const cut = el('img', 'herz', box); cut.alt = ''; cut.draggable = false;
  const canvas = el('canvas', '', box), g = canvas.getContext('2d');
  const intro = el('div', 'raetsel', box), count = el('div', 'count', intro), letter = el('div', 'brief', intro), hello = el('div', 'anrede', letter), verse = el('p', '', letter);
  el('div', 'siegel', letter, '✦');
  const go = el('button', '', intro); go.type = 'button';
  const note = el('div', 'fund', box);
  const end = el('div', 'end', box), title = el('h2', '', end);
  const ok = el('button', '', end); ok.type = 'button';

  let open = false, state = '', W = 0, H = 0, pic = { x: 0, y: 0, w: 0, h: 0 };
  let light = { x: 0, y: 0 }, goal = { x: 0, y: 0 }, bright = 0, now = 0, search = 0, solved = 0;
  let down = null, texts = {}, noteTimer = 0, eyesGone = 0, eyesSeen = 0, found = new Set(), carve = -1;

  const layout = () => {
    const k = Math.min(devicePixelRatio || 1, 2);
    W = box.clientWidth; H = box.clientHeight;
    canvas.width = W * k; canvas.height = H * k; g.setTransform(k, 0, 0, k, 0, 0);
    const w = Math.max(W, H * RATIO), h = w / RATIO;
    pic = { x: (W - w) / 2, y: (H - h) / 2, w, h };
    Object.assign(img.style, { left: pic.x + 'px', top: pic.y + 'px', width: w + 'px', height: h + 'px' });
    Object.assign(cut.style, { left: pic.x + PATCH.x * w + 'px', top: pic.y + PATCH.y * h + 'px', width: PATCH.w * w + 'px', height: PATCH.w * w + 'px' });
  };
  const at = s => ({ x: pic.x + s.x * pic.w, y: pic.y + s.y * pic.h, r: s.r * pic.w });
  const reach = () => Math.min(W * 0.36, H * 0.22);

  const tell = text => {
    clearTimeout(noteTimer);
    note.textContent = text; note.classList.remove('in'); void note.offsetWidth; note.classList.add('in');
    noteTimer = setTimeout(() => note.classList.remove('in'), 3200);
  };

  const tap = p => {
    const hit = Object.keys(SPOTS).find(n => { const s = at(SPOTS[n]); return Math.hypot(s.x - p.x, s.y - p.y) < Math.max(30, s.r * 1.1); });
    if (!hit) return;
    if (hit === 'herz') {
      if (carve < 1.6) return;                                // noch nicht (fertig) geritzt
      state = 'solved'; solved = 0; note.classList.remove('in');
      setTimeout(() => box.classList.add('ended'), 2000);
    } else if (hit === 'augen') { if (now > eyesGone) { tell(texts.funde.augen); eyesGone = now + 9; eyesSeen = 0; } }
    else tell(texts.funde[hit]);
    if (hit === 'herz' || found.has(hit)) return;
    found.add(hit); search = 0;
    if (found.size === 3) setTimeout(() => { if (state === 'search') { carve = 0; tell(texts.funde.herz); } }, 2600);
  };

  const pos = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  canvas.addEventListener('pointerdown', e => {
    if (state !== 'search') return;
    e.preventDefault(); canvas.setPointerCapture?.(e.pointerId);
    goal = pos(e);
    // Im Dunkeln zählt ein Tippen noch nicht: dann wandert erst nur die Laterne hin
    down = { ...goal, far: 0, lit: Math.hypot(goal.x - light.x, goal.y - light.y) < reach() * 0.75 };
  });
  canvas.addEventListener('pointermove', e => {
    if (state !== 'search' || (!down && e.pointerType !== 'mouse')) return;
    goal = pos(e);
    if (down) down.far = Math.max(down.far, Math.hypot(goal.x - down.x, goal.y - down.y));
  });
  canvas.addEventListener('pointerup', e => { if (down && down.lit && down.far < 14 && state === 'search') tap(pos(e)); down = null; });
  canvas.addEventListener('pointercancel', () => { down = null; });
  addEventListener('resize', () => { if (open) layout(); });

  const halo = (p, r, color, a) => {
    const f = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    f.addColorStop(0, `rgba(${color},${a})`); f.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = f; g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  };
  // Leuchten genau in der geschnitzten Rille; part < 1 zeichnet nur den Anfang
  const groove = (part, a) => {
    const n = Math.max(2, Math.round(GROOVE.length * part));
    g.lineCap = g.lineJoin = 'round'; g.beginPath();
    for (let i = 0; i < n; i++) g.lineTo(pic.x + GROOVE[i][0] * pic.w, pic.y + GROOVE[i][1] * pic.h);
    if (part >= 1) g.closePath();
    for (const [w, o, c] of [[0.05, 0.12, '255,180,80'], [0.028, 0.25, '255,195,95'], [0.014, 0.6, '255,214,125'], [0.005, 0.9, '255,244,205']]) {
      g.lineWidth = w * pic.w; g.strokeStyle = `rgba(${c},${o * a})`; g.stroke();
    }
    return GROOVE[n - 1];
  };

  const draw = dt => {
    g.clearRect(0, 0, W, H);
    const k = 1 - Math.exp(-dt * 12);
    light.x += (goal.x - light.x) * k; light.y += (goal.y - light.y) * k;
    bright += ((state === 'intro' ? 0 : 1) - bright) * (1 - Math.exp(-dt * 3));
    const h = at(SPOTS.herz);
    if (state === 'search') search += dt;
    if (state === 'solved') solved += dt;
    const free = Math.min(1, solved / 1.8) ** 2;              // der ganze Baum wird hell

    // Dunkelheit mit Lichtkreis; am Ende wächst der Kreis vom Herzen aus über das ganze Bild
    const flick = 1 + 0.025 * Math.sin(now * 9) + 0.02 * Math.sin(now * 23);
    const c = state === 'solved' ? { x: light.x + (h.x - light.x) * Math.min(1, solved * 2), y: light.y + (h.y - light.y) * Math.min(1, solved * 2) } : light;
    const R = reach() * flick * (0.2 + 0.8 * bright) + free * (W + H) * 1.4;
    const dark = 0.975, f = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, R);
    const inner = state === 'intro' ? dark : dark * (1 - bright);
    f.addColorStop(0, `rgba(7,5,12,${inner})`); f.addColorStop(0.45, `rgba(9,6,12,${inner + (dark - inner) * 0.12})`);
    f.addColorStop(0.75, `rgba(9,6,12,${inner + (dark - inner) * 0.62})`); f.addColorStop(1, `rgba(7,5,12,${dark})`);
    g.globalAlpha = 1 - free; g.fillStyle = f; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    if (state === 'search') halo(light, reach() * 0.8 * flick, '255,190,95', 0.14 * bright);

    // Zwei Augen im Astloch: leuchten im Dunkeln, blinzeln, ducken sich weg
    const e = at(SPOTS.augen);
    if (state === 'search' && now > eyesGone) {
      eyesSeen = Math.min(1, eyesSeen + dt * 2);
      const blink = Math.abs((now % 3.7) - 0.12) < 0.1 ? 0.1 : 1, d = pic.w * 0.027, s = pic.w * 0.017;
      const look = Math.max(-1, Math.min(1, (light.x - e.x) / 120));
      for (const q of [-1, 1]) {
        g.globalAlpha = eyesSeen;
        halo({ x: e.x + q * d, y: e.y }, s * 2.6, '255,215,90', 0.3);
        g.fillStyle = '#ffe07a'; g.beginPath(); g.ellipse(e.x + q * d, e.y, s, s * blink, 0, 0, TAU); g.fill();
        g.fillStyle = '#20140a'; g.beginPath(); g.ellipse(e.x + q * d + look * s * 0.35, e.y, s * 0.42, s * 0.55 * blink, 0, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    }
    // Hilfe: das nächste Ding, das noch fehlt, glimmt im Dunkeln
    const missing = ['eichhoernchen', 'socke', 'augen'].find(n => !found.has(n));
    if (state === 'search' && missing && search > HELP_AFTER) { const m = at(SPOTS[missing]); halo(m, m.r * 1.3, '255,170,80', Math.min(1, (search - HELP_AFTER) / 3) * (0.22 + 0.14 * Math.sin(now * 3))); }

    // Alles gefunden: Das Herz ritzt sich mit einem Funken ins Holz und glimmt dann, bis sie es antippt
    if (carve >= 0) {
      carve += dt;
      cut.style.opacity = Math.min(1, Math.max(0, (carve - 0.5) / 1.5));
      if (state === 'search') {
        g.globalCompositeOperation = 'lighter';
        const part = Math.min(1, carve / 1.8), tip = groove(part, part < 1 ? 1 : 0.45 + 0.2 * Math.sin((carve - 1.8) * 3 + 1.2));
        if (part < 1) halo({ x: pic.x + tip[0] * pic.w, y: pic.y + tip[1] * pic.h }, pic.w * 0.07, '255,240,190', 0.9);
        g.globalCompositeOperation = 'source-over';
      }
    }

    if (state === 'solved') {                                 // Herzschlag: zwei kurze Schläge, dann Pause
      const t = solved % 1.25, beat = Math.exp(-(((t - 0.12) / 0.09) ** 2)) + 0.65 * Math.exp(-(((t - 0.4) / 0.1) ** 2));
      const a = Math.min(1, solved / 0.8);
      g.globalCompositeOperation = 'lighter';
      halo(h, h.r * (2.3 + 0.9 * beat), '255,185,80', (0.2 + 0.35 * beat) * a);
      groove(1, 0.6 + 0.4 * Math.max(beat, 1 - a));
      g.fillStyle = `rgba(255,170,60,${0.16 * beat * a})`; g.fill();
      g.globalCompositeOperation = 'source-over';
    }
  };

  return {
    get open() { return open; },
    // t: { anrede, raetsel, los, funde: { eichhoernchen, socke, augen, herz }, titel, knopf }; löst auf, wenn sie weitertippt
    play(t, label) {
      texts = t; count.textContent = label; hello.textContent = t.anrede; verse.textContent = t.raetsel; go.textContent = t.los; title.textContent = t.titel; ok.textContent = t.knopf;
      if (!img.src) { img.src = url; cut.src = heartUrl; }
      found = new Set(); carve = -1; cut.style.opacity = 0;
      open = true; state = 'intro'; bright = search = solved = eyesGone = eyesSeen = 0; down = null;
      box.className = 'show'; note.className = 'fund'; layout();
      light = { x: W * 0.5, y: H * 0.62 }; goal = { ...light };
      go.onclick = () => { if (state !== 'intro') return; state = 'search'; box.classList.add('sucht'); };
      let before = performance.now();
      const frame = ts => { if (!open) return; const dt = Math.min(0.05, Math.max(0, (ts - before) / 1000)); before = ts; now += dt; draw(dt); requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
      return new Promise(resolve => ok.addEventListener('click', () => {
        clearTimeout(noteTimer); box.classList.remove('show'); resolve();
        setTimeout(() => { open = false; }, 700);
      }, { once: true }));
    },
  };
}
