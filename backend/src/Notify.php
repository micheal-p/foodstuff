<?php
declare(strict_types=1);

/**
 * One place for telling people things: in-app inbox, phone notifications (push), email and SMS.
 * Push and email go through the Outbox queue; SMS is sent straight away (codes can't wait).
 * SMS is written to storage/app.log until an SMS provider (e.g. Termii) is set up.
 */
final class Notify
{
    /** Inbox + phone notification (+ an email when $email is given and they have an address). */
    public static function user(int $userId, string $kind, string $title, string $body, ?string $link = null, ?string $image = null, ?array $email = null): void
    {
        insert('notifications', [
            'user_id' => $userId, 'kind' => $kind, 'title' => mb_substr($title, 0, 160), 'body' => mb_substr($body, 0, 255),
            'link' => self::safeLink($link), 'image' => $image, 'created_at' => now(),
        ]);
        self::push($userId, $title, $body, $link, $kind === 'offer');
        if ($email) self::email($userId, $email);
    }

    /** Phone / browser notification to every device this person allowed. */
    public static function push(int $userId, string $title, string $body, ?string $link = null, bool $marketing = false, ?int $broadcastId = null): int
    {
        $subs = all('SELECT id FROM push_subscriptions WHERE user_id = ?' . ($marketing ? ' AND marketing = 1' : ''), [$userId]);
        foreach ($subs as $s) Outbox::queue('push', (string) $s['id'], self::pushBody($title, $body, $link), ['user_id' => $userId, 'broadcast_id' => $broadcastId]);
        return count($subs);
    }

    public static function pushBody(string $title, string $body, ?string $link): array
    {
        return ['title' => mb_substr($title, 0, 80), 'body' => mb_substr($body, 0, 180), 'url' => self::safeLink($link) ?? '/', 'icon' => '/icon-512.png', 'badge' => '/favicon.svg'];
    }

    /** Email a customer (by id) or an address. Marketing mail must carry an unsubscribe link. */
    public static function email(int|string $to, array $mail, ?int $broadcastId = null): void
    {
        $address = is_int($to) ? (one('SELECT email FROM users WHERE id = ?', [$to])['email'] ?? null) : $to;
        if (!$address || !filter_var($address, FILTER_VALIDATE_EMAIL)) return;
        Outbox::queue('email', $address, $mail, ['user_id' => is_int($to) ? $to : null, 'broadcast_id' => $broadcastId]);
    }

    /** Tell staff (e.g. "order delivered" to admins and dispatch). */
    public static function staff(array $roles, string $title, string $body, ?string $link = null): void
    {
        $in = implode(',', array_fill(0, count($roles), '?'));
        foreach (all("SELECT id FROM users WHERE role IN ($in)", $roles) as $s) self::user((int) $s['id'], 'order', $title, $body, $link);
    }

    /** Only links inside our app, or ordinary web links: never "javascript:" and the like. */
    public static function safeLink(?string $link): ?string
    {
        if ($link === null || $link === '') return null;
        if (preg_match('#^/(?!/)[^\s]*$#', $link) || preg_match('#^https://[^\s]+$#', $link)) return mb_substr($link, 0, 255);
        return null;
    }

    /** WhatsApp chat link for a Nigerian number (free: opens WhatsApp with the message typed). */
    public static function wa(?string $phone, string $text = ''): ?string
    {
        if (!$phone) return null;
        $d = ltrim(normalize_phone($phone), '+');
        return "https://wa.me/$d" . ($text !== '' ? '?text=' . rawurlencode($text) : '');
    }

    /** SMS is off unless SMS_ENABLED=1 (each SMS costs money). When off, email + app + phone notifications carry everything. */
    public static function smsOn(): bool
    {
        return env('SMS_ENABLED', '0') === '1';
    }

    public static function sms(string $phone, string $message): void
    {
        self::smsNow($phone, $message);
    }

    public static function smsNow(string $phone, string $message): void
    {
        if (!str_starts_with($phone, '+')) return; // guest checkouts have no phone login, only WhatsApp
        if (!self::smsOn()) { log_line('sms-off', "$phone: $message"); return; }
        $key = env('TERMII_API_KEY');
        if (!$key) { log_line('sms', "$phone: $message"); return; }
        $ch = curl_init('https://api.ng.termii.com/api/sms/send');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode([
                'api_key' => $key, 'to' => ltrim($phone, '+'), 'from' => env('TERMII_SENDER_ID', 'Foodstuff'),
                'sms' => $message, 'type' => 'plain', 'channel' => 'generic',
            ]),
        ]);
        $res = curl_exec($ch);
        if ($res === false) log_line('sms', 'send failed: ' . curl_error($ch));
        curl_close($ch);
    }
}
