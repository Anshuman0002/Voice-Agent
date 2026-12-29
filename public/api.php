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
require dirname(__DIR__).'/team.php';
$db = database();
$method = $_SERVER['REQUEST_METHOD'];
if (isset($_GET['health'])) {
    if ($method === 'HEAD') exit;
    if ($method === 'GET') respond(['ok'=>true]);
}
$owner = requireAccount($dir,$method,$db);
$user=$_SESSION['user'];
session_write_close();
if (isset($_GET['team'])) teamEndpoint($_GET['team'],$method,$user);
$list = workspaceRecord($owner);
$space = readWorkspace($list);
$tasks = $space['tasks'];
if ($method === 'GET') exit(json_encode($tasks));
$t = json_decode(file_get_contents('php://input',false,null,0,8192),true);
if (!is_array($t) || !is_string($t['id'] ?? null) || !preg_match('/^[a-zA-Z0-9-]{1,64}$/D',$t['id'])) fail(422);
$i = array_search($t['id'],array_column($tasks,'id'),true);
$old = $i===false ? null : $tasks[$i];
$job = null;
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
        !in_array($t['status'],['To do','Accepted','In progress','Completed'],true) ||
        ($t['date'] !== '' && (!$d || $d->format('Y-m-d') !== $t['date']))) fail(422);
    $share=($t['linkMember']??false)===true;
    $t = array_intersect_key($t,array_flip(['id','title','person','date','priority','status']));
    $member=targetMember($space,$t['person']);
    if (!$member) {
        $compact=str_replace(' ','',nameKey($t['person']));
        $similar=array_values(array_filter($space['members'],fn($m)=>str_replace(' ','',nameKey($m['name']))===$compact));
        if (count($similar)===1) $member=$similar[0];
    }
    if ($share&&!$member) fail(409);
    if ($member && (!$old||isset($old['memberId'])||$share)) {
        $t['memberId']=$member['id'];
        $t['person']=$member['name'];
        if (($old['memberId']??null)!==$member['id']) {
            if (isset($member['userId'])) eventFor($space,$member['userId'],$user['name'].' assigned you “'.$t['title'].'”.');
            $job=assignmentMail($space,$owner,$user['name'],$member,$t);
        } elseif (isset($member['userId']) && $old!=$t) {
            eventFor($space,$member['userId'],$user['name'].' updated “'.$t['title'].'”.');
        }
    }
    if ($method === 'POST' && $i === false) array_unshift($tasks,$t);
    elseif ($method === 'PUT' && $i !== false) $tasks[$i] = $t;
    else fail(409);
} else fail(405);
if (isset($old['memberId']) && ($method==='DELETE'||$old['memberId']!==($t['memberId']??null))) {
    $prior=memberBy($space,'id',$old['memberId']);
    if (isset($prior['userId'])) eventFor($space,$prior['userId'],'“'.$old['title'].'” was removed from your assignments.');
}
$space['tasks']=$tasks;
writeWorkspace($list,$space);
unset($list);
sendNotification($owner,$job);
respond($tasks);
