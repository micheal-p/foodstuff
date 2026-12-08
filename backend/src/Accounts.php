<?php
declare(strict_types=1);

/**
 * Back-office sign-ins made from your own email addresses (used by bin/account.php and public/setup.php).
 * Problems are thrown as InvalidArgumentException with a message you can show as it is.
 */
final class Accounts
{
    /** @return array{id:int, created:bool, job:string} */
    public static function upsert(string $email, string $role, string $name, ?string $phone = null, ?string $password = null, string $via = 'server'): array
    {
        $email = strtolower(trim($email));
        $name = trim($name);
        $fail = fn(string $m) => throw new InvalidArgumentException($m);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $fail('That email address does not look right.');
        // The sending mailbox is not a person: nobody reads it, so it must never be a sign-in.
        $sender = strtolower((string) env('MAIL_FROM', 'noreply@foodstuffng.com'));
        if ($email === $sender || str_starts_with($email, 'noreply@') || str_starts_with($email, 'no-reply@')) {
            $fail("$email is the address the site SENDS from. Don't use it to sign in: its mailbox password goes in MAIL_PASSWORD in backend/.env.");
        }
        if (!isset(Auth::ROLES[$role]) || $role === 'customer') $fail('Choose a job: ' . implode(', ', array_keys(Auth::ROLES)) . '.');
        if (mb_strlen($name) < 2) $fail('Add their name (shown to the team and in the activity log).');
        if ($password !== null && strlen($password) < 10) $fail('The password is too short: use 10 or more characters.');

        $u = one('SELECT * FROM users WHERE email = ?', [$email]);
        if ($phone !== null && trim($phone) !== '') {
            if (!preg_match('/^\+?[0-9 ]{10,16}$/', $phone)) $fail('That phone number does not look right.');
            $phone = normalize_phone($phone);
            $other = one('SELECT email FROM users WHERE phone = ? AND (email IS NULL OR email <> ?)', [$phone, $email]);
            if ($other) $fail('That phone number already belongs to another account' . ($other['email'] ? " ({$other['email']})" : '') . '.');
        } else {
            $phone = null;
        }
        if ($role === 'rider' && !$phone && !$u) $fail('Riders need a phone number (customers call them).');

        $id = tx(function () use ($u, $email, $role, $name, $phone, $password, $via) {
            if ($u) {
                $set = ['role' => $role, 'name' => $name] + ($phone ? ['phone' => $phone, 'whatsapp' => $phone] : []);
                if ($password) {
                    $set['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
                    q('DELETE FROM tokens WHERE user_id = ?', [$u['id']]); // new password: sign out old devices
                }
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
            insert('audit_log', ['user_id' => $id, 'action' => 'staff_role', 'subject' => "user #$id $name", 'detail' => "$role ($via)",
                'ip' => PHP_SAPI === 'cli' ? 'cli' : client_ip(), 'created_at' => now()]);
            return $id;
        });
        return ['id' => $id, 'created' => !$u, 'job' => Auth::ROLES[$role]];
    }

    /** Email a "set your password" link. Returns null when sent, or the reason it is only queued. */
    public static function invite(string $email, string $name, string $role): ?string
    {
        $mail = Emails::invite($name, Auth::ROLES[$role], $role === 'rider') + ['to' => $email];
        try {
            Mailer::send($mail);
            return null;
        } catch (Throwable $e) {
            Notify::email($email, $mail);
            return $e->getMessage();
        }
    }
}
