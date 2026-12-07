<?php
declare(strict_types=1);

/** Nigeria's 36 states and the FCT, and where Foodstuff delivers today. */
final class Locations
{
    public const STATES = [
        'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta',
        'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi',
        'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto',
        'Taraba', 'Yobe', 'Zamfara',
    ];

    /** States with delivery today, and their main delivery areas (towns / LGAs). */
    public const SERVED = [
        'Lagos' => ['Ikeja', 'Lekki', 'Victoria Island', 'Ikoyi', 'Yaba', 'Surulere', 'Ajah', 'Gbagada', 'Magodo', 'Ikorodu', 'Festac', 'Apapa', 'Maryland', 'Ogba', 'Egbeda'],
        'FCT' => ['Abuja', 'Wuse', 'Garki', 'Maitama', 'Gwarinpa', 'Kubwa', 'Lugbe', 'Asokoro'],
        'Oyo' => ['Ibadan', 'Bodija', 'Ogbomoso', 'Oyo'],
        'Ogun' => ['Abeokuta', 'Sango Ota', 'Ijebu-Ode', 'Mowe', 'Ibafo'],
        'Rivers' => ['Port Harcourt', 'GRA', 'Rumuokoro', 'Trans-Amadi'],
        'Enugu' => ['Enugu', 'Independence Layout', 'Nsukka', 'Trans-Ekulu'],
    ];

    public static function isState(?string $s): bool { return $s !== null && in_array($s, self::STATES, true); }
    public static function served(?string $s): bool { return $s !== null && isset(self::SERVED[$s]); }

    public static function all(): array
    {
        // Served states first (busiest first), then the rest A–Z.
        $order = array_merge(array_keys(self::SERVED), array_values(array_diff(self::STATES, array_keys(self::SERVED))));
        return array_map(fn($s) => ['name' => $s, 'label' => $s === 'FCT' ? 'FCT (Abuja)' : $s, 'served' => self::served($s),
            'areas' => self::SERVED[$s] ?? [], 'all_areas' => Areas::names($s)], $order);
    }

    /** Does a product (comma-separated delivery_zones) deliver to this state? Empty zones = everywhere we serve. */
    public static function delivers(?string $zones, ?string $state): bool
    {
        if (!$state) return true;
        if (!self::served($state)) return false;
        $list = array_filter(array_map('trim', explode(',', (string) $zones)));
        return !$list || in_array($state, $list, true);
    }
}
