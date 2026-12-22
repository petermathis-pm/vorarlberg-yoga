<?php
// Liefert ein Audio der Mediathek an angemeldete Mitglieder (mit Vorspulen über Range).
declare(strict_types=1);
require __DIR__ . '/zugang.php';

if (!ist_mitglied()) { http_response_code(403); header('Cache-Control: no-store'); exit; }
$d = $_GET['d'] ?? '';
if (!is_string($d) || !preg_match('/^[a-z0-9-]+$/', $d)) { http_response_code(404); exit; }
$datei = __DIR__ . '/audio/' . $d . '.mp3';
if (!is_file($datei)) { http_response_code(404); exit; }

$groesse = (int) filesize($datei);
$von = 0; $bis = $groesse - 1;
header('Accept-Ranges: bytes');
header('Cache-Control: private, no-store');
if (preg_match('/^bytes=(\d*)-(\d*)$/', $_SERVER['HTTP_RANGE'] ?? '', $r) && $r[1] . $r[2] !== '') {
    if ($r[1] === '') { $von = max(0, $groesse - (int) $r[2]); }
    else { $von = (int) $r[1]; if ($r[2] !== '') $bis = min($bis, (int) $r[2]); }
    if ($von > $bis) { http_response_code(416); header("Content-Range: bytes */$groesse"); exit; }
    http_response_code(206);
    header("Content-Range: bytes $von-$bis/$groesse");
}
header('Content-Type: audio/mpeg');
header('Content-Length: ' . ($bis - $von + 1));
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'HEAD') exit;
@set_time_limit(0);
while (ob_get_level()) ob_end_clean();
$f = fopen($datei, 'rb');
fseek($f, $von);
for ($rest = $bis - $von + 1; $rest > 0 && !feof($f) && !connection_aborted();) {
    $teil = fread($f, min(65536, $rest));
    if ($teil === false) break;
    $rest -= strlen($teil);
    echo $teil; flush();
}
