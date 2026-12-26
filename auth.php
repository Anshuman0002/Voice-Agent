<?php
declare(strict_types=1);

function validName(string $name): bool {
    return preg_match('/^\p{L}[\p{L}\p{M} ]{0,59}$/uD', $name) === 1;
}

function respond(mixed $data): never {
    exit(json_encode($data, JSON_THROW_ON_ERROR));
}
function requireAccount(string $dir, string $method, ?PDO $db): string {
    if ($method !== 'GET' && ($_SERVER['CONTENT_TYPE'] ?? '') !== 'application/json') fail(415);
    session_name('bolo_php');
    session_start([
        'use_strict_mode'=>1, 'use_only_cookies'=>1, 'cookie_httponly'=>1,
        'cookie_samesite'=>'Strict', 'cookie_secure'=>getenv('BOLO_HOSTED') || !empty($_SERVER['HTTPS'])
    ]);
    $action = $_GET['auth'] ?? '';
    $user = $_SESSION['user'] ?? null;
    if ($action === 'session' && $method === 'GET') respond($user);
    if ($action === 'logout' && $method === 'POST') {
        $_SESSION = [];
        session_destroy();
        setcookie(session_name(), '', ['expires'=>1, 'path'=>'/', 'httponly'=>true, 'samesite'=>'Strict']);
        respond(null);
    }
    if ($action !== '') {
        if ($method !== 'POST' || !in_array($action,['login','signup'],true)) fail(405);
        $data = json_decode(file_get_contents('php://input',false,null,0,8192),true);
        foreach (['email','password'] as $field) if (!is_string($data[$field] ?? null)) fail(422);
        $email = strtolower(trim($data['email']));
        $password = $data['password'];
        if (!filter_var($email,FILTER_VALIDATE_EMAIL) || strlen($password)>72 || str_contains($password,"\0")) fail(422);
        $key = hash('sha256',$email);
        if ($db) {
            // Bound repeated sign-in attempts against a single email across sessions.
            $attempts = new BoloRecord($db,"$dir/attempts-$key.json");
            $window = $attempts->read();
            if (!$window || $window['until']<=time()) $window=['until'=>time()+300,'count'=>0];
            if (++$window['count']>15) {
                header('Retry-After: '.max(1,$window['until']-time()));
                fail(429);
            }
            $attempts->write(json_encode($window,JSON_THROW_ON_ERROR));
        }
        $account = new BoloRecord($db,"$dir/account-$key.json");
        $record = $account->read();
        if ($action === 'signup') {
            $name = is_string($data['name'] ?? null) ? trim($data['name']) : '';
            if (!validName($name) || !preg_match('/^.{8,}$/us',$password)) fail(422);
            if ($record !== null) fail(409);
            $id = bin2hex(random_bytes(16));
            $hash = password_hash($password,PASSWORD_DEFAULT);
            $user = compact('id','email','name');
            $json = json_encode(compact('user','hash'),JSON_THROW_ON_ERROR);
            $account->write($json);
        } else {
            if (!$record) fail(401);
            if (!password_verify($password,$record['hash'])) fail(401);
            $user = $record['user'];
        }
        session_regenerate_id(true);
        $_SESSION['user'] = $user;
        respond($user);
    }
    if (!$user || ($_SERVER['HTTP_X_BOLO_USER'] ?? '') !== $user['id']) fail(401);
    return $user['id'];
}
