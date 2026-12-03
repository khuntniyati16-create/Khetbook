<?php
// admin/api/users.php — admin-only read/delete of registered farmer accounts.
// GET  -> list all farmer (client) accounts, with their farm count.
// DELETE -> remove a user (cascades to their farms/crops/etc via FK ON DELETE CASCADE).
require __DIR__ . '/lib/admin_db.php';
require_admin();

$pdo    = db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
  $rows = $pdo->query(
    'SELECT u.id, u.first_name, u.last_name, u.email, u.state, u.created_at,
            COUNT(f.id) AS farm_count
     FROM users u
     LEFT JOIN farms f ON f.user_id = u.id
     GROUP BY u.id
     ORDER BY u.created_at DESC'
  )->fetchAll();
  json_out(['users' => $rows]);
}

if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  if (!$id) json_out(['error' => 'Missing id'], 400);

  $s = $pdo->prepare('SELECT id FROM users WHERE id = ?');
  $s->execute([$id]);
  if (!$s->fetch()) json_out(['error' => 'User not found'], 404);

  $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
  json_out(['ok' => true]);
}

json_out(['error' => 'Method not allowed'], 405);
