<?php
declare(strict_types=1);

/**
 * Holiday greeting to subscribers when a season starts (Christmas, New Year, Easter, Ramadan, Eid,
 * Independence Day): email + phone notification, once per season per year. Admins switch it on or off
 * in Admin → Seasonal design. Sent from 9am Lagos time, never at night.
 */
final class Greetings
{
    public static function enabled(): bool
    {
        $row = one("SELECT v FROM settings WHERE k = 'greetings'");
        return $row ? (bool) (json_decode($row['v'], true)['on'] ?? true) : true;
    }

    public static function setEnabled(bool $on): void
    {
        $v = json_encode(['on' => $on]);
        if (one("SELECT k FROM settings WHERE k = 'greetings'")) update('settings', ['v' => $v], 'k = :k', ['k' => 'greetings']);
        else insert('settings', ['k' => 'greetings', 'v' => $v]);
    }

    public static function maybeSend(): ?int
    {
        if (!self::enabled() || (int) date('G') < 9 || (int) date('G') >= 19) return null;
        $s = Seasons::current();
        if (!$s || Seasons::settings()['mode'] === 'force') return null; // a manual "show now" doesn't email everyone
        $key = 'greeting:' . $s['key'] . ':' . date('Y');
        if (one('SELECT k FROM settings WHERE k = ?', [$key])) return null;
        insert('settings', ['k' => $key, 'v' => now()]); // mark first: never twice, even if two workers start
        $id = insert('broadcasts', ['title' => $s['greeting'], 'body' => $s['text'], 'link' => '/market', 'channels' => 'email,push',
            'audience' => json_encode(['states' => []]), 'kind' => 'greeting', 'status' => 'sending', 'created_at' => now()]);
        $counts = tx(fn() => StaffController::fanOut($id, $s['greeting'], $s['text'], '/market', ['email', 'push'], [], ''));
        update('broadcasts', ['counts' => json_encode($counts), 'status' => 'sent'], 'id = :id', ['id' => $id]);
        log_line('greetings', "{$s['key']}: " . json_encode($counts));
        return $id;
    }
}
