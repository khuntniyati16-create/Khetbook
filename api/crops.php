<?php
require __DIR__ . '/lib/db.php';
$uid = require_login();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
  $farmId = (int)($_GET['farm_id'] ?? 0);

  /* ── Auto Status Update (crop automation) ──
     Before returning crops, promote any 'Growing' crop whose expected
     harvest window has passed (planted_on + crop_reference.avg_duration_days
     <= today) to 'Ready to Harvest'. Matched by crop name (case-insensitive)
     against crop_reference — crops with no matching reference entry are
     left untouched since their duration is unknown. This only ever moves
     Growing -> Ready to Harvest; it never touches Harvesting/Sold crops,
     so it can't undo manual progress made on the Harvest page. Safe to
     run on every request (idempotent). */
  $autoUpdateSql = "UPDATE crops c
    JOIN crop_reference cr ON LOWER(cr.crop_name) COLLATE utf8mb4_unicode_ci = LOWER(c.name) COLLATE utf8mb4_unicode_ci
    JOIN farms f ON f.id = c.farm_id
    SET c.status = 'Ready to Harvest'
    WHERE f.user_id = ?
      AND c.status = 'Growing'
      AND c.planted_on IS NOT NULL
      AND DATE_ADD(c.planted_on, INTERVAL cr.avg_duration_days DAY) <= CURDATE()";
  $pdo->prepare($autoUpdateSql)->execute([$uid]);

  if ($farmId) {
    require_farm_owner($uid, $farmId);
    $s = $pdo->prepare('SELECT c.*, f.farm_name FROM crops c JOIN farms f ON f.id=c.farm_id WHERE c.farm_id = ? ORDER BY c.id DESC');
    $s->execute([$farmId]);
  } else {
    $s = $pdo->prepare('SELECT c.*, f.farm_name FROM crops c JOIN farms f ON f.id=c.farm_id WHERE f.user_id = ? ORDER BY c.id DESC');
    $s->execute([$uid]);
  }
  json_out(['crops' => $s->fetchAll()]);
}
if ($method === 'POST') {
  $b = body_json();
  $farmId = (int)($b['farm_id'] ?? 0);
  require_farm_owner($uid, $farmId);
  if (!trim($b['name'] ?? '')) json_out(['error' => 'Crop name required'], 400);
  $s = $pdo->prepare('INSERT INTO crops (farm_id,name,planted_on,harvest_on,area_acres,seed_cost,expected_yield,status,notes) VALUES (?,?,?,?,?,?,?,?,?)');
  $s->execute([$farmId, $b['name'], $b['planted_on'] ?: null, $b['harvest_on'] ?: null,
    (float)($b['area_acres'] ?? 0), (float)($b['seed_cost'] ?? 0),
    (float)($b['expected_yield'] ?? 0), $b['status'] ?? 'Growing', $b['notes'] ?? '']);
  json_out(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
}
if ($method === 'PUT') {
  // Used only by the Harvest Management page to record actual harvest
  // quantity/date (and optionally mark a crop as Sold after a sale).
  // Does not touch any field used by the existing Add-Crop flow.
  $b = body_json();
  $id = (int)($b['id'] ?? 0);
  $s = $pdo->prepare('SELECT c.id FROM crops c JOIN farms f ON f.id=c.farm_id WHERE c.id=? AND f.user_id=?');
  $s->execute([$id, $uid]);
  if (!$s->fetch()) json_out(['error' => 'Crop not found'], 404);
  /* Fields are optional so one call can do just what it needs:
       add_quantity     -> ADDS to the crop's running harvest total
                           (several pickings of the same crop add up
                           instead of the last one replacing the rest)
       harvest_quantity -> sets the total to an exact value (legacy)
       harvest_on       -> harvest date (kept as-is when not sent)
       status           -> new status (kept as-is when not sent)      */
  $set = []; $args = [];
  if (array_key_exists('add_quantity', $b)) {
    $add = (float)$b['add_quantity'];
    if ($add <= 0) json_out(['error' => 'Harvest quantity must be more than 0'], 400);
    $set[] = 'harvest_quantity = COALESCE(harvest_quantity, 0) + ?'; $args[] = $add;
  } elseif (array_key_exists('harvest_quantity', $b)) {
    $set[] = 'harvest_quantity = ?'; $args[] = (float)$b['harvest_quantity'];
  }
  // Edit-crop form (Crops page): name, planting date, area, seed cost, expected yield, notes
  if (array_key_exists('name', $b)) {
    $nm = trim((string)$b['name']);
    if ($nm === '') json_out(['error' => 'Crop name required'], 400);
    $set[] = 'name = ?';           $args[] = $nm;
    $set[] = 'planted_on = ?';     $args[] = ($b['planted_on'] ?? '') ?: null;
    $set[] = 'area_acres = ?';     $args[] = (float)($b['area_acres'] ?? 0);
    $set[] = 'seed_cost = ?';      $args[] = (float)($b['seed_cost'] ?? 0);
    $set[] = 'expected_yield = ?'; $args[] = (float)($b['expected_yield'] ?? 0);
    $set[] = 'notes = ?';          $args[] = (string)($b['notes'] ?? '');
  }
  if (!empty($b['harvest_on'])) { $set[] = 'harvest_on = ?'; $args[] = $b['harvest_on']; }
  if (!empty($b['status']))     { $set[] = 'status = ?';     $args[] = $b['status']; }
  if (!$set) json_out(['error' => 'Nothing to update'], 400);
  $old = $pdo->prepare('SELECT COALESCE(harvest_quantity,0) FROM crops WHERE id = ?');
  $old->execute([$id]);
  $oldQty = (float)$old->fetchColumn();
  $args[] = $id;
  $pdo->prepare('UPDATE crops SET ' . implode(', ', $set) . ' WHERE id = ?')->execute($args);
  $s = $pdo->prepare('SELECT harvest_quantity FROM crops WHERE id = ?');
  $s->execute([$id]);
  $newQty = (float)$s->fetchColumn();
  // Whatever was added to the harvest total also goes into Inventory stock.
  crop_stock_add($pdo, $id, $newQty - $oldQty);
  json_out(['ok' => true, 'harvest_quantity' => $newQty]);
}
if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  $s = $pdo->prepare('DELETE c FROM crops c JOIN farms f ON f.id=c.farm_id WHERE c.id = ? AND f.user_id = ?');
  $s->execute([$id, $uid]);
  json_out(['ok' => true]);
}
json_out(['error' => 'Method not allowed'], 405);
