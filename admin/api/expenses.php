<?php
// admin/api/expenses.php — admin: all expenses of all farmers (edit / delete).
require __DIR__ . '/lib/crud.php';
admin_crud([
  'table'  => 'expenses', 'key' => 'expenses', 'order' => 't.spent_on DESC, t.id DESC',
  'select' => 'SELECT t.*, f.farm_name, CONCAT(u.first_name, " ", u.last_name) AS owner_name FROM expenses t JOIN farms f ON f.id=t.farm_id JOIN users u ON u.id=f.user_id',
  'fields' => ['crop' => ['text'], 'category' => ['text'], 'description' => ['text'], 'amount' => ['num', true], 'spent_on' => ['date', true]],
]);
