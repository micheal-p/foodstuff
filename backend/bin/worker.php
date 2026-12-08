<?php
declare(strict_types=1);
/**
 * Sends queued email / push / SMS and the holiday greetings. Run it every minute from cron:
 *   * * * * * /usr/bin/php /home/USER/foodstuff/backend/bin/worker.php >> /home/USER/foodstuff/backend/storage/worker.log 2>&1
 * (cPanel: Cron Jobs → "Once Per Minute"). Safe to run by hand: `php bin/worker.php`.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';

$r = Worker::run();
if ($r['sent'] || $r['failed']) echo date('Y-m-d H:i:s') . " sent {$r['sent']}, failed {$r['failed']}\n";
