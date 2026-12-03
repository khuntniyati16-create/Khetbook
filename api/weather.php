<?php
/* KhetBook — Weather Widget API
   Works out of the box with NO API key: uses Open-Meteo (free, no signup)
   and geocodes farms.location automatically. If an OpenWeatherMap key is
   set in api/lib/config.php, that is used instead.
   One row per farm per day is cached in `weather_log`, so the weather
   service is called at most once a day per farm.
   Session-auth via require_login(), same as every other endpoint. */
require __DIR__ . '/lib/db.php';
$uid = require_login();
$pdo = db();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(['error' => 'Method not allowed'], 405);

$farmId = (int)($_GET['farm_id'] ?? 0);
if (!$farmId) json_out(['error' => 'farm_id required'], 400);
require_farm_owner($uid, $farmId);

$cfg    = require __DIR__ . '/lib/config.php';
$apiKey = trim($cfg['weather_api_key'] ?? '');

/* Make sure the table has the humidity / wind columns (older databases
   created before this update won't have them). Safe to run every time. */
function ensure_weather_columns(PDO $pdo): void {
  foreach (['humidity' => 'INT DEFAULT NULL', 'wind' => 'DECIMAL(6,2) DEFAULT NULL'] as $col => $def) {
    $has = $pdo->query("SHOW COLUMNS FROM weather_log LIKE '$col'")->fetch();
    if (!$has) $pdo->exec("ALTER TABLE weather_log ADD COLUMN $col $def");
  }
}
ensure_weather_columns($pdo);

/* Small HTTP GET helper: cURL if available, otherwise file_get_contents. */
function http_get_json(string $url): ?array {
  $raw = false;
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT        => 8,
      CURLOPT_CONNECTTIMEOUT => 5,
      CURLOPT_SSL_VERIFYPEER => false, // XAMPP on Windows often has no CA bundle
      CURLOPT_USERAGENT      => 'KhetBook/1.0',
    ]);
    $raw = curl_exec($ch);
    curl_close($ch);
  }
  if ($raw === false || $raw === null) {
    $ctx = stream_context_create([
      'http' => ['timeout' => 8, 'user_agent' => 'KhetBook/1.0'],
      'ssl'  => ['verify_peer' => false, 'verify_peer_name' => false],
    ]);
    $raw = @file_get_contents($url, false, $ctx);
  }
  if ($raw === false || $raw === null) return null;
  $data = json_decode($raw, true);
  return is_array($data) ? $data : null;
}

/* Open-Meteo weather_code -> readable text (words match the dashboard icons). */
function wmo_text(int $c): string {
  if ($c === 0) return 'Clear sky';
  if ($c === 1) return 'Mainly clear';
  if ($c === 2) return 'Partly cloudy';
  if ($c === 3) return 'Overcast clouds';
  if (in_array($c, [45, 48])) return 'Fog';
  if (in_array($c, [51, 53, 55, 56, 57])) return 'Drizzle';
  if (in_array($c, [61, 63, 65, 66, 67, 80, 81, 82])) return 'Rain';
  if (in_array($c, [71, 73, 75, 77, 85, 86])) return 'Snow';
  if (in_array($c, [95, 96, 99])) return 'Thunderstorm';
  return 'Cloudy';
}

$today = date('Y-m-d');

// 1) Serve from cache if today's weather was already fetched for this farm.
$s = $pdo->prepare('SELECT * FROM weather_log WHERE farm_id = ? AND date = ?');
$s->execute([$farmId, $today]);
$cached = $s->fetch();
if ($cached) {
  $cached['temp']     = (float)$cached['temp'];
  $cached['rainfall'] = (float)$cached['rainfall'];
  $cached['wind']     = $cached['wind'] !== null ? (float)$cached['wind'] : null;
  json_out(['cached' => true, 'weather' => $cached]);
}

$s = $pdo->prepare('SELECT location FROM farms WHERE id = ?');
$s->execute([$farmId]);
$farm     = $s->fetch();
$location = trim($farm['location'] ?? '');
if (!$location) json_out(['error' => 'This farm has no location set. Edit the farm and add a village/city.'], 200);

$temp = $rainfall = $humidity = $wind = null;
$condition = 'Unknown';
$source = '';

if ($apiKey) {
  // 2a) OpenWeatherMap (only when a key is configured)
  $source = 'OpenWeatherMap';
  $url  = 'https://api.openweathermap.org/data/2.5/weather?q=' . urlencode($location . ',IN')
        . '&units=metric&appid=' . urlencode($apiKey);
  $data = http_get_json($url);
  if ($data === null) json_out(['error' => 'Could not reach weather service'], 200);
  if (empty($data['main'])) json_out(['error' => $data['message'] ?? 'Weather lookup failed for this location'], 200);
  $temp      = (float)($data['main']['temp'] ?? 0);
  $condition = $data['weather'][0]['description'] ?? 'Unknown';
  $rainfall  = (float)($data['rain']['1h'] ?? 0);
  $humidity  = (int)($data['main']['humidity'] ?? 0);
  $wind      = round(((float)($data['wind']['speed'] ?? 0)) * 3.6, 1); // m/s -> km/h
} else {
  // 2b) Open-Meteo — no API key needed.
  $source = 'Open-Meteo';
  // "Surat, Gujarat" -> search for "Surat"
  $place = trim(explode(',', $location)[0]);
  $geo = http_get_json('https://geocoding-api.open-meteo.com/v1/search?name=' . urlencode($place)
       . '&count=1&language=en&format=json&countryCode=IN');
  if ($geo === null) json_out(['error' => 'Could not reach weather service'], 200);
  if (empty($geo['results'][0])) json_out(['error' => "Could not find \"$place\" on the map. Try the nearest city name in the farm location."], 200);
  $lat = $geo['results'][0]['latitude'];
  $lon = $geo['results'][0]['longitude'];

  $w = http_get_json('https://api.open-meteo.com/v1/forecast?latitude=' . $lat . '&longitude=' . $lon
     . '&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m'
     . '&wind_speed_unit=kmh&timezone=auto');
  if ($w === null || empty($w['current'])) json_out(['error' => 'Weather lookup failed for this location'], 200);

  $cur       = $w['current'];
  $temp      = (float)($cur['temperature_2m'] ?? 0);
  $humidity  = (int)($cur['relative_humidity_2m'] ?? 0);
  $rainfall  = (float)($cur['precipitation'] ?? 0);
  $wind      = (float)($cur['wind_speed_10m'] ?? 0);
  $condition = wmo_text((int)($cur['weather_code'] ?? 0));
}

// 3) Cache it for the rest of today.
$s = $pdo->prepare('INSERT INTO weather_log (farm_id, date, temp, rainfall, humidity, wind, `condition`) VALUES (?,?,?,?,?,?,?)
                    ON DUPLICATE KEY UPDATE temp=VALUES(temp), rainfall=VALUES(rainfall),
                      humidity=VALUES(humidity), wind=VALUES(wind), `condition`=VALUES(`condition`)');
$s->execute([$farmId, $today, $temp, $rainfall, $humidity, $wind, $condition]);

json_out(['cached' => false, 'source' => $source, 'weather' => [
  'farm_id'   => $farmId,
  'date'      => $today,
  'temp'      => $temp,
  'rainfall'  => $rainfall,
  'condition' => $condition,
  'humidity'  => $humidity,
  'wind'      => $wind,
]]);
