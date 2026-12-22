<?php
declare(strict_types=1);

final class Auth
{
    private static ?array $user = null;
    private static bool $resolved = false;

    public static function issueToken(int $userId): string
    {
        $token = bin2hex(random_bytes(32));
        insert('tokens', [
            'user_id' => $userId,
            'token_hash' => hash('sha256', $token),
            'expires_at' => date('Y-m-d H:i:s', strtotime('+30 days')),
            'created_at' => now(),
        ]);
        return $token;
    }

    public static function bearer(): ?string
    {
        $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
        return preg_match('/^Bearer\s+([a-f0-9]{64})$/i', $h, $m) ? $m[1] : null;
    }

    /** The signed-in user, or null for guests. */
    public static function user(): ?array
    {
        if (self::$resolved) return self::$user;
        self::$resolved = true;
        $token = self::bearer();
        if (!$token) return null;
        self::$user = one(
            'SELECT u.* FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ? AND t.expires_at > ?',
            [hash('sha256', $token), now()]
        );
        return self::$user;
    }

    public static function require(): array
    {
        return self::user() ?? abort(401, 'Please sign in to continue.');
    }

    /** Signed in AND phone verified: required before paying. */
    public static function requireVerified(): array
    {
        $u = self::require();
        if (!$u['phone_verified_at']) abort(403, 'Please verify your phone number first.', ['code' => 'phone_unverified']);
        return $u;
    }

    /** Staff jobs. Each sees only what the job needs (customer details are "need to know"). */
    public const ROLES = [
        'admin' => 'Owner / admin',
        'catalog' => 'Products & prices',
        'support' => 'Customer support',
        'dispatch' => 'Dispatch',
        'rider' => 'Rider',
    ];

    private const PERMS = [
        'dashboard' => ['admin', 'catalog', 'support', 'dispatch'],
        'products.view' => ['admin', 'catalog', 'support'],
        'products.edit' => ['admin', 'catalog'],          // prices, stock, photos
        'stores.view' => ['admin', 'catalog', 'support', 'dispatch'],
        'orders.view' => ['admin', 'support', 'dispatch'],
        'orders.dispatch' => ['admin', 'dispatch'],       // assign riders, change status
        'tickets' => ['admin', 'support'],
        'customers.view' => ['admin', 'support'],
        'customers.delete' => ['admin'],
        'pii.reveal' => ['admin', 'support', 'dispatch'], // show a hidden phone / address (logged)
        'riders.view' => ['admin', 'dispatch'],
        'riders.manage' => ['admin'],                     // only the admin creates staff and rider accounts
        'delivery.prices' => ['admin'],
        'seasons' => ['admin'],
        'broadcast' => ['admin'],
        'staff' => ['admin'],
        'audit' => ['admin'],
        'settings' => ['admin'],                          // service fee, delivery limits, cut-off, WhatsApp
        'deliveries' => ['rider'],                        // the rider app
    ];

    public static function can(?array $u, string $perm): bool
    {
        return $u && in_array($u['role'], self::PERMS[$perm] ?? [], true);
    }

    public static function permissions(string $role): array
    {
        return array_keys(array_filter(self::PERMS, fn($roles) => in_array($role, $roles, true)));
    }

    public static function requirePerm(string $perm): array
    {
        $u = self::require();
        if (!self::can($u, $perm)) abort(403, 'You do not have access to this area.');
        return $u;
    }

    /** Office staff (not riders, not customers). */
    public static function requireStaff(array $roles = ['admin', 'catalog', 'support', 'dispatch']): array
    {
        $u = self::require();
        if (!in_array($u['role'], $roles, true)) abort(403, 'You do not have access to this area.');
        return $u;
    }

    public static function logout(): void
    {
        if ($t = self::bearer()) q('DELETE FROM tokens WHERE token_hash = ?', [hash('sha256', $t)]);
    }

    public static function publicUser(array $u): array
    {
        return [
            'id' => (int) $u['id'],
            'name' => $u['name'],
            'phone' => !empty($u['is_guest']) ? ($u['whatsapp'] ?? '') : $u['phone'],
            'guest' => !empty($u['is_guest']),
            'email' => $u['email'],
            'role' => $u['role'],
            'city' => $u['city'],
            'state' => $u['state'] ?? null,
            'phone_verified' => (bool) $u['phone_verified_at'],
            'verify_via' => self::codeChannel(),
            'google' => !empty($u['google_id']),
            'whatsapp' => $u['whatsapp'] ?? null,
            'marketing_email' => (bool) ($u['marketing_email'] ?? false),
            'marketing_sms' => (bool) ($u['marketing_sms'] ?? false),
            'permissions' => self::permissions((string) $u['role']),
            'wallet_balance' => (int) $u['wallet_balance'],
            'points' => (int) $u['points'],
        ];
    }

    /** Where codes go: SMS when it's switched on, otherwise email. */
    public static function codeChannel(): string
    {
        return Notify::smsOn() ? 'sms' : 'email';
    }

    /** Create and send a 6-digit code (SMS or email). Returns the code only in local mode (for testing). */
    public static function sendOtp(array $user, string $purpose = 'verify'): ?string
    {
        if (self::codeChannel() === 'email' && !$user['email']) abort(422, 'Add your email address so we can send you a code.', ['email' => 'Required']);
        $recent = one('SELECT created_at FROM otp_codes WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$user['id']]);
        if ($recent && strtotime($recent['created_at']) > time() - 30) {
            abort(429, 'Please wait a few seconds before requesting another code.');
        }
        $code = (string) random_int(100000, 999999);
        q('UPDATE otp_codes SET used_at = ? WHERE user_id = ? AND used_at IS NULL', [now(), $user['id']]);
        insert('otp_codes', [
            'user_id' => $user['id'],
            'code_hash' => password_hash($code, PASSWORD_DEFAULT),
            'expires_at' => date('Y-m-d H:i:s', strtotime('+10 minutes')),
            'created_at' => now(),
        ]);
        if (self::codeChannel() === 'sms') Notify::sms($user['phone'], "Your Foodstuff code is $code. It expires in 10 minutes.");
        else {
            // Codes can't wait for the queue: send now, and fall back to the queue if the mail server is slow.
            $mail = Emails::code($user, $code, $purpose) + ['to' => $user['email']];
            try { Mailer::send($mail); } catch (Throwable $e) { log_line('mail', 'code: ' . $e->getMessage()); Notify::email($user['email'], $mail); }
        }
        return is_local() ? $code : null;
    }

    public static function verifyOtp(array $user, string $code): void
    {
        $otp = one('SELECT * FROM otp_codes WHERE user_id = ? AND used_at IS NULL ORDER BY id DESC LIMIT 1', [$user['id']]);
        if (!$otp || $otp['expires_at'] < now()) abort(422, 'This code has expired. Request a new one.');
        if ($otp['attempts'] >= 5) abort(429, 'Too many attempts. Request a new code.');
        if (!password_verify($code, $otp['code_hash'])) {
            q('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?', [$otp['id']]);
            abort(422, 'That code is not correct.', ['code' => 'That code is not correct.']);
        }
        update('otp_codes', ['used_at' => now()], 'id = :id', ['id' => $otp['id']]);
        update('users', ['phone_verified_at' => now()], 'id = :id', ['id' => $user['id']]);
    }
}
