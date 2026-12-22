#!/usr/bin/env python3
"""Übernimmt Online-Anträge von vorarlberg.yoga in die lokale Mitgliederliste.

  schluessel   einmalig: Schlüssel erzeugen, schluessel.php für die Website ausgeben
  abholen      Anträge holen, eintragen und danach vom Server löschen

Gibt nur Nummern und Anzahlen aus, keine Namen.
"""
import argparse, base64, datetime, hashlib, json, os, re, secrets, shutil, subprocess, sys, tempfile
from pathlib import Path
import openpyxl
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
    kennung = secrets.token_hex(32)
    geheim(k / "kennung", kennung.encode())
    pub = priv.public_key().public_bytes(serialization.Encoding.PEM,
                                         serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    Path(ziel).write_text("<?php\n// Nur öffentlicher Schlüssel und Prüfsumme, darf im Repository stehen.\nreturn [\n"
                          f"    'oeffentlich' => '{pub}',\n"
                          f"    'kennung_sha256' => '{hashlib.sha256(kennung.encode()).hexdigest()}',\n];\n")
    print("Schlüssel angelegt.")


def anfrage(url, kennung, uebernommen=None):
    with tempfile.NamedTemporaryFile("w") as kopf:  # Kennung nicht in der Prozessliste zeigen
        kopf.write(f"X-GUM-Kennung: {kennung}\n"); kopf.flush()
        cmd = ["curl", "-fsS", "-m", "60", "-H", "@" + kopf.name]
        if uebernommen is not None:
            cmd += ["--data-urlencode", "uebernommen=" + ",".join(uebernommen)]
        r = subprocess.run(cmd + [url], capture_output=True, text=True)
    if r.returncode:
        sys.exit("Website nicht erreichbar oder Kennung falsch: " + r.stderr.strip())
    return json.loads(r.stdout)


def entschluesseln(priv, p):
    b = lambda n: base64.b64decode(p[n])
    k = priv.decrypt(b("k"), padding.OAEP(padding.MGF1(hashes.SHA1()), hashes.SHA1(), None))
    a = json.loads(AESGCM(k).decrypt(b("iv"), b("daten"), p["id"].encode()))
    if a["id"] != p["id"]:
        raise ValueError("Nummer passt nicht")
    return a


def eintragen(pfad, antraege):
    wb = openpyxl.load_workbook(pfad)
    ws = wb["Mitglieder"]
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
                 "Straße": a["strasse"], "PLZ": a["plz"], "Ort": a["ort"], "Anmerkung": anm}
        for n, v in werte.items():
            if v:
                c = ws.cell(z, sp[n]); c.value = v
                c.data_type = "s"  # Text aus dem Internet nie als Formel speichern
                if str(v)[0] in "=+-@":
                    c.quotePrefix = True
        ws.cell(z, sp["Antrag am"]).value = datetime.date.fromisoformat(a["antrag_am"])
        neu.append(nr)
    if neu:
        sich = pfad.parent / "Sicherung"; sich.mkdir(exist_ok=True)
        shutil.copy2(pfad, sich / f"Mitgliederliste GUM {datetime.datetime.now():%Y-%m-%d %H%M%S}.xlsx")
        tmp = pfad.with_name(".neu-" + pfad.name)
        wb.save(tmp)
        anm = {str(r[0].value or "") for r in openpyxl.load_workbook(tmp)["Mitglieder"].iter_rows(
            min_row=5, min_col=sp["Anmerkung"], max_col=sp["Anmerkung"])}
        if not all(a["id"] in alle_anm or any(a["id"] in x for x in anm) for a in antraege):
            tmp.unlink(); sys.exit("Prüfung nach dem Speichern fehlgeschlagen, Liste unverändert.")
        os.replace(tmp, pfad)
    return neu, doppelt


def abholen(ordner, url):
    pfad = ordner / LISTE
    if (ordner / ("~$" + LISTE)).exists():
        sys.exit("Die Mitgliederliste ist in Excel offen. Bitte schließen, dann noch einmal.")
    kennung = (ordner / ".schluessel/kennung").read_text()
    priv = serialization.load_pem_private_key((ordner / ".schluessel/privat.pem").read_bytes(), None)
    gut, defekt = [], 0
    for p in anfrage(url, kennung)["antraege"]:
        try:
            gut.append(entschluesseln(priv, p))
        except Exception:
            defekt += 1
    neu, doppelt = eintragen(pfad, gut) if gut else ([], [])
    if gut:
        anfrage(url, kennung, [a["id"] for a in gut])
    print(f"Neue Anträge: {len(neu)}" + (f" ({', '.join(neu)})" if neu else ""))
    if doppelt:
        print("E-Mail schon in der Liste, bitte prüfen:", ", ".join(doppelt))
    if defekt:
        print("Nicht lesbar, am Server belassen:", defekt)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("befehl", choices=["schluessel", "abholen"])
    ap.add_argument("ordner", type=Path, help="Ordner mit der Mitgliederliste")
    ap.add_argument("--ziel", default="schluessel.php")
    ap.add_argument("--url", default=URL)
    o = ap.parse_args()
    schluessel(o.ordner, o.ziel) if o.befehl == "schluessel" else abholen(o.ordner, o.url)
