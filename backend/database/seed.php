<?php
declare(strict_types=1);
/** Demo data: the four stores, their products, riders, promo codes and two accounts. */

$t = now();
// Real market photos where we have them; the rest are placeholders until real ones are uploaded.
$real = ['hero' => 'hero', 'tomato' => 'tomato', 'pepper' => 'pepper', 'yam' => 'yam',
    'bisi' => 'tomato-trader', 'funke' => 'yam-market', 'rukky' => 'pepper-market', 'ihedioha' => 'yam-seller'];
// Free-licensed real photos from the photo library (credited on /photo-credits).
$library = ['rice' => 'uploads/library/rice.jpg', 'fish' => 'uploads/library/fish.jpg'];
$img = fn(string $n) => isset($real[$n]) ? "uploads/photos/{$real[$n]}.jpg" : (isset($library[$n]) && is_file(BASE_PATH . '/public/' . $library[$n]) ? $library[$n] : null);

tx(function () use ($t, $img) {
    $catId = []; $i = 0;
    foreach (Kinds::CATEGORIES as $slug => [$name, $types]) $catId[$slug] = insert('categories', ['slug' => $slug, 'name' => $name, 'sort' => $i++, 'types' => $types]);

    $stalls = [
        'bisi' => ['bisi-fresh-produce', 'Bisi Fresh Produce', 'Bisi Fresh', 'Stall 14, Oyingbo Market', 'Lagos',
            "Fresh pepper, tomatoes and onions from Oyingbo Market, trading for 22 years. Every basket is hand-picked and sorted the morning it ships.",
            4.9, 2300, 2300, 98, 1, 2, 'Pepper, Tomatoes, Onions', 'Open 6am – 7pm, Mon–Sat'],
        'funke' => ['funke-provisions', 'Funke Provisions', 'Funke Provisions', 'Shop 8, Daleko Market', 'Lagos',
            "A family grains business in Daleko Market for over 30 years. Every bag of rice, beans and garri is checked by hand: no stones, no weevils.",
            4.9, 1800, 1240, 97, 0, 1, 'Rice, Beans, Garri', 'Open 7am – 7pm, Mon–Sat'],
        'rukky' => ['rukky-pantry', "Rukky's Pantry", "Rukky's Pantry", 'Stall 3, Mile 12 Market', 'Lagos',
            "Kitchen essentials from Mile 12 Market: pure palm oil, properly smoked fish and fresh spices, sealed and quality checked.",
            4.8, 1100, 980, 95, 1, 3, 'Palm oil, Spices, Fish', 'Open 8am – 6pm, Mon–Sat'],
        'ihedioha' => ['ihedioha-farm-foods', 'Ihedioha Farm Foods', 'Ihedioha Farms', 'Ikotun Market', 'Lagos',
            "Farm-direct from Nsukka to your kitchen: big yam tubers, sweet plantain and fresh ugu every week.",
            4.9, 860, 760, 96, 2, 3, 'Yam, Plantain, Ugu', 'Open 7am – 6pm, Mon–Sat'],
    ];
    $sid = [];
    $points = ['bisi' => [6.4855, 3.3838], 'funke' => [6.5260, 3.3420], 'rukky' => [6.6050, 3.3980], 'ihedioha' => [6.5480, 3.2650]];
    foreach ($stalls as $k => $s) {
        $sid[$k] = insert('stalls', ['lat' => $points[$k][0], 'lng' => $points[$k][1], 'slug' => $s[0], 'name' => $s[1], 'short_name' => $s[2], 'market' => $s[3], 'city' => $s[4],
            'story' => $s[5], 'image' => $img($k), 'cover' => $img($k), 'rating' => $s[6], 'reviews_count' => $s[7],
            'customers_count' => $s[8], 'on_time_pct' => $s[9], 'delivery_min' => $s[10], 'delivery_max' => $s[11],
            'specialties' => $s[12], 'hours' => $s[13], 'created_at' => $t]);
        update('stalls', ['code' => sprintf('V-%03d', $sid[$k])], 'id = :id', ['id' => $sid[$k]]);
    }
    $ships = ['bisi' => 'Oyingbo Market, Lagos', 'funke' => 'Daleko Market, Lagos', 'rukky' => 'Mile 12 Market, Lagos', 'ihedioha' => 'Ikotun Market, Lagos'];
    // Which states each store delivers to.
    $zones = ['bisi' => 'Lagos', 'funke' => 'Lagos', 'rukky' => 'Lagos', 'ihedioha' => 'Lagos'];
    $days = ['bisi' => [1, 2], 'funke' => [0, 1], 'rukky' => [1, 3], 'ihedioha' => [2, 3]];

    foreach (Kinds::VENDORS as $slug => $cat) q('UPDATE stalls SET category_id = ? WHERE slug = ?', [$catId[$cat], $slug]);

    // [stall, group, name, category, image, description, origin, featured, sold, rating, [[measure, price, stock, bulk]...]]
    $products = [
        ['funke', 'parboiled-rice', 'Premium Parboiled Rice', 'grains', 'rice', 'Long-grain parboiled rice, stone-free and double-cleaned. Cooks fluffy for jollof and fried rice.', 'Kebbi', 1, 940, 4.9,
            [['1 mudu', 2400, 400, 2250], ['10kg bag', 17500, 60, 16800], ['25kg bag', 41000, 30, 39500], ['50kg bag', 78500, 42, 76000]]],
        ['funke', 'ofada-rice', 'Ofada Rice', 'grains', 'rice', 'Aromatic local Ofada rice, hand-picked. Perfect with ayamase stew.', 'Ogun', 0, 310, 4.8,
            [['1 mudu', 3900, 120, null], ['Paint bucket', 16500, 25, null]]],
        ['funke', 'honey-beans', 'Honey Beans (Oloyin)', 'beans', 'beans', 'Sweet, soft-cooking honey beans from Kano, hand-picked to remove stones. Great for ewa agoyin and moi moi.', 'Kano', 1, 620, 4.9,
            [['1 mudu', 2100, 300, 1950], ['Paint bucket', 9800, 120, 9300], ['Half bag (25kg)', 52000, 18, 49500], ['Full bag (50kg)', 98000, 9, 94000]]],
        ['funke', 'brown-beans', 'Brown Beans', 'beans', 'beans', 'Clean brown beans (drum), ideal for porridge and akara.', 'Kaduna', 0, 280, 4.8,
            [['Paint bucket', 9200, 80, null], ['Half bag (25kg)', 52000, 12, null]]],
        ['funke', 'ijebu-garri-10kg', 'Ijebu Garri', 'garri', 'garri', 'Crisp, sour Ijebu garri. Perfect for soaking with groundnut or making eba.', 'Ijebu-Ode', 0, 540, 4.9,
            [['10kg', 14200, 70, null], ['Paint bucket', 5600, 150, null]]],
        ['funke', 'palm-oil-5l', 'Pure Red Palm Oil', 'oils', 'palmoil', 'Thick, unadulterated palm oil pressed in small batches. Perfect for banga, egusi and ofe owerri.', 'Akwa Ibom', 0, 410, 4.9,
            [['5 litres', 19500, 0, null], ['25 litres (bulk)', 92000, 0, null]]],

        ['bisi', 'tomatoes', 'Fresh Tomatoes', 'veg', 'tomato', 'Firm, ripe tomatoes picked the morning they ship. Big basket feeds a family for two weeks of stew.', 'Kano & Jos', 1, 870, 4.9,
            [['Small basket', 9500, 40, null], ['Big basket', 24000, 6, null]]],
        ['bisi', 'pepper-mix', 'Ata Rodo & Tatashe Mix', 'veg', 'pepper', 'The perfect stew blend: scotch bonnet (ata rodo), tatashe and shombo, washed and sorted.', 'Jos', 1, 760, 4.9,
            [['1 derica', 6500, 90, null], ['Paint bucket', 21000, 20, null]]],
        ['bisi', 'ijebu-garri-10kg', 'Ijebu Garri', 'garri', 'garri', 'Crisp Ijebu garri, sieved and dry.', 'Ijebu-Ode', 0, 120, 4.9,
            [['10kg', 15300, 30, null]]],
        ['bisi', 'parboiled-rice', 'Parboiled Rice', 'grains', 'rice', 'Stone-free parboiled rice.', 'Niger', 0, 150, 4.7,
            [['50kg bag', 79900, 14, null], ['1 mudu', 2500, 200, null]]],

        ['rukky', 'palm-oil-5l', 'Pure Red Palm Oil', 'oils', 'palmoil', 'Thick, unadulterated palm oil pressed in small batches. Perfect for banga, egusi and ofe owerri. Sealed jerrycan, no added colour.', 'Akwa Ibom', 1, 520, 4.8,
            [['1 litre', 4300, 90, null], ['2.5 litres', 10200, 60, null], ['5 litres', 19800, 36, null], ['25 litres (bulk)', 94000, 8, null]]],
        ['rukky', 'smoked-catfish', 'Smoked Catfish', 'fish', 'fish', 'Properly dried catfish, smoked over hardwood. No sand, no smell — just flavour.', 'Lokoja', 1, 430, 4.8,
            [['4 large pieces', 11500, 4, null], ['10 pieces', 27000, 3, null]]],
        ['rukky', 'ijebu-garri-10kg', 'Ijebu Garri', 'garri', 'garri', 'Crisp Ijebu garri.', 'Ijebu-Ode', 0, 90, 4.8,
            [['10kg', 14900, 40, null]]],
        ['rukky', 'honey-beans', 'Honey Beans (Oloyin)', 'beans', 'beans', 'Sweet honey beans.', 'Kano', 0, 110, 4.7,
            [['Paint bucket', 10200, 50, null]]],

        ['ihedioha', 'abuja-yam', 'Abuja Yam Tubers', 'tubers', 'yam', 'Big, powdery yam tubers. Great for pounded yam, porridge and frying.', 'Benue', 1, 580, 4.9,
            [['3 large tubers', 13500, 58, null], ['5 tubers', 21500, 30, null]]],
        ['ihedioha', 'ripe-plantain', 'Ripe Plantain', 'plantain', 'plantain', 'Sweet, ripe plantain for dodo. Bunch of 8 large fingers.', 'Enugu', 1, 450, 4.8,
            [['Bunch of 8', 7200, 45, null], ['Unripe bunch', 6800, 30, null]]],
        ['ihedioha', 'ijebu-garri-10kg', 'Ijebu Garri', 'garri', 'garri', 'Crisp garri at a great price.', 'Ijebu-Ode', 0, 70, 4.7,
            [['10kg', 13800, 25, null]]],
        ['ihedioha', 'palm-oil-5l', 'Pure Red Palm Oil', 'oils', 'palmoil', 'Pure palm oil from the east.', 'Imo', 0, 140, 4.8,
            [['5 litres', 20400, 22, null]]],
    ];
    foreach ($products as [$s, $group, $name, $cat, $image, $desc, $origin, $feat, $sold, $rating, $vars]) {
        $slug = slugify("$name {$stalls[$s][2]}");
        $pid = insert('products', [
            'stall_id' => $sid[$s], 'category_id' => $catId[$cat], 'group_key' => $group, 'name' => $name, 'slug' => $slug,
            'description' => $desc, 'origin' => $origin, 'image' => $img($image), 'ships_from' => $ships[$s],
            'delivery_min' => $days[$s][0], 'delivery_max' => $days[$s][1], 'tags' => strtolower("$name, $cat"),
            'featured' => $feat, 'sold_count' => $sold, 'rating' => $rating, 'reviews_count' => intdiv($sold, 3), 'created_at' => now(),
            'delivery_zones' => $zones[$s],
            // Live only with a real photo, and only if it is the vendor's one kind of thing.
            'status' => $img($image) && Kinds::VENDORS[$stalls[$s][0]] === $cat ? 'live' : 'draft',
        ]);
        if ($img($image)) insert('product_images', ['product_id' => $pid, 'path' => $img($image), 'sort' => 0]);
        insert('product_images', ['product_id' => $pid, 'path' => $img($s), 'sort' => 1]); // a second photo: the store it comes from
        foreach ($vars as $k => [$measure, $price, $stock, $bulk]) {
            insert('product_variants', ['product_id' => $pid, 'measure' => $measure, 'price' => $price, 'stock' => $stock, 'bulk_price' => $bulk, 'sort' => $k]);
        }
    }

    foreach ([['Tunde A.', '+2348021114432', 'LND-482-KJ', 'Lagos', 4.9], ['Emeka O.', '+2348035550119', 'LND-119-AB', 'Lagos', 4.8],
        ['Sadiq M.', '+2348091237702', 'KJA-702-LS', 'Lagos', 4.7], ['Bayo K.', '+2348064410095', 'IKD-095-LA', 'Lagos', 4.8],
        ['Musa D.', '+2348077120091', 'APP-091-LA', 'Lagos', 4.9], ['Obinna C.', '+2348123330018', 'FES-018-LA', 'Lagos', 4.8]] as [$n, $p, $b, $c, $r]) {
        insert('riders', ['name' => $n, 'phone' => $p, 'bike_plate' => $b, 'city' => $c, 'rating' => $r, 'photo' => $n === 'Tunde A.' ? $img('rider') : null]);
    }

    insert('promo_codes', ['code' => 'WELCOME0', 'kind' => 'free_delivery', 'value' => 0, 'first_order_only' => 1]);
    insert('promo_codes', ['code' => 'GRAINS10', 'kind' => 'percent', 'value' => 10, 'first_order_only' => 0]);

    // On the live site no accounts are made here: add yours with bin/account.php (your own email, your own password).
    if (env('APP_ENV') !== 'production') {
    $adminPass = env('ADMIN_PASSWORD', 'admin12345');
    insert('users', ['name' => 'Store Owner', 'phone' => '+2348000000001', 'email' => 'admin@foodstuffng.com', 'role' => 'admin',
        'password_hash' => password_hash($adminPass, PASSWORD_DEFAULT), 'phone_verified_at' => $t, 'created_at' => $t]);
    insert('users', ['name' => 'Kemi (Support)', 'phone' => '+2348000000002', 'email' => 'support@foodstuffng.com', 'role' => 'support',
        'password_hash' => password_hash($adminPass, PASSWORD_DEFAULT), 'phone_verified_at' => $t, 'created_at' => $t]);
    insert('users', ['name' => 'Musa (Dispatch)', 'phone' => '+2348000000003', 'email' => 'dispatch@foodstuffng.com', 'role' => 'dispatch',
        'password_hash' => password_hash($adminPass, PASSWORD_DEFAULT), 'phone_verified_at' => $t, 'created_at' => $t]);
    insert('users', ['name' => 'Ada (Products)', 'phone' => '+2348000000004', 'email' => 'products@foodstuffng.com', 'role' => 'catalog',
        'password_hash' => password_hash($adminPass, PASSWORD_DEFAULT), 'phone_verified_at' => $t, 'created_at' => $t]);
    // Rider app sign-in for the first Lagos rider (phone + "rider12345").
    $first = one("SELECT * FROM riders WHERE city = 'Lagos' ORDER BY id LIMIT 1");
    $rid = insert('users', ['name' => $first['name'], 'phone' => normalize_phone($first['phone']), 'email' => 'rider@foodstuffng.com', 'role' => 'rider', 'whatsapp' => normalize_phone($first['phone']),
        'password_hash' => password_hash('rider12345', PASSWORD_DEFAULT), 'phone_verified_at' => $t, 'created_at' => $t]);
    update('riders', ['user_id' => $rid, 'whatsapp' => normalize_phone($first['phone'])], 'id = :id', ['id' => $first['id']]);
    $demo = insert('users', ['name' => 'Adaeze Okafor', 'phone' => '+2348034127788', 'email' => 'demo@foodstuffng.com', 'state' => 'Lagos', 'city' => 'Lekki', 'whatsapp' => '+2348034127788', 'marketing_email' => 1,
        'password_hash' => password_hash('password123', PASSWORD_DEFAULT), 'phone_verified_at' => $t, 'wallet_balance' => 3200, 'points' => 1240, 'created_at' => $t]);
    insert('addresses', ['user_id' => $demo, 'label' => 'Home', 'recipient' => 'Adaeze Okafor', 'phone' => '0803 412 7788',
        'line' => '12B Admiralty Way', 'area' => 'Lekki Phase 1', 'city' => 'Lekki', 'state' => 'Lagos', 'landmark' => 'Opposite Mega Plaza',
        'lat' => 6.4452, 'lng' => 3.4718, 'instructions' => 'Call when you get to the gate', 'is_default' => 1, 'created_at' => $t]);
    insert('stars', ['user_id' => $demo, 'stall_id' => $sid['funke'], 'created_at' => $t]);
    insert('stars', ['user_id' => $demo, 'stall_id' => $sid['bisi'], 'created_at' => $t]);
    insert('wallet_transactions', ['user_id' => $demo, 'amount' => 3200, 'reason' => 'Refund for ticket #T-311', 'created_at' => $t]);
    Notify::user($demo, 'store', 'Bisi Fresh: new pepper in today', 'Fresh tatashe and ata rodo just arrived from Jos.', '/stall/bisi-fresh-produce', $img('bisi'));
    Notify::user($demo, 'offer', 'Weekend market deal', '10% off grains this weekend with code GRAINS10.', '/market?category=grains');
    }
});

if (env('APP_ENV') === 'production') {
    echo "Seeded the stores and products. Now add your owner sign-in: php bin/account.php add YOUR-EMAIL --role=admin --name=\"Your name\"\n";
    return;
}
echo "Seeded demo data.\n";
echo "  Admin:    admin@foodstuffng.com / " . env('ADMIN_PASSWORD', 'admin12345') . "\n";
echo "  Customer: 0803 412 7788 (or demo@foodstuffng.com) / password123\n";
echo "  Staff:    dispatch@foodstuffng.com, products@foodstuffng.com, support@foodstuffng.com / " . env('ADMIN_PASSWORD', 'admin12345') . "\n";
echo "  Rider:    " . one("SELECT phone FROM users WHERE role = 'rider'")['phone'] . " or rider@foodstuffng.com / rider12345 (opens /rider)\n";
