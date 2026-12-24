import * as THREE from 'three';
import { colliders } from './world.js';
import { L, MAP, creekZ, inIce, bridgeHeight } from './layout.js';

const DIR = 'assets/3d/';
// Clips, die beim Start geladen werden (Name im Spiel → Datei)
const CLIPS = { walk: 'chaska_walk.glb', idle: 'chaska_umschauen.glb', shrug: 'chaska_schulterzucken.glb' };
// Werden nach dem Start im Hintergrund nachgeladen
export const EXTRA_CLIPS = { pickup: 'chaska_aufheben.glb', hop: 'chaska_huepfen.glb', dance: 'chaska_freudentanz.glb' };

// Chaska ist im Chibi-Stil größer als die Welt: 1,4 m statt 1 m
export const SCALE = 1.4;
const MAX_SPEED = 1.3;   // m/s
const RADIUS = 0.38;
const IDLE_SHRUG_AFTER = 20; // Sekunden

// Schatten und Lichtkreis liegen knapp über dem Boden und würden sonst die Schuhspitzen überdecken:
// Chaska markiert ihre Bildpunkte im Stencil-Puffer, die Bodeneffekte lassen sie dort aus.
function markBody(mat) {
  mat.stencilWrite = true; mat.stencilRef = 1;
  mat.stencilFunc = THREE.AlwaysStencilFunc; mat.stencilZPass = THREE.ReplaceStencilOp;
}
export function skipBody(mat) {
  mat.stencilWrite = true; mat.stencilRef = 1; mat.stencilWriteMask = 0;
  mat.stencilFunc = THREE.NotEqualStencilFunc;
}

export class Player {
  constructor() {
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.heading = 0.3; // schaut zu Beginn in die Kamera
    this.idleTime = 0;
    this.actions = {};
    this.current = null;
    this.busy = false; // spielt gerade eine einmalige Bewegung
  }

  async load(loader, scene, onProgress) {
    const files = Object.entries(CLIPS);
    let done = 0;
    const results = await Promise.all(files.map(async ([name, f]) => {
      const g = await loader.loadAsync(DIR + f);
      onProgress?.(++done / files.length);
      return [name, g];
    }));
    const base = results.find(([n]) => n === 'walk')[1];
    this.model = base.scene;
    this.model.traverse(m => { if (m.isMesh) { m.frustumCulled = false; if (m.material) { m.material.metalness = 0; markBody(m.material); } } });
    this.root = new THREE.Group();
    // Grundstellung des Lauf-Körpers merken, bevor irgendetwas animiert wird
    const targetRest = restPose(this.model);
    this.targetRest = targetRest;
    // Wie schnell gleitet der aufgesetzte Fuß im Laufclip nach hinten? (vor dem Skalieren gemessen)
    this.walkClipSpeed = measureFootSpeed(this.model, base.animations[0]) * SCALE;
    this.model.scale.multiplyScalar(SCALE);
    this.root.add(this.model);
    scene.add(this.root);
    this.mixer = new THREE.AnimationMixer(this.model);

    // Wurzelknochen (Hüfte) finden
    let hips = null;
    this.model.traverse(o => { if (!hips && o.isBone) hips = o; });
    this.hips = hips;

    for (const [name, g] of results) {
      const clip = g.animations[0].clone();
      clip.name = name;
      // Jede Animation stammt aus einer eigenen Rigging-Datei mit leicht anders gedrehten Knochen
      // (v. a. der Kopf). Deshalb auf die Grundstellung des Lauf-Körpers umrechnen.
      if (g !== base) retarget(clip, restPose(g.scene), targetRest);
      this.stripRootMotion(clip);
      const a = this.mixer.clipAction(clip);
      if (name === 'shrug') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions[name] = a;
    }
    this.mixer.addEventListener('finished', e => {
      this.busy = false;
      this.play('idle', 0.4);
      const cb = this.onceDone; this.onceDone = null;
      if (cb && e.action === this.actions[this.onceName]) cb();
    });
    this.play('idle', 0);

    // weicher Schatten unter Chaska
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g2 = c.getContext('2d'); const grd = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(30,30,60,.45)'); grd.addColorStop(1, 'rgba(30,30,60,0)');
    g2.fillStyle = grd; g2.fillRect(0, 0, 64, 64);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4, 1, 10), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    skipBody(this.shadow.material);
    scene.add(this.shadow);

    // heller Lichtkreis unter den Füßen, damit man sie immer sofort findet
    const rc = document.createElement('canvas'); rc.width = rc.height = 128;
    const rg = rc.getContext('2d'); const rgr = rg.createRadialGradient(64, 64, 0, 64, 64, 64);
    rgr.addColorStop(0, 'rgba(255,240,200,.55)'); rgr.addColorStop(0.55, 'rgba(255,225,160,.35)');
    rgr.addColorStop(0.72, 'rgba(255,235,190,.6)'); rgr.addColorStop(0.8, 'rgba(255,220,150,.2)'); rgr.addColorStop(1, 'rgba(255,220,150,0)');
    rg.fillStyle = rgr; rg.fillRect(0, 0, 128, 128);
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3, 1, 16), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rc), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    skipBody(this.ring.material);
    scene.add(this.ring);

    // sanftes Licht von vorn oben, damit Jacke und Gesicht in der Dämmerung nicht absaufen
    this.light = new THREE.PointLight(0xfff0dd, 6, 5, 1.5);
    scene.add(this.light);
  }

  stripRootMotion(clip) {
    if (!this.hips) return;
    const t = clip.tracks.find(tr => tr.name === this.hips.name + '.position');
    if (!t) return;
    const v = t.values, x0 = v[0], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
  }

  play(name, fade = 0.25) {
    const next = this.actions[name];
    if (!next || this.current === next) return;
    next.reset().setEffectiveWeight(1).play();
    if (this.current) next.crossFadeFrom(this.current, fade, false);
    this.current = next;
  }

  // Spielt eine einmalige Bewegung; onDone wird danach aufgerufen. Fehlt der Clip noch, sofort onDone.
  playOnce(name, onDone) {
    if (!this.actions[name]) { onDone?.(); return false; }
    this.busy = true;
    this.onceName = name; this.onceDone = onDone || null;
    if (this.current === this.actions[name]) this.current = null; // erneut abspielen erlauben
    this.play(name, 0.3);
    return true;
  }

  // Weitere Animationen nach dem Start im Hintergrund nachladen
  async loadExtra(loader, files = EXTRA_CLIPS) {
    await Promise.all(Object.entries(files).map(async ([name, f]) => {
      try {
        const g = await loader.loadAsync(DIR + f);
        const clip = g.animations[0].clone();
        clip.name = name;
        retarget(clip, restPose(g.scene), this.targetRest);
        this.stripRootMotion(clip);
        const a = this.mixer.clipAction(clip);
        a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
        this.actions[name] = a;
      } catch (err) { console.warn('Animation nicht geladen:', f, err); }
    }));
  }

  // Chaska dreht sich zu einem Punkt (wird in update weich ausgeführt)
  faceTo(x, z) { this.faceTarget = Math.atan2(x - this.pos.x, z - this.pos.z); }

  // Chaska geht selbstständig zu einem Punkt (Zwischenszenen); spätestens nach 5 s geht es weiter
  walkTo(x, z, onArrive) { this.auto = { x, z, left: 5, onArrive }; }

  spawn([x, z]) { this.pos.set(x, bridgeHeight(x, z), z); this.root.position.copy(this.pos); this.root.rotation.y = this.heading; }

  update(dt, input) {
    if (this.locked) input = { x: 0, y: 0 };
    if (this.auto) {
      const a = this.auto, dx = a.x - this.pos.x, dz = a.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.12 || (a.left -= dt) <= 0) { this.auto = null; a.onArrive?.(); }
      else { const v = Math.min(0.8, 0.35 + d); input = { x: dx / d * v, y: dz / d * v }; }
    }
    const onIce = inIce(this.pos.x, this.pos.z);
    const want = new THREE.Vector3(input.x, 0, input.y).multiplyScalar(MAX_SPEED);
    const moving = want.lengthSq() > 0.01;
    if (moving && this.busy) { this.busy = false; }
    const grip = onIce ? 1.1 : 12;
    this.vel.lerp(want, 1 - Math.exp(-grip * dt));

    // Bewegung mit Kollision (achsenweise, damit man an Kanten entlanggleitet)
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    if (this.free(nx, this.pos.z)) this.pos.x = nx; else this.vel.x *= onIce ? -0.4 : 0;
    if (this.free(this.pos.x, nz)) this.pos.z = nz; else this.vel.z *= onIce ? -0.4 : 0;
    this.pushOut();
    this.railing();

    // Höhe (Brücke)
    this.pos.y = bridgeHeight(this.pos.x, this.pos.z);

    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (moving) {
      const target = Math.atan2(input.x, input.y);
      let d = target - this.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * (1 - Math.exp(-12 * dt));
      this.faceTarget = null;
    } else if (this.faceTarget != null) {
      let d = this.faceTarget - this.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * (1 - Math.exp(-8 * dt));
      if (Math.abs(d) < 0.02) this.faceTarget = null;
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.heading;
    this.drape(this.shadow, 0.03);
    this._t = (this._t || 0) + dt;
    this.drape(this.ring, 0.035);
    this.ring.material.opacity = 0.7 + 0.12 * Math.sin(this._t * 2.4);
    this.light.position.set(this.pos.x, this.pos.y + 2.4, this.pos.z + 1.6);

    // Animation wählen
    if (!this.busy) {
      if (moving && speed > 0.2) {
        this.play('walk');
        // Füße kleben am Boden: Abspieltempo = Bodentempo / Fußtempo im Clip
        this.actions.walk.timeScale = THREE.MathUtils.clamp(speed / this.walkClipSpeed, 0.4, 3.2);
        this.idleTime = 0;
      } else {
        this.play('idle', 0.35);
        this.idleTime += dt;
        if (this.idleTime > IDLE_SHRUG_AFTER) { this.idleTime = 0; this.playOnce('shrug'); }
      }
    }
    this.onIce = onIce;
    this.beforePose?.();
    this.mixer.update(dt);
    this.afterPose?.(dt);   // z. B. Kaffeebecher halten
  }

  free(x, z) {
    if (x < 3 || x > MAP.w - 3 || z < 3 || z > MAP.h - 3) return false;
    // Bach: nur über die Brücke oder übers Eis
    const cz = creekZ(x);
    if (Math.abs(z - cz) < 1.9) {
      const onBridge = Math.abs(x - 24) < 1.4;
      if (!onBridge && !(x > 38)) return false;
    }
    for (const [cx, cz2, r] of colliders) {
      const dx = x - cx, dz = z - cz2, rr = r + RADIUS;
      if (dx * dx + dz * dz < rr * rr) return false;
    }
    return true;
  }

  pushOut() {
    for (const [cx, cz, r] of colliders) {
      const dx = this.pos.x - cx, dz = this.pos.z - cz, rr = r + RADIUS;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2); this.pos.x = cx + dx / d * rr; this.pos.z = cz + dz / d * rr; }
    }
  }

  // Geländer der Brücke: innen bleibt sie auf den Planken, außen läuft sie daran vorbei. An den Enden trichterförmig,
  // damit sie auch schräg angelaufen sanft hineingleitet.
  railing() {
    const dx = this.pos.x - L.bridge[0], dz = Math.abs(this.pos.z - L.bridge[1]), side = Math.sign(dx) || 1, w = Math.abs(dx);
    if (dz > 3.3 || w > 1.8) return;
    const k = Math.min(1, (3.3 - dz) / 0.7), inner = 1.3 - 0.55 * k, outer = 1.3 + 0.45 * k;
    if (w <= 1.3) { if (w > inner) this.pos.x = L.bridge[0] + side * inner; }
    else if (w < outer) this.pos.x = L.bridge[0] + side * outer;
  }

  // Schatten und Lichtkreis schmiegen sich an die gewölbte Brücke, sonst schneiden die Planken sie ab
  drape(mesh, lift) {
    const p = mesh.geometry.attributes.position, near = Math.abs(this.pos.x - L.bridge[0]) < 3 && Math.abs(this.pos.z - L.bridge[1]) < 5;
    mesh.position.set(this.pos.x, this.pos.y + lift, this.pos.z);
    if (!near && !mesh.userData.bent) return;
    mesh.userData.bent = near;
    mesh.material.polygonOffset = near; mesh.material.polygonOffsetFactor = 0; mesh.material.polygonOffsetUnits = -12000;   // liegt auch über den Schneerändern
    for (let i = 0; i < p.count; i++) p.setZ(i, near ? bridgeHeight(this.pos.x, this.pos.z - p.getY(i)) - this.pos.y : 0);
    p.needsUpdate = true;
  }
}

// Misst die Geschwindigkeit, mit der sich der Standfuß im (in-place) Laufclip nach hinten bewegt.
// Standfuß = Fuß, der höchstens 2 cm über seinem tiefsten Punkt ist. Ergebnis: Median in m/s.
function measureFootSpeed(model, clip) {
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  const feet = ['LeftFoot', 'RightFoot'].map(n => model.getObjectByName(n)).filter(Boolean);
  if (feet.length < 2) return 0.335;
  const N = 300, dt = clip.duration / N, v = new THREE.Vector3(), rows = [];
  for (let i = 0; i <= N; i++) {
    mixer.setTime(i * dt); model.updateMatrixWorld(true);
    rows.push(feet.map(f => { f.getWorldPosition(v); return [v.y, v.z]; }));
  }
  let minY = Infinity;
  rows.forEach(r => r.forEach(([y]) => { minY = Math.min(minY, y); }));
  const speeds = [];
  for (let i = 1; i < rows.length; i++)
    for (let f = 0; f < feet.length; f++)
      if (rows[i][f][0] < minY + 0.02 && rows[i - 1][f][0] < minY + 0.02)
        speeds.push((rows[i - 1][f][1] - rows[i][f][1]) / dt);
  mixer.stopAllAction(); mixer.uncacheRoot(model);
  if (speeds.length < 10) return 0.335;
  speeds.sort((a, b) => a - b);
  const med = speeds[speeds.length >> 1];
  return med > 0.05 ? med : 0.335;
}

// Welt-Drehung jedes Knochens in der Grundstellung (Datei frisch geladen, noch nicht animiert)
function restPose(root) {
  root.updateMatrixWorld(true);
  const map = new Map();
  root.traverse(o => { if (o.name) map.set(o.name, { q: o.getWorldQuaternion(new THREE.Quaternion()), parent: o.parent?.name }); });
  return map;
}

// Rechnet einen Clip von der Grundstellung "src" auf "tgt" um, sodass jeder Knochen in der Welt
// dieselbe Bewegung relativ zu seiner Grundstellung macht:
//   C(b) = inv(Wsrc(b)) * Wtgt(b);  q' = inv(C(parent)) * q * C(b);  p' = inv(C(parent)) · p
function retarget(clip, src, tgt) {
  const C = name => {
    const s = src.get(name), t = tgt.get(name);
    return s && t ? s.q.clone().invert().multiply(t.q) : new THREE.Quaternion();
  };
  const q = new THREE.Quaternion(), v = new THREE.Vector3();
  for (const track of clip.tracks) {
    const [bone, prop] = track.name.split('.');
    if (!tgt.has(bone)) continue;
    const cb = C(bone), cpInv = C(tgt.get(bone).parent).invert();
    const vals = track.values;
    if (prop === 'quaternion') {
      for (let i = 0; i < vals.length; i += 4) {
        q.fromArray(vals, i).premultiply(cpInv).multiply(cb).normalize().toArray(vals, i);
      }
    } else if (prop === 'position') {
      for (let i = 0; i < vals.length; i += 3) v.fromArray(vals, i).applyQuaternion(cpInv).toArray(vals, i);
    }
  }
}
