<?php
declare(strict_types=1);

/**
 * Sales days, e.g. "Farmers Monday": chosen items at a special price, on chosen days and hours (Lagos time),
 * each with a set number for sale. Prices are always checked here, on the server.
 */
final class Sales
{
    public const DAY_NAMES = [1 => 'Monday', 2 => 'Tuesday', 3 => 'Wednesday', 4 => 'Thursday', 5 => 'Friday', 6 => 'Saturday', 7 => 'Sunday'];

    public static function now(): DateTimeImmutable { return new DateTimeImmutable('now', new DateTimeZone('Africa/Lagos')); }

    /** @return int[] weekdays it runs (1 = Monday), empty = every day */
    public static function days(array $s): array
    {
        return array_values(array_filter(array_map('intval', explode(',', (string) $s['days'])), fn($d) => $d >= 1 && $d <= 7));
    }

    /** Does the sale run on this date (ignoring the hours)? */
    public static function runsOn(array $s, DateTimeImmutable $d): bool
    {
        $day = $d->format('Y-m-d');
        if ($s['starts_on'] && $day < $s['starts_on']) return false;
        if ($s['ends_on'] && $day > $s['ends_on']) return false;
        $days = self::days($s);
        return !$days || in_array((int) $d->format('N'), $days, true);
    }

    private static function at(DateTimeImmutable $d, string $hhmm): DateTimeImmutable
    {
        [$h, $m] = array_map('intval', explode(':', $hhmm . ':0'));
        return $d->setTime($h, $m);
    }

    /** Is it on right now? */
    public static function isLive(array $s, ?DateTimeImmutable $now = null): bool
    {
        $now ??= self::now();
        if (!(int) $s['active'] || !self::runsOn($s, $now)) return false;
        return $now >= self::at($now, $s['open_from']) && $now < self::at($now, $s['open_to']);
    }

    /** When it next opens (null if never again). */
    public static function nextOpen(array $s, ?DateTimeImmutable $now = null): ?DateTimeImmutable
    {
        $now ??= self::now();
        if (!(int) $s['active']) return null;
        for ($i = 0; $i <= 62; $i++) {
            $d = $now->modify("+$i day");
            if (!self::runsOn($s, $d)) continue;
            $open = self::at($d, $s['open_from']);
            if ($open > $now) return $open;
        }
        return null;
    }

    /** How many are left in today's run. */
    public static function remaining(array $item, ?DateTimeImmutable $now = null): int
    {
        $run = ($now ?? self::now())->format('Y-m-d');
        $sold = ($item['run_key'] ?? null) === $run ? (int) $item['sold'] : 0;
        return max(0, (int) $item['qty_limit'] - $sold);
    }

    /** A sale item that can be bought right now at its sale price, or null. */
    public static function liveItem(int $saleItemId, int $variantId): ?array
    {
        $i = one('SELECT i.*, s.name sale_name, s.slug sale_slug, s.active, s.days, s.starts_on, s.ends_on, s.open_from, s.open_to
            FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE i.id = ? AND i.variant_id = ?', [$saleItemId, $variantId]);
        if (!$i || !self::isLive($i)) return null;
        return $i + ['remaining' => self::remaining($i)];
    }

    /** Count what was bought (at payment). */
    public static function sold(int $saleItemId, int $qty): void
    {
        $run = self::now()->format('Y-m-d');
        q('UPDATE sale_items SET sold = CASE WHEN run_key = ? THEN sold + ? ELSE ? END, run_key = ? WHERE id = ?', [$run, $qty, $qty, $run, $saleItemId]);
    }

    public static function present(array $s, bool $withItems = false): array
    {
        $now = self::now();
        $live = self::isLive($s, $now);
        $next = $live ? null : self::nextOpen($s, $now);
        $out = [
            'id' => (int) $s['id'], 'slug' => $s['slug'], 'name' => $s['name'], 'tagline' => $s['tagline'],
            'image' => $s['image'] ? img_url($s['image'], 'lg') : null, 'image_path' => $s['image'],
            'days' => self::days($s), 'starts_on' => $s['starts_on'], 'ends_on' => $s['ends_on'], 'open_from' => $s['open_from'], 'open_to' => $s['open_to'],
            'active' => (bool) (int) $s['active'], 'live' => $live,
            'ends_at' => $live ? self::at($now, $s['open_to'])->format(DATE_ATOM) : null,
            'next_at' => $next?->format(DATE_ATOM),
            'when' => self::when($s),
        ];
        if ($withItems) {
            $out['items'] = array_map(function ($i) use ($now) {
                return ['id' => (int) $i['id'], 'variant_id' => (int) $i['variant_id'], 'price' => (int) $i['price'], 'was' => (int) $i['normal'],
                    'qty_limit' => (int) $i['qty_limit'], 'remaining' => self::remaining($i, $now), 'measure' => $i['measure'],
                    'product' => ['id' => (int) $i['product_id'], 'name' => $i['product_name'], 'slug' => $i['slug'], 'image' => img_url($i['image']), 'live' => $i['status'] === 'live' && (int) $i['stall_active'] === 1],
                    'stall' => ['id' => (int) $i['stall_id'], 'name' => $i['stall_name'], 'short_name' => $i['short_name'], 'slug' => $i['stall_slug'], 'image' => img_url($i['stall_image'])]];
            }, all('SELECT i.*, v.measure, COALESCE(NULLIF(v.price_max, 0), v.price) normal, p.id product_id, p.name product_name, p.slug, p.image, p.status,
                    s.id stall_id, s.name stall_name, s.short_name, s.slug stall_slug, s.image stall_image, s.active stall_active
                FROM sale_items i JOIN product_variants v ON v.id = i.variant_id JOIN products p ON p.id = v.product_id JOIN stalls s ON s.id = p.stall_id
                WHERE i.sale_id = ? ORDER BY i.sort, i.id', [$s['id']]));
        }
        return $out;
    }

    /** "Every Monday, 6am – 8pm" */
    public static function when(array $s): string
    {
        $days = self::days($s);
        $d = !$days ? 'Every day' : 'Every ' . implode(', ', array_map(fn($x) => self::DAY_NAMES[$x], $days));
        if ($s['starts_on'] && $s['ends_on'] && $s['starts_on'] === $s['ends_on']) $d = date('D j M', strtotime($s['starts_on']));
        $t = fn($hm) => ltrim(date('g:ia', strtotime("2000-01-01 $hm")), '0');
        return "$d, " . $t($s['open_from']) . ' – ' . $t($s['open_to']);
    }

    /** Admin: save a sale and its items (all or nothing). */
    public static function save(array $staff, ?int $id): array
    {
        $d = validate(['name' => 'required,min:3,max:120', 'tagline' => 'max:200']);
        $days = array_values(array_unique(array_filter(array_map('intval', (array) input('days', [])), fn($x) => $x >= 1 && $x <= 7)));
        sort($days);
        $from = (string) input('open_from', '06:00'); $to = (string) input('open_to', '20:00');
        $time = '/^([01]\d|2[0-3]):[0-5]\d$/';
        if (!preg_match($time, $from) || !preg_match($time, $to) || $from >= $to) abort(422, 'The closing time must be after the opening time.', ['open_to' => 'After opening']);
        $date = fn($v) => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $v) ? (string) $v : null;
        $startsOn = $date(input('starts_on')); $endsOn = $date(input('ends_on'));
        if ($startsOn && $endsOn && $endsOn < $startsOn) abort(422, 'The last day must be after the first day.', ['ends_on' => 'After the first day']);
        if (!$days && !$startsOn) abort(422, 'Choose the day(s) it runs, or a date.', ['days' => 'Required']);
        $image = trim((string) input('image', ''));
        if ($image !== '' && !PhotoLibrary::has($image) && !preg_match('#^uploads/products/[A-Za-z0-9_./-]+$#', $image)) abort(422, 'Choose the photo again.');

        $items = []; $errors = []; $seen = [];
        foreach ((array) input('items', []) as $n => $it) {
            $vid = (int) ($it['variant_id'] ?? 0);
            $v = one("SELECT v.id, v.measure, COALESCE(NULLIF(v.price_max, 0), v.price) normal, p.name FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = ?", [$vid]);
            if (!$v) { $errors["items.$n"] = 'This item no longer exists.'; continue; }
            if (isset($seen[$vid])) { $errors["items.$n"] = 'Already in this sale.'; continue; }
            $seen[$vid] = true;
            $price = (int) preg_replace('/\D/', '', (string) ($it['price'] ?? ''));
            $limit = (int) preg_replace('/\D/', '', (string) ($it['qty_limit'] ?? ''));
            if ($price < 50) { $errors["items.$n"] = "Enter the sale price for {$v['name']}."; continue; }
            if ($price >= (int) $v['normal']) { $errors["items.$n"] = "The sale price for {$v['name']} must be lower than today's ₦" . number_format((int) $v['normal']) . '.'; continue; }
            if ($price < (int) $v['normal'] * 0.3) { $errors["items.$n"] = "₦" . number_format($price) . " is over 70% off {$v['name']}. Check for a missing zero."; continue; }
            if ($limit < 1 || $limit > 10000) { $errors["items.$n"] = "How many {$v['name']} are for sale? (1 to 10,000)"; continue; }
            $items[] = ['variant_id' => $vid, 'price' => $price, 'qty_limit' => $limit];
        }
        if ($errors) abort(422, 'Some items need fixing. Nothing was saved.', $errors);
        if (input('active') && !$items) abort(422, 'Add at least one item before switching the sale on.', ['items' => 'Required']);

        $row = ['name' => trim($d['name']), 'tagline' => trim((string) ($d['tagline'] ?? '')) ?: null, 'image' => $image ?: null,
            'days' => implode(',', $days) ?: null, 'starts_on' => $startsOn, 'ends_on' => $endsOn, 'open_from' => $from, 'open_to' => $to, 'active' => input('active') ? 1 : 0];
        $sid = tx(function () use ($id, $row, $items) {
            if ($id) {
                one('SELECT id FROM sales WHERE id = ?', [$id]) ?? abort(404, 'Sale not found.');
                update('sales', $row, 'id = :id', ['id' => $id]);
            } else {
                $slug = slugify($row['name']); $base = $slug; $n = 2;
                while (one('SELECT id FROM sales WHERE slug = ?', [$slug])) $slug = $base . '-' . $n++;
                $id = insert('sales', $row + ['slug' => $slug, 'created_at' => now()]);
            }
            // Keep what was already sold today for items that stay in the sale.
            $old = []; foreach (all('SELECT * FROM sale_items WHERE sale_id = ?', [$id]) as $o) $old[(int) $o['variant_id']] = $o;
            $keep = [];
            foreach ($items as $i => $it) {
                if (isset($old[$it['variant_id']])) {
                    update('sale_items', ['price' => $it['price'], 'qty_limit' => $it['qty_limit'], 'sort' => $i], 'id = :id', ['id' => $old[$it['variant_id']]['id']]);
                    $keep[] = (int) $old[$it['variant_id']]['id'];
                } else {
                    $keep[] = insert('sale_items', $it + ['sale_id' => $id, 'sort' => $i]);
                }
            }
            q('DELETE FROM sale_items WHERE sale_id = ?' . ($keep ? ' AND id NOT IN (' . implode(',', $keep) . ')' : ''), [$id]);
            return (int) $id;
        });
        Privacy::audit($staff, 'sale_saved', $row['name'], ($row['active'] ? 'on' : 'off') . ', ' . count($items) . ' items');
        return self::present(one('SELECT * FROM sales WHERE id = ?', [$sid]), true);
    }
}
