<?php
/* KhetBook — Labour Tracking API
   Session-auth via require_login(), same pattern as farms.php /
   crops.php / expenses.php / inventory.php. Purely
   additive — new table `labour` only, no existing table touched.
   Feeds into api/profit_loss.php as an additional cost line. */
require __DIR__ . '/lib/db.php';
$uid = require_login();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
  $farmId = (int)($_GET['farm_id'] ?? 0);
  $paidStatus = $_GET['paid_status'] ?? ''; // optional filter: paid | unpaid

  $where  = [];
  $params = [];

  if ($farmId) {
    require_farm_owner($uid, $farmId);
    $where[]  = 'l.farm_id = ?';
    $params[] = $farmId;
  } else {
    $where[] = 'f.user_id = ?';
    $params[] = $uid;
  }

  if ($paidStatus === 'paid' || $paidStatus === 'unpaid') {
    $where[]  = 'l.paid_status = ?';
    $params[] = $paidStatus;
  }

  $sql = 'SELECT l.*, f.farm_name
          FROM labour l
          JOIN farms f ON f.id = l.farm_id
          WHERE ' . implode(' AND ', $where) . '
          ORDER BY l.work_date DESC, l.id DESC';
  $s = $pdo->prepare($sql);
  $s->execute($params);
  json_out(['labour' => $s->fetchAll()]);
}

if ($method === 'POST') {
  $b = body_json();
  $farmId = (int)($b['farm_id'] ?? 0);
  require_farm_owner($uid, $farmId);

  $workerName = trim($b['worker_name'] ?? '');
  $workDate   = trim($b['work_date'] ?? '');
  $workType   = trim($b['work_type'] ?? '');
  if (!$workerName) json_out(['error' => 'Worker name required'], 400);
  if (!$workDate)   json_out(['error' => 'Work date required'], 400);
  if (!$workType)   json_out(['error' => 'Work type required'], 400);

  $paidStatus = ($b['paid_status'] ?? 'unpaid') === 'paid' ? 'paid' : 'unpaid';

  $s = $pdo->prepare('INSERT INTO labour (farm_id, worker_name, work_date, work_type, wage_amount, paid_status)
                       VALUES (?,?,?,?,?,?)');
  $s->execute([$farmId, $workerName, $workDate, $workType, (float)($b['wage_amount'] ?? 0), $paidStatus]);
  json_out(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
}

if ($method === 'PUT') {
  $b = body_json();
  $id = (int)($b['id'] ?? 0);

  $s = $pdo->prepare('SELECT l.* FROM labour l JOIN farms f ON f.id=l.farm_id WHERE l.id=? AND f.user_id=?');
  $s->execute([$id, $uid]);
  $existing = $s->fetch();
  if (!$existing) json_out(['error' => 'Labour entry not found'], 404);

  // Status-only toggle (paid/unpaid quick switch from the table row)
  if (isset($b['paid_status']) && count($b) <= 2) {
    $paidStatus = $b['paid_status'] === 'paid' ? 'paid' : 'unpaid';
    $pdo->prepare('UPDATE labour SET paid_status=? WHERE id=?')->execute([$paidStatus, $id]);
    json_out(['ok' => true]);
  }

  $workerName = trim($b['worker_name'] ?? $existing['worker_name']);
  $workDate   = trim($b['work_date'] ?? $existing['work_date']);
  $workType   = trim($b['work_type'] ?? $existing['work_type']);
  if (!$workerName) json_out(['error' => 'Worker name required'], 400);
  if (!$workDate)   json_out(['error' => 'Work date required'], 400);
  if (!$workType)   json_out(['error' => 'Work type required'], 400);

  $paidStatus = isset($b['paid_status']) ? (($b['paid_status'] === 'paid') ? 'paid' : 'unpaid') : $existing['paid_status'];

  $s = $pdo->prepare('UPDATE labour SET worker_name=?, work_date=?, work_type=?, wage_amount=?, paid_status=? WHERE id=?');
  $s->execute([$workerName, $workDate, $workType, (float)($b['wage_amount'] ?? $existing['wage_amount']), $paidStatus, $id]);
  json_out(['ok' => true]);
}

if ($method === 'DELETE') {
  $id = (int)($_GET['id'] ?? 0);
  $s = $pdo->prepare('DELETE l FROM labour l JOIN farms f ON f.id = l.farm_id WHERE l.id = ? AND f.user_id = ?');
  $s->execute([$id, $uid]);
  json_out(['ok' => true]);
}

json_out(['error' => 'Method not allowed'], 405);
