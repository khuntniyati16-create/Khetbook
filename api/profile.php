<?php
require __DIR__ . '/lib/db.php';
$uid = require_login();
$s = db()->prepare('SELECT id, first_name, last_name, email, state, created_at FROM users WHERE id = ?');
$s->execute([$uid]);
$u = $s->fetch();
if (!$u) json_out(['error' => 'User not found'], 404);
json_out(['user' => $u]);
