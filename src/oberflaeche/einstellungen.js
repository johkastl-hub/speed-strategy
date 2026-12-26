// Bildschirm "Einstellungen": Altersdarstellung, Grafikstufe, Lautstaerke, Musik, Mausempfindlichkeit, Sichtfeld.
// Nur Browser (hinter der Kopflos-Weiche in index.js).

import { TEXTE, komma, prozent } from './texte.js';
import { EINSTELL_BEREICHE, GRAFIK_WERTE } from './daten.js';

/**
 * @param {{ ctx: object, bau: object, wurzel: HTMLElement, logik: object, klick: (art: string) => void, zurueck: () => void }} umfeld
 * @returns {{ el: HTMLElement, oeffne(): void, schliesse(): void }}
 */
export function baueEinstellungen(umfeld) {
  const { ctx, bau, wurzel, logik, klick, zurueck } = umfeld;
  const e = ctx.zustand.einstellungen;

  const el = bau.el('div', 'ob-schirm ob-feld', '', wurzel);
  const kopf = bau.el('div', 'ob-feld-kopf', '', el);
  bau.el('h2', 'ob-ueberschrift', TEXTE.einstellungen, kopf);
  const inhalt = bau.el('div', 'ob-feld-inhalt', '', el);

  // ---- Altersdarstellung ----
  const alter = bau.el('div', 'ob-abschnitt', '', inhalt);
  bau.el('h3', '', TEXTE.alterTitel, alter);
  const alterReihe = bau.el('div', 'ob-reihe', '', alter);
  function wahlKnopf(titel, text, reihe = alterReihe) {
    const k = bau.el('button', 'ob-wahl', '', reihe);
    k.type = 'button';
    bau.el('b', '', titel, k);
    bau.el('small', '', text, k);
    return k;
  }
  const knopfAlle = wahlKnopf(TEXTE.alterAlle, TEXTE.alterAlleText);
  const knopfAb18 = wahlKnopf(TEXTE.alterAb18, TEXTE.alterAb18Text);
  const satz = bau.el('p', 'ob-gedimmt', TEXTE.alterSatz, alter);
  satz.style.marginTop = '0.7em';
  const frage = bau.el('div', 'ob-frage', '', alter);
  bau.el('p', '', TEXTE.alterFrage, frage);
  const frageReihe = bau.el('div', 'ob-reihe', '', frage);
  function zeigeFrage(an) { frage.style.display = an ? 'block' : 'none'; }
  bau.knopf(frageReihe, TEXTE.alterJa, 'wechsel', () => { logik.setze('alter', 'ab18'); zeigeFrage(false); gleicheAb(); }, 'ob-schmal ob-warn');
  bau.knopf(frageReihe, TEXTE.alterNein, 'zurueck', () => { zeigeFrage(false); }, 'ob-schmal');
  knopfAlle.addEventListener('click', () => { klick('wechsel'); zeigeFrage(false); logik.setze('alter', 'alle'); gleicheAb(); });
  // "Ab 18" wird erst nach der Rueckfrage eingeschaltet.
  knopfAb18.addEventListener('click', () => { klick('klick'); if (e.alter !== 'ab18') zeigeFrage(true); });

  // ---- Grafikstufe (Leser ist die Zeichenschicht des Kerns, sie folgt E.EINSTELLUNGEN_GEAENDERT sofort) ----
  const grafik = bau.el('div', 'ob-abschnitt', '', inhalt);
  bau.el('h3', '', TEXTE.grafikTitel, grafik);
  const grafikReihe = bau.el('div', 'ob-reihe', '', grafik);
  const grafikTexte = {
    niedrig: [TEXTE.grafikNiedrig, TEXTE.grafikNiedrigText],
    mittel: [TEXTE.grafikMittel, TEXTE.grafikMittelText],
    hoch: [TEXTE.grafikHoch, TEXTE.grafikHochText],
  };
  const grafikKnoepfe = GRAFIK_WERTE.map((stufe) => {
    const k = wahlKnopf(grafikTexte[stufe][0], grafikTexte[stufe][1], grafikReihe);
    k.addEventListener('click', () => { klick('wechsel'); logik.setze('grafik', stufe); gleicheAb(); });
    return { stufe, k };
  });
  const grafikSatz = bau.el('p', 'ob-gedimmt', TEXTE.grafikSatz, grafik);
  grafikSatz.style.marginTop = '0.7em';

  // ---- Regler ----
  const reglerAbschnitt = bau.el('div', 'ob-abschnitt', '', inhalt);
  bau.el('h3', '', 'Ton und Steuerung', reglerAbschnitt);
  const regler = [];
  function baueRegler(feld, name, form) {
    const bereich = EINSTELL_BEREICHE[feld];
    const zeile = bau.el('div', 'ob-regler', '', reglerAbschnitt);
    const beschriftung = bau.el('label', '', name, zeile);
    const eingabe = bau.el('input', '', '', zeile);
    eingabe.type = 'range';
    eingabe.min = String(bereich.min);
    eingabe.max = String(bereich.max);
    eingabe.step = String(bereich.schritt);
    eingabe.id = 'ob-regler-' + feld;
    beschriftung.htmlFor = eingabe.id;
    const wert = bau.el('output', '', '', zeile);
    const eintrag = { feld, eingabe, wert, form };
    eingabe.addEventListener('input', () => {
      logik.setze(feld, Number(eingabe.value));
      wert.textContent = form(e[feld]);
    });
    eingabe.addEventListener('change', () => { klick('wechsel'); eingabe.value = String(e[feld]); });
    regler.push(eintrag);
  }
  baueRegler('lautstaerke', TEXTE.lautstaerke, prozent);
  baueRegler('musik', TEXTE.musik, prozent);
  baueRegler('empfindlichkeit', TEXTE.empfindlichkeit, (v) => komma(v, 2));
  baueRegler('sichtfeldGrad', TEXTE.sichtfeld, (v) => Math.round(v) + ' Grad');

  const fuss = bau.el('div', 'ob-feld-fuss', '', el);
  bau.knopf(fuss, TEXTE.fertig, 'zurueck', zurueck, 'ob-schmal ob-stark');
  bau.knopf(fuss, TEXTE.standardwerte, 'wechsel', () => { logik.zuruecksetzen(); zeigeFrage(false); gleicheAb(); }, 'ob-schmal');

  /** Zeigt die Werte aus dem Zustand an. */
  function gleicheAb() {
    knopfAlle.classList.toggle('ob-gewaehlt', e.alter !== 'ab18');
    knopfAb18.classList.toggle('ob-gewaehlt', e.alter === 'ab18');
    for (const g of grafikKnoepfe) g.k.classList.toggle('ob-gewaehlt', e.grafik === g.stufe);
    for (const r of regler) {
      r.eingabe.value = String(e[r.feld]);
      r.wert.textContent = r.form(e[r.feld]);
    }
  }

  function oeffne() { zeigeFrage(false); gleicheAb(); }
  function schliesse() { zeigeFrage(false); }

  gleicheAb();
  return { el, oeffne, schliesse };
}
