// Inhalte der goldenen Stellen. PLATZHALTER – werden später durch die echten Insider ersetzt
// und mit dem Passwort verschlüsselt (dann steht hier nichts Persönliches mehr im Klartext).
//
//   title  – Überschrift der Karte
//   find   – was Chaska an der Stelle findet (Wort für die Überschriftzeile)
//   text   – der eigentliche Text (Absätze mit \n\n trennen)
//   img    – optional: Pfad zu einem Foto, z. B. 'assets/fotos/g1.jpg'

export const CONTENT = {
  G1: { find: 'einen Brief an der Hüttentür', title: 'Platzhalter 1 · Die Hütte',
        text: 'Hier kommt die erste Erinnerung hin.\n\nZum Beispiel: wo alles angefangen hat.' },
  G2: { find: 'etwas beim Schneemann', title: 'Platzhalter 2 · Der Schneemann',
        text: 'Hier kommt die zweite Erinnerung hin.' },
  G3: { find: 'etwas auf dem Eis', title: 'Platzhalter 3 · Das Eis',
        text: 'Hier kommt die dritte Erinnerung hin.' },
  G4: { find: 'etwas auf der Lichtung', title: 'Platzhalter 4 · Die Lichtung',
        text: 'Hier kommt die vierte Erinnerung hin.' },
  G5: { find: 'etwas im hohlen Baum', title: 'Platzhalter 5 · Der hohle Baum',
        text: 'Hier kommt die fünfte Erinnerung hin.' },
  G6: { find: 'etwas am Marktstand', title: 'Platzhalter 6 · Der Markt',
        text: 'Hier kommt die sechste Erinnerung hin.' },
  G7: { find: 'eine Tasse im Café Tatti', title: 'Platzhalter 7 · Café Tatti',
        text: 'Hier kommt die siebte Erinnerung hin.' },
  FINALE: { find: 'den großen Weihnachtsbaum', title: 'Frohe Weihnachten',
        text: 'Platzhalter für die Schlussbotschaft.' },
};

export const ALL_DONE_HINT = 'Du hast alle Erinnerungen gefunden!\nGeh zum großen Weihnachtsbaum im Dorf.';
