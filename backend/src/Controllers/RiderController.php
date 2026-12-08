<?php
declare(strict_types=1);

/**
 * The rider app: a rider sees only the deliveries given to them. The customer's phone and house are
 * shown while the delivery is open and hidden again once it's done.
 */
final class RiderController
{
    private static function me(): array
    {
        $u = Auth::requirePerm('deliveries');
        $r = one('SELECT * FROM riders WHERE user_id = ?', [$u['id']]) ?? abort(403, 'Your rider profile isn’t set up yet. Ask dispatch.');
        if (!(int) $r['active']) abort(403, 'Your rider account is paused. Ask dispatch.');
        return [$u, $r];
    }

    private static function row(array $o, bool $open): array
    {
        $a = json_decode($o['address_json'], true);
        $items = all('SELECT i.name, i.measure, i.qty, s.short_name, s.market FROM order_items i JOIN stalls s ON s.id = i.stall_id WHERE i.order_id = ? ORDER BY s.id', [$o['id']]);
        $events = array_column(all('SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id', [$o['id']]), null, 'note');
        $out = ['id' => (int) $o['id'], 'ref' => $o['ref'], 'status' => $o['status'], 'dispatch_no' => $o['dispatch_no'],
            'delivery_slot' => $o['delivery_slot'], 'delivered_at' => $o['delivered_at'],
            'picked_up' => isset($events['Picked up from the stores']), 'arrived' => isset($events['Rider has arrived']),
            'items' => array_map(fn($i) => ['name' => $i['name'], 'measure' => $i['measure'], 'qty' => (int) $i['qty'], 'store' => $i['short_name'], 'market' => $i['market']], $items),
            'item_count' => array_sum(array_column($items, 'qty')),
            'pickup' => array_values(array_unique(array_map(fn($i) => "{$i['short_name']}, {$i['market']}", $items)))];
        if ($open) {
            $hi = "Hi {$a['recipient']}, I'm your Foodstuff rider with order #{$o['ref']}.";
            $out['to'] = ['name' => $a['recipient'], 'phone' => $a['phone'], 'line' => $a['line'], 'area' => $a['area'] ?? null, 'city' => $a['city'],
                'state' => $a['state'], 'landmark' => $a['landmark'] ?? null, 'instructions' => $a['instructions'] ?? null,
                'for_other' => !empty($a['for_other']),
                'call' => 'tel:' . normalize_phone($a['phone']), 'whatsapp' => Notify::wa($a['whatsapp'] ?? $a['phone'], $hi),
                'map' => isset($a['lat']) ? "https://www.google.com/maps/dir/?api=1&destination={$a['lat']},{$a['lng']}" : null];
        } else {
            $out['to'] = ['name' => $a['recipient'], 'area' => $a['area'] ?? null, 'city' => $a['city']];
        }
        return $out;
    }

    public static function deliveries(): array
    {
        [$u, $r] = self::me();
        $open = all("SELECT * FROM orders WHERE rider_id = ? AND status IN ('awaiting_rider','on_the_way') ORDER BY id", [$r['id']]);
        $done = all("SELECT * FROM orders WHERE rider_id = ? AND status = 'delivered' AND delivered_at >= ? ORDER BY delivered_at DESC", [$r['id'], date('Y-m-d 00:00:00')]);
        return ['rider' => ['name' => $r['name'], 'bike_plate' => $r['bike_plate'], 'city' => $r['city']],
            'open' => array_map(fn($o) => self::row($o, true), $open),
            'done_today' => array_map(fn($o) => self::row($o, false), $done)];
    }

    private static function mine(string $id, array $r): array
    {
        $o = one('SELECT * FROM orders WHERE id = ? AND rider_id = ?', [(int) $id, $r['id']]) ?? abort(404, 'Delivery not found.');
        if (!in_array($o['status'], ['awaiting_rider', 'on_the_way'], true)) abort(422, 'This delivery is already finished.');
        return $o;
    }

    /** Picked up / Arrived: the customer gets a push + in-app note; "arrived" also texts them. */
    public static function step(string $id): array
    {
        [$u, $r] = self::me();
        $o = self::mine($id, $r);
        $d = validate(['step' => 'required,in:picked_up|arrived']);
        $a = json_decode($o['address_json'], true);
        if ($d['step'] === 'picked_up') {
            Orders::event((int) $o['id'], 'on_the_way', 'Picked up from the stores');
            Notify::user((int) $o['user_id'], 'order', 'Your order is on the road', "{$r['name']} has picked up order #{$o['ref']} and is heading to you.", "/orders/{$o['ref']}");
        } else {
            Orders::event((int) $o['id'], 'on_the_way', 'Rider has arrived');
            Notify::user((int) $o['user_id'], 'order', 'Your rider is outside', "{$r['name']} is at your address with order #{$o['ref']}. Have code {$o['delivery_code']} ready.", "/orders/{$o['ref']}");
            Notify::sms(normalize_phone($a['phone']), "Foodstuff: {$r['name']} is outside with order #{$o['ref']}. Give them code {$o['delivery_code']}.");
        }
        return self::deliveries();
    }

    /** Delivered, only with the customer's 4-digit code (proves the right person got it). */
    public static function deliver(string $id): array
    {
        [$u, $r] = self::me();
        rate_limit('deliver:' . $u['id'] . ':' . (int) $id, 6, 900, 'Too many wrong codes. Call dispatch.');
        $o = self::mine($id, $r);
        $code = preg_replace('/\D/', '', (string) input('code', ''));
        if (!hash_equals((string) $o['delivery_code'], $code)) abort(422, 'That code is not right. Ask the customer for the code in their SMS or app.', ['code' => 'Wrong code']);
        Orders::delivered($o, "Delivered by {$r['name']} (code checked)");
        return self::deliveries();
    }
}
