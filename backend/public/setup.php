<?php
declare(strict_types=1);
/**
 * One-time setup in the browser, for hosting without a terminal (no SSH):
 *   https://api.foodstuffng.com/setup.php
 * It checks the server, creates the database tables and sample products, and makes your owner sign-in.
 * It only works with SETUP_KEY from backend/.env, and switches itself off for good when it's done
 * (storage/setup.done). Delete this file afterwards if you like; updates use the same page again only
 * if you remove storage/setup.done.
 */
require __DIR__ . '/../src/bootstrap.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');

$done = BASE_PATH . '/storage/setup.done';
if (is_file($done)) { http_response_code(404); page('Setup is finished', '<p>This page is switched off because setup is done. Sign in at <a href="' . h(site()) . '/signin">' . h(site()) . '/signin</a>.</p>'); }

function h(?string $s): string { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function site(): string { return rtrim((string) env('FRONTEND_URL', ''), '/'); }
function page(string $title, string $body): never
{
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
        . '<title>' . h($title) . ' · Foodstuff setup</title><style>'
        . 'body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;color:#2b1d12;background:#fbf8f3}'
        . 'h1{font-size:26px}h2{font-size:19px;margin-top:28px}.ok{color:#1d7a3a}.bad{color:#b42318}.warn{color:#9a5b00}'
        . 'ul{padding-left:0;list-style:none}li{padding:6px 0;border-bottom:1px solid #eee4d6}label{display:block;margin:12px 0 4px;font-weight:600}'
        . 'input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #d9cbb6;border-radius:10px;font:inherit}'
        . 'button{margin-top:18px;padding:12px 18px;border:0;border-radius:12px;background:#1d7a3a;color:#fff;font:inherit;font-weight:700;cursor:pointer}'
        . '.box{background:#fff;border:1px solid #eee4d6;border-radius:14px;padding:16px 18px;margin:16px 0}pre{white-space:pre-wrap;background:#f4efe6;padding:12px;border-radius:10px;font-size:13px}'
        . 'small{color:#6b5a48}</style></head><body><h1>' . h($title) . '</h1>' . $body . '</body></html>';
    exit;
}

/* ---------- the key: only the person who can edit backend/.env can use this page ---------- */
$key = (string) env('SETUP_KEY', '');
if (strlen($key) < 20) {
    page('Foodstuff setup', '<p>To use this page, open <b>backend/.env</b> in the File Manager and add this line (a long random key), then reload:</p>'
        . '<pre>SETUP_KEY=' . bin2hex(random_bytes(16)) . '</pre><p><small>Keep it private. It is only needed until setup is finished.</small></p>');
}
// Slow down guessing: 10 wrong keys per hour from anywhere locks the page for an hour.
$tries = BASE_PATH . '/storage/setup.tries';
$t = is_file($tries) ? (json_decode((string) file_get_contents($tries), true) ?: []) : [];
$t = array_values(array_filter($t, fn($x) => $x > time() - 3600));
if (count($t) >= 10) { http_response_code(429); page('Too many wrong keys', '<p>Wait an hour, then try again.</p>'); }

$post = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
$given = (string) ($_POST['key'] ?? '');
$authed = $post && $given !== '' && hash_equals($key, $given);
if ($post && !$authed) { $t[] = time(); @file_put_contents($tries, json_encode($t), LOCK_EX); usleep(800000); }

/* ---------- checks ---------- */
$checks = [];
$add = function (string $label, bool $ok, string $fix = '', bool $must = true) use (&$checks) { $checks[] = compact('label', 'ok', 'fix', 'must'); };
$add('PHP ' . PHP_VERSION, version_compare(PHP_VERSION, '8.2.0', '>='), 'Choose PHP 8.2 or newer in the hosting panel.');
$mysql = env('DB_DRIVER', 'sqlite') === 'mysql';
$add($mysql ? 'PHP MySQL driver (pdo_mysql)' : 'PHP SQLite driver (pdo_sqlite)', extension_loaded($mysql ? 'pdo_mysql' : 'pdo_sqlite'), 'Turn the extension on in the panel’s PHP settings.');
foreach (['openssl', 'curl', 'mbstring'] as $ext) $add("PHP $ext", extension_loaded($ext), 'Turn the extension on in the panel’s PHP settings.');
$add('Photo resizing (GD with WebP)', Images::supported(), 'Optional: turn on the GD extension for faster photos.', false);
$add('backend/storage is writable', is_writable(BASE_PATH . '/storage'), 'In the File Manager, set backend/storage permissions to 755 (or 775).');
$add('backend/public/uploads is writable', is_writable(BASE_PATH . '/public/uploads'), 'Set backend/public/uploads permissions to 755 (or 775).');
$add('APP_ENV=production', env('APP_ENV') === 'production', 'Set APP_ENV=production in backend/.env.');
$add('APP_KEY is set', strlen((string) env('APP_KEY', '')) >= 32, 'Put a long random value in APP_KEY in backend/.env (e.g. the one below).');
$add('FRONTEND_URL is https://foodstuffng.com', str_starts_with((string) env('FRONTEND_URL', ''), 'https://'), 'Set FRONTEND_URL=https://foodstuffng.com in backend/.env.');
$dbError = null;
try { db()->query('SELECT 1'); } catch (Throwable $e) { $dbError = $e->getMessage(); }
$add('Database connection', $dbError === null, 'Check DB_HOST, DB_DATABASE, DB_USERNAME and DB_PASSWORD in backend/.env' . ($dbError ? ' (' . $dbError . ')' : '') . '.');
$add('Email sending (MAIL_DRIVER=smtp)', env('MAIL_DRIVER') === 'smtp' && env('MAIL_PASSWORD'), 'Fill in MAIL_* in backend/.env. Until then, type a password below instead of using the email link.', false);
$add('Paystack keys', (bool) env('PAYSTACK_SECRET_KEY'), 'Add your Paystack keys later; until then payments use the test page.', false);
$blocking = array_filter($checks, fn($c) => !$c['ok'] && $c['must']);

$list = '<ul>' . implode('', array_map(fn($c) => '<li><b class="' . ($c['ok'] ? 'ok">✓' : ($c['must'] ? 'bad">✗' : 'warn">!')) . '</b> ' . h($c['label'])
    . ($c['ok'] ? '' : '<br><small>' . h($c['fix']) . '</small>') . '</li>', $checks)) . '</ul>';
if (strlen((string) env('APP_KEY', '')) < 32) $list .= '<p><small>A fresh APP_KEY you can use:</small></p><pre>APP_KEY=' . bin2hex(random_bytes(32)) . '</pre>';

/* ---------- run it ---------- */
$errors = [];
$v = fn(string $k) => trim((string) ($_POST[$k] ?? ''));
if ($authed && !$blocking) {
    $password = $v('password') !== '' ? (string) $_POST['password'] : null;
    if ($password !== null && $password !== (string) ($_POST['password2'] ?? '')) $errors[] = 'The two passwords are different.';
    if (!$errors) {
        try {
            // 1. Tables (new or upgraded) and the sample stores & products. Never deletes anything.
            ob_start();
            (function () { $argv = ['migrate.php', '--seed']; require BASE_PATH . '/database/migrate.php'; })();
            $log = (string) ob_get_clean();
            // 2. The owner's sign-in.
            $r = Accounts::upsert($v('email'), 'admin', $v('name'), $v('phone') ?: null, $password, 'setup page');
            $mailNote = '';
            if (!$password) {
                $err = Accounts::invite(strtolower($v('email')), $v('name'), 'admin');
                $mailNote = $err === null
                    ? '<p>We emailed <b>' . h($v('email')) . '</b> a “set your password” link. Open it in Webmail, set your password, then sign in.</p>'
                    : '<p class="warn">The email could not be sent yet (' . h($err) . '). It will be retried. Once email works, you can also tap <b>Forgot password</b> on the sign-in page with this email.</p>';
            }
            file_put_contents($done, date('c') . ' by ' . client_ip() . "\n", LOCK_EX);
            @unlink($tries);
            log_line('setup', 'setup finished, owner ' . strtolower($v('email')));
            page('Foodstuff is set up 🎉', '<div class="box"><p class="ok"><b>Done.</b> ' . h($v('email')) . ' is the owner (' . h($r['job']) . ').</p>'
                . ($password ? '<p>Sign in at <a href="' . h(site()) . '/signin">' . h(site()) . '/signin</a> with that email and the password you chose.</p>' : $mailNote) . '</div>'
                . '<h2>What happened</h2><pre>' . h(trim($log)) . '</pre>'
                . '<h2>Next</h2><ul><li>This page has switched itself off. You can delete <b>backend/public/setup.php</b> and the SETUP_KEY line in .env.</li>'
                . '<li>Add the rest of your team in the admin: <b>Staff &amp; access</b>.</li>'
                . '<li>Add the cron job so emails keep flowing (see the README: <i>Hosting without SSH</i>).</li></ul>');
        } catch (InvalidArgumentException $e) {
            if (ob_get_level()) ob_end_clean();
            $errors[] = $e->getMessage();
        } catch (Throwable $e) {
            if (ob_get_level()) ob_end_clean();
            log_line('setup', 'failed: ' . $e->getMessage());
            $errors[] = 'Setup stopped: ' . $e->getMessage();
        }
    }
}

$form = $blocking
    ? '<p class="bad"><b>Fix the ✗ items above, then reload this page.</b></p>'
    : '<form method="post" class="box" autocomplete="off">'
        . ($post && !$authed ? '<p class="bad">That setup key is not right.</p>' : '')
        . ($errors ? '<p class="bad">' . implode('<br>', array_map('h', $errors)) . '</p>' : '')
        . '<label for="key">Setup key (SETUP_KEY from backend/.env)</label><input id="key" name="key" type="password" required value="' . ($authed ? h($given) : '') . '">'
        . '<h2>Your owner sign-in</h2><p><small>Use your own mailbox (e.g. owner@foodstuffng.com), not noreply@.</small></p>'
        . '<label for="email">Email address</label><input id="email" name="email" type="email" required value="' . h($v('email')) . '">'
        . '<label for="name">Your name</label><input id="name" name="name" required value="' . h($v('name')) . '">'
        . '<label for="phone">Phone number (optional)</label><input id="phone" name="phone" type="tel" value="' . h($v('phone')) . '">'
        . '<label for="password">Password (optional)</label><input id="password" name="password" type="password" minlength="10" autocomplete="new-password">'
        . '<label for="password2">Password again</label><input id="password2" name="password2" type="password" minlength="10" autocomplete="new-password">'
        . '<p><small>Leave the password empty to get a “set your password” email instead. Use a different password from the mailbox’s own password.</small></p>'
        . '<button>Set up Foodstuff</button></form>';

page('Foodstuff setup', '<p>This makes the database tables, adds the sample stores and products, and creates your owner sign-in. It never deletes anything.</p>'
    . '<h2>Server check</h2>' . $list . $form);
