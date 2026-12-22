<?php
// Gibt offene Anträge (nur verschlüsselt) an das Abholprogramm und löscht sie nach der Übernahme.
declare(strict_types=1);
require __DIR__ . '/gemeinsam.php';
header('Content-Type: application/json');
header('Cache-Control: no-store');

$s = is_file(__DIR__ . '/schluessel.php') ? require __DIR__ . '/schluessel.php' : null;
// Zugang nur mit frischer Unterschrift (15 Minuten gültig) des privaten Schlüssels auf Peters Mac
$zeit = (string) ($_SERVER['HTTP_X_GUM_ZEIT'] ?? '');
$unterschrift = base64_decode((string) ($_SERVER['HTTP_X_GUM_UNTERSCHRIFT'] ?? ''), true);
$ids = $_POST['uebernommen'] ?? '';
$text = ($_SERVER['REQUEST_METHOD'] === 'POST' ? 'loeschen' : 'abholen') . "|$zeit|" . (is_string($ids) ? $ids : '');
if (!$s || !ist_https() || !is_string($ids) || !ctype_digit($zeit) || abs(time() - (int) $zeit) > 900 || !$unterschrift
    || openssl_verify($text, $unterschrift, $s['oeffentlich'], OPENSSL_ALGO_SHA256) !== 1) { http_response_code(404); echo '{}'; exit; }

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $weg = 0;
    foreach (explode(',', $ids) as $id) {
        if (preg_match('/^\d{8}-[0-9a-f]{12}$/D', $id) && @unlink(ablage() . "/$id.json")) $weg++;
    }
    echo json_encode(['geloescht' => $weg]);
    exit;
}
$liste = [];
foreach (glob(ablage() . '/*.json') ?: [] as $p) {
    $e = json_decode((string) file_get_contents($p), true);
    if (is_array($e)) $liste[] = $e;
}
echo json_encode(['antraege' => $liste]);
