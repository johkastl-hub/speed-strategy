// STUMMEL des Moduls waffen. Erfuellt den Vertrag (ARCHITEKTUR.md, Abschnitt "waffen") und tut sichtbar wenig:
// alle fuenf Waffen als Daten, Schuss per Strahl ohne Streuung, Munition, Nachladen, Wechsel, Messer.
// Kein Waffenmodell, kein Rueckstoss, kein Zielen. Feste Kopie des Stummels: gehoert dem Kern, wird NICHT ersetzt (Ersatz und Testpartner).

import { E, MASKE, SCHICHT, tempoBonus } from '../../kern/index.js';

/** Kennzeichen des Stummels. Echte Module exportieren das NICHT. */
export const STUMMEL = true;

export function erzeuge(ctx) {
  const { konfig, zustand, eingabe, kollision, schaden, ereignisse } = ctx;
  const W = konfig.waffen;
  const w = zustand.waffen;
  const s = zustand.spieler;
  let feuerBereitAb = 0;
  const treffer = kollision.neuerTreffer();
  const strahlOpt = { maske: MASKE.SCHUSS_SPIELER, aus: treffer };
  const nahe = [];

  function setzeZurueck() {
    w.aktuell = W.start;
    w.besitz = W.reihenfolge.slice();
    for (const id of W.reihenfolge) {
      w.magazin[id] = W.daten[id].magazin;
      w.magazinGroesse[id] = W.daten[id].magazin;
      w.reserve[id] = W.daten[id].reserveStart;
      w.aufsaetze[id] = [];
    }
    w.nachladen.aktiv = false; w.nachladen.rest = 0; w.nachladen.dauer = 0;
    w.wechselRest = 0; w.zielen = 0; w.zielFaktor = 1; w.tempoBonus = 1; w.streuung = 0;
    feuerBereitAb = 0;
  }

  function wechsle(zu) {
    if (zu === w.aktuell || w.besitz.indexOf(zu) < 0) return;
    const von = w.aktuell;
    w.aktuell = zu;
    w.nachladen.aktiv = false; w.nachladen.rest = 0;
    w.wechselRest = W.wechselDauer;
    w.zielFaktor = W.daten[zu].zielFaktor;
    ereignisse.sende(E.WAFFE_GEWECHSELT, { von, zu });
  }

  function beginneNachladen() {
    const id = w.aktuell, d = W.daten[id];
    if (d.art !== 'strahl' || w.nachladen.aktiv) return;
    if (w.magazin[id] >= w.magazinGroesse[id] || w.reserve[id] <= 0) return;
    w.nachladen.aktiv = true; w.nachladen.dauer = d.nachladen; w.nachladen.rest = d.nachladen;
    ereignisse.sende(E.WAFFE_NACHLADEN, { waffe: id, dauer: d.nachladen });
  }

  function schiesse() {
    const id = w.aktuell, d = W.daten[id];
    feuerBereitAb = zustand.zeit + 1 / d.feuerrate;
    const bonus = w.tempoBonus;

    if (d.art === 'nahkampf') {
      // Messer: naechstes gegnerisches Wesen in Reichweite vor dem Spieler.
      const vorn = { x: s.auge.x + s.blick.x * d.reichweite * 0.5, y: s.auge.y + s.blick.y * d.reichweite * 0.5, z: s.auge.z + s.blick.z * d.reichweite * 0.5 };
      kollision.inKugel(vorn, d.reichweite * 0.5 + d.trefferRadius, SCHICHT.GEGNER | SCHICHT.KISTE, nahe);
      let ziel = null;
      for (const k of nahe) { if (k.besitzer && !k.besitzer.leben.tot) { ziel = k; break; } }
      if (ziel) {
        schaden.zufuegen(ziel.besitzer, { menge: d.schaden * bonus, quelle: s, waffe: id, art: 'nahkampf', zone: ziel.zone || 'koerper', punkt: vorn, richtung: s.blick });
      }
      ereignisse.sende(E.WAFFE_MESSER, { getroffen: !!ziel, wesen: ziel ? ziel.besitzer : null });
      return;
    }

    if (w.magazin[id] <= 0) { ereignisse.sende(E.WAFFE_LEER, { waffe: id }); beginneNachladen(); return; }
    w.magazin[id]--;
    const strahlen = [];
    for (let i = 0; i < d.kugeln; i++) {
      const tr = kollision.strahl(s.auge, s.blick, d.reichweite, strahlOpt);
      if (tr) {
        strahlen.push({ ende: { x: tr.punkt.x, y: tr.punkt.y, z: tr.punkt.z }, getroffen: true, normale: { x: tr.normale.x, y: tr.normale.y, z: tr.normale.z }, koerper: tr.koerper, wesen: tr.wesen, zone: tr.zone });
        if (tr.wesen) {
          const kopf = tr.zone === 'kopf' ? d.kopfFaktor : 1;
          schaden.zufuegen(tr.wesen, { menge: d.schaden * bonus * kopf, quelle: s, waffe: id, art: 'kugel', zone: tr.zone || 'koerper', punkt: tr.punkt, normale: tr.normale, richtung: s.blick });
        }
      } else {
        strahlen.push({ ende: { x: s.auge.x + s.blick.x * d.reichweite, y: s.auge.y + s.blick.y * d.reichweite, z: s.auge.z + s.blick.z * d.reichweite }, getroffen: false, normale: null, koerper: null, wesen: null, zone: null });
      }
    }
    const leise = w.aufsaetze[id].indexOf('schalldaempfer') >= 0;
    ereignisse.sende(E.WAFFE_SCHUSS, { waffe: id, start: s.auge, auge: s.auge, strahlen, leise, tempoBonus: bonus });
  }

  function schritt(dt) {
    if (s.leben.tot) return;
    w.tempoBonus = tempoBonus(s.tempo, konfig);
    if (w.wechselRest > 0) w.wechselRest = Math.max(0, w.wechselRest - dt);

    for (let i = 0; i < W.reihenfolge.length; i++) {
      if (eingabe.ebenGedrueckt('waffe' + (i + 1))) wechsle(W.reihenfolge[i]);
    }
    if (eingabe.ebenGedrueckt('waffeNaechste') || eingabe.ebenGedrueckt('waffeVorige')) {
      const n = w.besitz.length, i = w.besitz.indexOf(w.aktuell);
      wechsle(w.besitz[(i + (eingabe.ebenGedrueckt('waffeNaechste') ? 1 : n - 1)) % n]);
    }
    if (eingabe.ebenGedrueckt('nachladen')) beginneNachladen();

    if (w.nachladen.aktiv) {
      w.nachladen.rest -= dt;
      if (w.nachladen.rest <= 0) {
        const id = w.aktuell;
        const menge = Math.min(w.magazinGroesse[id] - w.magazin[id], w.reserve[id]);
        w.magazin[id] += menge; w.reserve[id] -= menge;
        w.nachladen.aktiv = false; w.nachladen.rest = 0;
        ereignisse.sende(E.WAFFE_NACHGELADEN, { waffe: id });
      }
      return;
    }

    const d = W.daten[w.aktuell];
    const will = d.automatisch ? eingabe.gedrueckt('feuer') : eingabe.ebenGedrueckt('feuer');
    if (will && w.wechselRest <= 0 && zustand.zeit >= feuerBereitAb) schiesse();
  }

  ereignisse.an(E.FUNDSTUECK_AUFGENOMMEN, (d) => {
    if (d.typ === 'munition') {
      for (const id of W.reihenfolge) {
        const max = W.daten[id].reserveMax;
        w.reserve[id] = Math.min(max, w.reserve[id] + Math.ceil(max * (d.anteil || 0.5)));
      }
    } else if (d.typ === 'aufsatz') {
      const waffe = d.waffe || w.aktuell;
      if (W.aufsatzErlaubt[waffe].indexOf(d.aufsatz) >= 0 && w.aufsaetze[waffe].indexOf(d.aufsatz) < 0) {
        w.aufsaetze[waffe].push(d.aufsatz);
        if (d.aufsatz === 'magazin') w.magazinGroesse[waffe] = Math.round(W.daten[waffe].magazin * W.aufsaetze.magazin.magazinMal);
        ereignisse.sende(E.WAFFE_AUFSATZ, { waffe, aufsatz: d.aufsatz });
      }
    }
  });

  return {
    name: 'waffen',
    starte() { setzeZurueck(); w.zielFaktor = W.daten[w.aktuell].zielFaktor; },
    schritt,
    /** Wechselt zur Waffe mit der Kennung (wenn im Besitz). */
    wechsle,
  };
}
