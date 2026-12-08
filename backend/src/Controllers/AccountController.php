<?php
declare(strict_types=1);

final class AccountController
{
    public static function updateProfile(): array
    {
        $u = Auth::require();
        $d = validate(['name' => 'required,min:2,max:120', 'email' => 'email,max:191', 'city' => 'max:120', 'state' => 'max:40']);
        if (!empty($d['state']) && !Locations::isState($d['state'])) abort(422, 'Choose a valid state.', ['state' => 'Invalid']);
        $email = isset($d['email']) ? strtolower($d['email']) : null;
        if ($email && one('SELECT id FROM users WHERE email = ? AND id <> ?', [$email, $u['id']])) abort(422, 'This email is used by another account.', ['email' => 'Taken']);
        $wa = trim((string) input('whatsapp', ''));
        if (input('whatsapp_same', false) || $wa === '') $wa = $u['phone'];
        elseif (!preg_match('/^\+?[0-9 ]{10,16}$/', $wa)) abort(422, 'Enter a valid WhatsApp number.', ['whatsapp' => 'Invalid number']);
        else $wa = normalize_phone($wa);
        // A new email address isn't confirmed for deals: they opt in again from Notifications.
        $marketing = $email === $u['email'] ? (int) $u['marketing_email'] : 0;
        update('users', ['name' => $d['name'], 'email' => $email, 'whatsapp' => $wa, 'marketing_email' => $marketing,
            'city' => $d['city'] ?? null, 'state' => $d['state'] ?? null], 'id = :id', ['id' => $u['id']]);
        return ['user' => Auth::publicUser(one('SELECT * FROM users WHERE id = ?', [$u['id']]))];
    }

    public static function summary(): array
    {
        $u = Auth::require();
        return [
            'user' => Auth::publicUser($u),
            'starred_count' => (int) one('SELECT COUNT(*) c FROM stars WHERE user_id = ?', [$u['id']])['c'],
            'orders_count' => (int) one('SELECT COUNT(*) c FROM orders WHERE user_id = ?', [$u['id']])['c'],
            'unread_notifications' => (int) one('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND read_at IS NULL', [$u['id']])['c'],
            'open_tickets' => (int) one("SELECT COUNT(*) c FROM tickets WHERE user_id = ? AND status <> 'resolved'", [$u['id']])['c'],
        ];
    }

    /* ---------- addresses ---------- */
    private static function addressRules(): array
    {
        return ['label' => 'max:40', 'recipient' => 'required,min:2,max:120', 'phone' => 'required,phone',
            'line' => 'required,min:4,max:255', 'area' => 'max:120', 'city' => 'required,max:80', 'state' => 'required,max:40', 'landmark' => 'max:255', 'instructions' => 'max:255'];
    }

    private static function validAddress(): array
    {
        $d = validate(self::addressRules());
        if (!Locations::served($d['state'])) abort(422, "We don't deliver to {$d['state']} yet.", ['state' => 'Not served yet']);
        $d = array_intersect_key($d, self::addressRules());
        [$d['lat'], $d['lng']] = Orders::pin(input('lat'), input('lng'));
        return $d;
    }

    public static function addresses(): array
    {
        $u = Auth::require();
        $list = all('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC', [$u['id']]);
        // Checkout opens on the address they used last time (else their default), so they never type it twice.
        $lastAddr = null;
        foreach (all('SELECT address_json FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 5', [$u['id']]) as $o) {
            $a = json_decode($o['address_json'], true);
            if (is_array($a) && empty($a['for_other'])) { $lastAddr = $a; break; }
        }
        $norm = fn($s) => strtolower(trim((string) $s));
        $lastId = null;
        if ($lastAddr) foreach ($list as $a) {
            if ($norm($a['line']) === $norm($lastAddr['line'] ?? '') && $norm($a['city']) === $norm($lastAddr['city'] ?? '') && $a['state'] === ($lastAddr['state'] ?? null)) { $lastId = (int) $a['id']; break; }
        }
        $keep = ['recipient', 'phone', 'line', 'area', 'city', 'state', 'landmark', 'instructions', 'lat', 'lng'];
        return ['addresses' => $list, 'last_used_id' => $lastId,
            'last_address' => $lastAddr && !$lastId ? array_intersect_key($lastAddr, array_flip($keep)) : null];
    }

    public static function storeAddress(): array
    {
        $u = Auth::require();
        $d = self::validAddress();
        $first = !one('SELECT id FROM addresses WHERE user_id = ?', [$u['id']]);
        $id = insert('addresses', $d + ['user_id' => $u['id'], 'label' => $d['label'] ?? 'Home', 'is_default' => $first || input('is_default') ? 1 : 0, 'created_at' => now()]);
        if (input('is_default')) q('UPDATE addresses SET is_default = 0 WHERE user_id = ? AND id <> ?', [$u['id'], $id]);
        return ['address' => one('SELECT * FROM addresses WHERE id = ?', [$id])];
    }

    public static function updateAddress(string $id): array
    {
        $u = Auth::require();
        one('SELECT id FROM addresses WHERE id = ? AND user_id = ?', [(int) $id, $u['id']]) ?? abort(404, 'Address not found.');
        $d = self::validAddress();
        update('addresses', $d, 'id = :id', ['id' => (int) $id]);
        if (input('is_default')) {
            q('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [$u['id']]);
            q('UPDATE addresses SET is_default = 1 WHERE id = ?', [(int) $id]);
        }
        return ['address' => one('SELECT * FROM addresses WHERE id = ?', [(int) $id])];
    }

    public static function deleteAddress(string $id): array
    {
        $u = Auth::require();
        q('DELETE FROM addresses WHERE id = ? AND user_id = ?', [(int) $id, $u['id']]);
        return ['ok' => true];
    }

    /* ---------- notifications ---------- */
    public static function notifications(): array
    {
        $u = Auth::require();
        $where = 'user_id = ?'; $params = [$u['id']];
        if ($kind = input('kind')) { $where .= ' AND kind = ?'; $params[] = $kind; }
        $rows = all("SELECT * FROM notifications WHERE $where ORDER BY id DESC LIMIT 60", $params);
        return ['notifications' => array_map(fn($n) => [
            'id' => (int) $n['id'], 'kind' => $n['kind'], 'title' => $n['title'], 'body' => $n['body'], 'link' => $n['link'],
            'image' => asset_url($n['image']), 'read' => (bool) $n['read_at'], 'created_at' => $n['created_at'],
        ], $rows)];
    }

    public static function readNotifications(): array
    {
        $u = Auth::require();
        q('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [now(), $u['id']]);
        return ['ok' => true];
    }

    /* ---------- wallet ---------- */
    public static function wallet(): array
    {
        $u = Auth::require();
        return ['balance' => (int) $u['wallet_balance'], 'points' => (int) $u['points'],
            'transactions' => all('SELECT amount, reason, created_at FROM wallet_transactions WHERE user_id = ? ORDER BY id DESC LIMIT 50', [$u['id']])];
    }
}
