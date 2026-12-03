<?php
define('KB_SESSION_WRITE', true); // this endpoint changes the login session
require __DIR__ . '/lib/admin_db.php';
unset($_SESSION['admin_id']);
json_out(['ok' => true]);
