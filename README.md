# vorarlberg.yoga

Website des Vereins GUM – Verein zur Förderung von Gesundheit und mentaler Stärke.

- `site/` – die komplette Website, so wie sie auf dem Server liegt
- `site/termine.js` – **Wochenplan, Zoom-Links und Stripe-Links** (oben in der Datei)
- `site/kalender/` – holt die Termine aus dem öffentlichen Google Kalender (Kalender-ID in `einstellung.php`); ist er nicht erreichbar, gilt der Wochenplan aus `termine.js`
- `.github/workflows/deploy.yml` – jeder Push auf `main` lädt `site/` per FTPS zu All-Inkl hoch

Offen: Platzhalter in Impressum und Datenschutz, Zoom- und Stripe-Links, Fotos, Login für die Mediathek.
Solange das so ist, steht `noindex` in den Seiten (Suchmaschinen zeigen sie nicht an).
