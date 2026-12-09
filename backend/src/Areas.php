<?php
declare(strict_types=1);

/**
 * Neighbourhoods we deliver to, with approximate map points (lat, lng) and their LGA / town.
 * Used to find places like "Awoyaya" even when the map search is down, and to price delivery
 * by distance when the customer hasn't dropped an exact pin yet. Add rows as you open new areas.
 */
final class Areas
{
    public const LIST = [
        'Lagos' => [
            // Lekki – Ajah – Ibeju-Lekki – Epe
            ['Lekki Phase 1', 6.4474, 3.4723, 'Eti-Osa'], ['Lekki Phase 2', 6.4530, 3.5080, 'Eti-Osa'], ['Oniru', 6.4300, 3.4440, 'Eti-Osa'],
            ['Ikate', 6.4340, 3.4980, 'Eti-Osa'], ['Elegushi', 6.4310, 3.4910, 'Eti-Osa'], ['Jakande', 6.4370, 3.5080, 'Eti-Osa'],
            ['Agungi', 6.4420, 3.5120, 'Eti-Osa'], ['Osapa London', 6.4370, 3.5280, 'Eti-Osa'], ['Chevron', 6.4390, 3.5340, 'Eti-Osa'],
            ['Igbo Efon', 6.4420, 3.5470, 'Eti-Osa'], ['Ikota', 6.4460, 3.5530, 'Eti-Osa'], ['VGC', 6.4510, 3.5640, 'Eti-Osa'],
            ['Ajah', 6.4680, 3.5730, 'Eti-Osa'], ['Ado', 6.4740, 3.5880, 'Eti-Osa'], ['Badore', 6.4870, 3.6000, 'Eti-Osa'],
            ['Langbasa', 6.4830, 3.5920, 'Eti-Osa'], ['Abraham Adesanya', 6.4650, 3.6050, 'Eti-Osa'], ['Thomas Estate', 6.4690, 3.5990, 'Eti-Osa'],
            ['Sangotedo', 6.4700, 3.6300, 'Eti-Osa'], ['Abijo', 6.4690, 3.6500, 'Ibeju-Lekki'], ['Lakowe', 6.4720, 3.6680, 'Ibeju-Lekki'],
            ['Bogije', 6.4730, 3.6920, 'Ibeju-Lekki'], ['Awoyaya', 6.4690, 3.7150, 'Ibeju-Lekki'], ['Eputu', 6.4700, 3.7300, 'Ibeju-Lekki'],
            ['Eleko', 6.4590, 3.8070, 'Ibeju-Lekki'], ['Ibeju-Lekki', 6.4500, 3.8500, 'Ibeju-Lekki'], ['Lekki Free Trade Zone', 6.4330, 3.9000, 'Ibeju-Lekki'],
            ['Epe', 6.5850, 3.9800, 'Epe'],
            // Island
            ['Victoria Island', 6.4280, 3.4210, 'Eti-Osa'], ['Ikoyi', 6.4500, 3.4350, 'Eti-Osa'], ['Banana Island', 6.4620, 3.4460, 'Eti-Osa'],
            ['Obalende', 6.4480, 3.4030, 'Lagos Island'], ['Lagos Island', 6.4550, 3.3900, 'Lagos Island'], ['Marina', 6.4510, 3.3890, 'Lagos Island'],
            ['Idumota', 6.4600, 3.3880, 'Lagos Island'], ['Eko Atlantic', 6.4100, 3.4100, 'Eti-Osa'],
            // Mainland central
            ['Yaba', 6.5100, 3.3790, 'Lagos Mainland'], ['Akoka', 6.5200, 3.3900, 'Lagos Mainland'], ['Ebute Metta', 6.4850, 3.3800, 'Lagos Mainland'],
            ['Oyingbo', 6.4855, 3.3838, 'Lagos Mainland'], ['Sabo Yaba', 6.5080, 3.3760, 'Lagos Mainland'], ['Surulere', 6.5000, 3.3550, 'Surulere'],
            ['Ojuelegba', 6.5080, 3.3640, 'Surulere'], ['Aguda', 6.4930, 3.3400, 'Surulere'], ['Ijesha', 6.5040, 3.3330, 'Surulere'],
            ['Mushin', 6.5300, 3.3500, 'Mushin'], ['Idi-Araba', 6.5210, 3.3540, 'Mushin'], ['Palmgrove', 6.5450, 3.3700, 'Kosofe'],
            ['Ilupeju', 6.5550, 3.3600, 'Mushin'], ['Somolu', 6.5400, 3.3800, 'Somolu'], ['Bariga', 6.5400, 3.3900, 'Somolu'],
            ['Gbagada', 6.5550, 3.3850, 'Kosofe'], ['Anthony', 6.5650, 3.3700, 'Kosofe'], ['Maryland', 6.5700, 3.3650, 'Kosofe'],
            ['Ogudu', 6.5750, 3.3900, 'Kosofe'], ['Ojota', 6.5850, 3.3800, 'Kosofe'], ['Ketu', 6.5950, 3.3900, 'Kosofe'],
            ['Mile 12', 6.6050, 3.3980, 'Kosofe'], ['Alapere', 6.5900, 3.3950, 'Kosofe'], ['Magodo', 6.6200, 3.3800, 'Kosofe'],
            // Ikeja and north
            ['Ikeja', 6.6000, 3.3500, 'Ikeja'], ['Ikeja GRA', 6.5800, 3.3500, 'Ikeja'], ['Allen Avenue', 6.6000, 3.3550, 'Ikeja'],
            ['Opebi', 6.5950, 3.3650, 'Ikeja'], ['Alausa', 6.6150, 3.3550, 'Ikeja'], ['Oregun', 6.6000, 3.3700, 'Ikeja'],
            ['Agidingbi', 6.6100, 3.3600, 'Ikeja'], ['Ogba', 6.6300, 3.3400, 'Ikeja'], ['Omole', 6.6300, 3.3600, 'Ikeja'],
            ['Ojodu', 6.6400, 3.3700, 'Ikeja'], ['Berger', 6.6450, 3.3750, 'Ikeja'], ['Isheri', 6.6500, 3.3900, 'Kosofe'],
            ['Agege', 6.6200, 3.3200, 'Agege'], ['Ifako', 6.6500, 3.3200, 'Ifako-Ijaiye'], ['Ijaiye', 6.6600, 3.3100, 'Ifako-Ijaiye'],
            ['Abule Egba', 6.6450, 3.2950, 'Alimosho'], ['Iyana Ipaja', 6.6100, 3.2900, 'Alimosho'], ['Ipaja', 6.6100, 3.2700, 'Alimosho'],
            ['Ayobo', 6.6200, 3.2500, 'Alimosho'], ['Egbeda', 6.5900, 3.2900, 'Alimosho'], ['Idimu', 6.5800, 3.2600, 'Alimosho'],
            ['Ikotun', 6.5500, 3.2700, 'Alimosho'], ['Igando', 6.5550, 3.2500, 'Alimosho'], ['Akowonjo', 6.6000, 3.3000, 'Alimosho'],
            ['Ejigbo', 6.5500, 3.3000, 'Oshodi-Isolo'], ['Isolo', 6.5300, 3.3200, 'Oshodi-Isolo'], ['Oshodi', 6.5550, 3.3400, 'Oshodi-Isolo'],
            ['Ajao Estate', 6.5450, 3.3250, 'Oshodi-Isolo'], ['Okota', 6.5100, 3.3100, 'Oshodi-Isolo'], ['Ago Palace', 6.5050, 3.3050, 'Oshodi-Isolo'],
            // Ikorodu
            ['Ikorodu', 6.6200, 3.5100, 'Ikorodu'], ['Agric', 6.6300, 3.4800, 'Ikorodu'], ['Ogolonto', 6.6100, 3.4900, 'Ikorodu'],
            ['Ebute Ikorodu', 6.5950, 3.4950, 'Ikorodu'], ['Igbogbo', 6.6000, 3.5300, 'Ikorodu'], ['Ijede', 6.5700, 3.5900, 'Ikorodu'],
            // West
            ['Festac', 6.4650, 3.2800, 'Amuwo-Odofin'], ['Amuwo Odofin', 6.4700, 3.3000, 'Amuwo-Odofin'], ['Mile 2', 6.4650, 3.3150, 'Amuwo-Odofin'],
            ['Satellite Town', 6.4500, 3.2600, 'Amuwo-Odofin'], ['Ojo', 6.4600, 3.1800, 'Ojo'], ['Okokomaiko', 6.4700, 3.2000, 'Ojo'],
            ['Iyana Iba', 6.4750, 3.2100, 'Ojo'], ['Badagry', 6.4200, 2.8800, 'Badagry'], ['Apapa', 6.4500, 3.3600, 'Apapa'],
            ['Ajegunle', 6.4600, 3.3300, 'Ajeromi-Ifelodun'], ['Orile', 6.4800, 3.3400, 'Surulere'], ['Ijora', 6.4700, 3.3700, 'Apapa'],
        ],
        'FCT' => [
            ['Wuse', 9.0700, 7.4800, 'Abuja Municipal'], ['Wuse 2', 9.0800, 7.4700, 'Abuja Municipal'], ['Garki', 9.0300, 7.4900, 'Abuja Municipal'],
            ['Maitama', 9.0900, 7.5000, 'Abuja Municipal'], ['Asokoro', 9.0400, 7.5200, 'Abuja Municipal'], ['Central Area', 9.0500, 7.4900, 'Abuja Municipal'],
            ['Jabi', 9.0700, 7.4200, 'Abuja Municipal'], ['Utako', 9.0700, 7.4400, 'Abuja Municipal'], ['Wuye', 9.0600, 7.4500, 'Abuja Municipal'],
            ['Katampe', 9.1000, 7.4400, 'Abuja Municipal'], ['Life Camp', 9.0800, 7.4000, 'Abuja Municipal'], ['Gwarinpa', 9.1000, 7.4000, 'Abuja Municipal'],
            ['Dawaki', 9.1200, 7.4400, 'Bwari'], ['Kubwa', 9.1500, 7.3300, 'Bwari'], ['Dutse', 9.1300, 7.4300, 'Bwari'], ['Bwari', 9.2800, 7.3800, 'Bwari'],
            ['Lugbe', 8.9800, 7.3700, 'Abuja Municipal'], ['Lokogoma', 8.9800, 7.4500, 'Abuja Municipal'], ['Apo', 8.9900, 7.5000, 'Abuja Municipal'],
            ['Gudu', 9.0000, 7.4800, 'Abuja Municipal'], ['Galadimawa', 8.9900, 7.4300, 'Abuja Municipal'], ['Karu', 9.0200, 7.5700, 'Abuja Municipal'],
            ['Nyanya', 9.0100, 7.5600, 'Abuja Municipal'], ['Gwagwalada', 8.9400, 7.0800, 'Gwagwalada'], ['Kuje', 8.8800, 7.2300, 'Kuje'],
            ['Abuja', 9.0570, 7.4950, 'Abuja Municipal'],
        ],
        'Oyo' => [
            ['Ibadan', 7.3900, 3.8960, 'Ibadan North'], ['Bodija', 7.4335, 3.9095, 'Ibadan North'], ['UI', 7.4440, 3.9000, 'Ibadan North'],
            ['Agodi', 7.4050, 3.9100, 'Ibadan North'], ['Mokola', 7.4100, 3.8900, 'Ibadan North'], ['Dugbe', 7.3900, 3.8800, 'Ibadan North-West'],
            ['Ring Road', 7.3700, 3.8700, 'Ibadan South-West'], ['Challenge', 7.3500, 3.8800, 'Ibadan South-West'], ['Oluyole', 7.3600, 3.8600, 'Oluyole'],
            ['Apata', 7.3800, 3.8300, 'Ido'], ['Akobo', 7.4400, 3.9500, 'Lagelu'], ['Iwo Road', 7.4100, 3.9300, 'Ibadan North-East'],
            ['Ojoo', 7.4700, 3.9100, 'Akinyele'], ['Moniya', 7.5200, 3.9100, 'Akinyele'], ['Jericho', 7.4000, 3.8700, 'Ibadan North-West'],
            ['Samonda', 7.4250, 3.8950, 'Ibadan North'], ['Ogbomoso', 8.1300, 4.2400, 'Ogbomoso'], ['Oyo', 7.8500, 3.9300, 'Oyo'],
        ],
        'Ogun' => [
            ['Abeokuta', 7.1500, 3.3500, 'Abeokuta South'], ['Sango Ota', 6.6900, 3.2300, 'Ado-Odo/Ota'], ['Ota', 6.6800, 3.2000, 'Ado-Odo/Ota'],
            ['Ijebu-Ode', 6.8200, 3.9200, 'Ijebu-Ode'], ['Mowe', 6.8100, 3.4300, 'Obafemi-Owode'], ['Ibafo', 6.7300, 3.4100, 'Obafemi-Owode'],
            ['Magboro', 6.7100, 3.4000, 'Obafemi-Owode'], ['Arepo', 6.6900, 3.4100, 'Obafemi-Owode'], ['Akute', 6.6700, 3.3700, 'Ifo'],
            ['Ifo', 6.8200, 3.2000, 'Ifo'], ['Sagamu', 6.8400, 3.6500, 'Sagamu'], ['Agbara', 6.5100, 3.1000, 'Ado-Odo/Ota'],
        ],
        'Rivers' => [
            ['Port Harcourt', 4.8200, 7.0300, 'Port Harcourt'], ['GRA', 4.8100, 7.0000, 'Port Harcourt'], ['D-Line', 4.8000, 7.0200, 'Port Harcourt'],
            ['Trans-Amadi', 4.8100, 7.0400, 'Obio-Akpor'], ['Rumuokoro', 4.8700, 7.0000, 'Obio-Akpor'], ['Rumuola', 4.8400, 7.0100, 'Obio-Akpor'],
            ['Ada George', 4.8500, 6.9800, 'Obio-Akpor'], ['Woji', 4.8300, 7.0600, 'Obio-Akpor'], ['Elelenwo', 4.8400, 7.0700, 'Obio-Akpor'],
            ['Choba', 4.8900, 6.9200, 'Obio-Akpor'], ['Rumuodara', 4.8600, 7.0600, 'Obio-Akpor'], ['Eleme', 4.7900, 7.1200, 'Eleme'],
            ['Old GRA', 4.7800, 7.0100, 'Port Harcourt'], ['Mile 1', 4.7900, 7.0000, 'Port Harcourt'],
        ],
        'Enugu' => [
            ['Enugu', 6.4500, 7.5100, 'Enugu North'], ['Independence Layout', 6.4400, 7.5200, 'Enugu East'], ['GRA', 6.4500, 7.5000, 'Enugu North'],
            ['New Haven', 6.4500, 7.5200, 'Enugu North'], ['Trans-Ekulu', 6.4700, 7.5200, 'Enugu East'], ['Abakpa', 6.4900, 7.5300, 'Enugu East'],
            ['Emene', 6.4700, 7.5800, 'Enugu East'], ['Achara Layout', 6.4200, 7.5000, 'Enugu South'], ['Uwani', 6.4300, 7.4900, 'Enugu South'],
            ['Ogui', 6.4400, 7.5000, 'Enugu North'], ['Coal Camp', 6.4300, 7.4900, 'Enugu North'], ['Nsukka', 6.8600, 7.4000, 'Nsukka'],
        ],
    ];

    private static function norm(string $s): string { return preg_replace('/[^a-z0-9]/', '', strtolower($s)); }

    /** Areas whose name (or LGA) matches what the customer typed: "awoy" → Awoyaya, Ibeju-Lekki. */
    public static function search(string $q, ?string $state = null, int $limit = 6): array
    {
        $n = self::norm($q);
        if (strlen($n) < 2) return [];
        $hits = [];
        foreach (self::LIST as $st => $rows) foreach ($rows as [$name, $lat, $lng, $lga]) {
            $a = self::norm($name);
            $score = str_starts_with($a, $n) ? 0 : (str_contains($a, $n) ? 1 : (str_starts_with(self::norm($lga), $n) ? 2 : null));
            if ($score === null) continue;
            if ($state && $st === $state) $score -= 0.5;
            $hits[] = [$score, $st, $name, $lat, $lng, $lga];
        }
        usort($hits, fn($x, $y) => [$x[0], $x[2]] <=> [$y[0], $y[2]]);
        return array_map(fn($h) => ['name' => $h[2], 'state' => $h[1], 'lat' => $h[3], 'lng' => $h[4], 'lga' => $h[5]], array_slice($hits, 0, $limit));
    }

    /** Best known point for an address without a pin: its area, then its city/town, then the state's main city. */
    public static function point(?string $state, ?string ...$names): ?array
    {
        if (!$state || !isset(self::LIST[$state])) return null;
        foreach ($names as $name) {
            if (!$name) continue;
            $n = self::norm($name);
            foreach (self::LIST[$state] as [$a, $lat, $lng]) if (self::norm($a) === $n) return ['lat' => $lat, 'lng' => $lng, 'exact' => false];
        }
        $main = ['Lagos' => 'Yaba', 'FCT' => 'Abuja', 'Oyo' => 'Ibadan', 'Ogun' => 'Abeokuta', 'Rivers' => 'Port Harcourt', 'Enugu' => 'Enugu'][$state] ?? null;
        foreach (self::LIST[$state] as [$a, $lat, $lng]) if ($a === $main) return ['lat' => $lat, 'lng' => $lng, 'exact' => false, 'rough' => true];
        return null;
    }

    /** The delivery area closest to a GPS point, if one is within $maxKm. */
    public static function nearest(float $lat, float $lng, float $maxKm = 60): ?array
    {
        $best = null; $bestD = $maxKm;
        foreach (self::LIST as $st => $rows) foreach ($rows as [$name, $alat, $alng, $lga]) {
            $dy = ($alat - $lat) * 111.0; $dx = ($alng - $lng) * 111.0 * cos(deg2rad($lat));
            $d = sqrt($dx * $dx + $dy * $dy);
            if ($d < $bestD) { $bestD = $d; $best = ['name' => $name, 'lga' => $lga, 'state' => $st, 'km' => round($d, 1)]; }
        }
        return $best;
    }

    public static function names(string $state): array { return array_column(self::LIST[$state] ?? [], 0); }
}
