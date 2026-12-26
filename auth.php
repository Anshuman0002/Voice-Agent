<?php
declare(strict_types=1);

require __DIR__.'/identity.php';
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
    $user = !empty($_SESSION['verified']) ? $_SESSION['user'] : null;
    if ($action === 'session' && $method === 'GET') respond($user);
    if ($action === 'logout' && $method === 'POST') {
        $_SESSION = [];
        session_destroy();
        setcookie(session_name(), '', ['expires'=>1, 'path'=>'/', 'httponly'=>true, 'samesite'=>'Strict']);
        respond(null);
    }
    if ($action==='options'&&$method==='GET') respond(['googleId'=>googleReady()?getenv('GOOGLE_CLIENT_ID'):null]);
    if ($action!=='') {
        if ($method!=='POST'||!in_array($action,['signup','login','verify','resend','google','link'],true)) fail(405);
        $data=json_decode(file_get_contents('php://input',false,null,0,8192),true);
        if (!is_array($data)) fail(422);
        authenticate($action,$data);
    }
    if (!$user || ($_SERVER['HTTP_X_BOLO_USER'] ?? '') !== $user['id']) fail(401);
    return $user['id'];
}
