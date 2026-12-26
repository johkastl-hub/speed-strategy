// gegner: Computergegner mit Rollen (ARCHITEKTUR.md, Abschnitt 10.4).
// Stuermer draengt vor, Scharfschuetze haelt Abstand mit sichtbarer Ziellinie, Flankierer umgeht ueber den zweiten Weg,
// Endgegner mit Schwachstelle am Ruecken. Wegfindung ueber das Wegnetz der Welt (wege.js), Verhalten in ki.js.
//
// Diese Datei verwaltet die Einheiten: Wesen, Trefferkoerper, Figur, Schuesse, Tod, Aufraeumen, Darstellung.
// Die Simulation (schritt) liest nie aus den Netzen. Die Darstellung (bild) schreibt nie in den Zustand.

import * as THREE from 'three';
import { E, SCHICHT, MASKE, PALETTE, v3, abstandPunktStrecke, abstandXZ, winkelUnterschied } from '../kern/index.js';
import { erzeugeFigur, fuelleVorrat, leereVorrat, waermeVor, zeichneVorab, halteQuaderBereit, gibQuaderFrei } from '../figuren/index.js';
import { erzeugeWege } from './wege.js';
import { erzeugeKi, MODUS } from './ki.js';

/** Abstimmwerte dieses Moduls. Die Grundwerte stehen in KONFIG.gegner (Kern), hier kommen nur neue Schluessel dazu. */
export const ABSTIMMUNG = {
  gegner: {
    anlegenHalten: 0.6,           // s, so lange bleibt die Waffe im Anschlag, nachdem das Ziel aus dem Blick geraten ist (nur Bild)
    sterbeDauer: 4.2,             // s, so lange bleibt ein Toter liegen (hoechstens 5). Der laengste Sturz der Skelettfigur dauert 2,7 s.
    figurenVoll: 8,               // bis zu so vielen Gegnern gelten die Schaltabstaende der Sparfassungen unveraendert, darueber ruecken sie naeher
    figurenVorrat: 16,            // so viele Koerper der Skelettfigur liegen ab dem Start der Runde bereit
    denkTakt: 6,                  // jeder Gegner denkt alle so viele Schritte (gestaffelt)
    beschleunigung: 40,           // m/s², so schnell erreicht ein Gegner sein Tempo
    drehRate: 7,                  // rad/s, Drehgeschwindigkeit der normalen Rollen
    direktWeite: 30,              // m, bis hierhin wird geradewegs gelaufen, wenn die Strecke frei ist
    suchTempo: 0.8,               // Anteil des Tempos, solange ein Gegner den Spieler noch nicht bemerkt hat
    alarmRadius: 14,              // m, in diesem Umkreis reisst ein Alarm die Kameraden mit
    trennAbstand: 0.5,            // m Luft, die Gegner zueinander halten
    zielNachfuehrung: 9,          // 1/s, so schnell folgt die Waffe dem Ziel (kleiner = Tempo schuetzt mehr)
    zielNachfuehrungJeWelle: 0.5,
    zielNachfuehrungMax: 16,
    vorhaltJeWelle: 0.008,        // s Vorhalt auf die Bewegung des Spielers, waechst mit der Welle
    vorhaltMax: 0.12,
    deckung: { lebenAnteil: 0.4, suchweite: 18, dauer: 2.2 },   // Stuermer: unter diesem Lebensanteil einmal in Deckung
    rollen: {
      stuermer: { kreisTempo: 0.55 },
      scharfschuetze: { sperrZeit: 0.3, fluchtAbstand: 12, stellungWechsel: 6, drehRate: 5, zielNachfuehrung: 14 },
      flankierer: { wegStrafe: 3, flankenAbstand: 9, kreisTempo: 0.85 },
      endgegner: { drehRate: 1.5, stampfen: { vorlauf: 0.8, impuls: 13, hoch: 7, sprungHoehe: 1.2 } },
    },
  },
};

const wert = (w, ersatz) => (w === undefined ? ersatz : w);
const WEIT_WEG = -5000;   // dorthin (y) wandern Trefferkoerper, die gerade nicht gelten

export function erzeuge(ctx) {
  const { konfig, zustand, schaden, kollision, ereignisse, szene, zufall } = ctx;
  const s = zustand.spieler;
  const liste = zustand.gegner.liste;
  /** Alle Einheiten in der Welt (lebende und gerade gestorbene), gleiche Reihenfolge wie zustand.gegner.liste. */
  const einheiten = [];
  const einheitVon = new Map();   // Wesen -> Einheit

  // Bleibende Dinge (gehoeren zum Grundbestand der Szene): eine Gruppe fuer alle Figuren, ein Netz fuer alle Ziellinien.
  const gruppe = new THREE.Group();
  gruppe.name = 'gegner';
  szene.add(gruppe);
  const LINIEN_MAX = 40;
  const linienGeo = new THREE.BoxGeometry(1, 1, 1);
  const linienMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  linienMat.name = 'gegner:ziellinie';
  const linien = new THREE.InstancedMesh(linienGeo, linienMat, LINIEN_MAX);
  linien.name = 'gegner:ziellinien';
  linien.frustumCulled = false;
  linien.count = 0;
  linien.visible = false;
  gruppe.add(linien);
  const farbeLinie = new THREE.Color(PALETTE.leuchtspurGegner), farbeScharf = new THREE.Color('#fff2c8'), farbe = new THREE.Color();
  // Die Farbtabelle gleich anlegen: Erst mit ihr steht fest, welches Shaderprogramm das Netz bekommt (Vorabuebersetzen).
  linien.setColorAt(0, farbeLinie);
  const mMatrix = new THREE.Matrix4(), mPos = new THREE.Vector3(), mQuat = new THREE.Quaternion(), mMass = new THREE.Vector3();
  const mVon = new THREE.Vector3(0, 0, 1), mNach = new THREE.Vector3();

  const wege = erzeugeWege(kollision, MASKE.FEST);
  let netzQuelle = null;
  let tick = 0, laufendeNummer = 0;

  // Wiederverwendete Nutzlasten und Arbeitsvektoren
  const nErschienen = { wesen: null, rolle: '', pos: null };
  const nEntfernt = { wesen: null };
  const nAlarm = { wesen: null };
  const nZielt = { wesen: null, an: false };
  const nPhase = { wesen: null, phase: 1, schwachstelleOffen: false };
  const nSchuss = { wesen: null, rolle: '', start: v3(), ende: v3(), getroffen: false, trefferWesen: null, normale: null, weltTreffer: false, abstandSpieler: 0 };
  const schussNormale = v3(), schussRichtung = v3(), schussStart = v3();
  const treffer = kollision.neuerTreffer();
  const strahlOpt = { maske: MASKE.SCHUSS_GEGNER, aus: treffer };
  const tSchaden = { menge: 0, quelle: null, art: 'kugel', punkt: null, normale: null, richtung: null };
  const tNah = { menge: 0, quelle: null, art: 'nahkampf', punkt: null, normale: null, richtung: null };
  const aAuge = v3(), aMitte = v3(), aImpuls = v3(), spielerMitte = v3();

  // ------------------------------------------------------------------------------------------------
  // Wegnetz
  // ------------------------------------------------------------------------------------------------

  function ladeNetz() {
    const welt = ctx.module.welt;
    const daten = welt ? welt.daten : null;
    const knoten = daten && daten.wegnetz && Array.isArray(daten.wegnetz.knoten) ? daten.wegnetz.knoten : null;
    if (knoten === netzQuelle && (knoten ? knoten.length : 0) === wege.anzahl) return;
    netzQuelle = knoten;
    wege.setze(knoten);
    for (let i = 0; i < einheiten.length; i++) {
      const e = einheiten[i];
      e.pfadLaenge = 0; e.pfadZiel = -1; e.neuPlanen = true; e.stellung = -1; e.flankenKnoten = -1; e.deckungKnoten = -1;
    }
  }

  // ------------------------------------------------------------------------------------------------
  // Dienste fuer das Verhalten
  // ------------------------------------------------------------------------------------------------

  function zaehle() {
    let n = 0;
    for (let i = 0; i < einheiten.length; i++) if (!einheiten[i].tot && einheiten[i].rolle !== 'dummy') n++;
    zustand.gegner.lebend = n;
  }

  /** Muendung der Figur in Weltkoordinaten. Steckt sie in einer Wand, gilt die Brust als Ursprung. */
  function muendungVon(e, aus) {
    const w = e.wesen, m = e.muendung, c = Math.cos(w.gier), sn = Math.sin(w.gier);
    aus.x = w.pos.x + m.x * c + m.z * sn; aus.y = w.pos.y + m.y; aus.z = w.pos.z - m.x * sn + m.z * c;
    aAuge.x = w.pos.x; aAuge.y = w.pos.y + m.y; aAuge.z = w.pos.z;
    if (!kollision.sichtlinie(aAuge, aus, MASKE.FEST)) { aus.x = aAuge.x; aus.y = aAuge.y; aus.z = aAuge.z; }
    return aus;
  }

  /** Erstes Bemerken: Ereignis senden und die Kameraden in der Naehe mitreissen. */
  function alarmiere(e) {
    if (e.alarmiert || e.tot) return;
    e.alarmiert = true;
    const radius = wert(konfig.gegner.alarmRadius, 14);
    for (let i = 0; i < einheiten.length; i++) {
      const b = einheiten[i];
      if (b === e || b.tot || b.alarmiert || b.rolle === 'dummy') continue;
      if (abstandXZ(b.wesen.pos, e.wesen.pos) > radius) continue;
      b.alarmiert = true;
      b.letzterOrt.x = e.letzterOrt.x; b.letzterOrt.y = e.letzterOrt.y; b.letzterOrt.z = e.letzterOrt.z;
      b.sucheBis = zustand.zeit + 8;
    }
    nAlarm.wesen = e.wesen;
    ereignisse.sende(E.GEGNER_ALARM, nAlarm);
  }

  function sendeZielt(e, an) {
    nZielt.wesen = e.wesen; nZielt.an = an;
    ereignisse.sende(E.GEGNER_ZIELT, nZielt);
  }

  /**
   * Ein Schuss: Strahl ab der Muendung, Streuung ueber ctx.zufall, Schaden ueber ctx.schaden, danach immer E.GEGNER_SCHUSS.
   * @param {object} e
   * @param {{x,y,z}} richtung  Einheitsvektor
   * @param {number} streuung   rad
   */
  function schiesse(e, richtung, streuung) {
    const w = e.wesen, r = e.r, G = konfig.gegner;
    muendungVon(e, schussStart);
    // Streuung: quer zur Schussrichtung versetzen (zwei Zufallszahlen je Achse, Treffer haeufen sich in der Mitte)
    let rx = -richtung.z, rz = richtung.x;
    const rl = Math.hypot(rx, rz);
    if (rl > 1e-6) { rx /= rl; rz /= rl; } else { rx = 1; rz = 0; }
    const ux = -richtung.y * rz, uy = richtung.x * rz - richtung.z * rx, uz = richtung.y * rx;
    const a = (zufall() + zufall() - 1) * streuung, b = (zufall() + zufall() - 1) * streuung;
    let dx = richtung.x + rx * a + ux * b, dy = richtung.y + uy * b, dz = richtung.z + rz * a + uz * b;
    const dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;
    schussRichtung.x = dx; schussRichtung.y = dy; schussRichtung.z = dz;

    const tr = kollision.strahl(schussStart, schussRichtung, r.reichweite, strahlOpt);
    const n = nSchuss;
    n.wesen = w; n.rolle = e.rolle;
    n.start.x = schussStart.x; n.start.y = schussStart.y; n.start.z = schussStart.z;
    let zielWesen = null;
    if (tr) {
      n.ende.x = tr.punkt.x; n.ende.y = tr.punkt.y; n.ende.z = tr.punkt.z;
      schussNormale.x = tr.normale.x; schussNormale.y = tr.normale.y; schussNormale.z = tr.normale.z;
      n.normale = schussNormale;
      zielWesen = tr.wesen || null;
      n.weltTreffer = !zielWesen || zielWesen.art === 'kiste';
    } else {
      n.ende.x = schussStart.x + dx * r.reichweite; n.ende.y = schussStart.y + dy * r.reichweite; n.ende.z = schussStart.z + dz * r.reichweite;
      n.normale = null; n.weltTreffer = false;
    }
    n.trefferWesen = zielWesen;
    n.getroffen = zielWesen === s;
    spielerMitte.x = s.pos.x; spielerMitte.y = s.pos.y + s.hoehe / 2; spielerMitte.z = s.pos.z;
    n.abstandSpieler = abstandPunktStrecke(spielerMitte, n.start, n.ende);
    e.letzterSchuss = zustand.zeit;
    if (e.figur) e.figur.setzeAnimation('schiessen');

    if (zielWesen) {
      tSchaden.menge = r.schaden * (1 + G.skalierung.schadenJeWelle * (w.welle - 1));
      tSchaden.quelle = w; tSchaden.punkt = n.ende; tSchaden.normale = schussNormale; tSchaden.richtung = schussRichtung;
      schaden.zufuegen(zielWesen, tSchaden);
      // Hoerer des Schadens duerfen selbst Gegner schiessen lassen oder alles abraeumen: Nutzlast neu fuellen.
      n.wesen = w; n.rolle = e.rolle; n.trefferWesen = zielWesen; n.getroffen = zielWesen === s;
    }
    ereignisse.sende(E.GEGNER_SCHUSS, n);
  }

  /** Nahschaden gegen ein Hindernis (Kiste im Weg) oder einen Lockvogel. Hoechstens zweimal je Sekunde. */
  function tritt(e, ziel, menge) {
    if (zustand.zeit < e.trittAb || !ziel || !ziel.leben || ziel.leben.tot) return;
    e.trittAb = zustand.zeit + 0.5;
    tNah.menge = menge; tNah.quelle = e.wesen; tNah.punkt = null; tNah.richtung = null;
    schaden.zufuegen(ziel, tNah);
  }

  function setzeBossKoerper(e) {
    if (e.figur && e.figur.setzeSchwachstelle) e.figur.setzeSchwachstelle(e.schwachOffen);
    folgeKoerper(e);
  }

  function sendeBossPhase(e) {
    setzeBossKoerper(e);
    nPhase.wesen = e.wesen; nPhase.phase = e.phase; nPhase.schwachstelleOffen = e.schwachOffen;
    ereignisse.sende(E.BOSS_PHASE, nPhase);
  }

  /** Der Koloss holt aus: die Figur zeigt den Umkreis am Boden. */
  function stampfAnsage(e) {
    const st = e.r.stampfen;
    if (e.figur) e.figur.setzeAnimation('stampfen', { dauer: wert(st.vorlauf, 0.8), radius: st.radius });
  }

  /** Der Koloss schlaegt auf: Schaden im Umkreis, Rueckstoss, Kisten und Lockvoegel gehen zu Bruch. Wer springt, entkommt. */
  function stampfe(e) {
    const w = e.wesen, st = e.r.stampfen, G = konfig.gegner;
    const menge = st.schaden * (1 + G.skalierung.schadenJeWelle * (w.welle - 1));
    // Kisten und Lockvoegel zuerst (rueckwaerts, weil ihre Besitzer sie beim Tod aus den Listen nehmen)
    const welt = ctx.module.welt, kisten = welt && welt.daten && welt.daten.kisten;
    if (Array.isArray(kisten)) {
      for (let i = kisten.length - 1; i >= 0; i--) {
        const k = kisten[i];
        if (i < kisten.length && k && k.leben && !k.leben.tot && abstandXZ(k.pos, w.pos) <= st.radius && Math.abs(k.pos.y - w.pos.y) < 3) {
          tNah.menge = 100000; tNah.quelle = w; tNah.punkt = null; tNah.richtung = null;
          schaden.zufuegen(k, tNah);
        }
      }
    }
    const lv = zustand.lockvoegel;
    for (let i = lv.length - 1; i >= 0; i--) {
      const l = lv[i];
      if (i < lv.length && l && l.wesen && !l.wesen.leben.tot && abstandXZ(l.wesen.pos, w.pos) <= st.radius) {
        tNah.menge = menge * 4; tNah.quelle = w; tNah.punkt = null; tNah.richtung = null;
        schaden.zufuegen(l.wesen, tNah);
      }
    }
    if (!e.aktiv || s.leben.tot) return;
    const d = abstandXZ(s.pos, w.pos);
    if (d > st.radius || s.pos.y - w.pos.y > wert(st.sprungHoehe, 1.2) || s.pos.y < w.pos.y - 2) return;
    const naehe = 1 - 0.5 * d / st.radius;
    let x = s.pos.x - w.pos.x, z = s.pos.z - w.pos.z;
    const l = Math.hypot(x, z);
    if (l > 1e-4) { x /= l; z /= l; } else { x = -Math.sin(w.gier); z = -Math.cos(w.gier); }
    aImpuls.x = x * wert(st.impuls, 13) * naehe; aImpuls.y = wert(st.hoch, 7) * naehe; aImpuls.z = z * wert(st.impuls, 13) * naehe;
    const bewegung = ctx.module.bewegung;
    if (bewegung && typeof bewegung.gibImpuls === 'function') bewegung.gibImpuls(aImpuls);
    tNah.menge = menge * naehe; tNah.quelle = w; tNah.punkt = null; tNah.richtung = aImpuls;
    schaden.zufuegen(s, tNah);
  }

  const ki = erzeugeKi(ctx, wege, { alarmiere, schiesse, muendungVon, sendeZielt, sendeBossPhase, stampfe, stampfAnsage, tritt, einheiten });

  // ------------------------------------------------------------------------------------------------
  // Einheiten
  // ------------------------------------------------------------------------------------------------

  /** Setzt die Trefferkoerper an die Stelle des Wesens. Die Schwachstelle sitzt am Ruecken und dreht mit. */
  function folgeKoerper(e) {
    const p = e.wesen.pos, zonen = e.zonen;
    let z = zonen.koerper;
    aMitte.x = p.x + z.mitte.x; aMitte.y = p.y + z.mitte.y; aMitte.z = p.z + z.mitte.z;
    kollision.setzeMitte(e.kKoerper, aMitte);
    z = zonen.kopf;
    aMitte.x = p.x + z.mitte.x; aMitte.y = p.y + z.mitte.y; aMitte.z = p.z + z.mitte.z;
    kollision.setzeMitte(e.kKopf, aMitte);
    if (e.kSchwach) {
      z = zonen.schwachstelle;
      const g = e.wesen.gier, c = Math.cos(g), sn = Math.sin(g);
      const x = p.x + z.mitte.x * c + z.mitte.z * sn, zz = p.z - z.mitte.x * sn + z.mitte.z * c;
      // offen: die Schwachstelle gilt, die Klappe ist weg. Zu: die Klappe (Zone koerper) deckt sie ab.
      aMitte.x = x; aMitte.z = zz; aMitte.y = e.schwachOffen ? p.y + z.mitte.y : WEIT_WEG;
      kollision.setzeMitte(e.kSchwach, aMitte);
      aMitte.y = e.schwachOffen ? WEIT_WEG : p.y + z.mitte.y;
      kollision.setzeMitte(e.kKlappe, aMitte);
    }
  }

  /**
   * Laesst einen Gegner oder Dummy erscheinen.
   * @param {'stuermer'|'scharfschuetze'|'flankierer'|'endgegner'|'dummy'} rolle
   * @param {{x,y,z}} pos  Fusspunkt
   * @param {{ gier?: number, welle?: number }} [optionen]  welle: Standard ist die laufende Welle der Runde, sonst 1
   * @returns {object} Wesen
   */
  function spawne(rolle, pos, optionen = {}) {
    const G = konfig.gegner;
    const r = Object.prototype.hasOwnProperty.call(G.rollen, rolle) ? G.rollen[rolle] : null;
    if (!r) throw new Error('Unbekannte Gegnerrolle "' + rolle + '". Erlaubt: ' + Object.keys(G.rollen).join(', '));
    if (!pos || !Number.isFinite(pos.x + pos.y + pos.z)) throw new Error('gegner.spawne: pos fehlt oder ist keine Zahl');
    ladeNetz();
    const welle = Math.max(1, optionen.welle || (zustand.runde && zustand.runde.welle) || 1);
    const stufe = welle - 1, sk = G.skalierung;
    const istDummy = rolle === 'dummy', istBoss = rolle === 'endgegner';
    const wesen = schaden.erzeugeWesen({
      art: istDummy ? 'dummy' : 'gegner', rolle, team: 'gegner', pos, hoehe: r.hoehe,
      leben: Math.round(r.leben * (1 + sk.lebenJeWelle * stufe)), zonenFaktor: r.zonenFaktor,
    });
    wesen.gier = optionen.gier === undefined ? 0 : optionen.gier;
    wesen.welle = welle;
    const figur = erzeugeFigur({ art: rolle, hoehe: r.hoehe });
    wesen.figur = figur;
    figur.objekt.position.set(pos.x, pos.y, pos.z);
    figur.objekt.rotation.y = wesen.gier;
    gruppe.add(figur.objekt);

    const breite = Math.min(r.halbBreite || 0.4, 0.9);
    const zeit = zustand.zeit;
    const e = {
      aktiv: true, tot: false, totSeit: 0, wesen, figur, rolle, r, istBoss, istDummy,
      zonen: figur.zonen, muendung: figur.muendung, augenhoehe: r.hoehe * 0.88,
      kKoerper: null, kKopf: null, kSchwach: null, kKlappe: null,
      halb: { x: breite, y: r.hoehe / 2, z: breite },
      startPos: { x: pos.x, y: pos.y, z: pos.z },
      takt: laufendeNummer++, erstesDenken: true, seite: laufendeNummer % 2 === 0 ? 1 : -1,
      // Darstellung
      posVorher: { x: pos.x, y: pos.y, z: pos.z }, gierVorher: wesen.gier, animName: 'stehen', letzterSchuss: -1000, anlegenBis: -1000,
      // Werte der Rolle, mit der Welle verschaerft
      tempoGrund: (r.tempo || 0) * (1 + sk.tempoJeWelle * stufe), tempoMax: (r.tempo || 0) * (1 + sk.tempoJeWelle * stufe),
      reaktion: Math.max(sk.reaktionMin, (r.reaktion || 0.5) + sk.reaktionJeWelle * stufe),
      drehGrund: wert(r.drehRate, wert(G.drehRate, 7)), drehRate: wert(r.drehRate, wert(G.drehRate, 7)),
      // Salvenschuetzen: die Rolle darf traeger nachfuehren als ueblich (spurRate), etwa die schwere Kanone des Kolosses.
      zielRate: Math.min(wert(G.zielNachfuehrungMax, 16), wert(r.spurRate, wert(G.zielNachfuehrung, 9)) + wert(G.zielNachfuehrungJeWelle, 0.5) * stufe),
      zielRateScharf: wert(r.zielNachfuehrung, 14),
      vorhalt: Math.min(wert(G.vorhaltMax, 0.12), wert(G.vorhaltJeWelle, 0.008) * stufe),
      // Wahrnehmung
      alarmiert: false, ziel: null, sieht: false, siehtSeit: 0, zuletztGesehen: -1000, zielKopf: false,
      letzterOrt: { x: pos.x, y: pos.y, z: pos.z }, bekannt: { x: pos.x, y: pos.y, z: pos.z }, sucheBis: 0,
      spur: { x: pos.x - Math.sin(wesen.gier) * 5, y: pos.y + r.hoehe * 0.6, z: pos.z - Math.cos(wesen.gier) * 5 },
      lockGeprueft: [null, null, null, null], lockStelle: 0,
      umschauAb: 0, umschauGier: wesen.gier,
      // Bewegung
      vx: 0, vy: 0, vz: 0, amBoden: false, tempo: 0, modus: MODUS.HALT, tempoFaktor: 1,
      gehZiel: { x: pos.x, y: pos.y, z: pos.z }, gehNah: 0.5, direkt: true,
      pfad: new Int16Array(48), pfadLaenge: 0, pfadIndex: 0, pfadZiel: -1, pfadMeide: false, neuPlanen: true, planAb: 0, meideWeg: null,
      kreisRadius: 6, kreisSeite: laufendeNummer % 2 === 0 ? 1 : -1, kreisWechsel: 0, kreisPrall: 0,
      trennX: 0, trennZ: 0, wandKoerper: null, trittAb: 0,
      fest: 0, festZeit: -1000, festUhr: 0, sollWeg: 0, festPos: { x: pos.x, z: pos.z }, ausweichSeite: 1, ausweichBis: 0,
      wandNx: 0, wandNz: 0, wandZeit: -1000, folgt: false, folgSeite: 1, folgBis: 0,
      // Rollen
      willDeckung: false, deckungBenutzt: false, deckungKnoten: -1, deckungBis: 0,
      flankenKnoten: -1, flankeNeuAb: 0, flankeFertig: false,
      stellung: -1, stellungNeuAb: 0, stellungFrueh: 0, flieht: false, fliehtSeit: 0,
      // Feuer
      salveRest: 0, naechsterSchuss: 0, pauseBis: zeit + 0.2,
      zielt: false, willZielen: false, zielGesperrt: false, zielRest: 0, blindZeit: 0, abklingBis: zeit + 0.6,
      zielRichtung: { x: 0, y: 0, z: -1 }, zielStart: { x: pos.x, y: pos.y, z: pos.z }, zielEnde: { x: pos.x, y: pos.y, z: pos.z },
      // Endgegner
      phase: 1, schwachOffen: false, schwachWechsel: zeit + (r.schwachstelle ? r.schwachstelle.zuDauer : 0),
      stampfBei: 0, stampfBereitAb: zeit + 3,
    };

    const form = { mitte: aMitte, halb: null };
    aMitte.x = pos.x; aMitte.y = pos.y; aMitte.z = pos.z;
    form.halb = figur.zonen.koerper.halb;
    e.kKoerper = schaden.fuegeTrefferkoerperHinzu(wesen, form, { schicht: SCHICHT.GEGNER, zone: 'koerper' });
    form.halb = figur.zonen.kopf.halb;
    e.kKopf = schaden.fuegeTrefferkoerperHinzu(wesen, form, { schicht: SCHICHT.GEGNER, zone: 'kopf' });
    if (figur.zonen.schwachstelle) {
      form.halb = figur.zonen.schwachstelle.halb;
      e.kSchwach = schaden.fuegeTrefferkoerperHinzu(wesen, form, { schicht: SCHICHT.GEGNER, zone: 'schwachstelle' });
      e.kKlappe = schaden.fuegeTrefferkoerperHinzu(wesen, form, { schicht: SCHICHT.GEGNER, zone: 'koerper' });
    }
    folgeKoerper(e);

    einheiten.push(e);
    einheitVon.set(wesen, e);
    liste.push(wesen);
    zaehle();
    nErschienen.wesen = wesen; nErschienen.rolle = rolle; nErschienen.pos = wesen.pos;
    ereignisse.sende(E.GEGNER_ERSCHIENEN, nErschienen);
    return wesen;
  }

  /** Nimmt eine Einheit ganz aus der Welt: Listen, Figur, Trefferkoerper. Sendet E.GEGNER_ENTFERNT. */
  function entferne(e) {
    if (!e.aktiv) return;
    e.aktiv = false;
    const wesen = e.wesen;
    let i = einheiten.indexOf(e);
    if (i >= 0) einheiten.splice(i, 1);
    i = liste.indexOf(wesen);
    if (i >= 0) liste.splice(i, 1);
    einheitVon.delete(wesen);
    const zielte = e.zielt;
    e.zielt = false;
    if (e.figur) { gruppe.remove(e.figur.objekt); e.figur.entsorge(); e.figur = null; }
    wesen.figur = null;
    schaden.entferne(wesen);
    zaehle();
    if (zielte) sendeZielt(e, false);
    nEntfernt.wesen = wesen;
    ereignisse.sende(E.GEGNER_ENTFERNT, nEntfernt);
  }

  /** Entfernt alle Gegner und Dummys sofort samt Figuren und Trefferkoerpern. */
  function entferneAlle() {
    let schutz = 1000;
    while (einheiten.length > 0 && schutz-- > 0) entferne(einheiten[einheiten.length - 1]);
    // Falls jemand von aussen in die Liste geschrieben hat: sie gehoert uns und ist danach leer.
    liste.length = 0;
    zustand.gegner.lebend = 0;
    linien.count = 0; linien.visible = false;
  }

  // ------------------------------------------------------------------------------------------------
  // Ereignisse
  // ------------------------------------------------------------------------------------------------

  ereignisse.an(E.WESEN_TOT, (d) => {
    const e = einheitVon.get(d.wesen);
    if (!e || e.tot || !e.aktiv) return;
    e.tot = true; e.totSeit = zustand.zeit;
    e.vx = 0; e.vz = 0; e.salveRest = 0; e.stampfBei = 0; e.schwachOffen = false;
    schaden.entferne(e.wesen);          // Trefferkoerper sofort ab
    zaehle();
    const zielte = e.zielt;
    e.zielt = false; e.zielGesperrt = false;
    if (e.figur) {
      // seitlich kippen, je nachdem von wo der Schuss kam. laengs: treibt der Schuss die Figur nach vorn (von hinten
      // getroffen, positiv) oder nach hinten (negativ)? Danach waehlt die Skelettfigur den Sturz.
      let seite = 0, laengs = -1;
      const ri = d.richtung;
      if (ri) {
        const g = e.wesen.gier;
        seite = Math.max(-1, Math.min(1, (ri.x * Math.cos(g) - ri.z * Math.sin(g)) * 1.5));
        laengs = -(ri.x * Math.sin(g) + ri.z * Math.cos(g));
      }
      if (e.figur.setzeSchwachstelle) e.figur.setzeSchwachstelle(false);
      TOD.seite = seite; TOD.laengs = laengs;
      e.figur.setzeAnimation('tot', TOD);
      e.animName = 'tot';
    }
    if (zielte) sendeZielt(e, false);
  });

  ereignisse.an(E.SCHADEN_ERLITTEN, (d) => {
    const e = einheitVon.get(d.ziel);
    if (!e || !e.aktiv) return;
    if (e.figur && !e.tot) e.figur.setzeAnimation('treffer');
    if (e.tot || e.istDummy) return;
    const q = d.quelle;
    if (q && q.team === 'spieler' && q.pos) {
      e.letzterOrt.x = q.pos.x; e.letzterOrt.y = q.pos.y; e.letzterOrt.z = q.pos.z;
      e.sucheBis = zustand.zeit + 8;
      alarmiere(e);
    }
    if (e.rolle === 'stuermer' && !e.deckungBenutzt
      && e.wesen.leben.wert < e.wesen.leben.max * wert(konfig.gegner.deckung && konfig.gegner.deckung.lebenAnteil, 0.4)) e.willDeckung = true;
  });

  // Gehoer: Schuesse des Spielers tragen bis hoerweite, leise Waffen nur bis hoerweiteLeise.
  ereignisse.an(E.WAFFE_SCHUSS, (d) => {
    const G = konfig.gegner;
    const weite = d && d.leise ? G.hoerweiteLeise : G.hoerweite;
    for (let i = einheiten.length - 1; i >= 0; i--) {
      const e = einheiten[i];
      if (!e || e.tot || e.istDummy || e.sieht) continue;
      const p = e.wesen.pos;
      const x = p.x - s.pos.x, y = p.y - s.pos.y, z = p.z - s.pos.z;
      if (x * x + y * y + z * z > weite * weite) continue;
      e.letzterOrt.x = s.pos.x; e.letzterOrt.y = s.pos.y; e.letzterOrt.z = s.pos.z;
      e.sucheBis = zustand.zeit + 8;
      alarmiere(e);
    }
  });

  // Der Spieler wurde versetzt (Neustart am Startpunkt): die Gegner verlieren ihn aus den Augen.
  ereignisse.an(E.SPIELER_VERSETZT, () => {
    for (let i = einheiten.length - 1; i >= 0; i--) {
      const e = einheiten[i];
      if (!e || e.tot || e.istDummy) continue;
      if (e.ziel === s) { e.sieht = false; e.zuletztGesehen = -1000; e.salveRest = 0; ki.brichZielenAb(e, 0.5); }
    }
  });

  ereignisse.an(E.WELT_GELADEN, () => { netzQuelle = null; });

  // ------------------------------------------------------------------------------------------------
  // Schritt und Bild
  // ------------------------------------------------------------------------------------------------

  /** Gegner halten etwas Luft zueinander, damit sie nicht ineinander stehen. */
  function trenne() {
    const luft = wert(konfig.gegner.trennAbstand, 0.5);
    for (let i = 0; i < einheiten.length; i++) { einheiten[i].trennX = 0; einheiten[i].trennZ = 0; }
    for (let i = 0; i < einheiten.length; i++) {
      const a = einheiten[i];
      if (a.tot) continue;
      for (let j = i + 1; j < einheiten.length; j++) {
        const b = einheiten[j];
        if (b.tot) continue;
        const pa = a.wesen.pos, pb = b.wesen.pos;
        if (Math.abs(pa.y - pb.y) > 2.5) continue;
        let x = pa.x - pb.x, z = pa.z - pb.z;
        const soll = a.halb.x + b.halb.x + luft;
        const d2 = x * x + z * z;
        if (d2 >= soll * soll) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-3) { x = (a.takt % 2 === 0 ? 1 : -1); z = 0.3; d = 1; }
        const kraft = (soll - d) / soll * 5;
        x = x / d * kraft; z = z / d * kraft;
        // Der Koloss und Dummys weichen nicht, die anderen weichen ihnen aus
        if (!a.istBoss && !a.istDummy) { a.trennX += x; a.trennZ += z; }
        if (!b.istBoss && !b.istDummy) { b.trennX -= x; b.trennZ -= z; }
      }
    }
  }

  function schritt(dt) {
    if (einheiten.length === 0) return;
    const G = konfig.gegner, zeit = zustand.zeit;
    const sterbeDauer = Math.min(5, Math.max(0.2, wert(G.sterbeDauer, 2.6)));
    const takt = Math.max(1, wert(G.denkTakt, 6) | 0);
    tick++;
    trenne();
    for (let i = einheiten.length - 1; i >= 0; i--) {
      if (i >= einheiten.length) continue;          // ein Hoerer hat waehrenddessen abgeraeumt
      const e = einheiten[i];
      if (e.tot) { if (zeit - e.totSeit >= sterbeDauer) entferne(e); continue; }
      if (e.istDummy) continue;
      const p = e.wesen.pos;
      e.posVorher.x = p.x; e.posVorher.y = p.y; e.posVorher.z = p.z; e.gierVorher = e.wesen.gier;
      if (e.erstesDenken || (tick + e.takt) % takt === 0) { e.erstesDenken = false; ki.denke(e); }
      if (!e.aktiv || e.tot) continue;
      ki.handle(e, dt);
      if (!e.aktiv || e.tot) continue;
      folgeKoerper(e);
    }
  }

  /** Eine Ziellinie in das gemeinsame Netz schreiben: Strahl und Zielpunkt. */
  function zeichneLinie(e, nummer) {
    if (nummer + 2 > LINIEN_MAX) return nummer;
    const a = e.zielStart, b = e.zielEnde;
    const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
    const ganz = Math.sqrt(x * x + y * y + z * z);
    if (ganz < 0.05) return nummer;
    // Zielt er auf den Spieler, endet der Strahl kurz vor ihm: sonst fuellt er aus der Ich-Sicht das halbe Bild.
    const aufSpieler = e.ziel === s;
    const laenge = aufSpieler ? Math.max(ganz * 0.5, ganz - 0.9) : ganz;
    const dauer = e.r.zielDauer || 1.5;
    const reife = 1 - Math.max(0, Math.min(1, e.zielRest / dauer));       // 0 = eben angelegt, 1 = Schuss
    const puls = 0.75 + 0.25 * Math.sin(zustand.zeit * (10 + 30 * reife));
    const dicke = e.zielGesperrt ? 0.045 : 0.012 + 0.02 * reife * puls;
    mNach.set(x / ganz, y / ganz, z / ganz);
    mQuat.setFromUnitVectors(mVon, mNach);
    mPos.set(a.x + mNach.x * laenge / 2, a.y + mNach.y * laenge / 2, a.z + mNach.z * laenge / 2);
    mMass.set(dicke, dicke, laenge);
    mMatrix.compose(mPos, mQuat, mMass);
    linien.setMatrixAt(nummer, mMatrix);
    if (e.zielGesperrt) farbe.copy(farbeScharf); else farbe.copy(farbeLinie).multiplyScalar(0.45 + 0.55 * reife * puls);
    linien.setColorAt(nummer, farbe);
    if (aufSpieler) return nummer + 1;
    // Punkt am Ende der Linie (auf der Wand, der Kiste oder dem Lockvogel)
    const punkt = e.zielGesperrt ? 0.3 : 0.1 + 0.12 * reife;
    mPos.set(b.x, b.y, b.z);
    mMass.set(punkt, punkt, punkt);
    mMatrix.compose(mPos, mQuat, mMass);
    linien.setMatrixAt(nummer + 1, mMatrix);
    linien.setColorAt(nummer + 1, farbe);
    return nummer + 2;
  }

  /** Nur fuer das Bild: Hat der Gegner sein Ziel im Blick und in Reichweite (dann haelt er die Waffe im Anschlag)? */
  function imAnschlag(e) {
    const ziel = e.ziel;
    if (!e.sieht || !ziel || !ziel.leben || ziel.leben.tot || !ziel.pos) return false;
    const p = e.wesen.pos, q = ziel.pos, x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, weit = e.r.reichweite || 0;
    return x * x + y * y + z * z <= weit * weit;
  }

  function bild(dtEcht, alpha) {
    const G = konfig.gegner, zeit = zustand.zeit;
    // Ort der Kamera in der Welt (sie haengt am Spieler, ihre eigene position ist nur der Versatz)
    const km = ctx.kamera && ctx.kamera.matrixWorld ? ctx.kamera.matrixWorld.elements : null;
    const dt = zustand.phase === 'spiel' ? dtEcht * zustand.zeitskala : 0;
    const a = alpha === undefined ? 1 : alpha;
    const sterbeDauer = Math.min(5, Math.max(0.2, wert(G.sterbeDauer, 2.6)));
    // Viele Gegner zugleich: Die Sparfassungen schalten entsprechend naeher an der Kamera (bei 14 Gegnern schon ab
    // gut 5 m statt ab 9 m). So bleiben die Dreiecke im Bild auch dann unter dem Richtwert, wenn alle nah stehen.
    const dichte = Math.max(1, einheiten.length / Math.max(1, wert(G.figurenVoll, 8)));
    // Die ersten zwei Bilder der Runde: ein Koerper hinter der Kamera, damit seine Netze schon hochgeladen sind
    if (vorabOffen) vorabOffen = zeichneVorab(szene, ctx.kamera);
    let nummer = 0;
    for (let i = 0; i < einheiten.length; i++) {
      const e = einheiten[i], figur = e.figur;
      if (!figur) continue;
      const p = e.wesen.pos, o = figur.objekt;
      if (e.tot) {
        // liegen bleiben, im letzten halben Stueck im Boden versinken
        const rest = sterbeDauer - (zeit - e.totSeit);
        const sinken = rest < 0.5 ? (0.5 - rest) / 0.5 : 0;
        o.position.set(p.x, p.y - sinken * (e.istBoss ? 2.2 : 0.7), p.z);
      } else if (e.istDummy) {
        o.position.set(p.x, p.y, p.z);
        o.rotation.y = e.wesen.gier;
      } else {
        const v = e.posVorher;
        o.position.set(v.x + (p.x - v.x) * a, v.y + (p.y - v.y) * a, v.z + (p.z - v.z) * a);
        o.rotation.y = e.gierVorher + winkelUnterschied(e.gierVorher, e.wesen.gier) * a;
        // Anlegen: Wer sein Ziel sieht und in Reichweite hat, haelt die Waffe schon im Anschlag und behaelt sie dort,
        // solange das Gefecht laeuft. Sonst risse jeder Gegner die Waffe erst mit dem ersten Schuss hoch (die Schussspur
        // begaenne neben der sichtbaren Muendung) und liesse sie zwischen zwei Salven wieder sinken. Der Scharfschuetze
        // legt weiter nur zum Zielen an: Bei ihm ist das Anlegen samt Ziellinie die Warnung an den Spieler. Der Koloss
        // (Quaderfigur mit fester Muendung) bleibt ebenfalls beim alten Verhalten.
        if (e.rolle !== 'scharfschuetze' && !e.istBoss && imAnschlag(e)) e.anlegenBis = zeit + wert(G.anlegenHalten, 0.6);
        let name = 'stehen';
        if (e.stampfBei > 0) name = 'stampfen';
        else if (e.zielt || zeit - e.letzterSchuss < 0.4 || zeit < e.anlegenBis) name = 'schiessen';
        else if (e.tempo > 0.6) name = 'laufen';
        if (name !== e.animName) {
          // Stampfen und Schuesse stoesst die Simulation selbst an, hier nur die ruhigen Wechsel
          if (name !== 'stampfen') figur.setzeAnimation(name, RUHIG);
          e.animName = name;
        }
        if (e.zielt) nummer = zeichneLinie(e, nummer);
      }
      // Angaben fuer die Skelettfigur (die Quaderfigur liest nur tempo): Laufrichtung relativ zum Blick, wach, Abstand.
      TEMPO.tempo = e.tot ? 0 : e.tempo;
      const lv = Math.hypot(e.vx, e.vz);
      if (lv > 0.05 && !e.tot) {
        const g = o.rotation.y, sn = Math.sin(g), c = Math.cos(g);
        TEMPO.vor = -(e.vx * sn + e.vz * c) / lv; TEMPO.seit = (e.vx * c - e.vz * sn) / lv;
      } else { TEMPO.vor = 1; TEMPO.seit = 0; }
      TEMPO.wach = e.alarmiert;
      TEMPO.abstand = km ? Math.hypot(km[12] - o.position.x, km[13] - o.position.y, km[14] - o.position.z) * dichte : 0;
      // Steht die Kamera auf Koerperhoehe in der Figur, blendet die Skelettfigur sich aus (siehe nahWeg in skelett.js).
      TEMPO.nah = km && km[13] > o.position.y - 0.2 && km[13] < o.position.y + e.wesen.hoehe + 0.3
        ? Math.hypot(km[12] - o.position.x, km[14] - o.position.z) : 99;
      figur.aktualisiere(dt, TEMPO);
    }
    linien.count = nummer;
    linien.visible = nummer > 0;
    if (nummer > 0) {
      linien.instanceMatrix.needsUpdate = true;
      if (linien.instanceColor) linien.instanceColor.needsUpdate = true;
    }
  }
  const RUHIG = { rueckstoss: false };
  const TEMPO = { tempo: 0, vor: 1, seit: 0, wach: false, abstand: 0, nah: 99 };
  const TOD = { seite: 0, laengs: 0 };

  /** Skelettfiguren vorbereiten: Koerper auf Vorrat legen und ihre Shader uebersetzen, damit kein Gegner beim Erscheinen ruckelt. */
  let vorabOffen = false;
  function bereiteFiguren() {
    try {
      fuelleVorrat(wert(konfig.gegner.figurenVorrat, 16));
      if (ctx.renderer) { waermeVor(ctx.renderer, ctx.kamera, szene); vorabOffen = true; }
    } catch (f) { ctx.melde(f, 'gegner.figuren'); }
    if (ctx.kopflos || !ctx.renderer) return;
    // Auch der Koloss (Quaderfigur) und die Ziellinien haben eigene Shaderprogramme. Ohne das Vorabuebersetzen
    // entstanden sie erst mitten im Gefecht: beim ersten Zielen eines Scharfschuetzen (gemessen ein Bild von 55 bis
    // 66 ms) und beim ersten Anblick des Kolosses (150 bis 220 ms).
    try {
      halteQuaderBereit(ctx.renderer, ctx.kamera, szene);
      if (typeof ctx.renderer.compile === 'function') ctx.renderer.compile(linien, ctx.kamera, szene);
    } catch (f) { ctx.melde(f, 'gegner.vorwaermen'); }
  }

  return {
    name: 'gegner',
    spawne,
    entferneAlle,
    /** Zahl lebender Gegner ohne Dummys. */
    lebend() { return zustand.gegner.lebend; },
    starte() { entferneAlle(); netzQuelle = null; ladeNetz(); tick = 0; bereiteFiguren(); },
    beende() { entferneAlle(); vorabOffen = false; leereVorrat(); gibQuaderFrei(); },
    schritt,
    bild,
  };
}
