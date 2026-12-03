<?php
require __DIR__ . '/lib/db.php';
$uid = require_login();
$b = body_json();
$first = trim($b['first_name'] ?? '');
$last  = trim($b['last_name']  ?? '');
$state = trim($b['state']      ?? '');
if (!$first || !$last) json_out(['error' => 'Name required'], 400);
$s = db()->prepare('UPDATE users SET first_name=?, last_name=?, state=? WHERE id=?');
$s->execute([$first, $last, $state, $uid]);
json_out(['ok' => true]);
