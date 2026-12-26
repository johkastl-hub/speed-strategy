// Abstimmwerte: ALLE Spielwerte an einem Ort. Ohne three, ohne DOM.
//
// Einheiten: Meter, Sekunden, Meter je Sekunde, Bogenmass (Winkel in Grad sind als "Grad" benannt).
// Farben: Zeichenketten "#rrggbb" (three: new THREE.Color(wert)).
//
// Diese Datei gehoert dem Kern. Bauagenten aendern sie NICHT. Wer Werte seines Abschnitts anders braucht,
// exportiert aus der index.js seines Moduls ein Objekt ABSTIMMUNG (siehe ARCHITEKTUR.md, "Abstimmwerte"):
//   export const ABSTIMMUNG = { bewegung: { laufTempo: 9 } };
// Der Kern mischt es vor dem Start in KONFIG ein. Zur Laufzeit immer ueber ctx.konfig lesen.

/** Farbpalette aus der Stilvorlage (Neonstadt bei Nacht, flaechig, kraeftig). */
export const PALETTE = {
  // Himmel und Stadt
  himmelOben: '#120b2e',
  himmelMitte: '#2a1560',
  himmelUnten: '#5b2a8c',
  nebel: '#1c1242',
  stadtFern: '#241a55',
  stadtFenster: '#ff4fd8',
  // Bauteile der Arena
  boden: '#262a40',
  bodenHell: '#31364f',
  bodenLinie: '#ffb02e',
  wand: '#3a4060',
  wandHell: '#565d80',
  wandDunkel: '#23263a',
  dach: '#2d3150',
  metall: '#4b5068',
  kiste: '#3c4258',
  kisteRand: '#ff8a1f',
  kisteDeckel: '#4a5170',
  wandlaufWand: '#2f3f78',
  wandlaufStreifen: '#ff8a1f',
  sprungfeld: '#19e3ff',
  // Neon
  neonCyan: '#19e3ff',
  neonMagenta: '#ff2fd0',
  neonOrange: '#ff8a1f',
  neonGelb: '#ffd23f',
  neonGruen: '#3dff9a',
  // Natur als Farbtupfer
  pflanze: '#4fbf4a',
  bluete: '#ff6fcf',
  // Spielfigur
  spielerBlau: '#2f6bff',
  spielerWeiss: '#eef2f8',
  spielerOrange: '#ff8a1f',
  spielerDunkel: '#2a2f45',
  haut: '#e8b48c',
  haare: '#5b3a22',
  // Gegner
  gegnerRot: '#d92b3a',
  gegnerDunkelrot: '#8f1a2a',
  gegnerGrau: '#4a4c5a',
  gegnerDunkel: '#2b2c36',
  gegnerLicht: '#ffb02e',
  schwachstelle: '#ffe14a',
  // Waffen
  waffeHell: '#e6e9f2',
  waffeDunkel: '#2f3345',
  waffeAkzent: '#ff8a1f',
  waffeLicht: '#19e3ff',
  // Treffer
  blut: '#b3121f',
  blutDunkel: '#6e0a14',
  kleckse: ['#19e3ff', '#ff2fd0', '#ffd23f', '#3dff9a', '#ff8a1f'],
  muendung: '#ffd98a',
  leuchtspurSpieler: '#8ff3ff',
  leuchtspurGegner: '#ff6a5a',
  hologramm: '#5ff0ff',
  // Oberflaeche
  uiText: '#eef2f8',
  uiGedimmt: '#9aa3c0',
  uiFlaeche: '#141030',
  uiRand: '#19e3ff',
  uiAkzent: '#ff8a1f',
  uiWarnung: '#ff4757',
  uiGut: '#3dff9a',
};

export const KONFIG = {
  palette: PALETTE,

  kern: {
    schritt: 1 / 60,            // fester Zeitschritt der Simulation in Sekunden
    maxSchritteJeBild: 5,       // Schutz gegen Zeitstau
    zeitskalaUebergang: 0.15,   // Sekunden (Echtzeit) fuer das Ein- und Ausblenden der Zeitlupe
    saat: 20261225,             // Startwert des Zufallsgenerators
  },

  render: {
    maxPixelVerhaeltnis: 1.5,   // nur noch fuer die Figurenvorschau im Menue (eigener kleiner Renderer)
    sichtEbene: 1,              // three-Ebene (layer) fuer das Waffenmodell der Ich-Sicht
    sichtmodellSichtfeldGrad: 62,
    nah: 0.05,
    fern: 600,
    // Zeichenschicht nach dem Rezept der Grafikprobe (Weg A, ohne Nachbearbeitung), siehe src/kern/zeichner.js
    belichtung: 1.0,            // Belichtung der Tonwertkurve (NeutralToneMapping)
    stufe: 'mittel',            // Qualitaetsstufe, wenn nichts gespeichert ist und nichts in der Adresse steht
    stufen: {                   // interne Aufloesung als Pixelbudget in Megapixeln, unabhaengig von der Fenstergroesse
      niedrig: { megapixel: 1.0, schatten: false },
      mittel: { megapixel: 1.3, schatten: true },
      hoch: { megapixel: 1.5, schatten: true },
    },
    schattenKarte: 2048,        // Kantenlaenge der einen Schattenkarte in Pixeln
    schattenBias: -0.0006,
    schattenNormalBias: 0.035,
    schattenRadius: 2.4,        // Weichheit des Schattenrands
    schattenNachKisteSekunden: 1.5, // so lange wird die Schattenkarte nach einer zerstoerten Kiste neu gerechnet
    // Richtwerte fuer window.__spiel.messung (ARCHITEKTUR.md Abschnitt 12)
    richtwerte: { zeichenaufrufe: 180, dreiecke: 500000, zeichenzeitMittelMs: 12 },
  },

  eingabe: {
    radJePixel: 0.0022,         // Mausweg in Blickwinkel bei Empfindlichkeit 1
    // Aktion -> Tasten (KeyboardEvent.code), Maustasten als 'Maus0' (links), 'Maus1' (Mitte), 'Maus2' (rechts),
    // Mausrad als 'RadHoch' und 'RadRunter'.
    tasten: {
      vor: ['KeyW', 'ArrowUp'],
      zurueck: ['KeyS', 'ArrowDown'],
      links: ['KeyA', 'ArrowLeft'],
      rechts: ['KeyD', 'ArrowRight'],
      springen: ['Space'],
      sprinten: ['ShiftLeft'],
      ducken: ['KeyC'],             // bewusst nicht Strg: Strg+W schliesst im Browser den Tab
      dash: ['KeyQ'],
      haken: ['KeyF', 'Maus1'],
      fluggeraet: ['KeyX'],
      fluggeraetWechsel: ['KeyV'],
      feuer: ['Maus0'],
      zielen: ['Maus2'],
      nachladen: ['KeyR'],
      benutzen: ['KeyE'],
      lockvogel: ['KeyG'],
      waffe1: ['Digit1'],
      waffe2: ['Digit2'],
      waffe3: ['Digit3'],
      waffe4: ['Digit4'],
      waffe5: ['Digit5'],
      waffeNaechste: ['RadRunter'],
      waffeVorige: ['RadHoch'],
      pause: ['KeyP', 'Escape'],
      uebersicht: ['Tab'],
    },
    // Deutsche Beschriftung fuer die Tastenuebersicht (oberflaeche zeigt sie an).
    aktionsNamen: {
      vor: 'Vorwärts', zurueck: 'Rückwärts', links: 'Nach links', rechts: 'Nach rechts',
      springen: 'Springen, an der Wand abspringen, in der Luft halten: Schub von Jetpack oder Raketenschuhen',
      sprinten: 'Sprinten (halten)',
      ducken: 'Rutschen im Lauf, ducken im Stand',
      dash: 'Ausweichsprung',
      haken: 'Greifhaken (halten zieht, loslassen löst)',
      fluggeraet: 'Fluggerät ein und aus',
      fluggeraetWechsel: 'Fluggerät wechseln',
      feuer: 'Schießen', zielen: 'Zielen', nachladen: 'Nachladen',
      benutzen: 'Truhe öffnen', lockvogel: 'Lockvogel loslassen',
      waffe1: 'Pistole', waffe2: 'Sturmgewehr', waffe3: 'Schrotflinte', waffe4: 'Scharfschützengewehr', waffe5: 'Messer',
      waffeNaechste: 'Nächste Waffe', waffeVorige: 'Vorige Waffe',
      pause: 'Pause', uebersicht: 'Tastenübersicht',
    },
    tastenNamen: {
      KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', KeyQ: 'Q', KeyE: 'E', KeyR: 'R', KeyF: 'F', KeyG: 'G', KeyC: 'C',
      KeyX: 'X', KeyV: 'V', KeyP: 'P', Space: 'Leertaste', ShiftLeft: 'Umschalt links', ControlLeft: 'Strg links',
      Escape: 'Esc', Tab: 'Tab', Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5',
      ArrowUp: 'Pfeil hoch', ArrowDown: 'Pfeil runter', ArrowLeft: 'Pfeil links', ArrowRight: 'Pfeil rechts',
      Maus0: 'Linke Maustaste', Maus1: 'Mittlere Maustaste', Maus2: 'Rechte Maustaste',
      RadHoch: 'Mausrad hoch', RadRunter: 'Mausrad runter',
    },
  },

  // Masse der Spielfigur (Kollisionsquader). Fest, nicht abstimmbar.
  spieler: {
    halbBreite: 0.35,           // halbe Breite und Tiefe des Quaders
    hoehe: 1.8,                 // stehend
    hoeheGeduckt: 1.0,          // geduckt und beim Rutschen
    augenhoehe: 1.62,           // ueber dem Fusspunkt, stehend
    augenhoeheGeduckt: 0.82,
    lebenMax: 100,
  },

  einstellungen: {              // Standardwerte, gespeichert unter dem Schluessel "einstellungen"
    alter: 'alle',              // 'alle' = Farbkleckse, 'ab18' = Blut und haertere Treffer (nur Darstellung)
    lautstaerke: 0.8,           // 0 bis 1, Gesamtlautstaerke
    musik: 0.6,                 // 0 bis 1, Anteil der Musik
    empfindlichkeit: 1.0,       // Mausempfindlichkeit, 0.2 bis 3
    sichtfeldGrad: 95,          // Grundsichtfeld (senkrecht) in Grad, 70 bis 110
    grafik: 'mittel',           // Qualitaetsstufe der Grafik: 'niedrig', 'mittel' oder 'hoch' (siehe render.stufen)
  },

  // Auswahl fuer "Charakter erstellen". figuren zeichnet nach diesen Kennungen, oberflaeche bietet sie an.
  charakter: {
    standard: {
      name: 'Läufer',
      farben: { haupt: '#2f6bff', zweit: '#eef2f8', akzent: '#ff8a1f', haut: '#e8b48c', haare: '#5b3a22' },
      teile: { kopf: 'haare', schultern: 'platten', ruecken: 'schal', handschuhe: 'lang', beine: 'schoner' },
    },
    farbfelder: [
      { id: 'haupt', name: 'Hauptfarbe' },
      { id: 'zweit', name: 'Zweitfarbe' },
      { id: 'akzent', name: 'Akzent' },
      { id: 'haut', name: 'Haut' },
      { id: 'haare', name: 'Haare' },
    ],
    farbwahl: {
      haupt: ['#2f6bff', '#19b8c9', '#7a4dff', '#1f9d55', '#e0e4ee', '#2a2f45', '#ff5fa8', '#ffc21a'],
      zweit: ['#eef2f8', '#2a2f45', '#9aa3c0', '#ffd23f', '#19e3ff', '#ff8a1f'],
      akzent: ['#ff8a1f', '#19e3ff', '#ff2fd0', '#3dff9a', '#ffd23f', '#eef2f8'],
      haut: ['#f6d2b8', '#e8b48c', '#c98d63', '#9a643f', '#6b4228', '#4a2c1a'],
      haare: ['#5b3a22', '#1d1a1a', '#c9a24a', '#a8401f', '#d9dce6', '#19e3ff', '#ff2fd0'],
    },
    teile: {
      kopf: [
        { id: 'haare', name: 'Kurze Haare' }, { id: 'zopf', name: 'Zopf' }, { id: 'kapuze', name: 'Kapuze' },
        { id: 'helm', name: 'Helm' }, { id: 'visier', name: 'Visier' },
      ],
      schultern: [{ id: 'keine', name: 'Ohne' }, { id: 'platten', name: 'Platten' }, { id: 'breit', name: 'Breite Polster' }],
      ruecken: [{ id: 'kein', name: 'Ohne' }, { id: 'schal', name: 'Schal' }, { id: 'rucksack', name: 'Rucksack' }, { id: 'tank', name: 'Energietank' }],
      handschuhe: [{ id: 'kurz', name: 'Kurz' }, { id: 'lang', name: 'Lang mit Schiene' }],
      beine: [{ id: 'schlicht', name: 'Schlicht' }, { id: 'schoner', name: 'Knieschoner' }, { id: 'stiefel', name: 'Hohe Stiefel' }],
    },
  },

  // ------------------------------------------------------------------------------------------------
  // bewegung (abstimmbar durch Modul bewegung: bewegung, flug, kamera)
  // ------------------------------------------------------------------------------------------------
  bewegung: {
    laufTempo: 8.5,             // m/s
    sprintTempo: 13,
    duckTempo: 4,
    bodenBeschleunigung: 95,    // m/s2
    bodenReibung: 9,            // 1/s
    luftBeschleunigung: 32,     // m/s2, grosszuegige Luftkontrolle
    luftTempoGrenze: 3.2,       // m/s, Grenze je Schritt fuer das Lenken in der Luft (Schwung bleibt erhalten)
    schwerkraft: 28,            // m/s2
    fallTempoMax: 55,
    sprungTempo: 9.6,           // m/s nach oben (rund 1,65 m Sprunghoehe)
    sprungAbbruch: 0.5,         // Faktor auf die Steiggeschwindigkeit, wenn die Taste frueh losgelassen wird
    koyoteZeit: 0.12,           // s
    sprungPuffer: 0.13,         // s
    stufenHoehe: 0.4,           // m, wird am Boden erstiegen
    bodenHaftung: 0.3,          // m, haelt beim Treppabgehen am Boden
    tempoVoll: 22,              // m/s, ab hier gilt tempoAnteil = 1
    schrittWeite: 2.4,          // m zwischen zwei Schrittereignissen
    rutschen: {
      minTempo: 7,              // m/s, darunter nur ducken
      startSchub: 4.5,          // m/s Zuschlag beim Start
      maxTempo: 24,
      reibung: 1.1,             // 1/s
      lenkung: 2.2,             // 1/s
      maxDauer: 1.8,            // s
      abklingzeit: 0.35,        // s bis zum naechsten Rutschen
      sprungBonus: 1.5,         // m/s Zuschlag beim Sprung aus dem Rutschen
    },
    wandlauf: {
      minTempo: 6,              // m/s waagerecht, um zu beginnen
      tempo: 14,                // m/s Zieltempo entlang der Wand
      maxDauer: 2.4,            // s
      schwerkraftFaktor: 0.1,
      minHoeheUeberBoden: 0.9,  // m
      wandAbstand: 0.4,         // m, Suchweite fuer kollision.wandNeben
      absprungSeit: 8.5,        // m/s von der Wand weg
      absprungHoch: 9.2,        // m/s nach oben
      sperreGleicheWand: 0.5,   // s, bis dieselbe Wand wieder zaehlt
      neigungGrad: 14,          // Kameraneigung
    },
    dash: {
      tempo: 27,                // m/s waehrend des Dashs
      dauer: 0.16,              // s
      ladungen: 2,
      aufladezeit: 1.4,         // s je Ladung
      endTempoAnteil: 0.55,     // so viel Dash-Tempo bleibt danach als Schwung
    },
    haken: {
      reichweite: 45,           // m
      zug: 70,                  // m/s2 zum Hakenpunkt
      maxTempo: 34,             // m/s
      loeseAbstand: 2.0,        // m, loest von selbst
      maxDauer: 3.0,            // s
      abklingzeit: 2.2,         // s
    },
    sprungfeld: {
      standardImpuls: { x: 0, y: 18, z: 0 },   // m/s, wenn das Feld keinen eigenen Impuls nennt
      sperre: 0.25,             // s, bis dasselbe Feld wieder ausloest
    },
  },

  flug: {
    energieMax: 100,
    aufladung: 20,              // Energie je Sekunde
    aufladeVerzoegerung: 1.2,   // s nach der letzten Nutzung
    geraete: {
      jetpack: {
        name: 'Jetpack', verbrauch: 30, schub: 44, maxSteigTempo: 11, seitSchub: 14,
        beschreibung: 'Schub nach oben, solange Springen gehalten wird',
      },
      hoverboard: {
        name: 'Hoverboard', verbrauch: 11, tempo: 25, beschleunigung: 40, schwebeHoehe: 1.1, steigTempo: 6,
        beschreibung: 'Schwebt schnell über die Karte, Springen steigt, Ducken sinkt',
      },
      raketenschuhe: {
        name: 'Raketenschuhe', verbrauch: 34, stossTempo: 12, stossKosten: 22, gleitSchub: 22,
        beschreibung: 'Zweiter Sprung in der Luft, halten bremst den Fall',
      },
    },
  },

  kamera: {
    sichtfeldTempoPlusGrad: 20, // Zuschlag bei tempoAnteil 1
    sichtfeldDashPlusGrad: 8,
    sichtfeldRate: 8,           // 1/s, Angleichen
    rutschNeigungGrad: 5,
    neigungRate: 10,            // 1/s
    nickGrenzeGrad: 88,
    landeNicken: 0.05,          // rad je 10 m/s Fallgeschwindigkeit
  },

  // ------------------------------------------------------------------------------------------------
  // welt (abstimmbar durch Modul welt)
  // ------------------------------------------------------------------------------------------------
  welt: {
    arena: { halbX: 42, halbZ: 42, wandHoehe: 14 },
    todeshoehe: -25,            // y, darunter gilt der Spieler als abgestuerzt
    kiste: { leben: 60, kante: 1.4 },
    stufeMax: 0.35,             // groesste Stufe in Treppen
  },

  // ------------------------------------------------------------------------------------------------
  // waffen (abstimmbar durch Modul waffen)
  // ------------------------------------------------------------------------------------------------
  waffen: {
    reihenfolge: ['pistole', 'sturmgewehr', 'schrotflinte', 'scharfschuetzengewehr', 'messer'],
    start: 'sturmgewehr',
    wechselDauer: 0.28,         // s
    tempoBonus: { abTempo: 9, vollTempo: 22, maxFaktor: 1.5 },   // Schaden mal 1 bis maxFaktor
    daten: {
      pistole: {
        name: 'Pistole', art: 'strahl', automatisch: false,
        schaden: 26, kopfFaktor: 2.0, feuerrate: 5.5, kugeln: 1,
        magazin: 12, reserveStart: 48, reserveMax: 120, nachladen: 1.05,
        streuung: 0.006, streuungBewegung: 0.014, streuungZielen: 0.5,
        rueckstoss: { nick: 0.018, gier: 0.006, erholung: 9 },
        reichweite: 120, abfall: { ab: 30, bis: 70, min: 0.6 },
        zielFaktor: 0.85, zielDauer: 0.15,
      },
      sturmgewehr: {
        name: 'Sturmgewehr', art: 'strahl', automatisch: true,
        schaden: 17, kopfFaktor: 1.8, feuerrate: 11, kugeln: 1,
        magazin: 30, reserveStart: 120, reserveMax: 240, nachladen: 1.7,
        streuung: 0.012, streuungBewegung: 0.02, streuungZielen: 0.55,
        rueckstoss: { nick: 0.011, gier: 0.007, erholung: 8 },
        reichweite: 150, abfall: { ab: 40, bis: 90, min: 0.6 },
        zielFaktor: 0.75, zielDauer: 0.18,
      },
      schrotflinte: {
        name: 'Schrotflinte', art: 'strahl', automatisch: false,
        schaden: 11, kopfFaktor: 1.3, feuerrate: 1.25, kugeln: 9,
        magazin: 6, reserveStart: 24, reserveMax: 48, nachladen: 2.1,
        streuung: 0.075, streuungBewegung: 0.085, streuungZielen: 0.8,
        rueckstoss: { nick: 0.06, gier: 0.015, erholung: 6 },
        reichweite: 45, abfall: { ab: 8, bis: 30, min: 0.25 },
        zielFaktor: 0.9, zielDauer: 0.15,
      },
      scharfschuetzengewehr: {
        name: 'Scharfschützengewehr', art: 'strahl', automatisch: false,
        schaden: 95, kopfFaktor: 2.5, feuerrate: 0.9, kugeln: 1,
        magazin: 5, reserveStart: 15, reserveMax: 30, nachladen: 2.4,
        streuung: 0.05, streuungBewegung: 0.09, streuungZielen: 0.0,
        rueckstoss: { nick: 0.07, gier: 0.01, erholung: 5 },
        reichweite: 400, abfall: { ab: 400, bis: 400, min: 1 },
        zielFaktor: 0.3, zielDauer: 0.25, zielfernrohr: true,
      },
      messer: {
        name: 'Messer', art: 'nahkampf', automatisch: false,
        schaden: 65, kopfFaktor: 1.0, rueckenFaktor: 2.0, feuerrate: 2.2, kugeln: 0,
        magazin: 0, reserveStart: 0, reserveMax: 0, nachladen: 0,
        reichweite: 2.6, trefferRadius: 0.9,
        rueckstoss: { nick: 0, gier: 0, erholung: 10 },
        zielFaktor: 1, zielDauer: 0, laufBonus: 1.08,   // mit Messer in der Hand etwas schneller
      },
    },
    aufsaetze: {
      zielfernrohr: { name: 'Zielfernrohr', zielFaktorMal: 0.7, streuungZielenMal: 0.5 },
      magazin: { name: 'Größeres Magazin', magazinMal: 1.5 },
      schalldaempfer: { name: 'Schalldämpfer', leise: true, schadenMal: 0.92, streuungMal: 0.9 },
    },
    // Welche Aufsaetze zu welcher Waffe passen.
    aufsatzErlaubt: {
      pistole: ['magazin', 'schalldaempfer'],
      sturmgewehr: ['zielfernrohr', 'magazin', 'schalldaempfer'],
      schrotflinte: ['magazin'],
      scharfschuetzengewehr: ['zielfernrohr', 'magazin', 'schalldaempfer'],
      messer: [],
    },
  },

  // ------------------------------------------------------------------------------------------------
  // gegner und figuren (abstimmbar durch Modul gegner)
  // ------------------------------------------------------------------------------------------------
  gegner: {
    sichtweite: 80,             // m
    sichtfeldGrad: 150,         // Blickkegel, ausserhalb nur ueber Gehoer
    hoerweite: 45,              // m, Schuss ohne Schalldaempfer
    hoerweiteLeise: 9,          // m, Schuss mit Schalldaempfer
    vergessenNach: 6,           // s ohne Sicht, dann Suche am letzten bekannten Ort
    lockvogelVorzug: 0.85,      // Wahrscheinlichkeit, einen sichtbaren Lockvogel dem Spieler vorzuziehen
    maxGleichzeitig: 14,
    schwerkraft: 28,
    rollen: {
      stuermer: {
        name: 'Stürmer', leben: 70, hoehe: 1.85, halbBreite: 0.42, tempo: 7.2,
        schaden: 6, feuerrate: 3.2, salve: 3, salvenPause: 0.9, streuung: 0.055, reichweite: 22,
        wunschAbstand: 7, reaktion: 0.45, punkte: 100, ep: 10,
      },
      scharfschuetze: {
        name: 'Scharfschütze', leben: 50, hoehe: 1.85, halbBreite: 0.4, tempo: 4.6,
        schaden: 36, zielDauer: 1.5, abklingzeit: 2.8, streuung: 0.004, reichweite: 120,
        wunschAbstand: 34, reaktion: 0.6, punkte: 150, ep: 15,
      },
      flankierer: {
        name: 'Flankierer', leben: 55, hoehe: 1.75, halbBreite: 0.38, tempo: 9.8,
        schaden: 8, feuerrate: 2.4, salve: 2, salvenPause: 0.8, streuung: 0.07, reichweite: 14,
        wunschAbstand: 5, reaktion: 0.35, punkte: 130, ep: 12,
      },
      endgegner: {
        name: 'Koloss', leben: 900, hoehe: 3.8, halbBreite: 1.2, tempo: 3.6,
        schaden: 9, feuerrate: 5, salve: 6, salvenPause: 2.4, streuung: 0.06, reichweite: 60,
        wunschAbstand: 14, reaktion: 0.5, punkte: 1500, ep: 150,
        spurRate: 5,              // 1/s, die schwere Kanone folgt dem Ziel traege: wer rennt, wird selten getroffen
        zonenFaktor: { koerper: 0.4, kopf: 0.8, schwachstelle: 3.0 },
        schwachstelle: { offenDauer: 4, zuDauer: 6 },   // Schwachstelle am Ruecken, oeffnet sich im Wechsel
        stampfen: { radius: 7, schaden: 22, abklingzeit: 7 },
      },
      dummy: {
        name: 'Zieldummy', leben: 40, hoehe: 1.85, halbBreite: 0.4, tempo: 0,
        schaden: 0, reaktion: 0, punkte: 25, ep: 2,
      },
    },
    // Anteil der Kopfzone an der Koerperhoehe (oberster Teil des Trefferquaders).
    kopfAnteil: 0.16,
    skalierung: { lebenJeWelle: 0.06, schadenJeWelle: 0.04, reaktionJeWelle: -0.012, reaktionMin: 0.22, tempoJeWelle: 0.01 },
  },

  figuren: {
    grundHoehe: 1.8,            // m bei Massstab 1
    laufSchwung: 0.9,           // rad, Ausschlag von Armen und Beinen
    trefferBlitz: 0.12,         // s
  },

  // ------------------------------------------------------------------------------------------------
  // modi (abstimmbar durch Modul modi)
  // ------------------------------------------------------------------------------------------------
  modi: {
    ueberleben: {
      erstePause: 4,            // s vor Welle 1
      wellenPause: 8,           // s zwischen den Wellen
      gegnerBasis: 4,           // Gegner in Welle 1
      gegnerJeWelle: 1.5,       // Zuwachs je Welle
      gleichzeitig: 8,          // Hoechstzahl gleichzeitig lebender Gegner, waechst mit der Welle bis gegner.maxGleichzeitig
      nachschubAbstand: 1.1,    // s zwischen zwei Nachruecken
      bossJede: 5,              // jede fuenfte Welle
      bossBegleiter: 2,
      mischung: [               // ab welcher Welle welche Rollen mit welchem Gewicht
        { ab: 1, stuermer: 1, flankierer: 0, scharfschuetze: 0 },
        { ab: 2, stuermer: 3, flankierer: 1, scharfschuetze: 0 },
        { ab: 3, stuermer: 3, flankierer: 2, scharfschuetze: 1 },
        { ab: 6, stuermer: 3, flankierer: 3, scharfschuetze: 2 },
      ],
      wellenBonus: 250,         // Punkte mal Wellennummer
      heilungNachWelle: 30,
    },
    training: {
      startBeiBewegung: true,   // die Zeit laeuft ab der ersten Bewegungseingabe (spaetestens dann E.TRAINING_START)
      strafeJeDummy: 2,         // s Zeitstrafe je nicht getroffenem Zieldummy
      geistAbtastung: 0.1,      // s zwischen zwei Aufzeichnungspunkten des Geists
    },
    kombo: {
      fenster: 4,               // s ohne Stilaktion, dann verfaellt die Kombo
      faktorJeStufe: 0.25,      // Punktefaktor = 1 + faktorJeStufe mal min(zahl, maxStufen)
      maxStufen: 12,
    },
    stil: {                     // Punkte je Aktion und Text fuer die Anzeige
      rutschen: { punkte: 20, text: 'Rutschen' },
      wandlauf: { punkte: 30, text: 'Wandlauf' },
      wandsprung: { punkte: 25, text: 'Wandsprung' },
      dash: { punkte: 10, text: 'Ausweichsprung' },
      haken: { punkte: 20, text: 'Hakenschwung' },
      sprungfeld: { punkte: 10, text: 'Sprungfeld' },
      flug: { punkte: 15, text: 'Abgehoben' },
      treffer: { punkte: 10, text: 'Treffer' },
      kopftreffer: { punkte: 25, text: 'Kopftreffer' },
      schwachstelle: { punkte: 35, text: 'Schwachstelle' },   // Treffer in die offene Schwachstelle des Endgegners
      abschuss: { punkte: 50, text: 'Abschuss' },
      luftAbschuss: { punkte: 40, text: 'Aus der Luft' },
      tempoAbschuss: { punkte: 30, text: 'Volles Tempo' },
      messer: { punkte: 60, text: 'Messer' },
      knapp: { punkte: 60, text: 'Knapp ausgewichen' },
      truhe: { punkte: 40, text: 'Truhe gefunden' },
    },
    zeitlupe: {
      skala: 0.35,              // Zeitskala waehrend der Zeitlupe
      dauer: 2.0,               // s Echtzeit
      knappAbstand: 1.4,        // m, so nah muss der Schuss am Spieler vorbeigehen
      dashFenster: 0.5,         // s, so kurz vorher muss der Dash begonnen haben
      abklingzeit: 6,           // s Echtzeit
    },
    ep: { jePunkt: 0.1, levelBasis: 200, levelExponent: 1.35 },   // EP fuer Level n: levelBasis mal n hoch levelExponent
    sturzSchaden: 35,           // Ueberleben: Schaden bei Absturz, danach zurueck auf festen Boden
  },

  // ------------------------------------------------------------------------------------------------
  // fundstuecke (abstimmbar durch Modul fundstuecke)
  // ------------------------------------------------------------------------------------------------
  fundstuecke: {
    truhe: {
      anzahl: 3,                // gleichzeitig versteckte Truhen
      oeffnenRadius: 2.4,       // m
      summRadius: 14,           // m, ab hier hoerbar
      flimmerRadius: 20,        // m, ab hier sichtbar
      hinweisRadius: 9,         // m, ab hier Hinweis "Truhe in der Nähe"
      inhalte: [                // Gewichte fuer den Zufall
        { typ: 'fluggeraet', geraet: 'jetpack', gewicht: 3 },
        { typ: 'fluggeraet', geraet: 'hoverboard', gewicht: 3 },
        { typ: 'fluggeraet', geraet: 'raketenschuhe', gewicht: 3 },
        { typ: 'aufsatz', gewicht: 4 },
        { typ: 'munition', anteil: 1, gewicht: 3 },
        { typ: 'lockvogel', anzahl: 2, gewicht: 2 },
      ],
    },
    paket: {
      radius: 1.3,              // m, Aufnahme durch Darueberlaufen
      wiederkehr: 25,           // s
      munitionAnteil: 0.5,      // Anteil der Hoechstreserve je Waffe
      heilung: 35,              // Lebenspunkte
      anzahlMunition: 4,
      anzahlHeilung: 3,
    },
    lockvogel: {
      startAnzahl: 1, maxAnzahl: 3,
      dauer: 6,                 // s
      tempo: 7,                 // m/s
      leben: 60,
    },
  },

  // ------------------------------------------------------------------------------------------------
  // effekte und ton (abstimmbar durch Modul effekte)
  // ------------------------------------------------------------------------------------------------
  effekte: {
    maxTeilchen: 700,
    maxSpuren: 140,             // Kleckse und Einschlaege an Flaechen
    maxLeuchtspuren: 48,
    spurLebensdauer: 25,        // s
    leuchtspurDauer: 0.08,      // s
    wackelnMax: 0.05,           // rad
    tempoLinienAb: 0.45,        // tempoAnteil
    haerteAb18: 1.6,            // Faktor auf Teilchenzahl und Wackeln bei Darstellung "ab18"
  },

  ton: {
    schrittLaut: 0.25,
    musikTempoMin: 104,         // Schlaege je Minute bei Stillstand
    musikTempoMax: 152,         // bei vollem Tempo und hoher Kombo
    truheSummen: { frequenz: 96, laut: 0.35 },
    hoerweite: 60,              // m, raeumliche Toene
  },

  oberflaeche: {
    titel: 'Speed & Strategy',
    untertitel: 'Tempo ist deine Waffe',
    hinweisDauer: 2.5,          // s Standarddauer fuer Hinweise
    trefferAnzeigeDauer: 0.18,  // s
  },
};

/** Welche KONFIG-Abschnitte ein Modul ueber ABSTIMMUNG aendern darf. */
export const ABSTIMMBAR = Object.freeze({
  bewegung: ['bewegung', 'flug', 'kamera'],
  welt: ['welt'],
  waffen: ['waffen'],
  gegner: ['gegner', 'figuren'],
  modi: ['modi'],
  fundstuecke: ['fundstuecke'],
  oberflaeche: ['oberflaeche'],
  effekte: ['effekte', 'ton'],
});

function istSchlicht(w) { return w !== null && typeof w === 'object' && !Array.isArray(w); }

/** Mischt quelle tief in ziel (Objekte werden zusammengefuehrt, Listen und Werte ersetzt). */
export function mischeTief(ziel, quelle) {
  for (const k of Object.keys(quelle)) {
    const w = quelle[k];
    if (istSchlicht(w) && istSchlicht(ziel[k])) mischeTief(ziel[k], w);
    else ziel[k] = istSchlicht(w) ? mischeTief({}, w) : (Array.isArray(w) ? w.slice() : w);
  }
  return ziel;
}

/**
 * Mischt die ABSTIMMUNG eines Moduls in KONFIG. Nur die erlaubten Abschnitte des Moduls, sonst Fehler.
 * @param {string} modul  Name des Moduls (Schluessel aus ABSTIMMBAR)
 * @param {object|undefined} abstimmung
 * @param {object} [konfig] Standard: KONFIG
 */
export function wendeAbstimmungAn(modul, abstimmung, konfig = KONFIG) {
  if (!abstimmung) return;
  const erlaubt = ABSTIMMBAR[modul] || [];
  for (const abschnitt of Object.keys(abstimmung)) {
    if (erlaubt.indexOf(abschnitt) < 0) {
      throw new Error('Modul "' + modul + '" darf den Abschnitt "' + abschnitt + '" nicht abstimmen. Erlaubt: ' + erlaubt.join(', '));
    }
    if (!istSchlicht(konfig[abschnitt])) konfig[abschnitt] = {};
    mischeTief(konfig[abschnitt], abstimmung[abschnitt]);
  }
}

/** Schadensfaktor aus dem Tempo ("Tempo laedt die Waffe auf"). tempo in m/s (waagerecht). */
export function tempoBonus(tempo, konfig = KONFIG) {
  const t = konfig.waffen.tempoBonus;
  if (tempo <= t.abTempo) return 1;
  if (tempo >= t.vollTempo) return t.maxFaktor;
  return 1 + (t.maxFaktor - 1) * (tempo - t.abTempo) / (t.vollTempo - t.abTempo);
}

/** Erfahrungspunkte, die man fuer den Aufstieg von level auf level + 1 braucht. */
export function epFuerLevel(level, konfig = KONFIG) {
  return Math.round(konfig.modi.ep.levelBasis * Math.pow(Math.max(1, level), konfig.modi.ep.levelExponent));
}
