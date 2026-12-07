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
        $rows = all("SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 200", [$user['id']]);
        $stats = one("SELECT COUNT(*) n, COALESCE(SUM(total),0) spent, MIN(paid_at) since FROM orders WHERE user_id = ? AND payment_status = 'paid'", [$user['id']]);
        $saved = one("SELECT COALESCE(SUM(discount),0) d FROM orders WHERE user_id = ? AND payment_status = 'paid'", [$user['id']]);
        return ['orders' => array_map(fn($o) => Orders::present($o, false), $rows),
            'stats' => ['orders' => (int) $stats['n'], 'spent' => (int) $stats['spent'], 'saved' => (int) $saved['d'], 'since' => $stats['since']]];
    }

    /** "Buy again": today's price and stock for each item of a past order. */
    public static function reorder(string $ref): array
    {
        $user = Auth::require();
        $o = one('SELECT id FROM orders WHERE ref = ? AND user_id = ?', [$ref, $user['id']]) ?? abort(404, 'Order not found.');
        $lines = [];
        foreach (all('SELECT * FROM order_items WHERE order_id = ?', [$o['id']]) as $it) {
            $v = one("SELECT v.*, p.name, p.slug, p.image, p.status, s.id stall_id, s.name stall_name, s.short_name, s.slug stall_slug, s.image stall_image, s.active
                FROM product_variants v JOIN products p ON p.id = v.product_id JOIN stalls s ON s.id = p.stall_id WHERE v.id = ?", [$it['variant_id']]);
            $ok = $v && $v['status'] === 'live' && $v['active'] && $v['stock'] > 0;
            $lines[] = ['name' => $it['name'], 'measure' => $it['measure'], 'qty' => (int) $it['qty'], 'available' => (bool) $ok,
                'line' => $ok ? ['variant_id' => (int) $v['id'], 'product_id' => (int) $v['product_id'], 'name' => $v['name'], 'slug' => $v['slug'],
                    'measure' => $v['measure'], 'price' => (int) $v['price'], 'image' => asset_url($v['image']),
                    'stall' => ['id' => (int) $v['stall_id'], 'name' => $v['stall_name'], 'short_name' => $v['short_name'], 'slug' => $v['stall_slug'], 'image' => asset_url($v['stall_image'])]] : null,
                'qty_available' => $ok ? min((int) $it['qty'], (int) $v['stock']) : 0];
        }
        return ['lines' => $lines];
    }

    public static function show(string $ref): array
    {
        $user = Auth::require();
        $o = one('SELECT * FROM orders WHERE ref = ? AND user_id = ?', [$ref, $user['id']]) ?? abort(404, 'Order not found.');
        return ['order' => Orders::present($o)];
    }
}
