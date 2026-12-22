<?php
// Nimmt den Mitgliedsantrag an und legt ihn verschlüsselt AUSSERHALB des Webordners ab.
// Entschlüsseln kann ihn nur der private Schlüssel auf Peters Mac.
declare(strict_types=1);
require __DIR__ . '/gemeinsam.php';

function fehler(int $code, array $meldungen): never {
    http_response_code($code);
    header('Content-Type: text/html; charset=utf-8');
    $punkte = '';
    foreach ($meldungen as $m) $punkte .= '<li>' . htmlspecialchars($m, ENT_QUOTES, 'UTF-8') . '</li>';
    echo '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
       . '<title>Antrag nicht abgeschickt – vorarlberg.yoga</title><meta name="robots" content="noindex"><link rel="stylesheet" href="/style.css?v=4"></head>'
       . '<body><main class="wrap"><div class="text"><h1>Dein Antrag wurde nicht abgeschickt</h1><ul>' . $punkte . '</ul>'
       . '<p>Geh im Browser einen Schritt zurück, dann sind deine Angaben meist noch da. Oder schreib uns an '
       . '<a href="mailto:verein@vorarlberg.yoga">verein@vorarlberg.yoga</a>.</p></div></main></body></html>';
    exit;
}

// Der Verwendungszweck steht hinter dem #, damit er nicht in den Protokollen des Servers landet
function danke(string $referenz = ''): never {
    header('Location: /mitglied-werden/danke/' . ($referenz !== '' ? '#' . $referenz : ''), true, 303);
    exit;
}

function feld(string $name, int $max, array &$fehler, string $bezeichnung): string {
    $wert = $_POST[$name] ?? '';
    if (!is_string($wert) || !mb_check_encoding($wert, 'UTF-8')) { $fehler[] = "$bezeichnung ist ungültig."; return ''; }
    $wert = trim((string) preg_replace('/[\p{C}\s]+/u', ' ', $wert));
    if (mb_strlen($wert) > $max) { $fehler[] = "$bezeichnung ist zu lang."; return ''; }
    return $wert;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { header('Location: /mitglied-werden/', true, 303); exit; }
if (!ist_https()) fehler(403, ['Das Formular funktioniert nur über eine sichere Verbindung (https).']);
if (($_POST['webseite'] ?? '') !== '') danke(); // Falle für Spam-Programme, Menschen sehen das Feld nicht

$f = [];
$person = $_POST['person'] ?? '';
if (!in_array($person, ['natürlich', 'juristisch'], true)) $f[] = 'Bitte wähle, für wen der Antrag ist.';
$a = [
    'person'       => $person,
    'organisation' => feld('organisation', 150, $f, 'Name der Organisation'),
    'vorname'      => feld('vorname', 80, $f, 'Vorname'),
    'nachname'     => feld('nachname', 80, $f, 'Nachname'),
    'email'        => feld('email', 200, $f, 'E-Mail-Adresse'),
    'telefon'      => feld('telefon', 40, $f, 'Telefon'),
    'strasse'      => feld('strasse', 150, $f, 'Straße'),
    'plz'          => feld('plz', 12, $f, 'PLZ'),
    'ort'          => feld('ort', 80, $f, 'Ort'),
];
if ($a['vorname'] === '' || $a['nachname'] === '') $f[] = 'Bitte gib Vor- und Nachname an.';
if ($person === 'juristisch' && $a['organisation'] === '') $f[] = 'Bitte gib den Namen der Organisation an.';
if ($person === 'natürlich') $a['organisation'] = '';
if (!filter_var($a['email'], FILTER_VALIDATE_EMAIL)) $f[] = 'Bitte prüfe deine E-Mail-Adresse.';
$zahlweise = $_POST['zahlweise'] ?? 'monatlich';
if (!in_array($zahlweise, ['monatlich', 'jährlich'], true)) $f[] = 'Bitte wähle, wie du zahlen möchtest.';
if (($_POST['antrag'] ?? '') !== 'ja') $f[] = 'Bitte bestätige, dass du die Mitgliedschaft beantragst.';
if ($f) fehler(422, $f);

$schluessel = is_file(__DIR__ . '/schluessel.php') ? require __DIR__ . '/schluessel.php' : null;
$spaeter = ['Das Formular ist gerade nicht erreichbar. Bitte versuch es später noch einmal.'];
$ordner = ablage();
if (!$schluessel || (!is_dir($ordner) && !@mkdir($ordner, 0700, true))) fehler(503, $spaeter);

// Schutz vor Massenanfragen: höchstens 30 Anträge pro Stunde und 500 nicht abgeholte
$alle = glob($ordner . '/*.json') ?: [];
$neu = array_filter($alle, fn($p) => (int) @filemtime($p) > time() - 3600);
if (count($alle) >= 500 || count($neu) >= 30) fehler(503, $spaeter);

$id = gmdate('Ymd') . '-' . bin2hex(random_bytes(6));
$referenz = 'GUM-';
for ($i = 0; $i < 6; $i++) $referenz .= '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[random_int(0, 31)]; // ohne 0, O, 1, I
$a += ['id' => $id, 'zahlungsart' => 'Überweisung', 'zahlweise' => $zahlweise, 'referenz' => $referenz, 'antrag_am' => (new DateTimeImmutable('now', new DateTimeZone('Europe/Vienna')))->format('Y-m-d')];

$k = random_bytes(32); $iv = random_bytes(12); $tag = ''; $kv = '';
$daten = openssl_encrypt(json_encode($a, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), 'aes-256-gcm', $k, OPENSSL_RAW_DATA, $iv, $tag, $id);
if ($daten === false || !openssl_public_encrypt($k, $kv, $schluessel['oeffentlich'], OPENSSL_PKCS1_OAEP_PADDING)) fehler(503, $spaeter);

$paket = json_encode(['id' => $id, 'k' => base64_encode($kv), 'iv' => base64_encode($iv), 'daten' => base64_encode($daten . $tag)]);
$tmp = "$ordner/$id.tmp";
umask(0077);
if (@file_put_contents($tmp, $paket) !== strlen($paket) || !@rename($tmp, "$ordner/$id.json")) { @unlink($tmp); fehler(503, $spaeter); }
danke($referenz . ($zahlweise === 'jährlich' ? ',jahr' : ''));
