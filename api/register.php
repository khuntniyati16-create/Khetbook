<?php
define('KB_SESSION_WRITE', true); // this endpoint changes the login session
require __DIR__ . '/lib/db.php';
$b = body_json();
$first = trim($b['first_name'] ?? '');
$last  = trim($b['last_name']  ?? '');
$email = trim($b['email']      ?? '');
$pass  = (string)($b['password'] ?? '');
if (!$first || !$last || !$email || strlen($pass) < 6) {
  json_out(['error' => 'Name, email and password (>= 6 chars) are required'], 400);
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
  json_out(['error' => 'Enter a valid email address'], 400);
}
$pdo = db();
$exists = $pdo->prepare('SELECT id FROM users WHERE email = ?');
$exists->execute([$email]);
if ($exists->fetch()) json_out(['error' => 'This email is already registered'], 409);
$ins = $pdo->prepare('INSERT INTO users (first_name,last_name,email,state,password_hash) VALUES (?,?,?,?,?)');
$ins->execute([$first, $last, $email, '', password_hash($pass, PASSWORD_DEFAULT)]);
$_SESSION['user_id'] = (int)$pdo->lastInsertId();
json_out(['ok' => true, 'user_id' => $_SESSION['user_id']]);
