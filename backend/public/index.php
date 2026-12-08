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

// Security headers: the API only ever returns data, never pages, so nothing here can run scripts or be framed.
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
header('X-Frame-Options: DENY');
header('Cross-Origin-Resource-Policy: cross-origin'); // photos are shown on the React site's domain
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
if (($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https') {
    header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
}
// Send a few queued emails / notifications once the response has gone (hosts without cron).
register_shutdown_function([Outbox::class, 'afterResponse']);

try {
    $r = new Router();
    require __DIR__ . '/../src/routes.php';
    $method = $_SERVER['REQUEST_METHOD'];
    // Maintenance mode (MAINTENANCE_MODE=1): customers see the "we're updating" page; staff can still sign in and work.
    if (env('MAINTENANCE_MODE') === '1') {
        $path = (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
        $u = Auth::user();
        $open = preg_match('#^/api/(auth/|admin/|rider/|theme$|payments/webhook$)#', $path) || ($u && Auth::can($u, 'dashboard')) || ($u && $u['role'] === 'rider');
        if (!$open) { header('Retry-After: 600'); json(['message' => 'Foodstuff is being updated. Please check back in a few minutes.', 'maintenance' => true], 503); }
    }
    // PUT/DELETE with multipart forms can't be sent by some clients: allow _method override.
    if ($method === 'POST' && in_array($_POST['_method'] ?? '', ['PUT', 'DELETE'], true)) $method = $_POST['_method'];
    $r->dispatch($method, parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
} catch (HttpError $e) {
    json(['message' => $e->getMessage(), 'errors' => $e->errors ?: (object) []], $e->getCode());
} catch (Throwable $e) {
    log_line('error', $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json(['message' => is_local() ? $e->getMessage() : 'Something went wrong. Please try again.'], 500);
}
