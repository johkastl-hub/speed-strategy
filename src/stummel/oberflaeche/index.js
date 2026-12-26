// STUMMEL des Moduls oberflaeche. Erfuellt den Vertrag (ARCHITEKTUR.md, Abschnitt "oberflaeche") und tut sichtbar wenig:
// Hauptmenue mit zwei Knoepfen, eine Textzeile als HUD, Fadenkreuz, Pause, Rundenende.
// Kein Charakter-Editor, keine Einstellungen, keine Tastenuebersicht. Feste Kopie des Stummels: gehoert dem Kern, wird NICHT ersetzt (Ersatz und Testpartner).

import { E } from '../../kern/index.js';

/** Kennzeichen des Stummels. Echte Module exportieren das NICHT. */
export const STUMMEL = true;

export function erzeuge(ctx) {
  // Kopflos gibt es kein DOM: Das Modul existiert, tut aber nichts.
  if (ctx.kopflos || !ctx.dom) return { name: 'oberflaeche' };

  const { zustand, konfig, ereignisse, eingabe } = ctx;
  const P = konfig.palette;
  const wurzel = ctx.dom.oberflaeche;
  const dok = wurzel.ownerDocument;

  const stil = dok.createElement('style');
  stil.textContent = `
    .ob-schirm { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center;
      gap: 14px; background: rgba(13, 9, 32, 0.82); color: ${P.uiText}; text-align: center; }
    .ob-schirm h1 { margin: 0; font-size: 56px; letter-spacing: 3px; color: ${P.uiRand}; text-transform: uppercase; }
    .ob-schirm p { margin: 0; color: ${P.uiGedimmt}; font-size: 18px; }
    .ob-knopf { font: inherit; font-size: 20px; font-weight: 700; color: ${P.uiText}; background: ${P.uiFlaeche}; cursor: pointer;
      border: 2px solid ${P.uiRand}; padding: 12px 34px; min-width: 260px; text-transform: uppercase; letter-spacing: 1px;
      clip-path: polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%); }
    .ob-knopf:hover { background: ${P.uiRand}; color: ${P.uiFlaeche}; }
    .ob-hud { position: absolute; inset: 0; display: none; pointer-events: none; }
    .ob-zeile { position: absolute; left: 18px; bottom: 16px; font: 700 18px/1.5 Consolas, monospace; color: ${P.uiText};
      text-shadow: 0 0 6px #000; white-space: pre; }
    .ob-oben { position: absolute; left: 0; right: 0; top: 14px; text-align: center; font: 700 20px Consolas, monospace;
      color: ${P.uiAkzent}; text-shadow: 0 0 6px #000; }
    .ob-kreuz { position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; margin: -3px 0 0 -3px; border-radius: 50%;
      background: ${P.uiText}; box-shadow: 0 0 4px #000; }
    .ob-kreuz.treffer { background: ${P.uiWarnung}; transform: scale(2.2); }
  `;
  dok.head.appendChild(stil);

  function schirm(klasse) {
    const el = dok.createElement('div');
    el.className = klasse;
    wurzel.appendChild(el);
    return el;
  }
  function knopf(eltern, text, beiKlick) {
    const el = dok.createElement('button');
    el.className = 'ob-knopf';
    el.textContent = text;
    el.addEventListener('click', () => { ereignisse.sende(E.MENUE_KLICK, { art: 'klick' }); beiKlick(); });
    eltern.appendChild(el);
    return el;
  }
  function text(eltern, marke, inhalt) {
    const el = dok.createElement(marke);
    el.textContent = inhalt;
    eltern.appendChild(el);
    return el;
  }

  // Hauptmenue
  const menue = schirm('ob-schirm');
  text(menue, 'h1', konfig.oberflaeche.titel);
  text(menue, 'p', konfig.oberflaeche.untertitel);
  knopf(menue, 'Überleben', () => { ctx.spiel.starte('ueberleben'); eingabe.sperreZeiger(); });
  knopf(menue, 'Training', () => { ctx.spiel.starte('training'); eingabe.sperreZeiger(); });
  text(menue, 'p', 'Vorläufige Oberfläche. Laufen mit W A S D, Springen mit der Leertaste, Schießen mit der linken Maustaste, Pause mit P.');

  // Pause
  const pause = schirm('ob-schirm');
  text(pause, 'h1', 'Pause');
  knopf(pause, 'Weiter', () => { ctx.spiel.pausiere(false); eingabe.sperreZeiger(); });
  knopf(pause, 'Neu starten', () => { ctx.spiel.neustart(); eingabe.sperreZeiger(); });
  knopf(pause, 'Hauptmenü', () => ctx.spiel.zumMenue());

  // Rundenende
  const ende = schirm('ob-schirm');
  text(ende, 'h1', 'Runde vorbei');
  const endeText = text(ende, 'p', '');
  knopf(ende, 'Nochmal', () => { ctx.spiel.neustart(); eingabe.sperreZeiger(); });
  knopf(ende, 'Hauptmenü', () => ctx.spiel.zumMenue());

  // HUD
  const hud = schirm('ob-hud');
  const oben = text(hud, 'div', ''); oben.className = 'ob-oben';
  const zeile = text(hud, 'div', ''); zeile.className = 'ob-zeile';
  const kreuz = text(hud, 'div', ''); kreuz.className = 'ob-kreuz';
  let trefferBis = 0;
  let hinweis = '', hinweisBis = 0;

  function zeige() {
    const phase = zustand.phase;
    menue.style.display = phase === 'menue' ? 'flex' : 'none';
    pause.style.display = phase === 'pause' ? 'flex' : 'none';
    ende.style.display = phase === 'ende' ? 'flex' : 'none';
    hud.style.display = phase === 'spiel' || phase === 'pause' ? 'block' : 'none';
  }

  ereignisse.an(E.PHASE_GEAENDERT, zeige);
  ereignisse.an(E.RUNDE_ENDE, ({ ergebnis }) => {
    if (!ergebnis) { endeText.textContent = ''; return; }
    endeText.textContent = ergebnis.modus === 'training' && ergebnis.grund === 'ziel'
      ? 'Zeit: ' + ergebnis.trainingZeit.toFixed(2) + ' s' + (ergebnis.neueBestzeit ? ' (neue Bestzeit)' : '')
      : 'Punkte: ' + ergebnis.punkte + ', Welle: ' + ergebnis.welle + ', Abschüsse: ' + ergebnis.abschuesse;
  });
  ereignisse.an(E.SCHADEN_ERLITTEN, ({ quelle, ziel }) => {
    if (quelle === zustand.spieler && ziel.team === 'gegner') trefferBis = performance.now() + konfig.oberflaeche.trefferAnzeigeDauer * 1000;
  });
  ereignisse.an(E.HINWEIS, ({ text: t, dauer }) => {
    hinweis = t; hinweisBis = performance.now() + (dauer || konfig.oberflaeche.hinweisDauer) * 1000;
  });
  // Geht die Zeigersperre im Spiel verloren (Esc), wird pausiert.
  ereignisse.an(E.EINGABE_SPERRE, ({ gesperrt }) => {
    if (!gesperrt && zustand.phase === 'spiel' && !eingabe.autopilotAktiv) ctx.spiel.pausiere(true);
  });
  dok.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyP' || e.repeat) return;
    if (zustand.phase === 'spiel') ctx.spiel.pausiere(true);
    else if (zustand.phase === 'pause') { ctx.spiel.pausiere(false); eingabe.sperreZeiger(); }
  });
  ctx.dom.leinwand.addEventListener('click', () => { if (zustand.phase === 'spiel') eingabe.sperreZeiger(); });

  function bild() {
    if (zustand.phase !== 'spiel') return;
    const s = zustand.spieler, w = zustand.waffen, r = zustand.runde;
    const d = konfig.waffen.daten[w.aktuell];
    const munition = d.art === 'nahkampf' ? '' : '  ' + w.magazin[w.aktuell] + ' / ' + w.reserve[w.aktuell] + (w.nachladen.aktiv ? '  lädt nach' : '');
    zeile.textContent =
      'Leben ' + Math.ceil(s.leben.wert) + '   Tempo ' + s.tempo.toFixed(1) + ' m/s   Bonus x' + w.tempoBonus.toFixed(2) + '\n' +
      d.name + munition + '   Energie ' + Math.round(s.flug.energie) + '\n' +
      'Punkte ' + r.punkte + '   Kombo ' + r.kombo.zahl;
    const jetzt = performance.now();
    let kopf = '';
    if (zustand.modus === 'ueberleben') kopf = r.wellenPhase === 'pause' ? 'Nächste Welle in ' + Math.ceil(r.pauseRest) + ' s' : 'Welle ' + r.welle + ', Gegner: ' + r.gegnerOffen;
    else if (zustand.modus === 'training') kopf = 'Zeit ' + r.training.zeit.toFixed(2) + ' s, Tor ' + r.training.tor + ' von ' + r.training.tore;
    if (zustand.fundstuecke.truheNah) kopf += '   Truhe in der Nähe';
    if (jetzt < hinweisBis) kopf += '   ' + hinweis;
    oben.textContent = kopf;
    kreuz.classList.toggle('treffer', jetzt < trefferBis);
  }

  zeige();
  return { name: 'oberflaeche', bild };
}
