// Modul waffen: Pistole, Sturmgewehr, Schrotflinte, Scharfschuetzengewehr, Messer.
// Wechseln, Munition, Nachladen, Streuung, Rueckstoss, Treffer per Strahl ueber den Kollisionskern, Kopftreffer,
// Tempo-Schadensbonus, Zielen, Aufsaetze. Dazu das Waffenmodell der Ich-Sicht (nur Browser, siehe modell.js).
//
// Die Simulation (erzeuge, starte, beende, schritt) laeuft ohne DOM. Das Modell entsteht nur hinter der Kopflos-Weiche.
// Vertrag: ARCHITEKTUR.md, Abschnitt 10.3.

import { E, MASKE, SCHICHT, tempoBonus, klemme01, mischeZahl, TAU } from '../kern/index.js';
import { muendungImSichtraum } from './posen.js';
import { erzeugeWaffenmodell } from './modell.js';

/**
 * Eigene Abstimmwerte (Abschnitt waffen). Vorhandene Schluessel bleiben, es kommen nur neue dazu.
 */
export const ABSTIMMUNG = {
  waffen: {
    feuerPuffer: 0.12,              // s: ein Klick kurz vor "bereit" loest trotzdem aus (Halbautomatik, Messer)
    leerNachladeVerzoegerung: 0.2,  // s nach dem letzten Schuss bis zum selbsttaetigen Nachladen
    aufsatzErsatzAnteil: 0.5,       // Munition (Anteil der Hoechstreserve), wenn ein Aufsatz nirgends passt
    rueckstossAnstieg: 45,          // 1/s: so schnell kommt der Blickstoss an (weich statt als Sprung)
    rueckstossZielen: 0.7,          // Faktor auf den Rueckstoss bei voll angelegter Waffe
    daten: {
      // streuungSchuss: Zuschlag je Schuss (rad), streuungSchussMax: Deckel, streuungErholung: 1/s
      pistole: { streuungSchuss: 0.004, streuungSchussMax: 0.014, streuungErholung: 9 },
      sturmgewehr: { streuungSchuss: 0.0026, streuungSchussMax: 0.010, streuungErholung: 4.5 },   // Dauerfeuer: etwa 0,012 auf 0,020
      schrotflinte: { streuungSchuss: 0, streuungSchussMax: 0, streuungErholung: 6 },
      scharfschuetzengewehr: { streuungSchuss: 0, streuungSchussMax: 0, streuungErholung: 5 },
      messer: { rueckenWinkel: 0.5 },   // Kosinus: so gleichgerichtet muessen Blick des Spielers und des Ziels sein
    },
  },
};

const MAX_KUGELN = 32;

/** Strahlfilter: Trefferkoerper schon toter Wesen zaehlen nicht (die naechste Schrotkugel fliegt hindurch). */
function nurLebende(k) {
  const b = k.besitzer;
  return !(b && b.leben && b.leben.tot);
}

/**
 * @param {object} ctx gemeinsamer Kontext
 */
export function erzeuge(ctx) {
  const { konfig, zustand, eingabe, kollision, schaden, ereignisse, zufall } = ctx;
  const W = konfig.waffen;
  const w = zustand.waffen;
  const s = zustand.spieler;

  // ---- Arbeitsobjekte (einmal angelegt, kein Muell im laufenden Betrieb) ----
  const treffer = kollision.neuerTreffer();
  const strahlOpt = { maske: MASKE.SCHUSS_SPIELER, filter: nurLebende, aus: treffer };
  const sichtOpt = { ignoriere: null };
  const nahe = [];
  const richtung = { x: 0, y: 0, z: -1 };
  const muendungLokal = { x: 0, y: 0, z: 0 };
  const aufsatzInfo = { fernrohr: false, daempfer: false };
  const hiebPunkt = { x: 0, y: 0, z: 0 };
  const kugelMitte = { x: 0, y: 0, z: 0 };
  const strahlBecken = [], normalenBecken = [];
  for (let i = 0; i < MAX_KUGELN; i++) {
    strahlBecken.push({ ende: { x: 0, y: 0, z: 0 }, getroffen: false, normale: null, koerper: null, wesen: null, zone: null });
    normalenBecken.push({ x: 0, y: 0, z: 0 });
  }
  // Wiederverwendete Nutzlasten (Hoerer duerfen sie nicht behalten).
  const nSchuss = { waffe: '', start: { x: 0, y: 0, z: 0 }, auge: { x: 0, y: 0, z: 0 }, strahlen: [], leise: false, tempoBonus: 1 };
  const nSchaden = { menge: 0, quelle: s, waffe: '', art: 'kugel', zone: 'koerper', punkt: null, normale: null, richtung: null };
  const nLeer = { waffe: '' };
  const nNachladen = { waffe: '', dauer: 0 };
  const nNachgeladen = { waffe: '' };
  const nGewechselt = { von: '', zu: '' };
  const nMesser = { getroffen: false, wesen: null };
  const nZielen = { an: false, waffe: '' };
  const nAufsatz = { waffe: '', aufsatz: '' };

  const wechselAktionen = [];
  for (let i = 0; i < W.reihenfolge.length && i < 5; i++) wechselAktionen.push('waffe' + (i + 1));

  // ---- Innerer Zustand ----
  /** @type {Record<string, number>} Spielzeit, ab der die Waffe wieder feuern darf */
  const bereitAb = {};
  let feuerPufferBis = -1;
  let leerGemeldet = false;
  let autoNachladenAb = -1;
  let zielWunsch = false;
  let waerme = 0;                 // Streuungszuschlag durch Dauerfeuer (rad)
  let stossRestNick = 0, stossRestGier = 0;     // Blickstoss, der noch ankommt
  let stossOffenNick = 0, stossOffenGier = 0;   // angekommener Blickstoss, der sich noch erholt
  let stossErholung = 8;
  let hiebSeite = 1;

  // ---- Waffenmodell (nur Browser) ----
  /** @type {ReturnType<typeof erzeugeWaffenmodell>|null} */
  let modell = null;
  if (!ctx.kopflos) {
    try {
      modell = erzeugeWaffenmodell({ konfig, charakter: zustand.charakter });
      ctx.kamera.add(modell.wurzel);
      modell.wurzel.visible = false;
    } catch (f) {
      modell = null;
      ctx.melde(f, 'waffen.modell');
    }
  }

  function hat(id, aufsatz) {
    const liste = w.aufsaetze[id];
    return !!liste && liste.indexOf(aufsatz) >= 0;
  }

  function zielFaktorVon(id) {
    const d = W.daten[id];
    if (!d) return 1;
    let f = d.zielFaktor === undefined ? 1 : d.zielFaktor;
    if (hat(id, 'zielfernrohr')) f *= W.aufsaetze.zielfernrohr.zielFaktorMal;
    return f;
  }

  function meldeZielen(an, waffe) {
    if (zielWunsch === an) return;
    zielWunsch = an;
    nZielen.an = an; nZielen.waffe = waffe;
    ereignisse.sende(E.WAFFE_ZIELEN, nZielen);
  }

  function brichNachladenAb() {
    w.nachladen.aktiv = false; w.nachladen.rest = 0; w.nachladen.dauer = 0;
    autoNachladenAb = -1;
  }

  function setzeZurueck() {
    w.aktuell = W.start;
    if (!Array.isArray(w.besitz)) w.besitz = [];
    w.besitz.length = 0;
    for (const id of W.reihenfolge) {
      const d = W.daten[id];
      w.besitz.push(id);
      w.magazin[id] = d.magazin;
      w.magazinGroesse[id] = d.magazin;
      w.reserve[id] = d.reserveStart;
      if (Array.isArray(w.aufsaetze[id])) w.aufsaetze[id].length = 0; else w.aufsaetze[id] = [];
      bereitAb[id] = 0;
    }
    brichNachladenAb();
    w.wechselRest = 0;
    w.zielen = 0;
    w.zielFaktor = zielFaktorVon(w.aktuell);
    w.tempoBonus = 1;
    w.streuung = W.daten[w.aktuell].streuung || 0;
    feuerPufferBis = -1; leerGemeldet = false; zielWunsch = false; waerme = 0;
    stossRestNick = 0; stossRestGier = 0; stossOffenNick = 0; stossOffenGier = 0;
    hiebSeite = 1;
  }

  /**
   * Wechselt zur Waffe mit der Kennung, wenn sie im Besitz ist.
   * @param {string} zu
   * @returns {boolean} true, wenn gewechselt wurde
   */
  function wechsle(zu) {
    if (zu === w.aktuell || !W.daten[zu] || w.besitz.indexOf(zu) < 0) return false;
    const von = w.aktuell;
    brichNachladenAb();
    meldeZielen(false, von);
    w.zielen = 0;
    w.aktuell = zu;
    w.wechselRest = W.wechselDauer;
    w.zielFaktor = zielFaktorVon(zu);
    feuerPufferBis = -1; leerGemeldet = false; waerme = 0;
    nGewechselt.von = von; nGewechselt.zu = zu;
    ereignisse.sende(E.WAFFE_GEWECHSELT, nGewechselt);
    if (modell) modell.wechsel(zu);
    return true;
  }

  function beginneNachladen() {
    const id = w.aktuell, d = W.daten[id];
    if (d.art !== 'strahl' || w.nachladen.aktiv) return false;
    if (w.magazin[id] >= w.magazinGroesse[id] || w.reserve[id] <= 0) return false;
    w.nachladen.aktiv = true; w.nachladen.dauer = d.nachladen; w.nachladen.rest = d.nachladen;
    autoNachladenAb = -1;
    feuerPufferBis = -1;
    nNachladen.waffe = id; nNachladen.dauer = d.nachladen;
    ereignisse.sende(E.WAFFE_NACHLADEN, nNachladen);
    if (modell) modell.nachladen(id, d.nachladen);
    return true;
  }

  function beendeNachladen() {
    const id = w.aktuell;
    const menge = Math.max(0, Math.min(w.magazinGroesse[id] - w.magazin[id], w.reserve[id]));
    w.magazin[id] += menge; w.reserve[id] -= menge;
    w.nachladen.aktiv = false; w.nachladen.rest = 0;
    leerGemeldet = false;
    nNachgeladen.waffe = id;
    ereignisse.sende(E.WAFFE_NACHGELADEN, nNachgeladen);
  }

  /** Schadensfaktor aus der Entfernung: zwischen ab und bis linear auf min. */
  function abfall(d, distanz) {
    const a = d.abfall;
    if (!a || distanz <= a.ab) return 1;
    if (distanz >= a.bis) return a.min;
    return 1 + (a.min - 1) * (distanz - a.ab) / (a.bis - a.ab);
  }

  /** Aktuelle Streuung (halber Kegelwinkel in rad): stehend, bewegt, zielend, Dauerfeuer, Aufsaetze. */
  function berechneStreuung(id, d) {
    if (d.art !== 'strahl') return 0;
    const bewegt = s.amBoden ? klemme01(s.tempo / konfig.bewegung.laufTempo) : 1;
    let st = mischeZahl(d.streuung, d.streuungBewegung === undefined ? d.streuung : d.streuungBewegung, bewegt) + waerme;
    let zf = d.streuungZielen === undefined ? 1 : d.streuungZielen;
    if (hat(id, 'zielfernrohr')) zf *= W.aufsaetze.zielfernrohr.streuungZielenMal;
    st *= mischeZahl(1, zf, w.zielen);
    if (hat(id, 'schalldaempfer')) st *= W.aufsaetze.schalldaempfer.streuungMal;
    return st;
  }

  /** Blickrichtung plus Streuung im Kegel mit halbem Winkel `winkel`. gleichmaessig: Schrot fuellt die Scheibe. */
  function streueRichtung(aus, winkel, gleichmaessig) {
    const b = s.blick;
    if (!(winkel > 0)) { aus.x = b.x; aus.y = b.y; aus.z = b.z; return aus; }
    // rechts = blick x oben(0,1,0), auf = rechts x blick
    let rx = -b.z, rz = b.x;
    const rl = Math.sqrt(rx * rx + rz * rz);
    if (rl < 1e-6) { rx = Math.cos(s.gier); rz = -Math.sin(s.gier); } else { rx /= rl; rz /= rl; }
    const ox = -rz * b.y, oy = rz * b.x - rx * b.z, oz = rx * b.y;
    const z1 = zufall(), z2 = zufall();
    const r = Math.tan(winkel * (gleichmaessig ? Math.sqrt(z1) : z1));
    const a = z2 * TAU;
    const u = r * Math.cos(a), v = r * Math.sin(a);
    const x = b.x + rx * u + ox * v, y = b.y + oy * v, z = b.z + rz * u + oz * v;
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    aus.x = x / l; aus.y = y / l; aus.z = z / l;
    return aus;
  }

  function schiesse(id, d) {
    w.magazin[id]--;
    const bonus = w.tempoBonus;
    const leise = hat(id, 'schalldaempfer');
    const aufsatzMal = leise ? W.aufsaetze.schalldaempfer.schadenMal : 1;
    const winkel = w.streuung;
    const n = Math.max(1, Math.min(d.kugeln || 1, MAX_KUGELN));
    const strahlen = nSchuss.strahlen;
    strahlen.length = n;
    nSchuss.auge.x = s.auge.x; nSchuss.auge.y = s.auge.y; nSchuss.auge.z = s.auge.z;

    for (let i = 0; i < n; i++) {
      const eintrag = strahlBecken[i];
      strahlen[i] = eintrag;
      streueRichtung(richtung, winkel, n > 1);
      const tr = kollision.strahl(nSchuss.auge, richtung, d.reichweite, strahlOpt);
      if (tr) {
        const nm = normalenBecken[i];
        nm.x = tr.normale.x; nm.y = tr.normale.y; nm.z = tr.normale.z;
        eintrag.ende.x = tr.punkt.x; eintrag.ende.y = tr.punkt.y; eintrag.ende.z = tr.punkt.z;
        eintrag.getroffen = true; eintrag.normale = nm;
        eintrag.koerper = tr.koerper; eintrag.wesen = tr.wesen || null; eintrag.zone = tr.zone || null;
        const ziel = tr.wesen;
        if (ziel && ziel.leben) {
          const zone = tr.zone || 'koerper';
          nSchaden.menge = d.schaden * abfall(d, tr.distanz) * bonus * (zone === 'kopf' ? d.kopfFaktor : 1) * aufsatzMal;
          nSchaden.waffe = id; nSchaden.art = 'kugel'; nSchaden.zone = zone;
          nSchaden.punkt = eintrag.ende; nSchaden.normale = nm; nSchaden.richtung = richtung;
          schaden.zufuegen(ziel, nSchaden);
        }
      } else {
        eintrag.ende.x = nSchuss.auge.x + richtung.x * d.reichweite;
        eintrag.ende.y = nSchuss.auge.y + richtung.y * d.reichweite;
        eintrag.ende.z = nSchuss.auge.z + richtung.z * d.reichweite;
        eintrag.getroffen = false; eintrag.normale = null; eintrag.koerper = null; eintrag.wesen = null; eintrag.zone = null;
      }
    }

    // Rueckstoss: kommt weich an und erholt sich wieder (fuehreRueckstoss).
    const r = d.rueckstoss;
    if (r) {
      const zf = mischeZahl(1, W.rueckstossZielen, w.zielen);
      stossRestNick += r.nick * zf;
      stossRestGier += r.gier * zf * (zufall() * 2 - 1);
      stossErholung = r.erholung || 8;
    }
    if (d.streuungSchuss > 0) waerme = Math.min(d.streuungSchussMax || d.streuungSchuss, waerme + d.streuungSchuss);

    // Sichtbare Muendung (gleiche Rechnung kopflos und im Browser).
    aufsatzInfo.fernrohr = hat(id, 'zielfernrohr'); aufsatzInfo.daempfer = leise;
    muendungImSichtraum(id, w.zielen, aufsatzInfo, muendungLokal);
    ctx.sichtpunktZuWelt(muendungLokal, nSchuss.start);

    nSchuss.waffe = id; nSchuss.leise = leise; nSchuss.tempoBonus = bonus;
    ereignisse.sende(E.WAFFE_SCHUSS, nSchuss);
    if (modell) modell.schuss(id);

    if (w.magazin[id] <= 0 && w.reserve[id] > 0) autoNachladenAb = zustand.zeit + W.leerNachladeVerzoegerung;
  }

  /** Messerhieb: naechstes lebendes Wesen (Gegner, Dummy, Kiste) vor dem Spieler in Reichweite, ohne Wand dazwischen. */
  function messerHieb(id, d) {
    const R = d.reichweite, rad = d.trefferRadius || 0.6;
    const a = s.auge, b = s.blick;
    kugelMitte.x = a.x + b.x * R * 0.5; kugelMitte.y = a.y + b.y * R * 0.5; kugelMitte.z = a.z + b.z * R * 0.5;
    kollision.inKugel(kugelMitte, R * 0.5 + rad, SCHICHT.GEGNER | SCHICHT.KISTE, nahe);
    let bester = null, bWert = Infinity, bx = 0, by = 0, bz = 0;
    for (let i = 0; i < nahe.length; i++) {
      const k = nahe[i], ziel = k.besitzer;
      if (!ziel || !ziel.leben || ziel.leben.tot) continue;
      // Punkt auf der Hiebstrecke, der dem Koerper am naechsten kommt.
      const cx = (k.min.x + k.max.x) * 0.5 - a.x, cy = (k.min.y + k.max.y) * 0.5 - a.y, cz = (k.min.z + k.max.z) * 0.5 - a.z;
      let t = cx * b.x + cy * b.y + cz * b.z;
      t = t < 0 ? 0 : (t > R ? R : t);
      const px = a.x + b.x * t, py = a.y + b.y * t, pz = a.z + b.z * t;
      // Naechster Punkt des Quaders zu diesem Punkt.
      const qx = px < k.min.x ? k.min.x : (px > k.max.x ? k.max.x : px);
      const qy = py < k.min.y ? k.min.y : (py > k.max.y ? k.max.y : py);
      const qz = pz < k.min.z ? k.min.z : (pz > k.max.z ? k.max.z : pz);
      const dx = qx - px, dy = qy - py, dz = qz - pz;
      const seit = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (seit > rad) continue;
      const ex = qx - a.x, ey = qy - a.y, ez = qz - a.z;
      const weit = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (weit > R + 1e-6) continue;                                 // ausser Reichweite (mit Luft fuer Rundung)
      if (weit > 1e-4 && (ex * b.x + ey * b.y + ez * b.z) / weit < 0.2) continue;   // nicht vor dem Spieler
      hiebPunkt.x = qx; hiebPunkt.y = qy; hiebPunkt.z = qz;
      sichtOpt.ignoriere = k;
      if (!kollision.sichtlinie(a, hiebPunkt, MASKE.SICHT, sichtOpt)) continue;    // Wand dazwischen
      const wert = t + seit * 2 - (k.zone === 'schwachstelle' ? 1 : 0);
      if (wert < bWert) { bWert = wert; bester = k; bx = qx; by = qy; bz = qz; }
    }
    sichtOpt.ignoriere = null;

    let wesen = null;
    if (bester) {
      wesen = bester.besitzer;
      let menge = d.schaden * w.tempoBonus;
      const zone = bester.zone || 'koerper';
      if (zone === 'kopf') menge *= (d.kopfFaktor === undefined ? 1 : d.kopfFaktor);
      // Von hinten: Blick des Spielers und Blick des Ziels zeigen in dieselbe Richtung, und der Spieler steht hinter ihm.
      if (typeof wesen.gier === 'number' && d.rueckenFaktor) {
        const fx = -Math.sin(wesen.gier), fz = -Math.cos(wesen.gier);
        const bl = Math.sqrt(b.x * b.x + b.z * b.z);
        const gleich = bl > 1e-6 ? (fx * b.x + fz * b.z) / bl : 0;
        const hinter = (s.pos.x - wesen.pos.x) * fx + (s.pos.z - wesen.pos.z) * fz;
        if (gleich > (d.rueckenWinkel === undefined ? 0.5 : d.rueckenWinkel) && hinter < 0) menge *= d.rueckenFaktor;
      }
      hiebPunkt.x = bx; hiebPunkt.y = by; hiebPunkt.z = bz;
      nSchaden.menge = menge; nSchaden.waffe = id; nSchaden.art = 'nahkampf'; nSchaden.zone = zone;
      nSchaden.punkt = hiebPunkt; nSchaden.normale = null; nSchaden.richtung = b;
      schaden.zufuegen(wesen, nSchaden);
    }
    hiebSeite = -hiebSeite;
    nMesser.getroffen = !!bester; nMesser.wesen = wesen;
    ereignisse.sende(E.WAFFE_MESSER, nMesser);
    nMesser.wesen = null;
    if (modell) modell.hieb(hiebSeite, !!bester);
  }

  /** Blickstoss weich aufbringen und wieder zuruecknehmen. */
  function fuehreRueckstoss(dt) {
    if (stossRestNick === 0 && stossRestGier === 0 && stossOffenNick === 0 && stossOffenGier === 0) return;
    const an = 1 - Math.exp(-W.rueckstossAnstieg * dt);
    let dn = stossRestNick * an, dg = stossRestGier * an;
    stossRestNick -= dn; stossRestGier -= dg;
    stossOffenNick += dn; stossOffenGier += dg;
    const ab = 1 - Math.exp(-stossErholung * dt);
    const rn = stossOffenNick * ab, rg = stossOffenGier * ab;
    stossOffenNick -= rn; stossOffenGier -= rg;
    dn -= rn; dg -= rg;
    if (Math.abs(stossRestNick) + Math.abs(stossRestGier) + Math.abs(stossOffenNick) + Math.abs(stossOffenGier) < 2e-5) {
      // Rest in einem Zug abbauen, damit nichts ewig nachlaeuft.
      dn -= stossOffenNick; dg -= stossOffenGier;
      stossRestNick = 0; stossRestGier = 0; stossOffenNick = 0; stossOffenGier = 0;
    }
    const bewegung = ctx.module.bewegung;
    if (bewegung && typeof bewegung.stossBlick === 'function' && (dn !== 0 || dg !== 0)) bewegung.stossBlick(dg, dn);
  }

  /** Alles Laufende stilllegen (toter Spieler, Rundenende). */
  function ruhe() {
    meldeZielen(false, w.aktuell);
    w.zielen = 0;
    brichNachladenAb();
    feuerPufferBis = -1;
    waerme = 0;
    stossRestNick = 0; stossRestGier = 0; stossOffenNick = 0; stossOffenGier = 0;
  }

  function schritt(dt) {
    if (s.leben.tot) { ruhe(); return; }

    w.tempoBonus = tempoBonus(s.tempo, konfig);
    if (w.wechselRest > 0) w.wechselRest = Math.max(0, w.wechselRest - dt);

    // ---- Wechsel ----
    for (let i = 0; i < wechselAktionen.length; i++) {
      if (eingabe.ebenGedrueckt(wechselAktionen[i])) wechsle(W.reihenfolge[i]);
    }
    const weiter = eingabe.ebenGedrueckt('waffeNaechste'), vorige = eingabe.ebenGedrueckt('waffeVorige');
    if (weiter !== vorige) {
      const n = w.besitz.length, i = w.besitz.indexOf(w.aktuell);
      if (n > 1) wechsle(w.besitz[(Math.max(0, i) + (weiter ? 1 : n - 1)) % n]);
    }

    const id = w.aktuell, d = W.daten[id];
    const zeit = zustand.zeit;

    // ---- Nachladen ----
    if (eingabe.ebenGedrueckt('nachladen')) beginneNachladen();
    if (autoNachladenAb >= 0 && zeit >= autoNachladenAb) { autoNachladenAb = -1; beginneNachladen(); }
    if (w.nachladen.aktiv) {
      w.nachladen.rest -= dt;
      if (w.nachladen.rest <= 1e-9) beendeNachladen();
    }

    // ---- Zielen ----
    const darfZielen = d.art === 'strahl' && !w.nachladen.aktiv && w.wechselRest <= 0;
    const will = darfZielen && eingabe.gedrueckt('zielen');
    meldeZielen(will, id);
    const zd = d.zielDauer || 0;
    if (will) w.zielen = zd > 0 ? Math.min(1, w.zielen + dt / zd) : 1;
    else w.zielen = zd > 0 ? Math.max(0, w.zielen - dt / zd) : 0;
    w.zielFaktor = zielFaktorVon(id);

    // ---- Streuung ----
    if (waerme > 0) {
      waerme *= Math.exp(-(d.streuungErholung || 8) * dt);
      if (waerme < 1e-5) waerme = 0;
    }
    w.streuung = berechneStreuung(id, d);

    // ---- Feuern ----
    const eben = eingabe.ebenGedrueckt('feuer');
    if (eben) feuerPufferBis = zeit + W.feuerPuffer;
    const gepuffert = zeit <= feuerPufferBis;
    const abzug = d.automatisch ? (eingabe.gedrueckt('feuer') || gepuffert) : gepuffert;
    if (abzug && w.wechselRest <= 0 && !w.nachladen.aktiv && zeit >= bereitAb[id]) {
      const abstand = 1 / d.feuerrate;
      if (d.art === 'nahkampf') {
        feuerPufferBis = -1;
        bereitAb[id] = zeit + abstand;
        messerHieb(id, d);
      } else if (w.magazin[id] <= 0) {
        if (eben || !leerGemeldet) {
          leerGemeldet = true;
          nLeer.waffe = id;
          ereignisse.sende(E.WAFFE_LEER, nLeer);
          if (modell) modell.leer(id);
        }
        feuerPufferBis = -1;
        beginneNachladen();
      } else {
        feuerPufferBis = -1;
        // Bei Dauerfeuer den Takt genau halten (Rest des Schritts mitnehmen).
        bereitAb[id] = (d.automatisch && zeit - bereitAb[id] < dt && bereitAb[id] > 0) ? bereitAb[id] + abstand : zeit + abstand;
        schiesse(id, d);
        w.streuung = berechneStreuung(id, d);
      }
    }

    fuehreRueckstoss(dt);
  }

  function bild(dtEcht) {
    if (modell) modell.aktualisiere(dtEcht, zustand);
  }

  // ---- Fundstuecke: Munition und Aufsaetze ----
  function gibMunition(anteil) {
    for (const id of W.reihenfolge) {
      const max = W.daten[id].reserveMax;
      if (!(max > 0)) continue;
      w.reserve[id] = Math.min(max, (w.reserve[id] || 0) + Math.ceil(max * anteil));
    }
  }

  function passt(id, aufsatz) {
    const erlaubt = W.aufsatzErlaubt[id];
    return !!erlaubt && erlaubt.indexOf(aufsatz) >= 0 && !hat(id, aufsatz) && w.besitz.indexOf(id) >= 0;
  }

  function nimmAufsatz(aufsatz, wunsch) {
    let waffe = null;
    if (W.aufsaetze[aufsatz]) {
      if (wunsch && passt(wunsch, aufsatz)) waffe = wunsch;
      else if (passt(w.aktuell, aufsatz)) waffe = w.aktuell;
      else for (const id of w.besitz) { if (passt(id, aufsatz)) { waffe = id; break; } }
    }
    if (!waffe) { gibMunition(W.aufsatzErsatzAnteil); return; }
    w.aufsaetze[waffe].push(aufsatz);
    if (aufsatz === 'magazin') w.magazinGroesse[waffe] = Math.round(W.daten[waffe].magazin * W.aufsaetze.magazin.magazinMal);
    if (waffe === w.aktuell) w.zielFaktor = zielFaktorVon(waffe);
    if (modell) modell.setzeAufsaetze(waffe, w.aufsaetze[waffe]);
    nAufsatz.waffe = waffe; nAufsatz.aufsatz = aufsatz;
    ereignisse.sende(E.WAFFE_AUFSATZ, nAufsatz);
  }

  ereignisse.an(E.FUNDSTUECK_AUFGENOMMEN, (d) => {
    if (!d) return;
    if (d.typ === 'munition') gibMunition(typeof d.anteil === 'number' ? d.anteil : 0.5);
    else if (d.typ === 'aufsatz') nimmAufsatz(d.aufsatz, d.waffe || null);
  });

  ereignisse.an(E.CHARAKTER_GEAENDERT, (d) => {
    if (modell) modell.setzeCharakter((d && d.charakter) || zustand.charakter);
  });

  // Shader des Sichtmodells fuer das Licht dieser Welt vorwaermen (nur Browser). Sonst uebersetzt die Grafikkarte
  // das Leuchtmaterial erst beim ersten Wechsel auf eine gebaute Waffe, und das Bild stockt dort einmal kurz.
  ereignisse.an(E.WELT_GELADEN, () => {
    if (!modell || !ctx.renderer || typeof ctx.renderer.compile !== 'function') return;
    try { ctx.renderer.compile(modell.wurzel, ctx.kamera, ctx.szene); } catch (f) { ctx.melde(f, 'waffen.vorwaermen'); }
  });

  return {
    name: 'waffen',

    /** Rundenstart: alle fuenf Waffen, Magazine voll, Reserve reserveStart, keine Aufsaetze, alle Zeiten 0. */
    starte() {
      setzeZurueck();
      if (modell) {
        modell.setzeCharakter(zustand.charakter);
        for (const id of W.reihenfolge) modell.setzeAufsaetze(id, w.aufsaetze[id]);
        modell.setzeZurueck(w.aktuell);
      }
    },

    /** Rundenende: Zielen und Nachladen aus, Modell unsichtbar. */
    beende() {
      ruhe();
      w.wechselRest = 0;
      if (modell) modell.wurzel.visible = false;
    },

    schritt,
    bild,
    wechsle,

    /** Das Waffenmodell der Ich-Sicht (nur Browser, sonst null). Fuer Fehlersuche. */
    get modell() { return modell; },
  };
}
