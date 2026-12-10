// ============================================================
// Hier werden Wochenplan und Links gepflegt.
// ============================================================
var LINKS = {
  zoomMorgen: 'https://us06web.zoom.us/j/88602557070?pwd=JJPc14c879mAXYdZXcTrdFxRRYodfH.1',   // Zoom-Link Stille Meditation (Mo, Di, Do, Fr 6:30)
  zoomAbend: 'https://us06web.zoom.us/j/87002107700?pwd=ACBs2lA3tLeGM5JorhGtc6KcObRjxr.1',    // Zoom-Link Abendmeditation (Mo, Do 21:30)
  mitglied: '',     // Stripe-Zahlungslink Mitgliedschaft 9 €/Monat
  spende: ''        // Stripe-Zahlungslink Spende
};

// Tage: 1 = Montag … 5 = Freitag, 6 = Samstag, 0 = Sonntag
var MORGEN = { von: '6:30', bis: '7:00', titel: 'Stille Meditation', link: 'zoomMorgen' };
var ABEND  = { von: '21:30', bis: '22:00', titel: 'Abendmeditation', link: 'zoomAbend' };
var WOCHENPLAN = {
  1: [MORGEN, ABEND],
  2: [MORGEN],
  4: [MORGEN, ABEND],
  5: [MORGEN]
};
var ANZAHL = 6; // so viele Termine stehen in der Liste
// ============================================================

(function () {
  var TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MONATE = ['Jän.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];

  function minuten(t) { var p = t.split(':'); return +p[0] * 60 + +p[1]; }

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

  function naechsteTermine() {
    var n = jetztInWien(), liste = [];
    for (var i = 0; i < 14 && liste.length < ANZAHL; i++) {
      var d = new Date(Date.UTC(n.j, n.m - 1, n.t + i));
      var wt = d.getUTCDay();
      (WOCHENPLAN[wt] || []).forEach(function (s) {
        if (liste.length >= ANZAHL) return;
        if (i === 0 && n.min >= minuten(s.bis)) return;
        liste.push({
          tag: i === 0 ? 'Heute' : i === 1 ? 'Morgen' : TAGE[wt],
          datum: TAGE[wt].slice(0, 2) + ', ' + d.getUTCDate() + '. ' + MONATE[d.getUTCMonth()],
          zeit: s.von + '–' + s.bis, von: s.von, titel: s.titel,
          link: LINKS[s.link] || '#',
          live: i === 0 && n.min >= minuten(s.von)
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

  function zeichnen() {
    var ziel = document.getElementById('termine');
    var hinweis = document.getElementById('als-naechstes');
    if (!ziel) return;
    var liste = naechsteTermine();
    ziel.textContent = '';
    liste.forEach(function (r, k) {
      var zeile = el('div', 'termin' + (k === 0 ? ' vorne' : ''));
      var tag = el('div', 'tag');
      tag.appendChild(el('b', '', r.tag));
      tag.appendChild(el('small', '', r.datum));
      zeile.appendChild(tag);
      zeile.appendChild(el('span', 'zeit', r.zeit));
      var titel = el('div', 'titel', r.titel);
      if (r.live) titel.appendChild(el('span', 'marker', 'Läuft gerade'));
      else if (k === 0) titel.appendChild(el('span', 'marker', 'Als Nächstes'));
      zeile.appendChild(titel);
      var a = el('a', '', 'Mitmachen →');
      a.href = r.link;
      if (r.link !== '#') { a.target = '_blank'; a.rel = 'noopener'; }
      zeile.appendChild(a);
      ziel.appendChild(zeile);
    });
    if (hinweis && liste[0]) {
      hinweis.textContent = liste[0].live ? 'Jetzt live: ' + liste[0].titel : 'Als Nächstes: ' + liste[0].tag + ', ' + liste[0].von;
    }
  }

  function linksSetzen() {
    document.querySelectorAll('[data-link]').forEach(function (a) {
      var url = LINKS[a.getAttribute('data-link')];
      if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; }
    });
  }

  zeichnen();
  linksSetzen();
  setInterval(zeichnen, 30000);
})();
