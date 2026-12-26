// Abstimmwerte des Moduls bewegung. Der Kern mischt sie vor erzeuge(ctx) tief in KONFIG ein
// (Abschnitte bewegung, flug, kamera). Vorhandene Schluessel bleiben erhalten, hier stehen nur
// geaenderte Werte und Ergaenzungen. Gelesen wird zur Laufzeit ueber ctx.konfig.
//
// Einheiten: Meter, Sekunden, m/s, m/s2, Raten in 1/s, Winkel in Grad nur mit "Grad" im Namen.

export const ABSTIMMUNG = {
  bewegung: {
    bodenHaftung: 0.4,          // m: haelt auch auf Treppen mit 0,35 m Stufen am Boden
    stopTempo: 3,               // m/s: darunter bremst die Reibung gleichmaessig (kein endloses Ausrollen)
    schwungReibung: 1.3,        // 1/s: so langsam baut sich Tempo UEBER dem Lauftempo am Boden ab
    schwungAbbau: 1.0,          // m/s2: fester Anteil dazu
    schwungLenkung: 9,          // 1/s: so schnell folgt die Laufrichtung bei hohem Tempo der Eingabe
    luftStufe: 0.3,             // m: Kante, die man im Fallen noch mitnimmt (verzeiht knappe Spruenge)
    sprungMinZeit: 0.1,         // s: so lange steigt jeder Sprung mindestens, bevor fruehes Loslassen kuerzt
    landeTempoMin: 2,           // m/s: ab dieser Fallgeschwindigkeit gibt es ein Landeereignis
    augenRate: 18,              // 1/s: Angleichen der Augenhoehe beim Ducken und Aufstehen
    stufenGlaettung: 16,        // 1/s: Angleichen der Augenhoehe auf Treppen
    rutschen: {
      reibung: 0.7,             // 1/s: Rutschen traegt weiter
      endTempo: 4.5,            // m/s: darunter endet das Rutschen
      minDauer: 0.3,            // s: so lange rutscht auch ein kurzer Tipp
      schubSperre: 1.0,         // s zwischen zwei Startschueben (kein endloses Aufschaukeln)
    },
    wandlauf: {
      beschleunigung: 30,       // m/s2 bis zum Zieltempo entlang der Wand
      abbau: 1.5,               // m/s2 Abbau von Tempo ueber dem Zieltempo
      steigDaempfung: 2.5,      // 1/s: senkrechtes Tempo klingt ab (flacher Bogen statt Sturz)
      maxSteigTempo: 5,         // m/s nach oben beim Beginn
      fallFaktorStart: 0.3,     // Faktor auf die Fallgeschwindigkeit beim Beginn
      haftTempo: 1.5,           // m/s zur Wand hin, solange ein Spalt bleibt
      koyote: 0.15,             // s: Wandsprung gelingt noch kurz nach dem Ende der Wand
      loslassZeit: 0.2,         // s von der Wand weg lenken loest
      minRest: 0.3,             // s Restzeit, die fuer einen neuen Beginn an derselben Wand noetig ist
      sinkAb: 0.55,             // Anteil der Dauer, ab dem man an der Wand langsam sinkt (bis schwerkraft mal schwerkraftFaktor in m/s)
    },
    haken: {
      schwerkraftFaktor: 0.35,  // am Haken zieht die Schwerkraft schwaecher
      querDaempfung: 1.2,       // 1/s: Tempo quer zum Seil klingt ab (man kommt an, statt zu kreisen)
      endSprung: 6.5,           // m/s nach oben, wenn der Haken am Ziel von selbst loest (ueber die Kante)
      fehlSperre: 0.35,         // s nach einem Fehlwurf
      minAbstand: 2.5,          // m: naeher greift der Haken nicht
      kantenHilfe: 3.2,         // m: liegt die Oberkante des gegriffenen Koerpers beim Loesen hoechstens so weit ueber den Fuessen, reicht der Schwung hinauf
    },
  },
  flug: {
    mindestStart: 8,            // Energie, die zum Starten noetig ist (kein Flattern bei fast leerem Speicher)
    startVerzoegerung: 0.15,    // s in der Luft, bevor gehaltenes Springen Schub gibt (ein Tipp bleibt ein Sprung)
    deckeUeberGrenze: 8,        // m ueber grenzen.max.y endet der Schub
    deckeWeich: 4,              // m, ueber die der Schub davor ausklingt
    randZugabe: 0.5,            // m ausserhalb der Kartengrenzen steht eine unsichtbare Wand (nur fuer Flieger wichtig)
    geraete: {
      jetpack: {
        fallHilfe: 1.5,         // Faktor auf den Schub im Fallen (faengt Stuerze ab)
      },
      hoverboard: {
        bremse: 0.8,            // 1/s ohne Eingabe: das Brett gleitet aus
        lenkung: 6,             // 1/s Richtungswechsel bei Uebertempo
        abbau: 1.0,             // 1/s Abbau von Tempo ueber dem Bretttempo
        federRate: 4,           // 1/s: zieht das Brett auf die Schwebehoehe
        federMax: 10,           // m/s: so schnell hebt die Feder hoechstens
        vertikalRate: 12,       // 1/s: Angleichen der Steig- und Sinkgeschwindigkeit
        bodenNah: 0.8,          // m ueber der Schwebehoehe: darunter zieht es das Brett zurueck, darueber haelt es die Hoehe
        vorausZeit: 0.35,       // s: so weit voraus tastet das Brett nach Hindernissen (Kisten, Stufen)
      },
      raketenschuhe: {
        verbrauch: 16,          // je Sekunde beim Gleiten (der Stoss kostet stossKosten)
        gleitFallTempo: 4,      // m/s: so schnell sinkt man beim Gleiten hoechstens
        gleitRate: 6,           // 1/s: Abbremsen auf das Gleittempo
        stossDauer: 0.25,       // s: so lange gilt der Stoss als Flug (Schubeffekt, Ton)
      },
    },
  },
  kamera: {
    boardNeigungGrad: 7,        // Neigung in die Kurve auf dem Hoverboard
    seitNeigungGrad: 1.2,       // leichte Neigung beim Seitwaertslaufen
    todNeigungGrad: 18,         // Kamera kippt, wenn der Spieler faellt
    todAugenhoehe: 0.45,        // m
    landeNickenMax: 0.07,       // rad, Obergrenze fuer das Nicken bei der Landung
    landeTiefe: 0.012,          // m Einsinken je m/s Fallgeschwindigkeit
    landeTiefeMax: 0.16,        // m
    landeRate: 11,              // 1/s Abklingen
    sichtfeldMaxGrad: 135,
  },
};
