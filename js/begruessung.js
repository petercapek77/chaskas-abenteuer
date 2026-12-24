import * as THREE from 'three';
import { animated } from './world.js';

// Nach dem Kameraflug erzählt Chaska selbst, wo sie ist und was zu tun ist (Texte: START in content.js).
// Weiter geht es durch Antippen. Beim letzten Satz ist der Joystick schon frei; die Sprechblase geht weg, sobald sie losläuft.
const SHOT = { yaw: -0.15, dist: 4.9, deg: 5, lookY: 1.12 };

export function createWelcome(player, camera) {
  const box = document.createElement('div'); box.id = 'chaska';
  const bubble = document.createElement('div'); bubble.className = 'blase'; box.append(bubble);
  const v = new THREE.Vector3();
  let open = false, skip = null;

  const place = () => {                                       // Sprechblase über ihrem Kopf, Spitze zeigt auf sie
    if (!open) return;
    const h = document.body.clientHeight || innerHeight;
    v.copy(player.pos); v.y += 1.52; v.project(camera);
    bubble.style.bottom = h * (0.5 + v.y * 0.5) + 16 + 'px';
    const left = bubble.offsetLeft, x = (v.x * 0.5 + 0.5) * innerWidth - left;
    bubble.style.setProperty('--spitze', Math.min(bubble.offsetWidth - 34, Math.max(34, x)) + 'px');
  };
  const say = text => {
    bubble.textContent = text;
    bubble.classList.remove('in'); void bubble.offsetWidth; bubble.classList.add('in');
  };
  const tapped = () => new Promise(r => {
    const from = performance.now();                           // ein Doppeltipp überspringt nichts
    bubble.classList.add('wartet');
    skip = () => { if (performance.now() - from < 350) return; skip = null; bubble.classList.remove('wartet'); r(); };
  });
  box.addEventListener('click', () => skip?.());
  const wait = ms => new Promise(r => setTimeout(r, ms));

  return {
    async play(lines) {
      document.body.append(box);
      animated.push({ update: place });
      player.locked = true; player.shot = SHOT;
      document.body.classList.add('scene');
      player.faceTo(player.pos.x + Math.sin(SHOT.yaw) * 5, player.pos.z + Math.cos(SHOT.yaw) * 5);   // zur Kamera; rechts hinter ihr sind Schneemann und Geschenk zu sehen
      await wait(900);
      open = true; place(); box.classList.add('show');
      for (const { text, macht } of lines.slice(0, -1)) {
        say(text);
        if (macht) player.playOnce(macht);
        await tapped();
      }
      // Letzter Satz: zurück zur Spielkamera, der Joystick leuchtet auf
      say(lines.at(-1).text);
      box.classList.add('frei');
      document.body.classList.remove('scene'); document.body.classList.add('zeigjoystick');
      player.shot = null; player.locked = false;
      const from = player.pos.clone();
      while (player.pos.distanceTo(from) < 0.4 && !player.locked) await wait(100);
      box.classList.remove('show'); document.body.classList.remove('zeigjoystick');
      await wait(500);
      open = false; box.remove();
    },
  };
}
