<?php
require __DIR__ . '/lib/db.php';
$uid = require_login();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
  $farmId = (int)($_GET['farm_id'] ?? 0);
  if ($farmId) {
    require_farm_owner($uid, $farmId);
    $s = $pdo->prepare('SELECT i.*, f.farm_name FROM incomes i JOIN farms f ON f.id=i.farm_id WHERE i.farm_id = ? ORDER BY i.sold_on DESC, i.id DESC');
    $s->execute([$farmId]);
  } else {
    $s = $pdo->prepare('SELECT i.*, f.farm_name FROM incomes i JOIN farms f ON f.id=i.farm_id WHERE f.user_id = ? ORDER BY i.sold_on DESC, i.id DESC');
    $s->execute([$uid]);
  }
  json_out(['incomes' => $s->fetchAll()]);
}
if ($method === 'POST') {
  $b = body_json();
  $farmId = (int)($b['farm_id'] ?? 0);
  require_farm_owner($uid, $farmId);
  $qty   = (float)($b['quantity']   ?? 0);
  $price = (float)($b['unit_price'] ?? 0);
  $total = (float)($b['total'] ?? 0);
  if ($total <= 0) $total = $qty * $price;
  if ($total <= 0 || !($b['sold_on'] ?? null)) json_out(['error' => 'Total & date required'], 400);
  $s = $pdo->prepare('INSERT INTO incomes (farm_id,crop,quantity,unit_price,total,buyer,sold_on) VALUES (?,?,?,?,?,?,?)');
  $s->execute([$farmId, $b['crop'] ?? '', $qty, $price, $total, $b['buyer'] ?? '', $b['sold_on']]);
  crop_stock_sale($pdo, $farmId, (string)($b['crop'] ?? ''), $qty, -1); // sold produce leaves Inventory
  json_out(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
}
if ($method === 'PUT') {
  $b = body_json();
  $id = (int)($b['id'] ?? 0);
  $g = $pdo->prepare('SELECT i.* FROM incomes i JOIN farms f ON f.id=i.farm_id WHERE i.id = ? AND f.user_id = ?');
  $g->execute([$id, $uid]);
  $old = $g->fetch();
  if (!$old) json_out(['error' => 'Income record not found'], 404);
  $qty   = (float)($b['quantity']   ?? 0);
  $price = (float)($b['unit_price'] ?? 0);
  $total = (float)($b['total'] ?? 0);
  if ($total <= 0) $total = $qty * $price;
  if ($total <= 0 || !($b['sold_on'] ?? null)) json_out(['error' => 'Total & date required'], 400);
  crop_stock_sale($pdo, (int)$old['farm_id'], (string)$old['crop'], (float)$old['quantity'], +1);   // undo old sale
  $pdo->prepare('UPDATE incomes SET crop=?, quantity=?, unit_price=?, total=?, buyer=?, sold_on=? WHERE id=?')
      ->execute([$b['crop'] ?? '', $qty, $price, $total, $b['buyer'] ?? '', $b['sold_on'], $id]);
  crop_stock_sale($pdo, (int)$old['farm_id'], (string)($b['crop'] ?? ''), $qty, -1);                 // apply new sale
  json_out(['ok' => true]);
}
if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  $g = $pdo->prepare('SELECT i.farm_id, i.crop, i.quantity FROM incomes i JOIN farms f ON f.id=i.farm_id WHERE i.id = ? AND f.user_id = ?');
  $g->execute([$id, $uid]);
  $gone = $g->fetch();
  $s = $pdo->prepare('DELETE i FROM incomes i JOIN farms f ON f.id=i.farm_id WHERE i.id = ? AND f.user_id = ?');
  $s->execute([$id, $uid]);
  if ($gone) crop_stock_sale($pdo, (int)$gone['farm_id'], (string)$gone['crop'], (float)$gone['quantity'], +1); // deleted sale -> stock back
  json_out(['ok' => true]);
}
json_out(['error' => 'Method not allowed'], 405);
