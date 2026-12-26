// Speicherung: localStorage im Browser, Ersatz im Arbeitsspeicher fuer den Kopflos-Betrieb. Ohne three.
//
// Schluessel (alle mit dem Vorsatz "speedstrategy."):
//   einstellungen  S: oberflaeche   charakter  S: oberflaeche   profil  S: modi   geist  S: modi

const VORSATZ = 'speedstrategy.';

/**
 * @param {{ kopflos?: boolean, lager?: Storage|null }} [optionen] lager: eigenes Storage-Objekt (Tests)
 * @returns {{ lies(schluessel: string, standard?: any): any, schreibe(schluessel: string, wert: any): boolean,
 *             loesche(schluessel: string): void, dauerhaft: boolean }}
 */
export function erzeugeSpeicher(optionen = {}) {
  let lager = optionen.lager || null;
  if (!lager && !optionen.kopflos) {
    try {
      const l = globalThis.localStorage;
      const probe = VORSATZ + 'probe';
      l.setItem(probe, '1');
      l.removeItem(probe);
      lager = l;
    } catch { lager = null; }
  }
  const ersatz = new Map();

  /** Liest einen Wert (JSON). Fehlt er oder ist er kaputt, kommt standard zurueck. */
  function lies(schluessel, standard = null) {
    try {
      const roh = lager ? lager.getItem(VORSATZ + schluessel) : (ersatz.has(schluessel) ? ersatz.get(schluessel) : null);
      if (roh === null || roh === undefined) return standard;
      return JSON.parse(roh);
    } catch { return standard; }
  }

  /** Schreibt einen Wert als JSON. Gibt false zurueck, wenn das Speichern scheitert. */
  function schreibe(schluessel, wert) {
    try {
      const roh = JSON.stringify(wert);
      if (lager) lager.setItem(VORSATZ + schluessel, roh); else ersatz.set(schluessel, roh);
      return true;
    } catch { return false; }
  }

  function loesche(schluessel) {
    try { if (lager) lager.removeItem(VORSATZ + schluessel); else ersatz.delete(schluessel); } catch { /* egal */ }
  }

  return { lies, schreibe, loesche, dauerhaft: !!lager };
}
