<?php
// api/lib/db.php — PDO connection + session bootstrap + JSON helpers
declare(strict_types=1);

// ── "Remember Me" session: stay logged in for 90 days instead of
//    expiring the moment the browser is closed. ──
$KB_SESSION_LIFETIME = 60 * 60 * 24 * 90; // 90 days
ini_set('session.gc_maxlifetime', (string)$KB_SESSION_LIFETIME);
session_set_cookie_params([
  'lifetime' => $KB_SESSION_LIFETIME,
  'path'     => '/',
  'secure'   => false,   // set true once the site runs on https
  'httponly' => true,
  'samesite' => 'Lax',
]);
session_start();

// Refresh the cookie's expiry on every request so an active user
// never gets logged out while actually using the site.
if (!empty($_SESSION['user_id'])) {
  setcookie(session_name(), session_id(), [
    'expires'  => time() + $KB_SESSION_LIFETIME,
    'path'     => '/',
    'secure'   => false,
    'httponly' => true,
    'samesite' => 'Lax',
  ]);
}

// Release the session file lock right away. PHP keeps an exclusive lock on
// the session file for the WHOLE request; with several tabs open (client +
// admin share one cookie) any slow request would make every other request
// wait behind it and finally show "Request timed out". Endpoints that
// actually change the login session define KB_SESSION_WRITE before
// including this file and keep it open.
if (!defined('KB_SESSION_WRITE')) session_write_close();

header('Content-Type: application/json; charset=utf-8');

// Any uncaught database error becomes a readable JSON message (instead of
// an empty 500 / endless wait), so the app can show what went wrong.
set_exception_handler(function (Throwable $e) {
  $m = $e->getMessage();
  $busy = stripos($m, 'Lock wait timeout') !== false || stripos($m, 'try restarting transaction') !== false;
  json_out(['error' => $busy
    ? 'Database is busy (another request is holding it). Please try again in a few seconds.'
    : 'Server error: ' . $m], 500);
});

function db(): PDO {
  static $pdo = null;
  if ($pdo) return $pdo;
  $cfg = require __DIR__ . '/config.php';
  $dsn = "mysql:host={$cfg['db_host']};port={$cfg['db_port']};dbname={$cfg['db_name']};charset=utf8mb4";
  try {
    $pdo = new PDO($dsn, $cfg['db_user'], $cfg['db_pass'], [
      PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
      PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
      PDO::ATTR_EMULATE_PREPARES   => false,
      PDO::ATTR_TIMEOUT            => 5,
    ]);
    // Never wait longer than 5s on a locked row/table — fail fast with a
    // clear message instead of hanging until the browser gives up.
    $pdo->exec('SET SESSION innodb_lock_wait_timeout = 5, lock_wait_timeout = 5');
  } catch (Throwable $e) {
    json_out(['error' => 'DB connection failed: ' . $e->getMessage()], 500);
  }
  return $pdo;
}

function json_out($data, int $status = 200): void {
  http_response_code($status);
  echo json_encode($data);
  exit;
}

function body_json(): array {
  $raw = file_get_contents('php://input');
  if (!$raw) return [];
  $j = json_decode($raw, true);
  return is_array($j) ? $j : [];
}

function require_login(): int {
  if (empty($_SESSION['user_id'])) {
    json_out(['error' => 'Not authenticated'], 401);
  }
  $uid = (int) $_SESSION['user_id'];
  // Release the session file lock immediately. PHP's default session
  // handler holds an exclusive lock on the session file for as long as
  // the script runs — if a page fires several API calls at once (the
  // dashboard, market page, etc. all do), every one of those PHP
  // scripts queues up waiting for the same lock and appears to "hang"
  // or spin on Loading… until the previous request finishes. None of
  // these endpoints write to $_SESSION after this point, so it's safe
  // to close it here and let requests run concurrently again.
  session_write_close();
  return $uid;
}

function require_farm_owner(int $userId, int $farmId): void {
  $s = db()->prepare('SELECT id FROM farms WHERE id = ? AND user_id = ?');
  $s->execute([$farmId, $userId]);
  if (!$s->fetch()) json_out(['error' => 'Farm not found'], 404);
}


/* ── Harvested produce <-> Inventory ──────────────────────────────
   Every harvested crop has ONE inventory row (category 'harvest',
   inventory.crop_id = crops.id) holding the quantity still unsold.
   Harvest adds to it, sales subtract from it. */
function crop_stock_add(PDO $pdo, int $cropId, float $delta): void {
  if ($delta == 0.0) return;
  $c = $pdo->prepare('SELECT id, name, farm_id, harvest_quantity FROM crops WHERE id = ?');
  $c->execute([$cropId]);
  $crop = $c->fetch();
  if (!$crop) return;
  $s = $pdo->prepare('SELECT id FROM inventory WHERE crop_id = ? LIMIT 1');
  $s->execute([$cropId]);
  $row = $s->fetch();
  if ($row) {
    $pdo->prepare('UPDATE inventory SET quantity = GREATEST(0, quantity + ?) WHERE id = ?')->execute([$delta, $row['id']]);
    return;
  }
  // First time: start from (harvested so far - already sold)
  $q = $pdo->prepare('SELECT COALESCE(SUM(quantity),0) FROM incomes WHERE farm_id = ? AND crop = ?');
  $q->execute([$crop['farm_id'], $crop['name']]);
  $initial = max(0.0, (float)$crop['harvest_quantity'] - (float)$q->fetchColumn());
  $pdo->prepare("INSERT INTO inventory (farm_id, item_name, category, quantity, unit, low_stock_threshold, crop_id)
                 VALUES (?,?,'harvest',?,'kg',0,?)")->execute([$crop['farm_id'], $crop['name'], $initial, $cropId]);
}

/* A sale ($dir = -1) takes stock out; deleting a sale ($dir = +1) puts it back. */
function crop_stock_sale(PDO $pdo, int $farmId, string $cropName, float $qty, int $dir): void {
  if ($qty <= 0 || $cropName === '') return;
  $s = $pdo->prepare('SELECT i.id, i.quantity FROM inventory i JOIN crops c ON c.id = i.crop_id
                      WHERE i.farm_id = ? AND c.name = ? ORDER BY i.id');
  $s->execute([$farmId, $cropName]);
  $rows = $s->fetchAll();
  if (!$rows) return;
  if ($dir > 0) {
    $pdo->prepare('UPDATE inventory SET quantity = quantity + ? WHERE id = ?')->execute([$qty, $rows[0]['id']]);
    return;
  }
  $left = $qty;
  foreach ($rows as $r) {
    if ($left <= 0) break;
    $take = min($left, (float)$r['quantity']);
    if ($take > 0) {
      $pdo->prepare('UPDATE inventory SET quantity = quantity - ? WHERE id = ?')->execute([$take, $r['id']]);
      $left -= $take;
    }
  }
}
