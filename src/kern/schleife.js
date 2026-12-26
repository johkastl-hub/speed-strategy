// Hauptschleife mit festem Zeitschritt (60 Hz) und Zeitskala fuer die Zeitlupe. Ohne three, ohne DOM.
//
// - Die Simulation laeuft in festen Schritten von KONFIG.kern.schritt Sekunden ECHTZEIT (60 je Sekunde).
// - Jeder Schritt bekommt dt = schritt mal zeitskala (Spielzeit). Module rechnen immer mit dem uebergebenen dt.
// - Schritte laufen nur in der Phase 'spiel'. Bilder (bild) laufen im Browser immer.

import { E } from './ereignisse.js';

/**
 * @param {{ zustand: object, ereignisse: object, konfig: object,
 *           schritt: (dt: number, dtEcht: number) => void,
 *           bild?: (dtEcht: number, alpha: number) => void }} teile
 */
export function erzeugeSchleife({ zustand, ereignisse, konfig, schritt, bild }) {
  const FEST = konfig.kern.schritt;
  let stau = 0;
  let zielSkala = 1;
  let rueckkehrBei = Infinity;   // echtzeit, bei der die Zeitskala von selbst auf 1 zurueckgeht
  const nSkala = { wert: 1, ziel: 1 };

  function fuehreSkalaNach() {
    if (zustand.echtzeit >= rueckkehrBei) {
      rueckkehrBei = Infinity;
      zielSkala = 1;
      nSkala.wert = zustand.zeitskala; nSkala.ziel = 1;
      ereignisse.sende(E.ZEITSKALA_GEAENDERT, nSkala);
    }
    if (zustand.zeitskala !== zielSkala) {
      const rate = FEST / Math.max(0.001, konfig.kern.zeitskalaUebergang);
      const d = zielSkala - zustand.zeitskala;
      zustand.zeitskala = Math.abs(d) <= rate ? zielSkala : zustand.zeitskala + Math.sign(d) * rate;
    }
  }

  function einSchritt() {
    fuehreSkalaNach();
    const dt = FEST * zustand.zeitskala;
    zustand.tick++;
    zustand.echtzeit += FEST;
    zustand.zeit += dt;
    schritt(dt, FEST);
  }

  return {
    /** Fester Zeitschritt in Sekunden. */
    FEST,

    /**
     * Setzt die Zeitskala (weich ueber kern.zeitskalaUebergang). NUR modi ruft das auf.
     * @param {number} wert  0.05 bis 2; 1 = normal, 0.35 = Zeitlupe
     * @param {number} [dauerEcht]  Sekunden Echtzeit, danach von selbst zurueck auf 1 (0 = bleibt)
     */
    setzeZeitskala(wert, dauerEcht = 0) {
      zielSkala = Math.min(2, Math.max(0.05, wert));
      rueckkehrBei = dauerEcht > 0 ? zustand.echtzeit + dauerEcht : Infinity;
      nSkala.wert = zustand.zeitskala; nSkala.ziel = zielSkala;
      ereignisse.sende(E.ZEITSKALA_GEAENDERT, nSkala);
    },

    /**
     * Setzt die Zeitskala sofort auf 1 (Rundenstart, Menue). War sie veraendert, kommt E.ZEITSKALA_GEAENDERT,
     * damit der Ton nicht in der Zeitlupe haengen bleibt.
     */
    setzeZeitskalaZurueck() {
      const war = zustand.zeitskala !== 1 || zielSkala !== 1;
      zielSkala = 1; rueckkehrBei = Infinity; zustand.zeitskala = 1; stau = 0;
      if (war) { nSkala.wert = 1; nSkala.ziel = 1; ereignisse.sende(E.ZEITSKALA_GEAENDERT, nSkala); }
    },

    /** Zielwert der Zeitskala. */
    get zielSkala() { return zielSkala; },

    /**
     * Browser: einmal je Bild aufrufen. Fuehrt die faelligen Schritte aus und danach bild(dtEcht, alpha).
     * @param {number} dtEcht  vergangene Echtzeit seit dem letzten Aufruf in Sekunden
     * @param {number} [maxSchritte]  Hoechstzahl Schritte in diesem Aufruf (Standard kern.maxSchritteJeBild).
     *   Der Autopilot im Browser erlaubt mehr, damit die Simulation auch bei gedrosselter Bildrate in Echtzeit laeuft.
     * @returns {number} Zahl der ausgefuehrten Schritte
     */
    vor(dtEcht, maxSchritte = konfig.kern.maxSchritteJeBild) {
      let n = 0;
      if (zustand.phase === 'spiel') {
        stau += Math.min(dtEcht, maxSchritte * FEST);
        while (stau >= FEST && n < maxSchritte && zustand.phase === 'spiel') {
          einSchritt();
          stau -= FEST;
          n++;
        }
        if (stau > FEST) stau = 0;
      } else {
        stau = 0;
      }
      if (bild) bild(dtEcht, zustand.phase === 'spiel' ? stau / FEST : 1);
      return n;
    },

    /**
     * Kopflos: fuehrt genau n Schritte aus (ohne bild). Haelt an, sobald die Phase nicht mehr 'spiel' ist.
     * @returns {number} Zahl der ausgefuehrten Schritte
     */
    schritte(n) {
      let i = 0;
      for (; i < n && zustand.phase === 'spiel'; i++) einSchritt();
      return i;
    },

    /** Kopflos: laeuft die angegebene Echtzeit in Sekunden (60 Schritte je Sekunde). */
    laufe(sekunden) { return this.schritte(Math.round(sekunden / FEST)); },
  };
}
