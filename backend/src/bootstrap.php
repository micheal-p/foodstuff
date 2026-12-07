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
    $cols = array_keys($data);
    $sql = sprintf('INSERT INTO %s (%s) VALUES (%s)', $table, implode(',', $cols),
        implode(',', array_map(fn($c) => ":$c", $cols)));
    q($sql, $data);
    return (int) db()->lastInsertId();
}

function update(string $table, array $data, string $where, array $params = []): void
{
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
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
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

function log_line(string $channel, string $msg): void
{
    @file_put_contents(BASE_PATH . '/storage/app.log', '[' . now() . "] $channel: $msg\n", FILE_APPEND);
}

require __DIR__ . '/Router.php';
require __DIR__ . '/Locations.php';
require __DIR__ . '/Geo.php';
require __DIR__ . '/Auth.php';
require __DIR__ . '/Notify.php';
require __DIR__ . '/Paystack.php';
require __DIR__ . '/Orders.php';
foreach (glob(__DIR__ . '/Controllers/*.php') as $f) require $f;
