<?php
// admin/api/farms.php — admin CRUD for ALL farmers' farms.
// GET (all, or ?id=) | PUT (edit) | DELETE ?id= (also removes its crops/expenses/income via FK cascade)
require __DIR__ . '/lib/admin_db.php';
require_admin();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
  $sql = "SELECT f.id, f.user_id, f.farm_name, f.location, f.area_acres, f.soil_type, f.irrigation, f.notes, f.created_at,
            CONCAT(u.first_name,' ',u.last_name) AS owner_name, u.email AS owner_email,
            (SELECT COUNT(*) FROM crops c WHERE c.farm_id=f.id) AS crop_count,
            (SELECT COALESCE(SUM(e.amount),0) FROM expenses e WHERE e.farm_id=f.id) AS total_expenses,
            (SELECT COALESCE(SUM(i.total),0) FROM incomes i WHERE i.farm_id=f.id) AS total_income
          FROM farms f JOIN users u ON u.id=f.user_id";
  $params = [];
  if (!empty($_GET['id'])) { $sql .= ' WHERE f.id = ?'; $params[] = (int)$_GET['id']; }
  $s = $pdo->prepare($sql . ' ORDER BY f.created_at DESC');
  $s->execute($params);
  json_out(['farms' => $s->fetchAll()]);
}
if ($method === 'PUT') {
  $b = body_json();
  $id = (int)($b['id'] ?? 0);
  $name = trim($b['farm_name'] ?? '');
  if (!$id) json_out(['error' => 'Missing id'], 400);
  if ($name === '') json_out(['error' => 'Farm name required'], 400);
  $s = $pdo->prepare('SELECT id FROM farms WHERE id=?'); $s->execute([$id]);
  if (!$s->fetch()) json_out(['error' => 'Farm not found'], 404);
  $pdo->prepare('UPDATE farms SET farm_name=?, location=?, area_acres=?, soil_type=?, irrigation=?, notes=? WHERE id=?')
      ->execute([$name, trim($b['location'] ?? ''), (float)($b['area_acres'] ?? 0),
                 trim($b['soil_type'] ?? ''), trim($b['irrigation'] ?? ''), trim($b['notes'] ?? ''), $id]);
  json_out(['ok' => true]);
}
if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  if (!$id) json_out(['error' => 'Missing id'], 400);
  $pdo->prepare('DELETE FROM farms WHERE id=?')->execute([$id]);
  json_out(['ok' => true]);
}
json_out(['error' => 'Method not allowed'], 405);
