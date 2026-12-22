<?php
declare(strict_types=1);

/**
 * What Foodstuff sells: each category and the kinds (types) sold in it.
 * Each vendor sells ONE category, e.g. a rice vendor sells types of rice only.
 * Admin → Categories can rename these and edit the types.
 */
final class Kinds
{
    /** slug => [name, types, older default names, older default types (each replaced only if the owner never changed it)] */
    public const CATEGORIES = [
        'grains'   => ['Rice', 'Parboiled rice, Ofada rice, Basmati rice, Long grain (Thai) rice, Local (Abakaliki) rice, Brown rice', ['Grains & Rice']],
        'beans'    => ['Beans', 'Honey beans (Oloyin), Brown beans (Drum), White beans (Olotu), Black-eyed beans, Iron beans', []],
        'garri'    => ['Garri', 'Ijebu garri, Yellow garri, White garri, Lebu garri', ['Garri & Flour']],
        'tubers'   => ['Yam', 'Abuja yam, Puna yam, Water yam, Ikom yam', ['Tubers & Yam', 'Yam & Potatoes'], ['Abuja yam, Puna yam, Water yam, Irish potatoes, Sweet potatoes']],
        'potatoes' => ['Potatoes', 'Irish potatoes, Sweet potatoes', []],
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

    /** Words that tell us what a product is, checked in this order (crayfish before fish, potato before others). */
    public const WORDS = [
        'crayfish' => ['crayfish', 'cray fish'],
        'spices'   => ['iru', 'ogiri', 'uziza', 'ehuru', 'curry', 'thyme', 'spice', 'seasoning'],
        'potatoes' => ['potato'],
        'plantain' => ['plantain', 'dodo'],
        'grains'   => ['rice', 'ofada', 'basmati'],
        'beans'    => ['beans', 'oloyin', 'olotu', 'black-eyed', 'black eyed'],
        'garri'    => ['garri', 'gari'],
        'tubers'   => ['yam'],
        'veg'      => ['tomato', 'pepper', 'tatashe', 'rodo', 'shombo', 'onion'],
        'fish'     => ['catfish', 'stockfish', 'okporoko', 'panla', 'titus', 'mackerel', 'bonga', 'croaker', 'fish'],
        'oils'     => ['oil'],
    ];
    /** Vendors in these categories sell mixed packs on purpose. */
    public const MIXED = ['hampers', 'bulk'];

    /** What a product name says it is (category slug), or null when it doesn't say. */
    public static function guess(string $name): ?string
    {
        $n = mb_strtolower($name);
        // A word must start where a word starts: "pure" is not "iru", but "tomatoes" is "tomato".
        foreach (self::WORDS as $slug => $words) foreach ($words as $w) if (preg_match('/(^|[^a-z])' . preg_quote($w, '/') . '/u', $n)) return $slug;
        return null;
    }

    /** @return string[] */
    public static function types(?string $text): array
    {
        return array_values(array_filter(array_map('trim', explode(',', (string) $text))));
    }

    /** Add missing categories, fill in types, apply the new names. Returns what changed. */
    public static function sync(): array
    {
        $done = []; $sort = 0;
        foreach (self::CATEGORIES as $slug => $def) {
            [$name, $types, $old] = $def; $oldTypes = $def[3] ?? [];
            $sort++;
            $c = one('SELECT * FROM categories WHERE slug = ?', [$slug]);
            if (!$c) { insert('categories', ['slug' => $slug, 'name' => $name, 'sort' => $sort, 'types' => $types]); $done[] = "category $name"; continue; }
            $set = [];
            if (in_array($c['name'], $old, true)) $set['name'] = $name;
            if (trim((string) ($c['types'] ?? '')) === '' || in_array($c['types'], $oldTypes, true)) $set['types'] = $types;
            if ($set) { update('categories', $set, 'id = :id', ['id' => $c['id']]); $done[] = 'category ' . ($set['name'] ?? $c['name']); }
        }
        // Put the categories in our order once (the owner can reorder them later in Admin → Categories).
        if (!one("SELECT k FROM settings WHERE k = 'kinds_order_v2'")) {
            $i = 0;
            foreach (array_keys(self::CATEGORIES) as $slug) q('UPDATE categories SET sort = ? WHERE slug = ?', [$i++, $slug]);
            q("UPDATE categories SET sort = sort + 100 WHERE slug NOT IN ('" . implode("','", array_keys(self::CATEGORIES)) . "')");
            insert('settings', ['k' => 'kinds_order_v2', 'v' => '1']);
            $done[] = 'category order';
        }
        foreach (self::VENDORS as $stall => $cat) {
            $n = q('UPDATE stalls SET category_id = (SELECT id FROM categories WHERE slug = ?) WHERE slug = ? AND category_id IS NULL', [$cat, $stall])->rowCount();
            if ($n) $done[] = "vendor $stall";
        }
        // Potatoes now have their own category.
        $n = q("UPDATE products SET category_id = (SELECT id FROM categories WHERE slug = 'potatoes')
            WHERE LOWER(name) LIKE '%potato%' AND category_id = (SELECT id FROM categories WHERE slug = 'tubers')")->rowCount();
        if ($n) $done[] = "$n potatoes moved";
        // One vendor sells one thing: hide anything a vendor lists outside their category (nothing is deleted).
        $n = q("UPDATE products SET status = 'draft' WHERE status = 'live' AND stall_id IN (SELECT id FROM stalls WHERE category_id IS NOT NULL)
            AND (category_id IS NULL OR category_id <> (SELECT s.category_id FROM stalls s WHERE s.id = products.stall_id))")->rowCount();
        if ($n) $done[] = "$n products hidden (not the vendor's one thing)";
        $n = q("UPDATE products SET category_id = (SELECT id FROM categories WHERE slug = 'plantain')
            WHERE LOWER(name) LIKE '%plantain%' AND category_id = (SELECT id FROM categories WHERE slug = 'tubers')")->rowCount();
        if ($n) $done[] = "$n plantain moved";
        return $done;
    }
}
