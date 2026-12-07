<?php
declare(strict_types=1);

final class AuthController
{
    public static function register(): array
    {
        $d = validate([
            'name' => 'required,min:2,max:120',
            'phone' => 'required,phone',
            'email' => 'email,max:191',
            'password' => 'required,min:8,max:200',
            'city' => 'max:120',
            'state' => 'max:40',
        ]);
        if (!empty($d['state']) && !Locations::isState($d['state'])) abort(422, 'Choose a valid state.', ['state' => 'Invalid']);
        if (!input('accept_terms')) abort(422, 'Please accept the Terms & Conditions.', ['accept_terms' => 'Required']);
        $phone = normalize_phone($d['phone']);
        if (one('SELECT id FROM users WHERE phone = ?', [$phone])) abort(422, 'This phone number already has an account. Sign in instead.', ['phone' => 'Already registered']);
        $email = isset($d['email']) ? strtolower($d['email']) : null;
        if ($email && one('SELECT id FROM users WHERE email = ?', [$email])) abort(422, 'This email already has an account.', ['email' => 'Already registered']);

        $id = insert('users', [
            'name' => $d['name'], 'phone' => $phone, 'email' => $email,
            'password_hash' => password_hash($d['password'], PASSWORD_DEFAULT),
            'city' => $d['city'] ?? null, 'state' => $d['state'] ?? null, 'created_at' => now(),
        ]);
        $user = one('SELECT * FROM users WHERE id = ?', [$id]);
        Notify::user($id, 'offer', 'Welcome to Foodstuff!', 'Use code WELCOME0 for free delivery on your first order.', '/');
        $devOtp = Auth::sendOtp($user);
        return ['token' => Auth::issueToken($id), 'user' => Auth::publicUser($user), 'dev_otp' => $devOtp];
    }

    public static function login(): array
    {
        $d = validate(['identifier' => 'required', 'password' => 'required']);
        $id = trim($d['identifier']);
        $user = str_contains($id, '@')
            ? one('SELECT * FROM users WHERE email = ?', [strtolower($id)])
            : one('SELECT * FROM users WHERE phone = ?', [normalize_phone($id)]);
        if (!$user || !password_verify($d['password'], $user['password_hash'])) {
            usleep(300000);
            abort(422, 'Phone/email or password is not correct.');
        }
        return ['token' => Auth::issueToken((int) $user['id']), 'user' => Auth::publicUser($user)];
    }

    public static function me(): array
    {
        return ['user' => Auth::publicUser(Auth::require())];
    }

    public static function logout(): array
    {
        Auth::logout();
        return ['ok' => true];
    }

    public static function sendOtp(): array
    {
        $u = Auth::require();
        if ($u['phone_verified_at']) return ['ok' => true, 'already_verified' => true];
        return ['ok' => true, 'dev_otp' => Auth::sendOtp($u)];
    }

    public static function verifyOtp(): array
    {
        $u = Auth::require();
        $d = validate(['code' => 'required,min:6,max:6']);
        Auth::verifyOtp($u, $d['code']);
        return ['user' => Auth::publicUser(one('SELECT * FROM users WHERE id = ?', [$u['id']]))];
    }

    public static function forgot(): array
    {
        $d = validate(['phone' => 'required,phone']);
        $user = one('SELECT * FROM users WHERE phone = ?', [normalize_phone($d['phone'])]);
        $dev = $user ? Auth::sendOtp($user) : null;
        // Same answer whether or not the account exists.
        return ['ok' => true, 'message' => 'If this number has an account, we sent a reset code.', 'dev_otp' => $dev];
    }

    public static function reset(): array
    {
        $d = validate(['phone' => 'required,phone', 'code' => 'required,min:6,max:6', 'password' => 'required,min:8,max:200']);
        $user = one('SELECT * FROM users WHERE phone = ?', [normalize_phone($d['phone'])]) ?? abort(422, 'That code is not correct.');
        Auth::verifyOtp($user, $d['code']);
        update('users', ['password_hash' => password_hash($d['password'], PASSWORD_DEFAULT)], 'id = :id', ['id' => $user['id']]);
        q('DELETE FROM tokens WHERE user_id = ?', [$user['id']]);
        return ['token' => Auth::issueToken((int) $user['id']), 'user' => Auth::publicUser(one('SELECT * FROM users WHERE id = ?', [$user['id']]))];
    }

    public static function deleteAccount(): array
    {
        $u = Auth::require();
        $d = validate(['password' => 'required']);
        if (!password_verify($d['password'], $u['password_hash'])) abort(422, 'Password is not correct.');
        tx(function () use ($u) {
            // Orders are kept for accounting but personal details are removed.
            update('users', [
                'name' => 'Deleted user', 'phone' => 'deleted-' . $u['id'], 'email' => null,
                'password_hash' => password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT), 'city' => null,
            ], 'id = :id', ['id' => $u['id']]);
            foreach (['tokens', 'addresses', 'stars', 'notifications', 'restock_alerts', 'otp_codes'] as $t) q("DELETE FROM $t WHERE user_id = ?", [$u['id']]);
        });
        return ['ok' => true];
    }
}
