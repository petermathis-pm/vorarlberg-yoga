<?php
declare(strict_types=1);
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

// Ordner neben dem Webordner, über das Internet nicht aufrufbar
function ablage(): string { return dirname(__DIR__, 2) . '/gum-antraege'; }

function ist_https(): bool {
    return (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') || ($_SERVER['SERVER_PORT'] ?? '') === '443';
}
