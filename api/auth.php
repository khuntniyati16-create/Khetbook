<?php
define('KB_SESSION_WRITE', true); // this endpoint changes the login session
/* KhetBook — legacy combined auth endpoint.
   NOT used by index.html anymore — Login and Register are now two
   separate forms/endpoints (api/login.php, api/register.php).
   Kept here only for backward compatibility and updated to email
   so it doesn't silently break if anything still calls it. */
require __DIR__ . '/lib/db.php';

$b     = body_json();
$email = trim($b['email']    ?? '');
$pass  = (string)($b['password'] ?? '');

if (!$email || strlen($pass) < 6) {
  json_out(['error' => 'Email & password (min 6 chars) required'], 400);
}

$pdo = db();
$s = $pdo->prepare('SELECT * FROM users WHERE email = ?');
$s->execute([$email]);
$u = $s->fetch();

if ($u) {
  if (!password_verify($pass, $u['password_hash'])) {
    json_out(['error' => 'Invalid credentials'], 401);
  }
  $_SESSION['user_id'] = (int)$u['id'];
  json_out(['ok' => true, 'mode' => 'login', 'user' => [
    'id' => (int)$u['id'], 'first_name' => $u['first_name'], 'last_name' => $u['last_name'],
    'email' => $u['email'], 'state' => $u['state'],
  ]]);
} else {
  $ins = $pdo->prepare('INSERT INTO users (first_name,last_name,email,state,password_hash) VALUES (?,?,?,?,?)');
  $ins->execute(['', '', $email, '', password_hash($pass, PASSWORD_DEFAULT)]);
  $_SESSION['user_id'] = (int)$pdo->lastInsertId();
  json_out(['ok' => true, 'mode' => 'register', 'user_id' => $_SESSION['user_id']]);
}
