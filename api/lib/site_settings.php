<?php
// api/lib/site_settings.php — key/value store for admin-editable site settings
// (website name, logo). Table is created automatically if missing.
function ensure_settings_table(PDO $pdo): void {
  $pdo->exec("CREATE TABLE IF NOT EXISTS site_settings (
    setting_key   VARCHAR(60) NOT NULL PRIMARY KEY,
    setting_value TEXT,
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
}
function get_site_settings(PDO $pdo): array {
  ensure_settings_table($pdo);
  $out = ['site_name' => 'KhetBook', 'site_logo' => '', 'site_tagline' => ''];
  foreach ($pdo->query('SELECT setting_key, setting_value FROM site_settings') as $r) {
    $out[$r['setting_key']] = (string)$r['setting_value'];
  }
  return $out;
}
function set_site_setting(PDO $pdo, string $k, string $v): void {
  $pdo->prepare('INSERT INTO site_settings (setting_key, setting_value) VALUES (?,?)
                 ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)')->execute([$k, $v]);
}
