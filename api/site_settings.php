<?php
// api/site_settings.php — PUBLIC read-only: website name + logo for every page.
require __DIR__ . '/lib/db.php';
require __DIR__ . '/lib/site_settings.php';
header('Cache-Control: no-cache');
json_out(get_site_settings(db()));
