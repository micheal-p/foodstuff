<?php
declare(strict_types=1);

/**
 * Sign in to the back office with a company mailbox and its webmail password (checked live against the
 * mail server over IMAP, so changing the password in the hosting panel changes the login too).
 *
 * Which mailboxes may do this, and with which job, is MAILBOX_LOGINS in .env, e.g.
 *   MAILBOX_LOGINS=owner:admin,admin:admin,hello:support
 * The sending mailbox (noreply@) can never sign in. The site never stores the mailbox password.
 */
final class MailboxLogin
{
    public const DEFAULT_MAP = 'owner:admin,admin:admin';

    public static function domain(): string
    {
        return strtolower((string) env('MAILBOX_DOMAIN', parse_url((string) env('APP_URL', ''), PHP_URL_HOST) ?: 'foodstuffng.com'));
    }

    /** ['owner@foodstuffng.com' => 'admin', ...] */
    public static function map(): array
    {
        $out = [];
        foreach (explode(',', (string) env('MAILBOX_LOGINS', self::DEFAULT_MAP)) as $pair) {
            [$box, $role] = array_map('trim', explode(':', $pair, 2) + [1 => '']);
            $box = strtolower($box);
            if ($box === '' || str_starts_with($box, 'noreply') || str_starts_with($box, 'no-reply')) continue;
            if (!isset(Auth::ROLES[$role]) || $role === 'customer' || $role === 'rider') continue;
            $out[str_contains($box, '@') ? $box : $box . '@' . self::domain()] = $role;
        }
        $sender = strtolower((string) env('MAIL_FROM', ''));
        unset($out[$sender]);
        return $out;
    }

    public static function roleFor(string $email): ?string
    {
        return self::map()[strtolower(trim($email))] ?? null;
    }

    /** true = right password, false = wrong. Throws when the mail server can't be reached. */
    public static function verify(string $email, string $password): bool
    {
        if ($password === '' || preg_match('/[\r\n\0]/', $password) || strlen($password) > 200) return false;
        if (env('MAILBOX_LOGIN_FAKE')) return is_local() && hash_equals((string) env('MAILBOX_LOGIN_FAKE'), $password); // tests only
        $host = (string) env('MAILBOX_IMAP_HOST', 'imap.' . self::domain());
        $port = (int) env('MAILBOX_IMAP_PORT', '993');
        $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'SNI_enabled' => true, 'peer_name' => $host]]);
        $s = @stream_socket_client("ssl://$host:$port", $errno, $err, 10, STREAM_CLIENT_CONNECT, $ctx);
        if (!$s) throw new RuntimeException("Can't reach the mail server $host:$port ($err)");
        stream_set_timeout($s, 15);
        try {
            $hello = (string) fgets($s, 2048);
            if (!str_starts_with($hello, '* OK')) throw new RuntimeException('Unexpected mail server greeting.');
            $q = fn(string $v) => '"' . str_replace(['\\', '"'], ['\\\\', '\\"'], $v) . '"';
            fwrite($s, 'a1 LOGIN ' . $q($email) . ' ' . $q($password) . "\r\n");
            while (($l = fgets($s, 4096)) !== false) {
                if (str_starts_with($l, 'a1 ')) {
                    $ok = str_starts_with($l, 'a1 OK');
                    if ($ok) fwrite($s, "a2 LOGOUT\r\n");
                    return $ok;
                }
            }
            throw new RuntimeException('The mail server stopped answering.');
        } finally {
            @fclose($s);
        }
    }

    /** The user for a mailbox sign-in, created on first use with the job from MAILBOX_LOGINS. */
    public static function user(string $email, string $role): array
    {
        $email = strtolower(trim($email));
        $u = one('SELECT * FROM users WHERE email = ?', [$email]);
        if (!$u) {
            $name = ucfirst(strtok($email, '@')) . ' (Foodstuff)';
            Accounts::upsert($email, $role, $name, null, null, 'mailbox sign-in');
            $u = one('SELECT * FROM users WHERE email = ?', [$email]);
        }
        return $u;
    }
}
