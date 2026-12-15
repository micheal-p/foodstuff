<?php
declare(strict_types=1);

/**
 * Paystack integration.
 * With PAYSTACK_SECRET_KEY set, this talks to the real Paystack API.
 * Without it (local development), payments go through a clearly-labelled test page in the app.
 */
final class Paystack
{
    public static function enabled(): bool { return (bool) env('PAYSTACK_SECRET_KEY'); }

    private static function call(string $method, string $path, ?array $payload = null): array
    {
        $ch = curl_init('https://api.paystack.co' . $path);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_HTTPHEADER => [
                'Authorization: Bearer ' . env('PAYSTACK_SECRET_KEY'),
                'Content-Type: application/json',
            ],
        ]);
        if ($payload !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
        $raw = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($raw === false) abort(502, 'Could not reach Paystack: ' . $err);
        $data = json_decode($raw, true) ?: [];
        if ($status >= 400 || empty($data['status'])) {
            log_line('paystack', "$method $path -> $status $raw");
            abort(502, $data['message'] ?? 'Paystack returned an error.');
        }
        return $data['data'] ?? [];
    }

    /** Returns ['authorization_url' => ..., 'reference' => ...]. */
    public static function initialize(array $order, array $user): array
    {
        $reference = $order['ref'] . '-' . bin2hex(random_bytes(3));
        $callback = rtrim(env('FRONTEND_URL', 'http://localhost:5173'), '/') . '/payment/callback';
        if (!self::enabled()) {
            return ['authorization_url' => $callback . '?reference=' . urlencode($reference) . '&test=1', 'reference' => $reference, 'test_mode' => true];
        }
        $email = $user['email'] ?: (preg_replace('/\D/', '', (string) ($user['whatsapp'] ?: $user['phone'])) . '@customers.foodstuffng.com');
        $data = self::call('POST', '/transaction/initialize', [
            'email' => $email,
            'amount' => $order['total'] * 100,          // kobo
            'currency' => 'NGN',
            'reference' => $reference,
            'callback_url' => $callback,
            'channels' => ['card', 'bank_transfer', 'ussd', 'bank'],
            'metadata' => ['order_ref' => $order['ref'], 'customer' => $user['name']],
        ]);
        return ['authorization_url' => $data['authorization_url'], 'reference' => $data['reference'], 'test_mode' => false];
    }

    /** Returns ['paid' => bool, 'amount' => naira]. */
    public static function verify(string $reference, bool $testConfirm = false): array
    {
        if (!self::enabled()) {
            if (!is_local()) abort(500, 'Paystack is not configured.');
            return ['paid' => $testConfirm, 'amount' => null];
        }
        $data = self::call('GET', '/transaction/verify/' . rawurlencode($reference));
        return ['paid' => ($data['status'] ?? '') === 'success', 'amount' => intdiv((int) ($data['amount'] ?? 0), 100)];
    }

    /** Refund a paid transaction back to the customer's card or bank (guests have no wallet to refund to). */
    public static function refund(string $reference, int $naira): bool
    {
        if (!self::enabled()) { log_line('paystack', "test refund $reference ₦$naira"); return true; }
        try {
            self::call('POST', '/refund', ['transaction' => $reference, 'amount' => $naira * 100]);
            return true;
        } catch (Throwable $e) {
            log_line('paystack', "refund failed $reference: " . $e->getMessage());
            return false;
        }
    }

    public static function validWebhook(string $raw, string $signature): bool
    {
        // Newer Paystack dashboards show a separate "Webhook signing secret"; older accounts sign with the secret key.
        foreach ([env('PAYSTACK_WEBHOOK_SECRET'), env('PAYSTACK_SECRET_KEY')] as $secret) {
            if ($secret && $signature !== '' && hash_equals(hash_hmac('sha512', $raw, (string) $secret), $signature)) return true;
        }
        return false;
    }
}
