<?php
define('KB_SESSION_WRITE', true); // this endpoint changes the login session
require __DIR__ . '/lib/db.php';
$b = body_json();
$email = trim($b['email']    ?? '');
$pass  = (string)($b['password'] ?? '');
if (!$email || !$pass) json_out(['error' => 'Email & password required'], 400);
$s = db()->prepare('SELECT * FROM users WHERE email = ?');
$s->execute([$email]);
$u = $s->fetch();
if (!$u) json_out(['error' => 'No account found with this email — please register first'], 401);
if (!password_verify($pass, $u['password_hash'])) json_out(['error' => 'Wrong password for this email'], 401);
$_SESSION['user_id'] = (int)$u['id'];
json_out(['ok' => true, 'user' => [
  'id' => (int)$u['id'], 'first_name' => $u['first_name'], 'last_name' => $u['last_name'],
  'email' => $u['email'], 'state' => $u['state'],
]]);
