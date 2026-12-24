// Ladebildschirm: fallender Schnee und wechselnde Sprüche. Eigenes kleines Skript ohne three.js,
// damit es sofort läuft, während das Spiel noch lädt. main.js entfernt #loading danach komplett.
(() => {
  const box = document.getElementById('loading'), text = document.getElementById('loadtext');

  // Kommt ein Teil des Spiels gar nicht an (kein Netz), lädt die Seite bis zu dreimal von selbst neu.
  // Klappt auch das nicht, steht dort, was zu tun ist, und Antippen versucht es noch einmal.
  const KEY = 'chaska-neuversuch';
  let failed = false;
  window.ladenGescheitert = () => {
    if (failed) return;
    failed = true;
    const n = +(sessionStorage.getItem(KEY) || 0) + 1;
    sessionStorage.setItem(KEY, n);
    if (n <= 3) return setTimeout(() => location.reload(), 1500 * n);
    clearInterval(timer);
    text.classList.remove('swap');
    text.style.cssText = 'text-align:center;white-space:pre-line';
    text.textContent = 'Das Internet ist eingeschneit.\nTippe, um es nochmal zu versuchen.';
    box.addEventListener('click', () => { sessionStorage.removeItem(KEY); location.reload(); }, { once: true });
  };
  window.ladenFertig = () => sessionStorage.removeItem(KEY);
  const LINES = [
    'Schnee wird frisch gestreut …',
    'Geschenke werden versteckt …',
    'Der Kaffee beim Tatti wird aufgesetzt …',
    'Locken werden in Form gebracht …',
    'Laternen werden angezündet …',
    'Der Schneemann bekommt seinen Schal …',
  ];
  let i = 0;
  text.textContent = LINES[0];
  const timer = setInterval(() => {
    if (!box.isConnected) return clearInterval(timer);
    text.classList.add('swap');
    setTimeout(() => { if (failed) return; text.textContent = LINES[i = (i + 1) % LINES.length]; text.classList.remove('swap'); }, 350);
  }, 2600);

  const snow = box.querySelector('.flakes');
  for (let n = 0; n < 34; n++) {
    const f = document.createElement('i'), size = 2 + Math.random() * 5, dur = 7 + Math.random() * 9;
    f.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;opacity:${0.35 + Math.random() * 0.55};` +
      `--drift:${(Math.random() * 90 - 45).toFixed(0)}px;animation-duration:${dur}s;animation-delay:${-Math.random() * dur}s`;
    snow.append(f);
  }

  // Bildschirmtastatur: Passwortfeld über die Tastatur heben
  const vv = window.visualViewport;
  const lift = () => {
    const open = innerHeight - vv.height > 120;
    box.style.setProperty('--kb', (open ? Math.max(0, document.body.clientHeight - vv.height - vv.offsetTop) : 0) + 'px');
  };
  if (vv) { vv.addEventListener('resize', lift); vv.addEventListener('scroll', lift); }
})();
