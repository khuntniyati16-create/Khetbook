<?php
/* KhetBook — Soil-type based Crop Suggestion API
   Simple rule-based logic (no ML): farms.soil_type + current-month
   season → 2-3 suitable crops from crop_reference. Session-auth via
   require_login(), same pattern as every other endpoint. Read-only,
   purely additive (new table crop_reference only). */
require __DIR__ . '/lib/db.php';
$uid = require_login();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method !== 'GET') json_out(['error' => 'Method not allowed'], 405);

$farmId = (int)($_GET['farm_id'] ?? 0);
if (!$farmId) json_out(['error' => 'farm_id required'], 400);
require_farm_owner($uid, $farmId);

$s = $pdo->prepare('SELECT soil_type, irrigation FROM farms WHERE id = ?');
$s->execute([$farmId]);
$farm = $s->fetch();
if (!$farm) json_out(['error' => 'Farm not found'], 404);

$soil = trim($farm['soil_type'] ?? '');

/* Season is derived from the current month — the well-known Indian
   cropping calendar: Kharif (monsoon, Jun-Oct), Rabi (winter, Nov-Feb),
   Zaid (summer, Mar-May). */
function currentSeason(): string {
  $m = (int)date('n');
  if ($m >= 6 && $m <= 10) return 'Kharif';
  if ($m == 11 || $m == 12 || $m <= 2) return 'Rabi';
  return 'Zaid';
}
$season = currentSeason();

$suggestions = [];
if ($soil) {
  // Match crops whose suitable_soil list contains this farm's soil type
  // AND whose suitable_season list contains the current season.
  $sql = "SELECT * FROM crop_reference
          WHERE FIND_IN_SET(?, REPLACE(suitable_soil, ', ', ',')) > 0
            AND FIND_IN_SET(?, REPLACE(suitable_season, ', ', ',')) > 0
          ORDER BY avg_duration_days ASC
          LIMIT 3";
  $st = $pdo->prepare($sql);
  $st->execute([$soil, $season]);
  $suggestions = $st->fetchAll();

  // Fallback: if nothing matches this season, relax the season filter
  // so the farmer still sees soil-appropriate options.
  if (!$suggestions) {
    $st = $pdo->prepare("SELECT * FROM crop_reference
                          WHERE FIND_IN_SET(?, REPLACE(suitable_soil, ', ', ',')) > 0
                          ORDER BY avg_duration_days ASC LIMIT 3");
    $st->execute([$soil]);
    $suggestions = $st->fetchAll();
  }
}

json_out([
  'soil_type' => $soil,
  'season'    => $season,
  'suggestions' => $suggestions,
]);
