// Inhalte der Geschenke mit Erinnerungskarte. PLATZHALTER – werden später durch die echten Insider ersetzt
// und mit dem Passwort verschlüsselt (dann steht hier nichts Persönliches mehr im Klartext).
//
//   title  – Überschrift der Karte
//   text   – der eigentliche Text (Absätze mit \n\n trennen)
//   img    – optional: Pfad zu einem Foto, z. B. 'assets/fotos/g1.jpg'

// Chaska erzählt nach dem Kameraflug, worum es geht (begruessung.js). macht: Bewegung dazu
export const START = [
  { text: 'Huch, wo bin ich denn hier gelandet? Überall Schnee … das ist ja ein richtiges Winterwunderland!', macht: 'shrug' },
  { text: 'Und da liegt ein Geschenk! Mit Zettel: „Für Chaska. Im ganzen Wunderland sind neun Geschenke versteckt. Finde sie alle!“', macht: 'hop' },
  { text: 'Neun Stück, alle für mich? Dann muss ich manchmal auch vom Weg abkommen, sonst finde ich nicht alle.' },
  { text: 'Bin ich nah genug an einem Geschenk dran, geht es von selbst auf.' },
  { text: 'Schieb unten den goldenen Knopf, dann laufe ich los!' },
];

export const CONTENT = {
  // G1 und G3 sind Filme (siehe FILMS in ueberraschung.js)
  // G2: Der Schneemann ist in geheimer Mission da und liest fremde Fragen vor (schneemann.js).
  // Falsche Antworten dürfen wiederholt werden
  G2: {
    hallo: [
      'Psst! Bist du Chaska? Locken, Brille, roter Lippenstift … ja, passt.',
      'Ich bin in geheimer Mission hier. Wer mich schickt, darf ich nicht verraten.',
      'Nur so viel: Ich soll testen, wie gut du eine gewisse Person kennst.',
    ],
    fragen: [
      { frage: 'Frage eins. Ich lese nur vor: „Was ist meine Lieblingsfrisur an dir?“', antworten: [
        { text: 'Glatze', sagt: 'Die trage schon ich. Unterm Hut.' },
        { text: 'Die Gebimmselfrisur', sagt: 'Richtig! Das steht hier sogar dreimal unterstrichen.', richtig: true },
        { text: 'Vom Winde verweht', sagt: 'Schön dramatisch. Steht hier aber nicht.' },
      ] },
      { frage: 'Frage zwei: „Wo verbringe ich sehr viel Zeit?“', antworten: [
        { text: 'Im Fitnessstudio', sagt: 'Hihihi! Entschuldigung. Ich muss ernst bleiben.' },
        { text: 'Beim Aufräumen', sagt: 'Davon steht hier nichts. Wirklich gar nichts.' },
        { text: 'Auf dem Klo', sagt: 'Richtig. Ich fürchte, dort ist auch dieser Zettel entstanden.', richtig: true },
      ] },
      { frage: 'Jetzt wird es ernst. „Wer ist mein Lieblingsmensch?“', antworten: [
        { text: 'Der Paketbote', sagt: 'Knapp. Aber der klingelt nur und geht wieder.' },
        { text: 'Ich', sagt: 'Ja. Du. Mit riesigem Abstand.', richtig: true },
        { text: 'Der Schneemann', sagt: 'Ich bin gerührt. Aber ich bin kein Mensch.' },
      ] },
    ],
    schluss: 'Mission erfüllt. Und falls jemand fragt: Ich war nie hier.',
  },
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
  // G5: Rätsel im dunklen Baum, der Finger ist die Laterne (baum.js). Die Buchstaben im Herz stehen im Bild baum_herz.jpg
  G5: { anrede: 'Liebe Chaska,',
        raetsel: 'Ich schlage, doch ich tu nicht weh.\nIch schmelze, doch ich bin kein Schnee.\nIch bin verschenkt seit langer Zeit.\nNun leuchte, ich bin nicht mehr weit.',
        los: 'Laterne an',
        funde: {
          eichhoernchen: 'Psst! Es träumt gerade von Nüssen.',
          socke: 'Hier ist sie also! Die zweite Socke.',
          augen: 'Äh … besetzt!',
          herz: 'Nanu? Das war doch eben noch nicht da …',
        },
        titel: 'Mein Herz hast du längst gefunden.',
        knopf: 'Weiter ✦' },
  // G6: drei Rubbellose (markt.js), in der Reihenfolge, in der sie rubbelt – egal, welches Los sie nimmt
  G6: { aufgabe: 'Drei Lose liegen auf dem Tresen.\nRubbel sie mit dem Finger frei.',
        lose: [
          { art: 'Gutschein', text: 'Frühstück im Bett' },
          { art: 'Niete!', text: 'Trostpreis: ein Kuss. Sofort einlösbar.', niete: true },
          { art: 'Gutschein', text: 'Ein Abend, an dem du den Film aussuchst, ohne Diskussion' },
        ],
        titel: 'Einzulösen bei deinem Lieblingsmenschen.',
        knopf: 'Weiter ✦' },
  FINALE: { title: 'Frohe Weihnachten',
        text: 'Platzhalter für die Schlussbotschaft.' },
};

export const ALL_DONE_HINT = 'Du hast alle Geschenke gefunden!\nUnter dem großen Weihnachtsbaum im Dorf wartet noch eins.';
