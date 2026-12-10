<?php
declare(strict_types=1);

/**
 * Sends email over SMTP, written for Foodstuff (no outside library).
 * Works with the mailbox on your cPanel hosting (e.g. noreply@foodstuffng.com on smtp.foodstuffng.com, port 465),
 * Zoho Mail, Google Workspace, Brevo, Amazon SES... anything that speaks SMTP.
 *   MAIL_DRIVER=smtp   send for real (MAIL_HOST, MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD, MAIL_ENCRYPTION=ssl|tls|none)
 *   MAIL_DRIVER=log    (default) save each email to storage/mail/ to look at, nothing is sent
 */
final class Mailer
{
    /** @var resource|null */
    private $sock = null;

    /**
     * @param array{to:string, subject:string, html:string, text:string, unsubscribe?:?string} $m
     * @throws RuntimeException when the server refuses (the outbox retries later)
     */
    public static function send(array $m): void
    {
        $to = self::cleanAddress($m['to']);
        $fromEmail = self::cleanAddress(env('MAIL_FROM', 'noreply@foodstuffng.com'));
        $raw = self::build($m + ['to' => $to], $fromEmail);

        if (env('MAIL_DRIVER', 'log') !== 'smtp') {
            $dir = BASE_PATH . '/storage/mail';
            if (!is_dir($dir)) mkdir($dir, 0775, true);
            file_put_contents($dir . '/' . date('Ymd-His') . '-' . bin2hex(random_bytes(3)) . '.eml', $raw);
            log_line('mail', "to $to: {$m['subject']}");
            return;
        }
        $c = new self();
        try {
            $c->open();
            $c->cmd('MAIL FROM:<' . $fromEmail . '>', [250]);
            $c->cmd('RCPT TO:<' . $to . '>', [250, 251]);
            $c->cmd('DATA', [354]);
            // Dot-stuffing: a line starting with "." would end the message early.
            $c->cmd(preg_replace('/^\./m', '..', $raw) . "\r\n.", [250]);
            $c->cmd('QUIT', [221]);
        } finally {
            $c->close();
        }
    }

    /** Connect and log in to the mail server without sending anything. Returns 'ok' or the error. */
    public static function check(): string
    {
        if (env('MAIL_DRIVER', 'log') !== 'smtp') return 'MAIL_DRIVER is not smtp, so emails are only saved to a file';
        $c = new self();
        try { $c->open(); $c->cmd('QUIT', [221]); return 'ok'; }
        catch (Throwable $e) { return $e->getMessage(); }
        finally { $c->close(); }
    }

    private function open(): void
    {
        $host = (string) env('MAIL_HOST', 'localhost');
        $port = (int) env('MAIL_PORT', '465');
        $enc = strtolower((string) env('MAIL_ENCRYPTION', $port === 465 ? 'ssl' : 'tls'));
        $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'SNI_enabled' => true, 'peer_name' => $host]]);
        $this->sock = @stream_socket_client(($enc === 'ssl' ? 'ssl://' : 'tcp://') . "$host:$port", $errno, $err, 15, STREAM_CLIENT_CONNECT, $ctx);
        if (!$this->sock) throw new RuntimeException("Can't reach the mail server $host:$port ($err)");
        stream_set_timeout($this->sock, 20);
        $this->read([220]);
        $me = parse_url((string) env('APP_URL', 'http://localhost'), PHP_URL_HOST) ?: 'localhost';
        $ext = $this->cmd("EHLO $me", [250]);
        if ($enc === 'tls') {
            if (!str_contains($ext, 'STARTTLS')) throw new RuntimeException('The mail server does not offer STARTTLS. Use MAIL_ENCRYPTION=ssl.');
            $this->cmd('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($this->sock, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT)) {
                throw new RuntimeException('Could not start an encrypted connection to the mail server.');
            }
            $ext = $this->cmd("EHLO $me", [250]);
        }
        $user = (string) env('MAIL_USERNAME', '');
        if ($user !== '') {
            if ($enc === 'none' && !in_array($host, ['localhost', '127.0.0.1'], true)) throw new RuntimeException('Refusing to send the mail password without encryption.');
            $this->cmd('AUTH LOGIN', [334]);
            $this->cmd(base64_encode($user), [334]);
            $this->cmd(base64_encode((string) env('MAIL_PASSWORD', '')), [235], true);
        }
    }

    private function cmd(string $line, array $ok, bool $secret = false): string
    {
        fwrite($this->sock, $line . "\r\n");
        return $this->read($ok, $secret ? '[password]' : strtok($line, "\r\n"));
    }

    private function read(array $ok, string $after = 'connect'): string
    {
        $all = '';
        while (($l = fgets($this->sock, 1024)) !== false) {
            $all .= $l;
            if (strlen($l) < 4 || $l[3] === ' ') break; // last line of a multi-line reply
        }
        $code = (int) substr($all, 0, 3);
        if (!in_array($code, $ok, true)) throw new RuntimeException('Mail server said ' . trim(substr($all, 0, 160)) . ' after ' . substr($after, 0, 40));
        return $all;
    }

    private function close(): void
    {
        if ($this->sock) { @fclose($this->sock); $this->sock = null; }
    }

    /** One clean address: no newlines (header injection) and a valid shape. */
    private static function cleanAddress(string $a): string
    {
        $a = trim($a);
        if (preg_match('/[\r\n<>,;]/', $a) || !filter_var($a, FILTER_VALIDATE_EMAIL)) throw new RuntimeException('Invalid email address.');
        return $a;
    }

    private static function header(string $s): string
    {
        $s = preg_replace('/[\r\n]+/', ' ', $s); // never let a subject start a new header line
        return preg_match('/[^\x20-\x7e]/', $s) ? '=?UTF-8?B?' . base64_encode($s) . '?=' : $s;
    }

    private static function build(array $m, string $from): string
    {
        $boundary = 'fs' . bin2hex(random_bytes(12));
        $domain = substr(strrchr($from, '@'), 1);
        $h = [
            'Date: ' . date('r'),
            'From: ' . self::header((string) env('MAIL_FROM_NAME', 'Foodstuff')) . " <$from>",
            "To: <{$m['to']}>",
            'Subject: ' . self::header($m['subject']),
            'Message-ID: <' . bin2hex(random_bytes(12)) . "@$domain>",
            'MIME-Version: 1.0',
            "Content-Type: multipart/alternative; boundary=\"$boundary\"",
        ];
        if ($reply = env('MAIL_REPLY_TO')) $h[] = 'Reply-To: <' . self::cleanAddress($reply) . '>';
        if (!empty($m['unsubscribe'])) {
            // One-click unsubscribe (Gmail and Yahoo require this for bulk mail).
            $h[] = 'List-Unsubscribe: <' . preg_replace('/[\r\n<>]/', '', $m['unsubscribe']) . '>';
            $h[] = 'List-Unsubscribe-Post: List-Unsubscribe=One-Click';
        }
        $part = fn($type, $body) => "--$boundary\r\nContent-Type: $type; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
            . rtrim(chunk_split(base64_encode($body), 76, "\r\n")) . "\r\n";
        return implode("\r\n", $h) . "\r\n\r\n" . $part('text/plain', $m['text']) . $part('text/html', $m['html']) . "--$boundary--\r\n";
    }
}
