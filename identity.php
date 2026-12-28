<?php
declare(strict_types=1);
require __DIR__.'/mail.php';
require __DIR__.'/verification-mail.php';
function googleReady(): bool {
    return getenv('GOOGLE_CLIENT_ID')&&getenv('GOOGLE_CLIENT_SECRET')&&getenv('BOLO_APP_URL');
}
function googleRequest(string $url,array $options): array {
    $ctx=stream_context_create(['http'=>$options+['timeout'=>8,'follow_location'=>0]]);
    $raw=@file_get_contents($url,false,$ctx);
    $data=$raw===false?null:json_decode($raw,true);
    if (!is_array($data)) fail(401);
    return $data;
}
function googleProfile(array $data): array {
    if (!googleReady()) fail(503);
    $origin=rtrim(getenv('BOLO_APP_URL'),'/');
    if (($_SERVER['HTTP_X_BOLO_OAUTH']??'')!=='popup'||($_SERVER['HTTP_ORIGIN']??'')!==$origin) fail(403);
    if (!is_string($data['code']??null)||!$data['code']||strlen($data['code'])>4096) fail(422);
    $token=googleRequest('https://oauth2.googleapis.com/token',['method'=>'POST',
        'header'=>'Content-Type: application/x-www-form-urlencoded','content'=>http_build_query([
            'code'=>$data['code'],'client_id'=>getenv('GOOGLE_CLIENT_ID'),'client_secret'=>getenv('GOOGLE_CLIENT_SECRET'),
            'redirect_uri'=>$origin,'grant_type'=>'authorization_code'])]);
    if (empty($token['access_token'])) fail(401);
    $profile=googleRequest('https://openidconnect.googleapis.com/v1/userinfo',['method'=>'GET','header'=>'Authorization: Bearer '.$token['access_token']]);
    $email=strtolower($profile['email']??'');
    if (!filter_var($email,FILTER_VALIDATE_EMAIL)||($profile['email_verified']??false)!==true||empty($profile['sub'])) fail(401);
    if (!str_ends_with($email,'@gmail.com')&&empty($profile['hd'])) fail(403);
    $profile['email']=$email;
    return $profile;
}
function authLimit(string $key,int $max,int $seconds): void {
    global $dir,$db;
    $attempts=new BoloRecord($db,"$dir/attempts-".hash('sha256',$key).'.json');
    $window=$attempts->read();
    if (!$window||$window['until']<=time()) $window=['until'=>time()+$seconds,'count'=>0];
    if (++$window['count']>$max) fail(429);
    $attempts->write(json_encode($window,JSON_THROW_ON_ERROR));
}
function challenge(array $record,bool $signup): never {
    $email=$record['user']['email'];
    authLimit('otp:'.$email,1,60);
    authLimit('hour:'.$email,5,3600);
    $code=(string)random_int(100000,999999);
    $challenge=bin2hex(random_bytes(32));
    sendCode($email,$code);
    $_SESSION['pending']=compact('record','signup','challenge')+['hash'=>password_hash($code,PASSWORD_DEFAULT),'until'=>time()+600,'tries'=>0];
    respond(compact('challenge','email'));
}
function signIn(array $user): never {
    session_regenerate_id(true);
    $_SESSION=['user'=>$user,'verified'=>true];
    respond($user);
}
function promptPassword(string $email,string $sub,bool $existing): never {
    $link=bin2hex(random_bytes(32));
    $_SESSION['googleProof']=compact('email','sub','existing','link')+['until'=>time()+300,'tries'=>0];
    respond(compact('email','existing','link'));
}
function authenticate(string $action,array $data): never {
    global $dir,$db;
    if ($action==='link') {
        $proof=$_SESSION['googleProof']??null;
        if (!$proof||$proof['until']<=time()||$proof['link']!==($data['link']??null)) fail(410);
        $email=$proof['email'];
        $key=hash('sha256',$email);
        if ($proof['existing']) authLimit('login:'.$email,15,300);
        $account=new BoloRecord($db,"$dir/account-$key.json");
        $record=$account->read();
        if (!$record||(isset($record['google'])&&$record['google']!==$proof['sub'])) fail(403);
        $password=$data['password']??null;
        if ($proof['existing']) {
            if (!is_string($password)||strlen($password)>72||!isset($record['hash'])||!password_verify($password,$record['hash'])) {
                if (++$_SESSION['googleProof']['tries']>=5) {unset($_SESSION['googleProof']);fail(410);}
                fail(401);
            }
            $record['verified']=true;
            $record['google']=$proof['sub'];
        } elseif (($data['skip']??false)!==true) {
            if (isset($record['hash'])||($record['google']??null)!==$proof['sub']) fail(409);
            if (!is_string($password)||strlen($password)>72||str_contains($password,"\0")||!preg_match('/^.{8,}$/us',$password)) fail(422);
            $record['hash']=password_hash($password,PASSWORD_DEFAULT);
        }
        $account->write(json_encode($record,JSON_THROW_ON_ERROR));
        signIn($record['user']);
    }
    if ($action==='verify'||$action==='resend') {
        $pending=$_SESSION['pending']??null;
        if (!$pending||$pending['until']<=time()||$pending['challenge']!==($data['challenge']??null)) fail(410);
        if ($action==='resend') challenge($pending['record'],$pending['signup']);
        $code=$data['code']??null;
        if (!is_string($code)||!preg_match('/^\d{6}$/D',$code)||!password_verify($code,$pending['hash'])) {
            if (++$_SESSION['pending']['tries']>=5) {unset($_SESSION['pending']);fail(410);}
            fail(401);
        }
        unset($_SESSION['pending']);
        $record=$pending['record'];
        $key=hash('sha256',$record['user']['email']);
        $account=new BoloRecord($db,"$dir/account-$key.json");
        $current=$account->read();
        if ($pending['signup']&&$current) fail(409);
        if (!$pending['signup']) {
            if (($current['user']['id']??null)!==$record['user']['id']) fail(409);
            $record=$current;
        }
        $record['verified']=true;
        $account->write(json_encode($record,JSON_THROW_ON_ERROR));
        signIn($record['user']);
    }
    $google=$action==='google'?googleProfile($data):null;
    $email=$google['email']??(is_string($data['email']??null)?strtolower(trim($data['email'])):'');
    if (!filter_var($email,FILTER_VALIDATE_EMAIL)) fail(422);
    $password=$data['password']??null;
    if (!$google&&(!is_string($password)||strlen($password)>72||str_contains($password,"\0"))) fail(422);
    if ($action==='login') authLimit('login:'.$email,15,300);
    $key=hash('sha256',$email);
    $account=new BoloRecord($db,"$dir/account-$key.json");
    $record=$account->read();
    if ($google) {
        if ($record&&empty($record['verified'])) promptPassword($email,$google['sub'],true);
        if (isset($record['google'])&&$record['google']!==$google['sub']) fail(403);
        $name=$google['name']??'';
        if (!validName($name)) $name='Bolo User';
        $record??=['user'=>compact('email','name')+['id'=>bin2hex(random_bytes(16))]];
        $record['verified']=true;
        $record['google']=$google['sub'];
        $account->write(json_encode($record,JSON_THROW_ON_ERROR));
        if (!isset($record['hash'])) promptPassword($email,$google['sub'],false);
        signIn($record['user']);
    }
    unset($account);
    if ($action==='signup') {
        $name=is_string($data['name']??null)?trim($data['name']):'';
        if (!validName($name)||!preg_match('/^.{8,}$/us',$password)) fail(422);
        if ($record) fail(409);
        challenge(['user'=>compact('email','name')+['id'=>bin2hex(random_bytes(16))],'hash'=>password_hash($password,PASSWORD_DEFAULT)],true);
    }
    if (!isset($record['hash'])||!password_verify($password,$record['hash'])) fail(401);
    signIn($record['user']);
}
