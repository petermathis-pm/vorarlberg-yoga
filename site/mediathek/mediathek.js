import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getStorage, ref, getDownloadURL } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';

const app = initializeApp({
  apiKey: 'AIzaSyCzmVUKCqkxvdsNQAoTzDUAhIHgxWx7lXM',
  authDomain: 'vorarlberg-gum.firebaseapp.com',
  projectId: 'vorarlberg-gum',
  storageBucket: 'vorarlberg-gum.firebasestorage.app',
  messagingSenderId: '698721881368',
  appId: '1:698721881368:web:d5c253ba4f2a33c0eea26d'
});
const auth = getAuth(app);
const storage = getStorage(app);

const $ = (id) => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const ART = { 'Meditation': 'Meditation', 'Breathing / Pranayama': 'Atemübung', 'Chanting': 'Mantra' };
const art = (o) => /mantra/i.test(o.titel) ? 'Mantra' : (ART[o.art] || 'Meditation');

let daten = [], aktiv = 'Alle', mitglied = false;

function status(html) { const s = $('status'); s.hidden = !html; s.textContent = ''; if (html) s.append(...html); }

function zeigen() {
  const liste = $('liste'); liste.textContent = '';
  daten.filter((o) => aktiv === 'Alle' || art(o) === aktiv).forEach((o) => {
    const k = el('article', 'med');
    const img = el('img'); img.src = o.bild; img.alt = ''; img.loading = 'lazy'; k.append(img);
    const i = el('div', 'inhalt');
    i.append(el('h3', '', o.titel), el('span', 'info', art(o) + ' · ' + Math.round(o.dauer_s / 60) + ' Min.' + (o.sprache === 'en' ? ' · Englisch' : '')), el('p', '', o.kurz));
    if (o.beschreibung && o.beschreibung !== o.kurz) {
      const d = el('details'); d.append(el('summary', '', 'Mehr lesen'));
      const p = el('p', '', o.beschreibung); p.style.whiteSpace = 'pre-line'; d.append(p); i.append(d);
    }
    if (mitglied) {
      const a = el('audio'); a.controls = true; a.preload = 'none'; i.append(a);
      getDownloadURL(ref(storage, 'audio/' + o.slug + '.mp3')).then((u) => { a.src = u; }).catch(() => a.replaceWith(el('span', 'info', 'Audio gerade nicht verfügbar.')));
    } else {
      i.append(el('span', 'schloss', 'Für Mitglieder'));
    }
    k.append(i); liste.append(k);
  });
}

function filterBauen() {
  ['Alle', 'Meditation', 'Atemübung', 'Mantra'].forEach((n) => {
    const b = el('button', '', n); b.type = 'button'; b.setAttribute('aria-pressed', n === aktiv);
    b.onclick = () => { aktiv = n; $('filter').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); zeigen(); };
    $('filter').append(b);
  });
}

// Anmelde-Link aus der E-Mail verarbeiten
if (isSignInWithEmailLink(auth, location.href)) {
  let email = localStorage.getItem('vy-email');
  if (!email) email = prompt('Bitte bestätige deine E-Mail-Adresse');
  if (email) {
    signInWithEmailLink(auth, email, location.href)
      .then(() => { localStorage.removeItem('vy-email'); history.replaceState({}, '', '/mediathek/'); })
      .catch(() => status([el('span', '', 'Der Anmelde-Link ist abgelaufen oder wurde schon benutzt. Fordere bitte einen neuen an.')]));
  }
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('email').value.trim();
  try {
    await sendSignInLinkToEmail(auth, email, { url: location.origin + '/mediathek/', handleCodeInApp: true });
    localStorage.setItem('vy-email', email);
    $('login-hinweis').textContent = 'Fast geschafft: Wir haben dir einen Link an ' + email + ' geschickt. Schau auch im Spam-Ordner nach.';
  } catch (err) {
    $('login-hinweis').textContent = 'Das hat nicht geklappt. Prüf die Adresse und versuch es noch einmal.';
  }
});

onAuthStateChanged(auth, async (user) => {
  mitglied = false;
  if (!user) {
    $('anmeldung').hidden = false;
    status(null);
  } else {
    $('anmeldung').hidden = true;
    const t = await user.getIdTokenResult(true);
    mitglied = t.claims.stripeRole === 'mitglied';
    const abmelden = el('button', 'link', 'Abmelden'); abmelden.type = 'button'; abmelden.onclick = () => signOut(auth);
    if (mitglied) {
      status([el('span', '', 'Angemeldet als ' + user.email + ' · '), abmelden]);
    } else {
      const a = el('a', '', 'Jetzt Mitglied werden'); a.href = '/#mitglied';
      status([el('span', '', 'Angemeldet als ' + user.email + '. Für diese Adresse gibt es noch keine aktive Mitgliedschaft. '), a, el('span', '', ' · '), abmelden]);
    }
  }
  if (daten.length) zeigen();
});

fetch('/mediathek/meditationen.json').then((r) => r.json()).then((d) => {
  daten = d.map(({ quelle_mp3, audio, ...rest }) => rest);
  filterBauen(); zeigen();
});
