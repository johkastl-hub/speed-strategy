// Bildwackeln: ein Erschuetterungswert, der rasch abklingt, und kurze gerichtete Stoesse (Federn).
// Reine Zahlen, ohne three und ohne DOM. Das Ergebnis schreibt effekte in den lokalen Versatz der Kamera.

/**
 * @param {() => number} gibMax liefert den groessten Ausschlag in rad (effekte.wackelnMax), zur Laufzeit gelesen
 */
export function erzeugeWackeln(gibMax) {
  const w = {
    /** 0 bis 1, klingt von selbst ab */
    erschuetterung: 0,
    /** Mindestwert, solange etwas dauerhaft ruettelt (Schub des Jetpacks) */
    sockel: 0,
    /** Ergebnis: Drehung in rad und Versatz in m */
    nick: 0, gier: 0, rollen: 0, x: 0, y: 0,
    // Federn fuer gerichtete Stoesse
    stossNick: 0, stossNickTempo: 0, stossRollen: 0, stossRollenTempo: 0, stossY: 0, stossYTempo: 0,
    uhr: 0,

    /** Erschuetterung dazu (0 bis 1). */
    stosse(menge) {
      if (!(menge > 0)) return;
      w.erschuetterung = Math.min(1, w.erschuetterung + menge);
    },

    /** Kurzer gerichteter Ausschlag: nick und rollen in Anteilen des groessten Ausschlags, senke in m nach unten. */
    kick(nick, rollen, senke) {
      w.stossNickTempo += (nick || 0) * 30;
      w.stossRollenTempo += (rollen || 0) * 30;
      w.stossYTempo -= (senke || 0) * 30;
    },

    /** Schreibt um dt Sekunden fort und legt das Ergebnis in nick, gier, rollen, x, y ab. */
    fortschreiben(dt) {
      const max = gibMax();
      w.uhr += dt;
      w.erschuetterung = Math.max(0, w.erschuetterung - 1.7 * dt);
      const e = Math.max(w.erschuetterung, w.sockel);
      const staerke = e * e;
      const t = w.uhr;
      // Ueberlagerte Schwingungen statt Zufall: ruhig bei kleinem Wert, ruppig bei grossem, ohne Zittern je Bild.
      const a = Math.sin(t * 61.3) * 0.6 + Math.sin(t * 37.1 + 1.7) * 0.4;
      const b = Math.sin(t * 53.9 + 0.6) * 0.6 + Math.sin(t * 29.7 + 2.9) * 0.4;
      const c = Math.sin(t * 47.3 + 4.1) * 0.6 + Math.sin(t * 33.3 + 0.2) * 0.4;

      // Federn: kritisch gedaempft zurueck auf 0.
      const steif = 190, daempf = 26;
      const teil = Math.min(dt, 1 / 30);
      w.stossNickTempo += (-steif * w.stossNick - daempf * w.stossNickTempo) * teil;
      w.stossNick += w.stossNickTempo * teil;
      w.stossRollenTempo += (-steif * w.stossRollen - daempf * w.stossRollenTempo) * teil;
      w.stossRollen += w.stossRollenTempo * teil;
      w.stossYTempo += (-steif * w.stossY - daempf * w.stossYTempo) * teil;
      w.stossY += w.stossYTempo * teil;

      w.nick = begrenze(max * (a * staerke + w.stossNick), max);
      w.gier = begrenze(max * b * staerke * 0.8, max);
      w.rollen = begrenze(max * (c * staerke * 0.7 + w.stossRollen), max);
      w.x = begrenze(b * staerke * 0.012, 0.03);
      w.y = begrenze(a * staerke * 0.012 + w.stossY, 0.06);
      if (e < 0.0005 && Math.abs(w.stossNick) < 0.0005 && Math.abs(w.stossRollen) < 0.0005 && Math.abs(w.stossY) < 0.0003
        && Math.abs(w.stossNickTempo) < 0.002 && Math.abs(w.stossRollenTempo) < 0.002 && Math.abs(w.stossYTempo) < 0.002) {
        w.nick = 0; w.gier = 0; w.rollen = 0; w.x = 0; w.y = 0;
        w.stossNick = 0; w.stossRollen = 0; w.stossY = 0; w.stossNickTempo = 0; w.stossRollenTempo = 0; w.stossYTempo = 0;
      }
    },

    /** Alles sofort auf 0. */
    leere() {
      w.erschuetterung = 0; w.sockel = 0;
      w.nick = 0; w.gier = 0; w.rollen = 0; w.x = 0; w.y = 0;
      w.stossNick = 0; w.stossNickTempo = 0; w.stossRollen = 0; w.stossRollenTempo = 0; w.stossY = 0; w.stossYTempo = 0;
    },
  };
  return w;
}

function begrenze(wert, grenze) { return wert > grenze ? grenze : (wert < -grenze ? -grenze : wert); }
