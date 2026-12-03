<?php
// admin/api/market.php — Full CRUD for market_prices, admin-only.
require __DIR__ . '/lib/admin_db.php';
$adminId = require_admin();

$pdo    = db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
  $where  = [];
  $params = [];
  if (!empty($_GET['crop']))   { $where[] = 'crop_name LIKE ?';   $params[] = '%' . $_GET['crop'] . '%'; }
  if (!empty($_GET['market'])) { $where[] = 'market_name = ?';    $params[] = $_GET['market']; }
  if (!empty($_GET['state']))  { $where[] = 'state = ?';          $params[] = $_GET['state']; }
  if (!empty($_GET['id']))     { $where[] = 'id = ?';             $params[] = (int)$_GET['id']; }
  // Admin sees BOTH active and disabled entries (no is_active filter).

  $sql = 'SELECT * FROM market_prices';
  if ($where) $sql .= ' WHERE ' . implode(' AND ', $where);
  $sql .= ' ORDER BY crop_name ASC, market_name ASC';

  $s = $pdo->prepare($sql);
  $s->execute($params);
  json_out(['market_prices' => $s->fetchAll()]);
}

if ($method === 'POST') {
  $b = body_json();
  $crop   = trim($b['crop_name']   ?? '');
  $market = trim($b['market_name'] ?? '');
  $state  = trim($b['state']       ?? '');
  $min    = (float)($b['min_price'] ?? 0);
  $max    = (float)($b['max_price'] ?? 0);
  $unit   = trim($b['unit'] ?? '') ?: 'per quintal';
  $image  = trim($b['image_url'] ?? '') ?: null;
  $active = isset($b['is_active']) ? (int)!!$b['is_active'] : 1;

  if (!$crop || !$market || !$state) json_out(['error' => 'Crop, Market and State are required'], 400);
  if ($max < $min) json_out(['error' => 'Max price cannot be less than Min price'], 400);
  $avg = round(($min + $max) / 2, 2);

  $s = $pdo->prepare('INSERT INTO market_prices
    (crop_name, image_url, market_name, state, min_price, max_price, avg_price, unit, is_active)
    VALUES (?,?,?,?,?,?,?,?,?)');
  $s->execute([$crop, $image, $market, $state, $min, $max, $avg, $unit, $active]);
  json_out(['ok' => true, 'id' => $pdo->lastInsertId()]);
}

if ($method === 'PUT') {
  $b  = body_json();
  $id = (int)($b['id'] ?? 0);
  if (!$id) json_out(['error' => 'Missing id'], 400);

  $s = $pdo->prepare('SELECT * FROM market_prices WHERE id = ?');
  $s->execute([$id]);
  $row = $s->fetch();
  if (!$row) json_out(['error' => 'Market price not found'], 404);

  $crop   = array_key_exists('crop_name', $b)   ? trim($b['crop_name'])   : $row['crop_name'];
  $market = array_key_exists('market_name', $b) ? trim($b['market_name']) : $row['market_name'];
  $state  = array_key_exists('state', $b)       ? trim($b['state'])       : $row['state'];
  $image  = array_key_exists('image_url', $b)   ? trim($b['image_url'])   : $row['image_url'];
  $unit   = array_key_exists('unit', $b)        ? trim($b['unit'])        : $row['unit'];
  $min    = array_key_exists('min_price', $b)   ? (float)$b['min_price']  : (float)$row['min_price'];
  $max    = array_key_exists('max_price', $b)   ? (float)$b['max_price']  : (float)$row['max_price'];
  $active = array_key_exists('is_active', $b)   ? (int)!!$b['is_active']  : (int)$row['is_active'];

  if (!$crop || !$market || !$state) json_out(['error' => 'Crop, Market and State are required'], 400);
  if ($max < $min) json_out(['error' => 'Max price cannot be less than Min price'], 400);
  $avg = round(($min + $max) / 2, 2);

  $s = $pdo->prepare('UPDATE market_prices SET
    crop_name=?, image_url=?, market_name=?, state=?, min_price=?, max_price=?, avg_price=?, unit=?, is_active=?
    WHERE id=?');
  $s->execute([$crop, $image, $market, $state, $min, $max, $avg, $unit, $active, $id]);
  json_out(['ok' => true]);
}

if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  if (!$id) json_out(['error' => 'Missing id'], 400);
  $s = $pdo->prepare('DELETE FROM market_prices WHERE id = ?');
  $s->execute([$id]);
  json_out(['ok' => true]);
}

json_out(['error' => 'Method not allowed'], 405);
