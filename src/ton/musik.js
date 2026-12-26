// Erzeugte Musik: ein kleiner Schrittfolger auf der Uhr des AudioContext (vier Takte, Sechzehntel).
// Vier Schichten mit eigenem Regler: Bass, Schlagwerk, Flaeche, Melodie. Wie laut und wie schnell sie spielen,
// sagt die Musiklage (raum.js). Die Noten werden immer nur ein kurzes Stueck im Voraus eingeplant,
// deshalb folgt das Tempo dem Spiel ohne Sprung.

const VORAUS = 0.14;        // s, so weit im Voraus wird mindestens geplant
const VORAUS_MAX = 0.6;     // s, bei sehr niedriger Bildrate hoechstens so weit
const HZ = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Akkordfolgen in a-Moll (Grundton als MIDI-Nummer, dur: grosse Terz).
const FOLGE_NORMAL = [{ grund: 45, dur: false }, { grund: 41, dur: true }, { grund: 48, dur: true }, { grund: 43, dur: true }];
const FOLGE_BOSS = [{ grund: 45, dur: false }, { grund: 46, dur: true }, { grund: 45, dur: false }, { grund: 43, dur: true }];

// Muster ueber 16 Sechzehntel. Bass: Oktavversatz oder -1 fuer Pause.
const BASS_RUHIG = [0, -1, -1, -1, -1, -1, -1, -1, 0, -1, -1, -1, -1, -1, 0, -1];
const BASS_NORMAL = [0, -1, 0, -1, 0, -1, 0, -1, 0, -1, 0, -1, 0, -1, 12, -1];
const BASS_DICHT = [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 12, 0, 12];
// Arpeggio: Stufen des Akkords (0 Grundton, 1 Terz, 2 Quinte, 3 Oktave, 4 Terz darueber).
const ARP = [0, 2, 3, 1, 2, 3, 4, 3, 0, 2, 3, 1, 4, 3, 2, 3];
// Zwei Motive der Melodie: Paare aus Sechzehntel und Halbtonabstand zum Grundton a (pentatonisch).
const MOTIVE = [
  [[0, 12], [3, 15], [6, 19], [8, 17], [11, 15], [14, 12]],
  [[0, 19], [2, 17], [4, 15], [8, 12], [10, 15], [12, 17], [14, 22]],
];

/**
 * @param {AudioContext} ac
 * @param {AudioNode} ziel  Musikbus des Klangwerks
 * @param {AudioBuffer} rauschPuffer  geteiltes Rauschen
 */
export function erzeugeMusik(ac, ziel, rauschPuffer) {
  const regler = (wert) => { const g = ac.createGain(); g.gain.value = wert; g.connect(ziel); return g; };
  const schicht = { bass: regler(0), schlagwerk: regler(0), flaeche: regler(0), melodie: regler(0) };
  // Geteilte Filter je Schicht (spart Knoten je Note).
  const bassFilter = ac.createBiquadFilter(); bassFilter.type = 'lowpass'; bassFilter.frequency.value = 420; bassFilter.Q.value = 3;
  bassFilter.connect(schicht.bass);
  const flaechenFilter = ac.createBiquadFilter(); flaechenFilter.type = 'lowpass'; flaechenFilter.frequency.value = 900; flaechenFilter.Q.value = 0.7;
  flaechenFilter.connect(schicht.flaeche);
  const hutFilter = ac.createBiquadFilter(); hutFilter.type = 'highpass'; hutFilter.frequency.value = 7000; hutFilter.Q.value = 0.7;
  hutFilter.connect(schicht.schlagwerk);
  const trommelFilter = ac.createBiquadFilter(); trommelFilter.type = 'bandpass'; trommelFilter.frequency.value = 1700; trommelFilter.Q.value = 0.8;
  trommelFilter.connect(schicht.schlagwerk);
  const melodieFilter = ac.createBiquadFilter(); melodieFilter.type = 'lowpass'; melodieFilter.frequency.value = 3200; melodieFilter.Q.value = 1;
  melodieFilter.connect(schicht.melodie);

  let laeuft = false;
  let naechsteZeit = 0;        // Zeit des naechsten Sechzehntels auf der Uhr des AudioContext
  let schritt = 0;             // laufende Sechzehntel-Nummer
  let verstimmung = 0;         // Cent
  let noten = 0;               // zaehlt eingeplante Noten (Pruefung)
  const lage = { bpm: 104, staerke: 0, dichte: 0, bass: 0, schlagwerk: 0, flaeche: 0, melodie: 0, boss: false, ruhig: true, verstimmung: 0 };
  const zielLaut = { bass: 0, schlagwerk: 0, flaeche: 0, melodie: 0 };

  function note(knoten, art, hz, zeit, dauer, laut, anstieg) {
    const o = ac.createOscillator();
    o.type = art; o.frequency.value = hz; o.detune.value = verstimmung;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, zeit);
    g.gain.linearRampToValueAtTime(laut, zeit + anstieg);
    g.gain.exponentialRampToValueAtTime(0.0001, zeit + dauer);
    o.connect(g); g.connect(knoten);
    o.start(zeit); o.stop(zeit + dauer + 0.03);
    noten++;
  }

  function schlag(knoten, zeit, dauer, laut) {
    const q = ac.createBufferSource();
    q.buffer = rauschPuffer; q.loop = true;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, zeit);
    g.gain.linearRampToValueAtTime(laut, zeit + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, zeit + dauer);
    q.connect(g); g.connect(knoten);
    q.start(zeit, Math.random() * 1.5); q.stop(zeit + dauer + 0.03);
    noten++;
  }

  function pauke(zeit, laut) {
    const o = ac.createOscillator();
    o.type = 'sine'; o.detune.value = verstimmung;
    o.frequency.setValueAtTime(150, zeit);
    o.frequency.exponentialRampToValueAtTime(42, zeit + 0.12);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, zeit);
    g.gain.linearRampToValueAtTime(laut, zeit + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, zeit + 0.22);
    o.connect(g); g.connect(schicht.schlagwerk);
    o.start(zeit); o.stop(zeit + 0.26);
    noten++;
  }

  const stufe = (akkord, s) => {
    const terz = akkord.dur ? 4 : 3;
    return s === 0 ? 0 : (s === 1 ? terz : (s === 2 ? 7 : (s === 3 ? 12 : 12 + terz)));
  };

  /** Plant ein Sechzehntel ein. */
  function plane(nr, zeit, sechzehntel) {
    const s16 = nr % 16, takt = Math.floor(nr / 16) % 4, runde = Math.floor(nr / 64);
    const akkord = (lage.boss ? FOLGE_BOSS : FOLGE_NORMAL)[takt];
    const d = lage.dichte;

    // Flaeche: ein gehaltener Akkord je Takt.
    if (s16 === 0 && lage.flaeche > 0.02) {
      const lang = sechzehntel * 16;
      const terz = akkord.dur ? 4 : 3;
      note(flaechenFilter, 'sawtooth', HZ(akkord.grund + 12) * 1.003, zeit, lang * 1.05, 0.085, lang * 0.3);
      note(flaechenFilter, 'sawtooth', HZ(akkord.grund + 12 + terz) * 0.997, zeit, lang * 1.05, 0.07, lang * 0.3);
      note(flaechenFilter, 'sawtooth', HZ(akkord.grund + 19), zeit, lang * 1.05, 0.07, lang * 0.3);
      if (lage.boss) note(flaechenFilter, 'sawtooth', HZ(akkord.grund - 12), zeit, lang * 1.05, 0.11, lang * 0.2);
    }

    // Bass.
    if (lage.bass > 0.02) {
      const muster = lage.ruhig ? BASS_RUHIG : (d > 0.62 ? BASS_DICHT : BASS_NORMAL);
      const v = muster[s16];
      if (v >= 0) {
        const lang = sechzehntel * (lage.ruhig ? 6 : (d > 0.62 ? 0.9 : 1.7));
        note(bassFilter, 'sawtooth', HZ(akkord.grund - 12 + v), zeit, lang, 0.34, 0.005);
        note(bassFilter, 'square', HZ(akkord.grund - 24 + v), zeit, lang, 0.2, 0.005);
      }
    }

    // Schlagwerk.
    if (lage.schlagwerk > 0.02) {
      const vier = d > 0.68 || lage.boss;
      if (vier ? (s16 % 4 === 0) : (s16 === 0 || s16 === 8 || (d > 0.45 && s16 === 10))) pauke(zeit, 0.9);
      if (d > 0.22 && (s16 === 4 || s16 === 12)) { schlag(trommelFilter, zeit, 0.13, 0.55); note(schicht.schlagwerk, 'triangle', 190, zeit, 0.08, 0.2, 0.002); }
      const hutJedes = d > 0.6 ? 1 : 2;
      if (d > 0.12 && s16 % hutJedes === 0 && (hutJedes === 1 || s16 % 4 === 2)) schlag(hutFilter, zeit, 0.035, s16 % 4 === 2 ? 0.3 : 0.16);
      if (d > 0.8 && s16 === 14 && runde % 2 === 1) schlag(hutFilter, zeit, 0.2, 0.28);
    }

    // Melodie: erst ein Arpeggio, bei viel Tempo oder hoher Kombo ein Motiv darueber.
    if (lage.melodie > 0.03) {
      const jedes = lage.ruhig ? 4 : (lage.melodie > 0.45 ? 1 : 2);
      if (s16 % jedes === 0) {
        note(melodieFilter, 'square', HZ(akkord.grund + 24 + stufe(akkord, ARP[s16])), zeit, sechzehntel * (lage.ruhig ? 3 : 0.9), lage.ruhig ? 0.07 : 0.1, 0.004);
      }
      if (lage.melodie > 0.7 && !lage.ruhig) {
        const motiv = MOTIVE[(takt + runde) % MOTIVE.length];
        for (let i = 0; i < motiv.length; i++) {
          if (motiv[i][0] === s16) note(melodieFilter, 'triangle', HZ(57 + motiv[i][1]), zeit, sechzehntel * 2.6, 0.16, 0.008);
        }
      }
    }
  }

  return {
    schicht,
    lage,
    get laeuft() { return laeuft; },
    get noten() { return noten; },
    get schritt() { return schritt; },

    starte() {
      if (laeuft) return;
      laeuft = true;
      naechsteZeit = ac.currentTime + 0.06;
    },

    stoppe() {
      laeuft = false;
      const jetzt = ac.currentTime;
      for (const n of Object.keys(schicht)) { zielLaut[n] = 0; schicht[n].gain.setTargetAtTime(0, jetzt, 0.1); }
    },

    /**
     * Einmal je Bild: Regler nachfuehren und faellige Sechzehntel einplanen.
     * @param {object} neu  Musiklage aus musikLage(...)
     * @param {number} [dt] Dauer des letzten Bilds in s. Bei niedriger Bildrate wird weiter vorausgeplant, damit keine Luecken entstehen.
     */
    aktualisiere(neu, dt = 0) {
      lage.bpm = neu.bpm; lage.staerke = neu.staerke; lage.dichte = neu.dichte; lage.boss = neu.boss; lage.ruhig = neu.ruhig;
      lage.bass = neu.bass; lage.schlagwerk = neu.schlagwerk; lage.flaeche = neu.flaeche; lage.melodie = neu.melodie;
      lage.verstimmung = neu.verstimmung;
      verstimmung = neu.verstimmung;
      if (!laeuft) return 0;
      const jetzt = ac.currentTime;
      for (const n of Object.keys(schicht)) {
        if (Math.abs(lage[n] - zielLaut[n]) > 0.01) { zielLaut[n] = lage[n]; schicht[n].gain.setTargetAtTime(lage[n], jetzt, 0.25); }
      }
      bassFilter.frequency.setTargetAtTime(360 + 700 * lage.dichte, jetzt, 0.2);
      // Nach einer Unterbrechung (verdeckter Tab) nicht alles nachholen, sondern neu aufsetzen.
      if (naechsteZeit < jetzt - 0.25) naechsteZeit = jetzt + 0.05;
      const voraus = Math.min(VORAUS_MAX, Math.max(VORAUS, dt * 2.2 + 0.03));
      let geplant = 0;
      while (naechsteZeit < jetzt + voraus && geplant < 12) {
        const sechzehntel = 60 / Math.max(40, lage.bpm) / 4;
        plane(schritt, Math.max(naechsteZeit, jetzt + 0.005), sechzehntel);
        naechsteZeit += sechzehntel;
        schritt++;
        geplant++;
      }
      return geplant;
    },
  };
}
