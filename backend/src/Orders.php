<?php
declare(strict_types=1);

final class Orders
{
    public const STATUS_LABELS = [
        'pending_payment' => 'Awaiting payment',
        'paid' => 'Order confirmed',
        'packing' => 'Packing',
        'awaiting_rider' => 'Awaiting rider',
        'on_the_way' => 'On the way',
        'delivered' => 'Delivered',
        'cancelled' => 'Cancelled',
    ];

    /** What the client's team calls each stage in the back office. */
    public const ADMIN_LABELS = [
        'pending_payment' => 'Unpaid', 'paid' => 'New', 'packing' => 'Buying', 'awaiting_rider' => 'Bought · needs rider',
        'on_the_way' => 'On Delivery', 'delivered' => 'Delivered', 'cancelled' => 'Cancelled',
    ];

    public const FLOW = ['paid', 'packing', 'awaiting_rider', 'on_the_way', 'delivered'];

    public static function deliveryFeePerStall(): int { return (int) env('DELIVERY_FEE_PER_STALL', '1500'); }
    public static function serviceFee(): int { return Settings::int('SERVICE_FEE'); }

    /**
     * Price a basket on the server. Prices from the client are never trusted.
     * @param array $items [['variant_id' => int, 'qty' => int], ...]
     */
    /** A map pin from the client, or [null, null]. Only points inside Nigeria are accepted. */
    public static function pin(mixed $lat, mixed $lng): array
    {
        if (!is_numeric($lat) || !is_numeric($lng)) return [null, null];
        $lat = round((float) $lat, 6); $lng = round((float) $lng, 6);
        return ($lat >= 4.0 && $lat <= 14.0 && $lng >= 2.6 && $lng <= 14.8) ? [$lat, $lng] : [null, null];
    }

    /** @param array|null $to where to deliver (Delivery::target): prices delivery by distance from each store. */
    public static function quote(array $items, ?string $promo, ?array $user, ?string $state = null, ?array $to = null): array
    {
        // A basket line is a unit (variant), or a unit bought in a sale (variant + sale item).
        $qtys = []; $vids = [];
        foreach ($items as $it) {
            $vid = (int) ($it['variant_id'] ?? 0);
            $sid = (int) ($it['sale_item_id'] ?? 0);
            $qty = max(1, min(99, (int) ($it['qty'] ?? 1)));
            if ($vid) { $qtys["$vid|$sid"] = ($qtys["$vid|$sid"] ?? 0) + $qty; $vids[$vid] = true; }
        }
        if (!$qtys) abort(422, 'Your basket is empty.');

        $in = implode(',', array_fill(0, count($vids), '?'));
        $rows = all("SELECT v.id variant_id, v.measure, COALESCE(NULLIF(v.price_max, 0), v.price) price, v.price price_min, v.stock, p.id product_id, p.name, p.slug, p.image,
                p.status, p.delivery_min, p.delivery_max, p.delivery_zones, s.id stall_id, s.name stall_name, s.short_name, s.image stall_image, s.slug stall_slug, s.active, s.lat stall_lat, s.lng stall_lng, s.city stall_city
            FROM product_variants v JOIN products p ON p.id = v.product_id JOIN stalls s ON s.id = p.stall_id
            WHERE v.id IN ($in)", array_keys($vids));
        $byVariant = []; foreach ($rows as $r) $byVariant[(int) $r['variant_id']] = $r;

        $groups = []; $subtotal = 0; $problems = [];
        foreach ($qtys as $key => $qty) {
            [$vid, $saleItemId] = array_map('intval', explode('|', $key));
            $r = $byVariant[$vid] ?? null;
            if (!$r) continue;
            $delivers = Locations::delivers($r['delivery_zones'], $state);
            $available = $r['status'] === 'live' && $r['active'] && $r['stock'] >= $qty && $delivers;
            $price = (int) $r['price']; $sale = null; $why = null;
            if ($saleItemId) {
                // Sale price only while the sale is on and there are enough left: checked here, never trusted from the browser.
                $si = Sales::liveItem($saleItemId, $vid);
                if (!$si) { $available = false; $why = 'The sale has ended. Remove it and add it again at today’s price.'; }
                elseif ($si['remaining'] < $qty) { $available = false; $why = $si['remaining'] > 0 ? "Only {$si['remaining']} left in {$si['sale_name']}" : "Sold out in {$si['sale_name']}"; }
                else { $price = (int) $si['price']; $sale = ['id' => (int) $si['id'], 'name' => $si['sale_name'], 'slug' => $si['sale_slug'], 'was' => (int) $r['price']]; }
            }
            if (!$available) {
                $problems[] = ['variant_id' => $vid, 'sale_item_id' => $saleItemId ?: null, 'name' => $r['name'],
                    'message' => $why ?? (!$delivers ? "{$r['short_name']} doesn't deliver to $state yet" : ($r['stock'] > 0 ? "Only {$r['stock']} left" : 'Sold out'))];
            }
            $line = [
                'variant_id' => $vid, 'sale_item_id' => $saleItemId ?: null, 'sale' => $sale, 'product_id' => (int) $r['product_id'],
                'name' => $r['name'], 'slug' => $r['slug'], 'measure' => $r['measure'],
                'image' => img_url($r['image']), 'price' => $price, 'price_min' => $sale ? $price : (int) $r['price_min'], 'qty' => $qty,
                'line_total' => $price * $qty, 'stock' => (int) $r['stock'], 'available' => $available, 'delivers' => $delivers,
            ];
            $sid = (int) $r['stall_id'];
            $groups[$sid] ??= ['stall' => ['id' => $sid, 'name' => $r['stall_name'], 'short_name' => $r['short_name'],
                'slug' => $r['stall_slug'], 'image' => img_url($r['stall_image']), 'city' => $r['stall_city']], 'items' => [], 'delivery_min' => 0, 'delivery_max' => 0,
                'point' => ['id' => $sid, 'lat' => $r['stall_lat'], 'lng' => $r['stall_lng']]];
            $groups[$sid]['items'][] = $line;
            $groups[$sid]['delivery_min'] = max($groups[$sid]['delivery_min'], (int) $r['delivery_min']);
            $groups[$sid]['delivery_max'] = max($groups[$sid]['delivery_max'], (int) $r['delivery_max']);
            $subtotal += $line['line_total'];
        }
        $deliveryFee = 0;
        if ($to && $state && empty($to['state'])) $to['state'] = $state;
        $surge = Delivery::surge($to['state'] ?? $state);
        foreach ($groups as &$g) {
            $g['delivery_label'] = delivery_label($g['delivery_min'], $g['delivery_max']);
            $d = Delivery::fee($g['point'], $to);
            $g['delivery_base'] = $d['fee'];
            $g['delivery_fee'] = Delivery::withSurge($d['fee'], $surge);
            $g['distance_km'] = $d['km']; $g['intercity'] = $d['intercity']; $g['delivery_area'] = $d['area'];
            $g['delivery_source'] = $d['source'];
            $g['delivery_fee'] = self::clampFee($g['delivery_fee']);
            $deliveryFee += $g['delivery_fee'];
            unset($g['point']);
        }
        unset($g);
        $serviceFee = $subtotal > 0 ? self::serviceFee() : 0;
        $discount = 0; $promoInfo = null;

        if ($promo) {
            $code = one('SELECT * FROM promo_codes WHERE code = ? AND active = 1', [strtoupper(trim($promo))]);
            $eligible = (bool) $code;
            if ($code && $code['first_order_only'] && $user) {
                $eligible = !one("SELECT id FROM orders WHERE user_id = ? AND payment_status = 'paid' LIMIT 1", [$user['id']]);
            }
            if (!$eligible) {
                $promoInfo = ['code' => strtoupper($promo), 'valid' => false,
                    'message' => $code ? 'This code is for first orders only.' : 'This promo code is not valid.'];
            } else {
                $discount = match ($code['kind']) {
                    'free_delivery' => $deliveryFee,
                    'percent' => intdiv($subtotal * (int) $code['value'], 100),
                    'amount' => min($subtotal, (int) $code['value']),
                    default => 0,
                };
                $promoInfo = ['code' => $code['code'], 'valid' => true, 'kind' => $code['kind'],
                    'message' => $code['kind'] === 'free_delivery' ? 'Free delivery applied' : 'Discount applied'];
            }
        }

        return [
            'groups' => array_values($groups),
            'subtotal' => $subtotal,
            'delivery_fee' => $deliveryFee,
            'service_fee' => $serviceFee,
            'discount' => $discount,
            'total' => max(0, $subtotal + $deliveryFee + $serviceFee - $discount),
            'promo' => $promoInfo,
            'problems' => $problems,
            'item_count' => array_sum($qtys),
            'state' => $state,
            // exact: priced to the customer's pin. Otherwise an estimate from their area until they add the address.
            'delivery_basis' => !$groups || !array_filter($groups, fn($g) => $g['delivery_source'] !== 'flat') ? 'flat' : (!empty($to['exact']) ? 'exact' : 'estimate'),
            'surge' => $surge['on'] ? ['percent' => $surge['percent'], 'amount' => $surge['amount'], 'reason' => implode(', ', $surge['names'])] : null,
        ];
    }

    public static function create(array $user, array $input): array
    {
        [$address, $saveAddress] = self::resolveAddress($user, $input);
        $quote = self::quote($input['items'] ?? [], $input['promo_code'] ?? null, $user, $address['state'], Delivery::target($address));
        if ($quote['problems']) abort(409, 'Some items in your basket can’t be delivered right now.', ['problems' => $quote['problems']]);
        // Never charge more than the customer saw: if a surge started meanwhile, show the new price first.
        if (isset($input['expected_delivery_fee']) && $quote['delivery_fee'] > (int) $input['expected_delivery_fee']) {
            abort(409, 'Delivery is now ' . '₦' . number_format($quote['delivery_fee']) . ($quote['surge'] ? " (busy time: {$quote['surge']['reason']})" : '') . '. Check the new total and tap Pay again.',
                ['code' => 'delivery_changed', 'delivery_fee' => $quote['delivery_fee']]);
        }
        $method = ($input['payment_method'] ?? 'paystack') === 'wallet' ? 'wallet' : 'paystack';
        if ($method === 'wallet' && $user['wallet_balance'] < $quote['total']) abort(422, 'Your wallet balance is not enough for this order.');

        $slot = (string) ($input['delivery_slot'] ?? '');
        if (!in_array($slot, self::slots(), true)) {
            $slot = self::slots()[0];
            if (str_starts_with((string) ($input['delivery_slot'] ?? ''), 'Today')) abort(422, 'Same-day delivery closes at 2pm. Choose tomorrow morning.', ['code' => 'slot_closed', 'slots' => self::slots()]);
        }
        return tx(function () use ($user, $input, $quote, $address, $method, $saveAddress, $slot) {
            if ($saveAddress) self::saveAddress($user, $address);
            do { $ref = 'FS-' . random_int(10000, 99999); } while (one('SELECT id FROM orders WHERE ref = ?', [$ref]));
            $orderId = insert('orders', [
                'ref' => $ref, 'user_id' => $user['id'], 'address_json' => json_encode($address),
                'delivery_slot' => $slot,
                'substitution' => in_array($input['substitution'] ?? '', ['swap', 'refund', 'call'], true) ? $input['substitution'] : 'swap',
                'subtotal' => $quote['subtotal'], 'delivery_fee' => $quote['delivery_fee'], 'service_fee' => $quote['service_fee'],
                'discount' => $quote['discount'], 'total' => $quote['total'],
                'promo_code' => ($quote['promo']['valid'] ?? false) ? $quote['promo']['code'] : null,
                'payment_method' => $method, 'delivery_code' => (string) random_int(1000, 9999), 'created_at' => now(),
            ]);
            foreach ($quote['groups'] as $g) foreach ($g['items'] as $it) {
                insert('order_items', [
                    'order_id' => $orderId, 'product_id' => $it['product_id'], 'variant_id' => $it['variant_id'],
                    'stall_id' => $g['stall']['id'], 'name' => $it['name'], 'measure' => $it['measure'],
                    'image' => parse_url((string) $it['image'], PHP_URL_PATH), 'price' => $it['price'], 'qty' => $it['qty'],
                    'sale_item_id' => $it['sale_item_id'] ?? null,
                ]);
            }
            self::event($orderId, 'pending_payment', 'Order created');
            return one('SELECT * FROM orders WHERE id = ?', [$orderId]);
        });
    }

    /** The client's rule: delivery is always between DELIVERY_FEE_FLOOR and DELIVERY_FEE_CAP (₦1,500 – ₦2,500). 0 in .env turns a limit off. */
    public static function clampFee(int $fee): int
    {
        $lo = Settings::int('DELIVERY_FEE_FLOOR'); $hi = Settings::int('DELIVERY_FEE_CAP');
        if ($lo > 0) $fee = max($lo, $fee);
        if ($hi > 0) $fee = min($hi, $fee);
        return $fee;
    }

    /** Delivery times. Order before 2pm (Lagos time): same day. After that: tomorrow morning. */
    public static function slots(?int $hour = null): array
    {
        $hour ??= (int) (new DateTime('now', new DateTimeZone('Africa/Lagos')))->format('G');
        $cut = Settings::int('SAME_DAY_CUTOFF');
        return $hour < $cut ? ['Today (same day)', 'Tomorrow morning'] : ['Tomorrow morning'];
    }

    public const CODE_TRIES = 5;

    /**
     * The customer's 4-digit delivery code is the only way to mark an order delivered. Staff and riders never see it.
     * Guessing is stopped for good: 5 wrong codes lock the order (1 in 2,000 chance to guess), and only an admin
     * can then close it, with a written reason that goes in the activity log.
     */
    public static function checkCode(array $o, string $code, string $who): void
    {
        $tries = (int) (one('SELECT code_tries FROM orders WHERE id = ?', [$o['id']])['code_tries'] ?? 0);
        if ($tries >= self::CODE_TRIES) abort(423, 'This order is locked after too many wrong codes. An admin must check with the customer.', ['code' => 'Locked']);
        $code = preg_replace('/\D/', '', $code);
        if ($code !== '' && hash_equals((string) $o['delivery_code'], $code)) return;
        q('UPDATE orders SET code_tries = code_tries + 1 WHERE id = ?', [$o['id']]);
        $left = self::CODE_TRIES - $tries - 1;
        log_line('orders', "wrong delivery code for #{$o['ref']} by $who ($left left)");
        if ($left <= 0) {
            self::event((int) $o['id'], $o['status'], "Locked: too many wrong delivery codes ($who)");
            abort(423, 'Wrong code. This order is now locked: an admin must check with the customer.', ['code' => 'Locked']);
        }
        abort(422, "That code is not right. $left " . ($left === 1 ? 'try' : 'tries') . ' left before the order locks. Ask the customer for the code in their email or on their order page.', ['code' => 'Wrong code']);
    }

    /** Save a checkout address to the account, unless the same one is already saved. */
    private static function saveAddress(array $user, array $a): void
    {
        $same = one('SELECT id FROM addresses WHERE user_id = ? AND LOWER(line) = LOWER(?) AND LOWER(city) = LOWER(?) AND state = ?',
            [$user['id'], $a['line'], $a['city'], $a['state']]);
        if ($same) {
            // Same place: keep the newest map pin and rider notes so the next order is just as exact.
            $fresh = array_filter(['lat' => $a['lat'] ?? null, 'lng' => $a['lng'] ?? null, 'landmark' => $a['landmark'] ?? null, 'instructions' => $a['instructions'] ?? null, 'area' => $a['area'] ?? null], fn($v) => $v !== null && $v !== '');
            if ($fresh) update('addresses', $fresh, 'id = :id', ['id' => $same['id']]);
            return;
        }
        insert('addresses', [
            'user_id' => $user['id'], 'label' => $a['label'] ?? 'Home', 'recipient' => $a['recipient'],
            'phone' => $a['phone'], 'line' => $a['line'], 'area' => $a['area'] ?? null, 'city' => $a['city'], 'state' => $a['state'],
            'landmark' => $a['landmark'] ?? null, 'instructions' => $a['instructions'] ?? null, 'lat' => $a['lat'] ?? null, 'lng' => $a['lng'] ?? null,
            'is_default' => one('SELECT id FROM addresses WHERE user_id = ?', [$user['id']]) ? 0 : 1, 'created_at' => now(),
        ]);
    }

    /** @return array{0: array, 1: bool} the delivery address, and whether to save it to the account */
    private static function resolveAddress(array $user, array $input): array
    {
        $save = false;
        if (!empty($input['address_id'])) {
            $a = one('SELECT * FROM addresses WHERE id = ? AND user_id = ?', [(int) $input['address_id'], $user['id']]);
            if (!$a) abort(422, 'Choose a delivery address.');
        } else {
            $a = $input['address'] ?? [];
            foreach (['line', 'city', 'state'] as $f) {
                if (empty(trim((string) ($a[$f] ?? '')))) abort(422, 'Please complete your delivery address.', ["address.$f" => 'Required']);
            }
            [$lat, $lng] = self::pin($a['lat'] ?? null, $a['lng'] ?? null);
            $a = array_map(fn($v) => is_string($v) ? mb_substr(trim($v), 0, 255) : $v,
                array_intersect_key($a, array_flip(['label', 'recipient', 'phone', 'line', 'area', 'city', 'state', 'landmark', 'instructions'])));
            $a['lat'] = $lat; $a['lng'] = $lng;
            if (!Locations::served($a['state'])) abort(422, "We don't deliver to {$a['state']} yet.", ['address.state' => 'Not served yet']);
            if ($lat === null) abort(422, 'Put the pin on your exact location on the map, so the rider can find you.', ['address.pin' => 'Required']);
            $save = !empty($input['save_address']);
        }
        // Who receives it: the customer, or someone else (Chowdeck-style "order for someone else").
        $r = $input['recipient'] ?? null;
        $forOther = is_array($r) && !empty($r['for_other']);
        if ($forOther) {
            $name = mb_substr(trim((string) ($r['name'] ?? '')), 0, 120);
            $phone = trim((string) ($r['phone'] ?? ''));
            $errs = [];
            if (mb_strlen($name) < 2) $errs['recipient.name'] = 'Who is receiving it?';
            if (!preg_match('/^\+?[0-9 ]{10,16}$/', $phone)) $errs['recipient.phone'] = 'Enter their phone number.';
            $wa = trim((string) ($r['whatsapp'] ?? ''));
            if ($wa !== '' && !preg_match('/^\+?[0-9 ]{10,16}$/', $wa)) $errs['recipient.whatsapp'] = 'Enter their WhatsApp number, or tick “same number”.';
            $remail = strtolower(trim((string) ($r['email'] ?? '')));
            if ($remail !== '' && (!filter_var($remail, FILTER_VALIDATE_EMAIL) || strlen($remail) > 191)) $errs['recipient.email'] = 'Enter a valid email, or leave it empty.';
            if ($errs) abort(422, 'Add the name and phone number of the person receiving the order.', $errs);
            $a['recipient'] = $name; $a['phone'] = $phone; $a['whatsapp'] = $wa !== '' ? $wa : $phone; $a['email'] = $remail ?: null;
        } else {
            if (empty($input['address_id'])) {
                $a['recipient'] = trim((string) ($a['recipient'] ?? '')) ?: $user['name'];
                $a['phone'] = trim((string) ($a['phone'] ?? '')) ?: $user['phone'];
            }
            // Riders can WhatsApp them: their WhatsApp number, else the phone on the address.
            $a['whatsapp'] = $user['whatsapp'] ?? null ?: $a['phone'];
        }
        return [[
            'label' => $a['label'] ?? 'Home', 'recipient' => $a['recipient'], 'phone' => $a['phone'], 'whatsapp' => $a['whatsapp'] ?? $a['phone'],
            'line' => $a['line'], 'area' => $a['area'] ?? null, 'city' => $a['city'], 'state' => $a['state'] ?? 'Lagos',
            'landmark' => $a['landmark'] ?? null, 'instructions' => $a['instructions'] ?? null,
            'lat' => isset($a['lat']) ? (float) $a['lat'] : null, 'lng' => isset($a['lng']) ? (float) $a['lng'] : null,
            'for_other' => $forOther, 'notify_recipient' => $forOther && !empty($r['notify']), 'email' => $forOther ? ($a['email'] ?? null) : null,
            'ordered_by' => $forOther ? $user['name'] : null,
        ], $save && !$forOther];
    }

    /** Delivered: by the rider (with the customer's code) or by dispatch. Customer and office are told. */
    public static function delivered(array $o, string $note): void
    {
        tx(function () use ($o, $note) {
            $n = q("UPDATE orders SET status = 'delivered', delivered_at = ? WHERE id = ? AND status <> 'delivered'", [now(), $o['id']])->rowCount();
            if (!$n) return; // already done (double tap)
            self::event((int) $o['id'], 'delivered', $note);
        });
        self::stage($o, 'delivered');
        $rider = $o['rider_id'] ? one('SELECT name FROM riders WHERE id = ?', [$o['rider_id']]) : null;
        Notify::staff(['admin', 'dispatch'], "Delivered #{$o['ref']}", ($rider ? "{$rider['name']} delivered it. " : '') . $note, '/admin/orders?open=' . $o['id']);
    }

    /** Customer-friendly wording for rider steps (staff notes stay internal). */
    private static function stepLabel(string $note): string
    {
        return ['Picked up from the stores' => 'Rider picked up your order', 'Rider has arrived' => 'Rider is outside'][$note] ?? 'Update from your rider';
    }

    /**
     * Tell the customer the order moved on: in the app, a phone notification and an email (with the progress
     * tracker). One place, so every stage is announced the same way.
     * @param string $stage confirmed|packing|packed|rider|picked_up|arrived|delivered|cancelled
     */
    public static function stage(array $o, string $stage, array $x = []): void
    {
        $o = one('SELECT * FROM orders WHERE id = ?', [$o['id']]) ?? $o;
        $u = one('SELECT * FROM users WHERE id = ?', [$o['user_id']]);
        if (!$u) return;
        $guestOrder = !empty($u['is_guest']);
        $ref = $o['ref'];
        $r = $o['rider_id'] ? one('SELECT * FROM riders WHERE id = ?', [$o['rider_id']]) : null;
        $riderLine = $r ? "{$r['name']} · bike {$r['bike_plate']} · {$r['phone']}" . ($o['dispatch_no'] ? " · dispatch no. {$o['dispatch_no']}" : '') : '';
        [$title, $paras, $step, $short] = match ($stage) {
            'confirmed' => ['Order confirmed', ["We received " . ($x['total'] ?? '₦' . number_format((int) $o['total'])) . " for order #$ref. The stores are packing it now.",
                "Delivery: {$o['delivery_slot']}."], 0, "Payment received for #$ref. The stores are packing it now."],
            'packing' => ['Your order is being packed', ["The stores are picking and quality checking the items in order #$ref."], 1,
                "The stores are packing order #$ref."],
            'packed' => ['Packed and waiting for a rider', ["Order #$ref is packed. We’re assigning a rider now, and you’ll get their name, phone and dispatch number in a moment."], 2,
                "Order #$ref is packed. A rider is being assigned."],
            'rider' => ['Your rider is on the way', ["$riderLine.", 'You can call or WhatsApp them from your order page.'], 3,
                $r ? "{$r['name']} (bike {$r['bike_plate']}) is bringing order #$ref. Dispatch no. {$o['dispatch_no']}." : "A rider is bringing order #$ref."],
            'picked_up' => ['Your order is on the road', [($r['name'] ?? 'Your rider') . " has picked up everything for order #$ref from the stores and is heading to you."], 3,
                ($r['name'] ?? 'Your rider') . " picked up order #$ref and is heading to you."],
            'arrived' => ['Your rider is outside', [($r['name'] ?? 'Your rider') . " is at your address with order #$ref. Please meet them and give them your delivery code."], 3,
                ($r['name'] ?? 'Your rider') . " is outside with order #$ref. Have code {$o['delivery_code']} ready."],
            'delivered' => ['Your order was delivered', ["Order #$ref was delivered. Enjoy your food!", 'Something not right? Report it within 24 hours from your order page.'], 4,
                "Order #$ref was delivered. Enjoy your food!"],
            'cancelled' => ['Your order was cancelled', ["Order #$ref was cancelled." . (in_array($o['payment_status'], ['paid', 'refunded'], true) ? ($guestOrder ? ' Your payment is being refunded to your card or bank account (usually 3–10 working days).' : ' Your payment has been refunded to your Foodstuff wallet.') : '')], -1,
                "Order #$ref was cancelled." . (in_array($o['payment_status'], ['paid', 'refunded'], true) ? ($guestOrder ? ' Payment refunded to your card or bank.' : ' Payment refunded to your wallet.') : '')],
        };
        Notify::user((int) $o['user_id'], 'order', $title, $short, "/orders/$ref", null, Emails::orderStage($u, $o, $title, $paras, $step));
    }

    public static function event(int $orderId, string $status, ?string $note = null): void
    {
        insert('order_events', ['order_id' => $orderId, 'status' => $status, 'note' => $note, 'created_at' => now()]);
    }

    /** Mark an order paid exactly once (safe to call from callback and webhook). */
    public static function markPaid(array $order, string $via): array
    {
        return tx(function () use ($order, $via) {
            $fresh = one('SELECT * FROM orders WHERE id = ?', [$order['id']]);
            if ($fresh['payment_status'] === 'paid') return $fresh;

            update('orders', ['payment_status' => 'paid', 'status' => 'paid', 'paid_at' => now()], 'id = :id', ['id' => $order['id']]);
            foreach (all('SELECT * FROM order_items WHERE order_id = ?', [$order['id']]) as $it) {
                q('UPDATE product_variants SET stock = CASE WHEN stock >= ? THEN stock - ? ELSE 0 END WHERE id = ?', [$it['qty'], $it['qty'], $it['variant_id']]);
                q('UPDATE products SET sold_count = sold_count + ? WHERE id = ?', [$it['qty'], $it['product_id']]);
                if (!empty($it['sale_item_id'])) Sales::sold((int) $it['sale_item_id'], (int) $it['qty']);
            }
            q('UPDATE users SET points = points + ? WHERE id = ?', [intdiv((int) $fresh['total'], 100), $fresh['user_id']]);
            self::event((int) $order['id'], 'paid', "Paid with $via");

            $total = '₦' . number_format((int) $fresh['total']);
            self::stage($fresh, 'confirmed', ['total' => "$total via $via"]);
            Notify::staff(['admin', 'dispatch'], "New order #{$fresh['ref']}", "$total paid. Ready to pack.", '/admin/orders?open=' . $fresh['id']);
            foreach (all('SELECT DISTINCT s.short_name, s.image FROM order_items i JOIN stalls s ON s.id = i.stall_id WHERE i.order_id = ?', [$order['id']]) as $s) {
                Notify::user((int) $fresh['user_id'], 'store', "{$s['short_name']} is packing your order",
                    'Your items are being picked and quality checked.', "/orders/{$fresh['ref']}", $s['image']);
            }
            $user = one('SELECT phone FROM users WHERE id = ?', [$fresh['user_id']]);
            $track = rtrim((string) env('FRONTEND_URL', ''), '/') . "/track/{$fresh['ref']}";
            Notify::sms($user['phone'], "Foodstuff: payment of $total received for order #{$fresh['ref']}. Your delivery code is {$fresh['delivery_code']} (screenshot or keep this SMS). Track it: $track");
            $addr = json_decode($fresh['address_json'], true);
            if (!empty($addr['notify_recipient']) && !empty($addr['phone'])) {
                $from = explode(' ', (string) ($addr['ordered_by'] ?? 'Someone'))[0];
                Notify::sms(normalize_phone($addr['phone']), "Foodstuff: $from sent you a food order (#{$fresh['ref']}). Give the rider code {$fresh['delivery_code']} when it arrives. Track it: $track");
                if (!empty($addr['email'])) Notify::email($addr['email'], Emails::giftCode($fresh, $from, (string) $addr['recipient']));
            }
            return one('SELECT * FROM orders WHERE id = ?', [$order['id']]);
        });
    }

    /** Full order view for customers and admin. */
    public static function present(array $o, bool $withItems = true): array
    {
        $out = [
            'id' => (int) $o['id'], 'ref' => $o['ref'], 'status' => $o['status'],
            'status_label' => self::STATUS_LABELS[$o['status']] ?? $o['status'],
            'payment_status' => $o['payment_status'], 'payment_method' => $o['payment_method'],
            'address' => json_decode($o['address_json'], true), 'delivery_slot' => $o['delivery_slot'],
            'substitution' => $o['substitution'],
            'subtotal' => (int) $o['subtotal'], 'delivery_fee' => (int) $o['delivery_fee'], 'service_fee' => (int) $o['service_fee'],
            'discount' => (int) $o['discount'], 'total' => (int) $o['total'], 'promo_code' => $o['promo_code'],
            'dispatch_no' => $o['dispatch_no'], 'paid_at' => $o['paid_at'], 'created_at' => $o['created_at'],
            'delivery_code' => $o['payment_status'] === 'paid' ? $o['delivery_code'] : null,
            'payment_ref' => $o['paystack_ref'], 'delivered_at' => $o['delivered_at'],
        ];
        if (!$withItems) {
            $first = one('SELECT i.image, s.short_name FROM order_items i JOIN stalls s ON s.id = i.stall_id WHERE i.order_id = ? LIMIT 1', [$o['id']]);
            $out['item_count'] = (int) (one('SELECT SUM(qty) c FROM order_items WHERE order_id = ?', [$o['id']])['c'] ?? 0);
            $out['image'] = img_url($first['image'] ?? null);
            $out['items_preview'] = array_column(all('SELECT name FROM order_items WHERE order_id = ? ORDER BY id LIMIT 3', [$o['id']]), 'name');
            $out['stalls'] = array_column(all('SELECT DISTINCT s.short_name FROM order_items i JOIN stalls s ON s.id = i.stall_id WHERE i.order_id = ?', [$o['id']]), 'short_name');
            return $out;
        }
        $items = all('SELECT i.*, s.name stall_name, s.short_name, s.image stall_image, s.slug stall_slug
            FROM order_items i JOIN stalls s ON s.id = i.stall_id WHERE i.order_id = ? ORDER BY i.stall_id, i.id', [$o['id']]);
        $groups = [];
        foreach ($items as $i) {
            $groups[$i['stall_id']] ??= ['stall' => ['id' => (int) $i['stall_id'], 'name' => $i['stall_name'], 'short_name' => $i['short_name'],
                'slug' => $i['stall_slug'], 'image' => img_url($i['stall_image'])], 'items' => []];
            $groups[$i['stall_id']]['items'][] = ['name' => $i['name'], 'measure' => $i['measure'], 'image' => img_url($i['image']),
                'price' => (int) $i['price'], 'qty' => (int) $i['qty'], 'product_id' => (int) $i['product_id'], 'variant_id' => (int) $i['variant_id']];
        }
        $out['groups'] = array_values($groups);
        $out['events'] = array_map(fn($e) => ['status' => $e['status'], 'label' => self::STATUS_LABELS[$e['status']] ?? $e['status'],
            'note' => $e['note'], 'at' => $e['created_at']], all('SELECT * FROM order_events WHERE order_id = ? ORDER BY id', [$o['id']]));
        $out['rider'] = null;
        if ($o['rider_id'] && $r = one('SELECT * FROM riders WHERE id = ?', [$o['rider_id']])) {
            $out['rider'] = ['name' => $r['name'], 'phone' => $r['phone'], 'bike_plate' => $r['bike_plate'],
                'whatsapp_link' => Notify::wa($r['whatsapp'] ?: $r['phone'], "Hi {$r['name']}, it's about Foodstuff order #{$o['ref']}."),
                'rating' => (float) $r['rating'], 'photo' => asset_url($r['photo'])];
        }
        $reached = array_search($o['status'], self::FLOW, true);
        // The first time each stage was reached, plus the steps inside it (rider picked up, rider outside...).
        $first = []; $steps = [];
        foreach ($out['events'] as $e) {
            if (!isset($first[$e['status']])) { $first[$e['status']] = $e['at']; continue; }
            if ($e['note'] && in_array($e['status'], ['on_the_way'], true)) $steps[$e['status']][] = ['label' => self::stepLabel($e['note']), 'at' => $e['at']];
        }
        $out['timeline'] = array_map(fn($s, $i) => ['status' => $s, 'label' => self::STATUS_LABELS[$s], 'at' => $first[$s] ?? null,
            'steps' => $steps[$s] ?? [],
            'done' => $reached !== false && $i <= $reached, 'current' => $reached === $i], self::FLOW, array_keys(self::FLOW));
        return $out;
    }
}
