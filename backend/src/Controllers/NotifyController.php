<?php
declare(strict_types=1);

/** Phone notifications, newsletter subscribe / unsubscribe, and what each customer wants to hear about. */
final class NotifyController
{
    public static function pushKey(): array
    {
        return ['key' => WebPush::keys()['public']];
    }

    public static function pushSubscribe(): array
    {
        rate_limit('push:' . client_ip(), 30, 600);
        $sub = (array) input('subscription', []);
        $endpoint = (string) ($sub['endpoint'] ?? '');
        $p256 = (string) ($sub['keys']['p256dh'] ?? '');
        $auth = (string) ($sub['keys']['auth'] ?? '');
        // Only real push services, and keys of the right size.
        if (!preg_match('#^https://[a-z0-9.-]+(:\d+)?/#i', $endpoint) || strlen($endpoint) > 500
            || strlen(WebPush::unb64($p256)) !== 65 || strlen(WebPush::unb64($auth)) !== 16) abort(422, 'Notifications could not be turned on in this browser.');
        $u = Auth::user();
        $row = one('SELECT id FROM push_subscriptions WHERE endpoint = ?', [$endpoint]);
        $data = ['user_id' => $u['id'] ?? null, 'p256dh' => $p256, 'auth' => $auth, 'marketing' => input('marketing', true) ? 1 : 0];
        if ($row) update('push_subscriptions', $data, 'id = :id', ['id' => $row['id']]);
        else insert('push_subscriptions', $data + ['endpoint' => $endpoint, 'created_at' => now()]);
        return ['ok' => true];
    }

    public static function pushUnsubscribe(): array
    {
        $endpoint = (string) input('endpoint', '');
        if ($endpoint !== '') q('DELETE FROM push_subscriptions WHERE endpoint = ?', [$endpoint]);
        return ['ok' => true];
    }

    /** What a signed-in customer gets (order updates are always on). */
    public static function preferences(): array
    {
        $u = Auth::require();
        if (strtoupper($_SERVER['REQUEST_METHOD']) === 'POST') {
            $email = input('marketing_email');
            $data = [];
            if ($email !== null) {
                if ($email && !$u['email']) abort(422, 'Add your email in Edit profile first.');
                $data['marketing_email'] = $email ? 1 : 0;
                if ($u['email']) {
                    if ($email) {
                        $row = one('SELECT id FROM subscribers WHERE email = ?', [strtolower($u['email'])]);
                        // Signed in = we know it's them, so no confirmation email is needed.
                        if ($row) update('subscribers', ['status' => 'subscribed', 'confirmed_at' => now(), 'unsubscribed_at' => null], 'id = :id', ['id' => $row['id']]);
                        else insert('subscribers', ['email' => strtolower($u['email']), 'status' => 'subscribed', 'source' => 'account', 'created_at' => now(), 'confirmed_at' => now()]);
                    } else Subs::unsubscribe($u['email']);
                }
            }
            if (input('marketing_sms') !== null) $data['marketing_sms'] = input('marketing_sms') && Notify::smsOn() ? 1 : 0;
            if ($data) update('users', $data, 'id = :id', ['id' => $u['id']]);
            if (($ep = (string) input('push_endpoint', '')) !== '' && input('push_marketing') !== null) {
                q('UPDATE push_subscriptions SET marketing = ? WHERE endpoint = ? AND user_id = ?', [input('push_marketing') ? 1 : 0, $ep, $u['id']]);
            }
            $u = one('SELECT * FROM users WHERE id = ?', [$u['id']]);
        }
        $ep = (string) input('push_endpoint', '');
        $dev = $ep !== '' ? one('SELECT marketing FROM push_subscriptions WHERE endpoint = ?', [$ep]) : null;
        return ['marketing_email' => (bool) $u['marketing_email'], 'marketing_sms' => (bool) $u['marketing_sms'], 'has_email' => (bool) $u['email'], 'sms_on' => Notify::smsOn(),
            'push_on_this_device' => (bool) $dev, 'push_marketing' => $dev ? (bool) $dev['marketing'] : true];
    }

    /** Newsletter sign-up from the footer (anyone). A confirmation email is sent first. */
    public static function subscribe(): array
    {
        rate_limit('subscribe:' . client_ip(), 5, 3600, 'Too many sign-ups from here. Try again later.');
        $d = validate(['email' => 'required,email,max:191']);
        $r = Subs::subscribe($d['email'], 'footer');
        return ['status' => $r];
    }

    public static function confirm(): array
    {
        $email = Subs::email((string) input('t', ''), 'confirm') ?? abort(422, 'This link is not valid. Subscribe again.');
        Subs::confirm($email);
        return ['ok' => true, 'email' => Privacy::email($email)];
    }

    /** GET: check the link (for the page). POST: unsubscribe (also the one-click button in Gmail / Yahoo). */
    public static function unsubscribe(): array
    {
        $email = Subs::email((string) input('t', '')) ?? abort(422, 'This unsubscribe link is not valid.');
        if (strtoupper($_SERVER['REQUEST_METHOD']) === 'POST') {
            if (input('resubscribe')) { Subs::confirm($email); return ['ok' => true, 'subscribed' => true, 'email' => Privacy::email($email)]; }
            Subs::unsubscribe($email);
            return ['ok' => true, 'subscribed' => false, 'email' => Privacy::email($email)];
        }
        $row = one('SELECT status FROM subscribers WHERE email = ?', [$email]);
        $user = one('SELECT marketing_email FROM users WHERE email = ?', [$email]);
        return ['email' => Privacy::email($email), 'subscribed' => ($row['status'] ?? '') === 'subscribed' || (bool) ($user['marketing_email'] ?? false)];
    }
}
