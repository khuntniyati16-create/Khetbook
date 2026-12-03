<?php
// admin/api/lib/crud.php — tiny shared helper so every admin module
// (expenses, income, inventory, labour ...) has its OWN endpoint with
// GET (all records, all farmers) / PUT (edit) / DELETE.
require __DIR__ . '/admin_db.php';
require_admin();

/* $cfg = [
  'table'  => 'expenses',
  'select' => 'SELECT t.*, f.farm_name, CONCAT(u.first_name," ",u.last_name) AS owner_name FROM expenses t JOIN farms f ... JOIN users u ...',
  'order'  => 't.spent_on DESC, t.id DESC',
  'key'    => 'expenses',                       // JSON key of the list
  'fields' => ['amount' => ['num', true], 'spent_on' => ['date', true], 'crop' => ['text'], 'category' => ['enum', false, [...]]],
  'before_update' => fn($pdo,$old,$new) => null,   // optional
  'before_delete' => fn($pdo,$old) => null,        // optional
  'prepare'       => fn($new) => $new,             // optional: adjust values
] */
function admin_crud(array $cfg): void {
  $pdo = db();
  $method = $_SERVER['REQUEST_METHOD'];
  $table = $cfg['table'];

  if ($method === 'GET') {
    $sql = $cfg['select'];
    $params = [];
    if (!empty($_GET['id'])) { $sql .= ' WHERE t.id = ?'; $params[] = (int)$_GET['id']; }
    elseif (!empty($cfg['where'])) { $sql .= ' WHERE ' . $cfg['where']; }
    $s = $pdo->prepare($sql . ' ORDER BY ' . $cfg['order']);
    $s->execute($params);
    json_out([$cfg['key'] => $s->fetchAll()]);
  }

  if ($method === 'PUT') {
    $b  = body_json();
    $id = (int)($b['id'] ?? 0);
    if (!$id) json_out(['error' => 'Missing id'], 400);
    $s = $pdo->prepare("SELECT * FROM `$table` WHERE id = ?");
    $s->execute([$id]);
    $old = $s->fetch();
    if (!$old) json_out(['error' => 'Record not found'], 404);

    $new = [];
    foreach ($cfg['fields'] as $f => $spec) {
      $type = $spec[0]; $req = !empty($spec[1]);
      $v = array_key_exists($f, $b) ? $b[$f] : $old[$f];
      if ($type === 'num')  $v = (float)$v;
      elseif ($type === 'date') {
        $v = trim((string)$v);
        if ($v === '') $v = null;
        elseif (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) json_out(['error' => "Invalid date for $f"], 400);
      }
      elseif ($type === 'enum') {
        $v = (string)$v;
        if (!in_array($v, $spec[2], true)) json_out(['error' => "Invalid value for $f"], 400);
      }
      else $v = trim((string)$v);
      if ($req && ($v === '' || $v === null)) json_out(['error' => ucfirst(str_replace('_', ' ', $f)) . ' is required'], 400);
      $new[$f] = $v;
    }
    if (!empty($cfg['prepare'])) $new = ($cfg['prepare'])($new);
    if (!empty($cfg['before_update'])) ($cfg['before_update'])($pdo, $old, $new);

    $sets = implode(', ', array_map(fn($f) => "`$f` = ?", array_keys($new)));
    $pdo->prepare("UPDATE `$table` SET $sets WHERE id = ?")->execute([...array_values($new), $id]);
    if (!empty($cfg['after_update'])) ($cfg['after_update'])($pdo, $old, $new, $id);
    json_out(['ok' => true]);
  }

  if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) json_out(['error' => 'Missing id'], 400);
    $s = $pdo->prepare("SELECT * FROM `$table` WHERE id = ?");
    $s->execute([$id]);
    $old = $s->fetch();
    if (!$old) json_out(['error' => 'Record not found'], 404);
    $pdo->prepare("DELETE FROM `$table` WHERE id = ?")->execute([$id]);
    if (!empty($cfg['before_delete'])) ($cfg['before_delete'])($pdo, $old);
    json_out(['ok' => true]);
  }
  json_out(['error' => 'Method not allowed'], 405);
}
