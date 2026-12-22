<?php
declare(strict_types=1);

date_default_timezone_set('Africa/Lagos');

const BASE_PATH = __DIR__ . '/..';

/* ---------- configuration (.env) ---------- */
(function () {
    $file = BASE_PATH . '/.env';
    if (!is_file($file)) return;
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        if (str_starts_with(trim($line), '#') || !str_contains($line, '=')) continue;
        [$k, $v] = array_map('trim', explode('=', $line, 2));
        if ($v !== '' && ($v[0] === '"' || $v[0] === "'")) $v = trim($v, "\"'");
        else $v = trim(preg_replace('/\s+#.*$/', '', $v));
        if (getenv($k) === false) { putenv("$k=$v"); $_ENV[$k] = $v; }
    }
})();

function env(string $key, ?string $default = null): ?string
{
    $v = getenv($key);
    return ($v === false || $v === '') ? $default : $v;
}

function is_local(): bool { return env('APP_ENV', 'local') === 'local'; }

/* ---------- errors ---------- */
class HttpError extends Exception
{
    public function __construct(int $status, string $message, public array $errors = [])
    {
        parent::__construct($message, $status);
    }
}

function abort(int $status, string $message, array $errors = []): never
{
    throw new HttpError($status, $message, $errors);
}

/* ---------- database ---------- */
function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $driver = env('DB_DRIVER', 'sqlite');
    if ($driver === 'mysql') {
        $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
            env('DB_HOST', '127.0.0.1'), env('DB_PORT', '3306'), env('DB_DATABASE', 'foodstuff'));
        $pdo = new PDO($dsn, env('DB_USERNAME', 'root'), env('DB_PASSWORD', ''));
    } else {
        $path = env('DB_PATH', BASE_PATH . '/storage/database.sqlite');
        $pdo = new PDO('sqlite:' . $path);
        $pdo->exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);
    return $pdo;
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

function one(string $sql, array $params = []): ?array
{
    $r = q($sql, $params)->fetch();
    return $r === false ? null : $r;
}

function all(string $sql, array $params = []): array
{
    return q($sql, $params)->fetchAll();
}

function insert(string $table, array $data): int
{
    safe_columns($table, $data);
    $cols = array_keys($data);
    $sql = sprintf('INSERT INTO %s (%s) VALUES (%s)', $table, implode(',', $cols),
        implode(',', array_map(fn($c) => ":$c", $cols)));
    q($sql, $data);
    return (int) db()->lastInsertId();
}

/** Table / column names come from our code, never from a request: refuse anything that isn't a plain name. */
function safe_columns(string $table, array $data): void
{
    foreach ([$table, ...array_keys($data)] as $n) if (!is_string($n) || !preg_match('/^[a-z_][a-z0-9_]*$/', $n)) throw new InvalidArgumentException("Bad column name");
}

function update(string $table, array $data, string $where, array $params = []): void
{
    safe_columns($table, $data);
    $set = implode(',', array_map(fn($c) => "$c = :set_$c", array_keys($data)));
    $bind = [];
    foreach ($data as $k => $v) $bind["set_$k"] = $v;
    q("UPDATE $table SET $set WHERE $where", $bind + $params);
}

function tx(callable $fn): mixed
{
    $pdo = db();
    $pdo->beginTransaction();
    try { $r = $fn(); $pdo->commit(); return $r; }
    catch (Throwable $e) { $pdo->rollBack(); throw $e; }
}

function now(): string { return date('Y-m-d H:i:s'); }

/* ---------- request / response ---------- */
function body(): array
{
    static $data = null;
    if ($data !== null) return $data;
    if (str_contains($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
        $data = json_decode(file_get_contents('php://input') ?: '[]', true) ?: [];
    } else {
        $data = $_POST;
    }
    return $data;
}

function input(string $key, mixed $default = null): mixed
{
    $b = body();
    return $b[$key] ?? $_GET[$key] ?? $default;
}

function json(mixed $data, int $status = 200): never
{
    $body = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    header('Content-Type: application/json; charset=utf-8');
    // GETs: let the browser keep a copy but always check it's current. Unchanged data costs a tiny 304, not the whole page.
    if ($status === 200 && ($_SERVER['REQUEST_METHOD'] ?? '') === 'GET') {
        $etag = '"' . hash('xxh128', $body) . '"';
        header('Cache-Control: private, no-cache');
        header('Vary: Authorization, Origin');
        header("ETag: $etag");
        if (trim($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
    } else {
        header('Cache-Control: no-store');
    }
    http_response_code($status);
    echo $body;
    exit;
}

/**
 * Tiny validator. Rules: required, string, int, email, phone, min:N, max:N, in:a|b
 */
function validate(array $rules): array
{
    $errors = []; $out = [];
    foreach ($rules as $field => $ruleStr) {
        $value = input($field);
        if (is_string($value)) $value = trim($value);
        $rulesList = explode(',', $ruleStr);
        $required = in_array('required', $rulesList, true);
        if ($value === null || $value === '') {
            if ($required) $errors[$field] = 'This field is required.';
            continue;
        }
        foreach ($rulesList as $rule) {
            [$name, $arg] = array_pad(explode(':', $rule, 2), 2, null);
            $msg = match ($name) {
                'int' => filter_var($value, FILTER_VALIDATE_INT) === false ? 'Must be a whole number.' : null,
                'email' => filter_var($value, FILTER_VALIDATE_EMAIL) ? null : 'Enter a valid email address.',
                'phone' => preg_match('/^\+?[0-9 ]{10,16}$/', (string) $value) ? null : 'Enter a valid phone number.',
                'min' => (is_numeric($value) && !is_string($value) ? $value < $arg : mb_strlen((string) $value) < (int) $arg)
                    ? "Must be at least $arg" . (is_numeric($value) && !is_string($value) ? '.' : ' characters.') : null,
                'max' => mb_strlen((string) $value) > (int) $arg ? "Must be at most $arg characters." : null,
                'in' => in_array((string) $value, explode('|', (string) $arg), true) ? null : 'Invalid choice.',
                default => null,
            };
            if ($msg) { $errors[$field] = $msg; break; }
        }
        $out[$field] = in_array('int', $rulesList, true) ? (int) $value : $value;
    }
    if ($errors) abort(422, 'Please check the highlighted fields.', $errors);
    return $out;
}

/** Normalise Nigerian phone numbers to +234XXXXXXXXXX. */
function normalize_phone(string $phone): string
{
    $d = preg_replace('/\D/', '', $phone);
    if (str_starts_with($d, '234')) $d = substr($d, 3);
    if (str_starts_with($d, '0')) $d = substr($d, 1);
    return '+234' . $d;
}

/** Secret for signing short-lived tokens: APP_KEY in .env, else one made once and kept in storage/. */
function app_key(): string
{
    static $key = null;
    if ($key) return $key;
    if ($k = env('APP_KEY')) return $key = $k;
    $file = BASE_PATH . '/storage/app.key';
    if (!is_file($file)) { @file_put_contents($file, bin2hex(random_bytes(32)), LOCK_EX); @chmod($file, 0600); }
    $key = trim((string) @file_get_contents($file));
    if (strlen($key) < 32) throw new RuntimeException('Set APP_KEY in backend/.env (storage/ is not writable).');
    return $key;
}

function slugify(string $s): string
{
    return trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($s)), '-');
}

function asset_url(?string $path): ?string
{
    if (!$path) return null;
    if (preg_match('#^https?://#', $path)) return $path;
    return rtrim(env('APP_URL', ''), '/') . '/' . ltrim($path, '/');
}

function delivery_label(int $min, int $max): string
{
    if ($max === 0) return 'Same day';
    if ($min === 0 && $max === 1) return 'Same or next day';
    if ($min === $max) return "$min day" . ($min > 1 ? 's' : '');
    return "{$min}–{$max} days";
}

/**
 * The visitor's IP. Behind a proxy/CDN set TRUSTED_PROXIES (comma-separated IPs, or *) so the real
 * client IP is read from CF-Connecting-IP / X-Forwarded-For instead of the proxy's address.
 */
function client_ip(): string
{
    $remote = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    $trusted = array_filter(array_map('trim', explode(',', (string) env('TRUSTED_PROXIES', ''))));
    if ($trusted && (in_array('*', $trusted, true) || in_array($remote, $trusted, true))) {
        $fwd = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '')[0] ?? '';
        $fwd = trim($fwd);
        if (filter_var($fwd, FILTER_VALIDATE_IP)) return $fwd;
    }
    return $remote;
}

/** Allow at most $max hits per $seconds for $key (stored in the database, old rows are pruned). */
function rate_limit(string $key, int $max, int $seconds, string $message = 'Too many tries. Please wait a minute.'): void
{
    $k = substr($key, 0, 120); $now = time();
    if (random_int(1, 50) === 1) q('DELETE FROM rate_limits WHERE reset_at < ?', [$now]);
    $row = one('SELECT hits, reset_at FROM rate_limits WHERE k = ?', [$k]);
    if (!$row) {
        try { insert('rate_limits', ['k' => $k, 'hits' => 1, 'reset_at' => $now + $seconds]); } catch (PDOException) { /* raced: fine */ }
        return;
    }
    if ((int) $row['reset_at'] < $now) { update('rate_limits', ['hits' => 1, 'reset_at' => $now + $seconds], 'k = :k', ['k' => $k]); return; }
    if ((int) $row['hits'] >= $max) abort(429, $message);
    q('UPDATE rate_limits SET hits = hits + 1 WHERE k = ?', [$k]);
}

function log_line(string $channel, string $msg): void
{
    @file_put_contents(BASE_PATH . '/storage/app.log', '[' . now() . "] $channel: $msg\n", FILE_APPEND);
}

require __DIR__ . '/Router.php';
require __DIR__ . '/Locations.php';
require __DIR__ . '/Geo.php';
require __DIR__ . '/Seasons.php';
require __DIR__ . '/Areas.php';
require __DIR__ . '/Images.php';
require __DIR__ . '/Delivery.php';
require __DIR__ . '/Auth.php';
require __DIR__ . '/Google.php';
require __DIR__ . '/Notify.php';
require __DIR__ . '/Mailer.php';
require __DIR__ . '/Emails.php';
require __DIR__ . '/WebPush.php';
require __DIR__ . '/Outbox.php';
require __DIR__ . '/Subs.php';
require __DIR__ . '/Privacy.php';
require __DIR__ . '/Greetings.php';
require __DIR__ . '/Paystack.php';
require __DIR__ . '/Orders.php';
require __DIR__ . '/Accounts.php';
require __DIR__ . '/Worker.php';
require __DIR__ . '/Settings.php';
require __DIR__ . '/Markets.php';
require __DIR__ . '/Units.php';
require __DIR__ . '/Kinds.php';
require __DIR__ . '/PhotoLibrary.php';
require __DIR__ . '/Sales.php';
require __DIR__ . '/MailboxLogin.php';
require __DIR__ . '/Cleanup.php';
foreach (glob(__DIR__ . '/Controllers/*.php') as $f) require $f;
