// ============================================================
// Hier werden Wochenplan und Links gepflegt.
// ============================================================
var LINKS = {
  zoomMorgen: 'https://us06web.zoom.us/j/88602557070?pwd=JJPc14c879mAXYdZXcTrdFxRRYodfH.1',   // Zoom-Link Stille Meditation (Mo, Di, Do, Fr 6:30)
  zoomAbend: 'https://us06web.zoom.us/j/87002107700?pwd=ACBs2lA3tLeGM5JorhGtc6KcObRjxr.1',    // Zoom-Link Abendmeditation (Mo, Do 21:30)
  zoomFeierabend: 'https://us06web.zoom.us/j/86070959914?pwd=b2kQ04Kmm5PlQ7db8yVDOStCTfWDps.1', // Feierabendmeditation (Mi 17:30)
  mitglied: '',     // Stripe-Zahlungslink Mitgliedschaft 9 €/Monat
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

  function zeichnen() {
    var ziel = document.getElementById('termine');
    var hinweis = document.getElementById('als-naechstes');
    if (!ziel) return;
    var naechster = naechsteTermine()[0];
    var tage = [1, 2, 3, 4, 5, 6, 0].filter(function (wt) { return (WOCHENPLAN[wt] || []).length; });
    var zeiten = [];
    tage.forEach(function (wt) { WOCHENPLAN[wt].forEach(function (s) {
      var k = s.von + '–' + s.bis; if (zeiten.indexOf(k) < 0) zeiten.push(k);
    }); });
    zeiten.sort(function (x, y) { return minuten(x.split('–')[0]) - minuten(y.split('–')[0]); });

    var tabelle = el('table', 'stundenplan');
    var kopf = el('tr'); kopf.appendChild(el('th', 'zeit', 'Uhrzeit'));
    tage.forEach(function (wt) {
      var th = el('th', '', TAGE[wt]);
      if (naechster && naechster.wt === wt && (naechster.tag === 'Heute')) th.className = 'heute';
      kopf.appendChild(th);
    });
    var thead = el('thead'); thead.appendChild(kopf); tabelle.appendChild(thead);
    var tbody = el('tbody');
    zeiten.forEach(function (z) {
      var tr = el('tr'); tr.appendChild(el('th', 'zeit', z));
      tage.forEach(function (wt) {
        var s = (WOCHENPLAN[wt] || []).filter(function (x) { return x.von + '–' + x.bis === z; })[0];
        var td = el('td');
        if (s) {
          var ist = naechster && naechster.wt === wt && naechster.von === s.von;
          if (ist) { td.className = 'vorne'; td.appendChild(el('span', 'marker', naechster.live ? 'Läuft gerade' : naechster.tag === 'Heute' ? 'Heute' : naechster.tag === 'Morgen' ? 'Morgen' : 'Als Nächstes')); }
          td.appendChild(el('span', 'einheit', s.titel));
          if (s.ort) td.appendChild(el('small', 'ort', s.ort));
          var a = el('a', '', 'Mitmachen →'); a.href = LINKS[s.link] || '#';
          if (LINKS[s.link]) { a.target = '_blank'; a.rel = 'noopener'; }
          td.appendChild(a);
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    tabelle.appendChild(tbody);
    var box = el('div', 'plan-box'); box.appendChild(tabelle);

    // Handy: Tage als Auswahl, darunter die Einheiten des gewählten Tages
    var mobil = el('div', 'plan-mobil');
    var reiter = el('div', 'tage-reiter'); reiter.setAttribute('role', 'tablist'); reiter.setAttribute('aria-label', 'Wochentag');
    var inhalt = el('div', 'tag-inhalt');
    var gewaehlt = (naechster && tage.indexOf(naechster.wt) >= 0) ? naechster.wt : tage[0];
    if (zeichnen.gewaehlt != null) gewaehlt = zeichnen.gewaehlt;
    function tagZeigen(wt) {
      zeichnen.gewaehlt = wt;
      reiter.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-selected', String(+b.dataset.wt === wt)); });
      inhalt.textContent = '';
      WOCHENPLAN[wt].forEach(function (s) {
        var ist = naechster && naechster.wt === wt && naechster.von === s.von;
        var k = el('div', 'einheit-karte' + (ist ? ' vorne' : ''));
        var z = el('div', 'kopfzeile'); z.appendChild(el('span', 'uhrzeit', s.von + '–' + s.bis));
        if (ist) z.appendChild(el('span', 'marker', naechster.live ? 'Läuft gerade' : naechster.tag === 'Heute' ? 'Heute' : naechster.tag === 'Morgen' ? 'Morgen' : 'Als Nächstes'));
        k.appendChild(z);
        k.appendChild(el('span', 'einheit', s.titel));
        if (s.ort) k.appendChild(el('small', 'ort', s.ort));
        var a = el('a', '', 'Mitmachen →'); a.href = LINKS[s.link] || '#';
        if (LINKS[s.link]) { a.target = '_blank'; a.rel = 'noopener'; }
        k.appendChild(a);
        inhalt.appendChild(k);
      });
    }
    tage.forEach(function (wt) {
      var b = el('button', '', TAGE[wt].slice(0, 2)); b.type = 'button'; b.dataset.wt = wt;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-label', TAGE[wt]);
      b.onclick = function () { tagZeigen(wt); };
      reiter.appendChild(b);
    });
    mobil.appendChild(reiter); mobil.appendChild(inhalt);
    tagZeigen(gewaehlt);

    ziel.textContent = '';
    ziel.appendChild(box);
    ziel.appendChild(mobil);
    if (hinweis && naechster) {
      hinweis.textContent = naechster.live ? 'Jetzt live: ' + naechster.titel : 'Als Nächstes: ' + naechster.tag + ', ' + naechster.von + ' Uhr';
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
