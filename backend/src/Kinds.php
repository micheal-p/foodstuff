<?php
declare(strict_types=1);

/**
 * What Foodstuff sells: each category and the kinds (types) sold in it.
 * Each vendor sells ONE category, e.g. a rice vendor sells types of rice only.
 * Admin → Categories can rename these and edit the types.
 */
final class Kinds
{
    /** slug => [name, types, older default names (renamed only if the owner never changed them)] */
    public const CATEGORIES = [
        'grains'   => ['Rice', 'Parboiled rice, Ofada rice, Basmati rice, Long grain (Thai) rice, Local (Abakaliki) rice, Brown rice', ['Grains & Rice']],
        'beans'    => ['Beans', 'Honey beans (Oloyin), Brown beans (Drum), White beans (Olotu), Black-eyed beans, Iron beans', []],
        'garri'    => ['Garri', 'Ijebu garri, Yellow garri, White garri, Lebu garri', ['Garri & Flour']],
        'tubers'   => ['Yam & Potatoes', 'Abuja yam, Puna yam, Water yam, Irish potatoes, Sweet potatoes', ['Tubers & Yam']],
        'plantain' => ['Plantain', 'Unripe plantain, Ripe plantain, Agbagba plantain', []],
        'veg'      => ['Pepper & Tomatoes', 'Tomatoes, Ata rodo (scotch bonnet), Tatashe (red bell pepper), Shombo, Dried pepper, Onions', ['Pepper & Vegetables']],
        'fish'     => ['Fish', 'Fresh catfish, Smoked catfish, Stockfish (okporoko), Panla (hake), Titus (mackerel), Bonga fish, Croaker', ['Fish & Protein']],
        'crayfish' => ['Crayfish', 'Whole crayfish, Ground crayfish', []],
        'oils'     => ['Oils', 'Palm oil, Groundnut oil, Vegetable oil', []],
        'spices'   => ['Spices', 'Iru (locust beans), Ogiri, Uziza seeds, Ehuru, Curry, Thyme', []],
        'hampers'  => ['Hamper Packages', 'Family food hamper, Christmas hamper, Corporate hamper', []],
        'bulk'     => ['Bulk Buy', 'Rice in bulk, Beans in bulk, Garri in bulk, Oil in bulk', []],
    ];

    /** The Oyingbo vendors (and sample stores): which one thing each sells. */
    public const VENDORS = [
        'mama-nkechi' => 'fish', 'iya-bisi' => 'veg', 'mummy-ayomide' => 'veg', 'mama-junior' => 'crayfish', 'abi-best' => 'crayfish',
        'alhaji-musa' => 'tubers', 'mummy-damilare' => 'veg', 'mama-cynthia' => 'veg', 'abdulahi-farms' => 'fish', 'mama-oyibo' => 'oils',
        'lady-prisca' => 'oils', 'genevieve-palm-oil' => 'oils', 'myexpressfoods-hampers' => 'hampers', 'foodstuff-bulks' => 'bulk',
        'bisi-fresh-produce' => 'veg', 'funke-provisions' => 'grains', 'rukky-pantry' => 'oils', 'ihedioha-farm-foods' => 'tubers',
    ];

    /** @return string[] */
    public static function types(?string $text): array
    {
        return array_values(array_filter(array_map('trim', explode(',', (string) $text))));
    }

    /** Add missing categories, fill in types, apply the new names. Returns what changed. */
    public static function sync(): array
    {
        $done = []; $sort = 0;
        foreach (self::CATEGORIES as $slug => [$name, $types, $old]) {
            $sort++;
            $c = one('SELECT * FROM categories WHERE slug = ?', [$slug]);
            if (!$c) { insert('categories', ['slug' => $slug, 'name' => $name, 'sort' => $sort, 'types' => $types]); $done[] = "category $name"; continue; }
            $set = [];
            if (in_array($c['name'], $old, true)) $set['name'] = $name;
            if (trim((string) ($c['types'] ?? '')) === '') $set['types'] = $types;
            if ($set) { update('categories', $set, 'id = :id', ['id' => $c['id']]); $done[] = 'category ' . ($set['name'] ?? $c['name']); }
        }
        // Put the categories in our order once (the owner can reorder them later in Admin → Categories).
        if (!one("SELECT k FROM settings WHERE k = 'kinds_order_v1'")) {
            $i = 0;
            foreach (array_keys(self::CATEGORIES) as $slug) q('UPDATE categories SET sort = ? WHERE slug = ?', [$i++, $slug]);
            q("UPDATE categories SET sort = sort + 100 WHERE slug NOT IN ('" . implode("','", array_keys(self::CATEGORIES)) . "')");
            insert('settings', ['k' => 'kinds_order_v1', 'v' => '1']);
            $done[] = 'category order';
        }
        foreach (self::VENDORS as $stall => $cat) {
            $n = q('UPDATE stalls SET category_id = (SELECT id FROM categories WHERE slug = ?) WHERE slug = ? AND category_id IS NULL', [$cat, $stall])->rowCount();
            if ($n) $done[] = "vendor $stall";
        }
        $n = q("UPDATE products SET category_id = (SELECT id FROM categories WHERE slug = 'plantain')
            WHERE LOWER(name) LIKE '%plantain%' AND category_id = (SELECT id FROM categories WHERE slug = 'tubers')")->rowCount();
        if ($n) $done[] = "$n plantain moved";
        return $done;
    }
}
