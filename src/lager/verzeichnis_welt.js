// Verzeichnis des Lagers, Teil Welt: Textursätze, Abziehbilder, Himmel, Requisiten und die benutzten Bausatzteile.
// Besitzer: Modul welt (Arena und Parcours). Nur Daten, kein three, kein DOM: diese Datei liest auch der Node-Test.
//
// Felder je Eintrag:
//   kennung       eindeutiger Name, über den Module die Datei holen: lager.hole('textur.asphalt_glatt')
//   art           'textursatz' | 'abziehbild' | 'himmel' | 'hdr' | 'requisit'
//   paket         'start' = wird vor dem Menü geladen. 'vorrat' = liegt bereit, wird aber nicht geladen.
//                 Was die Welt benutzt, MUSS auf 'start' stehen: welt.lade(name) läuft synchron und kann nicht warten.
//   karten        Dateien je Karte (farbe, normal, rauheit), Pfade ab dem Spielordner
//   lade          welche Karten wirklich geladen werden (Vorgabe nur die Farbkarte)
//   kante         Kantenlänge einer Kachel in Metern [Breite, Höhe]. Das Lager setzt texture.repeat = 1 / kante,
//                 die Geometrie trägt ihre UV-Koordinaten also in METERN.
//   wiederholung  true = kachelt (RepeatWrapping), false = einmalig (ClampToEdgeWrapping)
//   masse         Requisiten: Breite, Höhe, Tiefe des GANZEN Stücks in Metern (am geladenen Modell gemessen, lager.hole(k).masse)
//   teile         Requisiten aus mehreren Dingen: Knotennamen je Ding, zum Ausblenden in der eigenen Kopie (getObjectByName)
//   lizenz, quelle  Pflicht. Dieselbe Angabe steht ausführlich in assets/QUELLEN.md.

const CC0 = 'CC0 1.0 (gemeinfrei, keine Namensnennung nötig)';

export const WELT = [
  // ---- Kachelbare Textursätze (ambientCG, je 1024 Pixel) ----
  { kennung: 'textur.asphalt_glatt', art: 'textursatz', paket: 'start', titel: 'Asphalt, glatt', karten: { farbe: 'assets/texturen/asphalt_glatt_farbe.jpg', normal: 'assets/texturen/asphalt_glatt_normal.jpg' }, lade: ['farbe'], kante: [3, 3], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Road012A, https://ambientcg.com/a/Road012A' },
  { kennung: 'textur.asphalt_nass', art: 'textursatz', paket: 'vorrat', titel: 'Asphalt, nass', karten: { farbe: 'assets/texturen/asphalt_nass_farbe.jpg', normal: 'assets/texturen/asphalt_nass_normal.jpg', rauheit: 'assets/texturen/asphalt_nass_rauheit.jpg' }, lade: ['farbe'], kante: [3, 3], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Asphalt025C, https://ambientcg.com/a/Asphalt025C' },
  { kennung: 'textur.beton_glatt', art: 'textursatz', paket: 'start', titel: 'Beton, glatt', karten: { farbe: 'assets/texturen/beton_glatt_farbe.jpg', normal: 'assets/texturen/beton_glatt_normal.jpg' }, lade: ['farbe'], kante: [2.5, 2.5], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Concrete030, https://ambientcg.com/a/Concrete030' },
  { kennung: 'textur.beton_platten', art: 'textursatz', paket: 'start', titel: 'Beton mit Fugen', karten: { farbe: 'assets/texturen/beton_platten_farbe.jpg', normal: 'assets/texturen/beton_platten_normal.jpg' }, lade: ['farbe'], kante: [3, 3], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Concrete031, https://ambientcg.com/a/Concrete031' },
  { kennung: 'textur.putz_hell', art: 'textursatz', paket: 'start', titel: 'Putz, hell', karten: { farbe: 'assets/texturen/putz_hell_farbe.jpg', normal: 'assets/texturen/putz_hell_normal.jpg' }, lade: ['farbe'], kante: [2, 2], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Plaster001, https://ambientcg.com/a/Plaster001' },
  { kennung: 'textur.ziegel_rot', art: 'textursatz', paket: 'start', titel: 'Ziegel, rot', karten: { farbe: 'assets/texturen/ziegel_rot_farbe.jpg', normal: 'assets/texturen/ziegel_rot_normal.jpg' }, lade: ['farbe'], kante: [2.6, 1.3], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Bricks086, https://ambientcg.com/a/Bricks086' },
  { kennung: 'textur.ziegel_grau', art: 'textursatz', paket: 'start', titel: 'Ziegel, grau', karten: { farbe: 'assets/texturen/ziegel_grau_farbe.jpg', normal: 'assets/texturen/ziegel_grau_normal.jpg' }, lade: ['farbe'], kante: [2.1, 2.1], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Bricks061, https://ambientcg.com/a/Bricks061' },
  { kennung: 'textur.metall_lack_orange', art: 'textursatz', paket: 'start', titel: 'Metall, orange lackiert', karten: { farbe: 'assets/texturen/metall_lack_orange_farbe.jpg', normal: 'assets/texturen/metall_lack_orange_normal.jpg' }, lade: ['farbe'], kante: [1.5, 1.5], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, PaintedMetal001, https://ambientcg.com/a/PaintedMetal001' },
  { kennung: 'textur.wellblech_lack', art: 'textursatz', paket: 'start', titel: 'Wellblech, hell', karten: { farbe: 'assets/texturen/wellblech_lack_farbe.jpg', normal: 'assets/texturen/wellblech_lack_normal.jpg' }, lade: ['farbe'], kante: [2, 2], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, CorrugatedSteel007A, https://ambientcg.com/a/CorrugatedSteel007A' },
  { kennung: 'textur.metall_gebuerstet', art: 'textursatz', paket: 'vorrat', titel: 'Metall, gebürstet', karten: { farbe: 'assets/texturen/metall_gebuerstet_farbe.jpg', normal: 'assets/texturen/metall_gebuerstet_normal.jpg', rauheit: 'assets/texturen/metall_gebuerstet_rauheit.jpg' }, lade: ['farbe'], kante: [1, 1], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Metal009, https://ambientcg.com/a/Metal009' },
  { kennung: 'textur.metall_platten', art: 'textursatz', paket: 'start', titel: 'Metallplatten, genietet', karten: { farbe: 'assets/texturen/metall_platten_farbe.jpg', normal: 'assets/texturen/metall_platten_normal.jpg' }, lade: ['farbe'], kante: [2, 2], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, MetalPlates001, https://ambientcg.com/a/MetalPlates001' },
  { kennung: 'textur.riffelblech', art: 'textursatz', paket: 'start', titel: 'Riffelblech, dunkel', karten: { farbe: 'assets/texturen/riffelblech_farbe.jpg', normal: 'assets/texturen/riffelblech_normal.jpg' }, lade: ['farbe'], kante: [1, 1], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, DiamondPlate008A, https://ambientcg.com/a/DiamondPlate008A' },
  { kennung: 'textur.scifi_paneel', art: 'textursatz', paket: 'vorrat', titel: 'Technikpaneel, blau', karten: { farbe: 'assets/texturen/scifi_paneel_farbe.jpg', normal: 'assets/texturen/scifi_paneel_normal.jpg' }, lade: ['farbe'], kante: [2.4, 2.4], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, MetalPlates016A, https://ambientcg.com/a/MetalPlates016A' },
  { kennung: 'textur.warnstreifen', art: 'textursatz', paket: 'vorrat', titel: 'Warnstreifen, gelb und schwarz', karten: { farbe: 'assets/texturen/warnstreifen_farbe.jpg', normal: 'assets/texturen/warnstreifen_normal.jpg' }, lade: ['farbe'], kante: [1, 1], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Sign031A, https://ambientcg.com/a/Sign031A' },
  { kennung: 'textur.gehweg_platten', art: 'textursatz', paket: 'vorrat', titel: 'Gehwegplatten, hell', karten: { farbe: 'assets/texturen/gehweg_platten_farbe.jpg', normal: 'assets/texturen/gehweg_platten_normal.jpg' }, lade: ['farbe'], kante: [2.5, 2.5], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, PavingStones128, https://ambientcg.com/a/PavingStones128' },
  { kennung: 'textur.platten_dunkel', art: 'textursatz', paket: 'start', titel: 'Bodenplatten, dunkel', karten: { farbe: 'assets/texturen/platten_dunkel_farbe.jpg', normal: 'assets/texturen/platten_dunkel_normal.jpg' }, lade: ['farbe'], kante: [2, 2], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Tiles140, https://ambientcg.com/a/Tiles140' },
  { kennung: 'textur.fassade_glas', art: 'textursatz', paket: 'vorrat', titel: 'Hochhausfassade', karten: { farbe: 'assets/texturen/fassade_glas_farbe.jpg', normal: 'assets/texturen/fassade_glas_normal.jpg' }, lade: ['farbe'], kante: [20, 20], wiederholung: true, lizenz: CC0, quelle: 'ambientCG, Facade024A, https://ambientcg.com/a/Facade024A' },

  // ---- Abziehbilder (ambientCG, WebP mit Alphakanal) ----
  { kennung: 'abziehbild.riss_asphalt', art: 'abziehbild', paket: 'vorrat', titel: 'Asphaltschaden', karten: { farbe: 'assets/texturen/abziehbilder/riss_asphalt.webp', normal: 'assets/texturen/abziehbilder/riss_asphalt_normal.jpg' }, lade: ['farbe'], kante: [1.2, 1.2], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, AsphaltDamage001, https://ambientcg.com/a/AsphaltDamage001' },
  { kennung: 'abziehbild.schaeden_atlas', art: 'abziehbild', paket: 'vorrat', titel: 'Schäden, Sammelbild', karten: { farbe: 'assets/texturen/abziehbilder/schaeden_atlas.webp' }, lade: ['farbe'], kante: [2, 2], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, AsphaltDamageSet001, https://ambientcg.com/a/AsphaltDamageSet001' },
  { kennung: 'abziehbild.kanaldeckel', art: 'abziehbild', paket: 'start', titel: 'Schachtdeckel, eckig', karten: { farbe: 'assets/texturen/abziehbilder/kanaldeckel.webp', normal: 'assets/texturen/abziehbilder/kanaldeckel_normal.jpg' }, lade: ['farbe'], kante: [0.9, 0.9], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, ManholeCover011, https://ambientcg.com/a/ManholeCover011' },
  { kennung: 'abziehbild.gully', art: 'abziehbild', paket: 'start', titel: 'Gully', karten: { farbe: 'assets/texturen/abziehbilder/gully.webp', normal: 'assets/texturen/abziehbilder/gully_normal.jpg' }, lade: ['farbe'], kante: [0.65, 0.65], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, Grate001, https://ambientcg.com/a/Grate001' },
  { kennung: 'abziehbild.laufspur_breit', art: 'abziehbild', paket: 'vorrat', titel: 'Laufspuren, breit', karten: { farbe: 'assets/texturen/abziehbilder/laufspur_breit.webp' }, lade: ['farbe'], kante: [2, 1], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, Leaking004, https://ambientcg.com/a/Leaking004' },
  { kennung: 'abziehbild.laufspur_schmal', art: 'abziehbild', paket: 'vorrat', titel: 'Laufspur, schmal', karten: { farbe: 'assets/texturen/abziehbilder/laufspur_schmal.webp' }, lade: ['farbe'], kante: [0.4, 1.6], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, Leaking006, https://ambientcg.com/a/Leaking006' },
  { kennung: 'abziehbild.pfeil', art: 'abziehbild', paket: 'vorrat', titel: 'Fahrbahnpfeil', karten: { farbe: 'assets/texturen/abziehbilder/pfeil.webp' }, lade: ['farbe'], kante: [3, 3], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, RoadLines031A, https://ambientcg.com/a/RoadLines031A' },
  { kennung: 'abziehbild.fussgaenger', art: 'abziehbild', paket: 'vorrat', titel: 'Fußgängerzeichen', karten: { farbe: 'assets/texturen/abziehbilder/fussgaenger.webp' }, lade: ['farbe'], kante: [1.5, 1.5], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, RoadLines035B, https://ambientcg.com/a/RoadLines035B' },
  { kennung: 'abziehbild.fahrbahnlinien', art: 'abziehbild', paket: 'vorrat', titel: 'Fahrbahnlinien', karten: { farbe: 'assets/texturen/abziehbilder/fahrbahnlinien.webp' }, lade: ['farbe'], kante: [6, 6], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, RoadLines007, https://ambientcg.com/a/RoadLines007' },
  { kennung: 'abziehbild.sperrflaeche', art: 'abziehbild', paket: 'vorrat', titel: 'Sperrfläche, schraffiert', karten: { farbe: 'assets/texturen/abziehbilder/sperrflaeche.webp' }, lade: ['farbe'], kante: [2, 2], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, RoadLines022A, https://ambientcg.com/a/RoadLines022A' },
  { kennung: 'abziehbild.graffiti_atlas', art: 'abziehbild', paket: 'vorrat', titel: 'Graffiti, Sammelbild', karten: { farbe: 'assets/texturen/abziehbilder/graffiti_atlas.webp' }, lade: ['farbe'], kante: [4, 4], wiederholung: false, lizenz: CC0, quelle: 'ambientCG, GraffitiSet001, https://ambientcg.com/a/GraffitiSet001' },

  // ---- Himmel (Poly Haven) ----
  { kennung: 'himmel.wolken_violett', art: 'himmel', paket: 'start', titel: 'himmel_wolken_violett_2k', datei: 'assets/himmel/himmel_wolken_violett_2k.jpg', lizenz: CC0, quelle: 'Poly Haven, Greg Zaal und Jarod Guest, kloppenheim_07_puresky, https://polyhaven.com/a/kloppenheim_07_puresky' },
  { kennung: 'himmel.wolken', art: 'himmel', paket: 'vorrat', titel: 'himmel_wolken_2k', datei: 'assets/himmel/himmel_wolken_2k.jpg', lizenz: CC0, quelle: 'Poly Haven, Greg Zaal und Jarod Guest, kloppenheim_07_puresky, https://polyhaven.com/a/kloppenheim_07_puresky' },
  { kennung: 'himmel.sterne_violett', art: 'himmel', paket: 'vorrat', titel: 'himmel_sterne_violett_2k', datei: 'assets/himmel/himmel_sterne_violett_2k.jpg', lizenz: CC0, quelle: 'Poly Haven, Greg Zaal und Jarod Guest, kloppenheim_02_puresky, https://polyhaven.com/a/kloppenheim_02_puresky' },
  { kennung: 'himmel.sterne', art: 'himmel', paket: 'vorrat', titel: 'himmel_sterne_2k', datei: 'assets/himmel/himmel_sterne_2k.jpg', lizenz: CC0, quelle: 'Poly Haven, Greg Zaal und Jarod Guest, kloppenheim_02_puresky, https://polyhaven.com/a/kloppenheim_02_puresky' },
  { kennung: 'himmel.wolken_hdr', art: 'hdr', paket: 'vorrat', titel: 'Himmel mit Wolken als HDR (nur Vorrat, nicht im Rezept)', datei: 'assets/himmel/himmel_wolken_1k.hdr', lizenz: CC0, quelle: 'Poly Haven, Greg Zaal und Jarod Guest, kloppenheim_07_puresky, https://polyhaven.com/a/kloppenheim_07_puresky' },

  // ---- Requisiten (Poly Haven, glTF mit Farbtextur) ----
  { kennung: 'requisit.muelltonne', art: 'requisit', paket: 'vorrat', titel: 'Zwei Mülltonnen aus Blech nebeneinander (blank bei x = +0,5 m, rostig bei x = -0,5 m, Deckel angelehnt)', datei: 'assets/requisiten/muelltonne/muelltonne.gltf', masse: [1.85, 0.91, 0.56], teile: { blank: ['metal_trash_can', 'metal_trash_can_lid', 'metal_trash_can_handle_left', 'metal_trash_can_handle_right'], rostig: ['metal_trash_can_rust', 'metal_trash_can_rust_lid', 'metal_trash_can_rust_handle_left', 'metal_trash_can_rust_handle_right'] }, dreiecke: 13960, lizenz: CC0, quelle: 'Poly Haven, GurJas Studios, metal_trash_can, https://polyhaven.com/a/metal_trash_can' },
  { kennung: 'requisit.stromkasten', art: 'requisit', paket: 'vorrat', titel: 'Stromkasten', datei: 'assets/requisiten/stromkasten/stromkasten.gltf', masse: [0.52, 1.12, 0.43], dreiecke: 4404, lizenz: CC0, quelle: 'Poly Haven, James Ray Cock, utility_box_01, https://polyhaven.com/a/utility_box_01' },
  { kennung: 'requisit.rolltor', art: 'requisit', paket: 'vorrat', titel: 'Rolltor', datei: 'assets/requisiten/rolltor/rolltor.gltf', masse: [1.08, 2.4, 0.3], dreiecke: 552, lizenz: CC0, quelle: 'Poly Haven, MP, rollershutter_door, https://polyhaven.com/a/rollershutter_door' },];

/**
 * Bausatzteile, die vor dem Menü geladen werden. Kennung = Paket-ID aus assets/bausaetze/katalog.json,
 * Schrägstrich, Name des Teils, zum Beispiel 'downtown/Building_Large_2' oder 'scifi/Prop_ItemHolder'.
 * Jedes Teil des Katalogs lässt sich auch ohne Eintrag hier holen (await lager.lade(['downtown/...'])),
 * aber nur was hier steht, liegt beim synchronen welt.lade schon im Zwischenspeicher.
 * Der Arena-Agent trägt hier ein, was er wirklich verbaut. Die Liste ist anfangs leer: Jedes Teil kostet Ladezeit.
 */
export const BAUSATZ_START = ['downtown/Building_Large_2', 'downtown/Building_Medium_2_001'];

/**
 * Bausatzteile, die nur der Test auf Vorhandensein prüft (Vorrat für die Arena, wie in der Grafikprobe verbaut).
 */
export const BAUSATZ_VORRAT = ['downtown/Building_Small_1'];
