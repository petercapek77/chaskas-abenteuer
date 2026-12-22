// Ladebildschirm: fallender Schnee und wechselnde Sprüche. Eigenes kleines Skript ohne three.js,
// damit es sofort läuft, während das Spiel noch lädt. main.js entfernt #loading danach komplett.
(() => {
  const box = document.getElementById('loading'), text = document.getElementById('loadtext');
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
    setTimeout(() => { text.textContent = LINES[i = (i + 1) % LINES.length]; text.classList.remove('swap'); }, 350);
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
