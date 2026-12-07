<?php
declare(strict_types=1);

/**
 * Seasonal designs (Christmas cap on the logo, New Year, Easter, Ramadan & Eid, Independence Day).
 * They switch on and off by date automatically. Admins can stop them all, switch single seasons off,
 * or show one now (for example when the moon is sighted a day early).
 */
final class Seasons
{
    public const LIST = [
        'christmas'    => ['name' => 'Christmas',        'greeting' => 'Merry Christmas from Foodstuff',     'text' => 'Get your Christmas rice, chicken and drinks delivered before the rush.'],
        'newyear'      => ['name' => 'New Year',         'greeting' => 'Happy New Year!',                    'text' => 'New year, full pantry. Restock the kitchen without leaving home.'],
        'easter'       => ['name' => 'Easter',           'greeting' => 'Happy Easter',                       'text' => 'Easter Sunday cooking sorted: everything from the market, delivered.'],
        'ramadan'      => ['name' => 'Ramadan',          'greeting' => 'Ramadan Kareem',                     'text' => 'Get your iftar and sahur shopping delivered before sunset.'],
        'eid'          => ['name' => 'Eid al-Fitr',      'greeting' => 'Eid Mubarak',                        'text' => 'Celebrate with family. Your Sallah shopping, delivered.'],
        'independence' => ['name' => 'Independence Day', 'greeting' => 'Happy Independence Day, Nigeria',    'text' => 'Celebrate with jollof. Everything you need, delivered.'],
    ];

    private const KEY = 'seasonal';

    /** Admin settings: mode auto|off|force, the forced season, and seasons switched off. */
    public static function settings(): array
    {
        $row = one('SELECT v FROM settings WHERE k = ?', [self::KEY]);
        $s = $row ? (json_decode($row['v'], true) ?: []) : [];
        return ['mode' => in_array($s['mode'] ?? '', ['auto', 'off', 'force'], true) ? $s['mode'] : 'auto',
            'force' => isset(self::LIST[$s['force'] ?? '']) ? $s['force'] : null,
            'disabled' => array_values(array_intersect(array_keys(self::LIST), (array) ($s['disabled'] ?? [])))];
    }

    public static function save(array $s): void
    {
        $v = json_encode($s);
        if (one('SELECT k FROM settings WHERE k = ?', [self::KEY])) update('settings', ['v' => $v], 'k = :k', ['k' => self::KEY]);
        else insert('settings', ['k' => self::KEY, 'v' => $v]);
    }

    /** Date windows [start, end] (Y-m-d, inclusive) for every season around a given year. */
    public static function windows(int $year): array
    {
        $out = [];
        foreach ([$year - 1, $year, $year + 1] as $y) {
            $out[] = ['christmas', "$y-12-01", "$y-12-26"];
            $out[] = ['newyear', "$y-12-27", ($y + 1) . '-01-04'];
            $out[] = ['independence', "$y-09-29", "$y-10-02"];
            $easter = (new DateTimeImmutable("$y-03-21"))->modify('+' . easter_days($y) . ' days');
            $out[] = ['easter', $easter->modify('-2 days')->format('Y-m-d'), $easter->modify('+1 day')->format('Y-m-d')];
            foreach (self::ramadan($y) as [$start, $eid]) {
                $out[] = ['ramadan', $start, (new DateTimeImmutable($eid))->modify('-1 day')->format('Y-m-d')];
                $out[] = ['eid', $eid, (new DateTimeImmutable($eid))->modify('+2 days')->format('Y-m-d')];
            }
        }
        return $out;
    }

    /** First day of Ramadan and Eid al-Fitr for Ramadans that start in a Gregorian year (Umm al-Qura; ±1 day vs. sighting). */
    private static function ramadan(int $year): array
    {
        $out = [];
        $h = (int) floor(($year - 622) * 33 / 32);
        foreach ([$h, $h + 1, $h + 2] as $hy) {
            $start = self::hijri($hy, 9, 1); $eid = self::hijri($hy, 10, 1);
            if ($start && (int) substr($start, 0, 4) === $year) $out[] = [$start, $eid];
        }
        return $out;
    }

    private static function hijri(int $y, int $m, int $d): ?string
    {
        if (class_exists('IntlCalendar')) {
            $cal = IntlCalendar::createInstance('UTC', 'en_US@calendar=islamic-umalqura');
            $cal->clear(); $cal->set($y, $m - 1, $d, 12, 0);
            return gmdate('Y-m-d', (int) ($cal->getTime() / 1000));
        }
        // Arithmetic Islamic calendar (no intl extension): within a day or two.
        $jd = $d + (int) ceil(29.5 * ($m - 1)) + ($y - 1) * 354 + intdiv(3 + 11 * $y, 30) + 1948439 - 1;
        [$gm, $gd, $gy] = array_map('intval', explode('/', jdtogregorian($jd)));
        return sprintf('%04d-%02d-%02d', $gy, $gm, $gd);
    }

    /** The season running on a date (ignoring admin settings), with its window. */
    public static function on(string $date): ?array
    {
        $priority = array_flip(['eid', 'ramadan', 'easter', 'christmas', 'newyear', 'independence']);
        $hits = array_filter(self::windows((int) substr($date, 0, 4)), fn($w) => $date >= $w[1] && $date <= $w[2]);
        usort($hits, fn($a, $b) => $priority[$a[0]] <=> $priority[$b[0]]);
        return $hits ? ['key' => $hits[0][0], 'from' => $hits[0][1], 'until' => $hits[0][2]] : null;
    }

    /** What the shop shows right now. */
    public static function current(?string $date = null): ?array
    {
        $date ??= date('Y-m-d');
        $s = self::settings();
        if ($s['mode'] === 'off') return null;
        if ($s['mode'] === 'force' && $s['force']) return self::present($s['force'], null);
        $on = self::on($date);
        if (!$on || in_array($on['key'], $s['disabled'], true)) return null;
        return self::present($on['key'], $on['until']);
    }

    public static function present(string $key, ?string $until): array
    {
        return ['key' => $key, 'until' => $until] + self::LIST[$key];
    }

    /** Upcoming dates for the admin page: next window of each season from today. */
    public static function calendar(): array
    {
        $today = date('Y-m-d');
        $next = [];
        foreach (self::windows((int) date('Y')) as [$k, $from, $until]) {
            if ($until < $today) continue;
            if (!isset($next[$k]) || $from < $next[$k]['from']) $next[$k] = ['from' => $from, 'until' => $until];
        }
        return array_map(fn($k) => ['key' => $k, 'name' => self::LIST[$k]['name'], 'greeting' => self::LIST[$k]['greeting']]
            + ($next[$k] ?? ['from' => null, 'until' => null]) + ['running' => isset($next[$k]) && $next[$k]['from'] <= $today],
            array_keys(self::LIST));
    }
}
