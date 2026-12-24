import * as THREE from 'three';
import { animated } from './world.js';
import { L } from './layout.js';
import { CONTENT, ALL_DONE_HINT } from './content.js';
import { loadText, loadImage } from './geheim.js';
import { createRiddle, createGoldHeart } from './raetsel.js';
import { createStarSky } from './sternbild.js';
import { createSnowman } from './schneemann.js';
import { createTree } from './baum.js';
import { createMarket } from './markt.js';
import { createStory } from './geschichte.js';

// Alle versteckten Geschenke. Läuft Chaska hinein, hüpft sie, das Geschenk springt auf und
//   G2 → der Schneemann stellt Fragen (schneemann.js)   ·   G4 → Bildergeschichte (geschichte.js), dann Sternbild zum Zeichnen (sternbild.js)   ·   G5 → Rätsel im dunklen Baum (baum.js)   ·   G6 → Rubbellose am Markt (markt.js)   ·   u… → ein Foto (Polaroid, verschlüsselt)   ·   FILMS → ein Kurzfilm (verschlüsselt)   ·   G… → eine Erinnerungskarte
// Jedes Geschenk schenkt außerdem einen Buchstaben (raetsel.js).
// Sind alle gefunden, liegt unter dem großen Weihnachtsbaum das Finale-Geschenk mit dem Rätsel.
const SAVE_KEY = 'chaska-geschenke';
const FINALE_POS = [L.bigTree[0], L.bigTree[1] + 5];
const FILMS = { G1: 'film1', G3: 'film2' };   // Geschenk → assets/geheim/<name>a.bin + <name>b.bin (MP4 in zwei Hälften) und <name>p.bin (Vorschaubild)
const COLORS = [0xc8323c, 0x2f8f5b, 0x3f6fc4, 0xd9587f, 0x7d53b5, 0xd8792f];

export function createSurprises(scene, player, password, camera) {
  const ids = Object.keys(L.gifts), total = ids.length;
  if (new URLSearchParams(location.search).has('reset')) localStorage.removeItem(SAVE_KEY);
  let opened = new Set();
  try { opened = new Set(JSON.parse(localStorage.getItem(SAVE_KEY) || '[]').filter(id => ids.includes(id) || id === 'FINALE')); } catch {}
  const count = () => ids.filter(id => opened.has(id)).length;

  const riddle = createRiddle(), heart = createGoldHeart(scene), sky = createStarSky(), snowman = createSnowman(player, camera), tree = createTree('assets/bilder/baum.jpg', 'assets/bilder/baum_herz.jpg'), market = createMarket('assets/bilder/markt.jpg');
  const story = createStory([1, 2, 3, 4].map(n => `assets/bilder/sterne${n}.jpg`));

  // Inhalte im Hintergrund entschlüsseln
  let texts = {};
  const images = {};
  loadText('texte.bin', password).then(t => { texts = t; if (t.raetsel) riddle.init(t.raetsel, count(), opened.has('FINALE')); }).catch(e => console.warn(e));
  for (const id of ids.filter(i => i[0] === 'u')) loadImage(id + '.bin', password).then(u => { images[id] = u; }).catch(e => console.warn(e));

  const posters = {}, films = {};
  const fetchFilm = id => (films[id] = loadImage([FILMS[id] + 'a.bin', FILMS[id] + 'b.bin'], password, 'video/mp4'));
  for (const id in FILMS) loadImage(FILMS[id] + 'p.bin', password).then(u => { posters[id] = u; }).catch(e => console.warn(e));
  // Nacheinander vorladen, damit der erste Film schnell da ist
  (async () => {
    for (const id in FILMS) if (!opened.has(id)) await (films[id] || fetchFilm(id)).catch(e => { console.warn(e); films[id] = null; });
  })();

  const gifts = ids.map((id, i) => makeGift(scene, id, L.gifts[id], COLORS[i % COLORS.length], 1, opened.has(id) ? 'off' : 'on'));
  const finale = makeGift(scene, 'FINALE', FINALE_POS, COLORS[0], 2, count() >= total && !opened.has('FINALE') ? 'on' : 'off');
  gifts.push(finale);

  const $ = id => document.getElementById(id);
  const photo = $('surprise'), card = $('card'), film = $('film'), counter = $('counter'), toast = $('toast');
  let busy = false, timer = 0, pendingId = null;

  const updateCounter = () => {
    counter.textContent = `🎁 ${count()} / ${total}`;
    counter.classList.toggle('complete', count() >= total);
  };
  updateCounter();

  const label = id => id === 'FINALE' ? 'Das letzte Geschenk' : `Geschenk ${count()} / ${total}`;

  const showPhoto = id => {
    const t = texts[id] || { title: 'Überraschung!', text: '' }, img = photo.querySelector('img');
    photo.querySelector('h3').textContent = t.title;
    photo.querySelector('p').textContent = t.text;
    photo.querySelector('.count').textContent = label(id);
    if (images[id]) { img.src = images[id]; img.hidden = false; } else img.hidden = true;
    photo.classList.add('show');
  };

  const showCard = id => {
    const c = CONTENT[id] || { title: id, text: '' }, img = card.querySelector('img');
    card.querySelector('.find').textContent = label(id);
    card.querySelector('h2').textContent = c.title;
    card.querySelector('.text').replaceChildren(...String(c.text).split(/\n\n+/).map(para => {
      const p = document.createElement('p'); p.textContent = para; return p;
    }));
    if (c.img) { img.src = c.img; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
    card.classList.add('show');
  };

  // Film: Safari erlaubt Ton nur nach Antippen, deshalb startet ihn der Play-Knopf.
  // Zustände (data-state): load → ready → playing ⇄ ready → ended; fail, wenn er nicht geladen werden konnte
  const video = film.querySelector('video');
  const filmState = s => { film.dataset.state = s; };
  let filmId = null;
  const prepareFilm = id => {
    filmState('load');
    (films[id] || fetchFilm(id)).then(u => {
      if (filmId !== id) return;
      video.src = u; video.load();
      filmState('ready');
    }).catch(e => { console.warn(e); films[id] = null; if (filmId === id) filmState('fail'); });
  };
  const showFilm = id => {
    filmId = id;
    film.querySelector('.count').textContent = label(id);
    film.querySelector('h3').textContent = (texts[id] || {}).title || '';
    if (posters[id]) video.poster = posters[id];
    film.classList.add('show');
    prepareFilm(id);
  };
  film.querySelector('.screen').addEventListener('click', () => {
    const s = film.dataset.state;
    if (s === 'fail') prepareFilm(filmId);
    else if (s === 'playing') video.pause();
    else if (s === 'ready' || s === 'ended') video.play().catch(e => { console.warn(e); filmState('ready'); });
  });
  video.addEventListener('playing', () => filmState('playing'));
  video.addEventListener('pause', () => { if (!video.ended && film.dataset.state === 'playing') filmState('ready'); });
  video.addEventListener('ended', () => filmState('ended'));

  const showTree = id => tree.play(CONTENT[id], label(id)).then(finish);
  const showMarket = id => market.play(CONTENT[id], label(id)).then(finish);
  const showSnowman = id => snowman.play(CONTENT[id]).then(finish);

  // Erst die Bildergeschichte; der Sternenhimmel liegt schon dahinter, wenn sie ausblendet
  const showSky = async id => {
    await story.play(CONTENT[id].geschichte, CONTENT[id].knopf);
    setTimeout(() => story.hide(), 700);
    await sky.play(CONTENT[id], label(id));
    finish();
  };

  for (const box of [photo, card, film]) box.querySelector('button').addEventListener('click', () => {
    if (!box.classList.contains('show')) return;
    box.classList.remove('show');
    if (box === film) { filmId = null; video.pause(); }
    finish();
  });

  // Geschenk zu Ende angesehen: weiterlaufen, Buchstabe, ggf. Finale freischalten
  function finish() {
    player.locked = false;
    busy = false;
    riddle.award(count());
    if (count() >= total && finale.state === 'off' && !opened.has('FINALE')) {
      finale.state = 'on';
      toast.textContent = ALL_DONE_HINT;
      setTimeout(() => toast.classList.add('show'), 1900);
      setTimeout(() => toast.classList.remove('show'), 8000);
    }
  }

  // Finale: Freudentanz, goldenes Herz, letzter Buchstabe, dann das Rätsel.
  // Gespeichert wird erst, wenn es gelöst ist – lädt sie vorher neu, liegt das Geschenk wieder da.
  const playFinale = async () => {
    player.shot = { yaw: 0, dist: 4.8, deg: 14, lookY: 1.35 };
    player.faceTo(player.pos.x, player.pos.z + 5);
    heart.show(player.pos);
    player.playOnce('dance');
    await new Promise(r => setTimeout(r, 2600));
    await riddle.award(total + 1);
    await new Promise(r => setTimeout(r, 1500));
    await riddle.play(() => {
      opened.add('FINALE');
      localStorage.setItem(SAVE_KEY, JSON.stringify([...opened]));
    });
    player.shot = null;
    player.locked = false;
    busy = false;
  };

  return {
    gifts,
    get filmOpen() { return filmId !== null || sky.open || story.open || tree.open || market.open; },
    update(dt) {
      if (busy) {
        if (pendingId && (timer -= dt) <= 0) {
          if (pendingId === 'FINALE' && texts.raetsel) playFinale();
          else (FILMS[pendingId] ? showFilm : pendingId === 'G4' ? showSky : pendingId === 'G2' ? showSnowman : pendingId === 'G5' ? showTree : pendingId === 'G6' ? showMarket : pendingId[0] === 'u' ? showPhoto : showCard)(pendingId);
          pendingId = null;
        }
        return;
      }
      if (player.locked) return;
      for (const g of gifts) {
        if (g.state !== 'on') continue;
        if (Math.hypot(g.x - player.pos.x, g.z - player.pos.z) > g.reach) continue;
        g.state = 'pop';
        if (g.id !== 'FINALE') {
          opened.add(g.id);
          localStorage.setItem(SAVE_KEY, JSON.stringify([...opened]));
        }
        updateCounter();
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

// Kleines Geschenk aus einfachen Formen: bunte Schachtel, goldenes Band, Schleife, Glitzern
function makeGift(scene, id, [x, z], look, size = 1, state = 'on') {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z); grp.scale.setScalar(size);
  const box = new THREE.MeshStandardMaterial({ color: look, roughness: 0.55, emissive: new THREE.Color(look).multiplyScalar(0.18) });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.35, metalness: 0.3, emissive: 0x4a3000 });
  const inner = new THREE.Group();
  const S = 0.55;
  inner.add(new THREE.Mesh(new THREE.BoxGeometry(S, S, S), box));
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

  const gift = { id, x, z, reach: 0.75 + 0.35 * size, state, t: 0 };
  const ph = x * 0.7 + z;
  animated.push({ update: (dt, t) => {
    if (gift.state === 'off') { grp.visible = false; return; }
    grp.visible = true;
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
