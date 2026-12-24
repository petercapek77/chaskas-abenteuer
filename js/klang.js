// Leise Winter-Klangatmosphäre, live erzeugt (keine Tondatei, keine Schleife): warme Klangfläche, vereinzelte Glöckchen, ein Hauch Wind.
// Safari erlaubt Ton erst nach einer Berührung (z. B. dem „Los“-Knopf). Während ein Film läuft, schweigt sie.
const VOLUME = 0.75;
const hz = n => 440 * 2 ** ((n - 69) / 12);   // MIDI-Note → Frequenz
// Ruhige Akkorde in D-Dur (MIDI-Noten), Glöckchen aus der D-Dur-Pentatonik: klingt in jeder Mischung sanft
const CHORDS = [[50, 57, 62, 66, 69, 76], [47, 57, 62, 66, 69, 74], [43, 55, 62, 66, 71, 74], [45, 57, 62, 64, 69, 76]];
const BELLS = [74, 76, 78, 81, 83, 86, 88, 90];
const CHORD = 13, FADE = 6;                   // Sekunden je Akkord, Überblendung

// Baut die Klänge in einen AudioContext (auch OfflineAudioContext, siehe privat/klang_test.html).
export function buildSound(ctx, out) {
  const sr = ctx.sampleRate;
  // Hall aus abklingendem, dumpfer werdendem Rauschen
  const ir = ctx.createBuffer(2, sr * 4, sr);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let low = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length;
      low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * t);
      d[i] = low * (1 - t) ** 3 * Math.min(1, i / (sr * 0.03));
    }
  }
  const hall = ctx.createConvolver(); hall.buffer = ir; hall.connect(out);
  const pad = ctx.createBiquadFilter(); pad.type = 'lowpass'; pad.frequency.value = 900; pad.Q.value = 0.3;
  const padDry = ctx.createGain(); padDry.gain.value = 0.5;
  pad.connect(padDry).connect(out); pad.connect(hall);

  // Wind: tiefes Rauschen, das langsam an- und abschwillt
  const len = sr * 8, noise = ctx.createBuffer(1, len, sr), nd = noise.getChannelData(0), over = sr;
  const raw = new Float32Array(len + over); let b = 0;
  for (let i = 0; i < raw.length; i++) { b += (Math.random() * 2 - 1 - b) * 0.06; raw[i] = b; }
  for (let i = 0; i < len; i++) { const k = Math.min(1, i / over); nd[i] = raw[i] * Math.sqrt(k) + (i < over ? raw[len + i] * Math.sqrt(1 - k) : 0); }   // nahtlos
  const wind = ctx.createBufferSource(); wind.buffer = noise; wind.loop = true;
  const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 420; band.Q.value = 0.7;
  const windGain = ctx.createGain(); windGain.gain.value = 0.045;
  const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 0.06; depth.gain.value = 0.03;
  lfo.connect(depth).connect(windGain.gain); lfo.start();
  wind.connect(band).connect(windGain).connect(out); wind.start();

  const chord = (notes, t) => {
    for (const n of notes) for (const cents of [-5, 5]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), end = t + CHORD + FADE;
      o.type = 'triangle'; o.frequency.value = hz(n); o.detune.value = cents + Math.random() * 2;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.011, t + FADE);
      g.gain.setValueAtTime(0.011, t + CHORD);
      g.gain.linearRampToValueAtTime(0, end);
      o.connect(g).connect(pad); o.start(t); o.stop(end + 0.1);
      o.onended = () => g.disconnect();
    }
  };
  const bell = (n, t, vol) => {
    const g = ctx.createGain(); g.gain.value = vol; g.connect(hall);
    [[1, 1, 3.2], [2.01, 0.28, 1.8], [3.9, 0.08, 0.7]].forEach(([mul, amp, len], i) => {
      const o = ctx.createOscillator(), e = ctx.createGain();
      o.frequency.value = hz(n) * mul;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(amp, t + 0.025);
      e.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(e).connect(g); o.start(t); o.stop(t + len + 0.05);
      if (i === 0) o.onended = () => g.disconnect();
    });
  };

  let chordAt = ctx.currentTime + 0.1, bellAt = chordAt + 7, c = 0, last = -1;
  // Plant alles ein, was bis zum Zeitpunkt „until“ beginnt
  return until => {
    while (chordAt < until) { chord(CHORDS[c++ % CHORDS.length], chordAt); chordAt += CHORD; }
    while (bellAt < until) {
      let i; do i = Math.floor(Math.random() * BELLS.length); while (i === last);
      last = i;
      const v = 0.014 + Math.random() * 0.012;
      bell(BELLS[i], bellAt, v);
      if (Math.random() < 0.35) bell(BELLS[Math.max(0, i - 2)], bellAt + 0.45 + Math.random() * 0.3, v * 0.6);   // leises Echo
      bellAt += 4 + Math.random() * 6;
    }
  };
}

export function createAmbience(video) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return { start() {} };
  let ctx = null, master = null, plan = null, wanted = false, film = false;
  const level = (v, sec) => {
    if (!master) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(v, t, sec / 3);
  };
  const begin = () => {
    if (plan || !wanted || !ctx || ctx.state !== 'running') return;
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    plan = buildSound(ctx, master);
    const tick = () => plan(ctx.currentTime + 5);   // steht der Ton (Handy gesperrt), steht auch currentTime
    tick(); setInterval(tick, 1000);
    level(film ? 0 : VOLUME, 6);
  };
  const wake = () => {
    if (document.hidden) return;
    try {
      if (!ctx) { ctx = new Ctx(); ctx.addEventListener('statechange', begin); }
      if (ctx.state !== 'running') ctx.resume().then(begin, () => {});
      else begin();
    } catch (e) { console.warn(e); }
  };
  // Fängt jede Berührung ab, auch nach einem Anruf oder gesperrtem Handy (Safari hält den Ton dann an)
  for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else wake();
  });
  video?.addEventListener('playing', () => { film = true; level(0, 0.6); });
  for (const e of ['pause', 'ended', 'emptied']) video?.addEventListener(e, () => { film = false; level(VOLUME, 4); });
  return { start() { wanted = true; begin(); }, get state() { return { ctx: ctx?.state, laeuft: !!plan, pegel: master?.gain.value }; } };
}
