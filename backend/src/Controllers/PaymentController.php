<?php
declare(strict_types=1);

final class PaymentController
{
    /** Called by the frontend when Paystack redirects back (callback_url). */
    public static function verify(): array
    {
        $user = Auth::require();
        $reference = (string) input('reference', '');
        $order = one('SELECT * FROM orders WHERE paystack_ref = ? AND user_id = ?', [$reference, $user['id']]) ?? abort(404, 'Payment not found.');
        if ($order['payment_status'] === 'paid') return ['paid' => true, 'order' => Orders::present($order)];

        $result = Paystack::verify($reference, (bool) input('test_confirm', false));
        if ($result['paid']) {
            if ($result['amount'] !== null && $result['amount'] < (int) $order['total']) {
                log_line('paystack', "Amount mismatch for {$order['ref']}: got {$result['amount']}");
                abort(422, 'The amount paid does not match this order. Our team has been alerted.');
            }
            $order = Orders::markPaid($order, 'Paystack');
        } elseif (input('test_confirm') !== null && !Paystack::enabled()) {
            update('orders', ['payment_status' => 'failed'], 'id = :id', ['id' => $order['id']]);
            $order = one('SELECT * FROM orders WHERE id = ?', [$order['id']]);
        }
        return ['paid' => $result['paid'], 'order' => Orders::present($order), 'test_mode' => !Paystack::enabled()];
    }

    /** Paystack webhook: the reliable source of truth, even if the customer closes the browser. */
    public static function webhook(): array
    {
        $raw = file_get_contents('php://input') ?: '';
        if (!Paystack::validWebhook($raw, $_SERVER['HTTP_X_PAYSTACK_SIGNATURE'] ?? '')) abort(401, 'Invalid signature.');
        $event = json_decode($raw, true) ?: [];
        if (($event['event'] ?? '') === 'charge.success') {
            $ref = $event['data']['reference'] ?? '';
            $order = one('SELECT * FROM orders WHERE paystack_ref = ?', [$ref]);
            if ($order && (int) ($event['data']['amount'] ?? 0) >= (int) $order['total'] * 100) Orders::markPaid($order, 'Paystack');
        }
        return ['ok' => true];
    }

    public static function config(): array
    {
        return ['test_mode' => !Paystack::enabled(), 'public_key' => env('PAYSTACK_PUBLIC_KEY')];
    }
}
