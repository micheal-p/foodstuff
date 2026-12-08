<?php
declare(strict_types=1);

/**
 * Phone / browser notifications (Web Push, free: Chrome, Android, Edge, Firefox, and iPhone once the site
 * is added to the Home Screen). Implements VAPID (RFC 8292) and message encryption (RFC 8291, aes128gcm)
 * with PHP's own OpenSSL, no outside library.
 * Keys: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY in .env, else made once and kept in storage/vapid.json.
 */
final class WebPush
{
    private const SPKI_P256 = '3059301306072a8648ce3d020106082a8648ce3d030107034200';

    /** @return array{public:string, pem:string} public key (base64url, for the browser) and private key PEM */
    public static function keys(): array
    {
        static $k = null;
        if ($k) return $k;
        if (env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY')) {
            return $k = ['public' => env('VAPID_PUBLIC_KEY'), 'pem' => str_replace('\n', "\n", env('VAPID_PRIVATE_KEY'))];
        }
        $file = BASE_PATH . '/storage/vapid.json';
        if (is_file($file) && ($j = json_decode((string) file_get_contents($file), true))) return $k = $j;
        $key = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
        openssl_pkey_export($key, $pem);
        $k = ['public' => self::b64(self::rawPublic($key)), 'pem' => $pem];
        file_put_contents($file, json_encode($k), LOCK_EX);
        @chmod($file, 0600);
        return $k;
    }

    /**
     * Send one notification. Returns 'sent', or 'gone' when the browser has unsubscribed (delete it).
     * @throws RuntimeException on a temporary failure (the outbox retries)
     */
    public static function send(array $sub, array $payload, int $ttl = 86400): string
    {
        $endpoint = (string) $sub['endpoint'];
        if (!preg_match('#^https://#', $endpoint) && !is_local()) return 'gone';
        $body = self::encrypt(json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), self::unb64($sub['p256dh']), self::unb64($sub['auth']));
        $u = parse_url($endpoint);
        $aud = $u['scheme'] . '://' . $u['host'] . (isset($u['port']) ? ':' . $u['port'] : '');
        $ch = curl_init($endpoint);
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => [
                'Content-Type: application/octet-stream', 'Content-Encoding: aes128gcm', "TTL: $ttl", 'Urgency: normal',
                'Authorization: vapid t=' . self::jwt($aud) . ', k=' . self::keys()['public'],
            ]]);
        $res = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($status >= 200 && $status < 300) return 'sent';
        if (in_array($status, [404, 410], true)) return 'gone';
        throw new RuntimeException("push $status " . substr((string) ($err ?: $res), 0, 120));
    }

    /** RFC 8291: encrypt for one browser (its p256dh key + auth secret). */
    public static function encrypt(string $plain, string $uaPublic, string $authSecret): string
    {
        if (strlen($uaPublic) !== 65 || strlen($authSecret) !== 16) throw new RuntimeException('Bad push subscription keys.');
        $local = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
        $asPublic = self::rawPublic($local);
        $peer = openssl_pkey_get_public("-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode(hex2bin(self::SPKI_P256) . $uaPublic), 64, "\n") . "-----END PUBLIC KEY-----\n");
        if (!$peer) throw new RuntimeException('Bad push subscription key.');
        $shared = openssl_pkey_derive($peer, $local, 32);
        if ($shared === false) throw new RuntimeException('Could not agree push key.');
        $ikm = hash_hkdf('sha256', $shared, 32, "WebPush: info\0" . $uaPublic . $asPublic, $authSecret);
        $salt = random_bytes(16);
        $cek = hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salt);
        $nonce = hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salt);
        $cipher = openssl_encrypt($plain . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag);
        return $salt . pack('N', 4096) . chr(65) . $asPublic . $cipher . $tag;
    }

    /** VAPID: a signed note (ES256) that says these notifications come from us. */
    public static function jwt(string $aud): string
    {
        $h = self::b64(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
        $c = self::b64(json_encode(['aud' => $aud, 'exp' => time() + 12 * 3600, 'sub' => 'mailto:' . env('MAIL_REPLY_TO', env('MAIL_FROM', 'noreply@foodstuffng.com'))]));
        openssl_sign("$h.$c", $der, self::keys()['pem'], OPENSSL_ALGO_SHA256);
        return "$h.$c." . self::b64(self::derToRaw($der));
    }

    private static function rawPublic($key): string
    {
        $d = openssl_pkey_get_details($key)['ec'];
        return "\x04" . str_pad($d['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['y'], 32, "\0", STR_PAD_LEFT);
    }

    /** OpenSSL gives ECDSA signatures in DER; JWT wants the two 32-byte numbers side by side. */
    private static function derToRaw(string $der): string
    {
        $pos = 2;
        if (ord($der[1]) & 0x80) $pos += ord($der[1]) & 0x7f;
        $out = '';
        for ($i = 0; $i < 2; $i++) {
            $len = ord($der[$pos + 1]);
            $n = ltrim(substr($der, $pos + 2, $len), "\0");
            $out .= str_pad($n, 32, "\0", STR_PAD_LEFT);
            $pos += 2 + $len;
        }
        return $out;
    }

    public static function b64(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
    public static function unb64(string $s): string { return (string) base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4)); }
}
