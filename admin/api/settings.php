<?php
// admin/api/settings.php — admin-only: read/update website name, tagline, logo.
require __DIR__ . '/lib/admin_db.php';
require __DIR__ . '/../../api/lib/site_settings.php';
require_admin();
$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') json_out(get_site_settings($pdo));

if ($method === 'POST') {
  $b = body_json();
  ensure_settings_table($pdo);

  if (array_key_exists('site_name', $b)) {
    $name = trim((string)$b['site_name']);
    if ($name === '') json_out(['error' => 'Website name cannot be empty'], 400);
    if (mb_strlen($name) > 60) json_out(['error' => 'Website name is too long (max 60)'], 400);
    set_site_setting($pdo, 'site_name', $name);
  }
  if (array_key_exists('site_tagline', $b)) {
    set_site_setting($pdo, 'site_tagline', mb_substr(trim((string)$b['site_tagline']), 0, 160));
  }

  // Logo upload: sent as a data URL (data:image/png;base64,....)
  if (!empty($b['logo_data'])) {
    if (!preg_match('#^data:image/(png|jpeg|jpg|webp|gif);base64,(.+)$#s', $b['logo_data'], $m)) {
      json_out(['error' => 'Logo must be a PNG, JPG, WEBP or GIF image'], 400);
    }
    $bin = base64_decode($m[2], true);
    if ($bin === false || strlen($bin) > 2 * 1024 * 1024) json_out(['error' => 'Logo must be under 2 MB'], 400);
    if (!@getimagesizefromstring($bin)) json_out(['error' => 'File is not a valid image'], 400);
    $ext = $m[1] === 'jpeg' ? 'jpg' : $m[1];
    $dir = __DIR__ . '/../../uploads';
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    foreach (glob($dir . '/logo_*') ?: [] as $old) @unlink($old);   // remove previous logo
    $file = 'logo_' . time() . '.' . $ext;
    file_put_contents($dir . '/' . $file, $bin);
    set_site_setting($pdo, 'site_logo', 'uploads/' . $file);
  }
  if (!empty($b['remove_logo'])) {
    foreach (glob(__DIR__ . '/../../uploads/logo_*') ?: [] as $old) @unlink($old);
    set_site_setting($pdo, 'site_logo', '');
  }
  json_out(['ok' => true] + get_site_settings($pdo));
}
json_out(['error' => 'Method not allowed'], 405);
