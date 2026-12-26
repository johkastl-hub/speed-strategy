// Verzeichnis des Lagers, Teil Waffen. Besitzer: Modul waffen (Ich-Sicht), mitbenutzt von figuren (Gewehr in der Hand).
// Nur Daten, kein three, kein DOM: diese Datei liest auch der Node-Test (test/lager.test.mjs).
//
// Felder einer Waffe (art 'waffe'):
//   kennung     eindeutiger Name: lager.klone('waffe.gewehr')
//   paket       'start' = wird vor dem Menü geladen, 'vorrat' = liegt nur bereit
//   datei       GLB mit Netz und Farbtextur (Pfad ab dem Spielordner)
//   laenge      Länge der längsten Seite in Metern. Das Lager skaliert darauf und legt die Mitte der Hülle in den Ursprung.
//   drehung     [x, y, z] in Bogenmaß, dreht die Mündung nach vorn (-Z). Jeder Erzeuger liefert anders ausgerichtet.
//   muendung    Ort der Mündung im fertigen Modell (Mitte im Ursprung, -Z vorn), in Metern. Zahl aus dem Verzeichnis,
//               nie aus dem Netz gelesen, damit die Rechnung auch ohne Bild stimmt.
//   griff       Ort des Griffs im fertigen Modell (für die Hand der Figur und die Arme der Ich-Sicht)
//   eigenlicht  Anteil der Farbtextur, der von selbst leuchtet (Materialrezept der Probe)
//   dreiecke    Sollwert, der Test vergleicht ihn mit der Datei
//   fassungen   Sparfassungen, die das Lager beim Laden rechnet: { name: { dreiecke, fehler } }
//               ichsicht = Waffe vor der Kamera, hand = Gewehr eines nahen Gegners, fern = Gewehr eines fernen Gegners
//   lizenz, quelle  Pflicht, ausführlich in assets/QUELLEN.md (Teil 3)
//
// muendung und griff von waffe.gewehr sind am Bildschirmfoto der Seitenansicht gemessen (Mitte der Mündung, Mitte des
// Pistolengriffs). Die Ich-Sicht rechnet damit: src/waffen/posen.js, GEWEHR_ORT plus muendung ergibt die Mündung der Haltung.
// Bei den beiden Vergleichsgewehren sind beide Werte geschätzt (halbe Länge nach vorn).
//
// Pistole, Streublaster (im Spiel die Schrotflinte) und Messer kamen am 26.12.2026 dazu. Ihre Werte sind an Scheiben
// des Netzes gemessen (Hülle je Zentimeter entlang der Längsachse). Wo sie im Waffenraum der Ich-Sicht sitzen, steht
// in src/waffen/posen.js unter LAGER_WAFFEN. Beim Messer ist muendung die Spitze der Klinge.

const HIGGSFIELD = 'Erzeugt am 25.12.2026 bei Higgsfield aus eigener Vorlage. Vor einer Veröffentlichung die Nutzungsbedingungen von Higgsfield und des Erzeugers prüfen.';
const HIGGSFIELD_2612 = HIGGSFIELD.replace('25.12.2026', '26.12.2026');
/** Waffen, die nur der Spieler trägt: allein die Sparfassung der Ich-Sicht. */
const SPAR_ICH = { ichsicht: { dreiecke: 15000, fehler: 0.05 } };
const SPAR = { ichsicht: { dreiecke: 15000, fehler: 0.05 }, hand: { dreiecke: 12000, fehler: 0.05 }, fern: { dreiecke: 2500, fehler: 0.5 } };

export const WAFFEN = [
  {
    kennung: 'waffe.gewehr', art: 'waffe', paket: 'start', titel: 'Sturmgewehr (Rodin), die Vorgabe',
    datei: 'assets/modelle/gewehr_rodin.glb',
    laenge: 0.74, drehung: [0, Math.PI, 0], muendung: [0, 0.053, -0.37], griff: [0, -0.07, 0.235], eigenlicht: 0.14,
    dreiecke: 50000, fassungen: SPAR,
    lizenz: HIGGSFIELD,
    quelle: 'Higgsfield, Hyper3D Rodin 2.5 Bild zu 3D, Vorlage gewehr_vorlage.png',
  },
  {
    kennung: 'waffe.pistole', art: 'waffe', paket: 'start', titel: 'Pistole (Rodin)',
    datei: 'assets/modelle/pistole_rodin.glb',
    laenge: 0.29, drehung: [0, Math.PI, 0], muendung: [0, 0.048, -0.145], griff: [0, -0.05, 0.095], eigenlicht: 0.14,
    dreiecke: 50000, fassungen: SPAR_ICH,
    lizenz: HIGGSFIELD_2612,
    quelle: 'Higgsfield, Hyper3D Rodin 2.5 Bild zu 3D, Vorlage pistole_vorlage.png',
  },
  {
    kennung: 'waffe.schrotflinte', art: 'waffe', paket: 'start', titel: 'Streublaster (Rodin), im Spiel die Schrotflinte',
    datei: 'assets/modelle/schrotflinte_rodin.glb',
    laenge: 0.55, drehung: [0, Math.PI, 0], muendung: [0, 0.055, -0.275], griff: [0, -0.085, 0.156], eigenlicht: 0.14,
    dreiecke: 50000, fassungen: SPAR_ICH,
    lizenz: HIGGSFIELD_2612,
    quelle: 'Higgsfield, Hyper3D Rodin 2.5 Bild zu 3D, Vorlage schrotflinte_vorlage.png',
  },
  {
    kennung: 'waffe.messer', art: 'waffe', paket: 'start', titel: 'Messer (Rodin)',
    datei: 'assets/modelle/messer_rodin.glb',
    laenge: 0.40, drehung: [-Math.PI / 2, 0, 0], muendung: [0, 0, -0.20], griff: [0, 0, 0.15], eigenlicht: 0.14,
    dreiecke: 50000, fassungen: SPAR_ICH,
    lizenz: HIGGSFIELD_2612,
    quelle: 'Higgsfield, Hyper3D Rodin 2.5 Bild zu 3D, Vorlage messer_vorlage.png',
  },
  {
    kennung: 'waffe.gewehr_meshy', art: 'waffe', paket: 'vorrat', titel: 'Sturmgewehr (Meshy), Vergleich',
    datei: 'assets/modelle/gewehr_meshy.glb',
    laenge: 0.74, drehung: [0, -Math.PI / 2, 0], muendung: [0, 0.02, -0.37], griff: [0, -0.07, 0.12], eigenlicht: 0.14,
    dreiecke: 30000, fassungen: SPAR,
    lizenz: HIGGSFIELD,
    quelle: 'Higgsfield, Meshy 7 Bild zu 3D, Vorlage gewehr_vorlage.png',
  },
  {
    kennung: 'waffe.gewehr_tripo', art: 'waffe', paket: 'vorrat', titel: 'Sturmgewehr (Tripo), nur Vergleich',
    datei: 'assets/modelle/gewehr_tripo.glb',
    laenge: 0.74, drehung: [0, Math.PI, 0], muendung: [0, 0.02, -0.37], griff: [0, -0.07, 0.12], eigenlicht: 0.14,
    dreiecke: 27440, fassungen: SPAR,
    lizenz: HIGGSFIELD + ' Die Rechtelage bei Tripo ist ungeklärt: nicht ins fertige Spiel.',
    quelle: 'Higgsfield, Tripo H3.1 Bild zu 3D, Vorlage gewehr_vorlage.png',
  },
];
