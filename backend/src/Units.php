<?php
declare(strict_types=1);

/**
 * The units customers shop by (paint bucket, half bag, litre, tuber...).
 * A product's unit is read from how it is sold ("Half bag (25kg)" is a half bag).
 */
final class Units
{
    /** key => [label, words that mean it, words that rule it out] — checked in this order. */
    public const LIST = [
        'paint'   => ['Paint bucket', ['paint'], []],
        'halfbag' => ['Half bag', ['half bag', 'half-bag', '25kg', '25 kg'], []],
        'bag'     => ['Full bag', ['bag', '50kg', '50 kg'], ['half']],
        'litre'   => ['Litre', ['litre', 'liter', 'ltr', 'gallon', 'keg'], []],
        'tuber'   => ['Tuber', ['tuber'], []],
        'bunch'   => ['Bunch', ['bunch'], []],
        'basket'  => ['Basket', ['basket'], []],
        'mudu'    => ['Mudu', ['mudu'], []],
        'derica'  => ['Derica', ['derica'], []],
        'kg'      => ['Kilogram', ['kg'], ['bag', 'basket', 'paint']],
        'piece'   => ['Piece / pack', ['piece', 'pcs', 'pack', 'carton', 'hamper', 'box'], []],
    ];

    /** Suggested ways to sell, for the admin form. */
    public const SUGGEST = ['1 mudu', '1 derica', 'Paint bucket', 'Half bag (25kg)', 'Full bag (50kg)', '1 litre', '5 litres', '25 litres',
        '1 tuber', '5 tubers', 'Bunch', 'Small basket', 'Big basket', '1 kg', '5 kg', '1 piece', '1 pack'];

    public static function of(string $measure): ?string
    {
        $m = mb_strtolower($measure);
        foreach (self::LIST as $key => [, $yes, $no]) {
            $hit = false;
            foreach ($yes as $w) if (str_contains($m, $w)) { $hit = true; break; }
            foreach ($no as $w) if (str_contains($m, $w)) { $hit = false; break; }
            if ($hit) return $key;
        }
        return null;
    }

    public static function label(string $key): string { return self::LIST[$key][0] ?? $key; }

    /** SQL: product "p" is sold in this unit. */
    public static function sql(string $key): array
    {
        [, $yes, $no] = self::LIST[$key];
        $or = implode(' OR ', array_fill(0, count($yes), 'LOWER(v.measure) LIKE ?'));
        $not = $no ? ' AND NOT (' . implode(' OR ', array_fill(0, count($no), 'LOWER(v.measure) LIKE ?')) . ')' : '';
        return ["EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND ($or)$not)",
            array_merge(array_map(fn($w) => "%$w%", $yes), array_map(fn($w) => "%$w%", $no))];
    }
}
