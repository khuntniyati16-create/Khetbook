<?php
/* KhetBook — Crop Reference list API
   Read-only. Returns every crop in crop_reference (name + average
   growing duration in days). Used by the Add Crop form for:
     1) Crop-name autocomplete (avoids spelling mistakes / mismatches)
     2) Auto-calculating the expected harvest date as the farmer types
   Session-auth via require_login(), same pattern as every other
   endpoint. Purely additive — reads the existing crop_reference
   table (already populated for the Soil-type Crop Suggestion
   feature), no new table, no existing table touched. */
require __DIR__ . '/lib/db.php';
require_login();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(['error' => 'Method not allowed'], 405);

$rows = db()->query('SELECT crop_name, avg_duration_days FROM crop_reference ORDER BY crop_name')->fetchAll();
json_out(['crop_reference' => $rows]);
