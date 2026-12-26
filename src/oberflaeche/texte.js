// Texte und Zahlenformen der Oberflaeche. Ohne DOM, ohne three: laeuft auch kopflos und ist in Node pruefbar.
// Alle Anzeigetexte deutsch, mit echten Umlauten und ohne Gedankenstriche.

/** Feste Beschriftungen. Was in KONFIG steht (Waffen, Rollen, Tasten, Teile), wird von dort gelesen. */
export const TEXTE = Object.freeze({
  ueberleben: 'Überleben',
  training: 'Training',
  charakter: 'Charakter erstellen',
  einstellungen: 'Einstellungen',
  tasten: 'Tastenübersicht',
  weiter: 'Weiter',
  neuStarten: 'Neu starten',
  hauptmenue: 'Hauptmenü',
  nochmal: 'Nochmal',
  zurueck: 'Zurück',
  fertig: 'Fertig',
  pause: 'Pause',
  standardwerte: 'Standardwerte',
  zufall: 'Zufall',
  standard: 'Standard',
  alterTitel: 'Altersdarstellung',
  alterAlle: 'Für alle',
  alterAlleText: 'Farbkleckse statt Blut',
  alterAb18: 'Ab 18',
  alterAb18Text: 'Blut und härtere Treffer',
  alterSatz: 'Es wechselt nur die Darstellung. Das Spiel selbst bleibt gleich.',
  alterFrage: 'Diese Darstellung zeigt Blut und härtere Treffer. Bist du mindestens 18 Jahre alt?',
  alterJa: 'Ja, einschalten',
  alterNein: 'Nein',
  lautstaerke: 'Lautstärke',
  musik: 'Musik',
  empfindlichkeit: 'Mausempfindlichkeit',
  sichtfeld: 'Sichtfeld',
  grafikTitel: 'Grafik',
  grafikNiedrig: 'Niedrig',
  grafikNiedrigText: 'Schnellstes Bild, ohne Schatten',
  grafikMittel: 'Mittel',
  grafikMittelText: 'Empfohlen, mit Schatten',
  grafikHoch: 'Hoch',
  grafikHochText: 'Schärfstes Bild, mit Schatten',
  grafikSatz: 'Wirkt sofort, auch mitten in der Runde. Ruckelt das Spiel, hilft die Stufe Niedrig.',
  name: 'Name',
  farben: 'Farben',
  ausruestung: 'Ausrüstung',
  drehen: 'Ziehen dreht die Figur',
  stehen: 'Stehen',
  laufen: 'Laufen',
  vorschauFehlt: 'Die Vorschau ist auf diesem Gerät nicht verfügbar. Deine Auswahl wird trotzdem gespeichert.',
  leben: 'Leben',
  energie: 'Energie',
  ausweichen: 'Ausweichen',
  lockvogel: 'Lockvogel',
  nahkampf: 'Nahkampf',
  laedtNach: 'Lädt nach',
  keineMunition: 'Keine Munition',
  magazinLeer: 'Magazin leer',
  schaden: 'Schaden',
  vollAufgeladen: 'Voll aufgeladen',
  punkte: 'Punkte',
  kombo: 'Kombo',
  komboVerloren: 'Kombo verloren',
  welle: 'Welle',
  gegner: 'Gegner',
  endgegner: 'Endgegner',
  endgegnerTipp: 'Triff die leuchtende Schwachstelle am Rücken',
  schwachstelleOffen: 'Schwachstelle offen',
  schwachstelleZu: 'Schwachstelle geschlossen',
  wellenStart: 'beginnt in',
  wellenBereit: 'Bereit machen',
  welleGeschafft: 'Welle geschafft',
  truheNah: 'Truhe in der Nähe',
  truheOeffnen: 'Truhe öffnen',
  zeitlupe: 'Zeitlupe',
  scharfschuetze: 'Scharfschütze zielt auf dich',
  mausFangen: 'Klicke ins Bild, um die Maus zu fangen',
  trainingBereit: 'Bereit',
  trainingLos: 'Lauf los, dann startet die Zeit',
  zeitLaeuft: 'Die Zeit läuft',
  tor: 'Tor',
  ziel: 'Ziel',
  dummys: 'Dummys',
  bestzeit: 'Bestzeit',
  keineBestzeit: 'Noch keine Bestzeit',
  neueBestzeit: 'Neue Bestzeit',
  level: 'Level',
  fluggeraet: 'Fluggerät',
  munitionAufgefuellt: 'Munition aufgefüllt',
  von: 'von',
  oder: 'oder',
  halten: 'halten',
  einAus: 'ein und aus',
  wechseln: 'wechseln',
});

/** Beschriftung der Teilegruppen von KONFIG.charakter.teile. */
export const TEIL_GRUPPEN = Object.freeze({
  kopf: 'Kopf', schultern: 'Schultern', ruecken: 'Rücken', handschuhe: 'Handschuhe', beine: 'Beine',
});

/** Kurze Tipps fuer das Hauptmenue. */
export const TIPPS = Object.freeze([
  'Tempo lädt die Waffe auf. Wer schnell ist, trifft härter.',
  'Unsichtbare Truhen verraten sich durch ein Flimmern und ein leises Summen.',
  'Nach einem knappen Ausweichsprung läuft die Zeit kurz langsamer.',
  'Rutschen, Wandlauf und Treffer in einer Kette bauen die Kombo auf.',
  'Der Endgegner ist an der leuchtenden Stelle am Rücken am verwundbarsten.',
  'Der Lockvogel lenkt Gegner ab. So kommst du in ihren Rücken.',
  'In den Truhen liegen Jetpack, Hoverboard, Raketenschuhe und Waffenaufsätze.',
]);

function endlich(w, ersatz = 0) { return typeof w === 'number' && Number.isFinite(w) ? w : ersatz; }

/** Zahl mit Dezimalkomma. */
export function komma(n, stellen = 1) { return endlich(n).toFixed(stellen).replace('.', ','); }

/** Ganze Zahl mit Tausenderpunkten: 12450 wird "12.450". */
export function tausender(n) {
  const ganz = Math.round(endlich(n));
  const roh = String(Math.abs(ganz));
  let aus = '';
  for (let i = 0; i < roh.length; i++) {
    if (i > 0 && (roh.length - i) % 3 === 0) aus += '.';
    aus += roh[i];
  }
  return (ganz < 0 ? 'minus ' : '') + aus;
}

function zwei(n) { return n < 10 ? '0' + n : String(n); }

/** Zeit mit Hundertsteln: 83,456 s wird "1:23,45". Ohne gueltige Zeit kommt ersatz. */
export function zeitText(sekunden, ersatz = '') {
  if (typeof sekunden !== 'number' || !Number.isFinite(sekunden) || sekunden < 0) return ersatz;
  const hundertstel = Math.floor(sekunden * 100 + 1e-6);
  const min = Math.floor(hundertstel / 6000);
  const sek = Math.floor(hundertstel / 100) % 60;
  return min + ':' + zwei(sek) + ',' + zwei(hundertstel % 100);
}

/** Zeit in Minuten und Sekunden: 83,4 s wird "1:23". */
export function zeitKurz(sekunden) {
  const s = Math.max(0, Math.floor(endlich(sekunden)));
  return Math.floor(s / 60) + ':' + zwei(s % 60);
}

/** Prozent aus einem Anteil 0 bis 1: 0,8 wird "80 %". */
export function prozent(anteil) { return Math.round(endlich(anteil) * 100) + ' %'; }

/**
 * Beschriftung der Tasten einer Aktion aus KONFIG.eingabe (tasten, tastenNamen).
 * @param {object} konfig
 * @param {string} aktion
 * @param {boolean} [alle] true: alle Tasten mit "oder" verbunden, false: nur die erste
 */
export function tasteText(konfig, aktion, alle = false) {
  const e = konfig.eingabe;
  const tasten = (e.tasten && e.tasten[aktion]) || [];
  if (tasten.length === 0) return '';
  const namen = tasten.map((t) => (e.tastenNamen && e.tastenNamen[t]) || t);
  return alle ? namen.join(' ' + TEXTE.oder + ' ') : namen[0];
}

const TASTEN_GRUPPEN = [
  { titel: 'Bewegung', aktionen: ['vor', 'zurueck', 'links', 'rechts', 'springen', 'sprinten', 'ducken', 'dash', 'haken'] },
  { titel: 'Fluggeräte', aktionen: ['fluggeraet', 'fluggeraetWechsel'] },
  { titel: 'Kampf', aktionen: ['feuer', 'zielen', 'nachladen', 'waffe1', 'waffe2', 'waffe3', 'waffe4', 'waffe5', 'waffeNaechste', 'waffeVorige'] },
  { titel: 'Fundstücke und Spiel', aktionen: ['benutzen', 'lockvogel', 'pause', 'uebersicht'] },
];

/**
 * Tastenuebersicht aus KONFIG.eingabe: nichts ist von Hand abgeschrieben, jede Aktion aus tasten erscheint genau einmal.
 * Aktionen, die keine der Gruppen kennt, landen in der letzten Gruppe.
 * @returns {Array<{ titel: string, zeilen: Array<{ aktion: string, name: string, tasten: string }> }>}
 */
export function tastenGruppen(konfig) {
  const e = konfig.eingabe;
  const offen = new Set(Object.keys(e.tasten));
  const gruppen = TASTEN_GRUPPEN.map((g) => ({ titel: g.titel, zeilen: [] }));
  const zeile = (aktion) => ({
    aktion,
    name: (e.aktionsNamen && e.aktionsNamen[aktion]) || aktion,
    tasten: tasteText(konfig, aktion, true),
  });
  TASTEN_GRUPPEN.forEach((g, i) => {
    for (const aktion of g.aktionen) {
      if (!offen.has(aktion)) continue;
      offen.delete(aktion);
      gruppen[i].zeilen.push(zeile(aktion));
    }
  });
  for (const aktion of offen) gruppen[gruppen.length - 1].zeilen.push(zeile(aktion));
  return gruppen.filter((g) => g.zeilen.length > 0);
}

/**
 * Inhalt des Rundenendes aus dem Ergebnis (ARCHITEKTUR.md, Abschnitt 7). Fehlende Felder zaehlen als 0.
 * @returns {{ titel: string, modus: string, haupt: { name: string, wert: string },
 *             zeilen: Array<{ name: string, wert: string }>, marken: string[] }}
 */
export function ergebnisAnsicht(ergebnis) {
  const e = ergebnis || {};
  const training = e.modus === 'training';
  const titel = e.grund === 'ziel' ? 'Ziel erreicht' : (e.grund === 'abbruch' ? 'Runde abgebrochen' : 'Runde vorbei');
  const hatZeit = training && typeof e.trainingZeit === 'number' && Number.isFinite(e.trainingZeit);
  const haupt = hatZeit
    ? { name: 'Zeit', wert: zeitText(e.trainingZeit) }
    : { name: TEXTE.punkte, wert: tausender(e.punkte) };
  const zeilen = [];
  if (training) {
    zeilen.push({ name: TEXTE.bestzeit, wert: zeitText(e.bestzeit, 'keine') });
    if (hatZeit) zeilen.push({ name: TEXTE.punkte, wert: tausender(e.punkte) });
    zeilen.push({ name: 'Getroffene Dummys', wert: tausender(e.abschuesse) });
  } else {
    zeilen.push({ name: TEXTE.welle, wert: tausender(e.welle) });
    zeilen.push({ name: 'Abschüsse', wert: tausender(e.abschuesse) });
    zeilen.push({ name: 'Kopftreffer', wert: tausender(e.kopftreffer) });
  }
  zeilen.push({ name: 'Höchste Kombo', wert: tausender(e.hoechsteKombo) });
  zeilen.push({ name: 'Stilpunkte', wert: tausender(e.stilpunkte) });
  if (!training) zeilen.push({ name: 'Spielzeit', wert: zeitKurz(e.zeit) });
  zeilen.push({ name: 'Erfahrung', wert: '+' + tausender(e.epErhalten) + ' EP' });
  zeilen.push({ name: TEXTE.level, wert: tausender(endlich(e.level, 1)) });
  const marken = [];
  if (e.neueBestzeit) marken.push(TEXTE.neueBestzeit);
  if (e.levelAufstieg) marken.push(TEXTE.level + ' ' + tausender(endlich(e.level, 1)) + ' erreicht');
  return { titel, modus: training ? TEXTE.training : TEXTE.ueberleben, haupt, zeilen, marken };
}

/**
 * Zeilen der Profilkarte im Hauptmenue.
 * @returns {Array<{ name: string, wert: string }>}
 */
export function profilZeilen(profil) {
  const p = profil || {};
  return [
    { name: 'Höchste Welle', wert: tausender(p.rekordWelle) },
    { name: 'Meiste Punkte', wert: tausender(p.rekordPunkte) },
    { name: TEXTE.bestzeit + ' im Training', wert: zeitText(p.bestzeit, 'keine') },
    { name: 'Gespielte Runden', wert: tausender(p.runden) },
  ];
}
