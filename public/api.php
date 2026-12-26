<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function fail(int $status): never {
    http_response_code($status);
    exit('{"error":"Request failed"}');
}
$dir = dirname(__DIR__) . '/data';
if (!is_dir($dir) && !@mkdir($dir,0700) && !is_dir($dir)) fail(500);
require dirname(__DIR__).'/auth.php';
require dirname(__DIR__).'/storage.php';
$db = database();
$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'GET' && isset($_GET['health'])) respond(['ok'=>true]);
$owner = requireAccount($dir,$method,$db);
$list = new BoloRecord($db,"$dir/tasks-$owner.json");
$tasks = $list->read() ?? [];
if ($method === 'GET') exit(json_encode($tasks));
$t = json_decode(file_get_contents('php://input',false,null,0,8192),true);
if (!is_array($t) || !is_string($t['id'] ?? null) || !preg_match('/^[a-zA-Z0-9-]{1,64}$/D',$t['id'])) fail(422);
$i = array_search($t['id'],array_column($tasks,'id'),true);
if ($method === 'DELETE') {
    if ($i === false) fail(404);
    array_splice($tasks,$i,1);
} elseif ($method === 'POST' || $method === 'PUT') {
    foreach (['title','person','date','priority','status'] as $key) {
        if (!is_string($t[$key] ?? null) || strlen($t[$key]) > 800) fail(422);
    }
    $d = DateTime::createFromFormat('!Y-m-d',$t['date']);
    $t['person'] = trim($t['person']);
    if (!trim($t['title']) || !validName($t['person']) ||
        !in_array($t['priority'],['High','Medium','Low'],true) ||
        !in_array($t['status'],['To do','In progress','Completed'],true) ||
        ($t['date'] !== '' && (!$d || $d->format('Y-m-d') !== $t['date']))) fail(422);
    $t = array_intersect_key($t,array_flip(['id','title','person','date','priority','status']));
    if ($method === 'POST' && $i === false) array_unshift($tasks,$t);
    elseif ($method === 'PUT' && $i !== false) $tasks[$i] = $t;
    else fail(409);
} else fail(405);
$json = json_encode($tasks,JSON_THROW_ON_ERROR);
$list->write($json);
echo $json;
