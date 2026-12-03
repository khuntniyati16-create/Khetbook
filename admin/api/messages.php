<?php
// admin/api/messages.php — admin-only read/delete of contact form submissions.
require __DIR__ . '/lib/admin_db.php';
$adminId = require_admin();

$pdo    = db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
  $rows = $pdo->query('SELECT * FROM contact_messages ORDER BY created_at DESC')->fetchAll();
  json_out(['messages' => $rows]);
}

if ($method === 'PUT') {
  // Mark as read
  $b  = body_json();
  $id = (int)($b['id'] ?? 0);
  if (!$id) json_out(['error' => 'Missing id'], 400);
  $s = $pdo->prepare('UPDATE contact_messages SET is_read = 1 WHERE id = ?');
  $s->execute([$id]);
  json_out(['ok' => true]);
}

if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  if (!$id) json_out(['error' => 'Missing id'], 400);
  $s = $pdo->prepare('DELETE FROM contact_messages WHERE id = ?');
  $s->execute([$id]);
  json_out(['ok' => true]);
}

json_out(['error' => 'Method not allowed'], 405);
