<?php
// admin/setup.php — Run this ONCE in your browser to create the first
// admin account. It locks itself automatically once any admin exists,
// so it's safe to leave on the server (but delete it once done, to be tidy).
require __DIR__ . '/api/lib/admin_db.php';
// admin_db.php pulls in api/lib/db.php, which sets a JSON content-type
// header on every request (since all other endpoints return JSON). This
// page renders actual HTML, so override it back right after the require.
header('Content-Type: text/html; charset=utf-8');

$pdo = db();
$existingAdmin = $pdo->query('SELECT id FROM admins LIMIT 1')->fetch();

$msg = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST' && !$existingAdmin) {
  $first = trim($_POST['first_name'] ?? 'Admin');
  $last  = trim($_POST['last_name']  ?? '');
  $email = trim($_POST['email']      ?? '');
  $pass  = (string)($_POST['password'] ?? '');

  if (!$email || strlen($pass) < 6) {
    $msg = 'Email and password (min 6 chars) required.';
  } else {
    // Admins live in their own `admins` table — completely separate from
    // farmer (client) accounts in `users`.
    $pdo->prepare('INSERT INTO admins (first_name,last_name,email,password_hash) VALUES (?,?,?,?)')
        ->execute([$first, $last, $email, password_hash($pass, PASSWORD_DEFAULT)]);
    header('Location: login.html');
    exit;
  }
}
?>
<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>Admin Setup</title>
<style>body{font-family:sans-serif;max-width:420px;margin:60px auto;padding:0 20px}
input{display:block;width:100%;padding:8px;margin:6px 0 14px;box-sizing:border-box}
button{padding:10px 18px}</style>
</head><body>
<?php if ($existingAdmin): ?>
  <h2>🔒 Setup already done</h2>
  <p>An admin account already exists. This script is now locked. Go to <a href="login.html">login.html</a>.</p>
  <p><strong>For security, delete this file (admin/setup.php) from the server now.</strong></p>
<?php else: ?>
  <h2>Create your first Admin account</h2>
  <?php if ($msg): ?><p style="color:red"><?= htmlspecialchars($msg) ?></p><?php endif; ?>
  <form method="POST">
    <label>First Name</label><input name="first_name" required>
    <label>Last Name</label><input name="last_name">
    <label>Email</label><input name="email" type="email" required>
    <label>Password (min 6 chars)</label><input name="password" type="password" required minlength="6">
    <button type="submit">Create Admin</button>
  </form>
<?php endif; ?>
</body></html>
