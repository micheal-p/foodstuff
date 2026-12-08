<?php
declare(strict_types=1);
/**
 * Make your own email addresses (the ones created in cPanel → Email Accounts) the sign-in for the
 * Foodstuff back office. Run it on the server, in cPanel → Terminal:
 *
 *   php bin/account.php add owner@foodstuffng.com --role=admin --name="Michael Okoro" --phone=0803xxxxxxx
 *   php bin/account.php add support@foodstuffng.com --role=support --name="Support desk"
 *   php bin/account.php list
 *   php bin/account.php remove support@foodstuffng.com      (takes away back-office access)
 *
 * Roles: admin (owner, can do everything), catalog (products & prices), support, dispatch, rider.
 *
 * Nobody types a password here: the address gets an email with a link to set its own Foodstuff password.
 * Add --password to type one instead (hidden), e.g. before email sending is set up.
 * Use a DIFFERENT password from the one the mailbox has in cPanel.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';

$args = array_slice($argv, 1);
$opt = [];
$pos = [];
foreach ($args as $a) {
    if (preg_match('/^--([a-z]+)(?:=(.*))?$/', $a, $m)) $opt[$m[1]] = $m[2] ?? true;
    else $pos[] = $a;
}
$cmd = $pos[0] ?? 'help';
$fail = function (string $msg): never { fwrite(STDERR, $msg . "\n"); exit(1); };

if ($cmd === 'list') {
    $rows = all("SELECT name, email, phone, role, created_at FROM users WHERE role <> 'customer' ORDER BY role, name");
    if (!$rows) { echo "No back-office accounts yet.\n"; exit; }
    foreach ($rows as $r) printf("%-10s %-34s %-22s %s\n", $r['role'], $r['email'] ?: '(no email)', $r['name'], $r['phone']);
    exit;
}

if ($cmd === 'add' || $cmd === 'remove') {
    $email = strtolower(trim((string) ($pos[1] ?? '')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $fail('Give the email address, e.g. php bin/account.php ' . $cmd . ' owner@foodstuffng.com');
    $u = one('SELECT * FROM users WHERE email = ?', [$email]);

    if ($cmd === 'remove') {
        if (!$u || $u['role'] === 'customer') $fail("$email has no back-office access.");
        if ($u['role'] === 'admin' && (int) one("SELECT COUNT(*) n FROM users WHERE role = 'admin'")['n'] <= 1) $fail('That is the last admin. Add another admin first.');
        update('users', ['role' => 'customer'], 'id = :id', ['id' => $u['id']]);
        if ($u['role'] === 'rider') q('UPDATE riders SET active = 0 WHERE user_id = ?', [$u['id']]);
        q('DELETE FROM tokens WHERE user_id = ?', [$u['id']]);
        echo "Done: $email can no longer open the back office (signed out everywhere).\n";
        exit;
    }

    $role = (string) ($opt['role'] ?? '');
    $name = (string) ($opt['name'] ?? ($u['name'] ?? ''));
    $phone = isset($opt['phone']) && $opt['phone'] !== true ? (string) $opt['phone'] : null;
    $password = null;
    if (!empty($opt['password'])) {
        if (!stream_isatty(STDIN)) $fail('--password must be typed in a terminal.');
        $ask = function (string $label): string { echo $label; system('stty -echo'); $p = trim((string) fgets(STDIN)); system('stty echo'); echo "\n"; return $p; };
        $password = $ask('New Foodstuff password (10+ characters, not the mailbox one): ');
        if ($ask('Type it again: ') !== $password) $fail('The two passwords are different.');
    }
    try {
        $r = Accounts::upsert($email, $role, $name, $phone, $password, 'server command');
    } catch (InvalidArgumentException $e) {
        $fail($e->getMessage());
    }
    echo ($r['created'] ? 'Created' : 'Updated') . ": $email is now {$r['job']}.\n";
    if ($password) { echo "Sign in at " . rtrim((string) env('FRONTEND_URL', ''), '/') . "/signin with $email and the password you typed.\n"; exit; }
    $err = Accounts::invite($email, trim($name), $role);
    if ($err === null) echo "Sent a 'set your password' email to $email. Open it in your mailbox (Webmail).\n";
    else echo "Could not send the email right now ($err). It is queued and will be retried. Or run this again with --password.\n";
    exit;
}

echo <<<TXT
Back-office sign-ins with your own email addresses.

  php bin/account.php add EMAIL --role=ROLE --name="Name" [--phone=0803...] [--password]
  php bin/account.php list
  php bin/account.php remove EMAIL

Roles: admin (owner), catalog (products & prices), support, dispatch, rider.
Each address gets an email to set its own password (or use --password to type one).

TXT;
