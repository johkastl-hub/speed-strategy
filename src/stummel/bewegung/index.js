// STUMMEL des Moduls bewegung. Erfuellt den Vertrag (ARCHITEKTUR.md, Abschnitt "bewegung") und tut sichtbar wenig:
// laufen, sprinten, springen, Sprungfeld, Kamera. Kein Rutschen, Wandlauf, Dash, Haken, Fluggeraet.
// Feste Kopie des Stummels: gehoert dem Kern, wird NICHT ersetzt (Ersatz und Testpartner).

import { E, SCHICHT, MASKE, blickVektor, vorVektor, rechtsVektor, klemme, mischeZahl, GRAD } from '../../kern/index.js';

/** Kennzeichen des Stummels. Echte Module exportieren das NICHT. */
export const STUMMEL = true;

export function erzeuge(ctx) {
  const { konfig, zustand, eingabe, kollision, schaden, ereignisse } = ctx;
  const s = zustand.spieler;
  const B = konfig.bewegung;
  const S = konfig.spieler;

  const halb = { x: S.halbBreite, y: S.hoehe / 2, z: S.halbBreite };
  const mitte = { x: 0, y: 0, z: 0 };
  const delta = { x: 0, y: 0, z: 0 };
  const vor = { x: 0, y: 0, z: 0 }, rechts = { x: 0, y: 0, z: 0 };
  const achse = { x: 0, y: 0 };
  const blick = { gier: 0, nick: 0 };
  const augeVorher = { x: 0, y: 0, z: 0 };
  const ergebnis = kollision.neuesBewegungsergebnis();
  const bereich = { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } };
  const gefunden = [];
  let koyote = 0, puffer = 0, feldSperre = 0, abgestuerztGemeldet = false;

  // Trefferkoerper des Spielers (Schicht SPIELER, nicht fest).
  const koerper = schaden.fuegeTrefferkoerperHinzu(s, { mitte: { x: 0, y: S.hoehe / 2, z: 0 }, halb }, { schicht: SCHICHT.SPIELER, zone: 'koerper' });

  function schreibeAbgeleitetes() {
    s.auge.x = s.pos.x; s.auge.y = s.pos.y + S.augenhoehe; s.auge.z = s.pos.z;
    blickVektor(s.blick, s.gier, s.nick);
    s.tempo = Math.hypot(s.geschw.x, s.geschw.z);
    s.tempoAnteil = klemme(s.tempo / B.tempoVoll, 0, 1);
    mitte.x = s.pos.x; mitte.y = s.pos.y + s.hoehe / 2; mitte.z = s.pos.z;
    kollision.setzeQuader(koerper, mitte, halb);
  }

  function wendeBlickAn() {
    eingabe.nimmBlick(blick);
    const zoom = mischeZahl(1, zustand.waffen.zielFaktor, zustand.waffen.zielen);
    s.gier += blick.gier * zoom;
    const grenze = konfig.kamera.nickGrenzeGrad * GRAD;
    s.nick = klemme(s.nick + blick.nick * zoom, -grenze, grenze);
  }

  function setzePosition(pos, gier, nick) {
    s.pos.x = pos.x; s.pos.y = pos.y; s.pos.z = pos.z;
    s.geschw.x = 0; s.geschw.y = 0; s.geschw.z = 0;
    if (gier !== undefined) s.gier = gier;
    if (nick !== undefined) s.nick = nick;
    schreibeAbgeleitetes();
    augeVorher.x = s.auge.x; augeVorher.y = s.auge.y; augeVorher.z = s.auge.z;
    abgestuerztGemeldet = false;
    ereignisse.sende(E.SPIELER_VERSETZT, { pos: s.pos });
  }

  function starte() {
    const welt = ctx.module.welt.daten;
    s.hoehe = S.hoehe; s.geduckt = false; s.rollen = 0; s.amBoden = true; s.luftZeit = 0;
    s.bewegungsart = 'stehen';
    s.wandlauf.aktiv = false; s.wandlauf.seite = null; s.rutschen.aktiv = false;
    s.dash.aktiv = false; s.dash.ladungen = B.dash.ladungen; s.dash.zuletzt = -1000;
    s.haken.aktiv = false; s.haken.bereitAb = 0;
    s.flug.geraete.jetpack = false; s.flug.geraete.hoverboard = false; s.flug.geraete.raketenschuhe = false;
    s.flug.gewaehlt = null; s.flug.aktiv = false; s.flug.energie = konfig.flug.energieMax;
    s.sichtfeldGrad = zustand.einstellungen.sichtfeldGrad;
    koyote = 0; puffer = 0; feldSperre = 0;
    setzePosition(welt.spielerStart.pos, welt.spielerStart.gier, 0);
  }

  function schritt(dt) {
    if (s.leben.tot) return;
    augeVorher.x = s.auge.x; augeVorher.y = s.auge.y; augeVorher.z = s.auge.z;
    wendeBlickAn();

    // Wunschrichtung
    eingabe.achse(achse);
    vorVektor(vor, s.gier); rechtsVektor(rechts, s.gier);
    let wx = vor.x * achse.y + rechts.x * achse.x, wz = vor.z * achse.y + rechts.z * achse.x;
    const wl = Math.hypot(wx, wz);
    if (wl > 0) { wx /= wl; wz /= wl; }
    const sprint = eingabe.gedrueckt('sprinten') && achse.y > 0;
    const zielTempo = wl > 0 ? (sprint ? B.sprintTempo : B.laufTempo) : 0;

    if (s.amBoden) {
      const k = Math.min(1, B.bodenReibung * dt);
      s.geschw.x += (wx * zielTempo - s.geschw.x) * k;
      s.geschw.z += (wz * zielTempo - s.geschw.z) * k;
    } else {
      s.geschw.x += wx * B.luftBeschleunigung * dt * 0.3;
      s.geschw.z += wz * B.luftBeschleunigung * dt * 0.3;
    }

    // Sprung mit Koyote-Zeit und Puffer
    koyote = s.amBoden ? B.koyoteZeit : koyote - dt;
    puffer = eingabe.ebenGedrueckt('springen') ? B.sprungPuffer : puffer - dt;
    if (puffer > 0 && koyote > 0) {
      s.geschw.y = B.sprungTempo; puffer = 0; koyote = 0; s.amBoden = false;
      ereignisse.sende(E.SPIELER_SPRUNG, { art: 'boden', pos: s.pos });
    }

    s.geschw.y = Math.max(-B.fallTempoMax, s.geschw.y - B.schwerkraft * dt);

    // Bewegen ueber den Kollisionskern
    const warAmBoden = s.amBoden;
    const fallTempo = -s.geschw.y;
    mitte.x = s.pos.x; mitte.y = s.pos.y + s.hoehe / 2; mitte.z = s.pos.z;
    delta.x = s.geschw.x * dt; delta.y = s.geschw.y * dt; delta.z = s.geschw.z * dt;
    kollision.bewege(mitte, halb, delta, {
      maske: MASKE.FEST, aus: ergebnis,
      stufe: warAmBoden ? B.stufenHoehe : 0,
      haftung: warAmBoden && s.geschw.y <= 0 ? B.bodenHaftung : 0,
    });
    s.pos.x = ergebnis.mitte.x; s.pos.y = ergebnis.mitte.y - s.hoehe / 2; s.pos.z = ergebnis.mitte.z;
    if (ergebnis.boden) { if (s.geschw.y < 0) s.geschw.y = 0; }
    if (ergebnis.decke && s.geschw.y > 0) s.geschw.y = 0;
    if (ergebnis.wand) {
      const n = ergebnis.wandNormale;
      const hinein = s.geschw.x * n.x + s.geschw.z * n.z;
      if (hinein < 0) { s.geschw.x -= n.x * hinein; s.geschw.z -= n.z * hinein; }
    }
    s.amBoden = ergebnis.boden;
    s.luftZeit = s.amBoden ? 0 : s.luftZeit + dt;
    if (s.amBoden && !warAmBoden && fallTempo > 2) ereignisse.sende(E.SPIELER_LANDUNG, { fallTempo, pos: s.pos });

    // Sprungfelder (Ausloeser der Welt)
    feldSperre -= dt;
    if (feldSperre <= 0) {
      bereich.min.x = s.pos.x - halb.x; bereich.min.y = s.pos.y; bereich.min.z = s.pos.z - halb.z;
      bereich.max.x = s.pos.x + halb.x; bereich.max.y = s.pos.y + s.hoehe; bereich.max.z = s.pos.z + halb.z;
      kollision.ueberlappend(bereich.min, bereich.max, SCHICHT.AUSLOESER, gefunden);
      for (const k of gefunden) {
        if (k.art !== 'sprungfeld') continue;
        const impuls = (k.daten && k.daten.impuls) || B.sprungfeld.standardImpuls;
        s.geschw.x += impuls.x; s.geschw.y = impuls.y; s.geschw.z += impuls.z;
        s.amBoden = false; feldSperre = B.sprungfeld.sperre;
        ereignisse.sende(E.SPIELER_SPRUNGFELD, { pos: s.pos, impuls });
        break;
      }
    }

    // Absturz melden (modi entscheidet, was passiert)
    const welt = ctx.module.welt.daten;
    if (welt && s.pos.y < welt.todeshoehe && !abgestuerztGemeldet) {
      abgestuerztGemeldet = true;
      ereignisse.sende(E.SPIELER_ABGESTUERZT, { pos: s.pos });
    }

    s.bewegungsart = !s.amBoden ? 'luft' : (s.tempo > 0.5 ? (sprint ? 'sprinten' : 'laufen') : 'stehen');
    s.sichtfeldGrad = zustand.einstellungen.sichtfeldGrad
      * mischeZahl(1, zustand.waffen.zielFaktor, zustand.waffen.zielen)
      + konfig.kamera.sichtfeldTempoPlusGrad * s.tempoAnteil;
    schreibeAbgeleitetes();
  }

  function bild(dtEcht, alpha) {
    if (zustand.phase === 'spiel' && !s.leben.tot) { wendeBlickAn(); blickVektor(s.blick, s.gier, s.nick); }
    const rig = ctx.kameraRig, kamera = ctx.kamera;
    rig.position.set(
      mischeZahl(augeVorher.x, s.auge.x, alpha), mischeZahl(augeVorher.y, s.auge.y, alpha), mischeZahl(augeVorher.z, s.auge.z, alpha));
    rig.rotation.set(s.nick, s.gier, s.rollen);
    if (Math.abs(kamera.fov - s.sichtfeldGrad) > 0.01) { kamera.fov = s.sichtfeldGrad; kamera.updateProjectionMatrix(); }
  }

  // Fluggeraete aus Truhen merken (der Stummel fliegt noch nicht).
  ereignisse.an(E.FUNDSTUECK_AUFGENOMMEN, (d) => {
    if (d.typ !== 'fluggeraet') return;
    const neu = !s.flug.geraete[d.geraet];
    s.flug.geraete[d.geraet] = true;
    s.flug.gewaehlt = d.geraet;
    s.flug.energie = konfig.flug.energieMax;
    ereignisse.sende(E.SPIELER_FLUGGERAET, { geraet: d.geraet, neu });
  });

  return {
    name: 'bewegung',
    starte, schritt, bild,
    setzePosition,
    /** Addiert einen Geschwindigkeitsimpuls in m/s. */
    gibImpuls(v) { s.geschw.x += v.x; s.geschw.y += v.y; s.geschw.z += v.z; if (v.y > 0) s.amBoden = false; },
    /** Dreht den Blick sofort um die Winkel in rad (Rueckstoss). */
    stossBlick(dGier, dNick) {
      const grenze = konfig.kamera.nickGrenzeGrad * GRAD;
      s.gier += dGier; s.nick = klemme(s.nick + dNick, -grenze, grenze);
    },
  };
}
