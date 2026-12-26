// Modul oberflaeche: alles in HTML und CSS ueber dem Spielbild (ARCHITEKTUR.md, Abschnitt 10.7).
// Hauptmenue, Charakter erstellen, Einstellungen, Tastenuebersicht, HUD, Pause, Rundenende.
//
// Aufbau des Ordners:
//   index.js          Einstieg, Bildschirme nach Phase, Pause, Zeigersperre
//   stil.js           Stilblatt (Klassen mit Vorsatz "ob-")
//   dom.js            Bauhelfer und sparsame Schreiber fuer das HUD
//   texte.js          Texte und Zahlenformen (ohne DOM, in Node pruefbar)
//   daten.js          Schreiblogik fuer einstellungen und charakter (ohne DOM, in Node pruefbar)
//   menue.js          Hauptmenue, Pause, Rundenende
//   editor.js         Charakter erstellen, vorschau.js: drehbare Figur in eigener Leinwand
//   einstellungen.js  Einstellungen
//   tasten.js         Tastenuebersicht aus KONFIG.eingabe
//   hud.js            Anzeige im Spiel
//
// Kopflos (Node) gibt es kein DOM: Das Modul existiert, tut aber nichts.

import { E } from '../kern/index.js';
import { stilText } from './stil.js';
import { erzeugeBaukasten, sicht, zeige } from './dom.js';
import { erzeugeEinstellLogik, erzeugeCharakterLogik } from './daten.js';
import { baueHintergrund, baueHauptmenue, bauePause, baueEnde } from './menue.js';
import { baueEditor } from './editor.js';
import { baueEinstellungen } from './einstellungen.js';
import { baueTasten } from './tasten.js';
import { baueHud } from './hud.js';

/** Eigene Abstimmwerte (Abschnitt oberflaeche von KONFIG). */
export const ABSTIMMUNG = {
  oberflaeche: {
    stilDauer: 1.9,               // s, so lange steht eine Stilaktion in der Liste
    bannerDauer: 2.3,             // s, grosse Einblendung (Welle, Level)
    schadensRichtungDauer: 1.4,   // s, Anzeige, woher der Schaden kam
    schadensZahlDauer: 0.9,       // s, Schadenszahl neben dem Fadenkreuz (Treffer in dieser Zeit zaehlen zusammen)
    zielfernrohrAb: 0.82,         // ab diesem Wert von waffen.zielen erscheint die Blende
    lebenNiedrigAnteil: 0.3,      // unter diesem Anteil blinkt die Lebensanzeige
    komboVerlorenAb: 3,           // erst ab dieser Kombo wird der Verlust gemeldet
    nameMaxLaenge: 16,            // Zeichen im Namen der Figur
    vorschauDrehung: 0.5,         // rad/s, die Figur im Editor dreht sich von selbst
  },
};

export function erzeuge(ctx) {
  if (ctx.kopflos || !ctx.dom) return { name: 'oberflaeche' };

  const { zustand, konfig, ereignisse, eingabe } = ctx;
  const wurzel = ctx.dom.oberflaeche;
  const dok = wurzel.ownerDocument;
  const fenster = dok.defaultView || null;

  const stil = dok.createElement('style');
  stil.textContent = stilText(konfig.palette);
  dok.head.appendChild(stil);
  wurzel.classList.add('ob-wurzel');

  const nKlick = { art: 'klick' };
  function klick(art) { nKlick.art = art; ereignisse.sende(E.MENUE_KLICK, nKlick); }
  const bau = erzeugeBaukasten(dok, klick);

  // Gespeicherte Werte pruefen (der Kern laedt sie ungeprueft in den Zustand).
  const einstellLogik = erzeugeEinstellLogik(ctx);
  const charakterLogik = erzeugeCharakterLogik(ctx);
  einstellLogik.bereinige();
  charakterLogik.bereinige();

  let unter = null;               // offenes Feld: 'charakter' | 'einstellungen' | 'tasten' | null
  let uebersicht = false;         // Taste "uebersicht" wird im Spiel gehalten
  let lesenGezeigt = false;
  let sperreVerlorenUm = -1e9;    // ms, wann die Zeigersperre im Spiel verloren ging

  function jetzt() { return fenster && fenster.performance ? fenster.performance.now() : Date.now(); }
  function loeseFokus() {
    const aktiv = dok.activeElement;
    if (aktiv && aktiv !== dok.body && typeof aktiv.blur === 'function') aktiv.blur();
  }

  // ---- Aktionen der Knoepfe: Start, Weiter und Nochmal sperren die Maus im selben Klick ----
  function starte(modus) { ctx.spiel.starte(modus); eingabe.sperreZeiger(); }
  function weiter() { ctx.spiel.pausiere(false); eingabe.sperreZeiger(); }
  function neustart() {
    ctx.spiel.neustart();
    if (zustand.phase === 'spiel') eingabe.sperreZeiger(); else ctx.spiel.zumMenue();
  }
  function zumMenue() { ctx.spiel.zumMenue(); }

  // ---- Aufbau, von hinten nach vorn ----
  const hintergrund = sicht(baueHintergrund(bau, wurzel), 'block');
  const hud = baueHud({ ctx, bau, wurzel });
  const hudSicht = sicht(hud.el, 'block');
  const schleier = sicht(bau.el('div', 'ob-schleier', '', wurzel), 'block');
  const haupt = baueHauptmenue({ ctx, bau, wurzel, starte, oeffne });
  const hauptSicht = sicht(haupt.el, 'flex');
  const pause = bauePause({ bau, wurzel, weiter, neustart, oeffne, zumMenue });
  const pauseSicht = sicht(pause.el, 'flex');
  const ende = baueEnde({ bau, wurzel, neustart, zumMenue });
  const endeSicht = sicht(ende.el, 'flex');
  const einstellungen = baueEinstellungen({ ctx, bau, wurzel, logik: einstellLogik, klick, zurueck: schliesse });
  const tasten = baueTasten({ ctx, bau, wurzel, zurueck: schliesse });
  const editor = baueEditor({ ctx, bau, wurzel, logik: charakterLogik, klick, zurueck: schliesse });
  const felder = { charakter: editor, einstellungen, tasten };
  const feldSicht = { charakter: sicht(editor.el, 'flex'), einstellungen: sicht(einstellungen.el, 'flex'), tasten: sicht(tasten.el, 'flex') };

  /** Zeigt die Bildschirme passend zu Phase und offenem Feld. */
  function zeigeAlles() {
    const phase = zustand.phase;
    const lesen = phase === 'spiel' && uebersicht && !unter;
    lesenGezeigt = lesen;
    zeige(hintergrund, phase === 'menue');
    zeige(hudSicht, phase === 'spiel' || phase === 'pause');
    zeige(schleier, phase === 'pause' || phase === 'ende');
    zeige(hauptSicht, phase === 'menue' && !unter);
    zeige(pauseSicht, phase === 'pause' && !unter);
    zeige(endeSicht, phase === 'ende');
    zeige(feldSicht.charakter, unter === 'charakter');
    zeige(feldSicht.einstellungen, unter === 'einstellungen');
    tasten.setzeNurLesen(lesen);
    zeige(feldSicht.tasten, unter === 'tasten' || lesen);
  }

  /** Oeffnet ein Feld ueber dem Hauptmenue oder der Pause. */
  function oeffne(name) {
    if (!felder[name] || unter === name) return;
    if (name === 'charakter' && zustand.phase !== 'menue') return;
    if (unter) felder[unter].schliesse();
    unter = name;
    felder[name].oeffne();
    zeigeAlles();
  }

  /** Schliesst das offene Feld. */
  function schliesse() {
    if (!unter) return;
    felder[unter].schliesse();
    unter = null;
    if (zustand.phase === 'menue') haupt.aktualisiere();
    zeigeAlles();
  }

  // ---- Ereignisse ----
  ereignisse.an(E.PHASE_GEAENDERT, ({ zu }) => {
    if (unter) { felder[unter].schliesse(); unter = null; }
    uebersicht = false;
    if (zu === 'menue') { hud.zuruecksetzen(); haupt.aktualisiere(); }
    if (zu === 'spiel') { loeseFokus(); hud.setzeModus(zustand.modus); }
    if (zu === 'ende') ende.fuelle(zustand.runde.ergebnis);
    zeigeAlles();
  });
  ereignisse.an(E.RUNDE_START, ({ modus }) => { hud.setzeModus(modus); });
  ereignisse.an(E.RUNDE_ENDE, ({ ergebnis }) => { ende.fuelle(ergebnis); });
  // Geht die Zeigersperre im Spiel verloren (Esc, Fensterwechsel), wird pausiert. Nie im Autopilot.
  ereignisse.an(E.EINGABE_SPERRE, ({ gesperrt }) => {
    if (gesperrt || zustand.phase !== 'spiel' || eingabe.autopilotAktiv) return;
    sperreVerlorenUm = jetzt();
    ctx.spiel.pausiere(true);
  });

  // ---- Pause ueber die Tastatur (in der Pause laufen keine Schritte, also eigener Hoerer) ----
  function istTextfeld(ziel) {
    return !!ziel && ((ziel.tagName === 'INPUT' && ziel.type !== 'range') || ziel.tagName === 'TEXTAREA');
  }
  dok.addEventListener('keydown', (e) => {
    if (e.repeat || konfig.eingabe.tasten.pause.indexOf(e.code) < 0) return;
    if (istTextfeld(e.target) && e.code !== 'Escape') return;   // im Namensfeld ist die Pausentaste ein Buchstabe
    if (unter) {
      klick('zurueck');
      schliesse();
      return;
    }
    if (zustand.phase === 'spiel') {
      if (!eingabe.autopilotAktiv) ctx.spiel.pausiere(true);
    } else if (zustand.phase === 'pause') {
      // Dieselbe Esc-Taste, die eben die Maus freigegeben und pausiert hat, setzt nicht sofort wieder fort.
      if (e.code === 'Escape' && jetzt() - sperreVerlorenUm < 350) return;
      klick('start');
      weiter();
    }
  });

  // Klick ins Spielbild ohne Sperre: Maus fangen.
  ctx.dom.leinwand.addEventListener('click', () => {
    if (zustand.phase === 'spiel' && !eingabe.zeigerGesperrt && !eingabe.autopilotAktiv) eingabe.sperreZeiger();
  });

  function misst() {
    const h = (ctx.dom.behaelter && ctx.dom.behaelter.clientHeight) || (fenster && fenster.innerHeight) || 720;
    hud.setzeHoehe(h);
  }
  if (fenster) fenster.addEventListener('resize', misst);
  misst();
  zeigeAlles();

  return {
    name: 'oberflaeche',
    starte(info) { hud.setzeModus(info && info.modus); },
    /** Nur die Flanke der Tastenuebersicht: Eingaben gelten nur im Schritt. */
    schritt() { uebersicht = eingabe.gedrueckt('uebersicht'); },
    bild(dtEcht) {
      if ((zustand.phase === 'spiel' && uebersicht && !unter) !== lesenGezeigt) zeigeAlles();
      hud.bild(dtEcht);
      if (unter === 'charakter') editor.bild(dtEcht);
    },
    /** Oeffnet 'charakter', 'einstellungen' oder 'tasten'. */
    oeffne,
    /** Schliesst das offene Feld. */
    schliesse,
    /** Name des offenen Felds oder null. */
    get offen() { return unter; },
    /** Zeigt eine kurze Meldung im HUD (gleichwertig zu E.HINWEIS). */
    zeigeHinweis: hud.zeigeHinweis,
  };
}
