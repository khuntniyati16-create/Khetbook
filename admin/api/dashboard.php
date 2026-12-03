<?php
// admin/api/dashboard.php — aggregate stats for the admin Dashboard page.
require __DIR__ . '/lib/admin_db.php';
require_admin();

$pdo = db();

$stats = [
  'total_users'      => (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn(),
  'total_farms'      => (int) $pdo->query('SELECT COUNT(*) FROM farms')->fetchColumn(),
  'total_crops'      => (int) $pdo->query('SELECT COUNT(*) FROM crops')->fetchColumn(),
  'total_expenses'   => (float) $pdo->query('SELECT COALESCE(SUM(amount),0) FROM expenses')->fetchColumn(),
  'total_income'     => (float) $pdo->query('SELECT COALESCE(SUM(total),0) FROM incomes')->fetchColumn(),
  'total_messages'   => (int) $pdo->query('SELECT COUNT(*) FROM contact_messages')->fetchColumn(),
  'unread_messages'  => (int) $pdo->query('SELECT COUNT(*) FROM contact_messages WHERE is_read = 0')->fetchColumn(),
  'market_entries'   => (int) $pdo->query('SELECT COUNT(*) FROM market_prices')->fetchColumn(),
];

// Recent registrations (last 5 non-admin users)
$recent = $pdo->query(
  'SELECT id, first_name, last_name, email, state, created_at
   FROM users
   ORDER BY created_at DESC LIMIT 5'
)->fetchAll();

// Crop status breakdown (for a simple chart/table on the dashboard)
$cropStatus = $pdo->query(
  'SELECT COALESCE(status, "Unspecified") AS status, COUNT(*) AS total
   FROM crops GROUP BY status'
)->fetchAll();

json_out([
  'stats'        => $stats,
  'recent_users' => $recent,
  'crop_status'  => $cropStatus,
]);
