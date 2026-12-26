// HUD: Anzeige im Spiel. Liest in bild() den Zustand und fasst das DOM nur bei geaenderten Werten an.
// Einblendungen kommen aus Ereignissen. Nur Browser (hinter der Kopflos-Weiche in index.js).

import { E, winkelUnterschied } from '../kern/index.js';
import { TEXTE, komma, tausender, zeitText, zeitKurz, tasteText } from './texte.js';
import {
  textFeld, setzeText, setzeZahl, schalter, schalte, sicht, zeige, balken, fuelle, pulser, pulse,
} from './dom.js';

const GRAD_JE_RAD = 180 / Math.PI;
const MARKEN = ['kiste', 'koerper', 'kopf', 'schwach', 'abschuss'];   // Reihenfolge = Rang

/**
 * @param {{ ctx: object, bau: object, wurzel: HTMLElement }} umfeld
 * @returns {{ el: HTMLElement, bild(dtEcht: number): void, zuruecksetzen(): void, setzeHoehe(pixel: number): void,
 *             zeigeHinweis(text: string, dauer?: number): void }}
 */
export function baueHud(umfeld) {
  const { ctx, bau, wurzel } = umfeld;
  const { zustand, konfig, ereignisse, eingabe } = ctx;
  const spieler = zustand.spieler;
  const O = konfig.oberflaeche;
  const GERAETE = Object.keys(konfig.flug.geraete);
  let uhr = 0;            // Echtzeit der Oberflaeche in s (laeuft in bild)
  let bildHoehe = 720;    // Hoehe des Spielbilds in Pixeln (fuer das Fadenkreuz)

  const el = bau.el('div', 'ob-hud', '', wurzel);

  // ---------------------------------------------------------------- Mitte: Zielfernrohr, Fadenkreuz, Treffer
  const blende = sicht(bau.el('div', 'ob-blende', '', el), 'block');

  const kreuzEl = bau.el('div', 'ob-kreuz', '', el);
  for (const k of ['ob-o', 'ob-u', 'ob-l', 'ob-r', 'ob-p']) bau.el('i', k, '', kreuzEl);
  const kreuz = sicht(kreuzEl, '');
  const kreuzGeladen = schalter(kreuzEl, 'ob-geladen');
  let spaltQ = -1;

  const markeEl = bau.el('div', 'ob-marke', '', el);
  for (let i = 0; i < 4; i++) bau.el('i', '', '', markeEl);
  const markeAn = schalter(markeEl, 'ob-an');
  const markePuls = pulser(markeEl);
  const markeKlassen = MARKEN.map((m) => schalter(markeEl, 'ob-m-' + m));
  let markeRang = -1, markeBis = 0;

  const schadZahl = textFeld(bau.el('div', 'ob-schadzahl', '', el));
  const schadAn = schalter(schadZahl.el, 'ob-an');
  let schadSumme = 0, schadBis = 0;

  const richtungen = [];
  for (let i = 0; i < 4; i++) {
    const r = bau.el('div', 'ob-richtung', '', el);
    bau.el('i', '', '', r);
    richtungen.push({ el: r, quelle: null, hatPos: false, x: 0, z: 0, gier: 0, bis: 0, grad: NaN, deckQ: 0 });
  }

  // ---------------------------------------------------------------- unten links: Vorrat, Energie, Leben
  const ul = bau.el('div', 'ob-ecke ob-ul', '', el);
  const vorratEl = bau.el('div', 'ob-vorrat', '', ul);
  const dashEl = bau.el('div', '', '', vorratEl);
  bau.el('span', 'ob-klein', TEXTE.ausweichen, dashEl);
  const pips = [];
  for (let i = 0; i < konfig.bewegung.dash.ladungen; i++) pips.push(schalter(bau.el('i', 'ob-pip', '', dashEl), 'ob-voll'));
  const lockEl = bau.el('div', '', '', vorratEl);
  bau.el('span', 'ob-klein', TEXTE.lockvogel + ' (' + tasteText(konfig, 'lockvogel') + ')', lockEl);
  const lockZahl = textFeld(bau.el('b', '', '0', lockEl));

  const energieEl = bau.el('div', 'ob-energie ob-platte ob-auf', '', ul);
  const energie = sicht(energieEl, 'block');
  const energieKopf = bau.el('div', 'ob-energie-kopf', '', energieEl);
  const energieName = textFeld(bau.el('span', 'ob-energie-name', '', energieKopf));
  const energieTipp = textFeld(bau.el('span', 'ob-klein', '', energieKopf));
  const energieBalken = balken(bau.el('i', '', '', bau.el('div', 'ob-spur', '', energieEl)));
  const energieAktiv = schalter(energieEl, 'ob-aktiv');
  const energieLeer = schalter(energieEl, 'ob-leer');
  const energiePuls = pulser(energieEl);
  let energieGeraet = null, energieAnzahl = -1;

  const lebenEl = bau.el('div', 'ob-leben ob-platte ob-auf', '', ul);
  const lebenKopf = bau.el('div', 'ob-leben-kopf', '', lebenEl);
  const lebenZahl = textFeld(bau.el('span', 'ob-leben-zahl', '', lebenKopf));
  bau.el('span', 'ob-klein', TEXTE.leben, lebenKopf);
  const lebenBalken = balken(bau.el('i', '', '', bau.el('div', 'ob-spur', '', lebenEl)));
  const lebenNiedrig = schalter(lebenEl, 'ob-niedrig');
  const lebenPuls = pulser(lebenEl);

  // ---------------------------------------------------------------- unten rechts: Waffe und Munition
  const ur = bau.el('div', 'ob-ecke ob-ur', '', el);
  const aufsaetze = textFeld(bau.el('div', 'ob-aufsaetze', '', ur));
  const muniHinweis = textFeld(bau.el('div', 'ob-muni-hinweis', '', ur));
  const nachladeEl = bau.el('div', 'ob-nachlade', '', ur);
  const nachlade = sicht(nachladeEl, 'block');
  bau.el('div', 'ob-klein', TEXTE.laedtNach, nachladeEl);
  const nachladeBalken = balken(bau.el('i', '', '', bau.el('div', 'ob-spur', '', nachladeEl)));
  const waffeEl = bau.el('div', 'ob-platte ob-auf', '', ur);
  const waffeName = textFeld(bau.el('div', 'ob-waffe-name', '', waffeEl));
  const muniEl = bau.el('div', 'ob-muni', '', waffeEl);
  const mag = textFeld(bau.el('span', 'ob-mag', '', muniEl));
  const res = textFeld(bau.el('span', 'ob-res', '', muniEl));
  const muniKnapp = schalter(muniEl, 'ob-knapp');
  const muniLeer = schalter(muniEl, 'ob-leer');
  const waffePuls = pulser(waffeEl);
  const plaetzeEl = bau.el('div', 'ob-plaetze', '', ur);
  const plaetze = konfig.waffen.reihenfolge.map((kennung, i) => {
    const p = bau.el('div', 'ob-platz', String(i + 1), plaetzeEl);
    return { kennung, gewaehlt: schalter(p, 'ob-gewaehlt'), fehlt: schalter(p, 'ob-fehlt') };
  });
  const nachladeTipp = tasteText(konfig, 'nachladen') + ': ' + (konfig.eingabe.aktionsNamen.nachladen || 'Nachladen');
  let waffeAlt = null, besitzAlt = -1, aufsatzWaffe = null, aufsatzZahl = -1;

  // ---------------------------------------------------------------- unten Mitte: Tempo und Schadensbonus
  const um = bau.el('div', 'ob-ecke ob-um', '', el);
  const tempoKopf = bau.el('div', 'ob-tempo-kopf', '', um);
  const tempoZahl = textFeld(bau.el('span', 'ob-tempo-zahl', '0', tempoKopf));
  bau.el('span', 'ob-klein', 'm/s', tempoKopf);
  const bonus = textFeld(bau.el('span', 'ob-bonus', '', tempoKopf));
  const tempoSpur = bau.el('div', 'ob-spur ob-tempo-spur', '', um);
  const tempoBalken = balken(bau.el('i', '', '', tempoSpur));
  const tempoMarke = bau.el('u', '', '', tempoSpur);   // ab hier waechst der Schadensbonus
  tempoMarke.style.left = Math.round(100 * Math.min(1, konfig.waffen.tempoBonus.abTempo / konfig.bewegung.tempoVoll)) + '%';
  const tempoGeladen = schalter(um, 'ob-geladen');
  const tempoVoll = schalter(um, 'ob-voll');

  // ---------------------------------------------------------------- oben Mitte: Welle oder Training, Endgegner
  const om = bau.el('div', 'ob-ecke ob-om', '', el);
  const kopfTitel = textFeld(bau.el('div', 'ob-kopf-titel', '', om));
  const kopfUnter = textFeld(bau.el('div', 'ob-kopf-unter', '', om));
  const kopfDritt = textFeld(bau.el('div', 'ob-kopf-dritt', '', om));
  const bossEl = bau.el('div', 'ob-boss', '', om);
  const boss = sicht(bossEl, 'block');
  const bossKopf = bau.el('div', 'ob-boss-kopf', '', bossEl);
  const bossName = textFeld(bau.el('span', '', '', bossKopf));
  const bossLage = textFeld(bau.el('span', '', '', bossKopf));
  const bossBalken = balken(bau.el('i', '', '', bau.el('div', 'ob-spur', '', bossEl)));
  const bossOffen = schalter(bossEl, 'ob-offen');
  let schwachstelleOffen = false, bossAlt = null;

  // ---------------------------------------------------------------- oben rechts: Punkte, Kombo, Stilaktionen
  const or = bau.el('div', 'ob-ecke ob-or', '', el);
  const punkteEl = bau.el('div', 'ob-punkte ob-auf', '0', or);
  const punkte = textFeld(punkteEl);
  const punktePuls = pulser(punkteEl);
  bau.el('div', 'ob-klein', TEXTE.punkte, or);
  const komboEl = bau.el('div', 'ob-kombo', '', or);
  const kombo = sicht(komboEl, 'flex');
  const komboKopf = bau.el('div', 'ob-kombo-kopf ob-auf', '', komboEl);
  const komboPuls = pulser(komboKopf);
  bau.el('span', 'ob-klein', TEXTE.kombo, komboKopf);
  const komboZahl = textFeld(bau.el('span', 'ob-kombo-zahl', '', komboKopf));
  const komboFaktor = textFeld(bau.el('span', 'ob-kombo-faktor', '', komboKopf));
  const komboBalken = balken(bau.el('i', '', '', bau.el('div', 'ob-spur', '', komboEl)));
  const stilEl = bau.el('div', 'ob-stil', '', or);
  const stilZeilen = [];
  for (let i = 0; i < 6; i++) {
    const z = bau.el('div', '', '', stilEl);
    stilZeilen.push({ el: z, plus: textFeld(bau.el('b', '', '', z)), text: textFeld(bau.el('span', '', '', z)), an: false, bis: 0 });
  }
  let stilNaechste = 0;

  // ---------------------------------------------------------------- oben links: Modus und Rundenzeit
  const ol = bau.el('div', 'ob-ecke ob-ol', '', el);
  const modusText = textFeld(bau.el('div', 'ob-klein', '', ol));
  const rundenZeit = textFeld(bau.el('div', 'ob-kopf-unter', '', ol));

  // ---------------------------------------------------------------- Mitte: Einblendungen
  const bannerEl = bau.el('div', 'ob-banner', '', el);
  const bannerTitel = textFeld(bau.el('div', 'ob-banner-titel', '', bannerEl));
  const bannerUnter = textFeld(bau.el('div', 'ob-banner-unter', '', bannerEl));
  const bannerAn = schalter(bannerEl, 'ob-an');
  const bannerWarn = schalter(bannerEl, 'ob-b-warn');
  const bannerGut = schalter(bannerEl, 'ob-b-gut');
  const bannerPuls = pulser(bannerEl);
  let bannerBis = 0;

  const zeitlupe = sicht(bau.el('div', 'ob-zeitlupe', TEXTE.zeitlupe, el), 'block');
  let zeitlupeBis = 0;
  const warnung = sicht(bau.el('div', 'ob-warnung', TEXTE.scharfschuetze, el), 'block');
  const zielende = [];
  for (let i = 0; i < 6; i++) zielende.push({ id: null, bis: 0 });

  const mitteUnten = bau.el('div', 'ob-mitte-unten', '', el);
  const truheEl = bau.el('div', 'ob-truhe', '', mitteUnten);
  const truhe = sicht(truheEl, 'block');
  const truheText = textFeld(truheEl);
  const truheOeffnen = schalter(truheEl, 'ob-oeffnen');
  const truheOeffnenText = tasteText(konfig, 'benutzen') + ' drücken: ' + TEXTE.truheOeffnen;
  const hinweise = [];
  for (let i = 0; i < 3; i++) {
    const h = bau.el('div', 'ob-hinweis', '', mitteUnten);
    hinweise.push({ el: h, text: textFeld(h), an: schalter(h, 'ob-an'), bis: 0, seit: 0 });
  }
  const mausEl = bau.el('div', 'ob-maus', '', el);
  bau.el('span', '', TEXTE.mausFangen, mausEl);
  const maus = sicht(mausEl, 'block');

  // ---------------------------------------------------------------- Textformen (einmal angelegt, kein Muell je Bild)
  const formRes = (n) => '/ ' + n;
  const formBonus = (q) => TEXTE.schaden + ' ×' + komma(q / 100, 2);
  const formFaktor = (q) => '×' + komma(q / 100, 2);
  const formWelle = (n) => TEXTE.welle + ' ' + n;
  const formPause = (n) => TEXTE.wellenStart + ' ' + n + ' s';
  const formGegner = (n) => TEXTE.gegner + ': ' + n;
  const formZeit = (q) => zeitText(q / 100);
  const formBest = (q) => (q < 0 ? TEXTE.keineBestzeit : TEXTE.bestzeit + ' ' + zeitText(q / 100));
  const formTore = () => {
    const t = zustand.runde.training;
    return TEXTE.tor + ' ' + t.tor + ' ' + TEXTE.von + ' ' + t.tore + ', ' + TEXTE.dummys + ' ' + t.dummysGetroffen + ' ' + TEXTE.von + ' ' + t.dummysGesamt;
  };

  // ---------------------------------------------------------------- Einblendungen: Banner, Hinweise, Stilzeilen
  /** Grosse Einblendung in der Bildmitte. art: '' | 'warn' | 'gut' */
  function zeigeBanner(titel, unter, art, dauer) {
    setzeText(bannerTitel, titel);
    setzeText(bannerUnter, unter || '');
    schalte(bannerWarn, art === 'warn');
    schalte(bannerGut, art === 'gut');
    schalte(bannerAn, true);
    pulse(bannerPuls);
    bannerBis = uhr + (dauer > 0 ? dauer : O.bannerDauer);
  }

  /** Kurze Meldung unter der Bildmitte. Derselbe Text verlaengert nur seine Anzeige. */
  function zeigeHinweis(text, dauer) {
    if (!text) return;
    const bis = uhr + (dauer > 0 ? dauer : O.hinweisDauer);
    let ziel = null;
    for (let i = 0; i < hinweise.length; i++) {
      const h = hinweise[i];
      if (h.bis > uhr && h.text.t === text) { h.bis = bis; return; }
      if (!ziel || (h.bis <= uhr && ziel.bis > uhr) || ((h.bis <= uhr) === (ziel.bis <= uhr) && h.seit < ziel.seit)) ziel = h;
    }
    setzeText(ziel.text, text);
    ziel.bis = bis;
    ziel.seit = uhr;
    schalte(ziel.an, true);
    mitteUnten.appendChild(ziel.el);   // neueste Meldung nach unten
  }

  /** Zeile in der Liste der Stilaktionen. farbe: '' | 'rot' | 'blau' | 'gruen' */
  function stil(plus, text, farbe) {
    const z = stilZeilen[stilNaechste];
    stilNaechste = (stilNaechste + 1) % stilZeilen.length;
    setzeText(z.plus, plus);
    setzeText(z.text, text);
    z.el.className = 'ob-an' + (farbe ? ' ob-' + farbe : '');
    z.an = true;
    z.bis = uhr + O.stilDauer;
    stilEl.appendChild(z.el);
  }

  function setzeMarke(rang, dauer) {
    if (!(uhr < markeBis && rang < markeRang)) {
      markeRang = rang;
      for (let i = 0; i < markeKlassen.length; i++) schalte(markeKlassen[i], i === rang);
      markeBis = uhr + dauer;
    }
    schalte(markeAn, true);
    pulse(markePuls);
  }

  function eigenerSchaden(d) {
    pulse(lebenPuls);
    const q = d.quelle;
    const mitPos = !!q && q !== spieler && !!q.pos;
    const r = d.richtung;
    if (!mitPos && !(r && (r.x !== 0 || r.z !== 0))) return;   // Sturz und Umgebung haben keine Richtung
    let ziel = null;
    for (let i = 0; i < richtungen.length; i++) {
      const eintrag = richtungen[i];
      if (mitPos && eintrag.quelle === q && eintrag.bis > uhr) { ziel = eintrag; break; }
      if (!ziel || eintrag.bis < ziel.bis) ziel = eintrag;
    }
    ziel.quelle = mitPos ? q : null;
    ziel.hatPos = mitPos;
    if (mitPos) { ziel.x = q.pos.x; ziel.z = q.pos.z; } else { ziel.gier = Math.atan2(r.x, r.z); }
    ziel.bis = uhr + O.schadensRichtungDauer;
  }

  // ---------------------------------------------------------------- Ereignisse
  ereignisse.an(E.SCHADEN_ERLITTEN, (d) => {
    if (!d.ziel) return;
    if (d.ziel === spieler) { eigenerSchaden(d); return; }
    if (d.quelle !== spieler) return;
    const kiste = d.ziel.art === 'kiste';
    const rang = d.getoetet && !kiste ? 4 : (d.zone === 'schwachstelle' ? 3 : (d.zone === 'kopf' ? 2 : (kiste ? 0 : 1)));
    setzeMarke(rang, O.trefferAnzeigeDauer * (rang === 4 ? 2.4 : 1));
    if (!kiste && d.menge > 0) {
      schadSumme = uhr < schadBis ? schadSumme + d.menge : d.menge;
      schadBis = uhr + O.schadensZahlDauer;
      setzeZahl(schadZahl, Math.max(1, Math.round(schadSumme)));
      schalte(schadAn, true);
    }
  });
  ereignisse.an(E.WESEN_GEHEILT, (d) => {
    if (d.wesen !== spieler || !(d.menge > 0)) return;
    stil('+' + Math.round(d.menge), TEXTE.leben, 'gruen');
    pulse(lebenPuls);
  });
  ereignisse.an(E.HINWEIS, (d) => { if (d && d.text) zeigeHinweis(String(d.text), d.dauer); });
  ereignisse.an(E.STIL_AKTION, (d) => {
    const eintrag = konfig.modi.stil[d.art];
    stil(d.punkte > 0 ? '+' + d.punkte : '', d.text || (eintrag ? eintrag.text : ''), '');
  });
  ereignisse.an(E.KOMBO_GEAENDERT, (d) => { if (d.zahl > 0) pulse(komboPuls); });
  ereignisse.an(E.KOMBO_VERLOREN, (d) => { if (d.zahl >= O.komboVerlorenAb) stil('', TEXTE.komboVerloren, 'rot'); });
  ereignisse.an(E.PUNKTE_GEAENDERT, (d) => { if (d.plus > 0) pulse(punktePuls); });
  ereignisse.an(E.WELLE_PAUSE, (d) => {
    if (d.welle === 1) zeigeBanner(TEXTE.wellenBereit, TEXTE.welle + ' 1 beginnt gleich', '', O.bannerDauer);
  });
  ereignisse.an(E.WELLE_START, (d) => {
    schwachstelleOffen = false;
    if (d.boss) zeigeBanner(TEXTE.endgegner, TEXTE.endgegnerTipp, 'warn', O.bannerDauer * 1.6);
    else zeigeBanner(TEXTE.welle + ' ' + d.welle, d.anzahl > 0 ? d.anzahl + ' ' + TEXTE.gegner : '', '', O.bannerDauer);
  });
  ereignisse.an(E.WELLE_GESCHAFFT, (d) => {
    zeigeBanner(TEXTE.welleGeschafft, d.bonus > 0 ? '+' + tausender(d.bonus) + ' ' + TEXTE.punkte : '', 'gut', O.bannerDauer);
  });
  ereignisse.an(E.LEVEL_AUFSTIEG, (d) => { zeigeBanner(TEXTE.level + ' ' + d.level, 'Aufgestiegen', 'gut', O.bannerDauer); });
  ereignisse.an(E.ZEITLUPE_START, (d) => { zeitlupeBis = uhr + (d.dauer > 0 ? d.dauer : 2); });
  ereignisse.an(E.ZEITLUPE_ENDE, () => { zeitlupeBis = 0; });
  ereignisse.an(E.TRAINING_START, () => { zeigeHinweis(TEXTE.zeitLaeuft, 1.5); });
  ereignisse.an(E.TRAINING_TOR, (d) => {
    stil(zeitText(d.zeit), TEXTE.tor + ' ' + d.nummer + ' ' + TEXTE.von + ' ' + d.gesamt, 'blau');
  });
  ereignisse.an(E.TRAINING_ZIEL, (d) => {
    zeigeBanner(TEXTE.ziel, zeitText(d.zeit) + (d.neueBestzeit ? ', ' + TEXTE.neueBestzeit : ''), 'gut', O.bannerDauer);
  });
  ereignisse.an(E.GEGNER_ZIELT, (d) => {
    const id = d.wesen ? d.wesen.id : null;
    let frei = zielende[0];
    for (let i = 0; i < zielende.length; i++) {
      const z = zielende[i];
      if (z.id === id && z.bis > uhr) { frei = z; break; }
      if (z.bis < frei.bis) frei = z;
    }
    if (d.an) {
      const rolle = d.wesen && konfig.gegner.rollen[d.wesen.rolle];
      frei.id = id;
      frei.bis = uhr + ((rolle && rolle.zielDauer) || 1.5) + 0.4;
    } else if (frei.id === id) {
      frei.bis = 0;
    }
  });
  ereignisse.an(E.WESEN_TOT, (d) => {
    const id = d.wesen ? d.wesen.id : null;
    for (let i = 0; i < zielende.length; i++) if (zielende[i].id === id) zielende[i].bis = 0;
  });
  ereignisse.an(E.BOSS_PHASE, (d) => {
    const vorher = schwachstelleOffen;
    schwachstelleOffen = !!d.schwachstelleOffen;
    if (schwachstelleOffen && !vorher) zeigeHinweis(TEXTE.schwachstelleOffen, 2);
  });
  ereignisse.an(E.WAFFE_LEER, () => { pulse(waffePuls); });
  ereignisse.an(E.WAFFE_NACHLADEN, () => { pulse(waffePuls); });
  ereignisse.an(E.WAFFE_GEWECHSELT, () => { pulse(waffePuls); });
  ereignisse.an(E.WAFFE_AUFSATZ, (d) => {
    const a = konfig.waffen.aufsaetze[d.aufsatz];
    const w = konfig.waffen.daten[d.waffe];
    stil('', (w ? w.name + ': ' : '') + (a ? a.name : String(d.aufsatz)), 'blau');
    aufsatzZahl = -1;
  });
  ereignisse.an(E.SPIELER_FLUGGERAET, (d) => {
    const g = konfig.flug.geraete[d.geraet];
    if (!g) return;
    pulse(energiePuls);
    if (d.neu) zeigeHinweis(g.name + ': ' + g.beschreibung, O.hinweisDauer * 2);
    else stil('', TEXTE.fluggeraet + ': ' + g.name, 'blau');
  });
  ereignisse.an(E.FUNDSTUECK_AUFGENOMMEN, (d) => {
    if (d.typ === 'munition' && !d.ausTruhe) stil('', TEXTE.munitionAufgefuellt, 'blau');
  });

  // ---------------------------------------------------------------- Zustand lesen
  function bildWaffe(w, d, kennung, nah) {
    if (kennung !== waffeAlt || w.besitz.length !== besitzAlt) {
      waffeAlt = kennung;
      besitzAlt = w.besitz.length;
      setzeText(waffeName, d ? d.name : String(kennung));
      for (let i = 0; i < plaetze.length; i++) {
        schalte(plaetze[i].gewaehlt, plaetze[i].kennung === kennung);
        schalte(plaetze[i].fehlt, w.besitz.indexOf(plaetze[i].kennung) < 0);
      }
    }
    const liste = w.aufsaetze[kennung];
    const zahl = liste ? liste.length : 0;
    if (kennung !== aufsatzWaffe || zahl !== aufsatzZahl) {
      aufsatzWaffe = kennung;
      aufsatzZahl = zahl;
      let text = '';
      for (let i = 0; i < zahl; i++) {
        const a = konfig.waffen.aufsaetze[liste[i]];
        text += (i > 0 ? ', ' : '') + (a ? a.name : liste[i]);
      }
      setzeText(aufsaetze, text);
    }
    if (nah) {
      setzeText(mag, '');
      setzeText(res, TEXTE.nahkampf);
      schalte(muniKnapp, false);
      schalte(muniLeer, false);
      setzeText(muniHinweis, '');
      zeige(nachlade, false);
      return;
    }
    const m = w.magazin[kennung] | 0;
    const reserve = w.reserve[kennung] | 0;
    const groesse = w.magazinGroesse[kennung] || d.magazin || 1;
    const laedt = w.nachladen.aktiv;
    setzeZahl(mag, m);
    setzeZahl(res, reserve, formRes);
    schalte(muniLeer, m === 0);
    schalte(muniKnapp, m > 0 && m <= groesse * 0.25);
    zeige(nachlade, laedt);
    if (laedt) fuelle(nachladeBalken, w.nachladen.dauer > 0 ? 1 - w.nachladen.rest / w.nachladen.dauer : 1);
    setzeText(muniHinweis, laedt || m > 0 ? '' : (reserve > 0 ? nachladeTipp : TEXTE.keineMunition));
  }

  function bildKopf(r) {
    if (zustand.modus === 'training') {
      const t = r.training;
      const laeuft = t.laeuft || t.zeit > 0;
      if (laeuft) {
        setzeZahl(kopfTitel, Math.floor(t.zeit * 100 + 1e-6), formZeit);
        setzeZahl(kopfUnter, ((t.tor * 100 + t.tore) * 100 + t.dummysGetroffen) * 100 + t.dummysGesamt, formTore);
      } else {
        setzeText(kopfTitel, TEXTE.trainingBereit);
        setzeText(kopfUnter, TEXTE.trainingLos);
      }
      const best = typeof t.bestzeit === 'number' ? t.bestzeit : zustand.profil.bestzeit;
      setzeZahl(kopfDritt, typeof best === 'number' ? Math.floor(best * 100 + 1e-6) : -1, formBest);
      return;
    }
    if (r.wellenPhase === 'pause') {
      setzeZahl(kopfTitel, r.welle + 1, formWelle);
      setzeZahl(kopfUnter, Math.max(0, Math.ceil(r.pauseRest)), formPause);
    } else {
      setzeZahl(kopfTitel, r.welle, formWelle);
      if (r.wellenPhase === 'boss') setzeText(kopfUnter, TEXTE.endgegner);
      else setzeZahl(kopfUnter, r.gegnerOffen | 0, formGegner);
    }
    setzeText(kopfDritt, '');
  }

  /** Einmal je Bild. dtEcht in Sekunden Echtzeit. */
  function bild(dtEcht) {
    uhr += dtEcht > 0 ? dtEcht : 0;
    const phase = zustand.phase;
    if (phase !== 'spiel' && phase !== 'pause') return;
    const w = zustand.waffen, r = zustand.runde, f = zustand.fundstuecke;
    const leben = spieler.leben;

    // Leben
    setzeZahl(lebenZahl, Math.max(0, Math.ceil(leben.wert)));
    fuelle(lebenBalken, leben.max > 0 ? leben.wert / leben.max : 0);
    schalte(lebenNiedrig, !leben.tot && leben.wert <= leben.max * O.lebenNiedrigAnteil);

    // Fluggeraet und Energie
    const flug = spieler.flug;
    const geraet = flug.gewaehlt;
    const geraetDaten = geraet ? konfig.flug.geraete[geraet] : null;
    zeige(energie, !!geraetDaten);
    if (geraetDaten) {
      let anzahl = 0;
      for (let i = 0; i < GERAETE.length; i++) if (flug.geraete[GERAETE[i]]) anzahl++;
      if (geraet !== energieGeraet || anzahl !== energieAnzahl) {
        energieGeraet = geraet;
        energieAnzahl = anzahl;
        setzeText(energieName, geraetDaten.name);
        const bedienung = geraet === 'hoverboard'
          ? tasteText(konfig, 'fluggeraet') + ': ' + TEXTE.einAus
          : tasteText(konfig, 'springen') + ' ' + TEXTE.halten;
        setzeText(energieTipp, bedienung + (anzahl > 1 ? ', ' + tasteText(konfig, 'fluggeraetWechsel') + ': ' + TEXTE.wechseln : ''));
      }
      fuelle(energieBalken, flug.energie / konfig.flug.energieMax);
      schalte(energieAktiv, flug.aktiv);
      schalte(energieLeer, flug.energie <= konfig.flug.energieMax * 0.12);
    } else {
      energieGeraet = null;
    }
    for (let i = 0; i < pips.length; i++) schalte(pips[i], i < spieler.dash.ladungen);
    setzeZahl(lockZahl, f.lockvogelVorrat | 0);

    // Waffe
    const kennung = w.aktuell;
    const d = konfig.waffen.daten[kennung];
    const nah = !d || d.art === 'nahkampf';
    bildWaffe(w, d, kennung, nah);

    // Tempo und Schadensbonus
    setzeZahl(tempoZahl, Math.round(spieler.tempo));
    fuelle(tempoBalken, spieler.tempoAnteil);
    const bonusQ = Math.round(w.tempoBonus * 100);
    const maxQ = Math.round(konfig.waffen.tempoBonus.maxFaktor * 100);
    const voll = maxQ > 100 && bonusQ >= maxQ;
    setzeZahl(bonus, bonusQ, formBonus);
    schalte(tempoGeladen, bonusQ > 100 && !voll);
    schalte(tempoVoll, voll);
    schalte(kreuzGeladen, voll);

    // Welle oder Training, Endgegner
    bildKopf(r);
    const b = r.boss;
    const bossDa = !!b && !!b.leben && !b.leben.tot;
    zeige(boss, bossDa);
    if (bossDa) {
      if (b !== bossAlt) {
        bossAlt = b;
        const rolle = konfig.gegner.rollen[b.rolle];
        setzeText(bossName, rolle ? rolle.name : TEXTE.endgegner);
      }
      fuelle(bossBalken, b.leben.max > 0 ? b.leben.wert / b.leben.max : 0);
      schalte(bossOffen, schwachstelleOffen);
      setzeText(bossLage, schwachstelleOffen ? TEXTE.schwachstelleOffen : TEXTE.schwachstelleZu);
    } else {
      bossAlt = null;
    }

    // Punkte, Kombo, Rundenzeit
    setzeZahl(punkte, r.punkte | 0, tausender);
    const k = r.kombo;
    zeige(kombo, k.zahl > 0);
    if (k.zahl > 0) {
      setzeZahl(komboZahl, k.zahl);
      setzeZahl(komboFaktor, Math.round(k.faktor * 100), formFaktor);
      fuelle(komboBalken, k.rest / konfig.modi.kombo.fenster);
    }
    setzeZahl(rundenZeit, Math.floor(r.zeit), zeitKurz);

    // Fadenkreuz und Zielfernrohr
    const fernrohr = !!d && d.zielfernrohr === true && w.zielen >= O.zielfernrohrAb;
    zeige(blende, fernrohr);
    zeige(kreuz, !fernrohr && !leben.tot);
    if (!fernrohr) {
      let pixel = 3;
      if (!nah) {
        const halbFeld = spieler.sichtfeldGrad * Math.PI / 360;
        pixel += Math.tan(w.streuung > 0 ? w.streuung : 0) / Math.tan(halbFeld) * bildHoehe * 0.5;
      }
      const q = Math.round((pixel > 110 ? 110 : pixel) * 2);
      if (q !== spaltQ) { spaltQ = q; kreuzEl.style.setProperty('--ob-spalt', (q / 2) + 'px'); }
    }
    schalte(markeAn, uhr < markeBis);
    schalte(schadAn, uhr < schadBis);

    // Schadensrichtung
    for (let i = 0; i < richtungen.length; i++) {
      const e = richtungen[i];
      let deckQ = 0;
      if (uhr < e.bis) {
        const g = e.hatPos ? Math.atan2(-(e.x - spieler.pos.x), -(e.z - spieler.pos.z)) : e.gier;
        const grad = Math.round(-winkelUnterschied(spieler.gier, g) * GRAD_JE_RAD / 2) * 2;
        if (grad !== e.grad) { e.grad = grad; e.el.style.transform = 'rotate(' + grad + 'deg)'; }
        const rest = (e.bis - uhr) / O.schadensRichtungDauer;
        deckQ = Math.round((rest > 0.4 ? 1 : rest / 0.4) * 10);
        if (deckQ < 1) deckQ = 1;
      }
      if (deckQ !== e.deckQ) { e.deckQ = deckQ; e.el.style.opacity = String(deckQ / 10); }
    }

    // Truhe, Zeitlupe, Warnung, Mauszeiger
    const nahTruhe = f.truheNah;
    const truheDa = !!nahTruhe && !leben.tot;
    zeige(truhe, truheDa);
    if (truheDa) {
      const offenbar = nahTruhe.abstand <= konfig.fundstuecke.truhe.oeffnenRadius;
      schalte(truheOeffnen, offenbar);
      setzeText(truheText, offenbar ? truheOeffnenText : TEXTE.truheNah);
    }
    zeige(zeitlupe, r.zeitlupe.aktiv || uhr < zeitlupeBis);
    let gezielt = false;
    for (let i = 0; i < zielende.length; i++) if (zielende[i].bis > uhr) { gezielt = true; break; }
    zeige(warnung, gezielt && !leben.tot);
    zeige(maus, phase === 'spiel' && !eingabe.aktiv);

    // Einblendungen altern
    schalte(bannerAn, uhr < bannerBis);
    for (let i = 0; i < hinweise.length; i++) schalte(hinweise[i].an, uhr < hinweise[i].bis);
    for (let i = 0; i < stilZeilen.length; i++) {
      const z = stilZeilen[i];
      if (z.an && uhr >= z.bis) { z.an = false; z.el.classList.remove('ob-an'); }
    }
  }

  /** Raeumt alle Einblendungen ab (zurueck im Menue, vor der naechsten Runde). */
  function zuruecksetzen() {
    bannerBis = 0; markeBis = 0; schadBis = 0; zeitlupeBis = 0; schadSumme = 0; markeRang = -1;
    schwachstelleOffen = false; bossAlt = null;
    schalte(bannerAn, false);
    schalte(markeAn, false);
    schalte(schadAn, false);
    for (let i = 0; i < hinweise.length; i++) { hinweise[i].bis = 0; schalte(hinweise[i].an, false); }
    for (let i = 0; i < stilZeilen.length; i++) { const z = stilZeilen[i]; z.bis = 0; z.an = false; z.el.classList.remove('ob-an'); }
    for (let i = 0; i < richtungen.length; i++) { richtungen[i].bis = 0; richtungen[i].quelle = null; }
    for (let i = 0; i < zielende.length; i++) { zielende[i].bis = 0; zielende[i].id = null; }
  }

  /** Setzt die Beschriftung des Modus (bei Rundenstart). */
  function setzeModus(modus) {
    setzeText(modusText, modus === 'training' ? TEXTE.training : (modus === 'ueberleben' ? TEXTE.ueberleben : ''));
  }

  function setzeHoehe(pixel) { if (pixel > 0) { bildHoehe = pixel; spaltQ = -1; } }

  return { el, bild, zuruecksetzen, setzeModus, setzeHoehe, zeigeHinweis, zeigeBanner };
}
