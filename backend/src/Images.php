<?php
declare(strict_types=1);

/**
 * Fast-loading photos. Every product / store photo gets two WebP copies next to it:
 *   name-sm.webp  (480px wide)  for cards, lists and thumbnails
 *   name-lg.webp  (1400px wide) for the product page
 * The original is kept untouched. Pages ask for a size with img_url($path, 'sm'|'lg') and
 * fall back to the original when a copy is missing (e.g. GD without WebP support).
 */
final class Images
{
    public const SIZES = ['sm' => 480, 'lg' => 1400];
    private const QUALITY = 78;

    public static function supported(): bool
    {
        return function_exists('imagewebp') && function_exists('imagecreatefromjpeg');
    }

    /** "uploads/x/abc.jpg" + "sm" → "uploads/x/abc-sm.webp" */
    public static function variantPath(string $rel, string $size): string
    {
        return preg_replace('/\.[a-z0-9]+$/i', '', $rel) . "-$size.webp";
    }

    private static function abs(string $rel): string
    {
        return BASE_PATH . '/public/' . ltrim($rel, '/');
    }

    /** Make the WebP copies of a local photo (skips ones that already exist unless $force). */
    public static function variants(string $rel, bool $force = false): bool
    {
        if (!self::supported() || preg_match('#^https?://#', $rel) || str_contains($rel, '..')) return false;
        $src = self::abs($rel);
        if (!is_file($src)) return false;
        $todo = array_filter(self::SIZES, fn($w, $size) => $force || !is_file(self::abs(self::variantPath($rel, $size))), ARRAY_FILTER_USE_BOTH);
        if (!$todo) return true;

        // A big phone photo needs room to decode (about 4 bytes a pixel, plus the copies).
        $px = (@getimagesize($src)[0] ?? 0) * (@getimagesize($src)[1] ?? 0);
        $need = (int) ($px * 10) + 64 * 1024 * 1024;
        if ($need > self::bytes((string) ini_get('memory_limit'))) @ini_set('memory_limit', (string) min($need, 768 * 1024 * 1024));
        $img = self::load($src);
        if (!$img) return false;
        $w = imagesx($img); $h = imagesy($img);
        foreach ($todo as $size => $max) {
            $nw = min($w, $max); $nh = (int) round($h * $nw / $w);
            $out = imagecreatetruecolor($nw, $nh);
            imagealphablending($out, false); imagesavealpha($out, true);
            imagecopyresampled($out, $img, 0, 0, 0, 0, $nw, $nh, $w, $h);
            imagewebp($out, self::abs(self::variantPath($rel, $size)), self::QUALITY);
            imagedestroy($out);
        }
        imagedestroy($img);
        return true;
    }

    private static function bytes(string $v): int
    {
        if ($v === '-1') return PHP_INT_MAX;
        $n = (int) $v;
        return match (strtolower(substr(trim($v), -1))) { 'g' => $n << 30, 'm' => $n << 20, 'k' => $n << 10, default => $n };
    }

    /** Open a photo, turned the right way up (phone cameras store rotation separately). */
    private static function load(string $path): ?\GdImage
    {
        $type = @getimagesize($path)[2] ?? null;
        $img = match ($type) {
            IMAGETYPE_JPEG => @imagecreatefromjpeg($path),
            IMAGETYPE_PNG => @imagecreatefrompng($path),
            IMAGETYPE_WEBP => @imagecreatefromwebp($path),
            default => false,
        };
        if (!$img) return null;
        if ($type === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
            $o = (int) (@exif_read_data($path)['Orientation'] ?? 1);
            $angle = [3 => 180, 6 => -90, 8 => 90][$o] ?? 0;
            if ($angle) $img = imagerotate($img, $angle, 0) ?: $img;
        }
        return $img;
    }
}

/** URL of a photo at a size ('sm' for cards, 'lg' for the product page); the original if there's no copy. */
function img_url(?string $path, string $size = 'sm'): ?string
{
    if (!$path || preg_match('#^https?://#', $path)) return asset_url($path);
    static $seen = [];
    $v = Images::variantPath($path, $size);
    $seen[$v] ??= is_file(BASE_PATH . '/public/' . ltrim($v, '/'));
    return asset_url($seen[$v] ? $v : $path);
}
