<?php
declare(strict_types=1);

/**
 * Delivery price by distance, from each store to the customer's pin (like Chowdeck / Glovo).
 * Road distance ≈ straight line × ROAD_FACTOR. Within a city: base + per km. Between cities: a
 * dispatch/park fee + per km. All amounts in naira and set in .env (see .env.example).
 */
final class Delivery
{
    private const ROAD_FACTOR = 1.3;

    private static function cfg(string $k, int $default): int { return (int) env($k, (string) $default); }

    public static function km(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $r = 6371; $dLat = deg2rad($lat2 - $lat1); $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
        return 2 * $r * asin(min(1, sqrt($a))) * self::ROAD_FACTOR;
    }

    /** @return array{fee: int, km: float|null, intercity: bool} */
    public static function fee(?array $store, ?array $to): array
    {
        if (!$store || $store['lat'] === null || !$to) return ['fee' => self::cfg('DELIVERY_FEE_PER_STALL', 1500), 'km' => null, 'intercity' => false];
        $km = self::km((float) $store['lat'], (float) $store['lng'], (float) $to['lat'], (float) $to['lng']);
        $round = fn($n) => (int) (ceil($n / 50) * 50);
        if ($km <= self::cfg('DELIVERY_CITY_KM', 60)) {
            $fee = $round(self::cfg('DELIVERY_BASE', 700) + self::cfg('DELIVERY_PER_KM', 110) * $km);
            $fee = max(self::cfg('DELIVERY_MIN', 1000), min(self::cfg('DELIVERY_CITY_MAX', 6000), $fee));
            return ['fee' => $fee, 'km' => round($km, 1), 'intercity' => false];
        }
        $fee = $round(self::cfg('DELIVERY_INTERCITY_BASE', 3500) + self::cfg('DELIVERY_INTERCITY_PER_KM', 12) * $km);
        return ['fee' => min(self::cfg('DELIVERY_INTERCITY_MAX', 15000), $fee), 'km' => round($km, 1), 'intercity' => true];
    }

    /** Where to deliver: the customer's pin, else the known point of their area / town. */
    public static function target(?array $a): ?array
    {
        if (!$a) return null;
        if (isset($a['lat'], $a['lng']) && is_numeric($a['lat']) && is_numeric($a['lng'])
            && abs((float) $a['lat']) <= 90 && abs((float) $a['lng']) <= 180 && (float) $a['lat'] != 0.0) {
            return ['lat' => (float) $a['lat'], 'lng' => (float) $a['lng'], 'exact' => !empty($a['exact'] ?? true)];
        }
        return Areas::point($a['state'] ?? null, $a['area'] ?? null, $a['city'] ?? null);
    }
}
