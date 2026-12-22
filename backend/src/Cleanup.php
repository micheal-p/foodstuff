<?php
declare(strict_types=1);

/**
 * Deleting things from the back office. Anything that real orders point to is archived (hidden) instead of
 * deleted, so order history and receipts stay correct. Everything else is removed for good.
 */
final class Cleanup
{
    /** The demo stores and riders that came with the first install. */
    public const SAMPLE_STALLS = ['bisi-fresh-produce', 'funke-provisions', 'rukky-pantry', 'ihedioha-farm-foods'];
    public const SAMPLE_RIDER_PHONES = ['+2348021114432', '+2348035550119', '+2348091237702', '+2348064410095', '+2348077120091', '+2348123330018'];

    /** @return 'deleted'|'archived' */
    public static function stall(int $id): string
    {
        $s = one('SELECT id FROM stalls WHERE id = ?', [$id]) ?? abort(404, 'Store not found.');
        if (one('SELECT id FROM order_items WHERE stall_id = ? LIMIT 1', [$id])) {
            update('stalls', ['active' => 0, 'archived' => 1], 'id = :id', ['id' => $id]);
            self::clearArchived($id);
            return 'archived';
        }
        tx(function () use ($id) {
            $ids = array_column(all('SELECT id FROM products WHERE stall_id = ?', [$id]), 'id');
            foreach ($ids as $pid) self::productRows((int) $pid);
            q('DELETE FROM stars WHERE stall_id = ?', [$id]);
            q('DELETE FROM delivery_rates WHERE stall_id = ?', [$id]);
            q('DELETE FROM stalls WHERE id = ?', [$id]);
        });
        return 'deleted';
    }

    /** @return 'deleted'|'archived' */
    public static function rider(int $id): string
    {
        $r = one('SELECT * FROM riders WHERE id = ?', [$id]) ?? abort(404, 'Rider not found.');
        if (one("SELECT id FROM orders WHERE rider_id = ? AND status = 'on_the_way' LIMIT 1", [$id])) abort(422, 'This rider is on a delivery right now. Finish or reassign it first.');
        $used = (bool) one('SELECT id FROM orders WHERE rider_id = ? LIMIT 1', [$id]);
        tx(function () use ($r, $id, $used) {
            if ($r['user_id']) {
                // Their rider-app sign-in stops working straight away.
                q('DELETE FROM tokens WHERE user_id = ?', [$r['user_id']]);
                $u = one('SELECT id, role FROM users WHERE id = ?', [$r['user_id']]);
                if ($u && $u['role'] === 'rider') {
                    if ($used || one('SELECT id FROM orders WHERE user_id = ? LIMIT 1', [$u['id']])) update('users', ['role' => 'customer', 'password_hash' => password_hash(bin2hex(random_bytes(24)), PASSWORD_DEFAULT)], 'id = :id', ['id' => $u['id']]);
                    else q('DELETE FROM users WHERE id = ?', [$u['id']]);
                }
            }
            if ($used) update('riders', ['active' => 0, 'user_id' => null], 'id = :id', ['id' => $id]);
            else q('DELETE FROM riders WHERE id = ?', [$id]);
        });
        return $used ? 'archived' : 'deleted';
    }

    /**
     * Delete a customer. No orders: removed completely. With orders: their personal details are wiped and the
     * orders stay (with no name) so the accounts add up. Refused while an order of theirs is still in progress.
     * @return 'deleted'|'anonymised'
     */
    public static function customer(int $id, bool $forfeitWallet = false): string
    {
        $u = one('SELECT * FROM users WHERE id = ?', [$id]) ?? abort(404, 'Customer not found.');
        if ($u['role'] !== 'customer') abort(422, 'Only customer accounts can be deleted here. Staff are removed in Staff & access.');
        if (one("SELECT id FROM orders WHERE user_id = ? AND payment_status = 'paid' AND status NOT IN ('delivered', 'cancelled') LIMIT 1", [$id]))
            abort(422, 'This customer has an order in progress. Finish or cancel it first.');
        // Money they are owed is never lost by accident: the admin has to say so.
        if ((int) $u['wallet_balance'] > 0 && !$forfeitWallet)
            abort(409, 'This customer has ₦' . number_format((int) $u['wallet_balance']) . ' in their wallet. Refund it to them first, or confirm that it will be lost.', ['wallet' => (int) $u['wallet_balance']]);
        // Anything that has to stay readable (orders, support tickets, wallet history) keeps the account row, without the person's details.
        $hasOrders = (bool) one('SELECT id FROM orders WHERE user_id = ? LIMIT 1', [$id])
            || (bool) one('SELECT id FROM tickets WHERE user_id = ? LIMIT 1', [$id])
            || (bool) one('SELECT id FROM ticket_messages WHERE user_id = ? LIMIT 1', [$id])
            || (bool) one('SELECT id FROM wallet_transactions WHERE user_id = ? LIMIT 1', [$id]);
        tx(function () use ($u, $hasOrders) { self::forget($u, !$hasOrders); });
        return $hasOrders ? 'anonymised' : 'deleted';
    }

    /** Remove a person's details (used by "delete my account" and by admins). */
    public static function forget(array $u, bool $removeRow = false): void
    {
        foreach (['tokens', 'addresses', 'stars', 'notifications', 'restock_alerts', 'otp_codes', 'push_subscriptions'] as $t) q("DELETE FROM $t WHERE user_id = ?", [$u['id']]);
        q("DELETE FROM outbox WHERE user_id = ? AND status = 'queued'", [$u['id']]);
        if ($u['email']) { q('DELETE FROM subscribers WHERE email = ?', [strtolower($u['email'])]); q("DELETE FROM outbox WHERE recipient = ? AND status = 'queued'", [$u['email']]); }
        if ($removeRow) { q('DELETE FROM users WHERE id = ?', [$u['id']]); return; }
        update('users', [
            'name' => 'Deleted user', 'phone' => 'deleted-' . $u['id'], 'email' => null, 'whatsapp' => null, 'google_id' => null,
            'password_hash' => password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT), 'city' => null, 'state' => null,
            'marketing_email' => 0, 'marketing_sms' => 0,
        ], 'id = :id', ['id' => $u['id']]);
    }

    /** An archived vendor keeps only the products real orders point to (hidden); the rest are removed. */
    public static function clearArchived(int $stallId): int
    {
        $n = 0;
        tx(function () use ($stallId, &$n) {
            foreach (all('SELECT id FROM products WHERE stall_id = ? AND id NOT IN (SELECT product_id FROM order_items)', [$stallId]) as $p) { self::productRows((int) $p['id']); $n++; }
            q("UPDATE products SET status = 'draft' WHERE stall_id = ?", [$stallId]);
        });
        return $n;
    }

    private static function productRows(int $pid): void
    {
        foreach (['product_variants', 'product_images', 'restock_alerts'] as $t) q("DELETE FROM $t WHERE product_id = ?", [$pid]);
        q('DELETE FROM products WHERE id = ?', [$pid]);
    }

    /** What sample data is still there (for the Settings page). */
    public static function sampleCounts(): array
    {
        $in = implode(',', array_fill(0, count(self::SAMPLE_STALLS), '?'));
        $rin = implode(',', array_fill(0, count(self::SAMPLE_RIDER_PHONES), '?'));
        return [
            'stores' => array_column(all("SELECT name FROM stalls WHERE active = 1 AND slug IN ($in)", self::SAMPLE_STALLS), 'name'),
            'products' => (int) one("SELECT COUNT(*) c FROM products p JOIN stalls s ON s.id = p.stall_id WHERE s.active = 1 AND s.slug IN ($in)", self::SAMPLE_STALLS)['c'],
            'riders' => array_column(all("SELECT name FROM riders WHERE active = 1 AND phone IN ($rin)", self::SAMPLE_RIDER_PHONES), 'name'),
        ];
    }

    public static function removeSamples(): array
    {
        $out = ['deleted' => 0, 'archived' => 0];
        $in = implode(',', array_fill(0, count(self::SAMPLE_STALLS), '?'));
        foreach (all("SELECT id FROM stalls WHERE active = 1 AND slug IN ($in)", self::SAMPLE_STALLS) as $s) $out[self::stall((int) $s['id'])]++;
        $rin = implode(',', array_fill(0, count(self::SAMPLE_RIDER_PHONES), '?'));
        foreach (all("SELECT id FROM riders WHERE active = 1 AND phone IN ($rin)", self::SAMPLE_RIDER_PHONES) as $r) {
            try { $out[self::rider((int) $r['id'])]++; } catch (HttpError) { /* on a delivery: leave it */ }
        }
        return $out;
    }
}
