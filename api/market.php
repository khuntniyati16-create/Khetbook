<?php
// api/market.php — Market Prices (CLIENT / farmer side — READ ONLY)
// Farmers can only VIEW prices here. Adding/editing/deleting prices
// is done from the separate Admin Panel (see /admin folder), which
// has its own login and writes to the same `market_prices` table.
require __DIR__ . '/lib/db.php';
$uid = require_login();

$pdo = db();

$where  = [];
$params = [];

if (!empty($_GET['crop']))   { $where[] = 'crop_name LIKE ?';   $params[] = '%' . $_GET['crop'] . '%'; }
if (!empty($_GET['market'])) { $where[] = 'market_name = ?';    $params[] = $_GET['market']; }
if (!empty($_GET['state']))  { $where[] = 'state = ?';          $params[] = $_GET['state']; }
if (!empty($_GET['id']))     { $where[] = 'id = ?';             $params[] = (int)$_GET['id']; }
// Client always sees only active/enabled prices — disabled prices
// are only visible/managed from the Admin Panel.
$where[] = 'is_active = 1';

$sql = 'SELECT * FROM market_prices';
if ($where) $sql .= ' WHERE ' . implode(' AND ', $where);
$sql .= ' ORDER BY crop_name ASC, market_name ASC';

$s = $pdo->prepare($sql);
$s->execute($params);
json_out(['market_prices' => $s->fetchAll()]);
