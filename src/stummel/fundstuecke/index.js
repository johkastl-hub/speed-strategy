// STUMMEL des Moduls fundstuecke. Erfuellt den Vertrag (ARCHITEKTUR.md, Abschnitt "fundstuecke") und tut sichtbar wenig:
// Pakete an den Fundplaetzen der Welt (aufnehmen durch Darueberlaufen), eine unsichtbare Truhe mit Munition.
// Kein Lockvogel, keine Neuverteilung. Feste Kopie des Stummels: gehoert dem Kern, wird NICHT ersetzt (Ersatz und Testpartner).

import * as THREE from 'three';
import { E, abstand } from '../../kern/index.js';

/** Kennzeichen des Stummels. Echte Module exportieren das NICHT. */
export const STUMMEL = true;

export function erzeuge(ctx) {
  const { konfig, zustand, eingabe, ereignisse, schaden, szene } = ctx;
  const F = konfig.fundstuecke;
  const f = zustand.fundstuecke;
  const s = zustand.spieler;
  const mitte = { x: 0, y: 0, z: 0 };
  let gruppe = null;
  let naechsteId = 1;

  function raeumeAb() {
    f.truhen.length = 0; f.pakete.length = 0; f.truheNah = null; f.lockvogelVorrat = 0;
    zustand.lockvoegel.length = 0;
    if (gruppe) {
      szene.remove(gruppe);
      gruppe.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      gruppe = null;
    }
  }

  function starte() {
    raeumeAb();
    const welt = ctx.module.welt.daten;
    gruppe = new THREE.Group();
    gruppe.name = 'fundstuecke';
    szene.add(gruppe);
    f.lockvogelVorrat = F.lockvogel.startAnzahl;
    for (const platz of welt.fundPlaetze) {
      const typ = platz.typ === 'heilung' ? 'heilung' : 'munition';
      const paket = { id: naechsteId++, typ, pos: { x: platz.pos.x, y: platz.pos.y, z: platz.pos.z }, aktiv: true, wiederAb: 0, netz: null };
      paket.netz = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6),
        new THREE.MeshBasicMaterial({ color: typ === 'heilung' ? konfig.palette.neonGruen : konfig.palette.neonGelb }));
      paket.netz.position.set(paket.pos.x, paket.pos.y + 0.6, paket.pos.z);
      gruppe.add(paket.netz);
      f.pakete.push(paket);
    }
    if (welt.truhenPlaetze.length > 0) {
      const p = welt.truhenPlaetze[0].pos;
      f.truhen.push({ id: naechsteId++, pos: { x: p.x, y: p.y, z: p.z }, offen: false, inhalt: { typ: 'munition', anteil: 1 } });
    }
    ereignisse.sende(E.FUNDSTUECKE_VERTEILT, { truhen: f.truhen.length, pakete: f.pakete.length });
  }

  function schritt() {
    if (s.leben.tot) return;
    mitte.x = s.pos.x; mitte.y = s.pos.y; mitte.z = s.pos.z;

    for (const paket of f.pakete) {
      if (!paket.aktiv) {
        if (zustand.zeit >= paket.wiederAb) { paket.aktiv = true; paket.netz.visible = true; }
        continue;
      }
      if (abstand(mitte, paket.pos) > F.paket.radius) continue;
      if (paket.typ === 'heilung') {
        if (s.leben.wert >= s.leben.max) continue;
        schaden.heile(s, F.paket.heilung);
        ereignisse.sende(E.FUNDSTUECK_AUFGENOMMEN, { typ: 'heilung', menge: F.paket.heilung, pos: paket.pos });
      } else {
        ereignisse.sende(E.FUNDSTUECK_AUFGENOMMEN, { typ: 'munition', anteil: F.paket.munitionAnteil, pos: paket.pos });
      }
      paket.aktiv = false; paket.netz.visible = false; paket.wiederAb = zustand.zeit + F.paket.wiederkehr;
    }

    let nah = null, nahAbstand = F.truhe.hinweisRadius;
    for (const truhe of f.truhen) {
      if (truhe.offen) continue;
      const a = abstand(mitte, truhe.pos);
      if (a < nahAbstand) { nahAbstand = a; nah = truhe; }
    }
    f.truheNah = nah ? { id: nah.id, abstand: nahAbstand, pos: nah.pos } : null;
    if (nah && nahAbstand <= F.truhe.oeffnenRadius && eingabe.ebenGedrueckt('benutzen')) {
      nah.offen = true;
      f.truheNah = null;
      ereignisse.sende(E.TRUHE_GEOEFFNET, { id: nah.id, pos: nah.pos, inhalt: nah.inhalt });
      ereignisse.sende(E.FUNDSTUECK_AUFGENOMMEN, Object.assign({ pos: nah.pos, ausTruhe: true }, nah.inhalt));
    }
  }

  return { name: 'fundstuecke', starte, schritt, beende: raeumeAb };
}
