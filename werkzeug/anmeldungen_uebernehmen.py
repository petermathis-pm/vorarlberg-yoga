#!/usr/bin/env python3
"""Übernimmt Online-Anträge von vorarlberg.yoga in die lokale Mitgliederliste.

  schluessel   einmalig: Schlüssel erzeugen, schluessel.php für die Website ausgeben
  zugang       Eingang/abholen.curl schreiben (15 Minuten gültig)
  spalten      Zahlungsart, Zahlweise und Verwendungszweck in der Liste ergänzen, falls sie fehlen
  eintragen    Eingang/antraege.json entschlüsseln, eintragen, Eingang/loeschen.curl schreiben

Der Arbeitsbereich auf dem Mac hat kein Internet. Darum ruft Claude die Website mit
"curl -K abholen.curl" und "curl -K loeschen.curl" in der Cloud auf und bringt nur die
verschlüsselte Antwort zurück. Der private Schlüssel und lesbare Anträge bleiben auf dem Mac.
Liegt neben der Liste die Datei .vorgaben.json, werden deren Werte (Spalte: Wert) bei jedem neuen
Mitglied eingetragen und "Aufnahme am" auf den Antragstag gesetzt. Bei doppelter E-Mail bleibt der Antrag offen.
Gibt nur Nummern und Anzahlen aus, keine Namen.
"""
import argparse, base64, copy, datetime, json, os, re, shutil, sys, tempfile, time
from pathlib import Path
import openpyxl
from openpyxl.worksheet.datavalidation import DataValidation
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

URL = "https://vorarlberg.yoga/mitglied-werden/abholen.php"
LISTE = "Mitgliederliste GUM.xlsx"


def geheim(pfad, inhalt):
    with os.fdopen(os.open(pfad, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as f:
        f.write(inhalt)


def schluessel(ordner, ziel):
    k = ordner / ".schluessel"
    k.mkdir(mode=0o700)  # bricht ab, wenn es schon Schlüssel gibt
    priv = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    geheim(k / "privat.pem", priv.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                                serialization.NoEncryption()))
    pub = priv.public_key().public_bytes(serialization.Encoding.PEM,
                                         serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    Path(ziel).write_text("<?php\n// Nur der öffentliche Schlüssel, darf im Repository stehen.\nreturn [\n"
                          f"    'oeffentlich' => '{pub}',\n];\n")
    print("Schlüssel angelegt.")


def privat(ordner):
    return serialization.load_pem_private_key((ordner / ".schluessel/privat.pem").read_bytes(), None)


def curl_datei(ordner, url, ids=None):
    """Aufruf mit Unterschrift als curl-Datei ablegen."""
    zeit = str(int(time.time()))
    liste = ",".join(ids or [])
    text = f"{'abholen' if ids is None else 'loeschen'}|{zeit}|{liste}"
    u = base64.b64encode(privat(ordner).sign(text.encode(), padding.PKCS1v15(), hashes.SHA256())).decode()
    ein = ordner / "Eingang"; ein.mkdir(exist_ok=True)
    ziel = ein / ("abholen.curl" if ids is None else "loeschen.curl")
    ziel.write_text(f'url = "{url}"\nheader = "X-GUM-Zeit: {zeit}"\nheader = "X-GUM-Unterschrift: {u}"\n'
                    "silent\nshow-error\nfail\nmax-time = 60\n"
                    + (f'data = "uebernommen={liste}"\n' if ids is not None else ""))
    print("Geschrieben:", ziel.name)


def entschluesseln(priv, p):
    b = lambda n: base64.b64decode(p[n])
    k = priv.decrypt(b("k"), padding.OAEP(padding.MGF1(hashes.SHA1()), hashes.SHA1(), None))
    a = json.loads(AESGCM(k).decrypt(b("iv"), b("daten"), p["id"].encode()))
    if a["id"] != p["id"]:
        raise ValueError("Nummer passt nicht")
    return a


def spalten_ergaenzen(ws):
    """Neue Spalten rechts anhängen, damit die Formeln der Liste gleich bleiben."""
    neu = [n for n in ("Zahlungsart", "Zahlweise", "Verwendungszweck") if n not in [c.value for c in ws[4]]]
    tel = next(c.column for c in ws[4] if c.value == "Telefon")
    for n in neu:
        s = max(c.column for c in ws[4] if c.value) + 1
        for z in range(4, 505):
            ws.cell(z, s)._style = copy.copy(ws.cell(z, tel)._style)
        ws.cell(4, s).value = n
        b = openpyxl.utils.get_column_letter(s)
        ws.column_dimensions[b].width = 20
        ws.auto_filter.ref = f"A4:{b}504"
        auswahl = {"Zahlungsart": '"Überweisung,Karte"', "Zahlweise": '"monatlich,jährlich"'}.get(n)
        if auswahl:
            dv = DataValidation(type="list", formula1=auswahl, allow_blank=True)
            dv.add(f"{b}5:{b}504")
            ws.add_data_validation(dv)
    return neu


def pruefen_offen(ordner):
    if (ordner / ("~$" + LISTE)).exists():
        sys.exit("Die Mitgliederliste ist in Excel offen. Bitte schließen, dann noch einmal.")


def speichern(wb, pfad, pruefung):
    sich = pfad.parent / "Sicherung"; sich.mkdir(exist_ok=True)
    shutil.copy2(pfad, sich / f"Mitgliederliste GUM {datetime.datetime.now():%Y-%m-%d %H%M%S}.xlsx")
    with tempfile.TemporaryDirectory() as d:  # erst außerhalb speichern und prüfen
        tmp = Path(d) / "neu.xlsx"
        wb.save(tmp)
        if not pruefung(openpyxl.load_workbook(tmp)["Mitglieder"]):
            sys.exit("Prüfung nach dem Speichern fehlgeschlagen, Liste unverändert.")
        shutil.copyfile(tmp, pfad)


def spalten(ordner):
    pruefen_offen(ordner)
    wb = openpyxl.load_workbook(ordner / LISTE)
    neu = spalten_ergaenzen(wb["Mitglieder"])
    if neu:
        speichern(wb, ordner / LISTE, lambda ws: all(n in [c.value for c in ws[4]] for n in neu))
    print("Ergänzt:", ", ".join(neu) or "nichts, schon vorhanden")


def eintragen(pfad, antraege):
    wb = openpyxl.load_workbook(pfad)
    ws = wb["Mitglieder"]
    spalten_ergaenzen(ws)
    sp = {c.value: c.column for c in ws[4] if c.value}
    eingabe = [sp[n] for n in list(sp)[:list(sp).index("Endet am")]]
    zeilen = range(5, 505)
    w = lambda z, n: ws.cell(z, sp[n]).value
    alle_anm = " ".join(str(w(z, "Anmerkung") or "") for z in zeilen)
    nummern = [int(m[1]) for b in ("Mitglieder", "Beiträge", "Verlauf") for r in wb[b].iter_rows(min_row=5, max_col=2)
               for c in r if (m := re.fullmatch(r"M(\d+)", str(c.value or "")))]
    naechste = max(nummern, default=0) + 1
    frei = [z for z in zeilen if all(ws.cell(z, s).value in (None, "") for s in eingabe)
            and not w(z, "Anmerkung")]
    neu, doppelt = [], []
    v = pfad.parent / ".vorgaben.json"
    vorgaben = json.loads(v.read_text()) if v.exists() else {}
    for a in antraege:
        if a["id"] in alle_anm:
            continue  # schon eingetragen, nur das Löschen am Server fehlte
        if not frei:
            sys.exit("Die Mitgliederliste ist voll, nichts geändert.")
        z = frei.pop(0)
        gleich = [w(x, "Mitglieds-Nr.") for x in zeilen if str(w(x, "E-Mail") or "").strip().lower() == a["email"].lower()]
        nr = f"M{naechste:03d}"; naechste += 1
        anm = f"Online-Antrag {a['id']}"
        if a["person"] == "juristisch":
            anm += f"; Ansprechperson: {a['vorname']} {a['nachname']}"
        if gleich:
            anm += "; E-Mail gibt es schon bei " + ", ".join(str(g) for g in gleich); doppelt.append(nr)
        org = a["person"] == "juristisch"
        werte = {"Mitglieds-Nr.": nr, "Mitgliedsart": "außerordentlich", "Person": a["person"],
                 "Nachname / Organisation": a["organisation"] if org else a["nachname"],
                 "Vorname": "" if org else a["vorname"], "E-Mail": a["email"], "Telefon": a["telefon"],
                 "Straße": a["strasse"], "PLZ": a["plz"], "Ort": a["ort"], "Anmerkung": anm,
                 "Zahlungsart": a.get("zahlungsart", ""), "Zahlweise": a.get("zahlweise", ""),
                 "Verwendungszweck": a.get("referenz", "")}
        for n, v in werte.items():
            if v:
                c = ws.cell(z, sp[n]); c.value = v
                c.data_type = "s"  # Text aus dem Internet nie als Formel speichern
                if str(v)[0] in "=+-@":
                    c.quotePrefix = True
        tag = datetime.date.fromisoformat(a["antrag_am"])
        ws.cell(z, sp["Antrag am"]).value = tag
        if vorgaben and not gleich:
            ws.cell(z, sp["Aufnahme am"]).value = tag
            for n, v in vorgaben.items():
                ws.cell(z, sp[n]).value = v
        neu.append(nr)
    if neu:
        speichern(wb, pfad, lambda w2: all(
            any(a["id"] in str(r[0].value or "") for r in w2.iter_rows(min_row=5, min_col=sp["Anmerkung"], max_col=sp["Anmerkung"]))
            for a in antraege))
    return neu, doppelt


def uebernehmen(ordner, url):
    pfad = ordner / LISTE
    pruefen_offen(ordner)
    priv = privat(ordner)
    gut, defekt = [], 0
    for p in json.loads((ordner / "Eingang/antraege.json").read_text())["antraege"]:
        try:
            gut.append(entschluesseln(priv, p))
        except Exception:
            defekt += 1
    neu, doppelt = eintragen(pfad, gut) if gut else ([], [])
    if gut:
        curl_datei(ordner, url, [a["id"] for a in gut])
    print(f"Neue Anträge: {len(neu)}" + (f" ({', '.join(neu)})" if neu else ""))
    if doppelt:
        print("E-Mail schon in der Liste, bitte prüfen:", ", ".join(doppelt))
    if defekt:
        print("Nicht lesbar, am Server belassen:", defekt)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("befehl", choices=["schluessel", "zugang", "spalten", "eintragen"])
    ap.add_argument("ordner", type=Path, help="Ordner mit der Mitgliederliste")
    ap.add_argument("--ziel", default="schluessel.php")
    ap.add_argument("--url", default=URL)
    o = ap.parse_args()
    if o.befehl == "schluessel":
        schluessel(o.ordner, o.ziel)
    elif o.befehl == "zugang":
        curl_datei(o.ordner, o.url)
    elif o.befehl == "spalten":
        spalten(o.ordner)
    else:
        uebernehmen(o.ordner, o.url)
