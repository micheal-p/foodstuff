<?php
declare(strict_types=1);

/**
 * Business settings the owner changes in Admin → Settings, with no server access.
 * A value saved here wins; otherwise the server's .env; otherwise the default below.
 */
final class Settings
{
    /** key => [label, help, default, kind, min, max] */
    public const DEFS = [
        'SERVICE_FEE' => ['Service fee (₦)', 'Added to every order. 0 = no service fee.', '0', 'int', 0, 20000],
        'DELIVERY_FEE_FLOOR' => ['Lowest delivery fee (₦)', 'Delivery never costs less than this. 0 = no minimum.', '1500', 'int', 0, 50000],
        'DELIVERY_FEE_CAP' => ['Highest delivery fee (₦)', 'Delivery never costs more than this. 0 = no maximum.', '2500', 'int', 0, 100000],
        'SAME_DAY_CUTOFF' => ['Same-day cut-off (hour, 24h clock)', 'Orders before this hour (Lagos time) can come the same day. 14 = 2pm.', '14', 'int', 6, 22],
        'MARKETS' => ['Markets customers buy from', 'Shown after a customer picks their location, in this order. Separate with commas. A store belongs to a market when its market name contains it.', 'Oyingbo Market, Mile 12 Market, Iyana Oba Market, Otto Market', 'list', 1, 20],
        'WHATSAPP_NUMBER' => ['Business WhatsApp number', 'Used by the WhatsApp and Bulk buttons on product pages.', '09137976895', 'phone', 0, 0],
    ];

    private static ?array $saved = null;

    private static function saved(): array
    {
        if (self::$saved === null) {
            try { self::$saved = array_column(all('SELECT k, v FROM settings WHERE k IN (' . implode(',', array_fill(0, count(self::DEFS), '?')) . ')', array_keys(self::DEFS)), 'v', 'k'); }
            catch (Throwable) { self::$saved = []; } // table not created yet (before the first migrate)
        }
        return self::$saved;
    }

    public static function get(string $key): string
    {
        $saved = self::saved();
        if (array_key_exists($key, $saved)) return (string) $saved[$key];
        return (string) env($key, self::DEFS[$key][2] ?? '');
    }

    public static function int(string $key): int { return (int) self::get($key); }

    public static function all(): array
    {
        $out = [];
        foreach (self::DEFS as $k => [$label, $help, , $kind, $min, $max]) {
            $out[] = ['key' => $k, 'label' => $label, 'help' => $help, 'kind' => $kind, 'min' => $min, 'max' => $max, 'value' => self::get($k)];
        }
        return $out;
    }

    /** @return array<string,string> what changed, old → new */
    public static function save(array $values): array
    {
        $errors = []; $clean = [];
        foreach ($values as $k => $v) {
            if (!isset(self::DEFS[$k])) continue;
            [$label, , , $kind, $min, $max] = self::DEFS[$k];
            $v = trim((string) $v);
            if ($kind === 'int') {
                if (!preg_match('/^\d+$/', str_replace([',', '₦', ' '], '', $v))) { $errors[$k] = 'Enter a whole number.'; continue; }
                $n = (int) str_replace([',', '₦', ' '], '', $v);
                if ($n < $min || $n > $max) { $errors[$k] = "Between $min and $max."; continue; }
                $v = (string) $n;
            } elseif ($kind === 'list') {
                $items = [];
                foreach (explode(',', $v) as $x) { $x = trim(preg_replace('/\s+/', ' ', $x)); if ($x !== '' && !in_array(mb_strtolower($x), array_map('mb_strtolower', $items), true)) $items[] = mb_substr($x, 0, 40); }
                if (count($items) < $min || count($items) > $max) { $errors[$k] = "Between $min and $max, separated by commas."; continue; }
                $v = implode(', ', $items);
            } elseif ($kind === 'phone') {
                $d = preg_replace('/\D/', '', $v);
                if ($d !== '' && (strlen($d) < 10 || strlen($d) > 14)) { $errors[$k] = 'Enter a full phone number, e.g. 0913 797 6895.'; continue; }
                $v = $d;
            }
            $clean[$k] = $v;
        }
        $floor = (int) ($clean['DELIVERY_FEE_FLOOR'] ?? self::get('DELIVERY_FEE_FLOOR'));
        $cap = (int) ($clean['DELIVERY_FEE_CAP'] ?? self::get('DELIVERY_FEE_CAP'));
        if ($floor > 0 && $cap > 0 && $floor > $cap) $errors['DELIVERY_FEE_CAP'] = 'Must be at least the lowest delivery fee.';
        if ($errors) abort(422, 'Please check the highlighted settings.', $errors);
        $changed = [];
        foreach ($clean as $k => $v) {
            $old = self::get($k);
            if ($old === $v) continue;
            q('DELETE FROM settings WHERE k = ?', [$k]);
            insert('settings', ['k' => $k, 'v' => $v]);
            $changed[$k] = "$old → $v";
        }
        self::$saved = null;
        return $changed;
    }
}
