<?php
require __DIR__ . '/lib/db.php';
$uid = require_login();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
  $farmId = (int)($_GET['farm_id'] ?? 0);
  if ($farmId) {
    require_farm_owner($uid, $farmId);
    $s = $pdo->prepare('SELECT e.*, f.farm_name FROM expenses e JOIN farms f ON f.id=e.farm_id WHERE e.farm_id = ? ORDER BY e.spent_on DESC, e.id DESC');
    $s->execute([$farmId]);
  } else {
    $s = $pdo->prepare('SELECT e.*, f.farm_name FROM expenses e JOIN farms f ON f.id=e.farm_id WHERE f.user_id = ? ORDER BY e.spent_on DESC, e.id DESC');
    $s->execute([$uid]);
  }
  json_out(['expenses' => $s->fetchAll()]);
}
if ($method === 'POST') {
  $b = body_json();
  $farmId = (int)($b['farm_id'] ?? 0);
  require_farm_owner($uid, $farmId);
  if (!($b['amount'] ?? null) || !($b['spent_on'] ?? null)) json_out(['error' => 'Amount & date required'], 400);
  $s = $pdo->prepare('INSERT INTO expenses (farm_id,crop,category,description,amount,spent_on) VALUES (?,?,?,?,?,?)');
  $s->execute([$farmId, $b['crop'] ?? '', $b['category'] ?? '', $b['description'] ?? '',
    (float)$b['amount'], $b['spent_on']]);
  json_out(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
}
if ($method === 'PUT') {
  $b = body_json();
  $id = (int)($b['id'] ?? 0);
  $s = $pdo->prepare('SELECT e.id FROM expenses e JOIN farms f ON f.id=e.farm_id WHERE e.id=? AND f.user_id=?');
  $s->execute([$id, $uid]);
  if (!$s->fetch()) json_out(['error' => 'Expense not found'], 404);
  if (!($b['amount'] ?? null) || !($b['spent_on'] ?? null)) json_out(['error' => 'Amount & date required'], 400);
  $pdo->prepare('UPDATE expenses SET crop=?, category=?, description=?, amount=?, spent_on=? WHERE id=?')
      ->execute([$b['crop'] ?? '', $b['category'] ?? '', $b['description'] ?? '', (float)$b['amount'], $b['spent_on'], $id]);
  json_out(['ok' => true]);
}
if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  $s = $pdo->prepare('DELETE e FROM expenses e JOIN farms f ON f.id=e.farm_id WHERE e.id = ? AND f.user_id = ?');
  $s->execute([$id, $uid]);
  json_out(['ok' => true]);
}
json_out(['error' => 'Method not allowed'], 405);
