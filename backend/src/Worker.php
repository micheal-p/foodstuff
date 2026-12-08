<?php
declare(strict_types=1);

/** The background jobs: queued email / push / SMS and holiday greetings. Run by bin/worker.php or /api/cron. */
final class Worker
{
    /** @return array{sent:int, failed:int} */
    public static function run(float $maxSeconds = 50.0): array
    {
        $lock = fopen(BASE_PATH . '/storage/worker.lock', 'c');
        if ($lock && !flock($lock, LOCK_EX | LOCK_NB)) return ['sent' => 0, 'failed' => 0]; // another run is busy
        try {
            Greetings::maybeSend();
            $r = Outbox::run(300, $maxSeconds);
            // Tidy up: sent messages older than 30 days.
            if (random_int(1, 60) === 1) q("DELETE FROM outbox WHERE status IN ('sent','failed') AND created_at < ?", [date('Y-m-d H:i:s', time() - 30 * 86400)]);
            return $r;
        } finally {
            if ($lock) { flock($lock, LOCK_UN); fclose($lock); }
        }
    }
}
