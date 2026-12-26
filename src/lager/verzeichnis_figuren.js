// Verzeichnis des Lagers, Teil Figuren. Besitzer: Modul gegner (src/figuren, src/gegner).
// Nur Daten, kein three, kein DOM: diese Datei liest auch der Node-Test (test/lager.test.mjs).
//
// Felder einer Figur (art 'figur'):
//   kennung     eindeutiger Name: lager.klone('figur.stuermer')
//   paket       'start' = wird vor dem Menü geladen, 'vorrat' = liegt nur bereit
//   datei       GLB mit Netz, Skelett und Farbtextur (Pfad ab dem Spielordner)
//   hoehe       Zielhöhe in Metern. Das Lager skaliert das Modell darauf und stellt die Füße auf y = 0.
//   drehung     [x, y, z] in Bogenmaß, dreht das Modell in die Spielrichtung (Blick nach -Z). glTF blickt nach +Z.
//   eigenlicht  Anteil der Farbtextur, der von selbst leuchtet (Materialrezept der Probe, siehe aufLambert)
//   dreiecke, knochen   Sollwerte, der Test vergleicht sie mit der Datei
//   handknochen Name des Knochens, an den die Waffe gehängt wird
//   fassungen   Sparfassungen, die das Lager beim Laden rechnet: { name: { dreiecke, fehler } }
//   clips       Bewegungen: name = Name im Spiel, quelle = Name des Clips in der Datei,
//               datei = eigene Datei (fehlt die Angabe, steht der Clip in der Hauptdatei),
//               einmal = läuft einmal und bleibt stehen, amOrt = Wurzel wird in der Ebene festgehalten
//   zustaende   Vorschlag, welcher Clip zu welchem Zustand von erzeugeFigur gehört
//   lizenz, quelle  Pflicht, ausführlich in assets/QUELLEN.md (Teil 3)
//
// Die zehn Bewegungen liegen seit dem Zusammenführen in EINER Datei (assets/modelle/stuermer.glb, gebaut von
// werkzeug/fuege_figur.mjs aus den zehn Einzeldateien in assets/modelle/stuermer_bewegt, die liegen bleiben).
// Die Clips heißen in der Datei wie im Spiel. Zusatzfelder der Clips (gemessen mit werkzeug/vermiss_figur.mjs):
//   tempo       Schrittgeschwindigkeit der Bewegung in m/s bei 1,85 m Körperhöhe. Die Figur spielt den Clip so schnell
//               ab, dass sie zum echten Tempo passt (sonst rutschen die Füße). Bei rennen_schiessen stammt der Wert
//               aus dem Weg der Hüfte in der Datei (1,58 m in 0,667 s), weil diese Bewegung dort nicht am Ort läuft.
//   dauer       Länge in Sekunden (nur zur Auskunft, auch für Node: die Sterbedauer der Gegner richtet sich danach)

const ORDNER = 'assets/modelle/';
const EINZELN = ORDNER + 'stuermer_bewegt/';
const HIGGSFIELD = 'Erzeugt am 25.12.2026 bei Higgsfield aus eigener Vorlage. Vor einer Veröffentlichung die Nutzungsbedingungen von Higgsfield und Meshy prüfen.';

export const FIGUREN = [
  {
    kennung: 'figur.stuermer', art: 'figur', paket: 'start', titel: 'Stürmer mit Skelett und zehn Bewegungen',
    datei: ORDNER + 'stuermer.glb',
    hoehe: 1.85, drehung: [0, Math.PI, 0], eigenlicht: 0.22,
    dreiecke: 15000, knochen: 24, handknochen: 'RightHand',
    fassungen: { fern: { dreiecke: 5000, fehler: 0.05 } },
    clips: [
      { name: 'stehen', quelle: 'stehen', einmal: false, amOrt: true, dauer: 4.0, tempo: 0 },
      { name: 'kampfhaltung', quelle: 'kampfhaltung', einmal: false, amOrt: true, dauer: 1.67, tempo: 0 },
      { name: 'stuermen', quelle: 'stuermen', einmal: false, amOrt: true, dauer: 0.5, tempo: 6.13 },
      { name: 'vor_schiessen', quelle: 'vor_schiessen', einmal: false, amOrt: true, dauer: 3.27, tempo: 0.31 },
      { name: 'zurueck_schiessen', quelle: 'zurueck_schiessen', einmal: false, amOrt: true, dauer: 1.27, tempo: 0.71 },
      { name: 'seitwaerts', quelle: 'seitwaerts', einmal: false, amOrt: true, dauer: 1.2, tempo: 0.96 },
      { name: 'rennen_schiessen', quelle: 'rennen_schiessen', einmal: false, amOrt: true, dauer: 0.67, tempo: 2.37 },
      { name: 'treffer', quelle: 'treffer', einmal: true, amOrt: false, dauer: 3.0, tempo: 0 },
      { name: 'sturz_hinten', quelle: 'sturz_hinten', einmal: true, amOrt: false, dauer: 3.5, tempo: 0 },
      { name: 'sturz_vorn', quelle: 'sturz_vorn', einmal: true, amOrt: false, dauer: 2.17, tempo: 0 },
    ],
    zustaende: { stehen: 'kampfhaltung', laufen: 'stuermen', schiessen: 'vor_schiessen', treffer: 'treffer', tot: 'sturz_hinten' },
    lizenz: HIGGSFIELD,
    quelle: 'Higgsfield, Meshy Multi Animation (Skelett meshyrig ohne Finger) auf stuermer_meshy.glb, Vorlage stuermer_vorlage.png. Zusammengeführt aus stuermer_bewegt/*.glb mit werkzeug/fuege_figur.mjs',
  },
  {
    // Die zehn Ausgangsdateien, aus denen stuermer.glb gebaut ist. Sie bleiben liegen und stehen hier, damit ihre
    // Herkunft im Verzeichnis nachlesbar bleibt und der Lagertest sie weiter gegen das Skelett prüft. Das Spiel
    // benutzt diesen Eintrag nicht.
    kennung: 'figur.stuermer_einzeln', art: 'figur', paket: 'vorrat', titel: 'Stürmer, die zehn Bewegungen als Einzeldateien (Ausgangsdateien)',
    datei: EINZELN + 'stehen.glb',
    hoehe: 1.85, drehung: [0, Math.PI, 0], eigenlicht: 0.22,
    dreiecke: 15000, knochen: 24, handknochen: 'RightHand',
    clips: [
      { name: 'stehen', quelle: 'Armature|Idle|baselayer', einmal: false, amOrt: true },
      { name: 'kampfhaltung', datei: EINZELN + 'kampfhaltung.glb', quelle: 'Armature|Combat_Stance|baselayer', einmal: false, amOrt: true },
      { name: 'stuermen', datei: EINZELN + 'stuermen.glb', quelle: 'Armature|Rifle_Charge_inplace|baselayer', einmal: false, amOrt: true },
      { name: 'vor_schiessen', datei: EINZELN + 'vor_schiessen.glb', quelle: 'Armature|Walk_Forward_While_Shooting_inplace|baselayer', einmal: false, amOrt: true },
      { name: 'zurueck_schiessen', datei: EINZELN + 'zurueck_schiessen.glb', quelle: 'Armature|Walk_Backward_While_Shooting_inplace|baselayer', einmal: false, amOrt: true },
      { name: 'seitwaerts', datei: EINZELN + 'seitwaerts.glb', quelle: 'Armature|Walk_Left_with_Gun_inplace|baselayer', einmal: false, amOrt: true },
      { name: 'rennen_schiessen', datei: EINZELN + 'rennen_schiessen.glb', quelle: 'Armature|Run_and_Shoot|baselayer', einmal: false, amOrt: true },
      { name: 'treffer', datei: EINZELN + 'treffer.glb', quelle: 'Armature|Gunshot_Reaction|baselayer', einmal: true, amOrt: false },
      { name: 'sturz_hinten', datei: EINZELN + 'sturz_hinten.glb', quelle: 'Armature|Shot_and_Fall_Backward|baselayer', einmal: true, amOrt: false },
      { name: 'sturz_vorn', datei: EINZELN + 'sturz_vorn.glb', quelle: 'Armature|Shot_and_Fall_Forward|baselayer', einmal: true, amOrt: false },
    ],
    zustaende: { stehen: 'kampfhaltung', laufen: 'stuermen', schiessen: 'vor_schiessen', treffer: 'treffer', tot: 'sturz_hinten' },
    lizenz: HIGGSFIELD,
    quelle: 'Higgsfield, Meshy Multi Animation (Skelett meshyrig ohne Finger) auf stuermer_meshy.glb, Vorlage stuermer_vorlage.png',
  },
  {
    kennung: 'figur.stuermer_starr', art: 'modell', paket: 'vorrat', titel: 'Stürmer in A-Pose ohne Skelett (Ausgangsmodell)',
    datei: 'assets/modelle/stuermer_meshy.glb',
    hoehe: 1.85, drehung: [0, Math.PI, 0], eigenlicht: 0.22, dreiecke: 15000, knochen: 0,
    lizenz: HIGGSFIELD,
    quelle: 'Higgsfield, Meshy 7 Bild zu 3D, Vorlage stuermer_vorlage.png',
  },
];
