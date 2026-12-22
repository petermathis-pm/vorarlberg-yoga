(function () {
  var ART = { 'Meditation': 'Meditation', 'Breathing / Pranayama': 'Atemübung', 'Chanting': 'Mantra' };
  function art(o) { return /mantra/i.test(o.titel) ? 'Mantra' : (ART[o.art] || 'Meditation'); }
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  var liste = document.getElementById('liste'), filter = document.getElementById('filter'), daten = [], aktiv = 'Alle', mitglied = false;
  function $(id) { return document.getElementById(id); }
  function zeigen() {
    liste.textContent = '';
    daten.filter(function (o) { return aktiv === 'Alle' || art(o) === aktiv; }).forEach(function (o) {
      var k = el('article', 'med');
      var img = el('img'); img.src = o.bild; img.alt = ''; img.loading = 'lazy'; k.appendChild(img);
      var i = el('div', 'inhalt');
      i.appendChild(el('h3', '', o.titel));
      i.appendChild(el('span', 'info', art(o) + ' · ' + Math.round(o.dauer_s / 60) + ' Min.' + (o.sprache === 'en' ? ' · Englisch' : '')));
      i.appendChild(el('p', '', o.kurz));
      if (o.mehr) {
        var d = el('details'); d.appendChild(el('summary', '', 'Mehr anzeigen'));
        var p = el('p', '', o.mehr); p.style.whiteSpace = 'pre-line'; d.appendChild(p); i.appendChild(d);
      }
      if (mitglied) {
        var a = el('audio'); a.controls = true; a.preload = 'none'; a.src = '/mediathek/audio.php?d=' + encodeURIComponent(o.slug); i.appendChild(a);
      } else {
        i.appendChild(el('span', 'schloss', 'Für Mitglieder'));
      }
      k.appendChild(i); liste.appendChild(k);
    });
  }
  function setzen(ja) {
    mitglied = ja; $('anmeldung').hidden = ja; $('status').hidden = !ja;
    if (daten.length) zeigen();
  }
  function zugang(felder) {
    return fetch('/mediathek/zugang.php', felder ? { method: 'POST', body: new URLSearchParams(felder) } : { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { setzen(d.mitglied); return d.mitglied; });
  }
  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    zugang({ code: $('code').value }).then(function (ja) {
      if (ja) $('code').value = '';
      else $('login-hinweis').textContent = 'Der Code stimmt nicht. Prüf die Eingabe oder schreib uns an verein@vorarlberg.yoga.';
    }).catch(function () { $('login-hinweis').textContent = 'Das hat gerade nicht geklappt. Versuch es bitte noch einmal.'; });
  });
  $('abmelden').addEventListener('click', function () { zugang({ abmelden: '1' }).catch(function () {}); });
  zugang().catch(function () { setzen(false); });

  fetch('/mediathek/meditationen.json').then(function (r) { return r.json(); }).then(function (d) {
    daten = d;
    ['Alle', 'Meditation', 'Atemübung', 'Mantra'].forEach(function (n) {
      var b = el('button', '', n); b.type = 'button'; b.setAttribute('aria-pressed', n === aktiv);
      b.onclick = function () { aktiv = n; filter.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); zeigen(); };
      filter.appendChild(b);
    });
    zeigen();
  });
})();
