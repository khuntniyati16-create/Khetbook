<?php
// admin/api/inventory.php — admin: all inventory items of all farmers (edit / delete).
require __DIR__ . '/lib/crud.php';
admin_crud([
  'table'  => 'inventory', 'key' => 'inventory', 'order' => 'f.farm_name, t.item_name',
  'select' => 'SELECT t.*, f.farm_name, CONCAT(u.first_name, " ", u.last_name) AS owner_name FROM inventory t JOIN farms f ON f.id=t.farm_id JOIN users u ON u.id=f.user_id',
  'fields' => [
    'item_name' => ['text', true],
    'category'  => ['enum', false, ['seed', 'fertilizer', 'pesticide', 'other', 'harvest']],
    'quantity'  => ['num'], 'unit' => ['text', true], 'low_stock_threshold' => ['num'],
    'purchase_date' => ['date'], 'cost' => ['num'],
  ],
]);
