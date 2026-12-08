<?php
declare(strict_types=1);

/** Admin: staff accounts and their jobs, riders, the audit log, and messages to customers. */
final class StaffController
{
    /* ---------- staff ---------- */

    public static function staff(): array
    {
        Auth::requirePerm('staff');
        $rows = all("SELECT id, name, phone, email, role, created_at FROM users WHERE role <> 'customer' ORDER BY role, name");
        return ['staff' => $rows, 'roles' => Auth::ROLES];
    }

    /** Add someone (or change their job). They set their own password from the SMS / email link. */
    public static function saveStaff(): array
    {
        $admin = Auth::requirePerm('staff');
        $d = validate(['name' => 'required,min:2,max:120', 'phone' => 'required,phone', 'email' => 'email,max:191', 'role' => 'required,in:' . implode('|', array_keys(Auth::ROLES))]);
        $phone = normalize_phone($d['phone']);
        $email = isset($d['email']) ? strtolower($d['email']) : null;
        $u = one('SELECT * FROM users WHERE phone = ?', [$phone]);
        if (!$email && !($u['email'] ?? null) && !Notify::smsOn()) abort(422, 'Add their email: the link to set their password is sent there.', ['email' => 'Required']);
        if ($u && (int) $u['id'] === (int) $admin['id']) abort(422, 'You can’t change your own job. Ask another admin.');
        if ($email && one('SELECT id FROM users WHERE email = ? AND phone <> ?', [$email, $phone])) abort(422, 'That email belongs to another account.', ['email' => 'In use']);
        if ($u) {
            update('users', ['role' => $d['role']] + ($u['email'] ? [] : ['email' => $email]), 'id = :id', ['id' => $u['id']]);
            q('DELETE FROM tokens WHERE user_id = ?', [$u['id']]); // new job, fresh sign-in
            $id = (int) $u['id'];
        } else {
            $id = insert('users', ['name' => $d['name'], 'phone' => $phone, 'email' => $email, 'role' => $d['role'],
                'password_hash' => password_hash(bin2hex(random_bytes(24)), PASSWORD_DEFAULT), 'created_at' => now()]);
        }
        $job = Auth::ROLES[$d['role']];
        $to = $email ?: ($u['email'] ?? null);
        Notify::sms($phone, "Foodstuff: you've been added to the team as $job. Set your password at " . Emails::site('/forgot-password') . ' (use this phone number), then sign in.');
        if ($to) Notify::email($to, Emails::invite($d['name'], $job, $d['role'] === 'rider'));
        Privacy::audit($admin, 'staff_role', "user #$id {$d['name']}", $d['role']);
        return self::staff();
    }

    public static function removeStaff(string $id): array
    {
        $admin = Auth::requirePerm('staff');
        $u = one('SELECT * FROM users WHERE id = ?', [(int) $id]) ?? abort(404, 'Not found.');
        if ((int) $u['id'] === (int) $admin['id']) abort(422, 'You can’t remove yourself.');
        if ($u['role'] === 'admin' && (int) one("SELECT COUNT(*) c FROM users WHERE role = 'admin'")['c'] <= 1) abort(422, 'Keep at least one admin.');
        update('users', ['role' => 'customer'], 'id = :id', ['id' => $u['id']]);
        q('DELETE FROM tokens WHERE user_id = ?', [$u['id']]);       // signed out everywhere, at once
        q('UPDATE riders SET user_id = NULL, active = 0 WHERE user_id = ?', [$u['id']]);
        Privacy::audit($admin, 'staff_removed', "user #{$u['id']} {$u['name']}", $u['role']);
        return self::staff();
    }

    /* ---------- riders ---------- */

    public static function saveRider(?string $id = null): array
    {
        $staff = Auth::requirePerm('riders.manage');
        $d = validate(['name' => 'required,min:2,max:120', 'phone' => 'required,phone', 'email' => 'email,max:191', 'whatsapp' => 'max:20', 'bike_plate' => 'required,max:40', 'city' => 'required,max:80']);
        $phone = normalize_phone($d['phone']);
        $email = isset($d['email']) ? strtolower($d['email']) : null;
        $wa = trim((string) ($d['whatsapp'] ?? '')) !== '' ? normalize_phone($d['whatsapp']) : $phone;
        // The rider's sign-in for the rider app.
        $u = one('SELECT * FROM users WHERE phone = ?', [$phone]);
        if ($u && !in_array($u['role'], ['customer', 'rider'], true)) abort(422, 'That phone number belongs to a staff account.');
        if ($email && one('SELECT id FROM users WHERE email = ? AND phone <> ?', [$email, $phone])) abort(422, 'That email belongs to another account.', ['email' => 'In use']);
        if (!$u && !$email && !Notify::smsOn()) abort(422, 'Add the rider’s email: their sign-in link and new deliveries are sent there.', ['email' => 'Required']);
        if (!$u) {
            $uid = insert('users', ['name' => $d['name'], 'phone' => $phone, 'email' => $email, 'role' => 'rider', 'whatsapp' => $wa,
                'password_hash' => password_hash(bin2hex(random_bytes(24)), PASSWORD_DEFAULT), 'created_at' => now()]);
            Notify::sms($phone, "Foodstuff: you're set up as a rider. Set your password at " . Emails::site('/forgot-password') . ' with this phone number, then open ' . Emails::site('/rider'));
            if ($email) Notify::email($email, Emails::invite($d['name'], 'a rider', true));
        } else {
            $uid = (int) $u['id'];
            update('users', ['role' => 'rider'] + ($email && !$u['email'] ? ['email' => $email] : []), 'id = :id', ['id' => $uid]);
            if ($u['role'] !== 'rider' && ($email ?: $u['email'])) Notify::email($email ?: $u['email'], Emails::invite($d['name'], 'a rider', true));
        }
        $data = ['name' => $d['name'], 'phone' => $phone, 'whatsapp' => $wa, 'bike_plate' => strtoupper($d['bike_plate']), 'city' => $d['city'], 'user_id' => $uid];
        if ($id) { one('SELECT id FROM riders WHERE id = ?', [(int) $id]) ?? abort(404, 'Rider not found.'); update('riders', $data + ['active' => input('active', true) ? 1 : 0], 'id = :id', ['id' => (int) $id]); }
        else insert('riders', $data + ['active' => 1]);
        Privacy::audit($staff, $id ? 'rider_updated' : 'rider_added', $d['name'], $d['bike_plate']);
        return AdminController::riders();
    }

    /* ---------- audit log ---------- */

    public static function audit(): array
    {
        Auth::requirePerm('audit');
        return ['entries' => all('SELECT a.*, u.name staff_name, u.role staff_role FROM audit_log a JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 300')];
    }

    /* ---------- messages to customers ---------- */

    private static function audienceSql(array $states): array
    {
        $states = array_values(array_filter($states, [Locations::class, 'isState']));
        $in = $states ? ' AND state IN (' . implode(',', array_fill(0, count($states), '?')) . ')' : '';
        return [$states, $in];
    }

    /** How many people each channel would reach. */
    public static function reach(array $states = []): array
    {
        [$states, $in] = self::audienceSql($states);
        $customers = "role = 'customer' AND phone NOT LIKE 'deleted-%'$in";
        return [
            'inapp' => (int) one("SELECT COUNT(*) c FROM users WHERE $customers", $states)['c'],
            'email' => count(Subs::marketingEmails($states)),
            'push' => (int) one("SELECT COUNT(*) c FROM push_subscriptions p JOIN users u ON u.id = p.user_id WHERE p.marketing = 1 AND u.$customers", $states)['c'],
            'sms' => (int) one("SELECT COUNT(*) c FROM users WHERE marketing_sms = 1 AND $customers", $states)['c'],
        ];
    }

    public static function broadcasts(): array
    {
        Auth::requirePerm('broadcast');
        $list = all('SELECT b.*, u.name author FROM broadcasts b LEFT JOIN users u ON u.id = b.created_by ORDER BY b.id DESC LIMIT 50');
        foreach ($list as &$b) {
            $b['counts'] = json_decode((string) $b['counts'], true) ?: [];
            $b['progress'] = array_column(all('SELECT channel, status, COUNT(*) c FROM outbox WHERE broadcast_id = ? GROUP BY channel, status', [$b['id']]), null);
        }
        $states = array_values(array_filter((array) input('states', []), 'is_string'));
        return ['broadcasts' => $list, 'reach' => self::reach($states), 'queue' => self::queueStats(),
            'mail_ready' => env('MAIL_DRIVER', 'log') === 'smtp', 'sms_ready' => Notify::smsOn() && (bool) env('TERMII_API_KEY'), 'sms_on' => Notify::smsOn()];
    }

    public static function queueStats(): array
    {
        $out = ['queued' => 0, 'sent' => 0, 'failed' => 0];
        foreach (all("SELECT status, COUNT(*) c FROM outbox WHERE created_at >= ? GROUP BY status", [date('Y-m-d H:i:s', time() - 7 * 86400)]) as $r) $out[$r['status']] = (int) $r['c'];
        return $out;
    }

    /** Send a message to customers. ?test=1 sends it to you only. */
    public static function sendBroadcast(): array
    {
        $admin = Auth::requirePerm('broadcast');
        $d = validate(['title' => 'required,min:3,max:120', 'body' => 'required,min:5,max:2000', 'link' => 'max:255']);
        $link = trim((string) ($d['link'] ?? '')) ?: null;
        if ($link && !Notify::safeLink($link)) abort(422, 'The link must start with / (a page on Foodstuff) or https://.', ['link' => 'Invalid link']);
        $channels = array_values(array_intersect(['inapp', 'email', 'push', 'sms'], (array) input('channels', [])));
        if (!Notify::smsOn()) $channels = array_values(array_diff($channels, ['sms']));
        if (!$channels) abort(422, 'Choose at least one way to send it.', ['channels' => 'Required']);
        [$states, $in] = self::audienceSql((array) input('states', []));
        $short = mb_substr(preg_replace('/\s+/', ' ', $d['body']), 0, 180);

        if (input('test')) {
            if (in_array('inapp', $channels, true) || in_array('push', $channels, true)) Notify::user((int) $admin['id'], 'offer', '[Test] ' . $d['title'], $short, $link);
            if (in_array('email', $channels, true) && $admin['email']) Notify::email($admin['email'], Emails::broadcast('[Test] ' . $d['title'], $d['body'], $link, $admin['email']));
            if (in_array('sms', $channels, true)) Notify::sms($admin['phone'], "Foodstuff: {$d['title']}. $short");
            return ['ok' => true, 'test' => true];
        }
        rate_limit('broadcast:' . $admin['id'], 10, 3600, 'That’s a lot of messages in one hour. Please wait a little.');

        $id = insert('broadcasts', ['title' => $d['title'], 'body' => $d['body'], 'link' => $link, 'channels' => implode(',', $channels),
            'audience' => json_encode(['states' => $states]), 'status' => 'sending', 'created_by' => $admin['id'], 'created_at' => now()]);
        $counts = tx(fn() => self::fanOut($id, $d['title'], $d['body'], $link, $channels, $states, $in));
        update('broadcasts', ['counts' => json_encode($counts), 'status' => 'sent'], 'id = :id', ['id' => $id]);
        Privacy::audit($admin, 'broadcast', "#$id {$d['title']}", json_encode($counts));
        return ['ok' => true, 'id' => $id, 'counts' => $counts];
    }

    /** Queue one message per person per channel (the worker sends them, a few hundred a minute). */
    public static function fanOut(int $id, string $title, string $body, ?string $link, array $channels, array $states, string $in): array
    {
        $counts = array_fill_keys($channels, 0);
        $short = mb_substr(preg_replace('/\s+/', ' ', $body), 0, 180);
        $customers = all("SELECT id, phone, email FROM users WHERE role = 'customer' AND phone NOT LIKE 'deleted-%'$in", $states);
        if (in_array('inapp', $channels, true)) {
            foreach ($customers as $c) insert('notifications', ['user_id' => $c['id'], 'kind' => 'offer', 'title' => $title, 'body' => $short, 'link' => $link, 'created_at' => now()]);
            $counts['inapp'] = count($customers);
        }
        if (in_array('push', $channels, true)) {
            foreach (all("SELECT p.id, p.user_id FROM push_subscriptions p JOIN users u ON u.id = p.user_id WHERE p.marketing = 1 AND u.role = 'customer'$in", $states) as $p) {
                Outbox::queue('push', (string) $p['id'], Notify::pushBody($title, $short, $link), ['user_id' => $p['user_id'], 'broadcast_id' => $id]);
                $counts['push']++;
            }
        }
        if (in_array('email', $channels, true)) {
            foreach (Subs::marketingEmails($states) as $e) {
                Outbox::queue('email', $e, Emails::broadcast($title, $body, $link, $e), ['broadcast_id' => $id]);
                $counts['email']++;
            }
        }
        if (in_array('sms', $channels, true)) {
            foreach (all("SELECT phone FROM users WHERE marketing_sms = 1 AND role = 'customer' AND phone NOT LIKE 'deleted-%'$in", $states) as $c) {
                Outbox::queue('sms', $c['phone'], ['text' => mb_substr("Foodstuff: $title. $short", 0, 300) . ' Reply STOP to opt out.'], ['broadcast_id' => $id]);
                $counts['sms']++;
            }
        }
        return $counts;
    }

    /** Send queued messages now (the admin's "Send now" button; cron does this every minute anyway). */
    public static function runQueue(): array
    {
        Auth::requirePerm('broadcast');
        return Outbox::run(100, 20.0) + ['queue' => self::queueStats()];
    }
}
