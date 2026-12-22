<?php
// Mitgliederzugang zur Mediathek: ein gemeinsamer Code für alle Mitglieder.
// GET = angemeldet? · POST code=… = anmelden · POST abmelden=1 = abmelden
declare(strict_types=1);

const COOKIE = 'gum_mediathek';
const DAUER = 31536000; // ein Jahr

function code_hash(): string { return (string) (require __DIR__ . '/code.php')['hash']; }

// Zufälliger Schlüssel neben dem Webordner, nicht im Repository und über das Internet nicht aufrufbar
function schluessel(): string {
    $ordner = dirname(__DIR__, 2) . '/gum-mediathek';
    $datei = $ordner . '/schluessel';
    if (!is_file($datei)) {
        if (!is_dir($ordner)) @mkdir($ordner, 0700, true);
        $f = @fopen($datei, 'x');
        if ($f) { fwrite($f, bin2hex(random_bytes(32))); fclose($f); @chmod($datei, 0600); }
    }
    $k = (string) @file_get_contents($datei);
    if (strlen($k) !== 64) { http_response_code(503); exit; }
    return $k;
}

// Der Hash des Codes steckt in der Unterschrift: Neuer Code = alle müssen sich neu anmelden
function unterschrift(int $bis): string { return hash_hmac('sha256', $bis . '|' . code_hash(), schluessel()); }

function ist_mitglied(): bool {
    $c = $_COOKIE[COOKIE] ?? '';
    if (!is_string($c) || !preg_match('/^(\d{10})\.([0-9a-f]{64})$/', $c, $t)) return false;
    return (int) $t[1] > time() && hash_equals(unterschrift((int) $t[1]), $t[2]);
}

function cookie(string $wert, int $bis): void {
    setcookie(COOKIE, $wert, ['expires' => $bis, 'path' => '/mediathek/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') !== __FILE__) return; // von audio.php eingebunden

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$ok = false;
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    if (isset($_POST['abmelden'])) {
        cookie('', 1);
    } else {
        $code = $_POST['code'] ?? '';
        $code = is_string($code) ? strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', substr($code, 0, 100))) : '';
        if ($ok = $code !== '' && password_verify($code, code_hash())) {
            $bis = time() + DAUER;
            cookie($bis . '.' . unterschrift($bis), $bis);
        }
    }
} else {
    $ok = ist_mitglied();
}
echo json_encode(['mitglied' => $ok]);
