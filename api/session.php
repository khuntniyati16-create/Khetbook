<?php
// api/session.php — tiny "am I logged in?" check. Always answers 200
// (never 401), so the browser console stays clean when the page is
// opened while logged out; app.js uses it to redirect to the login
// page BEFORE firing any data requests.
require __DIR__ . '/lib/db.php';
json_out(['logged_in' => !empty($_SESSION['user_id'])]);
