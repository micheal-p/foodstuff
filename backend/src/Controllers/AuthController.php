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
        // Slow down password guessing: wrong passwords are counted per device and per account.
        $keys = ['login-fail:' . client_ip() => 30, self::failKey($user, $id) => 8];
        foreach ($keys as $k => $max) {
            $row = one('SELECT hits, reset_at FROM rate_limits WHERE k = ?', [substr($k, 0, 120)]);
            if ($row && (int) $row['reset_at'] >= time() && (int) $row['hits'] >= $max) abort(429, 'Too many wrong passwords. Wait 15 minutes, or reset your password.');
        }
        if (!$user || !password_verify($d['password'], $user['password_hash'])) {
            foreach (array_keys($keys) as $k) rate_limit($k, PHP_INT_MAX, 900); // just counts
            usleep(300000);
            abort(422, 'Phone/email or password is not correct.');
        }
        return ['token' => Auth::issueToken((int) $user['id']), 'user' => Auth::publicUser($user)];
    }

    private static function failKey(?array $user, string $identifier): string
    {
        return substr('login-fail:' . ($user ? 'u' . $user['id'] : strtolower($identifier)), 0, 120);
    }

    /**
     * Continue with Google. A customer whose Google account is connected is signed in (connect it while signed in).
     * New customers get a signup_token and give their phone number next: riders and OTPs need it.
     */
    public static function google(): array
    {
        rate_limit('google:' . client_ip(), 30, 600);
        $credential = (string) input('credential', '');
        if ($credential === '' || strlen($credential) > 4096) abort(422, 'Google sign-in failed. Please try again.');
        $g = Google::verify($credential);

        $user = one('SELECT * FROM users WHERE google_id = ?', [$g['sub']]);
        $me = Auth::user();
        if ($me && $user) {
            if ((int) $user['id'] !== (int) $me['id']) abort(409, 'That Google account is already connected to another Foodstuff account.');
            return ['linked' => true, 'user' => Auth::publicUser($me)];
        }
        if (!$user && $me) {
            // Signed in already (e.g. from Account): connect this Google account to them.
            if ($me['google_id']) abort(409, 'Your account is already connected to a Google account.');
            update('users', ['google_id' => $g['sub']], 'id = :id', ['id' => $me['id']]);
            return ['linked' => true, 'user' => Auth::publicUser(one('SELECT * FROM users WHERE id = ?', [$me['id']]))];
        }
        if (!$user && one('SELECT id FROM users WHERE email = ?', [$g['email']])) {
            // We never checked that the email on the old account really is theirs, so don't join them blindly
            // (someone could have signed up with another person's email). One password sign-in proves it.
            abort(409, 'You already have an account with this email. Sign in with your phone and password, then connect Google in My account.', ['code' => 'link_required']);
        }
        if ($user) {
            log_line('auth', "google sign-in user={$user['id']}");
            return ['token' => Auth::issueToken((int) $user['id']), 'user' => Auth::publicUser($user)];
        }
        return ['needs_phone' => true, 'signup_token' => Google::signupToken($g), 'name' => $g['name'], 'email' => $g['email']];
    }

    /** New customer from Google: add their phone, then verify it with the usual SMS code. */
    public static function googleComplete(): array
    {
        rate_limit('google:' . client_ip(), 30, 600);
        $d = validate(['signup_token' => 'required', 'phone' => 'required,phone', 'state' => 'max:40']);
        if (!input('accept_terms')) abort(422, 'Please accept the Terms & Conditions.', ['accept_terms' => 'Required']);
        $g = Google::readSignupToken($d['signup_token']);
        if (!empty($d['state']) && !Locations::isState($d['state'])) abort(422, 'Choose a valid state.', ['state' => 'Invalid']);
        $phone = normalize_phone($d['phone']);
        if (one('SELECT id FROM users WHERE phone = ?', [$phone])) {
            abort(422, 'This phone number already has an account. Sign in with your phone and password instead.', ['phone' => 'Already registered']);
        }
        if (one('SELECT id FROM users WHERE google_id = ? OR email = ?', [$g['sub'], $g['email']])) abort(409, 'You already have an account. Continue with Google again to sign in.');

        $id = insert('users', [
            'name' => mb_substr($g['name'], 0, 120), 'phone' => $phone, 'email' => $g['email'], 'google_id' => $g['sub'],
            // No password yet: they sign in with Google, or set one any time with "Forgot password".
            'password_hash' => password_hash(bin2hex(random_bytes(24)), PASSWORD_DEFAULT),
            'state' => $d['state'] ?? null, 'created_at' => now(),
        ]);
        $user = one('SELECT * FROM users WHERE id = ?', [$id]);
        Notify::user($id, 'offer', 'Welcome to Foodstuff!', 'Use code WELCOME0 for free delivery on your first order.', '/');
        $devOtp = Auth::sendOtp($user);
        return ['token' => Auth::issueToken($id), 'user' => Auth::publicUser($user), 'dev_otp' => $devOtp];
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
        q('DELETE FROM rate_limits WHERE k = ?', [self::failKey($user, '')]); // new password: let them straight in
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
