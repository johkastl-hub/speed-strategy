// Ereignisbus und die verbindliche Liste aller Ereignisnamen. Ohne DOM.
//
// Regeln:
// - Zustellung sofort und der Reihe nach (synchron), in der Reihenfolge der Anmeldung.
// - Nutzlasten gelten nur waehrend des Aufrufs. Hoerer duerfen sie weder behalten noch veraendern.
//   Wer Werte spaeter braucht, kopiert sie (Sender duerfen ihre Nutzlast-Objekte wiederverwenden).
// - Faellt in einem Hoerer eine Ausnahme, laufen die uebrigen Hoerer weiter. Der Fehler landet in der
//   Fehlerliste des Kontexts (ctx.fehler) und im Browser im Fehlerkasten.
// - Nur Namen aus der Tabelle E senden. Modulinterne Ereignisse beginnen mit "intern:".

/**
 * Alle Ereignisnamen. Nutzlasten, Sender und Hoerer stehen in ARCHITEKTUR.md, Abschnitt "Ereignisse".
 * Kurzform hier als Kommentar: { Nutzlast }  Sender
 */
export const E = Object.freeze({
  // ---- Kern und Spielablauf (Sender: kern) ----
  PHASE_GEAENDERT: 'phase:geaendert',             // { von, zu }
  RUNDE_START: 'runde:start',                     // { modus }
  RUNDE_ENDE: 'runde:ende',                       // { ergebnis }   ausgeloest durch modi ueber ctx.spiel.beendeRunde
  SCHADEN_ERLITTEN: 'schaden:erlitten',           // { ziel, quelle, menge, zone, waffe, art, punkt, normale, richtung, getoetet, rest }
  WESEN_GEHEILT: 'wesen:geheilt',                 // { wesen, menge }
  WESEN_TOT: 'wesen:tot',                         // { wesen, quelle, waffe, zone, art, punkt, richtung }
  ZEITSKALA_GEAENDERT: 'zeitskala:geaendert',     // { wert, ziel }
  EINGABE_ERSTE_GESTE: 'eingabe:ersteGeste',      // {}            erster Klick oder Tastendruck (Ton darf starten)
  EINGABE_SPERRE: 'eingabe:sperre',               // { gesperrt }  Zeigersperre gewonnen oder verloren
  FEHLER: 'fehler',                               // { text, quelle }

  // ---- welt ----
  WELT_GELADEN: 'welt:geladen',                   // { name, daten }
  WELT_ENTLADEN: 'welt:entladen',                 // { name }
  KISTE_ZERSTOERT: 'kiste:zerstoert',             // { pos, halb, wesen }

  // ---- bewegung ----
  SPIELER_SPRUNG: 'spieler:sprung',               // { art: 'boden'|'wand'|'luft', pos }
  SPIELER_LANDUNG: 'spieler:landung',             // { fallTempo, pos }
  SPIELER_SCHRITT: 'spieler:schritt',             // { pos, sprint }
  SPIELER_RUTSCHEN_START: 'spieler:rutschenStart',// { pos, tempo }
  SPIELER_RUTSCHEN_ENDE: 'spieler:rutschenEnde',  // { dauer, strecke }
  SPIELER_WANDLAUF_START: 'spieler:wandlaufStart',// { seite: 'links'|'rechts', normale, pos }
  SPIELER_WANDLAUF_ENDE: 'spieler:wandlaufEnde',  // { dauer, strecke, absprung }
  SPIELER_DASH: 'spieler:dash',                   // { richtung, pos }
  SPIELER_HAKEN_START: 'spieler:hakenStart',      // { punkt, koerper }
  SPIELER_HAKEN_ENDE: 'spieler:hakenEnde',        // { dauer }
  SPIELER_HAKEN_FEHL: 'spieler:hakenFehl',        // {}
  SPIELER_SPRUNGFELD: 'spieler:sprungfeld',       // { pos, impuls }
  SPIELER_FLUG_START: 'spieler:flugStart',        // { geraet }
  SPIELER_FLUG_ENDE: 'spieler:flugEnde',          // { geraet, grund: 'aus'|'leer'|'landung' }
  SPIELER_FLUGGERAET: 'spieler:fluggeraet',       // { geraet, neu }
  SPIELER_ABGESTUERZT: 'spieler:abgestuerzt',     // { pos }
  SPIELER_VERSETZT: 'spieler:versetzt',           // { pos }

  // ---- waffen ----
  WAFFE_SCHUSS: 'waffe:schuss',                   // { waffe, start, auge, strahlen: [{ ende, getroffen, normale, koerper, wesen, zone }], leise, tempoBonus }
  WAFFE_LEER: 'waffe:leer',                       // { waffe }
  WAFFE_NACHLADEN: 'waffe:nachladen',             // { waffe, dauer }
  WAFFE_NACHGELADEN: 'waffe:nachgeladen',         // { waffe }
  WAFFE_GEWECHSELT: 'waffe:gewechselt',           // { von, zu }
  WAFFE_MESSER: 'waffe:messer',                   // { getroffen, wesen }
  WAFFE_ZIELEN: 'waffe:zielen',                   // { an, waffe }
  WAFFE_AUFSATZ: 'waffe:aufsatz',                 // { waffe, aufsatz }

  // ---- gegner ----
  GEGNER_ERSCHIENEN: 'gegner:erschienen',         // { wesen, rolle, pos }
  GEGNER_ENTFERNT: 'gegner:entfernt',             // { wesen }
  GEGNER_ALARM: 'gegner:alarm',                   // { wesen }
  GEGNER_ZIELT: 'gegner:zielt',                   // { wesen, an }
  GEGNER_SCHUSS: 'gegner:schuss',                 // { wesen, rolle, start, ende, getroffen, trefferWesen, normale, weltTreffer, abstandSpieler }
  BOSS_PHASE: 'boss:phase',                       // { wesen, phase, schwachstelleOffen }

  // ---- modi ----
  WELLE_PAUSE: 'welle:pause',                     // { welle, dauer }
  WELLE_START: 'welle:start',                     // { welle, boss, anzahl }
  WELLE_GESCHAFFT: 'welle:geschafft',             // { welle, bonus }
  KOMBO_GEAENDERT: 'kombo:geaendert',             // { zahl, faktor }
  KOMBO_VERLOREN: 'kombo:verloren',               // { zahl }
  STIL_AKTION: 'stil:aktion',                     // { art, punkte, text }
  PUNKTE_GEAENDERT: 'punkte:geaendert',           // { punkte, plus }
  ZEITLUPE_START: 'zeitlupe:start',               // { dauer }
  ZEITLUPE_ENDE: 'zeitlupe:ende',                 // {}
  EP_ERHALTEN: 'ep:erhalten',                     // { menge, ep, level }
  LEVEL_AUFSTIEG: 'level:aufstieg',               // { level }
  TRAINING_START: 'training:start',               // {}
  TRAINING_TOR: 'training:tor',                   // { nummer, gesamt, zeit }
  TRAINING_ZIEL: 'training:ziel',                 // { zeit, bestzeit, neueBestzeit }

  // ---- fundstuecke ----
  FUNDSTUECKE_VERTEILT: 'fundstuecke:verteilt',   // { truhen, pakete }
  TRUHE_GEOEFFNET: 'truhe:geoeffnet',             // { id, pos, inhalt }
  FUNDSTUECK_AUFGENOMMEN: 'fundstueck:aufgenommen', // { typ, pos, ... } siehe ARCHITEKTUR.md
  LOCKVOGEL_START: 'lockvogel:start',             // { wesen, pos }
  LOCKVOGEL_ENDE: 'lockvogel:ende',               // { pos, grund: 'zeit'|'zerstoert' }

  // ---- oberflaeche ----
  EINSTELLUNGEN_GEAENDERT: 'einstellungen:geaendert', // { einstellungen }
  CHARAKTER_GEAENDERT: 'charakter:geaendert',     // { charakter }
  MENUE_KLICK: 'menue:klick',                     // { art: 'klick'|'wechsel'|'zurueck'|'start' }

  // ---- alle (jedes Modul darf senden, oberflaeche zeigt an) ----
  HINWEIS: 'hinweis',                             // { text, dauer }
});

const BEKANNT = new Set(Object.values(E));

/**
 * Erzeugt einen Ereignisbus.
 * @param {{ streng?: boolean, beiFehler?: (fehler: Error, name: string) => void }} [optionen]
 *   streng: unbekannte Ereignisnamen werden als Fehler gemeldet (im Test eingeschaltet).
 * @returns {{
 *   an(name: string, hoerer: (daten: any) => void): () => void,
 *   einmal(name: string, hoerer: (daten: any) => void): () => void,
 *   aus(name: string, hoerer: Function): void,
 *   sende(name: string, daten?: any): void,
 *   anzahl(name: string): number,
 *   zaehler: Record<string, number>
 * }}
 */
export function erzeugeEreignisse(optionen = {}) {
  const streng = !!optionen.streng;
  const beiFehler = optionen.beiFehler || ((f) => { throw f; });
  /** @type {Map<string, Function[]>} */
  const hoerer = new Map();
  /** Wie oft welches Ereignis gesendet wurde (fuer Tests und Fehlersuche). */
  const zaehler = Object.create(null);
  const LEER = Object.freeze({});

  function pruefeName(name) {
    if (typeof name !== 'string' || !name) throw new Error('Ereignisname fehlt');
    if (streng && !BEKANNT.has(name) && !name.startsWith('intern:')) {
      beiFehler(new Error('Unbekanntes Ereignis "' + name + '". Namen stehen in src/kern/ereignisse.js (Tabelle E).'), name);
    }
  }

  function an(name, fn) {
    pruefeName(name);
    if (typeof fn !== 'function') throw new Error('Hoerer fuer "' + name + '" ist keine Funktion');
    let liste = hoerer.get(name);
    if (!liste) { liste = []; hoerer.set(name, liste); }
    liste.push(fn);
    return () => aus(name, fn);
  }

  function aus(name, fn) {
    const liste = hoerer.get(name);
    if (!liste) return;
    const i = liste.indexOf(fn);
    // Neue Liste statt splice, damit ein Abmelden waehrend der Zustellung die laufende Schleife nicht stoert.
    if (i >= 0) hoerer.set(name, liste.slice(0, i).concat(liste.slice(i + 1)));
  }

  function einmal(name, fn) {
    const ab = an(name, (daten) => { ab(); fn(daten); });
    return ab;
  }

  function sende(name, daten) {
    pruefeName(name);
    zaehler[name] = (zaehler[name] || 0) + 1;
    const liste = hoerer.get(name);
    if (!liste || liste.length === 0) return;
    const nutzlast = daten === undefined ? LEER : daten;
    for (let i = 0; i < liste.length; i++) {
      try {
        liste[i](nutzlast);
      } catch (fehler) {
        beiFehler(fehler instanceof Error ? fehler : new Error(String(fehler)), name);
      }
    }
  }

  function anzahl(name) { const l = hoerer.get(name); return l ? l.length : 0; }

  return { an, einmal, aus, sende, anzahl, zaehler };
}
