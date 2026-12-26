// Laedt die Module einzeln nach. Laeuft im Browser und in Node.
// Faellt ein echtes Modul beim Laden aus (Syntaxfehler, fehlende Datei), springt sein Stummel aus src/stummel ein.
// So bleibt das Spiel startbar, waehrend acht Module gleichzeitig entstehen.

/** Alle Ordner mit index.js, die der Aufbau braucht. */
export const MODUL_NAMEN = Object.freeze(['welt', 'bewegung', 'waffen', 'figuren', 'gegner', 'fundstuecke', 'modi', 'effekte', 'ton', 'oberflaeche']);

/**
 * @param {{ nur?: string[]|null, ersatz?: boolean }} [optionen]
 *   nur: nur diese Module echt laden, alle anderen als Stummel (null = alle echt)
 *   ersatz: bei einem Ladefehler den Stummel nehmen (true) oder den Fehler werfen (false)
 * @returns {Promise<{ module: Record<string, object>, echt: string[], ausfaelle: Array<{ name: string, fehler: Error }> }>}
 */
export async function ladeModule(optionen = {}) {
  const nur = optionen.nur || null;
  const ersatz = optionen.ersatz !== false;
  if (nur) for (const name of nur) if (MODUL_NAMEN.indexOf(name) < 0) throw new Error('Unbekanntes Modul "' + name + '". Erlaubt: ' + MODUL_NAMEN.join(', '));
  const module = {};
  const echt = [];
  const ausfaelle = [];
  await Promise.all(MODUL_NAMEN.map(async (name) => {
    if (!nur || nur.indexOf(name) >= 0) {
      try {
        const m = await import('./' + name + '/index.js');
        if (name !== 'figuren' && typeof m.erzeuge !== 'function') throw new Error('src/' + name + '/index.js exportiert keine Funktion erzeuge');
        if (name === 'figuren' && typeof m.erzeugeFigur !== 'function') throw new Error('src/figuren/index.js exportiert keine Funktion erzeugeFigur');
        module[name] = m;
        echt.push(name);
        return;
      } catch (fehler) {
        if (!ersatz) throw fehler;
        ausfaelle.push({ name, fehler });
      }
    }
    module[name] = await import('./stummel/' + name + '/index.js');
  }));
  return { module, echt, ausfaelle };
}
