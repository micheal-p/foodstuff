<?php
declare(strict_types=1);
/**
 * Create the database tables and (optionally) load demo data.
 *   php database/migrate.php            create tables if the database is empty, or upgrade an existing one
 *                                       (adds new tables/columns, converts old city delivery zones to states)
 *   php database/migrate.php --fresh    drop everything and recreate
 *   php database/migrate.php --seed     also load the demo stalls, products, riders and users
 */
require_once __DIR__ . '/../src/bootstrap.php';

$fresh = in_array('--fresh', $argv, true);
$seed = in_array('--seed', $argv, true);
$mysql = env('DB_DRIVER', 'sqlite') === 'mysql';

// Safety on the live site: never wipe real orders by accident, and never create accounts with test passwords.
if (env('APP_ENV') === 'production') {
    if ($fresh && !in_array('--i-know-this-deletes-everything', $argv, true)) {
        fwrite(STDERR, "Refusing --fresh on production: it deletes every order and customer. Run without --fresh to upgrade.\n");
        exit(1);
    }
}

$sql = file_get_contents(__DIR__ . '/schema.sql');
preg_match_all('/CREATE TABLE (\w+)/', $sql, $m);
$tables = $m[1];

if ($fresh) {
    if ($mysql) db()->exec('SET FOREIGN_KEY_CHECKS = 0');
    foreach (array_reverse($tables) as $t) db()->exec("DROP TABLE IF EXISTS $t");
    if ($mysql) db()->exec('SET FOREIGN_KEY_CHECKS = 1');
    echo "Dropped tables.\n";
}

$exists = $mysql
    ? one("SELECT COUNT(*) c FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'users'")['c'] > 0
    : (bool) one("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'");

if (!$exists) {
    if ($mysql) {
        $sql = str_replace('INTEGER PRIMARY KEY AUTOINCREMENT', 'INT AUTO_INCREMENT PRIMARY KEY', $sql);
        $sql = preg_replace('/^(\s*)(\w+) TEXT/m', '$1$2 TEXT', $sql);
        // Only CREATE TABLE gets the storage engine; CREATE INDEX must stay as it is.
        $sql = preg_replace_callback('/CREATE TABLE (\w+) \((.*?)\n\);/s', fn($m) =>
            'CREATE TABLE ' . $m[1] . ' (' . $m[2] . "\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;", $sql);
    }
    $sql = preg_replace('/--[^\n]*/', '', $sql);
    foreach (array_filter(array_map('trim', explode(';', $sql))) as $stmt) {
        if (str_starts_with($stmt, 'ENGINE=')) continue;
        db()->exec($stmt);
    }
    echo "Created " . count($tables) . " tables.\n";
} else {
    upgrade($sql, $mysql);
}

/** Bring an older database up to date without losing data. Safe to run any number of times. */
function upgrade(string $sql, bool $mysql): void
{
    $hasTable = fn($t) => $mysql
        ? one("SELECT COUNT(*) c FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?", [$t])['c'] > 0
        : (bool) one("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", [$t]);
    $hasColumn = fn($t, $c) => $mysql
        ? one("SELECT COUNT(*) c FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?", [$t, $c])['c'] > 0
        : in_array($c, array_column(all("PRAGMA table_info($t)"), 'name'), true);
    $done = [];

    // New tables.
    preg_match_all('/CREATE TABLE (\w+) \((.*?)\n\);/s', preg_replace('/--[^\n]*/', '', $sql), $m, PREG_SET_ORDER);
    foreach ($m as [$stmt, $table]) {
        if ($hasTable($table)) continue;
        if ($mysql) $stmt = str_replace('INTEGER PRIMARY KEY AUTOINCREMENT', 'INT AUTO_INCREMENT PRIMARY KEY', rtrim($stmt, ';')) . ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4';
        db()->exec($stmt); $done[] = "table $table";
    }
    // New columns.
    foreach ([['users', 'state', 'VARCHAR(40)'], ['addresses', 'state', "VARCHAR(40) NOT NULL DEFAULT 'Lagos'"],
        ['addresses', 'instructions', 'VARCHAR(255)'], ['addresses', 'lat', 'DECIMAL(9,6)'], ['addresses', 'lng', 'DECIMAL(9,6)'],
        ['stalls', 'lat', 'DECIMAL(9,6)'], ['stalls', 'lng', 'DECIMAL(9,6)'], ['users', 'google_id', 'VARCHAR(64)'],
        ['users', 'whatsapp', 'VARCHAR(20)'], ['users', 'marketing_email', 'INTEGER NOT NULL DEFAULT 0'], ['users', 'marketing_sms', 'INTEGER NOT NULL DEFAULT 0'],
        ['riders', 'whatsapp', 'VARCHAR(20)'], ['riders', 'user_id', 'INTEGER'],
        ['users', 'is_guest', 'INTEGER NOT NULL DEFAULT 0'], ['product_variants', 'price_max', 'INTEGER'], ['product_variants', 'stock_before', 'INTEGER'], ['stalls', 'code', 'VARCHAR(20)'], ['orders', 'code_tries', 'INTEGER NOT NULL DEFAULT 0'], ['categories', 'types', 'TEXT'], ['stalls', 'category_id', 'INTEGER'], ['stalls', 'archived', 'INTEGER NOT NULL DEFAULT 0'], ['order_items', 'sale_item_id', 'INTEGER']] as [$t, $c, $def]) {
        if (!$hasColumn($t, $c)) { db()->exec("ALTER TABLE $t ADD COLUMN $c $def"); $done[] = "$t.$c"; }
    }
    // Every vendor gets a public code (V-001...).
    foreach (all('SELECT id FROM stalls WHERE code IS NULL OR code = \'\'') as $s) update('stalls', ['code' => sprintf('V-%03d', $s['id'])], 'id = :id', ['id' => $s['id']]);
    // Old delivery zones were cities; they are states now.
    $map = ['ibadan' => 'Oyo', 'abuja' => 'FCT', 'port harcourt' => 'Rivers', 'enugu' => 'Enugu', 'lagos' => 'Lagos', 'abeokuta' => 'Ogun'];
    $fixed = 0;
    foreach (all('SELECT id, delivery_zones FROM products') as $p) {
        $zones = array_filter(array_map('trim', explode(',', (string) $p['delivery_zones'])));
        $new = array_values(array_unique(array_filter(array_map(fn($z) => Locations::isState($z) ? $z : ($map[strtolower($z)] ?? null), $zones))));
        $csv = implode(',', $new);
        if ($csv !== (string) $p['delivery_zones']) { update('products', ['delivery_zones' => $csv], 'id = :id', ['id' => $p['id']]); $fixed++; }
    }
    if ($fixed) $done[] = "$fixed product delivery zones";
    // New categories and the real Lagos vendors (only on a shop that already has data; fresh installs get them from seed/admin).
    if (one('SELECT id FROM categories LIMIT 1')) {
        $sort = (int) (one('SELECT MAX(sort) m FROM categories')['m'] ?? 0);
        foreach (['hampers' => 'Hamper Packages', 'bulk' => 'Bulk Buy'] as $slug => $name) {
            if (!one('SELECT id FROM categories WHERE slug = ?', [$slug])) { insert('categories', ['slug' => $slug, 'name' => $name, 'sort' => ++$sort]); $done[] = "category $name"; }
        }
        $vendors = [
            ['Mama Nkechi', 'Stockfish'], ['Iya Thank-God', 'Foodstuff'], ['Iya Bisi', 'Tomatoes, Pepper'],
            ['Mummy Ayomide', 'Tomatoes, Pepper'], ['Mama Junior', 'Crayfish'], ['Abi Best', 'Crayfish'],
            ['Alhaji Musa', 'Yam, Potatoes'], ['Mummy Damilare', 'Dried pepper'], ['Mama Cynthia', 'Tomatoes, Pepper'],
            ['Abdulahi Farms', 'River catfish'], ['Mama Oyibo', 'Palm oil'], ['Lady Prisca', 'Groundnut, Palm oil'],
            ['Genevieve Palm Oil', 'Palm oil'], ['MyExpressfoods Hampers', 'Hamper packages'], ['Foodstuff Bulks', 'Bulk buy'],
        ];
        $added = 0;
        foreach ($vendors as [$name, $sells]) {
            $slug = slugify($name);
            if (one('SELECT id FROM stalls WHERE slug = ?', [$slug])) continue;
            $id = insert('stalls', ['slug' => $slug, 'name' => $name, 'short_name' => $name, 'market' => 'Oyingbo Market', 'city' => 'Lagos',
                'lat' => 6.4855, 'lng' => 3.3838, 'image' => 'uploads/brand/store.svg', 'cover' => null,
                'story' => "A trader at Oyingbo Market, Lagos, selling " . strtolower($sells) . ".", 'rating' => 5.0, 'reviews_count' => 0, 'customers_count' => 0, 'on_time_pct' => 95,
                'delivery_min' => 0, 'delivery_max' => 1, 'specialties' => $sells, 'hours' => null, 'created_at' => now()]);
            update('stalls', ['code' => sprintf('V-%03d', $id)], 'id = :id', ['id' => $id]);
            $added++;
        }
        if ($added) $done[] = "$added vendors";
        array_push($done, ...Kinds::sync());
        // Stores without a photo show a plain basket until a real photo is uploaded (Admin → Stores).
        $n = q("UPDATE stalls SET image = 'uploads/brand/store.svg' WHERE image IS NULL OR image = ''")->rowCount();
        if ($n) $done[] = "$n store placeholders";
        // Real market photos in place of the AI pictures. Only touches pictures nobody has replaced in admin.
        $photos = [
            'mama-junior' => 'crayfish', 'abi-best' => 'crayfish', 'iya-bisi' => 'tomato-seller', 'mummy-ayomide' => 'tomato-trader',
            'mama-cynthia' => 'hero', 'mummy-damilare' => 'pepper-market', 'alhaji-musa' => 'yam-seller', 'iya-thank-god' => 'yam-market',
            'bisi-fresh-produce' => 'tomato-trader', 'funke-provisions' => 'yam-market', 'rukky-pantry' => 'pepper-market', 'ihedioha-farm-foods' => 'yam-seller',
        ];
        $p = 0;
        foreach ($photos as $slug => $file) {
            $path = "uploads/photos/$file.jpg";
            $p += q("UPDATE stalls SET image = ?, cover = ? WHERE slug = ? AND (image IS NULL OR image = '' OR image = 'uploads/brand/store.svg' OR image LIKE 'uploads/seed/%')",
                [$path, $path, $slug])->rowCount();
        }
        foreach (['tomato' => 'tomato', 'pepper' => 'pepper', 'yam' => 'yam', 'bisi' => 'tomato-trader', 'funke' => 'yam-market', 'rukky' => 'pepper-market', 'ihedioha' => 'yam-seller'] as $old => $f) {
            $p += q('UPDATE products SET image = ? WHERE image = ?', ["uploads/photos/$f.jpg", "uploads/seed/$old.jpg"])->rowCount();
            $p += q('UPDATE product_images SET path = ? WHERE path = ?', ["uploads/photos/$f.jpg", "uploads/seed/$old.jpg"])->rowCount();
        }
        if ($p) $done[] = "$p real photos";
        // No AI pictures: products still showing one are hidden until a real photo is added (Admin → Products).
        $n = q("UPDATE products SET status = 'draft' WHERE status = 'live' AND image LIKE 'uploads/seed/%'")->rowCount();
        q("UPDATE products SET image = NULL WHERE image LIKE 'uploads/seed/%'");
        q("DELETE FROM product_images WHERE path LIKE 'uploads/seed/%'");
        q("UPDATE stalls SET image = 'uploads/brand/store.svg' WHERE image LIKE 'uploads/seed/%'");
        q("UPDATE stalls SET cover = NULL WHERE cover LIKE 'uploads/seed/%'");
        if ($n) $done[] = "$n products hidden until they have a real photo";
        // Real, free-licensed photos from the photo library for vendors and sample items that had none.
        $lib = ['grains' => 'rice', 'plantain' => 'plantain-ripe', 'potatoes' => 'potatoes-market', 'fish' => 'fish', 'spices' => 'spices', 'beans' => 'beans', 'garri' => 'garri-yellow'];
        $l = 0;
        foreach (['mama-nkechi' => 'stockfish', 'abdulahi-farms' => 'fish'] as $slug => $key) {
            $path = PhotoLibrary::PHOTOS[$key][2];
            if (is_file(BASE_PATH . '/public/' . $path))
                $l += q("UPDATE stalls SET image = ?, cover = ? WHERE slug = ? AND (image IS NULL OR image = '' OR image = 'uploads/brand/store.svg' OR image = 'uploads/library/fish.jpg')", [$path, $path, $slug])->rowCount();
        }
        $sample = implode(',', array_fill(0, count(Cleanup::SAMPLE_STALLS), '?'));
        foreach (all("SELECT p.id, c.slug cat FROM products p JOIN stalls s ON s.id = p.stall_id JOIN categories c ON c.id = p.category_id
            WHERE p.image IS NULL AND p.category_id = s.category_id AND s.slug IN ($sample)", Cleanup::SAMPLE_STALLS) as $p) {
            if (!isset($lib[$p['cat']])) continue;
            $path = PhotoLibrary::PHOTOS[$lib[$p['cat']]][2];
            if (!is_file(BASE_PATH . '/public/' . $path)) continue;
            update('products', ['image' => $path, 'status' => 'live'], 'id = :id', ['id' => $p['id']]);
            insert('product_images', ['product_id' => $p['id'], 'path' => $path, 'sort' => 0]);
            $l++;
        }
        if ($l) $done[] = "$l photos from the photo library";
        // The demo stores that were hidden because of a test order count as archived.
        $in = implode(',', array_fill(0, count(Cleanup::SAMPLE_STALLS), '?'));
        q("UPDATE stalls SET archived = 1 WHERE active = 0 AND archived = 0 AND slug IN ($in) AND id IN (SELECT stall_id FROM order_items)", Cleanup::SAMPLE_STALLS);
        if (!one('SELECT id FROM sales LIMIT 1')) {
            insert('sales', ['slug' => 'farmers-monday', 'name' => 'Farmers Monday', 'tagline' => 'Fresh from the farm at farm prices, every Monday.',
                'image' => 'uploads/photos/yam-market.jpg', 'days' => '1', 'open_from' => '06:00', 'open_to' => '20:00', 'active' => 0, 'created_at' => now()]);
            $done[] = 'Farmers Monday (switched off until you add items)';
        }
        $h = 0;
        foreach (all("SELECT p.id, p.name, c.slug cat FROM products p JOIN stalls s ON s.id = p.stall_id JOIN categories c ON c.id = s.category_id WHERE p.status = 'live'") as $p) {
            if (in_array($p['cat'], Kinds::MIXED, true)) continue;
            $is = Kinds::guess($p['name']);
            if ($is && $is !== $p['cat']) { update('products', ['status' => 'draft'], 'id = :id', ['id' => $p['id']]); $h++; }
        }
        if ($h) $done[] = "$h products hidden: not what their vendor sells";
        $c = 0;
        foreach (all('SELECT id FROM stalls WHERE archived = 1') as $s) $c += Cleanup::clearArchived((int) $s['id']);
        if ($c) $done[] = "$c leftover products of archived vendors removed";
    }
    $n = q("UPDATE users SET name = REPLACE(name, ' (Foodstuff)', '') WHERE role <> 'customer' AND name LIKE '% (Foodstuff)'")->rowCount();
    if ($n) $done[] = "$n staff names tidied";
    // Lagos only: the sample stores that were in other cities move to Lagos markets; products deliver in Lagos.
    $moves = [
        'funke-provisions' => ['Shop 8, Daleko Market', 6.5260, 3.3420, 'Bodija Market', 'Daleko Market', 'Daleko Market, Lagos'],
        'rukky-pantry' => ['Stall 3, Mile 12 Market', 6.6050, 3.3980, 'Wuse Market', 'Mile 12 Market', 'Mile 12 Market, Lagos'],
        'ihedioha-farm-foods' => ['Ikotun Market', 6.5480, 3.2650, 'Ogbete Market', 'Ikotun Market', 'Ikotun Market, Lagos'],
    ];
    foreach ($moves as $slug => [$market, $lat, $lng, $oldName, $newName, $ships]) {
        $s = one("SELECT id, story FROM stalls WHERE slug = ? AND city <> 'Lagos'", [$slug]);
        if (!$s) continue;
        update('stalls', ['market' => $market, 'city' => 'Lagos', 'lat' => $lat, 'lng' => $lng, 'story' => str_replace($oldName, $newName, (string) $s['story'])], 'id = :id', ['id' => $s['id']]);
        q('UPDATE products SET ships_from = ? WHERE stall_id = ?', [$ships, $s['id']]);
        $done[] = "store $slug moved to Lagos";
    }
    $n = q("UPDATE products SET delivery_zones = 'Lagos' WHERE delivery_zones IS NULL OR delivery_zones <> 'Lagos'")->rowCount();
    if ($n) $done[] = "$n products set to deliver in Lagos";
    $n = q("UPDATE riders SET city = 'Lagos' WHERE city IN ('Ibadan', 'Abuja', 'Enugu', 'Port Harcourt', 'Abeokuta')")->rowCount();
    if ($n) $done[] = "$n riders set to Lagos";
    // Stores without a map point: use their market's area, else their city (edit lat/lng for exact prices).
    $cityState = ['lagos' => 'Lagos', 'ibadan' => 'Oyo', 'abuja' => 'FCT', 'port harcourt' => 'Rivers', 'enugu' => 'Enugu', 'abeokuta' => 'Ogun'];
    foreach (all('SELECT id, market, city FROM stalls WHERE lat IS NULL') as $s) {
        $st = $cityState[strtolower(trim((string) $s['city']))] ?? null;
        $market = trim(preg_replace('/^.*?,\s*|\s+market$/i', '', (string) $s['market']));
        $p = $st ? Areas::point($st, $market, $s['city']) : null;
        if ($p) { update('stalls', ['lat' => $p['lat'], 'lng' => $p['lng']], 'id = :id', ['id' => $s['id']]); $done[] = "map point for store {$s['id']}"; }
    }
    // Addresses saved before states existed: work out the state from the city.
    if (in_array('addresses.state', $done, true)) {
        foreach (all('SELECT id, city FROM addresses') as $a) {
            $s = $map[strtolower(trim((string) $a['city']))] ?? null;
            if ($s) update('addresses', ['state' => $s], 'id = :id', ['id' => $a['id']]);
        }
    }
    // New indexes (they make pages load faster as the shop grows).
    preg_match_all('/CREATE INDEX (\w+) ON (\w+) \(([^)]+)\);/', $sql, $ix, PREG_SET_ORDER);
    foreach ($ix as [$stmt, $name, $table]) {
        $has = $mysql
            ? one('SELECT COUNT(*) c FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?', [$table, $name])['c'] > 0
            : (bool) one("SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?", [$name]);
        if (!$has) { db()->exec($stmt); $done[] = "index $name"; }
    }
    echo $done ? 'Upgraded: ' . implode(', ', $done) . ".\n" : "Database is up to date.\n";
}

if ($seed) {
    try { $seeded = (bool) one('SELECT id FROM categories LIMIT 1') || (bool) one('SELECT id FROM users LIMIT 1'); } catch (Throwable) { $seeded = false; }
    if ($seeded) echo "Already has data, skipping --seed.\n";
    else require __DIR__ . '/seed.php';
}

// The AI-made pictures are gone for good: delete the files (and their copies) wherever they still are.
$aiDir = BASE_PATH . '/public/uploads/seed';
if (is_dir($aiDir)) {
    $gone = 0;
    foreach (glob($aiDir . '/*.{jpg,jpeg,png,webp}', GLOB_BRACE) ?: [] as $f) if (@unlink($f)) $gone++;
    @rmdir($aiDir);
    if ($gone) echo "Removed $gone AI pictures.\n";
}

// Fast-loading WebP copies of every product and store photo (only makes the missing ones).
if (Images::supported()) {
    $paths = array_merge(array_column(all('SELECT path FROM product_images'), 'path'), array_column(all('SELECT image FROM products'), 'image'),
        array_column(all('SELECT image FROM stalls'), 'image'), array_column(all('SELECT cover FROM stalls'), 'cover'), ['uploads/photos/hero.jpg'], array_column(PhotoLibrary::PHOTOS, 2));
    $n = 0;
    foreach (array_unique(array_filter($paths)) as $p) if (Images::variants($p)) $n++;
    echo "Photos ready: $n.\n";
}
