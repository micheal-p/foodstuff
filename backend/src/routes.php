<?php
declare(strict_types=1);

/** @var Router $r */

// Auth
$r->post('/api/auth/register', [AuthController::class, 'register']);
$r->post('/api/auth/login', [AuthController::class, 'login']);
$r->post('/api/auth/google', [AuthController::class, 'google']);
$r->post('/api/auth/google/complete', [AuthController::class, 'googleComplete']);
$r->post('/api/auth/logout', [AuthController::class, 'logout']);
$r->get('/api/auth/me', [AuthController::class, 'me']);
$r->post('/api/auth/otp/send', [AuthController::class, 'sendOtp']);
$r->post('/api/auth/otp/verify', [AuthController::class, 'verifyOtp']);
$r->post('/api/auth/password/forgot', [AuthController::class, 'forgot']);
$r->post('/api/auth/password/reset', [AuthController::class, 'reset']);
$r->post('/api/auth/delete-account', [AuthController::class, 'deleteAccount']);

// Catalogue (public)
$r->get('/api/home', [CatalogController::class, 'home']);
// Seasonal design (Christmas cap on the logo, Ramadan, Easter...). ?preview=key lets admins preview one.
// What the site can do right now (the sign-up form asks for email when codes go by email, etc.).
$r->get('/api/config', fn() => ['sms' => Notify::smsOn(), 'codes_by' => Auth::codeChannel(), 'slots' => Orders::slots(),
    'whatsapp' => Settings::get('WHATSAPP_NUMBER') ?: null, 'same_day_cutoff' => Settings::int('SAME_DAY_CUTOFF')]);
$r->get('/api/theme', function () {
    $p = (string) input('preview', '');
    if ($p && isset(Seasons::LIST[$p]) && ($u = Auth::user()) && Auth::can($u, 'dashboard')) {
        return ['season' => Seasons::present($p, null), 'preview' => true];
    }
    return ['season' => Seasons::current()];
});
$r->get('/api/locations', [CatalogController::class, 'locations']);
$r->get('/api/geo/search', fn() => rate_limit('geo:' . client_ip(), 60, 60) ?? ['results' => Geo::search((string) input('q', ''), Locations::isState(input('state')) ? input('state') : null)]);
$r->get('/api/geo/reverse', function () {
    rate_limit('geo:' . client_ip(), 60, 60);
    $lat = (float) input('lat'); $lng = (float) input('lng');
    if (!$lat || !$lng) abort(422, 'Location missing.');
    return ['place' => Geo::reverse($lat, $lng)];
});
$r->get('/api/sitemap.xml', [SeoController::class, 'sitemap']);
// For hosts without SSH or a PHP cron command: call this link every minute from the panel's cron (or cron-job.org).
$r->get('/api/cron', function () {
    $key = (string) env('CRON_KEY', '');
    if (strlen($key) < 20 || !hash_equals($key, (string) ($_GET['key'] ?? ''))) abort(404, 'Not found.');
    return ['ok' => true] + Worker::run(25.0);
});
// After each deploy: apply database updates (new tables/columns). Never deletes data, never seeds. Same key as cron.
$r->post('/api/deploy/migrate', function () {
    $key = (string) env('CRON_KEY', '');
    if (strlen($key) < 20 || !hash_equals($key, (string) ($_SERVER['HTTP_X_DEPLOY_KEY'] ?? ''))) abort(404, 'Not found.');
    ob_start();
    try {
        (function () { $argv = ['migrate.php']; require BASE_PATH . '/database/migrate.php'; })();
    } finally {
        $log = trim((string) ob_get_clean());
    }
    log_line('deploy', 'migrate: ' . str_replace("\n", ' | ', $log));
    return ['ok' => true, 'log' => $log];
});
// Email troubleshooting, run from GitHub (Actions → Server tasks → mail-check). Same key as cron. Never shows the password.
// Owner-approved one-off: clear the demo shop (sample stores, their products, test riders). Same as Admin → Settings → Remove sample data.
$r->post('/api/deploy/remove-samples', function () {
    $key = (string) env('CRON_KEY', '');
    if (strlen($key) < 20 || !hash_equals($key, (string) ($_SERVER['HTTP_X_DEPLOY_KEY'] ?? ''))) abort(404, 'Not found.');
    $before = Cleanup::sampleCounts();
    $result = Cleanup::removeSamples();
    log_line('cleanup', 'sample data removed from the server task: ' . json_encode($result));
    return ['before' => $before, 'result' => $result, 'after' => Cleanup::sampleCounts()];
});
$r->post('/api/deploy/mail-check', function () {
    $key = (string) env('CRON_KEY', '');
    if (strlen($key) < 20 || !hash_equals($key, (string) ($_SERVER['HTTP_X_DEPLOY_KEY'] ?? ''))) abort(404, 'Not found.');
    $staff = [];
    foreach (all("SELECT email, role, password_hash IS NOT NULL has_pw FROM users WHERE role <> 'customer' AND email IS NOT NULL ORDER BY id") as $u) $staff[] = $u['email'] . ' (' . $u['role'] . ($u['has_pw'] ? '' : ', no password yet') . ')';
    $log = is_file(BASE_PATH . '/storage/app.log') ? array_slice(preg_grep('/\] (mail|outbox|notify)/', file(BASE_PATH . '/storage/app.log', FILE_IGNORE_NEW_LINES)) ?: [], -15) : [];
    return [
        'driver' => env('MAIL_DRIVER', 'log'), 'host' => env('MAIL_HOST'), 'port' => env('MAIL_PORT'),
        'encryption' => env('MAIL_ENCRYPTION'), 'username' => env('MAIL_USERNAME'), 'from' => env('MAIL_FROM'),
        'password_set' => env('MAIL_PASSWORD', '') !== '',
        'smtp_login' => Mailer::check(),
        'mailbox_logins' => array_keys(MailboxLogin::map()),
        // A made-up mailbox with a random password: the mail server should answer "wrong password" (false).
        'imap_check' => (function () { try { return MailboxLogin::verify('imap-check-' . bin2hex(random_bytes(3)) . '@' . MailboxLogin::domain(), bin2hex(random_bytes(8))) ? 'unexpected ok' : 'ok (answers)'; } catch (Throwable $e) { return $e->getMessage(); } })(),
        'staff_accounts' => $staff,
        'recent_mail_log' => array_map(fn ($l) => preg_replace('/\b\d{4,8}\b(?= is your)/', '******', $l), array_values($log)), // never show codes
    ];
});
$r->get('/sitemap.xml', [SeoController::class, 'sitemap']);
$r->get('/api/categories', [CatalogController::class, 'categories']);
$r->get('/api/stalls', [CatalogController::class, 'stalls']);
$r->get('/api/vendors', [CatalogController::class, 'vendors']);
$r->get('/api/stalls/{slug}', [CatalogController::class, 'showStall']);
$r->post('/api/stalls/{id}/star', [CatalogController::class, 'star']);
$r->get('/api/products', [CatalogController::class, 'products']);
$r->get('/api/products/{slug}', [CatalogController::class, 'showProduct']);
$r->post('/api/products/{id}/restock-alert', [CatalogController::class, 'restockAlert']);

// Cart & orders
$r->post('/api/cart/quote', [OrderController::class, 'quote']);
$r->post('/api/orders', [OrderController::class, 'store']);
$r->post('/api/orders/guest', [OrderController::class, 'guest']);
$r->get('/api/orders', [OrderController::class, 'index']);
$r->get('/api/orders/{ref}', [OrderController::class, 'show']);
$r->post('/api/orders/{ref}/pay', [OrderController::class, 'pay']);
$r->get('/api/orders/{ref}/reorder', [OrderController::class, 'reorder']);
$r->post('/api/track', [OrderController::class, 'track']);
$r->get('/api/me/recent', [OrderController::class, 'recent']);

// Payments
$r->get('/api/payments/config', [PaymentController::class, 'config']);
$r->post('/api/payments/verify', [PaymentController::class, 'verify']);
$r->post('/api/payments/webhook', [PaymentController::class, 'webhook']);

// Account
$r->get('/api/me', [AccountController::class, 'summary']);
$r->put('/api/me', [AccountController::class, 'updateProfile']);
$r->get('/api/me/stalls', [CatalogController::class, 'myStalls']);
$r->get('/api/me/addresses', [AccountController::class, 'addresses']);
$r->post('/api/me/addresses', [AccountController::class, 'storeAddress']);
$r->put('/api/me/addresses/{id}', [AccountController::class, 'updateAddress']);
$r->delete('/api/me/addresses/{id}', [AccountController::class, 'deleteAddress']);
$r->get('/api/me/notifications', [AccountController::class, 'notifications']);
$r->post('/api/me/notifications/read', [AccountController::class, 'readNotifications']);
$r->get('/api/me/wallet', [AccountController::class, 'wallet']);

// Support
$r->get('/api/tickets', [SupportController::class, 'index']);
$r->post('/api/tickets', [SupportController::class, 'store']);
$r->get('/api/tickets/{ref}', [SupportController::class, 'show']);
$r->post('/api/tickets/{ref}/messages', [SupportController::class, 'reply']);

// Admin
$r->get('/api/admin/dashboard', [AdminController::class, 'dashboard']);
$r->get('/api/admin/counts', [AdminController::class, 'counts']);
$r->get('/api/admin/products', [AdminController::class, 'products']);
$r->post('/api/admin/products', fn() => AdminController::saveProduct());
$r->get('/api/admin/products/{id}', [AdminController::class, 'product']);
$r->put('/api/admin/products/{id}', fn($id) => AdminController::saveProduct($id));
$r->delete('/api/admin/products/{id}', [AdminController::class, 'deleteProduct']);
$r->post('/api/admin/products/{id}/stock', [AdminController::class, 'setStock']);
$r->post('/api/admin/variants/{id}/price', [AdminController::class, 'quickPrice']);
$r->get('/api/admin/prices', [AdminController::class, 'prices']);
// Sales days (e.g. Farmers Monday)
$r->get('/api/sales', function () {
    // On now, or opening within two weeks. Switched-off sales never show.
    $out = [];
    foreach (all('SELECT * FROM sales WHERE active = 1 ORDER BY id') as $s) {
        $p = Sales::present($s);
        if ($p['live'] || ($p['next_at'] && strtotime($p['next_at']) - time() < 14 * 86400)) $out[] = $p;
    }
    usort($out, fn($a, $b) => [$b['live'], $a['next_at']] <=> [$a['live'], $b['next_at']]);
    return ['sales' => $out];
});
$r->get('/api/sales/{slug}', function ($slug) {
    $s = one('SELECT * FROM sales WHERE slug = ? AND active = 1', [$slug]) ?? abort(404, 'This sale is not on.');
    $p = Sales::present($s, true);
    $p['items'] = array_values(array_filter($p['items'], fn($i) => $i['product']['live']));
    return ['sale' => $p];
});
$r->get('/api/admin/sales', function () {
    Auth::requirePerm('products.view');
    return ['sales' => array_map(fn($s) => Sales::present($s, true), all('SELECT * FROM sales ORDER BY active DESC, id DESC'))];
});
$r->post('/api/admin/sales', fn() => ['sale' => Sales::save(Auth::requirePerm('products.edit'), null)]);
$r->put('/api/admin/sales/{id}', fn($id) => ['sale' => Sales::save(Auth::requirePerm('products.edit'), (int) $id)]);
$r->delete('/api/admin/sales/{id}', function ($id) {
    $staff = Auth::requirePerm('products.edit');
    $s = one('SELECT * FROM sales WHERE id = ?', [(int) $id]) ?? abort(404, 'Sale not found.');
    // Orders keep their own copy of the price, so a sale can always be removed.
    tx(function () use ($id) { q('DELETE FROM sale_items WHERE sale_id = ?', [(int) $id]); q('DELETE FROM sales WHERE id = ?', [(int) $id]); });
    Privacy::audit($staff, 'sale_deleted', $s['name'], '');
    return ['ok' => true];
});
$r->get('/api/admin/photo-library', function () { Auth::requirePerm('products.view'); return ['photos' => PhotoLibrary::all()]; });
$r->get('/api/photo-credits', fn() => ['photos' => array_values(array_filter(PhotoLibrary::all(), fn($p) => $p['credit'] !== 'Foodstuff'))]);
$r->put('/api/admin/prices', [AdminController::class, 'savePrices']);
$r->post('/api/admin/uploads', [AdminController::class, 'upload']);
$r->get('/api/admin/orders', [AdminController::class, 'orders']);
$r->get('/api/admin/orders/{id}', [AdminController::class, 'order']);
$r->post('/api/admin/orders/{id}/assign', [AdminController::class, 'assignRider']);
$r->post('/api/admin/orders/{id}/status', [AdminController::class, 'setStatus']);
$r->post('/api/admin/orders/{id}/reveal', [AdminController::class, 'revealOrder']);
$r->post('/api/admin/customers/{id}/reveal', [AdminController::class, 'revealCustomer']);
$r->get('/api/admin/staff', [StaffController::class, 'staff']);
$r->post('/api/admin/staff', [StaffController::class, 'saveStaff']);
$r->delete('/api/admin/staff/{id}', [StaffController::class, 'removeStaff']);
$r->post('/api/admin/riders', fn() => StaffController::saveRider());
$r->put('/api/admin/riders/{id}', fn($id) => StaffController::saveRider($id));
$r->get('/api/admin/audit', [StaffController::class, 'audit']);
$r->get('/api/admin/broadcasts', [StaffController::class, 'broadcasts']);
$r->post('/api/admin/broadcasts', [StaffController::class, 'sendBroadcast']);
$r->post('/api/admin/outbox/run', [StaffController::class, 'runQueue']);

// Rider app
$r->get('/api/rider/deliveries', [RiderController::class, 'deliveries']);
$r->post('/api/rider/deliveries/{id}/step', [RiderController::class, 'step']);
$r->post('/api/rider/deliveries/{id}/delivered', [RiderController::class, 'deliver']);

// Notifications, newsletter
$r->get('/api/push/key', [NotifyController::class, 'pushKey']);
$r->post('/api/push/subscribe', [NotifyController::class, 'pushSubscribe']);
$r->post('/api/push/unsubscribe', [NotifyController::class, 'pushUnsubscribe']);
$r->get('/api/me/preferences', [NotifyController::class, 'preferences']);
$r->post('/api/me/preferences', [NotifyController::class, 'preferences']);
$r->post('/api/subscribe', [NotifyController::class, 'subscribe']);
$r->post('/api/subscribe/confirm', [NotifyController::class, 'confirm']);
$r->get('/api/unsubscribe', [NotifyController::class, 'unsubscribe']);
$r->post('/api/unsubscribe', [NotifyController::class, 'unsubscribe']);
$r->get('/api/admin/tickets', [AdminController::class, 'tickets']);
$r->get('/api/admin/tickets/{id}', [AdminController::class, 'ticket']);
$r->post('/api/admin/tickets/{id}/messages', [AdminController::class, 'replyTicket']);
$r->post('/api/admin/tickets/{id}/resolve', [AdminController::class, 'resolveTicket']);
$r->get('/api/admin/stalls', [AdminController::class, 'stalls']);
$r->get('/api/admin/settings', fn() => (Auth::requirePerm('settings') ? ['settings' => Settings::all()] : []));
$r->put('/api/admin/settings', function () {
    $staff = Auth::requirePerm('settings');
    $changed = Settings::save(body()['settings'] ?? []);
    foreach ($changed as $k => $what) Privacy::audit($staff, 'setting', $k, $what);
    // A renamed market keeps its vendors: "Stall 14, Iyanoba Market" becomes "Stall 14, Iyana Oba Market".
    foreach ((array) (body()['market_renames'] ?? []) as $old => $new) {
        $old = trim((string) $old); $new = trim((string) $new);
        if ($old === '' || $new === '' || $old === $new || !in_array($new, Markets::names(), true)) continue;
        foreach (all('SELECT id, market FROM stalls') as $st) {
            if (Markets::key($st['market']) === '' || !str_contains(Markets::key($st['market']), Markets::key($old))) continue;
            $m = preg_replace('/' . preg_quote($old, '/') . '/i', $new, $st['market'], 1, $hit);
            update('stalls', ['market' => $hit ? $m : $new], 'id = :id', ['id' => $st['id']]);
        }
        Privacy::audit($staff, 'setting', 'MARKETS', "renamed $old → $new");
    }
    return ['settings' => Settings::all(), 'changed' => count($changed)];
});
$r->post('/api/admin/stalls', fn() => AdminController::saveStall());
$r->put('/api/admin/stalls/{id}', fn($id) => AdminController::saveStall($id));
$r->get('/api/admin/customers', [AdminController::class, 'customers']);
$r->delete('/api/admin/customers/{id}', function ($id) {
    $staff = Auth::requirePerm('customers.delete');
    $c = one('SELECT name, wallet_balance FROM users WHERE id = ?', [(int) $id]);
    $result = Cleanup::customer((int) $id, (bool) input('forfeit_wallet', false));
    $lost = (int) ($c['wallet_balance'] ?? 0);
    Privacy::audit($staff, 'customer_deleted', "customer #$id", ($result === 'deleted' ? 'removed' : 'personal details removed, history kept') . ($lost > 0 ? ", wallet ₦$lost forfeited" : ''));
    return ['ok' => true, 'result' => $result, 'name' => $c['name'] ?? ''];
});
$r->get('/api/admin/riders', [AdminController::class, 'riders']);
// Delete: anything real orders point to is archived (hidden) instead, so receipts and history stay correct.
$r->delete('/api/admin/riders/{id}', function ($id) {
    $staff = Auth::requirePerm('riders.manage');
    $name = one('SELECT name FROM riders WHERE id = ?', [(int) $id])['name'] ?? abort(404, 'Rider not found.');
    $how = Cleanup::rider((int) $id);
    Privacy::audit($staff, 'rider_' . $how, "rider #$id $name", '');
    return ['ok' => true, 'result' => $how];
});
$r->delete('/api/admin/stalls/{id}', function ($id) {
    $staff = Auth::requirePerm('products.edit');
    $name = one('SELECT name FROM stalls WHERE id = ?', [(int) $id])['name'] ?? abort(404, 'Store not found.');
    $how = Cleanup::stall((int) $id);
    Privacy::audit($staff, 'store_' . $how, "store #$id $name", '');
    return ['ok' => true, 'result' => $how];
});
// Categories
$r->get('/api/admin/categories', function () {
    Auth::requirePerm('products.view');
    return ['categories' => array_map(fn($c) => ['types' => Kinds::types($c['types'])] + $c + ['products' => (int) $c['products'], 'vendors' => (int) $c['vendors']],
        all('SELECT c.id, c.slug, c.name, c.sort, c.types, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) products,
            (SELECT COUNT(*) FROM stalls s WHERE s.category_id = c.id AND s.active = 1) vendors FROM categories c ORDER BY c.sort, c.id')),
        'units' => Units::SUGGEST];
});
$saveCategory = function (?string $id = null) {
    $staff = Auth::requirePerm('products.edit');
    $d = validate(['name' => 'required,min:2,max:60', 'sort' => 'max:5']);
    $name = trim($d['name']);
    $types = [];
    foreach (explode(',', (string) input('types', '')) as $t) { $t = mb_substr(trim(preg_replace('/\s+/', ' ', $t)), 0, 60); if ($t !== '' && !in_array(mb_strtolower($t), array_map('mb_strtolower', $types), true)) $types[] = $t; }
    if (count($types) > 40) abort(422, 'Up to 40 types per category.', ['types' => 'Too many']);
    $slug = $id ? null : slugify($name);
    if ($slug !== null && one('SELECT id FROM categories WHERE slug = ?', [$slug])) abort(422, 'There is already a category with that name.', ['name' => 'Already exists']);
    $sort = isset($d['sort']) && $d['sort'] !== '' ? (int) $d['sort'] : (int) (one('SELECT MAX(sort) m FROM categories')['m'] ?? 0) + 1;
    if ($id) {
        one('SELECT id FROM categories WHERE id = ?', [(int) $id]) ?? abort(404, 'Category not found.');
        update('categories', ['name' => $name, 'sort' => $sort, 'types' => implode(', ', $types)], 'id = :id', ['id' => (int) $id]);
    } else {
        $id = (string) insert('categories', ['slug' => $slug, 'name' => $name, 'sort' => $sort, 'types' => implode(', ', $types)]);
    }
    Privacy::audit($staff, 'category_saved', "category #$id $name", '');
    return ['ok' => true, 'id' => (int) $id];
};
$r->post('/api/admin/categories', fn() => $saveCategory());
$r->put('/api/admin/categories/{id}', fn($id) => $saveCategory($id));
$r->delete('/api/admin/categories/{id}', function ($id) {
    $staff = Auth::requirePerm('products.edit');
    $c = one('SELECT * FROM categories WHERE id = ?', [(int) $id]) ?? abort(404, 'Category not found.');
    $n = (int) one('SELECT COUNT(*) c FROM products WHERE category_id = ?', [(int) $id])['c'];
    if ($n) abort(422, "$n product" . ($n === 1 ? ' is' : 's are') . ' in this category. Move them to another category first.');
    q('DELETE FROM categories WHERE id = ?', [(int) $id]);
    Privacy::audit($staff, 'category_deleted', "category #$id {$c['name']}", '');
    return ['ok' => true];
});
// Sample data from the first install (demo stores, their products, demo riders): see it and remove it in one go.
$r->get('/api/admin/sample-data', function () { Auth::requirePerm('settings'); return Cleanup::sampleCounts(); });
$r->post('/api/admin/sample-data/remove', function () {
    $staff = Auth::requirePerm('settings');
    $out = Cleanup::removeSamples();
    Privacy::audit($staff, 'sample_data_removed', 'sample stores and riders', "{$out['deleted']} deleted, {$out['archived']} archived");
    return $out + Cleanup::sampleCounts();
});
$r->get('/api/admin/seasons', [AdminController::class, 'seasons']);
$r->get('/api/admin/delivery/prices', [AdminController::class, 'deliveryPrices']);
$r->post('/api/admin/delivery/prices', [AdminController::class, 'saveDeliveryPrices']);
$r->get('/api/admin/delivery/surges', [AdminController::class, 'surges']);
$r->post('/api/admin/delivery/surges', fn() => AdminController::saveSurge());
$r->put('/api/admin/delivery/surges/{id}', fn($id) => AdminController::saveSurge($id));
$r->post('/api/admin/delivery/surges/{id}/toggle', [AdminController::class, 'toggleSurge']);
$r->delete('/api/admin/delivery/surges/{id}', [AdminController::class, 'deleteSurge']);
$r->post('/api/admin/delivery/settings', [AdminController::class, 'saveDeliverySettings']);
$r->post('/api/admin/seasons', [AdminController::class, 'saveSeasons']);

$r->get('/api/health', fn() => ['ok' => true, 'time' => now(), 'paystack' => Paystack::enabled() ? 'live' : 'test']);
