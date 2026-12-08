<?php
declare(strict_types=1);

/**
 * Everything we send (email, push, SMS) goes through this queue, so a slow mail server never slows a page
 * and a failed message is tried again (after 2, 4, 8, 16 minutes) instead of being lost.
 * Sent by `php bin/worker.php` (cron every minute) and, as a fallback, a few at the end of each request.
 */
final class Outbox
{
    private const MAX_ATTEMPTS = 5;

    public static function queue(string $channel, string $recipient, array $body, array $opts = []): int
    {
        return insert('outbox', [
            'channel' => $channel, 'recipient' => mb_substr($recipient, 0, 500), 'user_id' => $opts['user_id'] ?? null,
            'subject' => isset($body['subject']) ? mb_substr((string) $body['subject'], 0, 200) : null,
            'body' => json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'broadcast_id' => $opts['broadcast_id'] ?? null, 'send_after' => $opts['send_after'] ?? now(), 'created_at' => now(),
        ]);
    }

    /** Send what's due. Only one sender runs at a time (file lock), so nothing goes out twice. */
    public static function run(int $limit = 50, float $seconds = 20.0): array
    {
        $lock = fopen(BASE_PATH . '/storage/outbox.lock', 'c');
        if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return ['sent' => 0, 'failed' => 0, 'busy' => true];
        $start = microtime(true); $sent = 0; $failed = 0;
        try {
            // Anything stuck in "sending" (a crash mid-send) goes back in the queue.
            q("UPDATE outbox SET status = 'queued' WHERE status = 'sending' AND send_after < ?", [date('Y-m-d H:i:s', time() - 600)]);
            foreach (all("SELECT * FROM outbox WHERE status = 'queued' AND send_after <= ? ORDER BY id LIMIT $limit", [now()]) as $m) {
                if (microtime(true) - $start > $seconds) break;
                update('outbox', ['status' => 'sending', 'attempts' => $m['attempts'] + 1], 'id = :id', ['id' => $m['id']]);
                try {
                    $result = self::deliver($m);
                    update('outbox', ['status' => $result === 'gone' ? 'failed' : 'sent', 'sent_at' => now(), 'last_error' => $result === 'gone' ? 'unsubscribed' : null], 'id = :id', ['id' => $m['id']]);
                    $result === 'gone' ? $failed++ : $sent++;
                } catch (Throwable $e) {
                    $n = (int) $m['attempts'] + 1;
                    $final = $n >= self::MAX_ATTEMPTS;
                    update('outbox', ['status' => $final ? 'failed' : 'queued', 'last_error' => mb_substr($e->getMessage(), 0, 250),
                        'send_after' => date('Y-m-d H:i:s', time() + 60 * 2 ** $n)], 'id = :id', ['id' => $m['id']]);
                    if ($final) { $failed++; log_line('outbox', "gave up #{$m['id']} ({$m['channel']}): " . $e->getMessage()); }
                }
            }
        } finally {
            flock($lock, LOCK_UN); fclose($lock);
        }
        return ['sent' => $sent, 'failed' => $failed];
    }

    private static function deliver(array $m): string
    {
        $b = json_decode($m['body'], true) ?: [];
        switch ($m['channel']) {
            case 'email':
                Mailer::send(['to' => $m['recipient'], 'subject' => $b['subject'], 'html' => $b['html'], 'text' => $b['text'], 'unsubscribe' => $b['unsubscribe'] ?? null]);
                return 'sent';
            case 'push':
                $sub = one('SELECT * FROM push_subscriptions WHERE id = ?', [(int) $m['recipient']]);
                if (!$sub) return 'gone';
                $r = WebPush::send($sub, $b);
                if ($r === 'gone') q('DELETE FROM push_subscriptions WHERE id = ?', [$sub['id']]);
                else update('push_subscriptions', ['last_used_at' => now()], 'id = :id', ['id' => $sub['id']]);
                return $r;
            case 'sms':
                Notify::smsNow($m['recipient'], (string) $b['text']);
                return 'sent';
        }
        throw new RuntimeException('Unknown channel ' . $m['channel']);
    }

    /** After the page has been sent to the browser, send a few queued messages (for hosts without cron). */
    public static function afterResponse(): void
    {
        if (env('OUTBOX_INLINE', '1') !== '1' || !one("SELECT id FROM outbox WHERE status = 'queued' AND send_after <= ? LIMIT 1", [now()])) return;
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
        try { self::run(10, 5.0); } catch (Throwable $e) { log_line('outbox', $e->getMessage()); }
    }
}
