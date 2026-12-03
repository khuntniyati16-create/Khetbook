<?php
// admin/api/farms_overview.php — read-only aggregate view across every
// farmer's farms, crops, and expenses — for the admin "Farms & Crops" page.
require __DIR__ . '/lib/admin_db.php';
require_admin();

$pdo = db();

// Every farm, with its owner's name, crop count, and total expenses.
$farms = $pdo->query(
  "SELECT f.id, f.farm_name, f.location, f.area_acres, f.soil_type, f.irrigation, f.notes, f.created_at,
          CONCAT(u.first_name, ' ', u.last_name) AS owner_name, u.email AS owner_email,
          (SELECT COUNT(*) FROM crops c WHERE c.farm_id = f.id) AS crop_count,
          (SELECT COALESCE(SUM(e.amount),0) FROM expenses e WHERE e.farm_id = f.id) AS total_expenses,
          (SELECT COALESCE(SUM(i.total),0) FROM incomes i WHERE i.farm_id = f.id) AS total_income
   FROM farms f
   JOIN users u ON u.id = f.user_id
   ORDER BY f.created_at DESC"
)->fetchAll();

// Expense breakdown by category, across all farms (for a quick admin-level chart).
$expenseByCategory = $pdo->query(
  "SELECT COALESCE(category, 'Uncategorized') AS category, COALESCE(SUM(amount),0) AS total
   FROM expenses GROUP BY category ORDER BY total DESC"
)->fetchAll();

json_out([
  'farms'                => $farms,
  'expense_by_category'  => $expenseByCategory,
]);
