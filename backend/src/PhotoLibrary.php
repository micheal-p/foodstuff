<?php
declare(strict_types=1);

/**
 * Real photos (no AI) the team can pick when adding a product or store.
 * Each one says where it came from and under what licence, so we credit it properly.
 */
final class PhotoLibrary
{
    /** key => [label, category slug, path, credit, licence, licence link, source link] */
    public const PHOTOS = [
        'tomato'        => ['Fresh tomatoes', 'veg', 'uploads/photos/tomato.jpg', 'Foodstuff', 'Our own photo', '', ''],
        'pepper'        => ['Ata rodo & tatashe', 'veg', 'uploads/photos/pepper.jpg', 'Foodstuff', 'Our own photo', '', ''],
        'pepper-market' => ['Pepper stall', 'veg', 'uploads/photos/pepper-market.jpg', 'Foodstuff', 'Our own photo', '', ''],
        'tomato-seller' => ['Tomato seller', 'veg', 'uploads/photos/tomato-seller.jpg', 'Foodstuff', 'Our own photo', '', ''],
        'yam'           => ['Yam tubers', 'tubers', 'uploads/photos/yam.jpg', 'Foodstuff', 'Our own photo', '', ''],
        'yam-market'    => ['Yam market', 'tubers', 'uploads/photos/yam-market.jpg', 'Foodstuff', 'Our own photo', '', ''],
        'crayfish'      => ['Crayfish', 'crayfish', 'uploads/photos/crayfish.jpg', 'Foodstuff', 'Our own photo', '', ''],
        'rice'          => ['Rice grains', 'grains', 'uploads/library/rice.jpg', 'Unsplash', 'Unsplash Licence', 'https://unsplash.com/license', 'https://unsplash.com/photos/1586201375761-83865001e31c'],
        'potatoes'      => ['Irish potatoes', 'potatoes', 'uploads/library/potatoes.jpg', 'Unsplash', 'Unsplash Licence', 'https://unsplash.com/license', 'https://unsplash.com/photos/1518977676601-b53f82aba655'],
        'fish'          => ['Fresh fish', 'fish', 'uploads/library/fish.jpg', 'Unsplash', 'Unsplash Licence', 'https://unsplash.com/license', 'https://unsplash.com/photos/1510130387422-82bed34b37e9'],
        'beans'         => ['Black-eyed beans', 'beans', 'uploads/library/beans.jpg', 'Toby Hudson (Wikimedia Commons)', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0', 'https://commons.wikimedia.org/wiki/File:BlackEyedPeas.JPG'],
        'garri-yellow'  => ['Yellow garri', 'garri', 'uploads/library/garri-yellow.jpg', 'Betterfoto (Wikimedia Commons), cropped', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Yellow_Garri.jpg'],
        'garri-white'   => ['White garri', 'garri', 'uploads/library/garri-white.jpg', 'Daniel Paullll (Wikimedia Commons), cropped', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Garri_selling.jpg'],
        'stockfish'     => ['Stockfish stall', 'fish', 'uploads/library/stockfish.jpg', 'BishopNana (Wikimedia Commons)', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0', 'https://commons.wikimedia.org/wiki/File:Stockfish_Stall.jpg'],
        'stockfish-heads' => ['Stockfish heads', 'fish', 'uploads/library/stockfish-heads.jpg', 'Sunday Glory (Wikimedia Commons), cropped', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Various_sizes_of_stockfish_head.jpg'],
        'plantain'      => ['Unripe plantain bunch', 'plantain', 'uploads/library/plantain.jpg', 'Andikan Efiok Eduok (Wikimedia Commons), cropped', 'CC0 (free to use)', 'https://creativecommons.org/publicdomain/zero/1.0/', 'https://commons.wikimedia.org/wiki/File:A_bunch_of_plantain.jpg'],
        'plantain-ripe' => ['Ripe plantain at the market', 'plantain', 'uploads/library/plantain-ripe.jpg', 'Fatimah Bello (Wikimedia Commons), cropped', 'CC0 (free to use)', 'https://creativecommons.org/publicdomain/zero/1.0/', 'https://commons.wikimedia.org/wiki/File:Ripe_plantains_bunches.jpg'],
        'potatoes-market' => ['Irish potatoes at the market', 'potatoes', 'uploads/library/potatoes-market.jpg', 'Owobusingye (Wikimedia Commons), cropped', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0', 'https://commons.wikimedia.org/wiki/File:Irish_potatoes_in_the_market.jpg'],
        'potatoes-sack' => ['Sack of Irish potatoes', 'potatoes', 'uploads/library/potatoes-sack.jpg', 'Owobusingye (Wikimedia Commons), cropped', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0', 'https://commons.wikimedia.org/wiki/File:Irish_potatoes_in_a_sack_in_a_market.jpg'],
        'spices'        => ['Spices', 'spices', 'uploads/library/spices.jpg', 'Unsplash', 'Unsplash Licence', 'https://unsplash.com/license', 'https://unsplash.com/photos/1606914469633-bd39206ea739'],
    ];

    /** The photo each category shows on the home page. */
    public const CATEGORY = ['grains' => 'rice', 'beans' => 'beans', 'garri' => 'garri-yellow', 'tubers' => 'yam', 'potatoes' => 'potatoes-market',
        'plantain' => 'plantain', 'veg' => 'tomato', 'fish' => 'stockfish', 'crayfish' => 'crayfish', 'spices' => 'spices'];

    public static function forCategory(string $slug): ?string
    {
        $key = self::CATEGORY[$slug] ?? null;
        if (!$key || !is_file(BASE_PATH . '/public/' . self::PHOTOS[$key][2])) return null;
        return img_url(self::PHOTOS[$key][2]);
    }

    /** Only photos whose file is really there. */
    public static function all(): array
    {
        $out = [];
        foreach (self::PHOTOS as $key => [$label, $cat, $path, $credit, $lic, $licUrl, $src]) {
            if (!is_file(BASE_PATH . '/public/' . $path)) continue;
            $out[] = ['key' => $key, 'label' => $label, 'category' => $cat, 'path' => $path, 'url' => img_url($path), 'credit' => $credit,
                'license' => $lic, 'license_url' => $licUrl, 'source' => $src];
        }
        return $out;
    }

    public static function has(string $path): bool
    {
        foreach (self::PHOTOS as $p) if ($p[2] === $path) return true;
        return false;
    }
}
