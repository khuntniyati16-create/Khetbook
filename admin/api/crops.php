<?php
// admin/api/crops.php — admin CRUD for ALL crops across every farm.
require __DIR__ . '/lib/admin_db.php';
require_admin();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

function valid_date($v) { $v = trim((string)$v); return preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : null; }

if ($method === 'GET') {
  $sql = "SELECT c.*, f.farm_name, CONCAT(u.first_name,' ',u.last_name) AS owner_name
          FROM crops c JOIN farms f ON f.id=c.farm_id JOIN users u ON u.id=f.user_id";
  $params = [];
  if (!empty($_GET['id'])) { $sql .= ' WHERE c.id = ?'; $params[] = (int)$_GET['id']; }
  elseif (!empty($_GET['harvest'])) { $sql .= " WHERE c.status IN ('Ready to Harvest','Harvesting','Sold') OR c.harvest_quantity > 0"; }
  $s = $pdo->prepare($sql . ' ORDER BY c.id DESC');
  $s->execute($params);
  json_out(['crops' => $s->fetchAll()]);
}
if ($method === 'PUT') {
  $b = body_json();
  $id = (int)($b['id'] ?? 0);
  if (!$id) json_out(['error' => 'Missing id'], 400);
  $s = $pdo->prepare('SELECT * FROM crops WHERE id=?'); $s->execute([$id]);
  $old = $s->fetch();
  if (!$old) json_out(['error' => 'Crop not found'], 404);
  $g = fn($k) => array_key_exists($k, $b) ? $b[$k] : $old[$k];   // only overwrite what was sent
  $name = trim((string)$g('name'));
  if ($name === '') json_out(['error' => 'Crop name required'], 400);
  $status = trim((string)$g('status')) ?: 'Growing';
  $pdo->prepare('UPDATE crops SET name=?, planted_on=?, harvest_on=?, area_acres=?, seed_cost=?, expected_yield=?, harvest_quantity=?, status=?, notes=? WHERE id=?')
      ->execute([$name, valid_date($g('planted_on') ?? ''), valid_date($g('harvest_on') ?? ''),
                 (float)$g('area_acres'), (float)$g('seed_cost'), (float)$g('expected_yield'),
                 (float)$g('harvest_quantity'), $status, trim((string)$g('notes')), $id]);
  // keep Inventory (harvest stock) in step with the harvested quantity
  $delta = (float)$g('harvest_quantity') - (float)$old['harvest_quantity'];
  if ($delta != 0.0) crop_stock_add($pdo, $id, $delta);
  json_out(['ok' => true]);
}
if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  if (!$id) json_out(['error' => 'Missing id'], 400);
  $pdo->prepare('DELETE FROM crops WHERE id=?')->execute([$id]);
  json_out(['ok' => true]);
}
json_out(['error' => 'Method not allowed'], 405);
