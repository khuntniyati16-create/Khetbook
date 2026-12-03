<?php
// admin/api/incomes.php — admin: all income/sales of all farmers (edit / delete).
// Keeps harvest stock in Inventory correct, same as the client app does.
require __DIR__ . '/lib/crud.php';
admin_crud([
  'table'  => 'incomes', 'key' => 'incomes', 'order' => 't.sold_on DESC, t.id DESC',
  'select' => 'SELECT t.*, f.farm_name, CONCAT(u.first_name, " ", u.last_name) AS owner_name FROM incomes t JOIN farms f ON f.id=t.farm_id JOIN users u ON u.id=f.user_id',
  'fields' => ['crop' => ['text'], 'quantity' => ['num'], 'unit_price' => ['num'], 'total' => ['num'], 'buyer' => ['text'], 'sold_on' => ['date', true]],
  'prepare' => function ($n) { if ($n['total'] <= 0) $n['total'] = $n['quantity'] * $n['unit_price']; return $n; },
  'before_update' => function ($pdo, $old, $new) {
    if ($new['total'] <= 0) json_out(['error' => 'Total must be greater than 0'], 400);
    crop_stock_sale($pdo, (int)$old['farm_id'], (string)$old['crop'], (float)$old['quantity'], +1);   // undo old sale
  },
  'after_update' => function ($pdo, $old, $new, $id) {
    crop_stock_sale($pdo, (int)$old['farm_id'], (string)$new['crop'], (float)$new['quantity'], -1);   // apply new sale
  },
  'before_delete' => function ($pdo, $old) {   // (runs after delete) sale removed -> stock back
    crop_stock_sale($pdo, (int)$old['farm_id'], (string)$old['crop'], (float)$old['quantity'], +1);
  },
]);
