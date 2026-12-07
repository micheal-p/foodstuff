<?php
declare(strict_types=1);

/**
 * In-app notifications, plus SMS hooks.
 * SMS is logged to storage/app.log until an SMS provider (e.g. Termii) is configured.
 */
final class Notify
{
    public static function user(int $userId, string $kind, string $title, string $body, ?string $link = null, ?string $image = null): void
    {
        insert('notifications', [
            'user_id' => $userId, 'kind' => $kind, 'title' => $title, 'body' => $body,
            'link' => $link, 'image' => $image, 'created_at' => now(),
        ]);
    }

    public static function sms(string $phone, string $message): void
    {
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
