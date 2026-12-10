(function () {
  var ART = { 'Meditation': 'Meditation', 'Breathing / Pranayama': 'Atemübung', 'Chanting': 'Mantra' };
  function art(o) { return /mantra/i.test(o.titel) ? 'Mantra' : (ART[o.art] || 'Meditation'); }
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  var liste = document.getElementById('liste'), filter = document.getElementById('filter'), daten = [], aktiv = 'Alle';
  function zeigen() {
    liste.textContent = '';
    daten.filter(function (o) { return aktiv === 'Alle' || art(o) === aktiv; }).forEach(function (o) {
      var k = el('article', 'med');
      var img = el('img'); img.src = o.bild; img.alt = ''; img.loading = 'lazy'; k.appendChild(img);
      var i = el('div', 'inhalt');
      i.appendChild(el('h3', '', o.titel));
      i.appendChild(el('span', 'info', art(o) + ' · ' + Math.round(o.dauer_s / 60) + ' Min.' + (o.sprache === 'en' ? ' · Englisch' : '')));
      i.appendChild(el('p', '', o.kurz));
      if (o.beschreibung && o.beschreibung !== o.kurz) {
        var d = el('details'); d.appendChild(el('summary', '', 'Mehr lesen'));
        var p = el('p', '', o.beschreibung); p.style.whiteSpace = 'pre-line'; d.appendChild(p); i.appendChild(d);
      }
      var a = el('audio'); a.controls = true; a.preload = 'none'; a.src = '/mediathek/audio/' + o.slug + '.mp3'; i.appendChild(a);
      k.appendChild(i); liste.appendChild(k);
    });
  }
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
