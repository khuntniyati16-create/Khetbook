<?php
/* KhetBook — Inventory Management API
   Session-auth via require_login(), same pattern as farms.php /
   crops.php / expenses.php. Purely additive — new
   table `inventory` only, no existing table touched. */
require __DIR__ . '/lib/db.php';
$uid = require_login();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

$VALID_CATEGORIES = ['seed', 'fertilizer', 'pesticide', 'other', 'harvest'];

if ($method === 'GET') {
  $farmId = (int)($_GET['farm_id'] ?? 0);
  $lowStockOnly = isset($_GET['low_stock']);

  $where  = [];
  $params = [];

  if ($farmId) {
    require_farm_owner($uid, $farmId);
    $where[]  = 'i.farm_id = ?';
    $params[] = $farmId;
  } else {
    $where[] = 'f.user_id = ?';
    $params[] = $uid;
  }

  if ($lowStockOnly) {
    $where[] = 'i.quantity < i.low_stock_threshold';
  }

  $sql = 'SELECT i.*, f.farm_name
          FROM inventory i
          JOIN farms f ON f.id = i.farm_id
          WHERE ' . implode(' AND ', $where) . '
          ORDER BY i.quantity < i.low_stock_threshold DESC, i.item_name ASC';
  $s = $pdo->prepare($sql);
  $s->execute($params);
  json_out(['inventory' => $s->fetchAll()]);
}

if ($method === 'POST') {
  $b = body_json();
  $farmId = (int)($b['farm_id'] ?? 0);
  require_farm_owner($uid, $farmId);

  $itemName = trim($b['item_name'] ?? '');
  if (!$itemName) json_out(['error' => 'Item name required'], 400);

  $category = $b['category'] ?? 'other';
  if (!in_array($category, $VALID_CATEGORIES, true)) $category = 'other';

  $s = $pdo->prepare('INSERT INTO inventory (farm_id, item_name, category, quantity, unit, low_stock_threshold, purchase_date, cost)
                       VALUES (?,?,?,?,?,?,?,?)');
  $s->execute([
    $farmId, $itemName, $category,
    (float)($b['quantity'] ?? 0),
    trim($b['unit'] ?? 'kg') ?: 'kg',
    (float)($b['low_stock_threshold'] ?? 5),
    $b['purchase_date'] ?: null,
    (float)($b['cost'] ?? 0),
  ]);
  json_out(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
}

if ($method === 'PUT') {
  $b = body_json();
  $id = (int)($b['id'] ?? 0);

  $s = $pdo->prepare('SELECT i.* FROM inventory i JOIN farms f ON f.id=i.farm_id WHERE i.id=? AND f.user_id=?');
  $s->execute([$id, $uid]);
  $existing = $s->fetch();
  if (!$existing) json_out(['error' => 'Inventory item not found'], 404);

  $itemName = trim($b['item_name'] ?? $existing['item_name']);
  if (!$itemName) json_out(['error' => 'Item name required'], 400);

  $category = $b['category'] ?? $existing['category'];
  if (!in_array($category, $VALID_CATEGORIES, true)) $category = 'other';

  $s = $pdo->prepare('UPDATE inventory SET item_name=?, category=?, quantity=?, unit=?, low_stock_threshold=?, purchase_date=?, cost=? WHERE id=?');
  $s->execute([
    $itemName, $category,
    (float)($b['quantity'] ?? $existing['quantity']),
    trim($b['unit'] ?? $existing['unit']) ?: $existing['unit'],
    (float)($b['low_stock_threshold'] ?? $existing['low_stock_threshold']),
    array_key_exists('purchase_date', $b) ? ($b['purchase_date'] ?: null) : $existing['purchase_date'],
    (float)($b['cost'] ?? $existing['cost']),
    $id,
  ]);
  json_out(['ok' => true]);
}

if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  $s = $pdo->prepare('DELETE i FROM inventory i JOIN farms f ON f.id = i.farm_id WHERE i.id = ? AND f.user_id = ?');
  $s->execute([$id, $uid]);
  json_out(['ok' => true]);
}

json_out(['error' => 'Method not allowed'], 405);
