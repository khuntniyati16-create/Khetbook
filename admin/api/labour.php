<?php
// admin/api/labour.php — admin: all labour/wage records of all farmers (edit / delete).
require __DIR__ . '/lib/crud.php';
admin_crud([
  'table'  => 'labour', 'key' => 'labour', 'order' => 't.work_date DESC, t.id DESC',
  'select' => 'SELECT t.*, f.farm_name, CONCAT(u.first_name, " ", u.last_name) AS owner_name FROM labour t JOIN farms f ON f.id=t.farm_id JOIN users u ON u.id=f.user_id',
  'fields' => [
    'worker_name' => ['text', true], 'work_date' => ['date', true], 'work_type' => ['text', true],
    'wage_amount' => ['num'], 'paid_status' => ['enum', false, ['paid', 'unpaid']],
  ],
]);
