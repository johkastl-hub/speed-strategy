// Pruefwerkzeuge fuer den Modulvertrag. Ohne three, ohne DOM. Genutzt von test/vertrag.test.mjs und von Modultests.

import { SCHICHT, MASKE } from './kollision.js';

const istZahl = (w) => typeof w === 'number' && Number.isFinite(w);
const istVektor = (p) => !!p && istZahl(p.x) && istZahl(p.y) && istZahl(p.z);
const WEGE = ['schnell', 'sicher', 'mitte', 'dach'];
const FUND_TYPEN = ['munition', 'heilung', 'beliebig'];

/** Empfohlene Mindestzahlen fuer die fertigen Karten (der Stummel liegt darunter). */
export const WELT_MINDESTENS = Object.freeze({
  arena: { gegnerStarts: 8, truhenPlaetze: 8, fundPlaetze: 8, sprungfelder: 3, knoten: 30, kisten: 10 },
  parcours: { tore: 4, dummys: 5, sprungfelder: 2, truhenPlaetze: 1, fundPlaetze: 1 },
});

/**
 * Prueft die Kartendaten des Moduls welt gegen den Vertrag.
 * @param {object} daten      ctx.module.welt.daten
 * @param {object} kollision  ctx.kollision
 * @param {object} konfig     ctx.konfig
 * @returns {{ fehler: string[], hinweise: string[] }}
 *   fehler: Vertragsbrueche (muss leer sein). hinweise: empfohlene Mindestzahlen, die noch nicht erreicht sind.
 */
export function pruefeWeltdaten(daten, kollision, konfig) {
  const fehler = [], hinweise = [];
  const f = (text) => fehler.push(text);
  if (!daten || typeof daten !== 'object') return { fehler: ['daten fehlt'], hinweise };
  if (daten.name !== 'arena' && daten.name !== 'parcours') f('name muss "arena" oder "parcours" sein, ist ' + JSON.stringify(daten.name));
  const g = daten.grenzen;
  if (!g || !istVektor(g.min) || !istVektor(g.max) || !(g.min.x < g.max.x && g.min.y < g.max.y && g.min.z < g.max.z)) f('grenzen: braucht min und max mit min < max');
  if (!istZahl(daten.todeshoehe) || (g && istVektor(g.min) && !(daten.todeshoehe < g.min.y))) f('todeshoehe muss eine Zahl unter grenzen.min.y sein');

  const S = konfig.spieler;
  const halb = { x: S.halbBreite, y: S.hoehe / 2, z: S.halbBreite };
  function pruefeStandplatz(wo, pos, hoehe, halbBreite) {
    if (!istVektor(pos)) { f(wo + ': pos fehlt oder ist kein Vektor'); return; }
    if (g && istVektor(g.min) && (pos.x < g.min.x || pos.x > g.max.x || pos.z < g.min.z || pos.z > g.max.z)) f(wo + ': liegt ausserhalb der grenzen');
    const boden = kollision.bodenUnter({ x: pos.x, y: pos.y + 0.5, z: pos.z }, 1.0, MASKE.FEST);
    if (!boden) f(wo + ': kein Boden innerhalb von 0,5 m unter pos (pos ist der Fusspunkt)');
    else if (Math.abs(boden.y - pos.y) > 0.05) f(wo + ': pos.y (' + pos.y + ') liegt nicht auf dem Boden (' + boden.y.toFixed(3) + ')');
    const h = { x: halbBreite, y: hoehe / 2 - 0.03, z: halbBreite };
    if (!kollision.istFrei({ x: pos.x, y: pos.y + hoehe / 2 + 0.03, z: pos.z }, h, MASKE.FEST)) f(wo + ': dort ist kein Platz fuer eine Figur (steckt in einem festen Koerper)');
  }

  const start = daten.spielerStart;
  if (!start || !istZahl(start.gier)) f('spielerStart: braucht { pos, gier }');
  else pruefeStandplatz('spielerStart', start.pos, S.hoehe, halb.x);

  const liste = (name) => { if (!Array.isArray(daten[name])) { f(name + ' muss eine Liste sein'); return []; } return daten[name]; };
  liste('gegnerStarts').forEach((p, i) => {
    if (!p || !istZahl(p.gier)) f('gegnerStarts[' + i + ']: braucht { pos, gier }');
    else pruefeStandplatz('gegnerStarts[' + i + ']', p.pos, 1.9, 0.45);
  });
  if (daten.bossStart !== null && daten.bossStart !== undefined) {
    if (!istZahl(daten.bossStart.gier)) f('bossStart: braucht { pos, gier } oder ist null');
    else pruefeStandplatz('bossStart', daten.bossStart.pos, konfig.gegner.rollen.endgegner.hoehe, konfig.gegner.rollen.endgegner.halbBreite);
  } else if (daten.name === 'arena') f('bossStart fehlt (in der Arena Pflicht)');
  liste('truhenPlaetze').forEach((p, i) => { if (!p || !istVektor(p.pos)) f('truhenPlaetze[' + i + ']: braucht { pos }'); });
  liste('fundPlaetze').forEach((p, i) => {
    if (!p || !istVektor(p.pos)) f('fundPlaetze[' + i + ']: braucht { pos, typ }');
    else if (FUND_TYPEN.indexOf(p.typ) < 0) f('fundPlaetze[' + i + ']: typ muss einer von ' + FUND_TYPEN.join(', ') + ' sein');
  });
  liste('sprungfelder').forEach((s, i) => {
    if (!s || !istVektor(s.pos) || !istVektor(s.halb) || !istVektor(s.impuls)) { f('sprungfelder[' + i + ']: braucht { pos, halb, impuls, koerper }'); return; }
    const k = s.koerper;
    if (!k || !k.aktiv || k.schicht !== SCHICHT.AUSLOESER || k.art !== 'sprungfeld') f('sprungfelder[' + i + ']: koerper muss ein angemeldeter Ausloeser mit art "sprungfeld" sein');
    else if (!k.daten || !istVektor(k.daten.impuls)) f('sprungfelder[' + i + ']: koerper.daten.impuls fehlt');
  });
  liste('kisten').forEach((w, i) => {
    if (!w || w.art !== 'kiste' || !w.leben || !Array.isArray(w.koerper) || w.koerper.length < 1) f('kisten[' + i + ']: muss ein Wesen der art "kiste" mit Trefferkoerper sein');
    else if (w.koerper[0].schicht !== SCHICHT.KISTE) f('kisten[' + i + ']: Trefferkoerper muss in der Schicht KISTE liegen');
  });

  // Wegnetz
  const knoten = daten.wegnetz && Array.isArray(daten.wegnetz.knoten) ? daten.wegnetz.knoten : null;
  if (!knoten) f('wegnetz.knoten muss eine Liste sein');
  else {
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    knoten.forEach((k, i) => {
      if (!k || k.id !== i) { f('wegnetz.knoten[' + i + ']: id muss gleich dem Listenplatz sein'); return; }
      if (!istVektor(k.pos)) { f('wegnetz.knoten[' + i + ']: pos fehlt'); return; }
      if (WEGE.indexOf(k.weg) < 0) f('wegnetz.knoten[' + i + ']: weg muss einer von ' + WEGE.join(', ') + ' sein');
      if (typeof k.deckung !== 'boolean') f('wegnetz.knoten[' + i + ']: deckung muss true oder false sein');
      if (!Array.isArray(k.nachbarn)) { f('wegnetz.knoten[' + i + ']: nachbarn muss eine Liste sein'); return; }
      for (const n of k.nachbarn) {
        const ziel = knoten[n];
        if (!ziel || n === i) { f('wegnetz.knoten[' + i + ']: Nachbar ' + n + ' gibt es nicht'); continue; }
        if (!Array.isArray(ziel.nachbarn) || ziel.nachbarn.indexOf(i) < 0) f('wegnetz: Kante ' + i + ' nach ' + n + ' fehlt in der Gegenrichtung');
        if (n > i && istVektor(ziel.pos)) {
          a.x = k.pos.x; a.y = k.pos.y + 0.6; a.z = k.pos.z;
          b.x = ziel.pos.x; b.y = ziel.pos.y + 0.6; b.z = ziel.pos.z;
          if (!kollision.sichtlinie(a, b, SCHICHT.WELT)) f('wegnetz: Kante ' + i + ' nach ' + n + ' fuehrt durch einen festen Koerper der Welt');
        }
      }
    });
    if (knoten.length > 1) {
      // Zusammenhang: von Knoten 0 aus muss jeder erreichbar sein.
      const gesehen = new Set([0]), offen = [0];
      while (offen.length) { const i = offen.pop(); for (const n of (knoten[i].nachbarn || [])) if (knoten[n] && !gesehen.has(n)) { gesehen.add(n); offen.push(n); } }
      if (gesehen.size !== knoten.length) f('wegnetz: nicht zusammenhaengend (' + gesehen.size + ' von ' + knoten.length + ' Knoten von Knoten 0 aus erreichbar)');
    }
  }

  // Parcours
  const quader = (wo, q) => { if (!q || !istVektor(q.mitte) || !istVektor(q.halb)) f(wo + ': braucht { mitte, halb }'); };
  if (daten.name === 'parcours') {
    const p = daten.parcours;
    if (!p) f('parcours fehlt (im Trainingsparcours Pflicht)');
    else {
      if (!p.start || !istVektor(p.start.pos) || !istZahl(p.start.gier)) f('parcours.start: braucht { pos, gier }');
      if (!Array.isArray(p.tore) || p.tore.length < 1) f('parcours.tore: mindestens ein Tor'); else p.tore.forEach((t, i) => quader('parcours.tore[' + i + ']', t));
      quader('parcours.ziel', p.ziel);
      if (!Array.isArray(p.dummys)) f('parcours.dummys muss eine Liste sein');
      else p.dummys.forEach((d, i) => { if (!d || !istZahl(d.gier)) f('parcours.dummys[' + i + ']: braucht { pos, gier }'); else pruefeStandplatz('parcours.dummys[' + i + ']', d.pos, 1.9, 0.45); });
    }
  } else if (daten.parcours !== null && daten.parcours !== undefined) f('parcours muss in der Arena null sein');

  // Empfohlene Mindestzahlen
  const min = WELT_MINDESTENS[daten.name] || {};
  const zaehle = { gegnerStarts: (daten.gegnerStarts || []).length, truhenPlaetze: (daten.truhenPlaetze || []).length,
    fundPlaetze: (daten.fundPlaetze || []).length, sprungfelder: (daten.sprungfelder || []).length, kisten: (daten.kisten || []).length,
    knoten: knoten ? knoten.length : 0, tore: daten.parcours && daten.parcours.tore ? daten.parcours.tore.length : 0,
    dummys: daten.parcours && daten.parcours.dummys ? daten.parcours.dummys.length : 0 };
  for (const name of Object.keys(min)) if (zaehle[name] < min[name]) hinweise.push(daten.name + ': ' + name + ' = ' + zaehle[name] + ', empfohlen mindestens ' + min[name]);
  return { fehler, hinweise };
}

/**
 * Prueft eine Figur aus src/figuren gegen den Vertrag.
 * @param {object} figur  Rueckgabe von erzeugeFigur
 * @returns {string[]} Vertragsbrueche (muss leer sein)
 */
export function pruefeFigur(figur) {
  const fehler = [];
  if (!figur || typeof figur !== 'object') return ['Figur fehlt'];
  if (!figur.objekt || !figur.objekt.isObject3D) fehler.push('objekt muss ein THREE.Object3D sein');
  if (!istZahl(figur.hoehe) || figur.hoehe <= 0) fehler.push('hoehe muss eine positive Zahl sein');
  if (!figur.zonen || !figur.zonen.koerper || !figur.zonen.kopf) fehler.push('zonen braucht mindestens koerper und kopf');
  else for (const zone of Object.keys(figur.zonen)) {
    const z = figur.zonen[zone];
    if (!istVektor(z.mitte) || !istVektor(z.halb)) fehler.push('zonen.' + zone + ': braucht { mitte, halb }');
    else if (z.mitte.y - z.halb.y < -0.01 || z.mitte.y + z.halb.y > figur.hoehe + 0.3) fehler.push('zonen.' + zone + ': liegt nicht zwischen Fusspunkt und Kopfhoehe');
  }
  if (!istVektor(figur.muendung)) fehler.push('muendung muss ein Vektor sein');
  for (const name of ['setzeAnimation', 'aktualisiere', 'setzeCharakter', 'entsorge']) if (typeof figur[name] !== 'function') fehler.push(name + ' muss eine Funktion sein');
  return fehler;
}
