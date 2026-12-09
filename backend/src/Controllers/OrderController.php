<?php
declare(strict_types=1);

final class OrderController
{
    /** Guests can price their basket and see the full checkout. */
    public static function quote(): array
    {
        $state = input('state');
        $state = Locations::isState($state) ? $state : null;
        // Where it goes: a saved address, a pin/area sent by the checkout, or the area chosen in the location picker.
        $to = null; $u = Auth::user();
        if (($id = (int) input('address_id')) && $u) $to = one('SELECT * FROM addresses WHERE id = ? AND user_id = ?', [$id, $u['id']]);
        if (!$to && is_array($t = input('to'))) {
            [$lat, $lng] = Orders::pin($t['lat'] ?? null, $t['lng'] ?? null);
            $to = ['lat' => $lat, 'lng' => $lng, 'exact' => !empty($t['exact']), 'area' => $t['area'] ?? null, 'city' => $t['city'] ?? null, 'state' => $state];
        }
        return Orders::quote((array) input('items', []), input('promo_code'), $u, $state, Delivery::target($to));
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

    /**
     * Guest checkout: no account needed. Name, WhatsApp number and (optional) email, then straight to Paystack.
     * Each guest order gets its own private guest login (so they can see the order page and pay again), never
     * someone else's account. Ticking "create an account" makes a normal account with their password instead.
     */
    public static function guest(): array
    {
        rate_limit('guest-order:' . client_ip(), 12, 600, 'Too many orders from this connection. Please wait a few minutes.');
        $in = body();
        $g = is_array($in['guest'] ?? null) ? $in['guest'] : [];
        $name = mb_substr(trim((string) ($g['name'] ?? '')), 0, 120);
        $digits = preg_replace('/\D/', '', (string) ($g['whatsapp'] ?? ''));
        $email = strtolower(trim((string) ($g['email'] ?? '')));
        $create = !empty($g['create_account']);
        $errors = [];
        if (mb_strlen($name) < 2) $errors['guest.name'] = 'Enter your name.';
        if (strlen($digits) < 10 || strlen($digits) > 14) $errors['guest.whatsapp'] = 'Enter your WhatsApp number, e.g. 0803 000 0000.';
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) $errors['guest.email'] = 'Enter a valid email, or leave it empty.';
        if ($create && strlen((string) ($g['password'] ?? '')) < 8) $errors['guest.password'] = 'Use at least 8 characters.';
        if ($errors) abort(422, 'Please check your details.', $errors);
        $phone = normalize_phone($digits);
        if (($in['payment_method'] ?? 'paystack') !== 'paystack') abort(422, 'Pay with Paystack.');
        if ($create) {
            if (one('SELECT id FROM users WHERE phone = ?', [$phone])) abort(409, 'This number already has an account. Sign in to order, or untick “create an account”.', ['guest.whatsapp' => 'Already has an account', 'code' => 'account_exists']);
            if ($email !== '' && one('SELECT id FROM users WHERE LOWER(email) = ?', [$email])) abort(409, 'This email already has an account. Sign in to order, or untick “create an account”.', ['guest.email' => 'Already has an account', 'code' => 'account_exists']);
        }
        // The address belongs to whoever receives it; default to the guest.
        if (isset($in['address']) && is_array($in['address'])) {
            $in['address']['recipient'] = trim((string) ($in['address']['recipient'] ?? '')) ?: $name;
            $in['address']['phone'] = trim((string) ($in['address']['phone'] ?? '')) ?: $phone;
        }
        unset($in['address_id']); $in['save_address'] = $create;
        $emailFree = $email !== '' && !one('SELECT id FROM users WHERE LOWER(email) = ?', [$email]);
        $id = insert('users', [
            'name' => $name, 'phone' => $create ? $phone : 'g' . bin2hex(random_bytes(8)), 'whatsapp' => $phone,
            'email' => $emailFree ? $email : null,
            'password_hash' => password_hash($create ? (string) $g['password'] : bin2hex(random_bytes(16)), PASSWORD_DEFAULT),
            'role' => 'customer', 'is_guest' => $create ? 0 : 1, 'created_at' => now(),
        ]);
        $user = one('SELECT * FROM users WHERE id = ?', [$id]);
        try {
            $order = Orders::create($user, $in);
        } catch (Throwable $e) {
            q('DELETE FROM users WHERE id = ? AND NOT EXISTS (SELECT 1 FROM orders WHERE user_id = ?)', [$id, $id]);
            throw $e;
        }
        log_line('orders', "guest order {$order['ref']} user=$id" . ($create ? ' (new account)' : ''));
        return self::startPaystack($order, $user) + ['token' => Auth::issueToken($id), 'user' => Auth::publicUser($user)];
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
        $user = Auth::require(); // the order exists already: paying for it needs no extra checks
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

    /**
     * Track an order by its ID (e.g. FS-16255), no sign-in needed. The phone number on the order (account or
     * delivery phone) must match, so nobody can look up someone else's order by guessing IDs.
     * The owner (signed in) can skip the phone. Shows status and timeline, never the address or delivery code.
     */
    public static function track(): array
    {
        $ref = strtoupper(preg_replace('/[^A-Za-z0-9-]/', '', (string) input('ref', '')));
        if (preg_match('/^\d{5}$/', $ref)) $ref = "FS-$ref";
        if (!preg_match('/^FS-\d{5}$/', $ref)) abort(422, 'Enter your order ID, e.g. FS-16255.', ['ref' => 'Invalid order ID']);

        // Slow down guessing: at most 10 lookups a minute per visitor.
        rate_limit('track:' . client_ip(), 10, 60);
        $me = Auth::user();
        $phone = trim((string) input('phone', ''));
        if (!$me && $phone === '') abort(422, 'Enter the phone number used for this order.', ['phone' => 'Required']);

        $o = one('SELECT o.*, u.phone user_phone FROM orders o JOIN users u ON u.id = o.user_id WHERE o.ref = ?', [$ref]);
        $owner = $o && $me && (int) $me['id'] === (int) $o['user_id'];
        if ($o && !$owner) {
            // Not your order (or not signed in): the phone must match. A missing phone looks the same as a wrong one.
            $given = $phone !== '' ? normalize_phone($phone) : '';
            $addr = json_decode($o['address_json'], true);
            $ok = $given !== '' && (hash_equals($o['user_phone'], $given)
                || (!empty($addr['phone']) && hash_equals(normalize_phone((string) $addr['phone']), $given)));
            if (!$ok) $o = null;
        }
        if (!$o) abort(404, 'We couldn’t find an order with that ID and phone number.');

        $full = Orders::present($o);
        $a = $full['address'];
        return ['order' => [
            'ref' => $full['ref'], 'status' => $full['status'], 'status_label' => $full['status_label'],
            'payment_status' => $full['payment_status'], 'created_at' => $full['created_at'], 'paid_at' => $full['paid_at'],
            'delivery_slot' => $full['delivery_slot'], 'total' => $full['total'],
            'area' => implode(', ', array_filter([$a['area'] ?? null, $a['city'] ?? null, $a['state'] ?? null])),
            'stores' => array_map(fn($g) => ['name' => $g['stall']['name'], 'image' => $g['stall']['image'],
                'items' => array_sum(array_column($g['items'], 'qty'))], $full['groups']),
            'item_count' => array_sum(array_map(fn($g) => array_sum(array_column($g['items'], 'qty')), $full['groups'])),
            'timeline' => $full['timeline'],
            'rider' => $full['rider'] ? ['name' => $full['rider']['name'], 'rating' => $full['rider']['rating'], 'photo' => $full['rider']['photo']] : null,
            'dispatch_no' => $full['dispatch_no'],
        ], 'owner' => $owner];
    }

    /** Signed-in customer: latest orders + products they've bought before (for Home and Account). */
    public static function recent(): array
    {
        $user = Auth::require();
        // Orders on their way come first, so the delivery code is always one tap from the home page.
        $orders = all("SELECT * FROM orders WHERE user_id = ? ORDER BY CASE WHEN status IN ('paid','packing','awaiting_rider','on_the_way') THEN 0 ELSE 1 END, id DESC LIMIT 3", [$user['id']]);
        $ids = array_column(all("SELECT i.product_id, MAX(o.id) last FROM order_items i JOIN orders o ON o.id = i.order_id
            WHERE o.user_id = ? AND o.payment_status = 'paid' GROUP BY i.product_id ORDER BY last DESC LIMIT 10", [$user['id']]), 'product_id');
        $products = CatalogController::cardsByIds(array_map('intval', $ids));
        $state = CatalogController::state();
        if ($state && Locations::served($state)) $products = array_values(array_filter($products, fn($p) => $p['delivers']));
        $active = one("SELECT COUNT(*) c FROM orders WHERE user_id = ? AND status IN ('paid','packing','awaiting_rider','on_the_way')", [$user['id']]);
        return ['orders' => array_map(fn($o) => Orders::present($o, false), $orders), 'buy_again' => $products, 'active_count' => (int) $active['c']];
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
                    'measure' => $v['measure'], 'price' => (int) $v['price'], 'image' => img_url($v['image']),
                    'stall' => ['id' => (int) $v['stall_id'], 'name' => $v['stall_name'], 'short_name' => $v['short_name'], 'slug' => $v['stall_slug'], 'image' => img_url($v['stall_image'])]] : null,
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
