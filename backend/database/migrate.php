<?php
declare(strict_types=1);
/**
 * Create the database tables and (optionally) load demo data.
 *   php database/migrate.php            create tables if the database is empty
 *   php database/migrate.php --fresh    drop everything and recreate
 *   php database/migrate.php --seed     also load the demo stalls, products, riders and users
 */
require __DIR__ . '/../src/bootstrap.php';

$fresh = in_array('--fresh', $argv, true);
$seed = in_array('--seed', $argv, true);
$mysql = env('DB_DRIVER', 'sqlite') === 'mysql';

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
        $sql = preg_replace('/\);\s*$/m', ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;', $sql);
    }
    $sql = preg_replace('/--[^\n]*/', '', $sql);
    foreach (array_filter(array_map('trim', explode(';', $sql))) as $stmt) {
        if (str_starts_with($stmt, 'ENGINE=')) continue;
        db()->exec($stmt);
    }
    echo "Created " . count($tables) . " tables.\n";
} else {
    echo "Tables already exist (use --fresh to recreate).\n";
}

if ($seed) {
    require __DIR__ . '/seed.php';
}
