<?php
declare(strict_types=1);

final class OrderController
{
    /** Guests can price their basket and see the full checkout. */
    public static function quote(): array
    {
        $state = input('state');
        return Orders::quote((array) input('items', []), input('promo_code'), Auth::user(), Locations::isState($state) ? $state : null);
    }

    /** Placing an order (the Pay button) requires an account with a verified phone. */
    public static function store(): array
    {
        $user = Auth::requireVerified();
        $order = Orders::create($user, body());

        if ($order['payment_method'] === 'wallet') {
            tx(function () use ($user, $order) {
                $fresh = one('SELECT wallet_balance FROM users WHERE id = ?', [$user['id']]);
                if ($fresh['wallet_balance'] < $order['total']) abort(422, 'Your wallet balance is not enough for this order.');
                q('UPDATE users SET wallet_balance = wallet_balance - ? WHERE id = ?', [$order['total'], $user['id']]);
                insert('wallet_transactions', ['user_id' => $user['id'], 'amount' => -$order['total'],
                    'reason' => "Payment for #{$order['ref']}", 'created_at' => now()]);
            });
            $order = Orders::markPaid($order, 'Foodstuff wallet');
            return ['order' => Orders::present($order), 'paid' => true];
        }
        return self::startPaystack($order, $user);
    }

    private static function startPaystack(array $order, array $user): array
    {
        $init = Paystack::initialize($order, $user);
        update('orders', ['paystack_ref' => $init['reference']], 'id = :id', ['id' => $order['id']]);
        return ['order' => Orders::present(one('SELECT * FROM orders WHERE id = ?', [$order['id']])),
            'authorization_url' => $init['authorization_url'], 'reference' => $init['reference'], 'test_mode' => $init['test_mode']];
    }

    /** Retry payment for an unpaid order. */
    public static function pay(string $ref): array
    {
        $user = Auth::requireVerified();
        $order = one('SELECT * FROM orders WHERE ref = ? AND user_id = ?', [$ref, $user['id']]) ?? abort(404, 'Order not found.');
        if ($order['payment_status'] === 'paid') abort(422, 'This order is already paid.');
        return self::startPaystack($order, $user);
    }

    public static function index(): array
    {
        $user = Auth::require();
        $rows = all("SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 50", [$user['id']]);
        return ['orders' => array_map(fn($o) => Orders::present($o, false), $rows)];
    }

    public static function show(string $ref): array
    {
        $user = Auth::require();
        $o = one('SELECT * FROM orders WHERE ref = ? AND user_id = ?', [$ref, $user['id']]) ?? abort(404, 'Order not found.');
        return ['order' => Orders::present($o)];
    }
}
