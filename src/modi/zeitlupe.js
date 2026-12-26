// Zeitlupe nach knappem Ausweichen. Ohne DOM, ohne three.
//
// Bedingung (ARCHITEKTUR.md, Abschnitt 9): ein Schuss eines Gegners trifft nicht, fliegt naeher als
// zeitlupe.knappAbstand am Spieler vorbei, der Dash hat hoechstens zeitlupe.dashFenster vorher begonnen
// und die Abklingzeit (Echtzeit) ist vorbei. Dann laeuft die Zeit zeitlupe.dauer Sekunden Echtzeit
// mit zeitlupe.skala. Die Zeitskala selbst fuehrt der Kern (ctx.schleife).

import { E } from '../kern/index.js';

/**
 * @param {object} ctx
 * @param {{ aktiv: boolean }} lage
 * @param {{ stil: Function }} wertung
 */
export function erzeugeZeitlupe(ctx, lage, wertung) {
  const { zustand, konfig, ereignisse } = ctx;
  const Z = zustand.runde.zeitlupe;
  const s = zustand.spieler;
  const M = konfig.modi;
  const nStart = { dauer: 0 };
  const LEER = Object.freeze({});
  let bereitAb = 0;          // zustand.echtzeit, ab der wieder eine Zeitlupe moeglich ist

  function starte() {
    Z.aktiv = false; Z.rest = 0;
    bereitAb = zustand.echtzeit;
  }

  /** Beendet eine laufende Zeitlupe sofort (Rundenende, Menue). */
  function beende() {
    if (!Z.aktiv) { Z.rest = 0; return; }
    Z.aktiv = false; Z.rest = 0;
    ctx.schleife.setzeZeitskala(1);
    ereignisse.sende(E.ZEITLUPE_ENDE, LEER);
  }

  /** Einmal je Simulationsschritt. Die Dauer zaehlt in Echtzeit. */
  function schritt() {
    if (!Z.aktiv) return;
    Z.rest -= ctx.schleife.FEST;
    if (Z.rest <= 0) {
      Z.aktiv = false; Z.rest = 0;
      // Der Kern geht nach der Dauer von selbst auf 1 zurueck. Zur Sicherheit auch von hier.
      if (ctx.schleife.zielSkala !== 1) ctx.schleife.setzeZeitskala(1);
      ereignisse.sende(E.ZEITLUPE_ENDE, LEER);
    }
  }

  ereignisse.an(E.GEGNER_SCHUSS, (d) => {
    if (!lage.aktiv || s.leben.tot || !d || d.getroffen) return;
    const K = M.zeitlupe;
    if (Z.aktiv || zustand.echtzeit < bereitAb) return;
    if (!(d.abstandSpieler < K.knappAbstand)) return;
    if (!(s.dash.aktiv || zustand.zeit - s.dash.zuletzt < K.dashFenster)) return;
    Z.aktiv = true; Z.rest = K.dauer;
    bereitAb = zustand.echtzeit + Math.max(K.dauer, K.abklingzeit);   // Abklingzeit zaehlt ab dem Ausloesen
    ctx.schleife.setzeZeitskala(K.skala, K.dauer);
    nStart.dauer = K.dauer;
    ereignisse.sende(E.ZEITLUPE_START, nStart);
    wertung.stil('knapp', 0, true);
  });

  return { starte, beende, schritt };
}
