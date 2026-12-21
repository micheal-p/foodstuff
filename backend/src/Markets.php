<?php
declare(strict_types=1);

/**
 * The markets customers can buy from (Admin → Settings → Markets).
 * A store belongs to a market when its "market" text names it, e.g. "Stall 14, Oyingbo Market".
 */
final class Markets
{
    /** "Oyingbo Market" → "oyingbo", "Iyana-Oba market" → "iyanaoba". */
    public static function key(string $s): string
    {
        return str_replace('market', '', preg_replace('/[^a-z0-9]/', '', strtolower($s)));
    }

    /** @return string[] market names, in the owner's order */
    public static function names(): array
    {
        return array_values(array_filter(array_map('trim', explode(',', Settings::get('MARKETS')))));
    }

    /** The market a store is in, or null. */
    public static function of(string $storeMarket): ?string
    {
        $k = self::key($storeMarket);
        foreach (self::names() as $m) if (($mk = self::key($m)) !== '' && str_contains($k, $mk)) return $m;
        return null;
    }

    /** The shopper's market (?market=Oyingbo Market), if it is one of ours. */
    public static function chosen(): ?string
    {
        $in = self::key((string) input('market', ''));
        if ($in === '') return null;
        foreach (self::names() as $m) if (self::key($m) === $in) return $m;
        return null;
    }

    /** Ids of active stores in a market. */
    public static function stallIds(string $market): array
    {
        $ids = [];
        foreach (all('SELECT id, market FROM stalls WHERE active = 1') as $s) if (self::of((string) $s['market']) === $market) $ids[] = (int) $s['id'];
        return $ids;
    }

    /** For the picker: each market with how many stores sell there now. */
    public static function list(): array
    {
        $count = [];
        foreach (all("SELECT s.market FROM stalls s WHERE s.active = 1 AND EXISTS (SELECT 1 FROM products p WHERE p.stall_id = s.id AND p.status = 'live')") as $s)
            if ($m = self::of((string) $s['market'])) $count[$m] = ($count[$m] ?? 0) + 1;
        return array_map(fn($m) => ['name' => $m, 'stores' => $count[$m] ?? 0], self::names());
    }

    /** SQL limiting a query on stores "s" to the chosen market (or nothing to add). */
    public static function sql(): array
    {
        $m = self::chosen();
        if (!$m) return ['1 = 1', []];
        $ids = self::stallIds($m) ?: [0];
        return ['s.id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', $ids];
    }
}
