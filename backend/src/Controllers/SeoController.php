<?php
declare(strict_types=1);

/** sitemap.xml for search engines: home, market, categories, stores and every live product. */
final class SeoController
{
    public static function sitemap(): never
    {
        $base = rtrim(env('FRONTEND_URL', 'http://localhost:5173'), '/');
        $urls = [['/', 'daily', '1.0'], ['/market', 'daily', '0.9'], ['/stores', 'weekly', '0.8'], ['/track', 'monthly', '0.4'], ['/legal/terms', 'yearly', '0.2'], ['/legal/privacy', 'yearly', '0.2'], ['/legal/refunds', 'yearly', '0.2'], ['/legal/delivery', 'yearly', '0.2']];
        foreach (all('SELECT slug FROM categories ORDER BY sort') as $c) $urls[] = ['/market?category=' . $c['slug'], 'daily', '0.8'];
        $urls[] = ['/vendors', 'weekly', '0.5'];
        foreach (all('SELECT slug FROM stalls WHERE active = 1') as $s) $urls[] = ['/stall/' . $s['slug'], 'weekly', '0.7'];
        foreach (all("SELECT p.slug FROM products p JOIN stalls s ON s.id = p.stall_id WHERE p.status = 'live' AND s.active = 1") as $p)
            $urls[] = ['/product/' . $p['slug'], 'daily', '0.6'];

        header('Content-Type: application/xml; charset=utf-8');
        header('Cache-Control: public, max-age=3600');
        echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";
        $today = date('Y-m-d');
        foreach ($urls as [$path, $freq, $prio]) {
            printf("  <url><loc>%s</loc><lastmod>%s</lastmod><changefreq>%s</changefreq><priority>%s</priority></url>\n",
                htmlspecialchars($base . $path, ENT_XML1), $today, $freq, $prio);
        }
        echo "</urlset>\n";
        exit;
    }
}
