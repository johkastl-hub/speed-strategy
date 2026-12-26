// Verhalten der Computergegner: Wahrnehmung, Rollen, Wege, Bewegung, Feuerentscheidung. Ohne three, ohne DOM.
// Arbeitet nur auf dem Zustand und dem Kollisionskern, damit die Simulation kopflos gleich laeuft.
//
// Jeder Gegner denkt gestaffelt (alle gegner.denkTakt Schritte: Ziel, Sicht, Rolle, Weg) und handelt jeden Schritt
// (lenken, drehen, laufen, feuern). So bleiben teure Sichtlinien selten.

import { v3, klemme, naehere, winkelUnterschied, gierZu, abstand, abstandXZ, GRAD, TAU } from '../kern/index.js';

/** Bewegungsarten, die das Denken festlegt. */
export const MODUS = Object.freeze({ HALT: 0, ZU: 1, KREISEN: 2 });

function kopiere(aus, a) { aus.x = a.x; aus.y = a.y; aus.z = a.z; return aus; }

/**
 * @param {object} ctx
 * @param {object} wege     aus erzeugeWege
 * @param {object} dienste  { alarmiere(e), schiesse(e, richtung, streuung), muendungVon(e, aus), sendeZielt(e, an),
 *                            sendeBossPhase(e), stampfAnsage(e), stampfe(e), tritt(e, wesen, menge), einheiten: Einheit[] }
 */
export function erzeugeKi(ctx, wege, dienste) {
  const { konfig, zustand, kollision, MASKE, SCHICHT, zufall } = ctx;
  const s = zustand.spieler;
  const pA = v3(), pB = v3(), pC = v3(), richtung = v3();
  const bewErgebnis = kollision.neuesBewegungsergebnis();
  const bewOpt = { maske: MASKE.FEST, stufe: 0.4, haftung: 0.3, aus: bewErgebnis };
  const strahlTreffer = kollision.neuerTreffer();
  const strahlOpt = { maske: MASKE.SCHUSS_GEGNER, aus: strahlTreffer };
  const mitte = v3(), delta = v3();
  // Arbeitsfelder fuer die Stellungswahl des Scharfschuetzen
  const kandKnoten = [-1, -1, -1, -1, -1, -1], kandWert = [0, 0, 0, 0, 0, 0];

  // ------------------------------------------------------------------------------------------------
  // Wahrnehmung
  // ------------------------------------------------------------------------------------------------

  function augeVon(e, aus) { const p = e.wesen.pos; aus.x = p.x; aus.y = p.y + e.augenhoehe; aus.z = p.z; return aus; }

  /** Punkt, auf den Schuetzen halten: die Koerpermitte (pos.y + hoehe * 0.6) oder beim Spieler knapp unter dem Auge. */
  function zielPunktVon(ziel, kopf, aus) {
    if (kopf && ziel === s) { aus.x = s.auge.x; aus.y = s.auge.y - 0.08; aus.z = s.auge.z; return aus; }
    aus.x = ziel.pos.x; aus.y = ziel.pos.y + ziel.hoehe * 0.6; aus.z = ziel.pos.z;
    return aus;
  }

  function lockvogelAktiv(w) {
    const l = zustand.lockvoegel;
    for (let i = 0; i < l.length; i++) if (l[i].wesen === w) return !w.leben.tot;
    return false;
  }

  /** 0 = nicht zu sehen, 1 = Koerpermitte zu sehen, 2 = nur der Kopf (Spieler hinter halbhoher Deckung). */
  function siehtWesen(e, ziel) {
    const G = konfig.gegner, w = e.wesen;
    augeVon(e, pA); zielPunktVon(ziel, false, pB);
    const d = abstand(pA, pB);
    if (d > G.sichtweite) return 0;
    if (!e.alarmiert && d > 3) {
      const dg = Math.abs(winkelUnterschied(w.gier, gierZu(w.pos, ziel.pos)));
      if (dg > G.sichtfeldGrad * GRAD / 2) return 0;
    }
    if (kollision.sichtlinie(pA, pB)) return 1;
    if (ziel === s) { zielPunktVon(ziel, true, pB); if (kollision.sichtlinie(pA, pB)) return 2; }
    return 0;
  }

  /** Spieler oder Lockvogel: ein sichtbarer Lockvogel wird mit Wahrscheinlichkeit lockvogelVorzug vorgezogen, bis er verschwindet. */
  function waehleZiel(e) {
    const G = konfig.gegner;
    if (e.ziel && e.ziel !== s) {
      if (lockvogelAktiv(e.ziel)) return;
      e.ziel = null; e.sieht = false;
    }
    const liste = zustand.lockvoegel;
    for (let i = 0; i < liste.length; i++) {
      const lw = liste[i].wesen;
      if (!lw || !lw.leben || lw.leben.tot) continue;
      if (e.lockGeprueft.indexOf(lw) >= 0) continue;
      if (siehtWesen(e, lw) === 0) continue;
      e.lockGeprueft[e.lockStelle] = lw;
      e.lockStelle = (e.lockStelle + 1) % e.lockGeprueft.length;
      if (zufall() < G.lockvogelVorzug) { e.ziel = lw; e.sieht = false; return; }
    }
    e.ziel = s.leben.tot ? null : s;
  }

  // ------------------------------------------------------------------------------------------------
  // Wege
  // ------------------------------------------------------------------------------------------------

  function plane(e, punkt, mitMeide) {
    const zeit = zustand.zeit, pos = e.wesen.pos;
    const zielK = wege.naechster(punkt, false);
    if (zielK < 0) { e.pfadLaenge = 0; return; }
    if (!e.neuPlanen && e.pfadLaenge > 0) {
      if (zielK === e.pfadZiel && e.pfadMeide === mitMeide) return;
      if (zeit < e.planAb) return;
    }
    const startK = wege.naechster(pos, true);
    if (mitMeide) wege.meide(e.meideWeg, e.r.wegStrafe || 3, punkt.x, punkt.z, 8); else wege.meide(null);
    e.pfadLaenge = wege.plane(startK, zielK, e.pfad);
    e.pfadIndex = 0; e.pfadZiel = zielK; e.pfadMeide = mitMeide; e.neuPlanen = false;
    e.planAb = zeit + 0.6 + zufall() * 0.2;
    // Nicht erst zurueck zum ersten Knoten laufen, wenn der zweite schon frei vor uns liegt.
    if (e.pfadLaenge >= 2) {
      const k0 = wege.knoten(e.pfad[0]).pos, k1 = wege.knoten(e.pfad[1]).pos;
      if (abstandXZ(pos, k1) < abstandXZ(k0, k1) && Math.abs(k1.y - pos.y) < 0.6 && wege.streckeFrei(pos, k1, e.halb.x + 0.1)) e.pfadIndex = 1;
    }
  }

  /** Legt das Laufziel fest: geradewegs, wenn die Strecke frei ist, sonst ueber das Wegnetz. */
  function geheZu(e, punkt, nah, mitMeide) {
    const G = konfig.gegner, pos = e.wesen.pos;
    e.modus = MODUS.ZU; e.tempoFaktor = 1;
    kopiere(e.gehZiel, punkt); e.gehNah = nah;
    let direkt = wege.anzahl === 0;
    if (!direkt && !mitMeide && abstandXZ(pos, punkt) < G.direktWeite && Math.abs(punkt.y - pos.y) < 1) direkt = wege.streckeFrei(pos, punkt, e.halb.x + 0.1);
    e.direkt = direkt;
    if (direkt) { e.pfadLaenge = 0; e.pfadZiel = -1; return; }
    plane(e, punkt, mitMeide);
  }

  function kreise(e, radius, tempoFaktor) {
    const zeit = zustand.zeit;
    e.modus = MODUS.KREISEN; e.kreisRadius = radius; e.tempoFaktor = tempoFaktor;
    if (zeit >= e.kreisWechsel) { e.kreisSeite = zufall() < 0.5 ? -1 : 1; e.kreisWechsel = zeit + 1.5 + zufall() * 2; }
  }

  /** Kuerzt den Weg ab, wenn der uebernaechste Knoten schon frei erreichbar ist. */
  function glaette(e) {
    // Beim Umgehen (pfadMeide) bleibt der Flankierer auf seinem Seitenweg, sonst liefe er doch durch die Mitte.
    if (e.modus !== MODUS.ZU || e.direkt || e.pfadMeide || e.pfadIndex + 1 >= e.pfadLaenge) return;
    const pos = e.wesen.pos, k = wege.knoten(e.pfad[e.pfadIndex + 1]).pos;
    if (Math.abs(k.y - pos.y) < 0.6 && wege.streckeFrei(pos, k, e.halb.x + 0.1)) e.pfadIndex++;
  }

  /** Der Punkt, auf den der Gegner in diesem Schritt zulaeuft. */
  function wegPunkt(e) {
    if (e.direkt) return e.gehZiel;
    const pos = e.wesen.pos;
    while (e.pfadIndex < e.pfadLaenge) {
      const k = wege.knoten(e.pfad[e.pfadIndex]).pos;
      if (abstandXZ(pos, k) < 0.75 && Math.abs(k.y - pos.y) < 1.5) e.pfadIndex++;
      else return k;
    }
    return e.gehZiel;
  }

  // ------------------------------------------------------------------------------------------------
  // Rollen
  // ------------------------------------------------------------------------------------------------

  /** Stuermer: draengt vor bis auf Wunschabstand, umkreist dann. Angeschlagen geht er einmal kurz in Deckung. */
  function denkeStuermer(e, dXZ) {
    const r = e.r, zeit = zustand.zeit, D = konfig.gegner.deckung, pos = e.wesen.pos;
    if (e.willDeckung && !e.deckungBenutzt && dXZ > 5 && wege.anzahl > 0 && e.ziel) {
      zielPunktVon(e.ziel, false, pB);
      const k = wege.findeDeckung(pos, pB, D.suchweite);
      if (k >= 0) {
        e.deckungKnoten = k; e.deckungBenutzt = true;
        e.deckungBis = zeit + D.dauer + abstandXZ(pos, wege.knoten(k).pos) / Math.max(1, e.tempoMax);
      }
    }
    e.willDeckung = false;
    if (zeit < e.deckungBis && e.deckungKnoten >= 0 && e.deckungKnoten < wege.anzahl) {
      geheZu(e, wege.knoten(e.deckungKnoten).pos, 0.5, false);
      return;
    }
    if (e.sieht && dXZ <= r.wunschAbstand * 1.15) kreise(e, r.wunschAbstand, r.kreisTempo || 0.55);
    else geheZu(e, e.bekannt, e.sieht ? r.wunschAbstand : 1.2, false);
  }

  /** Sucht einen Knoten seitlich oder hinter dem Ziel, moeglichst auf einem anderen Weg als dem des Ziels. */
  function waehleFlanke(e) {
    const r = e.r, K = e.bekannt, pos = e.wesen.pos;
    const zk = wege.naechster(K, false);
    e.meideWeg = zk >= 0 ? wege.knoten(zk).weg : null;
    const istSpieler = e.ziel === s;
    let bx = 0, bz = 0;
    if (istSpieler) { const l = Math.hypot(s.blick.x, s.blick.z) || 1; bx = s.blick.x / l; bz = s.blick.z / l; }
    const wunsch = r.flankenAbstand || 9;
    let bester = -1, bWert = -Infinity;
    for (let i = 0; i < wege.anzahl; i++) {
      const k = wege.knoten(i);
      const x = k.pos.x - K.x, z = k.pos.z - K.z;
      const d = Math.sqrt(x * x + z * z);
      if (d < 4 || d > 36) continue;
      let wertung = -Math.abs(d - wunsch) * 0.25 - abstandXZ(pos, k.pos) * 0.03;
      if (istSpieler) wertung -= (x * bx + z * bz) / d * 5;      // hinter dem Spieler ist am besten
      if (k.weg !== e.meideWeg) wertung += 3;
      if (wertung > bWert) { bWert = wertung; bester = i; }
    }
    e.flankenKnoten = bester;
    e.flankeNeuAb = zustand.zeit + 4;
  }

  /** Flankierer: umgeht ueber den zweiten Weg, kommt von der Seite oder von hinten und kaempft dann aus naechster Naehe. */
  function denkeFlankierer(e, dXZ) {
    const r = e.r, zeit = zustand.zeit, pos = e.wesen.pos;
    if (e.sieht && dXZ <= r.wunschAbstand * 2.2) { e.flankeFertig = true; kreise(e, r.wunschAbstand, r.kreisTempo || 0.85); return; }
    if (e.flankeFertig && !e.sieht && zeit - e.zuletztGesehen > 5) { e.flankeFertig = false; e.flankenKnoten = -1; }
    if (wege.anzahl === 0) {
      // Ohne Netz: im Bogen anlaufen
      if (!e.flankeFertig && dXZ > 9) {
        const K = e.bekannt, x = pos.x - K.x, z = pos.z - K.z;
        const c = Math.cos(0.9 * e.seite), sn = Math.sin(0.9 * e.seite);
        pC.x = K.x + (x * c - z * sn) * 0.75; pC.y = K.y; pC.z = K.z + (x * sn + z * c) * 0.75;
        geheZu(e, pC, 1, false);
      } else { e.flankeFertig = true; geheZu(e, e.bekannt, e.sieht ? r.wunschAbstand : 1.2, false); }
      return;
    }
    if (!e.flankeFertig) {
      if (e.flankenKnoten < 0 || zeit >= e.flankeNeuAb) waehleFlanke(e);
      if (e.flankenKnoten >= 0 && e.flankenKnoten < wege.anzahl) {
        const p = wege.knoten(e.flankenKnoten).pos;
        if (abstandXZ(pos, p) > 2) { geheZu(e, p, 0.6, true); return; }
      }
      e.flankeFertig = true;
    }
    geheZu(e, e.bekannt, e.sieht ? r.wunschAbstand : 1.2, false);
  }

  /** Sucht eine Stellung: etwa auf Wunschabstand, mit Sicht zum Ziel, am liebsten in Deckung oder auf einem Dach. */
  function waehleStellung(e) {
    const r = e.r, K = e.bekannt, pos = e.wesen.pos;
    for (let i = 0; i < kandKnoten.length; i++) kandKnoten[i] = -1;
    for (let i = 0; i < wege.anzahl; i++) {
      const k = wege.knoten(i);
      const d = abstandXZ(k.pos, K);
      let wertung = -Math.abs(d - r.wunschAbstand) * 0.15 - abstandXZ(pos, k.pos) * 0.05;
      if (k.deckung) wertung += 2.5;
      if (k.weg === 'dach') wertung += 2;
      if (d < (r.fluchtAbstand || 12) + 2) wertung -= 8;
      if (i === e.stellung) wertung += 1.5;
      // Zwei Scharfschuetzen teilen sich keine Stellung
      const alle = dienste.einheiten;
      for (let j = 0; j < alle.length; j++) if (alle[j] !== e && !alle[j].tot && alle[j].stellung === i) wertung -= 5;
      for (let j = 0; j < kandKnoten.length; j++) {
        if (kandKnoten[j] < 0 || wertung > kandWert[j]) {
          for (let t = kandKnoten.length - 1; t > j; t--) { kandKnoten[t] = kandKnoten[t - 1]; kandWert[t] = kandWert[t - 1]; }
          kandKnoten[j] = i; kandWert[j] = wertung;
          break;
        }
      }
    }
    let bester = -1, bWert = -Infinity;
    pB.x = K.x; pB.y = K.y + 1.1; pB.z = K.z;
    for (let j = 0; j < kandKnoten.length; j++) {
      const i = kandKnoten[j];
      if (i < 0) continue;
      const p = wege.knoten(i).pos;
      pA.x = p.x; pA.y = p.y + e.augenhoehe; pA.z = p.z;
      const wertung = kandWert[j] + (kollision.sichtlinie(pA, pB) ? 6 : 0);
      if (wertung > bWert) { bWert = wertung; bester = i; }
    }
    e.stellung = bester;
  }

  /** Scharfschuetze: haelt Abstand, sucht eine Stellung mit Sicht, weicht zurueck, wenn das Ziel zu nah kommt. */
  function denkeScharfschuetze(e, dXZ) {
    const r = e.r, zeit = zustand.zeit, pos = e.wesen.pos;
    if (e.zielt) { e.modus = MODUS.HALT; return; }
    const nah = e.sieht && dXZ < (r.fluchtAbstand || 12);
    if (nah && !e.flieht) e.fliehtSeit = zeit;
    if (wege.anzahl === 0) {
      e.flieht = nah;
      if (nah) {
        const K = e.bekannt, x = pos.x - K.x, z = pos.z - K.z, l = Math.hypot(x, z) || 1;
        pC.x = pos.x + x / l * 6; pC.y = pos.y; pC.z = pos.z + z / l * 6;
        geheZu(e, pC, 0.5, false);
      } else e.modus = MODUS.HALT;
      return;
    }
    const blind = !e.sieht && zeit - e.zuletztGesehen > 3;
    if (e.stellung < 0 || e.stellung >= wege.anzahl || zeit >= e.stellungNeuAb || (nah && !e.flieht) || (blind && zeit >= e.stellungFrueh)) {
      waehleStellung(e);
      e.stellungNeuAb = zeit + (r.stellungWechsel || 6);
      e.stellungFrueh = zeit + 3;
    }
    e.flieht = nah;
    if (e.stellung < 0) { e.modus = MODUS.HALT; return; }
    const p = wege.knoten(e.stellung).pos;
    if (abstandXZ(pos, p) > 0.9) geheZu(e, p, 0.4, false); else e.modus = MODUS.HALT;
  }

  /** Endgegner: walzt auf das Ziel zu und bleibt auf Wunschabstand stehen. */
  function denkeEndgegner(e, dXZ) {
    const r = e.r;
    if (e.stampfBei > 0) { e.modus = MODUS.HALT; return; }
    if (e.sieht && dXZ <= r.wunschAbstand) e.modus = MODUS.HALT;
    else geheZu(e, e.bekannt, e.sieht ? r.wunschAbstand * 0.9 : 2, false);
  }

  /** Denkrunde: Ziel waehlen, Sicht pruefen, Wissen fortschreiben, nach Rolle das Laufziel festlegen. */
  function denke(e) {
    const G = konfig.gegner, w = e.wesen, zeit = zustand.zeit;
    waehleZiel(e);
    const ziel = e.ziel;
    if (!ziel) { e.sieht = false; e.modus = MODUS.HALT; return; }
    const sicht = siehtWesen(e, ziel);
    if (sicht > 0) {
      if (!e.sieht) { e.siehtSeit = zeit; zielPunktVon(ziel, sicht === 2, e.spur); }
      e.sieht = true; e.zielKopf = sicht === 2; e.zuletztGesehen = zeit;
      kopiere(e.letzterOrt, ziel.pos); e.sucheBis = zeit + 8;
      if (!e.alarmiert) dienste.alarmiere(e);
    } else e.sieht = false;

    // Ohne Sicht kennt der Gegner den Ort noch vergessenNach Sekunden, danach sucht er am letzten bekannten Ort.
    const frisch = e.sieht || zeit - e.zuletztGesehen < G.vergessenNach;
    if (!frisch && (abstandXZ(w.pos, e.letzterOrt) < 2.5 || zeit > e.sucheBis)) {
      // Dort ist niemand: neue Ahnung, wo der Spieler ungefaehr steckt (die Welle jagt ihn).
      if (!s.leben.tot) {
        e.letzterOrt.x = s.pos.x + zufall.bereich(-3, 3); e.letzterOrt.y = s.pos.y; e.letzterOrt.z = s.pos.z + zufall.bereich(-3, 3);
      }
      e.sucheBis = zeit + 5 + zufall() * 3;
    }
    kopiere(e.bekannt, frisch ? ziel.pos : e.letzterOrt);
    const dXZ = abstandXZ(w.pos, e.bekannt);
    if (e.rolle === 'stuermer') denkeStuermer(e, dXZ);
    else if (e.rolle === 'flankierer') denkeFlankierer(e, dXZ);
    else if (e.rolle === 'scharfschuetze') denkeScharfschuetze(e, dXZ);
    else denkeEndgegner(e, dXZ);
    glaette(e);
  }

  // ------------------------------------------------------------------------------------------------
  // Feuer
  // ------------------------------------------------------------------------------------------------

  /** Sicht, Reichweite, Reaktionszeit vorbei und Waffe ungefaehr auf das Ziel gerichtet. */
  function kannFeuern(e) {
    const ziel = e.ziel;
    if (!ziel || ziel.leben.tot || !e.sieht) return false;
    if (zustand.zeit - e.siehtSeit < e.reaktion) return false;
    const w = e.wesen;
    if (abstand(w.pos, ziel.pos) > e.r.reichweite * 0.95) return false;
    return Math.abs(winkelUnterschied(w.gier, gierZu(w.pos, e.spur))) < 0.35;
  }

  /** Richtung von der Muendung zur Zielspur (Einheitsvektor) nach richtung. */
  function richtungZurSpur(e) {
    dienste.muendungVon(e, pA);
    richtung.x = e.spur.x - pA.x; richtung.y = e.spur.y - pA.y; richtung.z = e.spur.z - pA.z;
    const l = Math.sqrt(richtung.x * richtung.x + richtung.y * richtung.y + richtung.z * richtung.z) || 1;
    richtung.x /= l; richtung.y /= l; richtung.z /= l;
    return richtung;
  }

  /** Salvenschuetzen (Stuermer, Flankierer, Endgegner): salve Schuss mit feuerrate, dann salvenPause. */
  function feuereSalven(e) {
    const r = e.r, zeit = zustand.zeit;
    if (e.salveRest > 0) {
      if (zeit < e.naechsterSchuss) return;
      if (!kannFeuern(e)) { e.salveRest = 0; e.pauseBis = zeit + 0.3; return; }
      e.salveRest--;
      e.naechsterSchuss = zeit + 1 / r.feuerrate;
      if (e.salveRest === 0) e.pauseBis = zeit + r.salvenPause * (0.85 + zufall() * 0.3);
      dienste.schiesse(e, richtungZurSpur(e), r.streuung);
    } else if (zeit >= e.pauseBis && kannFeuern(e)) {
      e.salveRest = r.salve || 1;
      e.naechsterSchuss = zeit;
    }
  }

  function brichZielenAb(e, pause) {
    if (!e.zielt) return;
    e.zielt = false; e.zielGesperrt = false;
    e.abklingBis = Math.max(e.abklingBis, zustand.zeit + pause);
    dienste.sendeZielt(e, false);
  }

  /**
   * Scharfschuetze: legt zielDauer lang an. Die Ziellinie folgt dem Ziel, in den letzten sperrZeit Sekunden
   * steht sie fest. Wer in diesem Augenblick ausweicht, wird verfehlt.
   */
  function feuereScharf(e, dt) {
    const r = e.r, zeit = zustand.zeit;
    if (!e.zielt) {
      e.willZielen = false;
      if (zeit < e.abklingBis || !kannFeuern(e)) return;
      if (e.flieht && zeit - e.fliehtSeit < 2.5) return;
      if (e.tempo > 0.5) { e.willZielen = true; return; }      // erst stehen bleiben, dann anlegen
      e.zielt = true; e.zielGesperrt = false; e.blindZeit = 0;
      e.zielRest = r.zielDauer;
      kopiere(e.zielRichtung, richtungZurSpur(e));
      dienste.sendeZielt(e, true);
    }
    if (!e.ziel || e.ziel.leben.tot) { brichZielenAb(e, 0.5); return; }
    if (e.sieht) e.blindZeit = 0; else { e.blindZeit += dt; if (e.blindZeit > 0.45) { brichZielenAb(e, 1); return; } }
    e.zielRest -= dt;
    e.zielGesperrt = e.zielRest <= (r.sperrZeit === undefined ? 0.3 : r.sperrZeit);
    if (!e.zielGesperrt) kopiere(e.zielRichtung, richtungZurSpur(e));
    // Ende der Ziellinie (fuer das Bild)
    dienste.muendungVon(e, pA);
    const tr = kollision.strahl(pA, e.zielRichtung, r.reichweite, strahlOpt);
    if (tr) kopiere(e.zielEnde, tr.punkt);
    else { e.zielEnde.x = pA.x + e.zielRichtung.x * r.reichweite; e.zielEnde.y = pA.y + e.zielRichtung.y * r.reichweite; e.zielEnde.z = pA.z + e.zielRichtung.z * r.reichweite; }
    kopiere(e.zielStart, pA);
    if (e.zielRest <= 0) {
      e.zielt = false; e.zielGesperrt = false;
      e.abklingBis = zeit + r.abklingzeit;
      dienste.sendeZielt(e, false);
      dienste.schiesse(e, e.zielRichtung, r.streuung);
    }
  }

  /** Endgegner: Schwachstelle im Wechsel, Phasen nach Leben, Stampfen mit Ansage. */
  function handleBoss(e) {
    const r = e.r, zeit = zustand.zeit, w = e.wesen, sw = r.schwachstelle, st = r.stampfen;
    let geaendert = false;
    if (sw && zeit >= e.schwachWechsel) {
      e.schwachOffen = !e.schwachOffen;
      e.schwachWechsel = zeit + (e.schwachOffen ? sw.offenDauer : sw.zuDauer);
      geaendert = true;
    }
    const anteil = w.leben.wert / w.leben.max;
    const phase = anteil > 2 / 3 ? 1 : (anteil > 1 / 3 ? 2 : 3);
    if (phase !== e.phase) {
      e.phase = phase; geaendert = true;
      e.tempoMax = e.tempoGrund * (1 + 0.18 * (phase - 1));
      e.drehRate = e.drehGrund * (1 + 0.25 * (phase - 1));
    }
    if (geaendert) dienste.sendeBossPhase(e);
    if (!e.aktiv || !st) return;
    if (e.stampfBei > 0) {
      if (zeit >= e.stampfBei) {
        e.stampfBei = 0;
        e.stampfBereitAb = zeit + st.abklingzeit / (1 + 0.2 * (e.phase - 1));
        dienste.stampfe(e);
      }
    } else if (zeit >= e.stampfBereitAb && e.ziel === s && !s.leben.tot
      && abstandXZ(w.pos, s.pos) < st.radius * 0.85 && Math.abs(s.pos.y - w.pos.y) < 3) {
      e.stampfBei = zeit + (st.vorlauf === undefined ? 0.8 : st.vorlauf);
      dienste.stampfAnsage(e);
    }
  }

  // ------------------------------------------------------------------------------------------------
  // Handeln: jeden Schritt
  // ------------------------------------------------------------------------------------------------

  function zurueckAufStart(e) {
    const pos = e.wesen.pos;
    const k = wege.naechster(e.startPos, false);
    const p = k >= 0 ? wege.knoten(k).pos : e.startPos;
    pos.x = p.x; pos.y = p.y + 0.05; pos.z = p.z;
    e.vx = 0; e.vy = 0; e.vz = 0; e.neuPlanen = true; e.fest = 0;
  }

  function bewege(e, dt) {
    const G = konfig.gegner, pos = e.wesen.pos, zeit = zustand.zeit;
    const vorX = pos.x, vorZ = pos.z;
    e.vy = Math.max(e.vy - G.schwerkraft * dt, -50);
    mitte.x = pos.x; mitte.y = pos.y + e.halb.y; mitte.z = pos.z;
    delta.x = e.vx * dt; delta.y = e.vy * dt; delta.z = e.vz * dt;
    bewOpt.haftung = e.amBoden ? 0.3 : 0;
    const erg = kollision.bewege(mitte, e.halb, delta, bewOpt);
    pos.x = erg.mitte.x; pos.y = erg.mitte.y - e.halb.y; pos.z = erg.mitte.z;
    e.amBoden = erg.boden;
    if (erg.boden || (erg.decke && e.vy > 0)) e.vy = 0;
    if (erg.wand) {
      const nrm = erg.wandNormale, vn = e.vx * nrm.x + e.vz * nrm.z;
      if (vn < 0) { e.vx -= vn * nrm.x; e.vz -= vn * nrm.z; }
      e.wandKoerper = erg.wandKoerper;
      if (Math.abs(nrm.y) < 0.5) {
        const nl = Math.hypot(nrm.x, nrm.z) || 1;
        e.wandNx = nrm.x / nl; e.wandNz = nrm.z / nl; e.wandZeit = zeit;
      }
      if (e.modus === MODUS.KREISEN && zeit >= e.kreisPrall) { e.kreisSeite = -e.kreisSeite; e.kreisPrall = zeit + 0.5; }
    } else e.wandKoerper = null;

    // In der Karte bleiben
    const daten = ctx.module.welt ? ctx.module.welt.daten : null;
    if (daten && daten.grenzen) {
      const g = daten.grenzen;
      pos.x = klemme(pos.x, g.min.x + e.halb.x, g.max.x - e.halb.x);
      pos.z = klemme(pos.z, g.min.z + e.halb.z, g.max.z - e.halb.z);
      const tief = daten.todeshoehe === undefined ? konfig.welt.todeshoehe : daten.todeshoehe;
      if (pos.y < tief) zurueckAufStart(e);
    } else if (pos.y < konfig.welt.todeshoehe) zurueckAufStart(e);
    e.tempo = dt > 0 ? Math.hypot(pos.x - vorX, pos.z - vorZ) / dt : 0;
  }

  /** Haengt der Gegner fest (soll laufen, kommt aber nicht voran), weicht er seitlich aus, tritt Kisten weg, plant neu. */
  function pruefeFest(e, soll, dt) {
    const pos = e.wesen.pos, zeit = zustand.zeit;
    e.sollWeg += soll * dt;
    e.festUhr += dt;
    if (e.festUhr < 0.5) return;
    const ist = Math.hypot(pos.x - e.festPos.x, pos.z - e.festPos.z);
    if (e.sollWeg > 1 && ist < e.sollWeg * 0.3) {
      e.fest = zeit - e.festZeit < 4 ? e.fest + 1 : 1;
      e.festZeit = zeit;
      e.neuPlanen = true;
      if (e.modus === MODUS.ZU && zeit - e.wandZeit < 0.3) {
        // Vor einer Wand: an ihr entlanglaufen, bis sie zu Ende ist. Zuerst zu der Seite, auf der das Ziel liegt.
        if (!e.folgt) {
          const gx = e.gehZiel.x - pos.x, gz = e.gehZiel.z - pos.z, gl = Math.hypot(gx, gz) || 1;
          const seitlich = (-e.wandNz * gx + e.wandNx * gz) / gl;
          e.folgSeite = seitlich > 0.25 ? 1 : (seitlich < -0.25 ? -1 : e.seite);
          e.folgt = true; e.folgBis = zeit + 7;
        } else { e.folgSeite = -e.folgSeite; e.folgBis = zeit + 12; }     // Sackgasse: andersherum
      } else {
        // Sonst (Gedraenge, Kante): kurz schraeg ausweichen
        e.ausweichSeite = e.fest % 2 === 1 ? e.seite : -e.seite;
        e.ausweichBis = zeit + 0.6;
      }
      const k = e.wandKoerper;
      if (e.fest >= 2 && k && k.aktiv && k.schicht === SCHICHT.KISTE && k.besitzer) dienste.tritt(e, k.besitzer, 35);
      if (e.fest >= 9) {
        // Notbremse: zurueck auf den naechsten Wegpunkt
        const i = wege.naechster(pos, false);
        if (i >= 0 && abstandXZ(pos, wege.knoten(i).pos) < 10) { const p = wege.knoten(i).pos; pos.x = p.x; pos.y = p.y + 0.05; pos.z = p.z; e.vx = 0; e.vz = 0; e.vy = 0; }
        e.fest = 0;
      }
    }
    e.festUhr = 0; e.sollWeg = 0;
    e.festPos.x = pos.x; e.festPos.z = pos.z;
  }

  /** Ein Simulationsschritt eines lebenden Gegners. */
  function handle(e, dt) {
    const G = konfig.gegner, w = e.wesen, pos = w.pos, zeit = zustand.zeit;

    // Ziel verschwunden (Spieler tot, Lockvogel weg)?
    if (e.ziel && (e.ziel === s ? s.leben.tot : !lockvogelAktiv(e.ziel))) { e.ziel = null; e.sieht = false; }
    if (!e.ziel) {
      e.modus = MODUS.HALT; e.salveRest = 0;
      if (e.zielt) brichZielenAb(e, 0.5);
    }

    // Zielspur: der Punkt, auf den die Waffe zeigt, folgt dem Ziel mit Verzug. Wer schnell ist, laeuft ihr davon.
    if (e.ziel) {
      zielPunktVon(e.ziel, e.zielKopf, pC);
      if (e.ziel === s && e.vorhalt > 0) { pC.x += s.geschw.x * e.vorhalt; pC.y += s.geschw.y * e.vorhalt * 0.5; pC.z += s.geschw.z * e.vorhalt; }
      const f = 1 - Math.exp(-(e.zielt ? e.zielRateScharf : e.zielRate) * dt);
      e.spur.x += (pC.x - e.spur.x) * f; e.spur.y += (pC.y - e.spur.y) * f; e.spur.z += (pC.z - e.spur.z) * f;
    }

    // Wunschrichtung
    let wx = 0, wz = 0;
    if (e.modus === MODUS.ZU) {
      const p = wegPunkt(e);
      const x = p.x - pos.x, z = p.z - pos.z, d = Math.sqrt(x * x + z * z);
      const letzter = p === e.gehZiel;
      if (d > (letzter ? e.gehNah : 0.05) && d > 1e-4) { wx = x / d; wz = z / d; }
    } else if (e.modus === MODUS.KREISEN) {
      const K = e.bekannt, x = pos.x - K.x, z = pos.z - K.z, d = Math.sqrt(x * x + z * z);
      if (d > 0.05) {
        const radial = klemme((e.kreisRadius - d) / 2, -1, 1);
        wx = -z / d * e.kreisSeite * 0.8 + x / d * radial;
        wz = x / d * e.kreisSeite * 0.8 + z / d * radial;
        const l = Math.sqrt(wx * wx + wz * wz);
        if (l > 1) { wx /= l; wz /= l; }
      }
    }
    if (e.folgt) {
      // An der Wand entlang: quer zur Wandnormalen, leicht in die Wand gedrueckt, damit der Kontakt haelt.
      // Reisst der Kontakt ab, ist die Wand zu Ende: weiter zum Ziel.
      if (zeit > e.folgBis || zeit - e.wandZeit > 0.35 || e.modus !== MODUS.ZU || (wx === 0 && wz === 0)) { e.folgt = false; e.neuPlanen = true; }
      else {
        wx = -e.wandNz * e.folgSeite - e.wandNx * 0.3; wz = e.wandNx * e.folgSeite - e.wandNz * 0.3;
        const l = Math.hypot(wx, wz) || 1;
        wx /= l; wz /= l;
      }
    } else if (zeit < e.ausweichBis && (wx !== 0 || wz !== 0)) {
      const c = 0.26, sn = 0.966 * e.ausweichSeite, x = wx * c - wz * sn;
      wz = wx * sn + wz * c; wx = x;
    }
    let tempo = e.tempoMax * e.tempoFaktor;
    if (!e.alarmiert) tempo *= G.suchTempo === undefined ? 0.8 : G.suchTempo;      // wer noch nichts bemerkt hat, streift nur
    if (e.istBoss && (wx !== 0 || wz !== 0)) {
      // Der Koloss laeuft nur zuegig, wohin er schaut
      const dg = Math.abs(winkelUnterschied(w.gier, Math.atan2(-wx, -wz)));
      tempo *= Math.max(0.25, Math.cos(Math.min(dg, Math.PI / 2)));
    }
    let zx = wx * tempo + e.trennX, zz = wz * tempo + e.trennZ;
    if (e.zielt || e.willZielen || e.stampfBei > 0) { zx = 0; zz = 0; }
    const b = G.beschleunigung * dt;
    e.vx = naehere(e.vx, zx, b); e.vz = naehere(e.vz, zz, b);

    // Blickrichtung: zum Ziel, solange er es sieht oder eben noch sah, sonst in Laufrichtung
    let zielGier = w.gier;
    if (e.ziel && (e.sieht || zeit - e.zuletztGesehen < 1.2)) zielGier = gierZu(pos, e.spur);
    else if (e.vx * e.vx + e.vz * e.vz > 0.6) zielGier = Math.atan2(-e.vx, -e.vz);
    else if (e.alarmiert && e.ziel) {
      // steht und sucht: schaut sich um
      if (zeit >= e.umschauAb) { e.umschauGier = w.gier + zufall.bereich(-1.4, 1.4); e.umschauAb = zeit + 1.2 + zufall() * 1.2; }
      zielGier = e.umschauGier;
    }
    const dreh = e.drehRate * dt;
    w.gier += klemme(winkelUnterschied(w.gier, zielGier), -dreh, dreh);
    if (w.gier > Math.PI) w.gier -= TAU; else if (w.gier < -Math.PI) w.gier += TAU;

    bewege(e, dt);
    pruefeFest(e, Math.sqrt(zx * zx + zz * zz), dt);
    if (e.istBoss) {
      // Der Koloss zertruemmert Kisten, die ihm im Weg stehen
      const k = e.wandKoerper;
      if (k && k.aktiv && k.schicht === SCHICHT.KISTE && k.besitzer) dienste.tritt(e, k.besitzer, 100000);
      if (!e.aktiv) return;
      handleBoss(e);
      if (!e.aktiv) return;
    }

    if (e.rolle === 'scharfschuetze') feuereScharf(e, dt);
    else if (e.stampfBei <= 0) feuereSalven(e);
  }

  return { denke, handle, brichZielenAb, zielPunktVon };
}
