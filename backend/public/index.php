<?php
declare(strict_types=1);

// Built-in dev server: let it serve real files (uploads) directly.
if (PHP_SAPI === 'cli-server') {
    $file = __DIR__ . parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    if (is_file($file) && !str_ends_with($file, '.php')) return false;
}

require __DIR__ . '/../src/bootstrap.php';

// CORS for the React app.
$allowed = array_map('trim', explode(',', env('CORS_ORIGINS', env('FRONTEND_URL', 'http://localhost:5173'))));
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin && in_array($origin, $allowed, true)) {
    header("Access-Control-Allow-Origin: $origin");
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Authorization, Content-Type');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

try {
    $r = new Router();
    require __DIR__ . '/../src/routes.php';
    $method = $_SERVER['REQUEST_METHOD'];
    // PUT/DELETE with multipart forms can't be sent by some clients: allow _method override.
    if ($method === 'POST' && in_array($_POST['_method'] ?? '', ['PUT', 'DELETE'], true)) $method = $_POST['_method'];
    $r->dispatch($method, parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
} catch (HttpError $e) {
    json(['message' => $e->getMessage(), 'errors' => $e->errors ?: (object) []], $e->getCode());
} catch (Throwable $e) {
    log_line('error', $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json(['message' => is_local() ? $e->getMessage() : 'Something went wrong. Please try again.'], 500);
}
