<?php
// admin/api/lib/admin_db.php
// Reuses the SAME db() connection + config as the client app
// (api/lib/db.php), so there is only ONE database and ONE
// config.php to maintain. This file just adds an admin-only guard.
declare(strict_types=1);
require __DIR__ . '/../../../api/lib/db.php';

function require_admin(): int {
  if (empty($_SESSION['admin_id'])) {
    json_out(['error' => 'Not authenticated as admin'], 401);
  }
  return (int) $_SESSION['admin_id'];
}
