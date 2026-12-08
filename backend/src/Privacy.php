<?php
declare(strict_types=1);

/**
 * Customer details are private. Staff see phone numbers and house addresses only when their job needs it
 * (e.g. dispatch on an order that's on its way). Anything else is hidden, and showing it is logged.
 */
final class Privacy
{
    public static function phone(?string $p): ?string
    {
        if (!$p) return $p;
        $d = preg_replace('/\D/', '', $p);
        return strlen($d) < 7 ? '•••' : '+' . substr($d, 0, 6) . ' ••• ••' . substr($d, -2);
    }

    public static function email(?string $e): ?string
    {
        if (!$e || !str_contains($e, '@')) return $e;
        [$name, $domain] = explode('@', $e, 2);
        return mb_substr($name, 0, 1) . '•••@' . $domain;
    }

    /** Keep the area (to plan routes), hide the house, the pin and anyone's phone. */
    public static function address(?array $a): ?array
    {
        if (!$a) return $a;
        foreach (['line', 'landmark', 'instructions'] as $k) if (!empty($a[$k])) $a[$k] = '••• hidden •••';
        foreach (['lat', 'lng'] as $k) unset($a[$k]);
        foreach (['phone', 'whatsapp', 'ordered_by_phone'] as $k) if (!empty($a[$k])) $a[$k] = self::phone($a[$k]);
        if (!empty($a['email'])) $a['email'] = self::email($a['email']);
        $a['hidden'] = true;
        return $a;
    }

    public static function audit(array $staff, string $action, ?string $subject = null, ?string $detail = null): void
    {
        insert('audit_log', ['user_id' => $staff['id'], 'action' => $action, 'subject' => $subject ? mb_substr($subject, 0, 120) : null,
            'detail' => $detail ? mb_substr($detail, 0, 255) : null, 'ip' => client_ip(), 'created_at' => now()]);
    }
}
