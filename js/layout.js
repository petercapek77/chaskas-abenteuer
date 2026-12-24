// Weltkoordinaten in Metern: x 0–60 (West → Ost), z 0–160 (Nord → Süd).
// Entspricht tools/grundriss.html (dort y = hier z).

export const MAP = { w: 60, h: 160 };

export const L = {
  start: [18.8, 148.6],
  hut: [16, 141], woodpile: [12.4, 144.2], snowman: [23.2, 142.6],
  bridge: [24, 116],
  creek: [[-6, 120], [0, 119], [10, 117], [20, 116], [30, 117], [40, 114], [50, 116], [60, 113], [66, 112]],
  ice: [[38, 111], [58, 110], [58, 118], [38, 119]],
  path: [[18.8, 148.6], [20.5, 143.5], [24, 138], [25, 130], [24, 116], [33, 100], [22, 82], [31, 62], [30, 48], [30, 20]],
  lanterns: [[28, 104], [19, 86], [34, 68], [26, 52], [32.8, 28.5]],
  rocks: [[10, 94], [49, 74], [7, 64]],
  clearing: [46, 90], hollowTree: [11, 77],
  cafe: [25, 35], cafeTables: [[28.5, 38.7], [28.5, 31.6]],
  market: [34.8, 37], houses: [[35.2, 22], [24.8, 20], [35.2, 47]],
  bigTree: [30, 12], plaza: [30, 15],
// Geschenke: G1–G6 mit Erinnerungskarte, u1–u6 mit Foto (verschlüsselt)
  gifts: {
    G1: [42, 135], G2: [22.2, 140.8], G3: [50, 114], G4: [46, 90], G5: [12.6, 78.6], G6: [32.4, 40.2],
    u1: [15.5, 54.5],       // im Wald vor dem Dorf, abseits vom Weg
    u5: [39.0, 17.5],   // hinter dem Haus am Dorfplatz
    u6: [30.6, 33.0],   // direkt vor dem Café Tatti (Foto: Warten auf den Kaffee)
  },
  coffee: [28.9, 35.2],   // vor der Tür von Tatti
};

// Wald: gleiche Verteilung wie im Grundriss (deterministisch)
export function makeTrees() {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const nearPath = (x, y, d) => {
    for (let i = 0; i < L.path.length - 1; i++) {
      const [ax, ay] = L.path[i], [bx, by] = L.path[i + 1];
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      if (Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))) < d) return true;
    }
    return false;
  };
  const free = [[L.clearing, 6], [L.hollowTree, 2.5], ...L.rocks.map(r => [r, 2.5])];
  const forest = [];
  for (let i = 0; i < 260; i++) {
    const x = rnd() * 60, y = 56 + rnd() * 52;
    if (nearPath(x, y, 4.5)) continue;
    if (free.some(([[fx, fy], r]) => Math.hypot(x - fx, y - fy) < r)) continue;
    if (forest.some(([tx, ty]) => Math.hypot(x - tx, y - ty) < 3.2)) continue;
    forest.push([x, y]);
  }
  const border = [];
  for (let y = 2; y < 160; y += 4) { border.push([1.2, y]); border.push([58.8, y]); }
  for (let x = 5; x < 56; x += 4) border.push([x, 1.2]);
  // zweite, äußere Reihe für einen dichten Waldrand
  for (let y = 0; y < 164; y += 5) { border.push([-2.5, y + 2]); border.push([62.5, y + 2]); }
  for (let x = -2; x < 64; x += 5) { border.push([x, -2.5]); border.push([x + 2, 163]); }
  // Dorfränder: lockere Tannen links und rechts der Häuser
  for (let i = 0; i < 90; i++) {
    const x = rnd() < 0.5 ? 3 + rnd() * 16 : 41 + rnd() * 16, y = 5 + rnd() * 48;
    if (forest.concat(border).some(([tx, ty]) => Math.hypot(x - tx, y - ty) < 3.4)) continue;
    forest.push([x, y]); // mit Kollision
  }
  // ein paar Tannen rund um die Hütte
  forest.push([9, 141], [27.5, 146.5], [29, 136], [10, 130.5], [26, 154], [8.5, 150], [12.5, 153.5]);
  const extra = [[4, 125], [52, 128], [55, 140], [5, 152], [50, 155], [56, 150], [14, 157], [34, 158]];
  return { forest, border: border.concat(extra) };
}

// Brücke: Lauffläche als glatte Kurve (Abstand von der Mitte in Metern → Höhe), an den Planken des Modells gemessen.
// Das Modell steckt BRIDGE_SINK tief im Schnee, damit vor der ersten Planke keine hohe Stufe ist.
export const BRIDGE_SINK = 0.22;
const DECK = [[0, 0.8], [0.8, 0.77], [1.4, 0.7], [2, 0.54], [2.4, 0.44], [2.8, 0.37]];
const DECK_END = 2.75, RAMP = 0.45;             // danach läuft die Höhe sanft auf den Boden aus
const deck = d => {
  let i = 0; while (i < DECK.length - 2 && d > DECK[i + 1][0]) i++;
  const [a, b] = [DECK[i], DECK[i + 1]], t = (d - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * t - BRIDGE_SINK;
};
// Über 0,3 m gemittelt, damit die Kurve keine Knicke hat
const smoothDeck = d => (deck(Math.abs(d - 0.15)) + deck(Math.min(2.8, d)) * 2 + deck(Math.min(2.8, d + 0.15))) / 4;
export function bridgeHeight(x, z) {
  const d = Math.abs(z - L.bridge[1]);
  if (Math.abs(x - L.bridge[0]) > 1.45 || d >= DECK_END + RAMP) return 0;
  if (d <= DECK_END) return smoothDeck(d);
  const k = 1 - (d - DECK_END) / RAMP;
  return smoothDeck(DECK_END) * k * k * (3 - 2 * k);
}

// z-Lage des Bachs an Position x (lineare Interpolation)
export function creekZ(x) {
  const c = L.creek;
  for (let i = 0; i < c.length - 1; i++) {
    if (x >= c[i][0] && x <= c[i + 1][0]) {
      const t = (x - c[i][0]) / (c[i + 1][0] - c[i][0]);
      return c[i][1] + t * (c[i + 1][1] - c[i][1]);
    }
  }
  return c[c.length - 1][1];
}

export function inIce(x, z) {
  return x > 38 && x < 58.5 && Math.abs(z - creekZ(x)) < 2.4;
}
