// Das Lager: die eine Stelle, über die das Spiel Dateien bekommt (Modelle, Texturen, Himmel, Bausatzteile).
// Geteilte Bibliothek wie der Kern: Module dürfen '../lager/index.js' einbinden, dazu gibt es ctx.lager.
//
// Regeln (ARCHITEKTUR.md, Regel 5 und Abschnitt 4.3):
//   1. Dateien kommen NUR über das Lager, und nur im Browser. In Node lädt das Lager nie: lager.bereit bleibt false,
//      hole() und klone() liefern null. Jedes Modul behält deshalb seine Quaderfassung und nimmt sie, wenn null kommt.
//   2. Jede Datei steht im Verzeichnis (verzeichnis_*.js) mit Lizenz und Quelle, ausführlich in assets/QUELLEN.md.
//   3. Was das Startpaket braucht (paket: 'start'), ist geladen, bevor das Menü erscheint. Module fragen synchron
//      mit hole() und klone() und warten nie.
//   4. Lagergut (Geometrien, Materialien, Texturen aus dem Lager) wird nie entsorgt und nie verändert. Wer ein eigenes
//      Material braucht, legt sich eines an oder zieht eine eigeneKopie(ding). Prüfen mit istLagergut(ding).
//   5. Jede Kopie aus klone(), die endgültig verschwindet, geht durch lager.gibFrei(kopie). Sonst bleibt je Figur
//      eine Knochentextur im Grafikspeicher liegen.
//
// Kurz:
//   import { lager, aufLambert, spare, erzeugeLichthoefe } from '../lager/index.js';
//   const figur = lager.klone('figur.stuermer');           // eigene Kopie mit eigenem Skelett, oder null
//   const asphalt = lager.textur('textur.asphalt_glatt');   // geteilte THREE.Texture, oder null
//   const stueck = lager.hole('waffe.gewehr');              // das Stück mit Vorlage, Fassungen, Eintrag, oder null

import { VERZEICHNIS, BAUSATZ_PAKETE, BAUSATZ_KATALOG, findeEintrag, startpaket, dateienVon, istBausatzKennung } from './verzeichnis.js';
import { gibFrei } from './hilfen.js';

export * from './hilfen.js';
export { VERZEICHNIS, BAUSATZ_PAKETE, BAUSATZ_KATALOG, findeEintrag, startpaket, dateienVon, istBausatzKennung };

/** true nur im Browser. In Node (auch in Tests, die einen Kontext mit Bild bauen) wird nie geladen. */
function kannLaden() {
  return typeof window !== 'undefined' && typeof document !== 'undefined' && typeof fetch === 'function' && typeof navigator !== 'undefined' && !!window.WebGLRenderingContext;
}

function erzeugeLager() {
  const stuecke = new Map();      // Kennung -> Stück
  const fehlend = new Set();      // Kennungen, deren Laden gescheitert ist (kein zweiter Versuch)
  const laufend = new Map();      // Kennung -> Zusage, solange geladen wird
  const meldungen = [];
  const hoerer = [];
  let ladewerk = null, werkZusage = null, renderer = null;

  function melde(text) {
    meldungen.push(text);
    for (const h of hoerer) { try { h(text); } catch { /* egal */ } }
  }

  async function holeLadewerk() {
    if (ladewerk) return ladewerk;
    if (!werkZusage) werkZusage = import('./laden.js').then((m) => m.erzeugeLadewerk({ anisotropie: lager.anisotropie }));
    ladewerk = await werkZusage;
    return ladewerk;
  }

  /** Lesbarer Grund aus allem, was ein Lader werfen kann (Fehler, Ereignis eines Bildes, Text). */
  function grundVon(f) {
    if (f && f.message) return f.message;
    if (f && typeof f === 'object' && f.type) return 'Datei fehlt oder ist nicht lesbar';
    return String(f);
  }

  /** Lädt die Farbtexturen eines Modells gleich in den Grafikspeicher, damit sein erster Auftritt nicht ruckelt. */
  function ladeTexturenHoch(stueck) {
    if (!renderer) return;
    const texturen = new Set(stueck.karten ? Object.values(stueck.karten) : (stueck.textur ? [stueck.textur] : []));
    if (stueck.objekt) {
      stueck.objekt.traverse((o) => {
        if (!o.isMesh) return;
        for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
          for (const karte of ['map', 'emissiveMap', 'alphaMap', 'normalMap']) if (m && m[karte] && m[karte].image) texturen.add(m[karte]);
        }
      });
    }
    for (const t of texturen) { try { renderer.initTexture(t); } catch { /* wird dann beim ersten Bild hochgeladen */ } }
  }

  function ladeEines(kennung) {
    if (stuecke.has(kennung) || fehlend.has(kennung)) return Promise.resolve(stuecke.get(kennung) || null);
    if (laufend.has(kennung)) return laufend.get(kennung);
    const zusage = (async () => {
      const eintrag = findeEintrag(kennung);
      try {
        if (!eintrag) throw new Error('steht nicht im Verzeichnis');
        const werk = await holeLadewerk();
        const stueck = await werk.ladeEintrag(eintrag);
        for (const h of stueck.hinweise) melde('Lager: ' + kennung + ': ' + h);
        ladeTexturenHoch(stueck);
        stuecke.set(kennung, stueck);
        return stueck;
      } catch (f) {
        fehlend.add(kennung);
        melde('Lager: "' + kennung + '" fehlt' + (eintrag && eintrag.datei ? ' (' + eintrag.datei + ')' : '') + ': ' + grundVon(f) + '. Das Spiel nimmt die Quaderfassung.');
        return null;
      } finally {
        laufend.delete(kennung);
      }
    })();
    laufend.set(kennung, zusage);
    return zusage;
  }

  const lager = {
    /** true, sobald das Startpaket geladen ist. In Node immer false. */
    bereit: false,
    /** Schärfe der Texturen bei flachem Blick. haupt.js begrenzt sie auf das, was die Grafikkarte kann. */
    anisotropie: 4,
    /** Alle Meldungen des Lagers als Texte (fehlende Dateien). Leer = alles da. */
    meldungen,

    /**
     * Das geladene Stück zu einer Kennung, oder null (nicht geladen, fehlt, Node).
     * Felder eines Stücks:
     *   kennung, art, eintrag   der Verzeichniseintrag (mit hoehe, laenge, muendung, griff, clips, zustaende ...)
     *   objekt      Vorlage als THREE.Object3D (Figur, Waffe, Requisit, Bausatzteil). NICHT in die Szene hängen und
     *               nicht verändern: dafür gibt es klone().
     *   textur      THREE.Texture (Himmel, bei Textursätzen die Farbkarte)
     *   karten      { farbe, normal?, rauheit? } bei Textursätzen und Abziehbildern (nur was unter lade steht)
     *   kante       [Breite, Höhe] einer Kachel in Metern
     *   clips       { name: THREE.AnimationClip } bei Figuren
     *   fassungen   { voll, <name>: { dreiecke, geometrien[] } } Sparfassungen
     *   skelett, knochen, wurzelKnochen, masse [x, y, z] in Metern, massstab, dreiecke
     */
    hole(kennung) { return stuecke.get(kennung) || null; },

    /**
     * Eigene Kopie eines Modells, zum Einhängen in die Szene. Geometrie und Material bleiben geteilt (Lagergut),
     * Figuren mit Skelett bekommen ihr eigenes Skelett. Liefert null, wenn das Stück nicht geladen ist.
     * @param {string} kennung
     * @param {string} [fassung] Name einer Sparfassung aus dem Verzeichnis ('fern', 'ichsicht', 'hand'), Vorgabe volle Fassung
     * @returns {THREE.Object3D|null}
     */
    klone(kennung, fassung) {
      const s = stuecke.get(kennung);
      if (!s || !s.objekt || !ladewerk) return null;
      const kopie = s.skelett ? ladewerk.kloneMitSkelett(s.objekt) : s.objekt.clone(true);
      if (fassung && fassung !== 'voll') lager.setzeFassung(kopie, fassung);
      return kopie;
    },

    /**
     * Schaltet eine Kopie auf eine andere Sparfassung um (tauscht nur die Geometrien, kostet nichts).
     * Fremde Netze, die später angehängt wurden (Waffe in der Hand), bleiben unberührt.
     * @returns {boolean} true, wenn es die Fassung gibt
     */
    setzeFassung(objekt, fassung = 'voll') {
      const kennung = objekt && objekt.userData ? objekt.userData.lager : null;
      const s = kennung ? stuecke.get(kennung) : null;
      const f = s ? s.fassungen[fassung] : null;
      if (!f) return false;
      objekt.traverse((o) => {
        if (o.isMesh && o.userData.lagerVon === kennung && f.geometrien[o.userData.lagerNetz]) o.geometry = f.geometrien[o.userData.lagerNetz];
      });
      return true;
    },

    /**
     * Gibt eine Kopie aus klone() endgültig frei: nimmt sie aus der Szene, gibt die Knochentextur ihres Skeletts
     * frei und entsorgt, was der Aufrufer selbst angehängt hat (Geometrien und Materialien ohne Lagerkennzeichen).
     * Lagergut bleibt unberührt. PFLICHT für jede Figur, die verschwindet (Tod, entferneAlle, beende): Ohne den
     * Aufruf bleibt je Kopie eine Textur im Grafikspeicher. Wer Kopien in einem Vorrat wiederverwendet, ruft das
     * erst, wenn der Vorrat aufgelöst wird.
     */
    gibFrei(objekt) { gibFrei(objekt); },

    /** Geteilte Textur: Himmel, oder eine Karte eines Textursatzes ('farbe', 'normal', 'rauheit'). Sonst null. */
    textur(kennung, karte = 'farbe') {
      const s = stuecke.get(kennung);
      if (!s) return null;
      if (s.karten) return s.karten[karte] || null;
      return karte === 'farbe' ? (s.textur || null) : null;
    },

    /**
     * Bewegung einer Figur als THREE.AnimationClip (geteilt, nicht verändern), oder null. Auch ein einzelner Clip
     * kann fehlen (seine Datei ist weg), während die Figur selbst da ist: immer auf null prüfen.
     */
    clip(kennung, name) {
      const s = stuecke.get(kennung);
      return s && s.clips[name] ? s.clips[name] : null;
    },

    /** Verzeichniseintrag zu einer Kennung (auch in Node), oder null. */
    eintrag(kennung) { return findeEintrag(kennung); },

    /**
     * Lädt Stücke. Nur im Browser, in Node kommt sofort { geladen: [], fehlend: [] } zurück.
     * Scheitert eine Datei, gibt es eine Meldung und hole() liefert für sie null. Die Zusage scheitert nie.
     * @param {'start'|string|string[]} [was] 'start' = Startpaket, sonst eine Kennung oder eine Liste von Kennungen (auch Bausatzteile)
     * @param {{ beiFortschritt?: (anteil: number, kennung: string, fertig: number, gesamt: number) => void }} [o]
     * @returns {Promise<{ geladen: string[], fehlend: string[] }>}
     */
    async lade(was = 'start', o = {}) {
      const ergebnis = { geladen: [], fehlend: [] };
      if (!kannLaden()) return ergebnis;
      const liste = [...new Set(was === 'start' ? startpaket() : (typeof was === 'string' ? [was] : (was || [])))];
      let fertig = 0;
      if (o.beiFortschritt) o.beiFortschritt(0, '', 0, liste.length);
      await Promise.all(liste.map(async (kennung) => {
        const stueck = await ladeEines(kennung);
        (stueck ? ergebnis.geladen : ergebnis.fehlend).push(kennung);
        fertig++;
        if (o.beiFortschritt) { try { o.beiFortschritt(fertig / liste.length, kennung, fertig, liste.length); } catch { /* egal */ } }
      }));
      if (was === 'start') lager.bereit = true;
      return ergebnis;
    },

    /** Nur haupt.js: Renderer anmelden, damit Texturen gleich hochgeladen und Shader vorgewärmt werden können. */
    setzeRenderer(r) {
      renderer = r || null;
      if (renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy) lager.anisotropie = Math.min(lager.anisotropie, renderer.capabilities.getMaxAnisotropy());
    },

    /**
     * Wärmt die Shader aller geladenen Modelle für das Licht der gegebenen Szene vor, damit der erste Gegner und
     * die erste Kiste nicht ruckeln. haupt.js ruft das nach jedem E.WELT_GELADEN.
     * @returns {number} Zahl der vorgewärmten Stücke
     */
    waermeVor(kamera, szene) {
      if (!renderer || !kamera || !szene) return 0;
      let n = 0;
      for (const s of stuecke.values()) {
        if (!s.objekt) continue;
        try { renderer.compile(s.objekt, kamera, szene); n++; } catch (f) { melde('Lager: Vorwärmen von "' + s.kennung + '" gescheitert: ' + ((f && f.message) || f)); }
      }
      return n;
    },

    /** Meldungen abonnieren. Bereits gesammelte Meldungen kommen sofort nach. */
    beiMeldung(fn) {
      hoerer.push(fn);
      for (const text of meldungen) { try { fn(text); } catch { /* egal */ } }
    },

    /** Überblick für Prüfskripte. */
    stand() {
      const liste = [];
      for (const s of stuecke.values()) {
        liste.push({
          kennung: s.kennung, art: s.art, dreiecke: s.dreiecke, knochen: s.knochen, masse: s.masse,
          clips: Object.keys(s.clips), fassungen: Object.fromEntries(Object.entries(s.fassungen).map(([n, f]) => [n, f.dreiecke])),
        });
      }
      return { bereit: lager.bereit, stuecke: liste, fehlend: [...fehlend], meldungen: meldungen.slice() };
    },
  };
  return lager;
}

/** Das eine Lager des Spiels. */
export const lager = erzeugeLager();
