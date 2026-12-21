<?php
declare(strict_types=1);

final class CatalogController
{
    public static function stall(array $s, ?array $starredIds = null): array
    {
        return [
            'id' => (int) $s['id'], 'slug' => $s['slug'], 'name' => $s['name'], 'short_name' => $s['short_name'],
            'market' => $s['market'], 'city' => $s['city'], 'story' => $s['story'],
            'image' => img_url($s['image']), 'cover' => img_url($s['cover'] ?: $s['image'], 'lg'),
            'rating' => (float) $s['rating'], 'reviews_count' => (int) $s['reviews_count'],
            'customers_count' => (int) $s['customers_count'], 'on_time_pct' => (int) $s['on_time_pct'],
            'delivery_label' => delivery_label((int) $s['delivery_min'], (int) $s['delivery_max']),
            'specialties' => array_values(array_filter(array_map('trim', explode(',', (string) $s['specialties'])))),
            'hours' => $s['hours'],
            'delivers_to' => self::stallZones((int) $s['id']),
            'starred' => $starredIds !== null && in_array((int) $s['id'], $starredIds, true),
        ];
    }

    /** The state the shopper is delivering to (?state=Lagos), if valid. */
    public static function state(): ?string
    {
        $s = input('state');
        return Locations::isState($s) ? $s : null;
    }

    public static function stallZones(int $id): array
    {
        static $map = null;
        if ($map === null) {
            $map = [];
            foreach (all("SELECT stall_id, delivery_zones FROM products WHERE status = 'live'") as $r)
                foreach (array_filter(array_map('trim', explode(',', (string) $r['delivery_zones']))) as $z) $map[(int) $r['stall_id']][$z] = true;
        }
        return array_keys($map[$id] ?? []);
    }

    /**
     * SQL condition: the product delivers to the chosen state (only when we serve it; otherwise everything is
     * listed and marked "not in your state yet"). Empty delivery_zones means every state we serve.
     * @return array{0: string, 1: array} [sql, params]
     */
    private static function stateSql(): array
    {
        $s = self::state();
        if (!$s || !Locations::served($s)) return ['1 = 1', []];
        $zones = env('DB_DRIVER', 'sqlite') === 'mysql'
            ? "CONCAT(',', REPLACE(p.delivery_zones, ' ', ''), ',')"
            : "(',' || REPLACE(p.delivery_zones, ' ', '') || ',')";
        return ["(p.delivery_zones IS NULL OR p.delivery_zones = '' OR $zones LIKE ?)", ['%,' . str_replace(' ', '', $s) . ',%']];
    }

    public static function locations(): array
    {
        return ['states' => Locations::all(), 'default' => 'Lagos', 'markets' => Markets::list()];
    }

    public static function starredIds(): array
    {
        $u = Auth::user();
        return $u ? array_map('intval', array_column(all('SELECT stall_id FROM stars WHERE user_id = ?', [$u['id']]), 'stall_id')) : [];
    }

    private const PRODUCT_SELECT = "SELECT p.*, s.slug stall_slug, s.name stall_name, s.short_name, s.image stall_image, s.city stall_city,
            (SELECT MIN(price) FROM product_variants v WHERE v.product_id = p.id AND v.stock > 0) min_price_in_stock,
            (SELECT MIN(price) FROM product_variants v WHERE v.product_id = p.id) min_price,
            (SELECT SUM(stock) FROM product_variants v WHERE v.product_id = p.id) total_stock,
            c.slug category_slug, c.name category_name
        FROM products p JOIN stalls s ON s.id = p.stall_id LEFT JOIN categories c ON c.id = p.category_id";

    public static function card(array $p): array
    {
        $variant = one('SELECT * FROM product_variants WHERE product_id = ? ORDER BY (stock > 0) DESC, sort, id LIMIT 1', [$p['id']]);
        $inStock = (int) $p['total_stock'] > 0;
        return [
            'id' => (int) $p['id'], 'slug' => $p['slug'], 'name' => $p['name'], 'image' => img_url($p['image']),
            'group_key' => $p['group_key'],
            // Perishables can have a market price range: "price" is what's charged (the top), "price_min" the bottom.
            'price' => (int) ($variant ? max((int) $variant['price'], (int) $variant['price_max']) : $p['min_price']),
            'price_min' => $variant && (int) $variant['price_max'] > (int) $variant['price'] ? (int) $variant['price'] : null,
            'measure' => $variant['measure'] ?? '',
            'variant_id' => $variant ? (int) $variant['id'] : null,
            'in_stock' => $inStock, 'stock' => (int) $p['total_stock'],
            'delivery_label' => delivery_label((int) $p['delivery_min'], (int) $p['delivery_max']),
            'delivery_max' => (int) $p['delivery_max'],
            'delivery_zones' => array_values(array_filter(array_map('trim', explode(',', (string) $p['delivery_zones'])))),
            'delivers' => Locations::delivers($p['delivery_zones'], self::state()),
            'rating' => (float) $p['rating'], 'reviews_count' => (int) $p['reviews_count'],
            'category' => $p['category_name'],
            'stall' => ['id' => (int) $p['stall_id'], 'slug' => $p['stall_slug'], 'name' => $p['stall_name'],
                'short_name' => $p['short_name'], 'image' => img_url($p['stall_image']), 'city' => $p['stall_city']],
        ];
    }

    /** Product cards for these ids, in the same order. */
    public static function cardsByIds(array $ids): array
    {
        if (!$ids) return [];
        $in = implode(',', array_fill(0, count($ids), '?'));
        $rows = all(self::PRODUCT_SELECT . " WHERE p.id IN ($in) AND p.status = 'live' AND s.active = 1", $ids);
        $by = []; foreach ($rows as $r) $by[(int) $r['id']] = self::card($r);
        return array_values(array_filter(array_map(fn($id) => $by[$id] ?? null, $ids)));
    }

    public static function home(): array
    {
        $starred = self::starredIds();
        $stalls = all("SELECT * FROM stalls s WHERE s.active = 1 AND EXISTS (SELECT 1 FROM products p WHERE p.stall_id = s.id AND p.status = 'live') ORDER BY s.customers_count DESC");
        usort($stalls, fn($a, $b) => (int) in_array((int) $b['id'], $starred, true) <=> (int) in_array((int) $a['id'], $starred, true));
        [$zoneSql, $zoneParams] = self::stateSql();
        [$mSql, $mParams] = Markets::sql();
        $popular = all(self::PRODUCT_SELECT . " WHERE p.status = 'live' AND s.active = 1 AND $zoneSql AND $mSql ORDER BY p.featured DESC, p.sold_count DESC LIMIT 10", [...$zoneParams, ...$mParams]);
        if ($market = Markets::chosen()) $stalls = array_values(array_filter($stalls, fn($s) => Markets::of((string) $s['market']) === $market));
        $state = self::state();
        if ($state && Locations::served($state)) {
            $stalls = array_values(array_filter($stalls, fn($s) => in_array($state, self::stallZones((int) $s['id']), true)));
        }
        return [
            'categories' => self::categoryList(),
            'stalls' => array_map(fn($s) => self::stall($s, $starred), $stalls),
            'popular' => array_map([self::class, 'card'], $popular),
            'state' => $state, 'state_served' => $state ? Locations::served($state) : true,
            'delivery' => $state && Locations::served($state) ? self::deliveryFor($stalls) : null,
            'banner' => ['badge' => 'FIRST ORDER', 'title' => 'Free delivery on your first order', 'subtitle' => 'Use code WELCOME0 at checkout',
                'image' => img_url('uploads/photos/hero.jpg', 'lg')],
        ];
    }

    /** How fast we deliver to a state: the quickest store, and the slowest, among stores that deliver there. */
    private static function deliveryFor(array $stalls): ?array
    {
        if (!$stalls) return null;
        usort($stalls, fn($a, $b) => [(int) $a['delivery_max'], (int) $a['delivery_min']] <=> [(int) $b['delivery_max'], (int) $b['delivery_min']]);
        $fast = $stalls[0];
        $max = max(array_map(fn($s) => (int) $s['delivery_max'], $stalls));
        return ['fastest' => delivery_label((int) $fast['delivery_min'], (int) $fast['delivery_max']), 'fastest_store' => $fast['short_name'] ?: $fast['name'],
            'slowest_days' => $max, 'stores' => count($stalls)];
    }

    public static function categoryList(): array
    {
        return array_map(fn($c) => ['slug' => $c['slug'], 'name' => $c['name'], 'count' => (int) $c['n'], 'image' => PhotoLibrary::forCategory($c['slug'])],
            all("SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.status = 'live') n FROM categories c ORDER BY sort"));
    }

    public static function categories(): array { return ['categories' => self::categoryList()]; }

    public static function stalls(): array
    {
        $starred = self::starredIds();
        [$mSql, $mParams] = Markets::sql();
        return ['stalls' => array_map(fn($s) => self::stall($s, $starred), all("SELECT * FROM stalls s WHERE s.active = 1 AND $mSql AND EXISTS (SELECT 1 FROM products p WHERE p.stall_id = s.id AND p.status = 'live') ORDER BY s.customers_count DESC", $mParams)),
            'market' => Markets::chosen()];
    }

    /** Public vendor list: code and quality rating (no vendor logins in phase 1). */
    public static function vendors(): array
    {
        $rows = all("SELECT s.id, s.code, s.slug, s.name, s.market, s.city, s.rating, s.reviews_count, s.on_time_pct, s.specialties, s.image,
                (SELECT COUNT(*) FROM products p WHERE p.stall_id = s.id AND p.status = 'live') products
            FROM stalls s WHERE s.active = 1 ORDER BY (s.reviews_count > 0) DESC, s.rating DESC, s.reviews_count DESC, s.name");
        return ['vendors' => array_map(fn($s) => ['code' => $s['code'] ?: sprintf('V-%03d', $s['id']), 'slug' => $s['slug'], 'name' => $s['name'],
            'market' => $s['market'], 'city' => $s['city'], 'rating' => (float) $s['rating'], 'reviews' => (int) $s['reviews_count'],
            'on_time_pct' => (int) $s['on_time_pct'], 'specialties' => $s['specialties'], 'products' => (int) $s['products'], 'image' => $s['image'] ? img_url($s['image'], 'sm') : null], $rows)];
    }

    public static function showStall(string $slug): array
    {
        $s = one('SELECT * FROM stalls WHERE slug = ? AND active = 1', [$slug]) ?? abort(404, 'Stall not found.');
        $products = all(self::PRODUCT_SELECT . " WHERE p.stall_id = ? AND p.status = 'live' ORDER BY p.sold_count DESC", [$s['id']]);
        $cats = [];
        foreach ($products as $p) if ($p['category_name']) $cats[$p['category_slug']] = ['slug' => $p['category_slug'], 'name' => $p['category_name'],
            'count' => ($cats[$p['category_slug']]['count'] ?? 0) + 1];
        return [
            'stall' => self::stall($s, self::starredIds()) + ['orders_count' => (int) $s['customers_count'] * 3],
            'categories' => array_values($cats),
            'products' => array_map([self::class, 'card'], $products),
        ];
    }

    public static function star(string $id): array
    {
        $u = Auth::require();
        $stall = one('SELECT id FROM stalls WHERE id = ?', [(int) $id]) ?? abort(404, 'Stall not found.');
        if (one('SELECT stall_id FROM stars WHERE user_id = ? AND stall_id = ?', [$u['id'], $stall['id']])) {
            q('DELETE FROM stars WHERE user_id = ? AND stall_id = ?', [$u['id'], $stall['id']]);
            return ['starred' => false];
        }
        insert('stars', ['user_id' => $u['id'], 'stall_id' => $stall['id'], 'created_at' => now()]);
        return ['starred' => true];
    }

    public static function myStalls(): array
    {
        $u = Auth::require();
        $rows = all('SELECT s.* FROM stars x JOIN stalls s ON s.id = x.stall_id WHERE x.user_id = ? ORDER BY x.created_at DESC', [$u['id']]);
        return ['stalls' => array_map(fn($s) => self::stall($s, array_map('intval', array_column($rows, 'id'))), $rows)];
    }

    public static function products(): array
    {
        $where = ["p.status = 'live'", 's.active = 1']; $params = [];
        if ($q = trim((string) input('q', ''))) {
            $where[] = '(LOWER(p.name) LIKE ? OR LOWER(p.tags) LIKE ? OR LOWER(s.name) LIKE ? OR LOWER(c.name) LIKE ?)';
            $like = '%' . mb_strtolower($q) . '%';
            array_push($params, $like, $like, $like, $like);
        }
        if ($cat = input('category')) { $where[] = 'c.slug = ?'; $params[] = $cat; }
        if ($stall = input('stall')) { $where[] = 's.slug = ?'; $params[] = $stall; }
        if ($city = input('city')) { $where[] = 's.city = ?'; $params[] = $city; }
        [$mSql, $mParams] = Markets::sql();
        $where[] = $mSql; array_push($params, ...$mParams);
        // Units to filter by: the ones sold by everything else that matches.
        $baseIds = array_map(fn($r) => (int) $r['id'], all('SELECT p.id FROM products p JOIN stalls s ON s.id = p.stall_id LEFT JOIN categories c ON c.id = p.category_id WHERE '
            . implode(' AND ', $where) . ' AND ' . self::stateSql()[0] . ' LIMIT 1000', [...$params, ...self::stateSql()[1]]));
        $unit = input('unit');
        if ($unit && isset(Units::LIST[$unit])) { [$uSql, $uParams] = Units::sql($unit); $where[] = $uSql; array_push($params, ...$uParams); } else $unit = null;
        [$zoneSql, $zoneParams] = self::stateSql();
        $where[] = $zoneSql; array_push($params, ...$zoneParams);
        $order = match (input('sort', 'popular')) {
            'price' => '(min_price_in_stock IS NULL), min_price_in_stock ASC',
            'fastest' => 'p.delivery_max ASC, p.sold_count DESC',
            'rating' => 'p.rating DESC',
            'newest' => 'p.id DESC',
            default => 'p.sold_count DESC',
        };
        $limit = min(60, max(1, (int) input('limit', 40)));
        $rows = all(self::PRODUCT_SELECT . ' WHERE ' . implode(' AND ', $where) . " ORDER BY $order LIMIT $limit", $params);
        $cards = array_map([self::class, 'card'], $rows);
        $units = [];
        if ($baseIds) foreach (all('SELECT product_id, measure FROM product_variants WHERE product_id IN (' . implode(',', $baseIds) . ')') as $v)
            if ($k = Units::of($v['measure'])) $units[$k][(int) $v['product_id']] = true;
        $unitList = [];
        foreach (Units::LIST as $k => [$label]) if (isset($units[$k])) $unitList[] = ['key' => $k, 'label' => $label, 'count' => count($units[$k])];
        if (input('sort') === 'price') usort($cards, fn($a, $b) => [$b['in_stock'], $a['price']] <=> [$a['in_stock'], $b['price']]);

        // "N stores sell X": count stores per item group in the results.
        $groups = [];
        foreach ($cards as $c) $groups[$c['group_key']][$c['stall']['id']] = true;
        $best = null;
        foreach ($cards as $c) if ($c['in_stock'] && ($best === null || $c['price'] < $best['price']) && count($groups[$c['group_key']]) > 1) $best = $c;

        return ['products' => $cards, 'total' => count($cards),
            'stall_count' => count(array_unique(array_map(fn($c) => $c['stall']['id'], $cards))),
            'best_price_id' => $best['id'] ?? null, 'market' => Markets::chosen(), 'units' => $unitList, 'unit' => $unit,
            'state' => self::state(), 'state_served' => self::state() ? Locations::served(self::state()) : true];
    }

    public static function showProduct(string $slug): array
    {
        $p = one(self::PRODUCT_SELECT . " WHERE p.slug = ? AND p.status = 'live'", [$slug]) ?? abort(404, 'Product not found.');
        $variants = array_map(fn($v) => ['id' => (int) $v['id'], 'measure' => $v['measure'], 'price' => max((int) $v['price'], (int) $v['price_max']),
            'price_min' => (int) $v['price_max'] > (int) $v['price'] ? (int) $v['price'] : null,
            'bulk_price' => $v['bulk_price'] !== null ? (int) $v['bulk_price'] : null, 'stock' => (int) $v['stock'], 'in_stock' => $v['stock'] > 0],
            all('SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort, id', [$p['id']]));
        $paths = array_column(all('SELECT path FROM product_images WHERE product_id = ? ORDER BY sort, id', [$p['id']]), 'path') ?: [$p['image']];
        $images = array_map(fn($x) => img_url($x, 'lg'), $paths);
        $thumbs = array_map(fn($x) => img_url($x, 'sm'), $paths);
        [$zoneSql, $zoneParams] = self::stateSql();
        $others = all(self::PRODUCT_SELECT . " WHERE p.group_key = ? AND p.id <> ? AND p.status = 'live' AND s.active = 1 AND $zoneSql", [$p['group_key'], $p['id'], ...$zoneParams]);
        $measure = $variants[0]['measure'] ?? null;
        $alsoSold = array_map(function ($o) use ($measure) {
            $c = self::card($o);
            // Compare like for like: show the same measure (e.g. 5 litres) when the other store sells it.
            $same = $measure ? one('SELECT * FROM product_variants WHERE product_id = ? AND measure = ? AND stock > 0', [$o['id'], $measure]) : null;
            if ($same) $c = ['price' => max((int) $same['price'], (int) $same['price_max']), 'price_min' => (int) $same['price_max'] > (int) $same['price'] ? (int) $same['price'] : null, 'measure' => $same['measure'], 'variant_id' => (int) $same['id']] + $c;
            return $c;
        }, $others);
        usort($alsoSold, fn($a, $b) => [$b['in_stock'], $a['price']] <=> [$a['in_stock'], $b['price']]);
        $u = Auth::user();
        $stall = one('SELECT * FROM stalls WHERE id = ?', [$p['stall_id']]);
        $related = all(self::PRODUCT_SELECT . " WHERE p.category_id = ? AND p.group_key <> ? AND p.status = 'live' AND s.active = 1 AND $zoneSql ORDER BY p.sold_count DESC LIMIT 5",
            [$p['category_id'], $p['group_key'], ...$zoneParams]);
        return [
            'product' => self::card($p) + [
                'description' => $p['description'], 'origin' => $p['origin'], 'ships_from' => $p['ships_from'],
                'variants' => $variants, 'images' => $images, 'thumbs' => $thumbs, 'tags' => $p['tags'],
                'allow_swap' => (bool) $p['allow_swap'],
                'restock_alert' => $u ? (bool) one('SELECT 1 FROM restock_alerts WHERE user_id = ? AND product_id = ?', [$u['id'], $p['id']]) : false,
            ],
            'stall' => self::stall($stall, self::starredIds()),
            'also_sold_by' => $alsoSold,
            'related' => array_map([self::class, 'card'], $related),
        ];
    }

    public static function restockAlert(string $id): array
    {
        $u = Auth::require();
        one('SELECT id FROM products WHERE id = ?', [(int) $id]) ?? abort(404, 'Product not found.');
        if (one('SELECT 1 FROM restock_alerts WHERE user_id = ? AND product_id = ?', [$u['id'], (int) $id])) {
            q('DELETE FROM restock_alerts WHERE user_id = ? AND product_id = ?', [$u['id'], (int) $id]);
            return ['subscribed' => false];
        }
        insert('restock_alerts', ['user_id' => $u['id'], 'product_id' => (int) $id, 'created_at' => now()]);
        return ['subscribed' => true];
    }
}
