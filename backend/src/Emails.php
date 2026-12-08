<?php
declare(strict_types=1);

/**
 * Email designs. Every bit of text is escaped here, so nothing a customer or admin types can turn into
 * HTML or a script in someone's inbox. Layout uses tables + inline styles (what email apps understand).
 */
final class Emails
{
    private const BROWN = '#4A1F0A', LEAF = '#2E7D3A', CREAM = '#FBF7F2', MUTED = '#7A6457';

    private static function e(?string $s): string
    {
        return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    public static function site(string $path = '/'): string
    {
        return rtrim((string) env('FRONTEND_URL', 'http://localhost:5173'), '/') . $path;
    }

    /**
     * @param string[] $paras plain-text paragraphs (links in them become clickable)
     * @param ?array{0:string,1:string} $button [label, url]
     * @param ?string $unsubscribe set for marketing mail: adds the "unsubscribe" footer
     * @return array{subject:string, html:string, text:string, unsubscribe:?string}
     */
    public static function make(string $subject, string $heading, array $paras, ?array $button = null, ?string $unsubscribe = null, ?string $note = null, string $blockHtml = '', string $blockText = ''): array
    {
        $p = $blockHtml;
        foreach ($paras as $para) {
            $html = nl2br(self::e($para));
            // Make web links clickable (only http/https, already escaped).
            $html = preg_replace('#https?://[^\s<]+#', '<a href="$0" style="color:' . self::LEAF . '">$0</a>', $html);
            $p .= '<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#2A170E">' . $html . '</p>';
        }
        $btn = '';
        if ($button && preg_match('#^https?://#', $button[1])) {
            $btn = '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px"><tr><td style="border-radius:12px;background:' . self::BROWN . '">'
                . '<a href="' . self::e($button[1]) . '" style="display:inline-block;padding:13px 22px;font-size:15px;font-weight:700;color:#fff;text-decoration:none">' . self::e($button[0]) . '</a></td></tr></table>';
        }
        $foot = $unsubscribe
            ? 'You get this because you asked for deals and news from Foodstuff. <a href="' . self::e($unsubscribe) . '" style="color:' . self::MUTED . '">Unsubscribe</a> any time.'
            : 'This is about your Foodstuff account or order, so it is always sent.';
        $logo = '<span style="font-size:24px;font-weight:800;letter-spacing:-.5px;color:' . self::BROWN . '">Foodstuff</span>';
        $html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>' . self::e($subject) . '</title></head>'
            . '<body style="margin:0;background:' . self::CREAM . ';font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif">'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' . self::CREAM . '"><tr><td align="center" style="padding:24px 12px">'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">'
            . '<tr><td style="padding:4px 4px 18px"><a href="' . self::e(self::site()) . '" style="text-decoration:none">' . $logo . '</a></td></tr>'
            . '<tr><td style="background:#fff;border-radius:18px;padding:28px 26px">'
            . '<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#2A170E">' . self::e($heading) . '</h1>' . $p . $btn
            . ($note ? '<p style="margin:6px 0 0;font-size:13px;line-height:1.5;color:' . self::MUTED . '">' . self::e($note) . '</p>' : '')
            . '</td></tr><tr><td style="padding:18px 6px;font-size:12px;line-height:1.6;color:' . self::MUTED . '">' . $foot
            . '<br>Foodstuff · Fresh from Nigerian markets</td></tr></table></td></tr></table></body></html>';

        $text = $heading . "\n\n" . ($blockText ? $blockText . "\n\n" : '') . implode("\n\n", $paras)
            . ($button ? "\n\n{$button[0]}: {$button[1]}" : '') . ($note ? "\n\n$note" : '')
            . "\n\n--\nFoodstuff" . ($unsubscribe ? "\nUnsubscribe: $unsubscribe" : '');
        return ['subject' => $subject, 'html' => $html, 'text' => $text, 'unsubscribe' => $unsubscribe];
    }

    /* ---------- the emails ---------- */

    public static function welcome(array $u): array
    {
        $first = strtok($u['name'], ' ');
        return self::make('Welcome to Foodstuff', "Welcome, $first!", [
            'Your account is ready. Shop rice, beans, pepper, palm oil and fresh produce from trusted market stores, at market prices, delivered to your door.',
            'Your first delivery is on us: use code WELCOME0 at checkout.',
        ], ['Start shopping', self::site('/market')]);
    }

    public static function accountDeleted(string $name): array
    {
        return self::make('Your Foodstuff account was deleted', 'Your account has been deleted', [
            "Hi $name, as you asked, we have deleted your Foodstuff account and removed your personal details, saved addresses and notifications.",
            'We keep order records without your name for tax and accounting, as the law requires.',
            'If you didn’t ask for this, reply to this email straight away.',
        ], ['Visit Foodstuff', self::site('/')], null, 'Thank you for shopping with us. You’re always welcome back.');
    }

    /** The 6-digit code to confirm an account or reset a password. */
    public static function code(array $u, string $code, string $purpose): array
    {
        $first = strtok($u['name'], ' ');
        [$subject, $heading, $why] = $purpose === 'reset'
            ? ["$code is your Foodstuff reset code", 'Reset your password', 'Use this code to choose a new password.']
            : ["$code is your Foodstuff code", 'Confirm your account', 'Enter this code in Foodstuff to confirm your account.'];
        $box = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px"><tr><td style="background:#E6F2E7;border-radius:14px;padding:16px;text-align:center">'
            . '<div style="font-size:34px;font-weight:800;letter-spacing:10px;color:' . self::LEAF . '">' . self::e($code) . '</div>'
            . '<div style="font-size:12px;color:' . self::MUTED . ';margin-top:4px">Expires in 10 minutes</div></td></tr></table>';
        return self::make($subject, $heading, ["Hi $first, $why"], null, null,
            'Didn’t ask for this? Ignore this email: nobody can get in without your password. Foodstuff will never ask you for this code.', $box, "Your code: $code (expires in 10 minutes)");
    }

    /** Staff or rider invite: set your own password. */
    public static function invite(string $name, string $job, bool $rider): array
    {
        return self::make("You’ve been added to Foodstuff as $job", "Welcome to the team, " . strtok($name, ' '), [
            "You’ve been added to Foodstuff as $job.",
            'Set your own password with the button below (use this email address), then sign in.' . ($rider ? ' Your deliveries are in the rider app: ' . self::site('/rider') : ''),
        ], ['Set my password', self::site('/forgot-password')]);
    }

    /** A new delivery for a rider. */
    public static function riderJob(array $o, array $a, string $dispatch): array
    {
        return self::make("New delivery #{$o['ref']} ($dispatch)", "New delivery #{$o['ref']}", [
            "Deliver to: {$a['recipient']}, " . trim("{$a['line']}, " . ($a['area'] ?? '') . ", {$a['city']}", ', ') . '.',
            ($a['landmark'] ?? '') ? "Landmark: {$a['landmark']}." : 'Open the rider app for the pickup stores, the customer’s phone, WhatsApp and directions.',
            "Dispatch no. $dispatch.",
        ], ['Open the rider app', self::site('/rider')]);
    }

    /** The person receiving a gift order: their code and tracking link. */
    public static function giftCode(array $o, string $from, string $recipient): array
    {
        return self::make("$from sent you a food order", "Food is coming your way, " . strtok($recipient, ' ') . '!', [
            "$from ordered food for you on Foodstuff (order #{$o['ref']}). Delivery: {$o['delivery_slot']}.",
            "When the rider arrives, give them this delivery code: {$o['delivery_code']}. Only share it once the food is in your hands.",
            'Take a screenshot of this email in case you have no network when the rider arrives.',
        ], ['Track the order', self::site("/track/{$o['ref']}")]);
    }

    public static function passwordChanged(array $u): array
    {
        return self::make('Your Foodstuff password was changed', 'Your password was changed', [
            'Hi ' . strtok($u['name'], ' ') . ', the password for your Foodstuff account was just changed.',
            'If this wasn’t you, reset your password now and contact support.',
        ], ['Reset password', self::site('/forgot-password')]);
    }

    public static function orderUpdate(array $u, string $title, string $body, string $ref): array
    {
        return self::make("$title (#$ref)", $title, ['Hi ' . strtok($u['name'], ' ') . ',', $body], ['View your order', self::site("/orders/$ref")]);
    }

    /**
     * Order progress email: a 5-step tracker (Confirmed → Packing → Packed → On the way → Delivered),
     * what changed, and the delivery code until it's delivered.
     * @param int $step 0..4 for the tracker, -1 to hide it (cancelled)
     */
    public static function orderStage(array $u, array $o, string $title, array $paras, int $step): array
    {
        $steps = ['Confirmed', 'Packing', 'Packed', 'On the way', 'Delivered'];
        $html = ''; $txt = [];
        if ($step >= 0) {
            $cells = '';
            foreach ($steps as $i => $label) {
                $done = $i <= $step;
                $cells .= '<td align="center" style="padding:0 2px;width:20%;vertical-align:top">'
                    . '<div style="height:6px;border-radius:3px;background:' . ($done ? self::LEAF : '#E8DED6') . '"></div>'
                    . '<div style="margin-top:6px;font-size:11px;line-height:1.3;color:' . ($i === $step ? self::LEAF : ($done ? '#2A170E' : self::MUTED)) . ';font-weight:' . ($i === $step ? '700' : '400') . '">' . self::e($label) . '</div></td>';
                $txt[] = ($done ? '[x] ' : '[ ] ') . $label;
            }
            $html = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr>' . $cells . '</tr></table>';
        }
        $code = '';
        if ($step >= 0 && $step < 4 && !empty($o['delivery_code'])) {
            $code = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px"><tr><td style="border:1.5px dashed ' . self::LEAF . ';border-radius:14px;padding:14px;text-align:center">'
                . '<div style="font-size:13px;color:' . self::MUTED . '">Your delivery code</div>'
                . '<div style="font-size:30px;font-weight:800;letter-spacing:8px;color:' . self::LEAF . ';margin:4px 0">' . self::e((string) $o['delivery_code']) . '</div>'
                . '<div style="font-size:12px;color:' . self::MUTED . '">Give it to the rider only when your food is in your hands. Screenshot this email in case you have no network.</div></td></tr></table>';
        }
        $first = strtok($u['name'], ' ');
        $m = self::make("$title (#{$o['ref']})", $title, array_merge(["Hi $first,"], $paras), ['Track your order', self::site("/orders/{$o['ref']}")], null, null, $html);
        // put the code box after the text, before the button
        if ($code) $m['html'] = preg_replace('#(<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px">)#', $code . '$1', $m['html'], 1);
        $m['text'] = $title . "\n\n" . ($txt ? implode('  ', $txt) . "\n\n" : '') . "Hi $first,\n\n" . implode("\n\n", $paras)
            . ($code ? "\n\nYour delivery code: {$o['delivery_code']} (screenshot this email)" : '')
            . "\n\nTrack your order: " . self::site("/orders/{$o['ref']}") . "\n\n--\nFoodstuff";
        return $m;
    }

    public static function confirmSubscribe(string $confirmUrl): array
    {
        return self::make('Confirm your Foodstuff subscription', 'One more step', [
            'Tap the button to start getting our deals, new stores and holiday greetings. It’s about one email a week at most.',
            'If you didn’t ask for this, ignore this email and you won’t hear from us.',
        ], ['Yes, subscribe me', $confirmUrl]);
    }

    /** Marketing email to one address: the footer links to our unsubscribe page; the mail-app header unsubscribes in one click. */
    public static function broadcast(string $title, string $body, ?string $link, string $email): array
    {
        $url = $link ? (str_starts_with($link, '/') ? self::site($link) : $link) : self::site('/');
        $m = self::make($title, $title, preg_split('/\n{2,}/', trim($body)) ?: [$body], ['Shop now', $url], Subs::unsubscribeUrl($email));
        return ['unsubscribe' => Subs::oneClickUrl($email)] + $m;
    }
}
