import * as THREE from 'three';
import { L, MAP, makeTrees, creekZ } from './layout.js';

const PROP_DIR = 'assets/3d/props/';

// Zielgrößen in Metern (h = Höhe, len = längste waagerechte Seite). Chaska ist 1 m groß.
const PROP_SIZE = {
  huette: { h: 3.6 }, bruecke: { len: 5.6 }, holzstapel: { h: 1.1 }, schneemann: { h: 1.7 },
  tanne_gross: { h: 6 }, tanne_klein: { h: 3.4 }, laterne: { h: 2.6 }, felsen: { len: 2.6 },
  hohler_baum: { h: 1.6 }, cafe_tatti: { h: 5 }, cafe_tisch: { len: 1.7 }, haus_a: { h: 5.4 },
  haus_b: { h: 4.4 }, marktstand: { h: 3.2 }, weihnachtsbaum: { h: 9 }, zaun: { len: 4 },
};

// Kaminposition als Anteil der Bounding-Box (lokal, vor Drehung): [fx, fz]
const CHIMNEY = { huette: [0.36, 0.42], cafe_tatti: [0.62, 0.35], haus_b: [0.46, 0.4] };

// Kollisionskreise [x, z, r] – werden beim Platzieren gefüllt
export const colliders = [];
export const walkables = []; // Meshes, auf denen man steht (Brücke)
export const animated = [];   // Objekte mit update(dt, t)

const rot = a => a * Math.PI / 180;

export async function buildWorld(scene, loader, onProgress) {
  buildSkyAndLight(scene);
  buildGround(scene);

  const names = Object.keys(PROP_SIZE);
  let done = 0;
  const protos = {};
  await Promise.all(names.map(async n => {
    const g = await loader.loadAsync(PROP_DIR + n + '.glb');
    protos[n] = normalize(g.scene, PROP_SIZE[n]);
    onProgress?.(++done / names.length);
  }));

  const place = (name, [x, z], deg = 0, collR = 0, scale = 1) => {
    const o = protos[name].clone();
    o.position.set(x, 0, z);
    o.rotation.y = rot(deg);
    o.scale.multiplyScalar(scale);
    scene.add(o);
    if (collR) colliders.push([x, z, collR * scale]);
    if (CHIMNEY[name]) addSmoke(scene, o, protos[name].userData.box, CHIMNEY[name]);
    return o;
  };

  // 1 · Hütte am Bach
  place('huette', L.hut, 25, 2.3);
  place('holzstapel', L.woodpile, 20, 0.9);
  place('schneemann', L.snowman, -30, 0.6);
  place('zaun', [13.5, 148.2], 0, 0);
  const bridge = place('bruecke', L.bridge, 90, 0);
  bridge.traverse(m => { if (m.isMesh) walkables.push(m); });

  // 2 · Winterwald
  L.lanterns.forEach(p => { place('laterne', p, 0, 0.25); addLanternGlow(scene, p); });
  L.rocks.forEach((p, i) => place('felsen', p, i * 70 + 20, 1.2));
  place('hohler_baum', L.hollowTree, 90, 0.9);

  // 3 · Dorf
  place('cafe_tatti', L.cafe, 90, 2.3);
  L.cafeTables.forEach((p, i) => place('cafe_tisch', p, i ? -20 : 15, 0.8));
  place('marktstand', L.market, -90, 1.6);
  place('haus_a', L.houses[0], -90, 2.2);
  place('haus_b', L.houses[1], 90, 2.1);
  place('haus_a', L.houses[2], -90, 2.2, 0.9);
  place('weihnachtsbaum', L.bigTree, 0, 1.6);
  [[24.5, 53], [20.5, 53], [36.5, 53], [40.5, 53]].forEach(p => place('zaun', p, 0, 0));
  // Zaun-Kollision als Linie aus Kreisen
  for (let x = 18.7; x <= 26.3; x += 0.8) colliders.push([x, 53, 0.35]);
  for (let x = 34.7; x <= 42.3; x += 0.8) colliders.push([x, 53, 0.35]);

  // Warme Lichtquellen (wenige echte Lichter, sonst Leuchtflächen)
  addWarmLight(scene, [L.hut[0] + 2.2, 1.4, L.hut[1] + 2.4], 4, 6);
  addWarmLight(scene, [L.cafe[0] + 3, 1.6, L.cafe[1]], 5, 7);
  addWarmLight(scene, [L.market[0] - 2, 1.8, L.market[1]], 4, 6);
  addWarmLight(scene, [L.bigTree[0], 3.5, L.bigTree[1] + 3], 10, 14);
  addGroundGlow(scene, [L.hut[0] + 2, L.hut[1] + 2.8], 2.6, 0xffb766, 0.22);
  addGroundGlow(scene, [L.cafe[0] + 3.4, L.cafe[1]], 3.2, 0xffb766, 0.35);
  addGroundGlow(scene, [L.houses[0][0] - 3, L.houses[0][1]], 2.6, 0xffb766, 0.28);
  addGroundGlow(scene, [L.houses[1][0] + 3, L.houses[1][1]], 2.6, 0xffb766, 0.28);
  addGroundGlow(scene, [L.houses[2][0] - 3, L.houses[2][1]], 2.6, 0xffb766, 0.28);
  addGroundGlow(scene, L.bigTree, 9, 0xffc46b, 0.35);

  // Wald
  buildForest(scene, protos);

  // Goldene Stellen
  Object.entries(L.golden).forEach(([id, p]) => addGolden(scene, id, p));

  addSnowfall(scene);
}

// ---------- Hilfsfunktionen ----------

function normalize(obj, size) {
  const box = new THREE.Box3().setFromObject(obj);
  const s = box.getSize(new THREE.Vector3());
  const k = size.h ? size.h / s.y : size.len / Math.max(s.x, s.z);
  const c = box.getCenter(new THREE.Vector3());
  const inner = obj;
  inner.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  inner.scale.setScalar(k);
  const wrap = new THREE.Group();
  wrap.add(inner);
  wrap.userData.box = new THREE.Box3().setFromObject(wrap);
  inner.traverse(m => {
    if (m.isMesh) {
      m.castShadow = false; m.receiveShadow = false;
      if (m.material) { m.material.roughness = Math.max(m.material.roughness ?? 1, 0.75); m.material.metalness = 0; }
    }
  });
  return wrap;
}

function buildSkyAndLight(scene) {
  const dusk = new THREE.Color(0x46507e);
  scene.background = dusk;
  scene.fog = new THREE.Fog(0x4a5383, 18, 36);
  scene.add(new THREE.HemisphereLight(0x8ea0dc, 0x3c3550, 1.25));
  const sun = new THREE.DirectionalLight(0xffb08f, 1.15); // tiefstehende Abendsonne aus Südwest
  sun.position.set(-30, 18, 40);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8fa6ff, 0.6);
  rim.position.set(20, 25, -30);
  scene.add(rim);
}

function buildGround(scene) {
  const PX = 14; // Pixel pro Meter
  const pad = 20; // Rand um die Karte
  const W = MAP.w + 2 * pad, H = MAP.h + 2 * pad;
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * PX / 2) * 2; cv.height = Math.min(4096, Math.round(H * PX));
  const sx = cv.width / W, sy = cv.height / H;
  const g = cv.getContext('2d');
  const P = (x, z) => [(x + pad) * sx, (z + pad) * sy];

  g.fillStyle = '#eef2fa'; g.fillRect(0, 0, cv.width, cv.height);
  // weiche Schneewellen
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1400; i++) {
    const [x, y] = [rnd() * cv.width, rnd() * cv.height];
    const r = 8 + rnd() * 40;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const c = rnd() < 0.5 ? '214,224,242' : '255,255,255';
    grd.addColorStop(0, `rgba(${c},.35)`); grd.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = grd; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // Weiche Kanten ohne ctx.filter (Safari/iPhone kennt den Canvas-Blur nicht):
  // viele halbtransparente Lagen, außen breit und zart, innen schmal – sieht überall gleich aus.
  const FEATHER = 16, LAYER_A = 0.14;
  const line = (pts, width, style, blur = 0) => {
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = style;
    g.beginPath(); pts.forEach((p, i) => { const [x, y] = P(...p); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    const w = width * sx;
    if (!blur) { g.lineWidth = w; g.stroke(); g.restore(); return; }
    g.globalAlpha = LAYER_A;
    for (let i = 0; i <= FEATHER; i++) { g.lineWidth = Math.max(1, w + 4 * blur * (1 - 2 * i / FEATHER)); g.stroke(); }
    g.restore();
  };
  const softEllipse = (x, y, rx, ry, style, blur) => {
    g.save(); g.fillStyle = style; g.globalAlpha = LAYER_A;
    for (let i = 0; i <= FEATHER; i++) { const d = 2 * blur * (1 - 2 * i / FEATHER); g.beginPath(); g.ellipse(x, y, Math.max(1, rx + d), Math.max(1, ry + d), 0, 0, 7); g.fill(); }
    g.restore();
  };
  // Dorfplatz
  { const [x, y] = P(...L.plaza); softEllipse(x, y, 10 * sx, 9.5 * sy, '#ddd2c6', 6); }
  // Trampelpfad
  line(L.path, 3.2, '#e2dad6', 8);
  line(L.path, 1.9, '#d9cfc6', 4);
  // Bachufer, Wasser, Eis
  line(L.creek, 5.0, '#c9d6ea', 4);
  line(L.creek, 3.4, '#4f86b8', 2);
  line(L.creek, 2.2, '#5f9bd0', 3);
  g.save(); g.fillStyle = '#cfeaf8'; g.beginPath();
  L.ice.forEach((p, i) => { const [x, y] = P(...p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2;
  for (let i = 0; i < 14; i++) { const x0 = 39 + rnd() * 18, z0 = creekZ(x0) - 1.5 + rnd() * 3; const [a, b] = P(x0, z0); g.beginPath(); g.moveTo(a, b); g.lineTo(a + (rnd() - .5) * 50, b + (rnd() - .5) * 20); g.stroke(); }
  g.restore();

  // glänzende Eisfläche über dem Bach
  const shape = new THREE.Shape();
  for (let x = 38.5; x <= 58.5; x += 1) { const z = creekZ(x) - 2.3 - Math.sin(x * 1.7) * 0.25; x === 38.5 ? shape.moveTo(x, -z) : shape.lineTo(x, -z); }
  for (let x = 58.5; x >= 38.5; x -= 1) shape.lineTo(x, -(creekZ(x) + 2.3 + Math.sin(x * 1.3) * 0.25));
  const ice = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.85 }));
  ice.rotation.x = -Math.PI / 2; ice.position.y = 0.03;
  scene.add(ice);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(MAP.w / 2, 0, MAP.h / 2);
  scene.add(ground);
  // weiter Schnee bis zum Horizont
  const far = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: 0xe6ecf7, roughness: 1 }));
  far.rotation.x = -Math.PI / 2; far.position.set(MAP.w / 2, -0.02, MAP.h / 2);
  scene.add(far);
}

function buildForest(scene, protos) {
  const { forest, border } = makeTrees();
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lists = { tanne_gross: [], tanne_klein: [] };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const add = (x, z, big, s) => {
    e.set(0, rnd() * Math.PI * 2, 0); q.setFromEuler(e);
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.9 + rnd() * 0.2), s));
    lists[big ? 'tanne_gross' : 'tanne_klein'].push(m.clone());
  };
  forest.forEach(([x, z]) => {
    const big = rnd() < 0.6;
    add(x, z, big, 0.75 + rnd() * 0.45);
    colliders.push([x, z, big ? 0.8 : 0.6]);
  });
  border.forEach(([x, z]) => add(x, z, rnd() < 0.8, 1.0 + rnd() * 0.45));

  // In 20×10-m-Felder aufteilen, damit nur Bäume in Kameranähe gezeichnet werden
  const CHUNK = 10;
  for (const name of Object.keys(lists)) {
    const proto = protos[name];
    proto.updateMatrixWorld(true);
    const chunks = new Map();
    const p = new THREE.Vector3();
    for (const mm of lists[name]) {
      p.setFromMatrixPosition(mm);
      const k = Math.floor(p.z / CHUNK) * 100 + Math.floor((p.x + 10) / 20);
      if (!chunks.has(k)) chunks.set(k, []);
      chunks.get(k).push(mm);
    }
    proto.traverse(mesh => {
      if (!mesh.isMesh) return;
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(mesh.matrixWorld);
      for (const list of chunks.values()) {
        const inst = new THREE.InstancedMesh(geo, mesh.material, list.length);
        list.forEach((mm, i) => inst.setMatrixAt(i, mm));
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        scene.add(inst);
      }
    });
  }
}

// --------- Effekte ---------

let _glowTex;
function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c);
  return _glowTex;
}

function addGroundGlow(scene, [x, z], r, color, opacity) {
  const mat = new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z);
  scene.add(m);
  return m;
}

function addWarmLight(scene, [x, y, z], intensity, distance) {
  const l = new THREE.PointLight(0xffb060, intensity, distance, 1.6);
  l.position.set(x, y, z);
  scene.add(l);
}

function addLanternGlow(scene, [x, z]) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd27a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.position.set(x, 2.25, z); s.scale.set(1.6, 1.6, 1);
  scene.add(s);
  const g = addGroundGlow(scene, [x, z], 3, 0xffc066, 0.45);
  const ph = x * 1.3;
  animated.push({ update: (dt, t) => { const f = 0.92 + 0.08 * Math.sin(t * 7 + ph) * Math.sin(t * 3.1 + ph); s.material.opacity = 0.85 * f; g.material.opacity = 0.45 * f; } });
}

export const goldenSpots = [];
export function addGolden(scene, id, [x, z], state = 'on') {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffc23d, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0.04; grp.add(ground);
  const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd45e, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  orb.position.y = 0.9; orb.scale.set(1.1, 1.1, 1); grp.add(orb);
  // aufsteigende Funken
  const N = 14, pos = new Float32Array(N * 3), seeds = [];
  for (let i = 0; i < N; i++) seeds.push([Math.random() * 6.28, 0.3 + Math.random() * 0.6, Math.random()]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTexture(), color: 0xffe08a, size: 0.22, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  grp.add(sparks);
  scene.add(grp);
  // state: 'on' (leuchtet), 'fading' (verglüht gerade), 'off' (unsichtbar)
  const spot = { id, x, z, group: grp, state, fade: 0 };
  goldenSpots.push(spot);
  const ph = x + z;
  animated.push({ update: (dt, t) => {
    if (spot.state === 'off') { grp.visible = false; return; }
    grp.visible = true;
    let k = 1;
    if (spot.state === 'fading') {
      spot.fade = Math.min(1, spot.fade + dt / 1.4);
      k = 1 - spot.fade;
      grp.scale.setScalar(1 + spot.fade * 1.2);
      if (spot.fade >= 1) { spot.state = 'off'; grp.scale.setScalar(1); return; }
    }
    const p = 0.5 + 0.5 * Math.sin(t * 2.2 + ph);
    ground.material.opacity = (0.35 + 0.35 * p) * k;
    orb.material.opacity = (0.55 + 0.45 * p) * k; orb.position.y = 0.85 + 0.12 * Math.sin(t * 1.6 + ph);
    for (let i = 0; i < N; i++) {
      const [a, r, o] = seeds[i]; const k = (t * 0.35 + o) % 1;
      pos[i * 3] = Math.cos(a + t * 0.8) * r * (1 - k * 0.5);
      pos[i * 3 + 1] = 0.1 + k * 1.9;
      pos[i * 3 + 2] = Math.sin(a + t * 0.8) * r * (1 - k * 0.5);
    }
    geo.attributes.position.needsUpdate = true;
    sparks.material.opacity = 0.9 * k;
  } });
  return spot;
}

function addSmoke(scene, obj, box, [fx, fz]) {
  const local = new THREE.Vector3(
    box.min.x + fx * (box.max.x - box.min.x),
    box.max.y * 0.98,
    box.min.z + fz * (box.max.z - box.min.z));
  const N = 10, puffs = [];
  const mat = () => new THREE.SpriteMaterial({ map: glowTexture(), color: 0xdfe3ef, transparent: true, opacity: 0, depthWrite: false });
  for (let i = 0; i < N; i++) { const s = new THREE.Sprite(mat()); scene.add(s); puffs.push({ s, o: i / N }); }
  const world = new THREE.Vector3();
  animated.push({ update: (dt, t) => {
    obj.updateMatrixWorld(); world.copy(local).applyMatrix4(obj.matrixWorld);
    for (const p of puffs) {
      const k = (t * 0.16 + p.o) % 1;
      p.s.position.set(world.x + Math.sin(k * 5 + p.o * 9) * 0.25 + k * 0.8, world.y + k * 3.2, world.z - k * 0.3);
      const sc = 0.5 + k * 1.6; p.s.scale.set(sc, sc, 1);
      p.s.material.opacity = Math.sin(k * Math.PI) * 0.45;
    }
  } });
}

export let snow;
function addSnowfall(scene) {
  const N = 1400, BX = 34, BY = 16, BZ = 40;
  const pos = new Float32Array(N * 3), sp = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = Math.random() * BX; pos[i * 3 + 1] = Math.random() * BY; pos[i * 3 + 2] = Math.random() * BZ; sp[i] = 0.6 + Math.random() * 0.8; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTexture(), color: 0xffffff, size: 0.16, transparent: true, opacity: 0.9, depthWrite: false }));
  pts.frustumCulled = false;
  scene.add(pts);
  snow = { center: new THREE.Vector3() };
  animated.push({ update: (dt, t) => {
    // Flocken bleiben in der Welt; wer aus dem Kasten um die Kamera fällt, taucht gegenüber wieder auf
    const c = snow.center, x0 = c.x - BX / 2, z0 = c.z - BZ / 2;
    const wrap = (v, o, s) => o + (((v - o) % s) + s) % s;
    for (let i = 0; i < N; i++) {
      let y = pos[i * 3 + 1] - sp[i] * dt;
      if (y < 0) y += BY;
      pos[i * 3 + 1] = y;
      pos[i * 3] = wrap(pos[i * 3] + Math.sin(t * 0.7 + i) * 0.15 * dt, x0, BX);
      pos[i * 3 + 2] = wrap(pos[i * 3 + 2], z0, BZ);
    }
    geo.attributes.position.needsUpdate = true;
  } });
}
