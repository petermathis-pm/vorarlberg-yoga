<?php
// Holt den öffentlichen Google Kalender und gibt die Termine der nächsten Wochen als JSON aus.
// Der Server fragt Google ab, die Besucher der Seite haben keinen Kontakt zu Google.
// Ausgegeben werden nur Titel, Zeit, Ort und Zoom-Link, nie die ganze Beschreibung.
declare(strict_types=1);
require __DIR__ . '/ICal/Event.php';
require __DIR__ . '/ICal/ICal.php';

const ZEITZONE = 'Europe/Vienna';
const TAGE_VORAUS = 84; // 12 Wochen, passend zu WOCHEN in termine.js
const FRISCH_S = 300;      // so lange gilt der Zwischenspeicher
const ABSAGE = '/ausfall|fällt aus|entfällt|abgesagt|keine termine/iu';

function ausgeben(array $daten): never {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: public, max-age=60');
    header('X-Robots-Tag: noindex');
    echo json_encode($daten, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function laden(string $adresse): ?string {
    $c = curl_init($adresse);
    curl_setopt_array($c, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_TIMEOUT => 8,
    ]);
    $text = curl_exec($c);
    $ok = is_string($text) && curl_getinfo($c, CURLINFO_RESPONSE_CODE) === 200
        && str_starts_with($text, 'BEGIN:VCALENDAR') && str_contains($text, 'END:VCALENDAR');
    return $ok ? $text : null;
}

// Google liefert Beschreibungen teils als HTML
function zoom_link(string $text): string {
    $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    return preg_match('~https://(?:[a-z0-9-]+\.)*zoom\.us/j/[^\s"\'<>]+~i', $text, $t) ? $t[0] : '';
}

function auswerten(string $ics, DateTimeImmutable $von, DateTimeImmutable $bis): array {
    $wien = new DateTimeZone(ZEITZONE);
    $ical = new ICal\ICal(false, ['defaultTimeZone' => ZEITZONE, 'filterDaysBefore' => $von->modify('-60 days'), 'filterDaysAfter' => $bis]);
    $ical->initString($ics);
    $termine = $ausfall = [];
    foreach ($ical->events() as $e) {
        if (strtoupper((string) $e->status) === 'CANCELLED') continue;
        $titel = trim((string) $e->summary);
        if ($titel === '') continue;
        $absage = preg_match(ABSAGE, $titel) === 1;

        // Ganztägig: nur als Ausfall von Bedeutung (Enddatum ist bei Google der Tag danach)
        if (strlen((string) $e->dtstart) === 8) {
            if (!$absage) continue;
            $a = new DateTimeImmutable($e->dtstart, $wien);
            $z = $e->dtend ? (new DateTimeImmutable($e->dtend, $wien))->modify('-1 day') : $a;
            if ($z < $a) $z = $a;
            if ($z >= $von && $a < $bis) $ausfall[] = [$a->format('Y-m-d'), $z->format('Y-m-d')];
            continue;
        }
        if ($absage) continue;

        $a = (new DateTimeImmutable('@' . $e->dtstart_array[2]))->setTimezone($wien);
        if ($a < $von || $a >= $bis) continue;
        $z = isset($e->dtend_array[2]) ? (new DateTimeImmutable('@' . $e->dtend_array[2]))->setTimezone($wien) : $a;
        $ort = trim((string) $e->location);
        $termine[] = [
            'datum' => $a->format('Y-m-d'),
            'von' => $a->format('G:i'),
            'bis' => $z > $a ? $z->format('G:i') : '',
            'titel' => $titel,
            'ort' => preg_match('~https?://~i', $ort) ? '' : $ort,
            'url' => zoom_link($ort . ' ' . $e->description),
        ];
    }
    usort($termine, fn($x, $y) => [$x['datum'], strlen($x['von']), $x['von']] <=> [$y['datum'], strlen($y['von']), $y['von']]);
    return ['aktiv' => true, 'termine' => $termine, 'ausfall' => $ausfall];
}

$id = (string) (require __DIR__ . '/einstellung.php')['kalender_id'];
if ($id === '') ausgeben(['aktiv' => false]);
$adresse = 'https://calendar.google.com/calendar/ical/' . rawurlencode($id) . '/public/basic.ics';

// Zwischenspeicher neben dem Webordner. Fällt Google aus, gilt der letzte gute Stand weiter.
$ordner = dirname(__DIR__, 2) . '/gum-kalender';
if (!is_dir($ordner)) @mkdir($ordner, 0700, true);
if (!is_writable($ordner)) $ordner = sys_get_temp_dir();
$datei = $ordner . '/' . sha1($id) . '.ics';

$alt = is_file($datei) ? (string) file_get_contents($datei) : '';
if ($alt === '' || time() - filemtime($datei) >= FRISCH_S) {
    if ($alt !== '') @touch($datei); // weitere Aufrufe warten nicht auf dieselbe Abfrage
    $neu = laden($adresse);
    if ($neu !== null) {
        $tmp = $datei . '.' . bin2hex(random_bytes(4));
        if (file_put_contents($tmp, $neu) === strlen($neu)) rename($tmp, $datei); else @unlink($tmp);
        $alt = $neu;
    }
}
if ($alt === '') { http_response_code(503); ausgeben(['aktiv' => false]); }

// Ein völlig leerer Kalender ist noch nicht eingerichtet: dann gilt der feste Wochenplan
if (!str_contains($alt, 'BEGIN:VEVENT')) ausgeben(['aktiv' => false, 'grund' => 'leer']);

try {
    $montag = new DateTimeImmutable('monday this week 00:00', new DateTimeZone(ZEITZONE));
    ausgeben(auswerten($alt, $montag, $montag->modify('+' . TAGE_VORAUS . ' days')));
} catch (Throwable $f) {
    error_log('Kalender: ' . $f->getMessage());
    http_response_code(500);
    ausgeben(['aktiv' => false]);
}
