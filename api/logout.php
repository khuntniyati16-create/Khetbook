<?php
define('KB_SESSION_WRITE', true); // this endpoint changes the login session
require __DIR__ . '/lib/db.php';
// Only sign the FARMER out. (Destroying the whole session used to also
// log the admin out if both panels were open in the same browser.)
unset($_SESSION['user_id']);
json_out(['ok' => true]);
