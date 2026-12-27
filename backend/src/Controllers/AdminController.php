<?php
declare(strict_types=1);

final class AdminController
{
    public const MAX_PHOTOS = 8;

    /* ---------- dashboard ---------- */
    public static function dashboard(): array
    {
        $staff = Auth::requirePerm('dashboard');
        $today = date('Y-m-d');
        // Same rule as the Orders page: a cancelled order is not a sale.
        $paidToday = one("SELECT COALESCE(SUM(total),0) s, COUNT(*) c FROM orders WHERE payment_status = 'paid' AND status <> 'cancelled' AND paid_at >= ?", [$today]);
        $yesterday = one("SELECT COALESCE(SUM(total),0) s FROM orders WHERE payment_status = 'paid' AND status <> 'cancelled' AND paid_at >= ? AND paid_at < ?",
            [date('Y-m-d', strtotime('-1 day')), $today]);
        $week = [];
        for ($i = 6; $i >= 0; $i--) {
            $d = date('Y-m-d', strtotime("-$i day"));
            $row = one("SELECT COALESCE(SUM(total),0) s, COUNT(*) c FROM orders
                WHERE payment_status IN ('paid','refunded') AND status <> 'cancelled' AND paid_at >= ? AND paid_at < ?", [$d, date('Y-m-d', strtotime("$d +1 day"))]);
            $week[] = ['day' => date('D', strtotime($d)), 'date' => $d, 'total' => (int) $row['s'], 'orders' => (int) $row['c']];
        }
        $topStalls = all("SELECT s.id, s.name, s.short_name, s.city, s.rating, s.image, SUM(i.price * i.qty) revenue
            FROM stalls s JOIN order_items i ON i.stall_id = s.id JOIN orders o ON o.id = i.order_id
            WHERE o.payment_status = 'paid' AND o.status <> 'cancelled' AND o.paid_at >= ?
            GROUP BY s.id, s.name, s.short_name, s.city, s.rating, s.image ORDER BY revenue DESC LIMIT 5", [date('Y-m-d', strtotime('-6 day'))]);
        return [
            'revenue_today' => (int) $paidToday['s'],
            'revenue_change_pct' => $yesterday['s'] > 0 ? (int) round(($paidToday['s'] - $yesterday['s']) / $yesterday['s'] * 100) : null,
            'orders_today' => (int) $paidToday['c'],
            'todo' => self::todo($staff),
            'customers' => (int) one("SELECT COUNT(*) c FROM users WHERE role = 'customer'")['c'],
            'new_customers_week' => (int) one("SELECT COUNT(*) c FROM users WHERE role = 'customer' AND created_at >= ?", [date('Y-m-d', strtotime('-7 day'))])['c'],
            'week' => $week,
            'top_stalls' => array_map(fn($s) => ['name' => $s['name'], 'city' => $s['city'], 'rating' => (float) $s['rating'],
                'image' => img_url($s['image']), 'revenue' => (int) $s['revenue']], $topStalls),
            // Customers' names: only for staff who can open orders.
            'latest_orders' => Auth::can($staff, 'orders.view') ? array_map([self::class, 'orderRow'], all('SELECT * FROM orders ORDER BY id DESC LIMIT 6')) : null,
        ];
    }

    /** What is waiting for this person right now, most urgent first. Only jobs they are allowed to do. */
    private static function todo(array $staff): array
    {
        $n = fn(string $sql) => (int) one($sql)['c'];
        $s = fn(int $c, string $one, string $many) => $c === 1 ? $one : $many;
        $out = [];
        $add = function (int $c, string $title, string $text, string $link, string $button, bool $urgent = false) use (&$out) {
            if ($c > 0) $out[] = ['count' => $c, 'title' => $title, 'text' => $text, 'link' => $link, 'button' => $button, 'urgent' => $urgent];
        };
        if (Auth::can($staff, 'orders.dispatch')) {
            $c = $n("SELECT COUNT(*) c FROM orders WHERE status = 'paid'");
            $add($c, $s($c, 'new order to buy', 'new orders to buy'), 'Paid and waiting for you to start.', '/admin/orders?status=paid', 'Start buying', true);
            $c = $n("SELECT COUNT(*) c FROM orders WHERE status = 'awaiting_rider'");
            $add($c, $s($c, 'order needs a rider', 'orders need a rider'), 'Bought and ready to go.', '/admin/orders?status=awaiting_rider', 'Choose a rider', true);
            $c = $n("SELECT COUNT(*) c FROM orders WHERE status = 'packing'");
            $add($c, $s($c, 'order being bought', 'orders being bought'), 'Open it and press “Everything is bought” when done.', '/admin/orders?status=packing', 'Open');
        }
        if (Auth::can($staff, 'tickets')) {
            $c = $n("SELECT COUNT(*) c FROM tickets WHERE status <> 'resolved'");
            $add($c, $s($c, 'customer needs help', 'customers need help'), 'Open support tickets.', '/admin/tickets', 'Reply', true);
        }
        if (Auth::can($staff, 'products.edit')) {
            $live = "FROM products p JOIN stalls s ON s.id = p.stall_id WHERE s.archived = 0 AND p.status = 'live' AND (SELECT COALESCE(SUM(stock), 0) FROM product_variants v WHERE v.product_id = p.id)";
            $c = $n("SELECT COUNT(*) c $live = 0");
            $add($c, $s($c, 'product sold out', 'products sold out'), 'Customers can’t buy these.', '/admin/products?state=sold_out', 'Restock');
            $c = $n("SELECT COUNT(*) c $live BETWEEN 1 AND p.low_stock_at");
            $add($c, $s($c, 'product running low', 'products running low'), 'Check with the vendor.', '/admin/products?state=low_stock', 'See them');
            $c = $n("SELECT COUNT(*) c FROM products p JOIN stalls s ON s.id = p.stall_id WHERE s.archived = 0 AND p.status = 'draft'");
            $add($c, $s($c, 'draft not on sale yet', 'drafts not on sale yet'), 'Finish and publish them.', '/admin/products?state=draft', 'Finish');
            $c = $n('SELECT COUNT(*) c FROM stalls WHERE archived = 0 AND category_id IS NULL');
            $add($c, $s($c, 'vendor has no category', 'vendors have no category'), 'Choose the one thing they sell.', '/admin/stalls', 'Choose');
            $c = $n("SELECT COUNT(*) c FROM stalls s WHERE s.archived = 0 AND s.active = 1 AND NOT EXISTS (SELECT 1 FROM products p WHERE p.stall_id = s.id AND p.status = 'live')");
            $add($c, $s($c, 'vendor has nothing on sale', 'vendors have nothing on sale'), 'Add at least one product each.', '/admin/products/new', 'Add product');
        }
        if (Auth::can($staff, 'riders.manage') && !$n('SELECT COUNT(*) c FROM riders WHERE active = 1'))
            $out[] = ['count' => 0, 'title' => 'No riders yet', 'text' => 'You need a rider before you can deliver.', 'link' => '/admin/riders', 'button' => 'Add a rider', 'urgent' => true];
        return $out;
    }

    /* ---------- delivery prices & surge ---------- */
    /** Every area a store delivers to, with distance, a suggested price, and the admin's price. */
    public static function deliveryPrices(): array
    {
        Auth::requirePerm('delivery.prices');
        $stores = all('SELECT id, name, short_name, city, market, lat, lng FROM stalls WHERE active = 1 ORDER BY id');
        if (!$stores) return ['stores' => [], 'store' => null, 'states' => []];
        $sid = (int) input('stall_id', $stores[0]['id']);
        $s = current(array_filter($stores, fn($x) => (int) $x['id'] === $sid)) ?: $stores[0];
        $rates = [];
        foreach (all('SELECT state, area, fee, updated_at FROM delivery_rates WHERE stall_id = ?', [$s['id']]) as $r) $rates[$r['state'] . '|' . $r['area']] = $r;
        $zones = array_values(array_filter(CatalogController::stallZones((int) $s['id']), [Locations::class, 'served']));
        usort($zones, fn($a, $b) => (int) ($b === 'Lagos') <=> (int) ($a === 'Lagos'));
        $states = [];
        foreach ($zones as $st) {
            $areas = [];
            foreach (Areas::LIST[$st] ?? [] as [$name, $lat, $lng, $lga]) {
                $km = $s['lat'] !== null ? round(Delivery::km((float) $s['lat'], (float) $s['lng'], $lat, $lng), 1) : null;
                $areas[] = ['area' => $name, 'lga' => $lga, 'km' => $km, 'suggested' => $km === null ? null : Delivery::suggested($km)['fee'],
                    'fee' => isset($rates["$st|$name"]) ? (int) $rates["$st|$name"]['fee'] : null];
            }
            usort($areas, fn($a, $b) => [$a['km'] ?? 9e9, $a['area']] <=> [$b['km'] ?? 9e9, $b['area']]);
            $states[] = ['state' => $st, 'default_fee' => isset($rates["$st|*"]) ? (int) $rates["$st|*"]['fee'] : null,
                'set' => count(array_filter($areas, fn($a) => $a['fee'] !== null)), 'areas' => $areas];
        }
        return ['stores' => array_map(fn($x) => ['id' => (int) $x['id'], 'name' => $x['name'], 'city' => $x['city']], $stores),
            'store' => ['id' => (int) $s['id'], 'name' => $s['name'], 'market' => $s['market'], 'city' => $s['city'], 'has_point' => $s['lat'] !== null],
            'states' => $states];
    }

    /** Save prices for one store and state: [{area, fee}], fee empty = remove (use the suggestion). area '*' = rest of the state. */
    public static function saveDeliveryPrices(): array
    {
        Auth::requirePerm('delivery.prices');
        $sid = (int) input('stall_id');
        one('SELECT id FROM stalls WHERE id = ?', [$sid]) ?? abort(404, 'Store not found.');
        $state = (string) input('state');
        if (!Locations::served($state)) abort(422, 'Choose a state you deliver to.');
        $known = array_flip(Areas::names($state));
        tx(function () use ($sid, $state, $known) {
            foreach ((array) input('rates', []) as $r) {
                $area = (string) ($r['area'] ?? '');
                if ($area !== '*' && !isset($known[$area])) continue;
                q('DELETE FROM delivery_rates WHERE stall_id = ? AND state = ? AND area = ?', [$sid, $state, $area]);
                $fee = $r['fee'] ?? null;
                if ($fee === null || $fee === '') continue;
                $fee = (int) $fee;
                if ($fee < 0 || $fee > 200000) abort(422, "Check the price for $area.");
                insert('delivery_rates', ['stall_id' => $sid, 'state' => $state, 'area' => $area, 'fee' => $fee, 'updated_at' => now()]);
            }
        });
        log_line('admin', 'delivery prices saved for store ' . $sid . " in $state by " . Auth::user()['email']);
        return self::deliveryPrices();
    }

    public static function surges(): array
    {
        Auth::requirePerm('delivery.prices');
        $rows = all('SELECT * FROM delivery_surges ORDER BY active DESC, id DESC');
        return ['settings' => Delivery::settings(), 'surges' => array_map(fn($r) => [
            'id' => (int) $r['id'], 'name' => $r['name'], 'percent' => (int) $r['percent'], 'amount' => (int) $r['amount'],
            'states' => $r['states'] ? explode(',', $r['states']) : [], 'days' => ($r['days'] ?? '') !== '' ? array_map('intval', explode(',', $r['days'])) : [],
            'time_from' => $r['time_from'], 'time_to' => $r['time_to'], 'starts_at' => $r['starts_at'], 'ends_at' => $r['ends_at'],
            'active' => (bool) $r['active'], 'running_now' => Delivery::surgeOn($r, null) || array_reduce(array_keys(Locations::SERVED), fn($c, $st) => $c || Delivery::surgeOn($r, $st), false),
            'expired' => $r['ends_at'] && $r['ends_at'] <= date('Y-m-d H:i'),
        ], $rows)];
    }

    public static function saveSurge(?string $id = null): array
    {
        Auth::requirePerm('delivery.prices');
        $name = trim((string) input('name', ''));
        if (mb_strlen($name) < 2) abort(422, 'Give the surge a name, e.g. Rain or Friday evening.', ['name' => 'Required']);
        $pct = (int) input('percent', 0); $amt = (int) input('amount', 0);
        if ($pct < 0 || $pct > 300 || $amt < 0 || $amt > 50000) abort(422, 'Check the surge amount.');
        if (!$pct && !$amt) abort(422, 'Add a percent or an amount.', ['percent' => 'Required']);
        $time = fn($v) => preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', (string) $v) ? (string) $v : null;
        $date = fn($v) => ($v && strtotime((string) $v)) ? date('Y-m-d H:i', strtotime((string) $v)) : null;
        $hours = (float) input('hours', 0); // quick surge: starts now, for N hours
        $row = [
            'name' => mb_substr($name, 0, 80), 'percent' => $pct, 'amount' => $amt,
            'states' => implode(',', array_values(array_filter((array) input('states', []), [Locations::class, 'served']))) ?: null,
            'days' => implode(',', array_values(array_unique(array_filter(array_map('intval', (array) input('days', [])), fn($d) => $d >= 0 && $d <= 6)))),
            'time_from' => $time(input('time_from')), 'time_to' => $time(input('time_to')),
            'starts_at' => $hours > 0 ? date('Y-m-d H:i') : $date(input('starts_at')),
            'ends_at' => $hours > 0 ? date('Y-m-d H:i', time() + (int) ($hours * 3600)) : $date(input('ends_at')),
            'active' => input('active', true) ? 1 : 0,
        ];
        if (!array_filter((array) input('days', []), 'is_numeric')) $row['days'] = null;
        if ($id) { one('SELECT id FROM delivery_surges WHERE id = ?', [(int) $id]) ?? abort(404, 'Surge not found.'); update('delivery_surges', $row, 'id = :id', ['id' => (int) $id]); }
        else insert('delivery_surges', $row + ['created_at' => now()]);
        return self::surges();
    }

    public static function toggleSurge(string $id): array
    {
        Auth::requirePerm('delivery.prices');
        q('UPDATE delivery_surges SET active = 1 - active WHERE id = ?', [(int) $id]);
        return self::surges();
    }

    public static function deleteSurge(string $id): array
    {
        Auth::requirePerm('delivery.prices');
        q('DELETE FROM delivery_surges WHERE id = ?', [(int) $id]);
        return self::surges();
    }

    public static function saveDeliverySettings(): array
    {
        Auth::requirePerm('delivery.prices');
        Delivery::saveSettings(['max_surge_percent' => input('max_surge_percent', 100)]);
        return self::surges();
    }

    /* ---------- seasonal designs ---------- */
    public static function seasons(): array
    {
        Auth::requirePerm('seasons');
        return ['settings' => Seasons::settings(), 'seasons' => Seasons::calendar(), 'current' => Seasons::current(), 'greetings' => Greetings::enabled()];
    }

    public static function saveSeasons(): array
    {
        Auth::requirePerm('seasons');
        $mode = (string) input('mode', 'auto');
        if (!in_array($mode, ['auto', 'off', 'force'], true)) abort(422, 'Choose automatic, off, or a season to show now.');
        $force = input('force');
        if ($mode === 'force' && !isset(Seasons::LIST[$force])) abort(422, 'Choose the season to show.');
        $disabled = array_values(array_intersect(array_keys(Seasons::LIST), (array) input('disabled', [])));
        Seasons::save(['mode' => $mode, 'force' => $mode === 'force' ? $force : null, 'disabled' => $disabled]);
        if (input('greetings') !== null) Greetings::setEnabled((bool) input('greetings'));
        return self::seasons();
    }

    public static function counts(): array
    {
        Auth::requirePerm('dashboard');
        return [
            'orders' => (int) one("SELECT COUNT(*) c FROM orders WHERE status IN ('paid','packing','awaiting_rider')")['c'],
            'tickets' => (int) one("SELECT COUNT(*) c FROM tickets WHERE status <> 'resolved'")['c'],
        ];
    }

    /* ---------- products ---------- */
    public static function products(): array
    {
        Auth::requirePerm('products.view');
        $where = ['s.archived = 0']; $params = []; // deleted (archived) vendors stay out of the way; paused ones stay manageable
        if ($q = trim((string) input('q', ''))) { $where[] = 'LOWER(p.name) LIKE ?'; $params[] = '%' . mb_strtolower($q) . '%'; }
        if ($s = input('stall')) { $where[] = 'p.stall_id = ?'; $params[] = (int) $s; }
        $rows = all('SELECT p.*, s.short_name, s.image stall_image, c.name category,
                (SELECT SUM(stock) FROM product_variants v WHERE v.product_id = p.id) stock,
                (SELECT MIN(price) FROM product_variants v WHERE v.product_id = p.id) price,
                (SELECT measure FROM product_variants v WHERE v.product_id = p.id ORDER BY sort, id LIMIT 1) measure,
                (SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id AND v.stock_before IS NOT NULL) paused
            FROM products p JOIN stalls s ON s.id = p.stall_id LEFT JOIN categories c ON c.id = p.category_id
            WHERE ' . implode(' AND ', $where) . ' ORDER BY p.id DESC', $params);
        $list = array_map(function ($p) {
            $stock = (int) $p['stock'];
            $state = $p['status'] === 'draft' ? 'draft' : ($stock === 0 ? 'sold_out' : ($stock <= $p['low_stock_at'] ? 'low_stock' : 'live'));
            return ['id' => (int) $p['id'], 'name' => $p['name'], 'slug' => $p['slug'], 'image' => img_url($p['image']),
                'stall' => ['short_name' => $p['short_name'], 'image' => img_url($p['stall_image'])], 'category' => $p['category'],
                'measure' => $p['measure'], 'price' => (int) $p['price'], 'stock' => $stock,
                'delivery_label' => delivery_label((int) $p['delivery_min'], (int) $p['delivery_max']), 'state' => $state,
                'variants' => array_map(fn($v) => ['id' => (int) $v['id'], 'measure' => $v['measure'], 'price' => (int) $v['price'],
                    'price_max' => $v['price_max'] !== null ? (int) $v['price_max'] : null, 'stock' => (int) $v['stock']],
                    all('SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort, id', [$p['id']]))];
        }, $rows);
        if ($f = input('state')) $list = array_values(array_filter($list, fn($p) => $p['state'] === $f));
        return ['products' => $list, 'stalls' => all('SELECT id, name, short_name, category_id, active FROM stalls WHERE archived = 0 ORDER BY name'),
            'categories' => array_map(fn($c) => ['id' => (int) $c['id'], 'slug' => $c['slug'], 'name' => $c['name'], 'types' => Kinds::types($c['types'])],
                all('SELECT id, slug, name, types FROM categories ORDER BY sort')),
            'units' => Units::SUGGEST];
    }

    public static function product(string $id): array
    {
        Auth::requirePerm('products.view');
        $p = one('SELECT * FROM products WHERE id = ?', [(int) $id]) ?? abort(404, 'Product not found.');
        $p['variants'] = all('SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort, id', [$p['id']]);
        $p['images'] = array_map(fn($i) => ['path' => $i['path'], 'url' => img_url($i['path'])],
            all('SELECT path FROM product_images WHERE product_id = ? ORDER BY sort', [$p['id']]));
        return ['product' => $p];
    }

    public static function saveProduct(?string $id = null): array
    {
        $staff = Auth::requirePerm('products.edit');
        $d = validate([
            'name' => 'required,min:2,max:160', 'stall_id' => 'required,int', 'category_id' => 'int',
            'description' => 'max:4000', 'origin' => 'max:160', 'ships_from' => 'max:160',
            'delivery_min' => 'required,int', 'delivery_max' => 'required,int', 'status' => 'in:live|draft',
            'group_key' => 'max:120', 'tags' => 'max:255', 'low_stock_at' => 'int',
        ]);
        if ($d['delivery_max'] < $d['delivery_min']) abort(422, 'Maximum delivery days must be at least the minimum.', ['delivery_max' => 'Too small']);
        $stallRow = one('SELECT s.id, s.name, s.category_id, c.slug cat_slug, c.name cat_name FROM stalls s LEFT JOIN categories c ON c.id = s.category_id WHERE s.id = ?', [$d['stall_id']]) ?? abort(422, 'Choose a vendor.', ['stall_id' => 'Required']);
        // One vendor sells one thing: "Ripe Plantain" can't go on sale under a tomato and pepper vendor.
        $is = Kinds::guess($d['name']);
        if ($stallRow['cat_slug'] && !in_array($stallRow['cat_slug'], Kinds::MIXED, true) && $is && $is !== $stallRow['cat_slug']) {
            $other = Kinds::CATEGORIES[$is][0] ?? $is;
            abort(422, "{$stallRow['name']} sells {$stallRow['cat_name']} only. “{$d['name']}” is {$other}: add it under a {$other} vendor instead.", ['name' => 'Not what this vendor sells']);
        }
        // A vendor sells one kind of thing: the product's category is the vendor's.
        if ($stallRow['category_id']) $d['category_id'] = (int) $stallRow['category_id'];
        elseif (empty($d['category_id'])) abort(422, 'Choose a category.', ['category_id' => 'Required']);
        $variants = array_values(array_filter((array) input('variants', []), fn($v) => trim((string) ($v['measure'] ?? '')) !== ''));
        if (!$variants) abort(422, 'Add at least one measure with a price.', ['variants' => 'Required']);
        foreach ($variants as $v) if ((int) ($v['price'] ?? 0) <= 0) abort(422, 'Every measure needs a price.', ['variants' => 'Price required']);
        $images = array_values(array_unique(array_filter((array) input('images', []), fn($p) => is_string($p) && str_starts_with($p, 'uploads/') && !str_contains($p, '..'))));
        if (count($images) > self::MAX_PHOTOS) abort(422, 'A product can have up to ' . self::MAX_PHOTOS . ' photos.', ['images' => 'Too many photos']);
        if ((input('status', 'live') === 'live') && !$images) abort(422, 'Add at least one real photo of the product before it goes on sale. You can save it as a draft for now.', ['images' => 'A real photo is needed']);

        $data = [
            'name' => $d['name'], 'stall_id' => $d['stall_id'], 'category_id' => $d['category_id'] ?? null,
            'description' => $d['description'] ?? null, 'origin' => $d['origin'] ?? null, 'ships_from' => $d['ships_from'] ?? null,
            'delivery_min' => $d['delivery_min'], 'delivery_max' => $d['delivery_max'], 'status' => $d['status'] ?? 'live',
            'group_key' => slugify($d['group_key'] ?? '') ?: slugify($d['name']), 'tags' => $d['tags'] ?? null,
            'low_stock_at' => $d['low_stock_at'] ?? 10, 'featured' => input('featured') ? 1 : 0, 'allow_swap' => input('allow_swap', true) ? 1 : 0,
            'delivery_zones' => implode(',', array_values(array_filter(array_map('strval', (array) input('delivery_zones', [])), [Locations::class, 'isState']))),
            'image' => $images[0] ?? null,
        ];
        $oldPrices = $id ? array_column(all('SELECT measure, price FROM product_variants WHERE product_id = ?', [(int) $id]), 'price', 'measure') : [];
        $pid = tx(function () use ($id, $data, $variants, $images) {
            if ($id) {
                one('SELECT id FROM products WHERE id = ?', [(int) $id]) ?? abort(404, 'Product not found.');
                if (!$data['image']) unset($data['image']);
                update('products', $data, 'id = :id', ['id' => (int) $id]);
                $pid = (int) $id;
            } else {
                $slug = slugify($data['name']);
                $base = $slug; $n = 2;
                while (one('SELECT id FROM products WHERE slug = ?', [$slug])) $slug = $base . '-' . $n++;
                $pid = insert('products', $data + ['slug' => $slug, 'created_at' => now()]);
            }
            $keep = [];
            foreach ($variants as $i => $v) {
                $row = ['measure' => mb_substr(trim($v['measure']), 0, 80), 'price' => (int) $v['price'],
                    'stock_before' => null,
                    'price_max' => !empty($v['price_max']) && (int) $v['price_max'] > (int) $v['price'] ? (int) $v['price_max'] : null,
                    'bulk_price' => !empty($v['bulk_price']) ? (int) $v['bulk_price'] : null, 'stock' => max(0, (int) ($v['stock'] ?? 0)), 'sort' => $i];
                if (!empty($v['id']) && one('SELECT id FROM product_variants WHERE id = ? AND product_id = ?', [(int) $v['id'], $pid])) {
                    $before = one('SELECT stock FROM product_variants WHERE id = ?', [(int) $v['id']]);
                    update('product_variants', $row, 'id = :id', ['id' => (int) $v['id']]);
                    $keep[] = (int) $v['id'];
                    if ((int) $before['stock'] === 0 && $row['stock'] > 0) self::notifyRestock($pid);
                } else {
                    $keep[] = insert('product_variants', $row + ['product_id' => $pid]);
                }
            }
            $in = implode(',', $keep);
            q("DELETE FROM product_variants WHERE product_id = ? AND id NOT IN ($in)", [$pid]);
            if ($images) {
                q('DELETE FROM product_images WHERE product_id = ?', [$pid]);
                foreach ($images as $i => $path) insert('product_images', ['product_id' => $pid, 'path' => $path, 'sort' => $i]);
            }
            return $pid;
        });
        // Price history in the activity log: who changed what, from how much to how much.
        $changes = [];
        foreach ($variants as $v) {
            $m = trim($v['measure']); $new = (int) $v['price'];
            if (!isset($oldPrices[$m])) $changes[] = "$m ₦" . number_format($new);
            elseif ((int) $oldPrices[$m] !== $new) $changes[] = "$m ₦" . number_format((int) $oldPrices[$m]) . ' → ₦' . number_format($new);
        }
        Privacy::audit($staff, 'product_saved', $data['name'], $changes ? 'Prices: ' . implode(', ', $changes) : ($id ? 'Details changed' : 'Added'));
        return self::product((string) $pid);
    }

    private static function notifyRestock(int $productId): void
    {
        $p = one('SELECT p.name, p.slug, p.image, s.short_name FROM products p JOIN stalls s ON s.id = p.stall_id WHERE p.id = ?', [$productId]);
        foreach (all('SELECT user_id FROM restock_alerts WHERE product_id = ?', [$productId]) as $r) {
            Notify::user((int) $r['user_id'], 'store', "{$p['short_name']} restocked {$p['name']}", 'The item you wanted is back in stock.', "/product/{$p['slug']}", $p['image']);
        }
        q('DELETE FROM restock_alerts WHERE product_id = ?', [$productId]);
    }

    /** Every price in one list, for the Prices page. */
    public static function prices(): array
    {
        Auth::requirePerm('products.view');
        $where = ['s.archived = 0']; $params = [];
        if ($q = trim((string) input('q', ''))) { $where[] = '(LOWER(p.name) LIKE ? OR LOWER(s.name) LIKE ? OR LOWER(v.measure) LIKE ?)'; $l = '%' . mb_strtolower($q) . '%'; array_push($params, $l, $l, $l); }
        if ($st = (int) input('stall', 0)) { $where[] = 's.id = ?'; $params[] = $st; }
        if ($cat = (int) input('category', 0)) { $where[] = 'p.category_id = ?'; $params[] = $cat; }
        $rows = all('SELECT v.id, v.measure, v.price, v.price_max, v.stock, p.id product_id, p.name product, p.status, s.id stall_id, s.name stall, c.name category, sc.name stall_category
            FROM product_variants v JOIN products p ON p.id = v.product_id JOIN stalls s ON s.id = p.stall_id LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN categories sc ON sc.id = s.category_id
            WHERE ' . implode(' AND ', $where) . ' ORDER BY s.name, p.name, v.sort LIMIT 600', $params);
        return ['prices' => array_map(fn($r) => ['id' => (int) $r['id'], 'measure' => $r['measure'], 'price' => (int) $r['price'],
            'price_max' => $r['price_max'] ? (int) $r['price_max'] : null, 'in_stock' => (int) $r['stock'] > 0, 'product_id' => (int) $r['product_id'],
            'product' => $r['product'], 'live' => $r['status'] === 'live', 'stall_id' => (int) $r['stall_id'], 'stall' => $r['stall'], 'category' => $r['category'], 'stall_category' => $r['stall_category']], $rows),
            'stalls' => all('SELECT id, name FROM stalls WHERE archived = 0 ORDER BY name'), 'categories' => all('SELECT id, name FROM categories ORDER BY sort')];
    }

    /**
     * Save many prices at once. All or nothing: if one price is wrong, nothing changes.
     * A change of more than half (up or down) must be confirmed, to catch a missing or extra zero.
     */
    public static function savePrices(): array
    {
        $staff = Auth::requirePerm('products.edit');
        $changes = (array) input('changes', []);
        if (!$changes) abort(422, 'No prices changed.');
        if (count($changes) > 300) abort(422, 'Save up to 300 prices at a time.');
        $errors = []; $clean = []; $big = [];
        foreach ($changes as $c) {
            $id = (int) ($c['id'] ?? 0);
            $v = one('SELECT v.*, p.name product FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?', [$id]);
            if (!$v) { $errors[$id] = 'This item no longer exists. Reload the page.'; continue; }
            $price = (int) preg_replace('/\D/', '', (string) ($c['price'] ?? ''));
            $max = (int) preg_replace('/\D/', '', (string) ($c['price_max'] ?? ''));
            if ($price < 50 || $price > 10000000) { $errors[$id] = 'Enter a price between ₦50 and ₦10,000,000.'; continue; }
            if ($max && $max <= $price) { $errors[$id] = 'The top of the range must be higher than the lowest price.'; continue; }
            if ($max && $max > $price * 3) { $errors[$id] = 'The range is too wide. Check the top price.'; continue; }
            $old = (int) $v['price'];
            if ($old > 0 && ($price > $old * 1.5 || $price < $old * 0.5)) $big[] = ['id' => $id, 'name' => "{$v['product']} ({$v['measure']})", 'old' => $old, 'new' => $price];
            $clean[] = [$v, $price, $max ?: null];
        }
        if ($errors) abort(422, 'Some prices need fixing. Nothing was saved.', array_map('strval', $errors));
        if ($big && !input('confirm_big')) abort(409, 'Some prices changed by more than half. Check them, then confirm.', ['big' => $big]);
        tx(function () use ($clean, $staff) {
            foreach ($clean as [$v, $price, $max]) {
                if ((int) $v['price'] === $price && (int) $v['price_max'] === (int) $max) continue;
                update('product_variants', ['price' => $price, 'price_max' => $max], 'id = :id', ['id' => $v['id']]);
                Privacy::audit($staff, 'price', "{$v['product']} ({$v['measure']})",
                    '₦' . number_format((int) $v['price']) . ($v['price_max'] ? '–₦' . number_format((int) $v['price_max']) : '') . ' → ₦' . number_format($price) . ($max ? '–₦' . number_format($max) : ''));
            }
        });
        return ['ok' => true, 'saved' => count($clean)];
    }

    /** Quick price change from the products list: price (and optional top of a market range) for one unit. */
    public static function quickPrice(string $id): array
    {
        $staff = Auth::requirePerm('products.edit');
        $v = one('SELECT * FROM product_variants WHERE id = ?', [(int) $id]) ?? abort(404, 'Not found.');
        $price = (int) input('price', 0); $max = (int) input('price_max', 0);
        if ($price < 1) abort(422, 'Enter a price.', ['price' => 'Required']);
        if ($max && $max <= $price) abort(422, 'The top of the range must be higher than the lowest price.', ['price_max' => 'Too low']);
        update('product_variants', ['price' => $price, 'price_max' => $max ?: null], 'id = :id', ['id' => $v['id']]);
        Privacy::audit($staff, 'price', "variant {$v['id']}", $max ? "₦$price – ₦$max" : "₦$price");
        return ['ok' => true, 'price' => $price, 'price_max' => $max ?: null];
    }

    /** One click: mark a product out of stock (keeps the counts), or back in stock (restores them). */
    public static function setStock(string $id): array
    {
        $staff = Auth::requirePerm('products.edit');
        $p = one('SELECT id, name FROM products WHERE id = ?', [(int) $id]) ?? abort(404, 'Product not found.');
        if (input('in_stock')) {
            q('UPDATE product_variants SET stock = CASE WHEN stock_before IS NOT NULL AND stock_before > 0 THEN stock_before WHEN stock > 0 THEN stock ELSE 20 END, stock_before = NULL WHERE product_id = ?', [$p['id']]);
            self::notifyRestock((int) $p['id']);
        } else {
            q('UPDATE product_variants SET stock_before = stock, stock = 0 WHERE product_id = ? AND stock > 0', [$p['id']]);
        }
        Privacy::audit($staff, 'stock', "product {$p['id']}", input('in_stock') ? 'back in stock' : 'out of stock');
        return ['ok' => true, 'stock' => (int) one('SELECT COALESCE(SUM(stock),0) s FROM product_variants WHERE product_id = ?', [$p['id']])['s']];
    }

    public static function deleteProduct(string $id): array
    {
        Auth::requirePerm('products.edit');
        if (one('SELECT id FROM order_items WHERE product_id = ? LIMIT 1', [(int) $id])) {
            update('products', ['status' => 'draft'], 'id = :id', ['id' => (int) $id]);
            return ['ok' => true, 'archived' => true];
        }
        tx(function () use ($id) {
            foreach (['product_variants', 'product_images', 'restock_alerts'] as $t) q("DELETE FROM $t WHERE product_id = ?", [(int) $id]);
            q('DELETE FROM products WHERE id = ?', [(int) $id]);
        });
        return ['ok' => true];
    }

    public static function upload(): array
    {
        Auth::requirePerm('products.edit');
        $path = SupportController::upload('file', 'products') ?? abort(422, 'Choose a photo to upload.');
        Images::variants($path);
        return ['path' => $path, 'url' => img_url($path)];
    }

    /* ---------- orders & dispatch ---------- */
    public static function orderRow(array $o): array
    {
        $a = json_decode($o['address_json'], true);
        $user = one("SELECT name, CASE WHEN is_guest = 1 THEN whatsapp ELSE phone END phone FROM users WHERE id = ?", [$o['user_id']]);
        $items = one('SELECT COALESCE(SUM(qty), 0) c FROM order_items WHERE order_id = ?', [$o['id']]);
        $stalls = all('SELECT DISTINCT s.short_name, s.image FROM order_items i JOIN stalls s ON s.id = i.stall_id WHERE i.order_id = ?', [$o['id']]);
        return ['id' => (int) $o['id'], 'ref' => $o['ref'], 'customer' => $user['name'] ?? '—', 'customer_phone' => Privacy::phone($user['phone'] ?? null),
            'area' => trim(($a['area'] ?? '') . ', ' . ($a['city'] ?? ''), ', '),
            'stalls' => array_map(fn($s) => ['short_name' => $s['short_name'], 'image' => img_url($s['image'])], $stalls),
            'items' => (int) $items['c'], 'total' => (int) $o['total'], 'status' => $o['status'], 'status_label' => Orders::ADMIN_LABELS[$o['status']] ?? $o['status'],
            'payment_status' => $o['payment_status'], 'dispatch_no' => $o['dispatch_no'], 'delivery_slot' => $o['delivery_slot'],
            'created_at' => $o['created_at']];
    }

    public static function orders(): array
    {
        Auth::requirePerm('orders.view');
        $where = '1=1'; $params = [];
        $status = input('status');
        if ($status === 'to_pack') $where = "o.status IN ('paid','packing')";
        elseif ($status === 'issues') $where = "o.id IN (SELECT order_id FROM tickets WHERE status <> 'resolved' AND order_id IS NOT NULL)";
        elseif ($status) { $where = 'o.status = ?'; $params[] = $status; }
        // Search by order number, customer name or phone (any format: 0803…, +234803…).
        if ($q = trim(mb_substr((string) input('q', ''), 0, 60))) {
            $digits = preg_replace('/\D/', '', $q);
            $like = '%' . str_replace(['%', '_'], '', ltrim($q, '#')) . '%';
            $where .= ' AND (o.ref LIKE ? OR u.name LIKE ?' . (strlen($digits) >= 6 ? ' OR u.phone LIKE ? OR u.whatsapp LIKE ?' : '') . ')';
            array_push($params, $like, $like);
            if (strlen($digits) >= 6) { $tail = '%' . substr($digits, -9) . '%'; array_push($params, $tail, $tail); }
        }
        $rows = all("SELECT o.* FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE $where ORDER BY o.id DESC LIMIT 100", $params);
        $counts = [];
        foreach (all('SELECT status, COUNT(*) c FROM orders GROUP BY status') as $c) $counts[$c['status']] = (int) $c['c'];
        $counts['issues'] = (int) one("SELECT COUNT(DISTINCT order_id) c FROM tickets WHERE status <> 'resolved' AND order_id IS NOT NULL")['c'];
        $day = date('Y-m-d') . ' 00:00:00';
        $today = one("SELECT COUNT(*) orders, COALESCE(SUM(total), 0) sales FROM orders WHERE payment_status = 'paid' AND status <> 'cancelled' AND COALESCE(paid_at, created_at) >= ?", [$day]);
        $today['delivered'] = one("SELECT COUNT(*) c FROM orders WHERE status = 'delivered' AND delivered_at >= ?", [$day])['c'];
        return ['orders' => array_map([self::class, 'orderRow'], $rows), 'counts' => $counts, 'today' => array_map('intval', $today)];
    }

    public const ACTIVE = ['paid', 'packing', 'awaiting_rider', 'on_the_way'];

    /** Dispatch and admins see the customer's phone and house while the order is being delivered; otherwise it's hidden. */
    public static function canSeeContact(array $staff, array $o): bool
    {
        return in_array($staff['role'], ['admin', 'dispatch'], true) && in_array($o['status'], self::ACTIVE, true);
    }

    public static function order(string $id, bool $reveal = false): array
    {
        $staff = Auth::requirePerm('orders.view');
        $o = one('SELECT * FROM orders WHERE id = ?', [(int) $id]) ?? abort(404, 'Order not found.');
        $user = one('SELECT name, CASE WHEN is_guest = 1 THEN whatsapp ELSE phone END phone, email, whatsapp FROM users WHERE id = ?', [$o['user_id']]);
        $a = json_decode($o['address_json'], true);
        $riders = all('SELECT r.*, (SELECT COUNT(*) FROM orders x WHERE x.rider_id = r.id AND x.status = \'on_the_way\') busy
            FROM riders r WHERE r.active = 1 ORDER BY (r.city = ?) DESC, busy, r.rating DESC', [$a['city'] ?? '']);
        $out = Orders::present($o) + ['rider_id' => $o['rider_id']];
        $out['status_label'] = Orders::ADMIN_LABELS[$o['status']] ?? $o['status'];
        unset($out['delivery_code']); // only the customer has it
        $out['code_locked'] = (int) $o['code_tries'] >= Orders::CODE_TRIES;
        $out['guest'] = (bool) one('SELECT is_guest FROM users WHERE id = ?', [$o['user_id']])['is_guest'];
        $full = $reveal || self::canSeeContact($staff, $o);
        if ($full) {
            $hi = "Hi {$a['recipient']}, it's Foodstuff about your order #{$o['ref']}.";
            $out['customer'] = $user + ['whatsapp_link' => Notify::wa($user['whatsapp'] ?: $user['phone'], "Hi {$user['name']}, it's Foodstuff about your order #{$o['ref']}.")];
            $out['address']['whatsapp_link'] = Notify::wa($a['whatsapp'] ?? $a['phone'] ?? null, $hi);
            $out['address']['map_link'] = isset($a['lat']) ? "https://www.google.com/maps/dir/?api=1&destination={$a['lat']},{$a['lng']}" : null;
        } else {
            $out['customer'] = ['name' => $user['name'], 'phone' => Privacy::phone($user['phone']), 'email' => Privacy::email($user['email'])];
            $out['address'] = Privacy::address($a);
        }
        $out['contact_hidden'] = !$full;
        $out['can_reveal'] = !$full && Auth::can($staff, 'pii.reveal');
        return ['order' => $out,
            'riders' => array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'phone' => $r['phone'], 'bike_plate' => $r['bike_plate'],
                'city' => $r['city'], 'rating' => (float) $r['rating'], 'busy' => (int) $r['busy'] > 0], $riders),
            'next_dispatch_no' => self::nextDispatchNo($a['city'] ?? 'Lagos'),
            'can_dispatch' => Auth::can($staff, 'orders.dispatch')];
    }

    /** Show hidden customer details for one order (support calling a customer back). Needs a reason; logged. */
    public static function revealOrder(string $id): array
    {
        $staff = Auth::requirePerm('pii.reveal');
        $d = validate(['reason' => 'required,min:3,max:200']);
        $o = one('SELECT ref FROM orders WHERE id = ?', [(int) $id]) ?? abort(404, 'Order not found.');
        Privacy::audit($staff, 'reveal_order_contact', "order #{$o['ref']}", $d['reason']);
        return self::order($id, true);
    }

    private static function nextDispatchNo(string $city): string
    {
        $code = strtoupper(substr(preg_replace('/[^A-Za-z]/', '', $city) ?: 'NG', 0, 3));
        $code = ['LAG' => 'LAG', 'IBA' => 'IBD', 'ABU' => 'ABJ', 'ENU' => 'ENU'][$code] ?? $code;
        $n = (int) (one('SELECT COUNT(*) c FROM orders WHERE dispatch_no IS NOT NULL')['c']) + 100;
        return sprintf('DSP-%04d-%s', $n, $code);
    }

    public static function assignRider(string $id): array
    {
        $staff = Auth::requirePerm('orders.dispatch');
        $o = one('SELECT * FROM orders WHERE id = ?', [(int) $id]) ?? abort(404, 'Order not found.');
        if ($o['payment_status'] !== 'paid') abort(422, 'This order has not been paid yet.');
        if (!in_array($o['status'], self::ACTIVE, true)) abort(422, 'This order is already ' . (Orders::STATUS_LABELS[$o['status']] ?? $o['status']) . '.');
        $d = validate(['rider_id' => 'required,int', 'dispatch_no' => 'max:40']);
        $r = one('SELECT * FROM riders WHERE id = ? AND active = 1', [$d['rider_id']]) ?? abort(422, 'Choose a rider.');
        $a = json_decode($o['address_json'], true);
        $dispatch = $d['dispatch_no'] ?? null ?: self::nextDispatchNo($a['city'] ?? 'Lagos');
        update('orders', ['rider_id' => $r['id'], 'dispatch_no' => $dispatch, 'status' => 'on_the_way'], 'id = :id', ['id' => $o['id']]);
        if (!one("SELECT id FROM order_events WHERE order_id = ? AND status = 'awaiting_rider'", [$o['id']])) Orders::event((int) $o['id'], 'awaiting_rider', 'Packed and ready');
        Orders::event((int) $o['id'], 'on_the_way', "Rider {$r['name']} · $dispatch");
        $u = one('SELECT * FROM users WHERE id = ?', [$o['user_id']]);
        $riderWa = Notify::wa($r['whatsapp'] ?: $r['phone']);
        Orders::stage($o, 'rider');
        Notify::sms($u['phone'], "Foodstuff: {$r['name']} ({$r['phone']}, bike {$r['bike_plate']}) is delivering #{$o['ref']}. Dispatch no. $dispatch. Your code: {$o['delivery_code']}. WhatsApp: $riderWa");
        if (!empty($a['for_other']) && !empty($a['phone']) && normalize_phone($a['phone']) !== $u['phone']) {
            Notify::sms(normalize_phone($a['phone']), "Foodstuff: {$r['name']} ({$r['phone']}) is on the way with your order #{$o['ref']}. Code for the rider: {$o['delivery_code']}. WhatsApp: $riderWa");
        }
        // The rider: in the rider app, and by SMS (with the customer's WhatsApp link).
        $custWa = Notify::wa($a['whatsapp'] ?? $a['phone'] ?? $u['phone'], "Hi, I'm {$r['name']}, your Foodstuff rider with order #{$o['ref']}.");
        if ($r['user_id']) Notify::email((int) $r['user_id'], Emails::riderJob($o, $a, $dispatch));
        if ($r['user_id']) Notify::user((int) $r['user_id'], 'order', "New delivery #{$o['ref']}", "To {$a['recipient']}, " . trim(($a['area'] ?? '') . ', ' . $a['city'], ', ') . ". Dispatch no. $dispatch.", '/rider');
        Notify::sms($r['phone'], "Foodstuff delivery #{$o['ref']} ($dispatch): {$a['recipient']}, {$a['phone']}, {$a['line']}, " . trim(($a['area'] ?? '') . ' ' . $a['city']) . ". WhatsApp: $custWa. Open the rider app: " . Emails::site('/rider'));
        Privacy::audit($staff, 'assign_rider', "order #{$o['ref']}", $r['name']);
        return self::order($id);
    }

    public static function setStatus(string $id): array
    {
        $staff = Auth::requirePerm('orders.dispatch');
        $o = one('SELECT * FROM orders WHERE id = ?', [(int) $id]) ?? abort(404, 'Order not found.');
        $d = validate(['status' => 'required,in:packing|awaiting_rider|on_the_way|delivered|cancelled']);
        if (in_array($o['status'], ['delivered', 'cancelled'], true) && $d['status'] !== $o['status']) abort(422, 'This order is finished and can’t be changed.');
        if ($d['status'] === 'delivered') {
            // Needs the customer's code, like the rider. Only an admin can skip it, with a reason (logged).
            $reason = trim((string) input('override_reason', ''));
            if ($reason !== '') {
                if ($staff['role'] !== 'admin') abort(403, 'Only an admin can mark an order delivered without the code.');
                if (mb_strlen($reason) < 10) abort(422, 'Write why there is no code (at least 10 characters).', ['override_reason' => 'Too short']);
                Orders::delivered($o, "Marked delivered WITHOUT code by {$staff['name']}: " . mb_substr($reason, 0, 200));
                Privacy::audit($staff, 'order_status', "order #{$o['ref']}", 'delivered without code: ' . mb_substr($reason, 0, 200));
                return self::order($id);
            }
            if ($o['status'] !== 'on_the_way') abort(422, 'Assign a rider first.');
            Orders::checkCode($o, (string) input('code', ''), "staff {$staff['name']}");
            Orders::delivered($o, 'Marked delivered by ' . $staff['name'] . ' (code checked)'); Privacy::audit($staff, 'order_status', "order #{$o['ref']}", 'delivered'); return self::order($id); }
        if ($o['payment_status'] !== 'paid' && $d['status'] !== 'cancelled') abort(422, 'This order has not been paid yet.');
        $extra = $d['status'] === 'delivered' ? ['delivered_at' => now()] : [];
        update('orders', ['status' => $d['status']] + $extra, 'id = :id', ['id' => $o['id']]);
        Orders::event((int) $o['id'], $d['status'], input('note'));
        $stage = ['packing' => 'packing', 'awaiting_rider' => 'packed', 'cancelled' => 'cancelled'][$d['status']] ?? null;
        $guest = (bool) (one('SELECT is_guest FROM users WHERE id = ?', [$o['user_id']])['is_guest'] ?? false);
        if ($d['status'] === 'cancelled' && $o['payment_status'] === 'paid' && $o['status'] !== 'cancelled') {
            // Guests have no account to spend wallet money with: refund their card/bank through Paystack instead.
            if ($guest && $o['payment_method'] === 'paystack' && $o['paystack_ref'] && Paystack::refund($o['paystack_ref'], (int) $o['total'])) {
                update('orders', ['payment_status' => 'refunded'], 'id = :id', ['id' => $o['id']]);
            } else {
                self::refundToWallet($o, (int) $o['total'], "Refund for cancelled #{$o['ref']}");
            }
        }
        if ($stage && $d['status'] !== $o['status']) Orders::stage($o, $stage);
        if ($d['status'] === 'cancelled' && $d['status'] !== $o['status']) {
            $cu = one('SELECT phone FROM users WHERE id = ?', [$o['user_id']]);
            if ($cu) Notify::sms($cu['phone'], "Foodstuff: order #{$o['ref']} was cancelled." . ($o['payment_status'] === 'paid' ? ' Your payment was refunded to your Foodstuff wallet.' : '') . ' Questions? Open the app → Help.');
        }
        Privacy::audit($staff, 'order_status', "order #{$o['ref']}", $d['status']);
        return self::order($id);
    }

    private static function refundToWallet(array $o, int $amount, string $reason): void
    {
        tx(function () use ($o, $amount, $reason) {
            q('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?', [$amount, $o['user_id']]);
            insert('wallet_transactions', ['user_id' => $o['user_id'], 'amount' => $amount, 'reason' => $reason, 'created_at' => now()]);
        });
    }

    /* ---------- support ---------- */
    public static function tickets(): array
    {
        Auth::requirePerm('tickets');
        $where = '1=1'; $params = [];
        if ($s = input('status')) { $where = 'status = ?'; $params[] = $s; }
        $rows = all("SELECT t.*, u.name customer FROM tickets t JOIN users u ON u.id = t.user_id WHERE $where ORDER BY (t.status = 'resolved'), t.updated_at DESC LIMIT 100", $params);
        return ['tickets' => array_map(fn($t) => SupportController::ticket($t) + ['customer' => $t['customer']], $rows)];
    }

    public static function ticket(string $id): array
    {
        Auth::requirePerm('tickets');
        $t = one('SELECT t.*, u.name customer, u.phone customer_phone FROM tickets t JOIN users u ON u.id = t.user_id WHERE t.id = ?', [(int) $id]) ?? abort(404, 'Ticket not found.');
        $order = $t['order_id'] ? one('SELECT * FROM orders WHERE id = ?', [$t['order_id']]) : null;
        $assignee = $t['assignee_id'] ? one('SELECT name FROM users WHERE id = ?', [$t['assignee_id']]) : null;
        return ['ticket' => SupportController::ticket($t, true) + ['customer' => $t['customer'], 'customer_phone' => $t['customer_phone'],
            'assignee' => $assignee['name'] ?? null, 'order_total' => $order ? (int) $order['total'] : null,
            'order_id' => $order ? (int) $order['id'] : null, 'stalls' => $order ? self::orderRow($order)['stalls'] : []]];
    }

    public static function replyTicket(string $id): array
    {
        $staff = Auth::requirePerm('tickets');
        $t = one('SELECT * FROM tickets WHERE id = ?', [(int) $id]) ?? abort(404, 'Ticket not found.');
        $body = trim((string) input('message', ''));
        if ($body === '') abort(422, 'Type a reply.');
        insert('ticket_messages', ['ticket_id' => $t['id'], 'user_id' => $staff['id'], 'is_staff' => 1, 'body' => mb_substr($body, 0, 2000), 'created_at' => now()]);
        update('tickets', ['updated_at' => now(), 'assignee_id' => $t['assignee_id'] ?: $staff['id'],
            'status' => $t['status'] === 'open' ? 'in_review' : $t['status']], 'id = :id', ['id' => $t['id']]);
        Notify::user((int) $t['user_id'], 'ticket', "New reply on #{$t['ref']}", mb_strimwidth($body, 0, 120, '…'), "/support/{$t['ref']}");
        return self::ticket($id);
    }

    public static function resolveTicket(string $id): array
    {
        Auth::requirePerm('tickets');
        $t = one('SELECT * FROM tickets WHERE id = ?', [(int) $id]) ?? abort(404, 'Ticket not found.');
        $refund = (int) input('refund', 0);
        if ($refund > 0) {
            $o = $t['order_id'] ? one('SELECT * FROM orders WHERE id = ?', [$t['order_id']]) : null;
            if (!$o || $refund > (int) $o['total']) abort(422, 'Refund cannot be more than the order total.');
            self::refundToWallet($o, $refund, "Refund for ticket #{$t['ref']}");
        }
        update('tickets', ['status' => 'resolved', 'updated_at' => now()], 'id = :id', ['id' => $t['id']]);
        Notify::user((int) $t['user_id'], 'ticket', "Ticket #{$t['ref']} resolved",
            $refund ? '₦' . number_format($refund) . ' was refunded to your wallet.' : 'Thanks for your patience.', "/support/{$t['ref']}");
        return self::ticket($id);
    }

    /* ---------- reference data ---------- */
    public static function stalls(): array
    {
        Auth::requirePerm('stores.view');
        return ['stalls' => array_map(fn($s) => CatalogController::stall($s) + ['code' => $s['code'] ?: sprintf('V-%03d', $s['id']), 'active' => (bool) $s['active'],
            'image_path' => $s['image'], 'specialties_text' => $s['specialties'], 'category_id' => $s['category_id'] ? (int) $s['category_id'] : null, 'delivery_min' => (int) $s['delivery_min'], 'delivery_max' => (int) $s['delivery_max'],
            'products_count' => (int) one('SELECT COUNT(*) c FROM products WHERE stall_id = ?', [$s['id']])['c']],
            all('SELECT * FROM stalls WHERE archived = 0 ORDER BY name')),
            'categories' => all('SELECT id, slug, name FROM categories ORDER BY sort')];
    }

    /** Add or edit a store (vendor profile). Each gets a public code (V-001...) and a quality rating set by the team. */
    public static function saveStall(?string $id = null): array
    {
        $staff = Auth::requirePerm('products.edit');
        $d = validate(['name' => 'required', 'market' => 'required', 'city' => 'required']);
        $rating = round((float) input('rating', 5), 1);
        if ($rating < 1 || $rating > 5) abort(422, 'Quality rating is from 1 to 5.', ['rating' => '1 to 5']);
        $min = max(0, (int) input('delivery_min', 1)); $max = max($min, (int) input('delivery_max', 2));
        $row = [
            'name' => mb_substr(trim($d['name']), 0, 160),
            'short_name' => mb_substr(trim((string) input('short_name', '')) ?: explode(' ', trim($d['name']))[0], 0, 80),
            'market' => mb_substr(trim($d['market']), 0, 160), 'city' => mb_substr(trim($d['city']), 0, 80),
            'story' => mb_substr(trim((string) input('story', '')), 0, 2000) ?: null,
            'specialties' => mb_substr(trim((string) input('specialties', '')), 0, 255) ?: null,
            'hours' => mb_substr(trim((string) input('hours', '')), 0, 120) ?: null,
            'rating' => $rating, 'delivery_min' => $min, 'delivery_max' => $max,
            'active' => input('active', true) ? 1 : 0,
        ];
        // Each vendor sells one kind of thing (rice, fish, garri...).
        $cat = (int) input('category_id', 0);
        if (!$cat || !one('SELECT id FROM categories WHERE id = ?', [$cat])) abort(422, 'Choose what this vendor sells.', ['category_id' => 'Required']);
        $row['category_id'] = $cat;
        if ($id && ($other = one('SELECT c.name FROM products p JOIN categories c ON c.id = p.category_id WHERE p.stall_id = ? AND p.category_id <> ? AND p.status = ? LIMIT 1', [(int) $id, $cat, 'live']))) {
            abort(422, "This vendor still has {$other['name']} on sale. A vendor sells one kind of thing: move or remove those products first.", ['category_id' => 'Products in another category']);
        }
        if ($img = trim((string) input('image', ''))) {
            if ((!preg_match('#^(uploads/)?products/[A-Za-z0-9_./-]+$#', $img) && !PhotoLibrary::has($img)) || str_contains($img, '..')) abort(422, 'Upload the photo again.');
            $row['image'] = $img;
        }
        if ($id) {
            one('SELECT id FROM stalls WHERE id = ?', [(int) $id]) ?? abort(404, 'Store not found.');
            update('stalls', $row, 'id = :id', ['id' => (int) $id]);
            $sid = (int) $id;
        } else {
            $slug = slugify($row['name']); $base = $slug; $n = 2;
            while (one('SELECT id FROM stalls WHERE slug = ?', [$slug])) $slug = $base . '-' . $n++;
            $sid = insert('stalls', $row + ['slug' => $slug, 'reviews_count' => 0, 'customers_count' => 0, 'on_time_pct' => 95, 'created_at' => now()]);
            update('stalls', ['code' => sprintf('V-%03d', $sid)], 'id = :id', ['id' => $sid]);
        }
        Privacy::audit($staff, 'store', "store $sid", $id ? 'edited' : 'added');
        return self::stalls();
    }

    public static function customers(): array
    {
        Auth::requirePerm('customers.view');
        $rows = all("SELECT u.id, u.name, CASE WHEN u.is_guest = 1 THEN u.whatsapp ELSE u.phone END phone, u.email, u.city, u.state, u.created_at, u.wallet_balance, u.marketing_email,
            (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.payment_status = 'paid') orders,
            (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.user_id = u.id AND o.payment_status = 'paid') spent
            FROM users u WHERE u.role = 'customer' AND u.phone NOT LIKE 'deleted-%' ORDER BY u.id DESC LIMIT 200");
        // Phone numbers and emails are hidden in the list; "Show" reveals one and is logged.
        return ['customers' => array_map(fn($c) => ['phone' => Privacy::phone($c['phone']), 'email' => Privacy::email($c['email'])] + $c, $rows)];
    }

    public static function revealCustomer(string $id): array
    {
        $staff = Auth::requirePerm('pii.reveal');
        if (!Auth::can($staff, 'customers.view')) abort(403, 'You do not have access to this area.');
        $d = validate(['reason' => 'required,min:3,max:200']);
        $c = one("SELECT id, name, CASE WHEN is_guest = 1 THEN whatsapp ELSE phone END phone, email, whatsapp FROM users WHERE id = ? AND role = 'customer'", [(int) $id]) ?? abort(404, 'Customer not found.');
        Privacy::audit($staff, 'reveal_customer_contact', "customer #{$c['id']} {$c['name']}", $d['reason']);
        return ['customer' => $c + ['whatsapp_link' => Notify::wa($c['whatsapp'] ?: $c['phone'])]];
    }

    public static function riders(): array
    {
        Auth::requirePerm('riders.view');
        return ['riders' => all("SELECT r.*, (SELECT email FROM users WHERE id = r.user_id) email, (SELECT COUNT(*) FROM orders o WHERE o.rider_id = r.id AND o.status = 'delivered') deliveries,
            (SELECT COUNT(*) FROM orders o WHERE o.rider_id = r.id AND o.status = 'on_the_way') active_orders FROM riders r ORDER BY r.name")];
    }
}
