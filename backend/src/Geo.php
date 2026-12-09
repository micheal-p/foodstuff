<?php
declare(strict_types=1);

/**
 * Address search and "use my location", free of charge.
 *
 * Uses Photon (https://photon.komoot.io), a free OpenStreetMap geocoder with search-as-you-type, through
 * this server: results are cached, mapped to our 36 states + FCT, and the provider can be swapped in one
 * place (GEO_URL can point at your own Photon server). If the provider can't be reached, search still
 * works from our own list of delivery areas.
 * Map data © OpenStreetMap contributors (ODbL) — credited in the app.
 */
final class Geo
{
    private const NG_BBOX = '2.67,4.24,14.68,13.89'; // lon/lat box around Nigeria

    private static function base(): ?string
    {
        $u = env('GEO_URL', 'https://photon.komoot.io');
        return $u === 'off' ? null : rtrim($u, '/');
    }

    /** Map "Lagos State", "Federal Capital Territory", "Abuja" ... to our state names. */
    public static function normalizeState(?string $s): ?string
    {
        if (!$s) return null;
        $s = trim(preg_replace('/\s+state$/i', '', trim($s)));
        if (preg_match('/federal capital|^abuja$|^fct/i', $s)) return 'FCT';
        foreach (Locations::STATES as $st) if (strcasecmp($st, $s) === 0) return $st;
        return null;
    }

    private static function fetch(string $url): ?array
    {
        $key = BASE_PATH . '/storage/geo-' . sha1($url) . '.json';
        if (random_int(1, 100) === 1) {
            foreach (glob(BASE_PATH . '/storage/geo-*.json') ?: [] as $f) if (filemtime($f) < time() - 86400 * 7) @unlink($f);
        }
        if (is_file($key) && filemtime($key) > time() - 86400 * 7) return json_decode((string) file_get_contents($key), true);
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_USERAGENT => 'Foodstuff/1.0 (' . env('APP_URL', 'localhost') . ')', CURLOPT_HTTPHEADER => ['Accept: application/json']]);
        $raw = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if (!$raw || $status !== 200) { log_line('geo', "lookup failed ($status): $url"); return null; }
        $data = json_decode($raw, true);
        if (is_array($data)) @file_put_contents($key, $raw);
        return is_array($data) ? $data : null;
    }

    /** One Photon feature → our address shape. */
    private static function place(array $f): ?array
    {
        $p = $f['properties'] ?? [];
        if (($p['countrycode'] ?? 'NG') !== 'NG') return null;
        $state = self::normalizeState($p['state'] ?? null);
        $street = trim(($p['housenumber'] ?? '') . ' ' . ($p['street'] ?? ''));
        $name = $p['name'] ?? '';
        $line = $street ?: $name;
        if ($name && $street && stripos($street, $name) === false) $line = "$name, $street";
        $city = $p['city'] ?? $p['county'] ?? $p['district'] ?? null;
        $area = $p['locality'] ?? $p['district'] ?? $p['suburb'] ?? null;
        if ($area === $city) $area = null;
        $label = implode(', ', array_values(array_unique(array_filter([$line, $area, $city, $state === 'FCT' ? 'Abuja (FCT)' : $state]))));
        [$lon, $lat] = $f['geometry']['coordinates'] ?? [null, null];
        return ['label' => $label, 'line' => $line ?: null, 'area' => $area, 'city' => $city, 'state' => $state,
            'served' => Locations::served($state), 'lat' => $lat, 'lng' => $lon, 'source' => 'osm'];
    }

    /** Our own delivery areas that match, e.g. "awoy" → Awoyaya, Ibeju-Lekki (works offline, and ranks first). */
    private static function localMatches(string $q, ?string $state = null): array
    {
        return array_map(fn($a) => ['label' => "{$a['name']}, " . ($a['lga'] !== $a['name'] ? "{$a['lga']}, " : '') . ($a['state'] === 'FCT' ? 'Abuja (FCT)' : $a['state']),
            'line' => null, 'area' => $a['name'], 'city' => $a['lga'], 'state' => $a['state'], 'served' => true,
            'lat' => $a['lat'], 'lng' => $a['lng'], 'source' => 'areas'], Areas::search($q, $state, 5));
    }

    public static function search(string $q, ?string $state = null): array
    {
        $q = trim(mb_substr($q, 0, 120));
        if (mb_strlen($q) < 2) return [];
        $results = self::localMatches($q, $state);
        if (($base = self::base()) && mb_strlen($q) >= 3) {
            $query = $q . ($state && !preg_match('/' . preg_quote($state, '/') . '/i', $q) ? ', ' . ($state === 'FCT' ? 'Abuja' : $state) : '');
            $data = self::fetch("$base/api/?" . http_build_query(['q' => $query, 'limit' => 8, 'lang' => 'en', 'bbox' => self::NG_BBOX]));
            foreach ($data['features'] ?? [] as $f) if (($p = self::place($f)) && $p['state']) $results[] = $p;
        }
        $seen = []; $out = [];
        foreach ($results as $r) { $k = strtolower($r['label']); if (!isset($seen[$k])) { $seen[$k] = true; $out[] = $r; } }
        usort($out, fn($a, $b) => [$b['served'], $a['source'] === 'areas' ? 0 : 1] <=> [$a['served'], $b['source'] === 'areas' ? 0 : 1]);
        return array_slice($out, 0, 8);
    }

    /**
     * GPS point → address. Never leaves the customer stuck: Photon first, then OpenStreetMap's Nominatim, and if
     * both are down or don't know the street, our own nearest delivery area (works offline). The exact GPS point
     * is always kept, so the pin is right and the customer only types their street or house number.
     */
    public static function reverse(float $lat, float $lng): ?array
    {
        $place = null;
        if ($base = self::base()) {
            $data = self::fetch("$base/reverse?" . http_build_query(['lat' => round($lat, 4), 'lon' => round($lng, 4), 'lang' => 'en']));
            if ($f = $data['features'][0] ?? null) $place = self::place($f);
        }
        if (!($place['state'] ?? null) && env('GEO_FALLBACK', 'on') !== 'off') $place = self::nominatim($lat, $lng) ?? $place;
        $near = Areas::nearest($lat, $lng);
        if (!($place['state'] ?? null)) {
            if (!$near) return $place ? $place + ['lat' => $lat, 'lng' => $lng] : null;
            $place = ['line' => $place['line'] ?? null, 'area' => $near['name'], 'city' => $near['lga'], 'state' => $near['state'], 'source' => 'gps'];
        } elseif ($near && $near['state'] === $place['state'] && !($place['area'] ?? null)) {
            $place['area'] = $near['name'];
        }
        $place['lat'] = $lat; $place['lng'] = $lng;
        $place['served'] = Locations::served($place['state']);
        $place['label'] = implode(', ', array_values(array_unique(array_filter([$place['line'] ?? null, $place['area'] ?? null,
            $place['city'] ?? null, $place['state'] === 'FCT' ? 'Abuja (FCT)' : $place['state']]))));
        return $place;
    }

    private static function nominatim(float $lat, float $lng): ?array
    {
        $d = self::fetch('https://nominatim.openstreetmap.org/reverse?' . http_build_query(['format' => 'jsonv2', 'lat' => round($lat, 4),
            'lon' => round($lng, 4), 'addressdetails' => 1, 'accept-language' => 'en', 'zoom' => 18]));
        $a = $d['address'] ?? null;
        if (!$a || strtolower($a['country_code'] ?? 'ng') !== 'ng') return null;
        $state = self::normalizeState($a['state'] ?? null);
        if (!$state) return null;
        $line = trim(($a['house_number'] ?? '') . ' ' . ($a['road'] ?? '')) ?: null;
        $city = $a['city'] ?? $a['town'] ?? $a['county'] ?? null;
        $area = $a['suburb'] ?? $a['neighbourhood'] ?? $a['quarter'] ?? $a['village'] ?? null;
        return ['line' => $line, 'area' => $area !== $city ? $area : null, 'city' => $city, 'state' => $state, 'source' => 'osm'];
    }
}
