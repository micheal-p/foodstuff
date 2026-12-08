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

    // The sending mailbox is not a person: nobody reads it, so it must never be a sign-in.
    $sender = strtolower((string) env('MAIL_FROM', 'noreply@foodstuffng.com'));
    if ($email === $sender || str_starts_with($email, 'noreply@') || str_starts_with($email, 'no-reply@')) {
        $fail("$email is the address the site SENDS from. Don't use it to sign in: put its cPanel password in MAIL_PASSWORD in backend/.env instead.");
    }
    $role = (string) ($opt['role'] ?? '');
    if (!isset(Auth::ROLES[$role]) || $role === 'customer') $fail('Choose --role=' . implode('|', array_keys(Auth::ROLES)));
    $name = trim((string) ($opt['name'] ?? ($u['name'] ?? '')));
    if (mb_strlen($name) < 2) $fail('Add --name="Their name" (shown to the team and in the activity log).');

    $phone = null;
    if (isset($opt['phone']) && $opt['phone'] !== true) {
        if (!preg_match('/^\+?[0-9 ]{10,16}$/', (string) $opt['phone'])) $fail('That phone number does not look right.');
        $phone = normalize_phone((string) $opt['phone']);
        $other = one('SELECT email FROM users WHERE phone = ? AND (email IS NULL OR email <> ?)', [$phone, $email]);
        if ($other) $fail('That phone number already belongs to another account' . ($other['email'] ? " ({$other['email']})" : '') . '.');
    }
    if ($role === 'rider' && !$phone && !$u) $fail('Riders need --phone (customers call them).');

    $password = null;
    if (!empty($opt['password'])) {
        if (!stream_isatty(STDIN)) $fail('--password must be typed in a terminal.');
        $ask = function (string $label): string { echo $label; system('stty -echo'); $p = trim((string) fgets(STDIN)); system('stty echo'); echo "\n"; return $p; };
        $password = $ask('New Foodstuff password (10+ characters, not the cPanel one): ');
        if (strlen($password) < 10) $fail('Too short: use 10 or more characters.');
        if ($ask('Type it again: ') !== $password) $fail('The two passwords are different.');
    }

    $id = tx(function () use ($u, $email, $role, $name, $phone, $password) {
        if ($u) {
            $set = ['role' => $role, 'name' => $name] + ($phone ? ['phone' => $phone, 'whatsapp' => $phone] : []);
            if ($password) $set['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
            if ($password) q('DELETE FROM tokens WHERE user_id = ?', [$u['id']]); // new password: sign out old devices
            update('users', $set, 'id = :id', ['id' => $u['id']]);
            $id = (int) $u['id'];
        } else {
            // Every account needs a unique phone; office addresses without one get an internal placeholder.
            if (!$phone) {
                $n = 100;
                do { $phone = '+234800000' . str_pad((string) $n++, 4, '0', STR_PAD_LEFT); } while (one('SELECT id FROM users WHERE phone = ?', [$phone]));
            }
            $id = insert('users', ['name' => $name, 'phone' => $phone, 'email' => $email, 'role' => $role, 'whatsapp' => $phone,
                // A random password nobody knows until they set their own.
                'password_hash' => password_hash($password ?? bin2hex(random_bytes(24)), PASSWORD_DEFAULT),
                'phone_verified_at' => now(), 'created_at' => now()]);
        }
        if ($role === 'rider' && !one('SELECT id FROM riders WHERE user_id = ?', [$id])) {
            $p = one('SELECT phone FROM users WHERE id = ?', [$id])['phone'];
            insert('riders', ['name' => $name, 'phone' => $p, 'whatsapp' => $p, 'bike_plate' => '-', 'city' => 'Lagos', 'user_id' => $id]);
        }
        insert('audit_log', ['user_id' => $id, 'action' => 'staff_role', 'subject' => "user #$id $name", 'detail' => "$role (server command)", 'ip' => 'cli', 'created_at' => now()]);
        return $id;
    });

    $job = Auth::ROLES[$role];
    echo ($u ? 'Updated' : 'Created') . ": $email is now $job.\n";
    if ($password) { echo "Sign in at " . rtrim((string) env('FRONTEND_URL', ''), '/') . "/signin with $email and the password you typed.\n"; exit; }

    $mail = Emails::invite($name, $job, $role === 'rider') + ['to' => $email];
    try {
        Mailer::send($mail);
        echo "Sent a 'set your password' email to $email. Open it in cPanel → Email Accounts → Check Email (Webmail).\n";
    } catch (Throwable $e) {
        Notify::email($email, $mail);
        echo "Could not send the email right now ({$e->getMessage()}). It is queued and the cron worker will retry.\n";
        echo "Or run this again with --password to set one directly.\n";
    }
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
