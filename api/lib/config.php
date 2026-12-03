<?php
// api/lib/config.php — edit these to match your MySQL install
return [
  'db_host' => 'sql107.infinityfree.com',
  'db_name' => 'if0_43541133_farm_manage',
  'db_user' => 'if0_43541133',
  'db_pass' => 'ksgScSYg0tKg',
   'db_port' => 3306,
  // Weather Widget (api/weather.php).
  // Works WITHOUT any key (uses free Open-Meteo, location comes from the
  // farm's "location" field). Optional: paste an OpenWeatherMap key here
  // (https://openweathermap.org/api) to use that service instead.
  'weather_api_key' => '',
];
