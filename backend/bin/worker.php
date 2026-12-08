<?php
declare(strict_types=1);
/**
 * Sends queued email / push / SMS and the holiday greetings. Run it every minute from cron:
 *   * * * * * /usr/bin/php /home/USER/foodstuff/backend/bin/worker.php >> /home/USER/foodstuff/backend/storage/worker.log 2>&1
 * (cPanel: Cron Jobs → "Once Per Minute"). Safe to run by hand: `php bin/worker.php`.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/../src/bootstrap.php';

Greetings::maybeSend();
$r = Outbox::run(300, 50.0);
if ($r['sent'] || $r['failed']) echo date('Y-m-d H:i:s') . " sent {$r['sent']}, failed {$r['failed']}\n";
// Tidy up: sent messages older than 30 days.
if (random_int(1, 60) === 1) q("DELETE FROM outbox WHERE status IN ('sent','failed') AND created_at < ?", [date('Y-m-d H:i:s', time() - 30 * 86400)]);
