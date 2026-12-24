// Inhalte der Geschenke mit Erinnerungskarte. PLATZHALTER – werden später durch die echten Insider ersetzt
// und mit dem Passwort verschlüsselt (dann steht hier nichts Persönliches mehr im Klartext).
//
//   title  – Überschrift der Karte
//   text   – der eigentliche Text (Absätze mit \n\n trennen)
//   img    – optional: Pfad zu einem Foto, z. B. 'assets/fotos/g1.jpg'

export const CONTENT = {
  // G1 und G3 sind Filme (siehe FILMS in ueberraschung.js)
  G2: { title: 'Platzhalter 2 · Der Schneemann',
        text: 'Hier kommt die zweite Erinnerung hin.' },
  // G4: erst die Bildergeschichte (geschichte.js), dann das Sternbild zum Selberzeichnen (sternbild.js)
  G4: { geschichte: [
          'In einer klaren Winternacht blieb Chaska plötzlich stehen.',
          'Sie breitete die Arme aus und ließ sich einfach fallen.',
          'Der Schnee war weich, und die Welt wurde ganz still.',
          'Nur die Sterne waren noch wach.',
        ],
        aufgabe: 'Dein Name steht in den Sternen.\nMal ihn mit dem Finger an den Himmel.',
        titel: 'Du bist der hellste Stern am Himmel.',
        text: '',
        knopf: 'Weiter ✦' },
  G5: { title: 'Platzhalter 5 · Der hohle Baum',
        text: 'Hier kommt die fünfte Erinnerung hin.' },
  G6: { title: 'Platzhalter 6 · Der Markt',
        text: 'Hier kommt die sechste Erinnerung hin.' },
  FINALE: { title: 'Frohe Weihnachten',
        text: 'Platzhalter für die Schlussbotschaft.' },
};

export const ALL_DONE_HINT = 'Du hast alle Geschenke gefunden!\nUnter dem großen Weihnachtsbaum im Dorf wartet noch eins.';
