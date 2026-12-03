<?php
define('KB_SESSION_WRITE', true); // this endpoint changes the login session
require __DIR__ . '/lib/admin_db.php';

$b     = body_json();
$email = trim($b['email']    ?? '');
$pass  = (string)($b['password'] ?? '');
if (!$email || !$pass) json_out(['error' => 'Email & password required'], 400);

$s = db()->prepare('SELECT * FROM admins WHERE email = ?');
$s->execute([$email]);
$u = $s->fetch();

if (!$u || !password_verify($pass, $u['password_hash'])) {
  json_out(['error' => 'Invalid admin credentials'], 401);
}

$_SESSION['admin_id'] = (int)$u['id'];
json_out(['ok' => true, 'admin' => [
  'id' => (int)$u['id'], 'first_name' => $u['first_name'], 'last_name' => $u['last_name'],
]]);
