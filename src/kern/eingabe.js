// Eingabe-Abstraktion: eine Schnittstelle fuer Tastatur und Maus (Browser) und fuer Skript-Eingabe
// (Kopflos-Betrieb und Autopilot). Module fragen nur AKTIONEN ab, nie Tasten.
//
// Ablauf je Simulationsschritt (macht der Kern): laufeAutopilot(dt), dann schrittBeginn().
// Danach gelten fuer genau diesen Schritt:
//   gedrueckt(aktion)        Aktion wird gehalten (auch ein kurzer Tipp zaehlt einen Schritt lang)
//   ebenGedrueckt(aktion)    Aktion wurde seit dem letzten Schritt neu gedrueckt (Flanke)
//   ebenLosgelassen(aktion)  Aktion wurde seit dem letzten Schritt losgelassen

import { E } from './ereignisse.js';

/**
 * @param {{ konfig: object, zustand: object, ereignisse: object, kopflos: boolean,
 *           element?: HTMLElement|null, fenster?: Window|null }} teile
 *   element: Flaeche fuer die Zeigersperre (die Leinwand). Im Kopflos-Betrieb null.
 */
export function erzeugeEingabe({ konfig, zustand, ereignisse, kopflos, element = null, fenster = null }) {
  const AKTIONEN = Object.keys(konfig.eingabe.tasten);
  /** Taste -> Liste von Aktionen */
  const belegung = new Map();
  for (const aktion of AKTIONEN) {
    for (const taste of konfig.eingabe.tasten[aktion]) {
      if (!belegung.has(taste)) belegung.set(taste, []);
      belegung.get(taste).push(aktion);
    }
  }

  const roh = Object.create(null);        // Geraete: Aktion gehalten (Zaehler, weil zwei Tasten dieselbe Aktion halten koennen)
  const skriptHalt = Object.create(null); // Skript: Aktion gehalten
  const druckZ = Object.create(null);     // neue Druecke seit dem letzten Schritt
  const losZ = Object.create(null);       // Loslassen seit dem letzten Schritt
  const halt = Object.create(null);       // gueltig im laufenden Schritt
  const eben = Object.create(null);
  const los = Object.create(null);
  const tastenUnten = new Set();          // gedrueckte Tasten (gegen Tastenwiederholung)
  for (const a of AKTIONEN) { roh[a] = 0; skriptHalt[a] = false; druckZ[a] = 0; losZ[a] = 0; halt[a] = false; eben[a] = false; los[a] = false; }

  let blickGier = 0, blickNick = 0;       // aufgelaufene Blickaenderung in rad
  let gesperrt = false;
  let autopilot = null;
  let autopilotZeit = 0;
  let ersteGeste = false;
  const abbau = [];

  function kenne(aktion) {
    if (!(aktion in roh)) throw new Error('Unbekannte Aktion "' + aktion + '". Aktionen stehen in KONFIG.eingabe.tasten.');
  }

  // ---- Abfragen ----
  function gedrueckt(aktion) { kenne(aktion); return halt[aktion]; }
  function ebenGedrueckt(aktion) { kenne(aktion); return eben[aktion]; }
  function ebenLosgelassen(aktion) { kenne(aktion); return los[aktion]; }

  /**
   * Laufrichtung aus den vier Richtungsaktionen.
   * @returns {{ x: number, y: number }} x: rechts (+1) minus links (-1); y: vor (+1) minus zurueck (-1). Nicht normiert.
   */
  function achse(aus = { x: 0, y: 0 }) {
    aus.x = (halt.rechts ? 1 : 0) - (halt.links ? 1 : 0);
    aus.y = (halt.vor ? 1 : 0) - (halt.zurueck ? 1 : 0);
    return aus;
  }

  /**
   * Holt die seit dem letzten Aufruf aufgelaufene Blickaenderung ab und setzt sie auf null.
   * NUR bewegung ruft das auf (in schritt und in bild).
   * @returns {{ gier: number, nick: number }} rad; gier positiv = nach links, nick positiv = nach oben.
   *   Mausempfindlichkeit aus den Einstellungen ist schon eingerechnet.
   */
  function nimmBlick(aus = { gier: 0, nick: 0 }) {
    aus.gier = blickGier; aus.nick = blickNick;
    blickGier = 0; blickNick = 0;
    return aus;
  }

  // ---- Takt (ruft der Kern) ----
  function schrittBeginn() {
    for (let i = 0; i < AKTIONEN.length; i++) {
      const a = AKTIONEN[i];
      eben[a] = druckZ[a] > 0;
      los[a] = losZ[a] > 0;
      halt[a] = roh[a] > 0 || skriptHalt[a] || eben[a];
      druckZ[a] = 0; losZ[a] = 0;
    }
  }

  function laufeAutopilot(dt) {
    if (!autopilot) return;
    autopilotZeit += dt;
    autopilot({ zeit: autopilotZeit, dt, zustand, eingabe: skript, konfig });
  }

  // ---- Skript-Eingabe (Kopflos und Autopilot), gleiche Wirkung wie Tasten ----
  const skript = {
    /** Haelt eine Aktion gedrueckt, bis lasse(aktion) kommt. */
    druecke(aktion) { kenne(aktion); if (!skriptHalt[aktion]) { skriptHalt[aktion] = true; druckZ[aktion]++; } },
    lasse(aktion) { kenne(aktion); if (skriptHalt[aktion]) { skriptHalt[aktion] = false; losZ[aktion]++; } },
    /** Setzt den Haltezustand (true/false) ohne doppelte Flanken. */
    halte(aktion, an) { if (an) skript.druecke(aktion); else skript.lasse(aktion); },
    /** Kurzer Tipp: gedrueckt und gleich wieder losgelassen (zaehlt genau einen Schritt). */
    tippe(aktion) { kenne(aktion); druckZ[aktion]++; losZ[aktion]++; },
    /** Dreht den Blick um die angegebenen Winkel in rad (gier positiv = links, nick positiv = hoch). */
    blick(dGier, dNick = 0) { blickGier += dGier; blickNick += dNick; },
    lasseAlle() { for (const a of AKTIONEN) skript.lasse(a); },
  };

  // ---- Geraete (nur Browser) ----
  function geraetDruck(taste) {
    const aktionen = belegung.get(taste);
    if (!aktionen) return false;
    for (const a of aktionen) { roh[a]++; druckZ[a]++; }
    return true;
  }
  function geraetLos(taste) {
    const aktionen = belegung.get(taste);
    if (!aktionen) return false;
    for (const a of aktionen) { if (roh[a] > 0) { roh[a]--; losZ[a]++; } }
    return true;
  }
  function geraetTipp(taste) {
    const aktionen = belegung.get(taste);
    if (!aktionen) return false;
    for (const a of aktionen) { druckZ[a]++; losZ[a]++; }
    return true;
  }
  function allesLos() {
    for (const taste of tastenUnten) geraetLos(taste);
    tastenUnten.clear();
    for (const a of AKTIONEN) roh[a] = 0;
  }
  function meldeGeste() {
    if (ersteGeste) return;
    ersteGeste = true;
    ereignisse.sende(E.EINGABE_ERSTE_GESTE, {});
  }

  if (!kopflos && fenster) {
    const dok = fenster.document;
    const hoere = (ziel, name, fn, opt) => { ziel.addEventListener(name, fn, opt); abbau.push(() => ziel.removeEventListener(name, fn, opt)); };
    const inTextfeld = (e) => {
      const t = e.target;
      return !!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable));
    };

    hoere(fenster, 'keydown', (e) => {
      meldeGeste();
      if (inTextfeld(e)) return;
      if (belegung.has(e.code) && (gesperrt || zustand.phase === 'spiel')) e.preventDefault();
      if (e.repeat || tastenUnten.has(e.code)) return;
      tastenUnten.add(e.code);
      geraetDruck(e.code);
    });
    hoere(fenster, 'keyup', (e) => {
      if (!tastenUnten.has(e.code)) return;
      tastenUnten.delete(e.code);
      geraetLos(e.code);
    });
    hoere(dok, 'mousedown', (e) => {
      meldeGeste();
      if (!gesperrt) return;          // Klicks auf Menues sind keine Schuesse
      const taste = 'Maus' + e.button;
      if (tastenUnten.has(taste)) return;
      tastenUnten.add(taste);
      geraetDruck(taste);
      e.preventDefault();
    });
    hoere(dok, 'mouseup', (e) => {
      const taste = 'Maus' + e.button;
      if (!tastenUnten.has(taste)) return;
      tastenUnten.delete(taste);
      geraetLos(taste);
    });
    hoere(dok, 'mousemove', (e) => {
      if (!gesperrt) return;
      const k = konfig.eingabe.radJePixel * (zustand.einstellungen.empfindlichkeit || 1);
      // Einzelne Ausreisser mancher Browser nach dem Sperren abfangen.
      const mx = Math.max(-400, Math.min(400, e.movementX || 0));
      const my = Math.max(-400, Math.min(400, e.movementY || 0));
      blickGier -= mx * k;
      blickNick -= my * k;
    });
    hoere(dok, 'wheel', (e) => {
      if (!gesperrt) return;
      geraetTipp(e.deltaY < 0 ? 'RadHoch' : 'RadRunter');
    }, { passive: true });
    hoere(dok, 'contextmenu', (e) => { if (gesperrt || zustand.phase === 'spiel') e.preventDefault(); });
    hoere(dok, 'pointerlockchange', () => {
      const jetzt = !!element && dok.pointerLockElement === element;
      if (jetzt === gesperrt) return;
      gesperrt = jetzt;
      if (!gesperrt) allesLos();
      ereignisse.sende(E.EINGABE_SPERRE, { gesperrt });
    });
    hoere(fenster, 'blur', allesLos);
  }

  return {
    /** Liste aller Aktionsnamen. */
    AKTIONEN,
    gedrueckt, ebenGedrueckt, ebenLosgelassen, achse, nimmBlick,
    schrittBeginn, laufeAutopilot,
    skript,

    /** true, wenn Spieleingaben ankommen: Zeigersperre, Autopilot oder Kopflos-Betrieb. */
    get aktiv() { return kopflos || !!autopilot || gesperrt; },
    /** true, wenn die Maus im Browser gesperrt ist. */
    get zeigerGesperrt() { return gesperrt; },
    /** true, wenn ein Autopilot die Figur steuert. */
    get autopilotAktiv() { return !!autopilot; },

    /** Bittet um die Zeigersperre (nur nach einer Nutzergeste, etwa im Klick auf "Start"). Ohne Wirkung im Autopilot. */
    sperreZeiger() {
      if (kopflos || autopilot || !element || gesperrt) return;
      try {
        const zusage = element.requestPointerLock();
        if (zusage && typeof zusage.catch === 'function') zusage.catch(() => {});
      } catch { /* Browser verweigert: der Nutzer klickt noch einmal */ }
    },
    /** Gibt die Maus wieder frei. */
    loeseZeiger() {
      if (kopflos || !fenster) return;
      try { if (fenster.document.pointerLockElement) fenster.document.exitPointerLock(); } catch { /* egal */ }
    },

    /**
     * Setzt oder loescht den Autopiloten. fn wird vor jedem Schritt gerufen:
     * fn({ zeit, dt, zustand, eingabe, konfig }) mit eingabe = Skript-Schnittstelle (druecke, lasse, halte, tippe, blick).
     */
    setzeAutopilot(fn) {
      autopilot = fn || null;
      autopilotZeit = 0;
      if (!autopilot) skript.lasseAlle();
    },

    /** Loest alle gehaltenen Aktionen (Rundenwechsel). */
    lasseAlles() { allesLos(); skript.lasseAlle(); blickGier = 0; blickNick = 0; },

    /** Entfernt alle Browser-Hoerer. */
    entsorge() { for (const fn of abbau) fn(); abbau.length = 0; },
  };
}
