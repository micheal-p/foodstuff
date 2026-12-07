<?php
declare(strict_types=1);

/**
 * "Continue with Google". The browser gets a signed ID token from Google; we check it here:
 * Google's signature (RS256, keys from Google, cached), that it was made for OUR client id,
 * that it hasn't expired and that Google has verified the email.
 * Setup: GOOGLE_CLIENT_ID in backend/.env and VITE_GOOGLE_CLIENT_ID in frontend/.env (see README).
 */
final class Google
{
    private const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

    public static function clientId(): string
    {
        return trim((string) env('GOOGLE_CLIENT_ID', ''));
    }

    /** @return array{sub:string, email:string, name:string, picture:?string} the verified Google account */
    public static function verify(string $jwt): array
    {
        if (!self::clientId()) abort(503, 'Google sign-in isn’t set up yet. Use your phone or email.');
        $parts = explode('.', $jwt);
        if (count($parts) !== 3) abort(422, 'Google sign-in failed. Please try again.');
        [$h, $p, $s] = $parts;
        $header = json_decode(self::b64($h), true);
        $claims = json_decode(self::b64($p), true);
        if (!is_array($header) || !is_array($claims) || ($header['alg'] ?? '') !== 'RS256' || empty($header['kid'])) abort(422, 'Google sign-in failed. Please try again.');

        $pem = self::certs()[$header['kid']] ?? self::certs(true)[$header['kid']] ?? null; // refetch once: Google rotates keys
        if (!$pem || openssl_verify("$h.$p", self::b64($s), $pem, OPENSSL_ALGO_SHA256) !== 1) {
            log_line('auth', 'google: bad signature');
            abort(422, 'Google sign-in failed. Please try again.');
        }
        $now = time();
        $emailOk = ($claims['email_verified'] ?? false) === true || ($claims['email_verified'] ?? '') === 'true';
        $ok = in_array($claims['iss'] ?? '', self::ISSUERS, true)
            && ($claims['aud'] ?? '') === self::clientId()
            && (int) ($claims['exp'] ?? 0) > $now - 60          // a minute's grace for clock drift
            && (int) ($claims['iat'] ?? $now) <= $now + 300
            && !empty($claims['sub']) && !empty($claims['email']) && $emailOk;
        if (!$ok) {
            log_line('auth', 'google: rejected token for aud=' . ($claims['aud'] ?? '?'));
            abort(422, 'Google sign-in failed. Please try again.');
        }
        return ['sub' => (string) $claims['sub'], 'email' => strtolower((string) $claims['email']),
            'name' => trim((string) ($claims['name'] ?? '')) ?: strstr((string) $claims['email'], '@', true), 'picture' => $claims['picture'] ?? null];
    }

    /** Google's public keys (kid → PEM), cached for as long as Google says. */
    private static function certs(bool $refresh = false): array
    {
        $file = BASE_PATH . '/storage/google-certs.json';
        if (!$refresh && is_file($file)) {
            $c = json_decode((string) file_get_contents($file), true);
            if (is_array($c) && ($c['expires'] ?? 0) > time()) return $c['keys'];
        }
        $ch = curl_init(env('GOOGLE_CERTS_URL', 'https://www.googleapis.com/oauth2/v1/certs'));
        $maxAge = 3600;
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_HEADERFUNCTION => function ($ch, $line) use (&$maxAge) {
                if (preg_match('/^cache-control:.*max-age=(\d+)/i', $line, $m)) $maxAge = max(300, min(86400, (int) $m[1]));
                return strlen($line);
            }]);
        $raw = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $keys = $status === 200 ? json_decode((string) $raw, true) : null;
        if (!is_array($keys) || !$keys) {
            log_line('auth', "google: could not load keys ($status)");
            abort(503, 'Google sign-in is busy right now. Try again, or use your phone or email.');
        }
        @file_put_contents($file, json_encode(['expires' => time() + $maxAge, 'keys' => $keys]), LOCK_EX);
        return $keys;
    }

    private static function b64(string $s): string
    {
        return (string) base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4));
    }

    /* ---------- a new customer: Google gives name + email, we still need their phone (riders call it) ---------- */

    /** A short-lived signed note of the verified Google account, so the phone step can't be faked. */
    public static function signupToken(array $g): string
    {
        $body = rtrim(strtr(base64_encode(json_encode(['sub' => $g['sub'], 'email' => $g['email'], 'name' => $g['name'], 'exp' => time() + 900])), '+/', '-_'), '=');
        return $body . '.' . hash_hmac('sha256', $body, app_key());
    }

    public static function readSignupToken(string $t): array
    {
        [$body, $sig] = array_pad(explode('.', $t, 2), 2, '');
        if (!$body || !hash_equals(hash_hmac('sha256', $body, app_key()), $sig)) abort(422, 'Your Google sign-in has expired. Please try again.');
        $g = json_decode(self::b64($body), true);
        if (!is_array($g) || ($g['exp'] ?? 0) < time()) abort(422, 'Your Google sign-in has expired. Please try again.');
        return $g;
    }
}
