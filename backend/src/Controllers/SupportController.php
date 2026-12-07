<?php
declare(strict_types=1);

final class SupportController
{
    public const STATUS = ['open' => 'Open', 'in_review' => 'In review', 'waiting' => 'Waiting on you', 'resolved' => 'Resolved'];

    /** Save an uploaded image (field "image") and return its public path, or null. */
    public static function upload(string $field = 'image', string $dir = 'tickets'): ?string
    {
        $f = $_FILES[$field] ?? null;
        if (!$f || $f['error'] === UPLOAD_ERR_NO_FILE) return null;
        if ($f['error'] !== UPLOAD_ERR_OK) abort(422, 'The upload failed. Try a smaller photo.');
        if ($f['size'] > 5 * 1024 * 1024) abort(422, 'Photos must be 5MB or smaller.');
        $info = @getimagesize($f['tmp_name']);
        $ext = match ($info['mime'] ?? '') { 'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', default => null };
        if (!$ext) abort(422, 'Upload a JPG, PNG or WebP photo.');
        if ($info[0] * $info[1] > 30_000_000) abort(422, 'That photo is too large. Use one under 30 megapixels.');
        $rel = "uploads/$dir/" . date('Ym') . '/' . bin2hex(random_bytes(10)) . ".$ext";
        $abs = BASE_PATH . '/public/' . $rel;
        if (!is_dir(dirname($abs))) mkdir(dirname($abs), 0775, true);
        if (!move_uploaded_file($f['tmp_name'], $abs)) abort(500, 'Could not save the photo.');
        return $rel;
    }

    public static function ticket(array $t, bool $withMessages = false): array
    {
        $order = $t['order_id'] ? one('SELECT ref FROM orders WHERE id = ?', [$t['order_id']]) : null;
        $last = one('SELECT body, created_at FROM ticket_messages WHERE ticket_id = ? ORDER BY id DESC LIMIT 1', [$t['id']]);
        $out = ['id' => (int) $t['id'], 'ref' => $t['ref'], 'subject' => $t['subject'], 'status' => $t['status'],
            'status_label' => self::STATUS[$t['status']] ?? $t['status'], 'priority' => $t['priority'],
            'order_ref' => $order['ref'] ?? null, 'last_message' => $last['body'] ?? null,
            'created_at' => $t['created_at'], 'updated_at' => $t['updated_at']];
        if ($withMessages) {
            $out['messages'] = array_map(fn($m) => ['id' => (int) $m['id'], 'body' => $m['body'], 'image' => asset_url($m['image']),
                'is_staff' => (bool) $m['is_staff'], 'author' => $m['is_staff'] ? ($m['author'] . ' (Foodstuff)') : $m['author'],
                'created_at' => $m['created_at']],
                all('SELECT m.*, u.name author FROM ticket_messages m JOIN users u ON u.id = m.user_id WHERE ticket_id = ? ORDER BY m.id', [$t['id']]));
        }
        return $out;
    }

    public static function index(): array
    {
        $u = Auth::require();
        return ['tickets' => array_map(fn($t) => self::ticket($t), all('SELECT * FROM tickets WHERE user_id = ? ORDER BY updated_at DESC', [$u['id']]))];
    }

    public static function store(): array
    {
        $u = Auth::require();
        $d = validate(['subject' => 'required,min:3,max:160', 'message' => 'required,min:2,max:2000', 'order_ref' => 'max:20']);
        $orderId = null;
        if (!empty($d['order_ref'])) {
            $o = one('SELECT id FROM orders WHERE ref = ? AND user_id = ?', [$d['order_ref'], $u['id']]) ?? abort(422, 'Order not found.');
            $orderId = (int) $o['id'];
        }
        $image = self::upload();
        $id = tx(function () use ($u, $d, $orderId, $image) {
            do { $ref = 'T-' . random_int(1000, 9999); } while (one('SELECT id FROM tickets WHERE ref = ?', [$ref]));
            $id = insert('tickets', ['ref' => $ref, 'user_id' => $u['id'], 'order_id' => $orderId, 'subject' => $d['subject'],
                'created_at' => now(), 'updated_at' => now()]);
            insert('ticket_messages', ['ticket_id' => $id, 'user_id' => $u['id'], 'body' => $d['message'], 'image' => $image, 'created_at' => now()]);
            return $id;
        });
        $t = one('SELECT * FROM tickets WHERE id = ?', [$id]);
        Notify::user((int) $u['id'], 'ticket', "Ticket #{$t['ref']} opened", 'Our team will reply in a few minutes.', "/support/{$t['ref']}");
        return ['ticket' => self::ticket($t, true)];
    }

    public static function show(string $ref): array
    {
        $u = Auth::require();
        $t = one('SELECT * FROM tickets WHERE ref = ? AND user_id = ?', [$ref, $u['id']]) ?? abort(404, 'Ticket not found.');
        return ['ticket' => self::ticket($t, true)];
    }

    public static function reply(string $ref): array
    {
        $u = Auth::require();
        $t = one('SELECT * FROM tickets WHERE ref = ? AND user_id = ?', [$ref, $u['id']]) ?? abort(404, 'Ticket not found.');
        $body = trim((string) input('message', ''));
        $image = self::upload();
        if ($body === '' && !$image) abort(422, 'Type a message or attach a photo.');
        insert('ticket_messages', ['ticket_id' => $t['id'], 'user_id' => $u['id'], 'body' => mb_substr($body, 0, 2000), 'image' => $image, 'created_at' => now()]);
        update('tickets', ['updated_at' => now(), 'status' => $t['status'] === 'resolved' || $t['status'] === 'waiting' ? 'open' : $t['status']], 'id = :id', ['id' => $t['id']]);
        return ['ticket' => self::ticket(one('SELECT * FROM tickets WHERE id = ?', [$t['id']]), true)];
    }
}
