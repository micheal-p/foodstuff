<?php
declare(strict_types=1);

/**
 * Delivery prices.
 *  1. The admin's price for the customer's area, from that store (Admin → Delivery prices).
 *  2. Else the admin's "everywhere else in <state>" price for that store.
 *  3. Else a suggested price by distance (DELIVERY_* in .env), so nothing is ever free by mistake.
 * Then surge: active rules (rain, Friday evening, Christmas rush...) add a percent and/or an amount,
 * capped by the admin's maximum. The price is fixed once the order is placed.
 */
final class Delivery
{
    private const ROAD_FACTOR = 1.3;
    private const NEAR_KM = 4.0; // a pin within this (straight-line) distance of a known area belongs to it

    private static function cfg(string $k, int $default): int { return (int) env($k, (string) $default); }

    public static function km(float $lat1, float $lng1, float $lat2, float $lng2, float $factor = self::ROAD_FACTOR): float
    {
        $r = 6371; $dLat = deg2rad($lat2 - $lat1); $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
        return 2 * $r * asin(min(1, sqrt($a))) * $factor;
    }

    /** Price by distance: the suggestion shown to admins, and the fallback when no price is set. */
    public static function suggested(float $km): array
    {
        $round = fn($n) => (int) (ceil($n / 50) * 50);
        if ($km <= self::cfg('DELIVERY_CITY_KM', 60)) {
            $fee = $round(self::cfg('DELIVERY_BASE', 700) + self::cfg('DELIVERY_PER_KM', 110) * $km);
            return ['fee' => max(self::cfg('DELIVERY_MIN', 1000), min(self::cfg('DELIVERY_CITY_MAX', 6000), $fee)), 'intercity' => false];
        }
        $fee = $round(self::cfg('DELIVERY_INTERCITY_BASE', 3500) + self::cfg('DELIVERY_INTERCITY_PER_KM', 12) * $km);
        return ['fee' => min(self::cfg('DELIVERY_INTERCITY_MAX', 15000), $fee), 'intercity' => true];
    }

    /** Which of our areas a delivery point is in: the nearest known area to the pin, else the area / town name. */
    public static function areaOf(?array $to): ?string
    {
        $state = $to['state'] ?? null;
        if (!$state || !isset(Areas::LIST[$state])) return null;
        if (isset($to['lat'], $to['lng']) && empty($to['rough'])) {
            $best = null; $bestKm = self::NEAR_KM;
            foreach (Areas::LIST[$state] as [$name, $lat, $lng]) {
                $d = self::km((float) $to['lat'], (float) $to['lng'], $lat, $lng, 1.0);
                if ($d < $bestKm) { $best = $name; $bestKm = $d; }
            }
            if ($best) return $best;
        }
        $norm = fn($s) => preg_replace('/[^a-z0-9]/', '', strtolower((string) $s));
        foreach ([$to['area'] ?? null, $to['city'] ?? null] as $n) {
            if (!$n) continue;
            foreach (Areas::LIST[$state] as [$name]) if ($norm($name) === $norm($n)) return $name;
        }
        return null;
    }

    private static array $rates = [];
    private static function rate(int $stallId, string $state, string $area): ?int
    {
        if (!isset(self::$rates[$stallId])) {
            self::$rates[$stallId] = [];
            foreach (all('SELECT state, area, fee FROM delivery_rates WHERE stall_id = ?', [$stallId]) as $r) self::$rates[$stallId][$r['state'] . '|' . $r['area']] = (int) $r['fee'];
        }
        return self::$rates[$stallId]["$state|$area"] ?? null;
    }

    /**
     * Base price (before surge) from one store to a point.
     * @return array{fee:int, km:?float, intercity:bool, source:string, area:?string}
     */
    public static function fee(?array $store, ?array $to): array
    {
        $state = $to['state'] ?? null;
        $area = self::areaOf($to);
        $km = ($store && $store['lat'] !== null && $to && isset($to['lat'])) ? self::km((float) $store['lat'], (float) $store['lng'], (float) $to['lat'], (float) $to['lng']) : null;
        $out = ['km' => $km === null ? null : round($km, 1), 'intercity' => $km !== null && $km > self::cfg('DELIVERY_CITY_KM', 60), 'area' => $area];
        if ($store && $state) {
            if ($area && ($f = self::rate((int) $store['id'], $state, $area)) !== null) return $out + ['fee' => $f, 'source' => 'set'];
            if (($f = self::rate((int) $store['id'], $state, '*')) !== null) return $out + ['fee' => $f, 'source' => 'state'];
        }
        if ($km === null) return $out + ['fee' => self::cfg('DELIVERY_FEE_PER_STALL', 1500), 'source' => 'flat'];
        return $out + ['fee' => self::suggested($km)['fee'], 'source' => 'auto'];
    }

    /* ---------- surge ---------- */

    public static function settings(): array
    {
        $row = one("SELECT v FROM settings WHERE k = 'delivery'");
        $s = $row ? (json_decode($row['v'], true) ?: []) : [];
        return ['max_surge_percent' => max(0, min(300, (int) ($s['max_surge_percent'] ?? 100)))];
    }

    public static function saveSettings(array $s): void
    {
        $v = json_encode(['max_surge_percent' => max(0, min(300, (int) ($s['max_surge_percent'] ?? 100)))]);
        if (one("SELECT k FROM settings WHERE k = 'delivery'")) update('settings', ['v' => $v], 'k = :k', ['k' => 'delivery']);
        else insert('settings', ['k' => 'delivery', 'v' => $v]);
    }

    /** Is a surge rule running now (Lagos time) for this state? */
    public static function surgeOn(array $r, ?string $state, ?int $now = null): bool
    {
        $now ??= time();
        if (!(int) $r['active']) return false;
        $at = date('Y-m-d H:i', $now);
        if ($r['starts_at'] && $at < $r['starts_at']) return false;
        if ($r['ends_at'] && $at >= $r['ends_at']) return false;
        if ($r['states'] && (!$state || !in_array($state, explode(',', $r['states']), true))) return false;
        if ($r['days'] !== null && $r['days'] !== '' && !in_array(date('w', $now), explode(',', $r['days']), true)) return false;
        if ($r['time_from'] && $r['time_to']) {
            $t = date('H:i', $now);
            $in = $r['time_from'] <= $r['time_to'] ? ($t >= $r['time_from'] && $t < $r['time_to']) : ($t >= $r['time_from'] || $t < $r['time_to']);
            if (!$in) return false;
        }
        return true;
    }

    /** All surge running now for a state: total percent (capped) + amount, and the reasons. */
    public static function surge(?string $state): array
    {
        $pct = 0; $amt = 0; $names = [];
        foreach (all('SELECT * FROM delivery_surges WHERE active = 1') as $r) {
            if (!self::surgeOn($r, $state)) continue;
            $pct += (int) $r['percent']; $amt += (int) $r['amount']; $names[] = $r['name'];
        }
        $pct = min($pct, self::settings()['max_surge_percent']);
        return ['percent' => $pct, 'amount' => $amt, 'names' => $names, 'on' => $pct > 0 || $amt > 0];
    }

    public static function withSurge(int $fee, array $surge): int
    {
        if (!$surge['on']) return $fee;
        return (int) (ceil(($fee + $fee * $surge['percent'] / 100 + $surge['amount']) / 50) * 50);
    }

    /** Where to deliver: the customer's pin, else the known point of their area / town. */
    public static function target(?array $a): ?array
    {
        if (!$a) return null;
        $state = $a['state'] ?? null;
        if (isset($a['lat'], $a['lng']) && is_numeric($a['lat']) && is_numeric($a['lng']) && (float) $a['lat'] != 0.0) {
            return ['lat' => (float) $a['lat'], 'lng' => (float) $a['lng'], 'exact' => !empty($a['exact'] ?? true),
                'state' => $state, 'area' => $a['area'] ?? null, 'city' => $a['city'] ?? null];
        }
        $p = Areas::point($state, $a['area'] ?? null, $a['city'] ?? null);
        return $p ? $p + ['state' => $state, 'area' => $a['area'] ?? null, 'city' => $a['city'] ?? null] : ($state ? ['state' => $state] : null);
    }
}
