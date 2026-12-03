<?php
// api/contact.php — public endpoint (no login required), stores
// messages from the Contact page. Admin reads them from the
// separate Admin Panel (admin/messages.html).
require __DIR__ . '/lib/db.php';

$b       = body_json();
$name    = trim($b['name']    ?? '');
$mobile  = trim($b['mobile']  ?? '');
$message = trim($b['message'] ?? '');

if (!$name || !$mobile || !$message) {
  json_out(['error' => 'Name, mobile and message are all required'], 400);
}
if (strlen($message) > 2000) {
  json_out(['error' => 'Message is too long'], 400);
}

$s = db()->prepare('INSERT INTO contact_messages (name, mobile, message) VALUES (?,?,?)');
$s->execute([$name, $mobile, $message]);

json_out(['ok' => true]);
