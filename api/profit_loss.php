<?php
// Per-farm profit & loss + yearly income breakdown.
// GET /api/profit_loss.php            -> summary per farm + totals
// GET /api/profit_loss.php?year=2025  -> constrain to a calendar year
// GET /api/profit_loss.php?yearly=1   -> yearly income breakdown across all farms
require __DIR__ . '/lib/db.php';
$uid = require_login();
$pdo = db();

$year   = isset($_GET['year']) ? (int)$_GET['year'] : 0;
$yearly = !empty($_GET['yearly']);

if ($yearly) {
  // yearly income totals (all farms of this user)
  $s = $pdo->prepare("
    SELECT YEAR(i.sold_on) AS year, f.id AS farm_id, f.farm_name,
           COALESCE(SUM(i.total),0) AS income
    FROM incomes i JOIN farms f ON f.id = i.farm_id
    WHERE f.user_id = ?
    GROUP BY YEAR(i.sold_on), f.id, f.farm_name
    ORDER BY year DESC, f.farm_name");
  $s->execute([$uid]);
  $rows = $s->fetchAll();

  $s2 = $pdo->prepare("
    SELECT YEAR(sold_on) AS year, COALESCE(SUM(i.total),0) AS income
    FROM incomes i JOIN farms f ON f.id=i.farm_id
    WHERE f.user_id = ?
    GROUP BY YEAR(sold_on) ORDER BY year DESC");
  $s2->execute([$uid]);
  json_out(['per_farm' => $rows, 'totals' => $s2->fetchAll()]);
}

// per-farm P&L
$yearWhereI = $year ? ' AND YEAR(i.sold_on) = ' . (int)$year : '';
$yearWhereE = $year ? ' AND YEAR(e.spent_on) = ' . (int)$year : '';

$sql = "SELECT f.id AS farm_id, f.farm_name,
  COALESCE((SELECT SUM(i.total)  FROM incomes  i WHERE i.farm_id = f.id $yearWhereI),0) AS income,
  COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.farm_id = f.id $yearWhereE),0) AS expenses
  FROM farms f WHERE f.user_id = ? ORDER BY f.farm_name";
$s = $pdo->prepare($sql);
$s->execute([$uid]);
$farms = $s->fetchAll();

// Labour cost (Labour Tracking module) is added on top of the existing
// income/expenses calculation above without touching it. If migration_04
// (the `labour` table) hasn't been run yet, this silently degrades to 0
// per farm rather than breaking the whole P&L page.
$labourByFarm = [];
try {
  $yearWhereL = $year ? ' AND YEAR(work_date) = ' . (int)$year : '';
  $lsql = "SELECT farm_id, COALESCE(SUM(wage_amount),0) AS labour_cost
           FROM labour WHERE farm_id IN (SELECT id FROM farms WHERE user_id = ?) $yearWhereL
           GROUP BY farm_id";
  $ls = $pdo->prepare($lsql);
  $ls->execute([$uid]);
  foreach ($ls->fetchAll() as $row) $labourByFarm[$row['farm_id']] = (float)$row['labour_cost'];
} catch (Throwable $e) { /* labour table not migrated yet — treat as 0 */ }

$tIncome = 0; $tExp = 0; $tLabour = 0;
foreach ($farms as &$f) {
  $f['income']      = (float)$f['income'];
  $f['expenses']    = (float)$f['expenses'];
  $f['labour_cost'] = $labourByFarm[$f['farm_id']] ?? 0;
  $f['profit']      = $f['income'] - $f['expenses'] - $f['labour_cost'];
  $f['margin']      = $f['income'] > 0 ? round($f['profit'] * 100 / $f['income'], 1) : 0;
  $tIncome += $f['income']; $tExp += $f['expenses']; $tLabour += $f['labour_cost'];
}
json_out([
  'year'   => $year ?: null,
  'farms'  => $farms,
  'totals' => [
    'income'      => $tIncome,
    'expenses'    => $tExp,
    'labour_cost' => $tLabour,
    'profit'      => $tIncome - $tExp - $tLabour,
    'margin'      => $tIncome > 0 ? round(($tIncome - $tExp - $tLabour) * 100 / $tIncome, 1) : 0,
  ],
]);
