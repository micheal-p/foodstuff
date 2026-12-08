<?php
declare(strict_types=1);

/** Newsletter: subscribe (confirmed by email), one-click unsubscribe, and who may get marketing. */
final class Subs
{
    /** A signed link token for an email address: unsubscribing needs no sign-in, and can't be forged. */
    public static function token(string $email, string $purpose = 'unsub'): string
    {
        $e = WebPush::b64(strtolower(trim($email)));
        return $e . '.' . substr(hash_hmac('sha256', "$purpose|$e", app_key()), 0, 32);
    }

    public static function email(string $token, string $purpose = 'unsub'): ?string
    {
        [$e, $sig] = array_pad(explode('.', $token, 2), 2, '');
        if (!$e || !hash_equals(substr(hash_hmac('sha256', "$purpose|$e", app_key()), 0, 32), $sig)) return null;
        $email = WebPush::unb64($e);
        return filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : null;
    }

    public static function unsubscribeUrl(string $email): string
    {
        return Emails::site('/unsubscribe?t=' . rawurlencode(self::token($email)));
    }

    /** One-click address for mail apps (List-Unsubscribe-Post): the API itself. */
    public static function oneClickUrl(string $email): string
    {
        return rtrim((string) env('APP_URL', ''), '/') . '/api/unsubscribe?t=' . rawurlencode(self::token($email));
    }

    public static function subscribe(string $email, string $source): string
    {
        $email = strtolower(trim($email));
        $row = one('SELECT * FROM subscribers WHERE email = ?', [$email]);
        if ($row && $row['status'] === 'subscribed') return 'already';
        if ($row) update('subscribers', ['status' => 'pending', 'source' => $source], 'id = :id', ['id' => $row['id']]);
        else insert('subscribers', ['email' => $email, 'status' => 'pending', 'source' => $source, 'created_at' => now()]);
        $m = Emails::confirmSubscribe(Emails::site('/subscribe/confirm?t=' . rawurlencode(self::token($email, 'confirm'))));
        Outbox::queue('email', $email, $m);
        return 'pending';
    }

    public static function confirm(string $email): void
    {
        q("UPDATE subscribers SET status = 'subscribed', confirmed_at = ?, unsubscribed_at = NULL WHERE email = ?", [now(), $email]);
        q('UPDATE users SET marketing_email = 1 WHERE email = ?', [$email]);
    }

    public static function unsubscribe(string $email): void
    {
        $email = strtolower($email);
        q("UPDATE subscribers SET status = 'unsubscribed', unsubscribed_at = ? WHERE email = ?", [now(), $email]);
        q('UPDATE users SET marketing_email = 0 WHERE email = ?', [$email]);
        // Also drop any marketing email still waiting to go to them.
        q("UPDATE outbox SET status = 'failed', last_error = 'unsubscribed' WHERE recipient = ? AND channel = 'email' AND status = 'queued' AND broadcast_id IS NOT NULL", [$email]);
    }

    /** Everyone who agreed to marketing email: customers who opted in + confirmed newsletter subscribers. */
    public static function marketingEmails(array $states = []): array
    {
        $in = $states ? ' AND state IN (' . implode(',', array_fill(0, count($states), '?')) . ')' : '';
        $users = array_column(all("SELECT email FROM users WHERE marketing_email = 1 AND email IS NOT NULL AND role = 'customer'$in", $states), 'email');
        $subs = $states ? [] : array_column(all("SELECT email FROM subscribers WHERE status = 'subscribed'"), 'email');
        return array_values(array_unique(array_map('strtolower', array_merge($users, $subs))));
    }
}
