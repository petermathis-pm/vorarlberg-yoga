// ============================================================
// Die Termine kommen aus dem Google Kalender „vorarlberg.yoga“ (siehe kalender/termine.php).
// Wochenplan, Ausfälle und Sondertermine hier gelten nur, wenn der Kalender nicht erreichbar ist.
// ============================================================
var LINKS = {
  zoomMorgen: 'https://us06web.zoom.us/j/88602557070?pwd=JJPc14c879mAXYdZXcTrdFxRRYodfH.1',   // Zoom-Link Stille Meditation (Mo, Di, Do, Fr 6:30)
  zoomAbend: 'https://us06web.zoom.us/j/87002107700?pwd=ACBs2lA3tLeGM5JorhGtc6KcObRjxr.1',    // Zoom-Link Abendmeditation (Mo, Do 21:30)
  zoomFeierabend: 'https://us06web.zoom.us/j/86070959914?pwd=b2kQ04Kmm5PlQ7db8yVDOStCTfWDps.1', // Feierabendmeditation (Mi 17:30)
  mitglied: '',     // Stripe-Zahlungslink Mitgliedschaft (2,90 €/Monat oder 29 €/Jahr)
  spende: ''        // Stripe-Zahlungslink Spende
};

// Tage: 1 = Montag … 5 = Freitag, 6 = Samstag, 0 = Sonntag
var MORGEN = { von: '6:30', bis: '7:00', titel: 'Stille Meditation', link: 'zoomMorgen' };
var FEIERABEND = { von: '17:30', bis: '18:15', titel: 'Feierabendmeditation', link: 'zoomFeierabend', ort: 'Online und im Praxisraum Achmühle, Dornbirn' };
var ABEND  = { von: '21:30', bis: '22:00', titel: 'Abendmeditation', link: 'zoomAbend' };
var WOCHENPLAN = {
  1: [MORGEN, ABEND],
  2: [MORGEN],
  3: [FEIERABEND],
  4: [MORGEN, ABEND],
  5: [MORGEN]
};
// Ausfälle: in diesen Zeiträumen (jeweils von–bis, beide Tage inklusive) findet nichts statt
var AUSFALL = [
  ['2026-12-14', '2026-12-20']
];

// Sondertermine an einem bestimmten Datum (zusätzlich zum Wochenplan). bis darf leer bleiben.
var SONDERTERMINE = [
  { datum: '2026-12-24', von: '19:00', bis: '', titel: 'Stille Nacht Meditation und Satsang', link: 'zoomAbend' }
];
var WOCHEN = 12; // so viele Wochen ab der laufenden lassen sich durchblättern (Kalender: TAGE_VORAUS)
var ANZAHL = 6; // so viele Termine werden für „Als Nächstes“ berechnet
// ============================================================

(function () {
  var TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MONATE = ['Jän.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];

  function minuten(t) { var p = t.split(':'); return +p[0] * 60 + +p[1]; }
  function ende(s) {
    if (!s.bis) return minuten(s.von) + 60;
    return minuten(s.bis) + (minuten(s.bis) < minuten(s.von) ? 1440 : 0); // geht über Mitternacht
  }
  function zeitText(s) { return s.bis ? s.von + '–' + s.bis : s.von + ' Uhr'; }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function datumKurz(d) { return d.getUTCDate() + '. ' + MONATE[d.getUTCMonth()]; }

  function jetztInWien() {
    try {
      var p = {};
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
        .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
      return { j: +p.year, m: +p.month, t: +p.day, min: +p.hour * 60 + +p.minute };
    } catch (e) {
      var n = new Date();
      return { j: n.getFullYear(), m: n.getMonth() + 1, t: n.getDate(), min: n.getHours() * 60 + n.getMinutes() };
    }
  }

  var KALENDER = null; // Termine aus dem Google Kalender, sobald geladen

  function faelltAus(tag) {
    return AUSFALL.some(function (z) { return tag >= z[0] && tag <= z[1]; });
  }

  // Alle Einheiten an einem Datum (UTC-Date), nach Uhrzeit sortiert
  function einheitenAm(d) {
    var tag = iso(d);
    if (faelltAus(tag)) return [];
    var liste = KALENDER ? [] : (WOCHENPLAN[d.getUTCDay()] || []).slice();
    (KALENDER || SONDERTERMINE).forEach(function (s) { if (s.datum === tag) liste.push(s); });
    return liste.sort(function (a, b) { return minuten(a.von) - minuten(b.von); });
  }

  function naechsteTermine() {
    var n = jetztInWien(), liste = [];
    for (var i = 0; i < 60 && liste.length < ANZAHL; i++) {
      var d = new Date(Date.UTC(n.j, n.m - 1, n.t + i));
      var wt = d.getUTCDay();
      einheitenAm(d).forEach(function (s) {
        if (liste.length >= ANZAHL) return;
        if (i === 0 && n.min >= ende(s)) return;
        liste.push({
          tag: i === 0 ? 'Heute' : i === 1 ? 'Morgen' : TAGE[wt],
          datum: iso(d), d: d, von: s.von, titel: s.titel,
          live: i === 0 && n.min >= minuten(s.von), wt: wt
        });
      });
    }
    return liste;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function markerText(n) {
    return n.live ? 'Läuft gerade' : n.tag === 'Heute' ? 'Heute' : n.tag === 'Morgen' ? 'Morgen' : 'Als Nächstes';
  }

  function mitmachen(s) {
    var url = s.url || LINKS[s.link];
    var a = el('a', '', 'Mitmachen →'); a.href = url || '#';
    if (url) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }

  function plusTage(d, n) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n)); }
  function montagVon(d) { return plusTage(d, -((d.getUTCDay() + 6) % 7)); }

  // Knöpfe zum Blättern. Sie werden nur einmal angelegt, damit der Tastaturfokus beim Neuzeichnen bleibt.
  var gewaehlteWoche = null; // Montag als ISO-Datum, null = Woche mit der nächsten Einheit
  var blaettern = null;
  function blaetternZeichnen(ziel, montag, erste, letzte, start) {
    if (!blaettern) {
      var leiste = el('div', 'wochen');
      blaettern = { zurueck: el('button', '', '←'), text: el('p'), vor: el('button', '', '→') };
      blaettern.zurueck.type = blaettern.vor.type = 'button';
      blaettern.zurueck.setAttribute('aria-label', 'Vorige Woche');
      blaettern.vor.setAttribute('aria-label', 'Nächste Woche');
      blaettern.text.setAttribute('aria-live', 'polite');
      [blaettern.zurueck, blaettern.text, blaettern.vor].forEach(function (x) { leiste.appendChild(x); });
      ziel.parentNode.insertBefore(leiste, ziel);
    }
    function knopf(b, tage, aus) {
      b.setAttribute('aria-disabled', String(aus));
      b.onclick = aus ? null : function () {
        var w = iso(plusTage(montag, tage));
        gewaehlteWoche = w === iso(start) ? null : w;
        zeichnen();
      };
    }
    knopf(blaettern.zurueck, -7, montag <= erste);
    knopf(blaettern.vor, 7, montag >= letzte);
    var so = plusTage(montag, 6);
    var text = (montag.getUTCMonth() === so.getUTCMonth() ? montag.getUTCDate() + '.' : datumKurz(montag)) + ' – ' + datumKurz(so) + ' ' + so.getUTCFullYear();
    if (blaettern.text.textContent !== text) blaettern.text.textContent = text;
  }

  function zeichnen() {
    var ziel = document.getElementById('termine');
    var hinweis = document.getElementById('als-naechstes');
    if (!ziel) return;
    var n = jetztInWien();
    var naechster = naechsteTermine()[0];

    // Angezeigt wird die gewählte Woche (Mo–So), am Anfang die mit der nächsten Einheit
    var erste = montagVon(new Date(Date.UTC(n.j, n.m - 1, n.t)));
    var letzte = plusTage(erste, 7 * (WOCHEN - 1));
    var start = naechster ? montagVon(naechster.d) : erste;
    var montag = gewaehlteWoche ? new Date(gewaehlteWoche + 'T00:00:00Z') : start;
    if (montag < erste) { gewaehlteWoche = null; montag = start; }
    blaetternZeichnen(ziel, montag, erste, letzte, start);
    var tage = [];
    for (var i = 0; i < 7; i++) {
      var d = plusTage(montag, i);
      var e = einheitenAm(d);
      if (e.length) tage.push({ d: d, wt: d.getUTCDay(), key: iso(d), einheiten: e });
    }
    function istNaechster(t, s) { return naechster && naechster.datum === t.key && naechster.von === s.von && naechster.titel === s.titel; }

    var zeiten = [];
    tage.forEach(function (t) { t.einheiten.forEach(function (s) {
      var k = zeitText(s); if (zeiten.indexOf(k) < 0) zeiten.push(k);
    }); });
    zeiten.sort(function (x, y) { return minuten(x.split(/[–\s]/)[0]) - minuten(y.split(/[–\s]/)[0]); });

    var tabelle = el('table', 'stundenplan');
    var kopf = el('tr'); kopf.appendChild(el('th', 'zeit', 'Uhrzeit'));
    tage.forEach(function (t) {
      var th = el('th', '', TAGE[t.wt]);
      th.appendChild(el('small', 'datum', datumKurz(t.d)));
      if (naechster && naechster.datum === t.key && naechster.tag === 'Heute') th.className = 'heute';
      kopf.appendChild(th);
    });
    var thead = el('thead'); thead.appendChild(kopf); tabelle.appendChild(thead);
    var tbody = el('tbody');
    zeiten.forEach(function (z) {
      var tr = el('tr'); tr.appendChild(el('th', 'zeit', z));
      tage.forEach(function (t) {
        var td = el('td');
        t.einheiten.filter(function (x) { return zeitText(x) === z; }).forEach(function (s) {
          if (istNaechster(t, s)) { td.className = 'vorne'; td.appendChild(el('span', 'marker', markerText(naechster))); }
          td.appendChild(el('span', 'einheit', s.titel));
          if (s.ort) td.appendChild(el('small', 'ort', s.ort));
          if (s.url || s.link) td.appendChild(mitmachen(s));
        });
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    tabelle.appendChild(tbody);
    var box = el('div', 'plan-box'); box.appendChild(tabelle);

    // Handy: Tage als Auswahl, darunter die Einheiten des gewählten Tages
    var mobil = el('div', 'plan-mobil');
    var reiter = el('div', 'tage-reiter'); reiter.setAttribute('role', 'tablist'); reiter.setAttribute('aria-label', 'Wochentag');
    reiter.style.gridTemplateColumns = 'repeat(' + Math.max(tage.length, 1) + ',1fr)';
    var inhalt = el('div', 'tag-inhalt');
    var keys = tage.map(function (t) { return t.key; });
    var gewaehlt = (naechster && keys.indexOf(naechster.datum) >= 0) ? naechster.datum : keys[0];
    if (zeichnen.gewaehlt != null && keys.indexOf(zeichnen.gewaehlt) >= 0) gewaehlt = zeichnen.gewaehlt;
    function tagZeigen(key) {
      zeichnen.gewaehlt = key;
      reiter.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tag === key)); });
      inhalt.textContent = '';
      var t = tage[keys.indexOf(key)];
      if (!t) return;
      t.einheiten.forEach(function (s) {
        var ist = istNaechster(t, s);
        var k = el('div', 'einheit-karte' + (ist ? ' vorne' : ''));
        var z = el('div', 'kopfzeile'); z.appendChild(el('span', 'uhrzeit', zeitText(s)));
        if (ist) z.appendChild(el('span', 'marker', markerText(naechster)));
        k.appendChild(z);
        k.appendChild(el('span', 'einheit', s.titel));
        if (s.ort) k.appendChild(el('small', 'ort', s.ort));
        if (s.url || s.link) k.appendChild(mitmachen(s));
        inhalt.appendChild(k);
      });
    }
    tage.forEach(function (t) {
      var b = el('button', '', TAGE[t.wt].slice(0, 2)); b.type = 'button'; b.dataset.tag = t.key;
      b.appendChild(el('small', 'datum', t.d.getUTCDate() + '.'));
      b.setAttribute('role', 'tab'); b.setAttribute('aria-label', TAGE[t.wt] + ', ' + datumKurz(t.d));
      b.onclick = function () { tagZeigen(t.key); };
      reiter.appendChild(b);
    });
    mobil.appendChild(reiter); mobil.appendChild(inhalt);
    tagZeigen(gewaehlt);

    ziel.textContent = '';
    if (tage.length) {
      ziel.appendChild(box);
      ziel.appendChild(mobil);
    } else {
      ziel.appendChild(el('p', 'keine-termine', 'In dieser Woche finden keine Termine statt.'));
    }
    if (hinweis) {
      var text = '';
      var heute = iso(new Date(Date.UTC(n.j, n.m - 1, n.t)));
      var aus = AUSFALL.filter(function (z) { return heute >= z[0] && heute <= z[1]; })[0];
      if (aus) {
        var a = new Date(aus[0] + 'T00:00:00Z'), b2 = new Date(aus[1] + 'T00:00:00Z');
        text = 'Vom ' + a.getUTCDate() + '. bis ' + datumKurz(b2) + ' finden keine Termine statt. ';
      }
      if (naechster) {
        text += naechster.live ? 'Jetzt live: ' + naechster.titel
          : 'Als Nächstes: ' + (naechster.tag === 'Heute' || naechster.tag === 'Morgen' ? naechster.tag : naechster.tag + ', ' + datumKurz(naechster.d)) + ', ' + naechster.von + ' Uhr';
      }
      hinweis.textContent = text;
    }
  }

  function linksSetzen() {
    document.querySelectorAll('[data-link]').forEach(function (a) {
      var url = LINKS[a.getAttribute('data-link')];
      if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; }
    });
  }

  // Kalender laden. Dauert das zu lange oder geht es schief, erscheint der Wochenplan von oben.
  var gestartet = false;
  function starten() {
    zeichnen();
    if (!gestartet) { gestartet = true; setInterval(zeichnen, 30000); }
  }
  function kalenderLaden() {
    return fetch('/kalender/termine.php')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (k) {
        if (k && k.aktiv) { KALENDER = k.termine; AUSFALL = k.ausfall; }
      })
      .catch(function () {});
  }

  linksSetzen();
  if (window.fetch) {
    var frist = setTimeout(starten, 2500);
    kalenderLaden().then(function () { clearTimeout(frist); starten(); });
    setInterval(kalenderLaden, 600000);
  } else {
    starten();
  }
})();
