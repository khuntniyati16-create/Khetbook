<?php
require __DIR__ . '/lib/db.php';
$uid = require_login();
$method = $_SERVER['REQUEST_METHOD'];
$pdo = db();

if ($method === 'GET') {
  $s = $pdo->prepare('SELECT * FROM farms WHERE user_id = ? ORDER BY id');
  $s->execute([$uid]);
  json_out(['farms' => $s->fetchAll()]);
}
if ($method === 'POST') {
  $b = body_json();
  $name = trim($b['farm_name'] ?? '');
  if (!$name) json_out(['error' => 'Farm name required'], 400);
  $s = $pdo->prepare('INSERT INTO farms (user_id, farm_name, location, area_acres, soil_type, irrigation, notes) VALUES (?,?,?,?,?,?,?)');
  $s->execute([$uid, $name, $b['location'] ?? '', (float)($b['area_acres'] ?? 0),
    $b['soil_type'] ?? '', $b['irrigation'] ?? '', $b['notes'] ?? '']);
  json_out(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
}
if ($method === 'PUT') {
  $b = body_json();
  $id = (int)($b['id'] ?? 0);
  require_farm_owner($uid, $id);
  $name = trim($b['farm_name'] ?? '');
  if (!$name) json_out(['error' => 'Farm name required'], 400);
  $s = $pdo->prepare('UPDATE farms SET farm_name=?, location=?, area_acres=?, soil_type=?, irrigation=?, notes=? WHERE id=?');
  $s->execute([$name, $b['location'] ?? '', (float)($b['area_acres'] ?? 0),
    $b['soil_type'] ?? '', $b['irrigation'] ?? '', $b['notes'] ?? '', $id]);
  json_out(['ok' => true]);
}
if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  require_farm_owner($uid, $id);
  $pdo->prepare('DELETE FROM farms WHERE id = ?')->execute([$id]);
  json_out(['ok' => true]);
}
json_out(['error' => 'Method not allowed'], 405);
