<?php
declare(strict_types=1);

// A manager owns a workspace. Older records contain just the private task array.
function workspaceRecord(string $id): BoloRecord {
    global $db,$dir;
    if (!preg_match('/^[a-f0-9]{32}$/D',$id)) fail(403);
    return new BoloRecord($db,"$dir/tasks-$id.json");
}
function readWorkspace(BoloRecord $store): array {
    $data=$store->read() ?? [];
    return array_is_list($data) ? ['tasks'=>$data,'members'=>[],'joined'=>[],'events'=>[]] : $data;
}
function writeWorkspace(BoloRecord $store,array $space): void {
    $store->write(json_encode($space,JSON_THROW_ON_ERROR));
}
function loadWorkspace(string $id): array {
    $store=workspaceRecord($id);
    return readWorkspace($store);
}
function eventFor(array &$s,string $recipient,string $message): void {
    array_unshift($s['events'],['id'=>bin2hex(random_bytes(16)),'recipient'=>$recipient,
        'message'=>$message,'at'=>(int)(microtime(true)*1000),'read'=>false]);
    $s['events']=array_slice($s['events'],0,500);
}
function liveEmail(): bool {
    return getenv('RESEND_API_KEY') && getenv('BOLO_MAIL_FROM') && getenv('BOLO_APP_URL');
}
function appUrl(): string {
    return rtrim(getenv('BOLO_APP_URL') ?: 'http://127.0.0.1:8000','/');
}
function inviteUrl(string $owner,array $member): string {
    return appUrl().'/#join='.$owner.'.'.$member['code'];
}
function mailEvent(array &$s,string $owner,array $m,string $subject,string $text): array {
    eventFor($s,$owner,$subject.' · '.$m['name']);
    $s['events'][0]['mail']=['to'=>$m['email'],'subject'=>$subject,'text'=>$text,'state'=>liveEmail()?'queued':'preview'];
    return $s['events'][0];
}
function assignmentMail(array &$s,string $owner,string $manager,array $member,array $t): array {
    $url=isset($member['code'])?'Sign in with '.$member['email']." and accept your invitation:\n".inviteUrl($owner,$member):"Open your dashboard:\n".appUrl().'/#inbox';
    return mailEvent($s,$owner,$member,'New task from '.$manager,
        "Hi ".$member['name'].",\n\n".$manager." assigned you a task.\n\n".$t['title']."\nPriority: ".$t['priority']."\nDue: ".($t['date']?:'No due date')."\n\n".$url);
}
function sendNotification(string $owner,?array $job): void {
    if (!$job || !liveEmail()) return;
    $mail=$job['mail'];
    $body=['from'=>getenv('BOLO_MAIL_FROM'),'to'=>[$mail['to']],'subject'=>$mail['subject'],'text'=>$mail['text']];
    $context=stream_context_create(['http'=>[
        'method'=>'POST','timeout'=>8,'follow_location'=>0,'ignore_errors'=>true,
        'header'=>['Content-Type: application/json','Authorization: Bearer '.getenv('RESEND_API_KEY'),'Idempotency-Key: '.$job['id']],
        'content'=>json_encode($body,JSON_THROW_ON_ERROR)
    ]]);
    $result=@file_get_contents('https://api.resend.com/emails',false,$context);
    $ok=$result!==false && preg_match('/^HTTP\/\S+ 2\d\d/',$http_response_header[0] ?? '');
    $store=workspaceRecord($owner);
    $s=readWorkspace($store);
    foreach ($s['events'] as $i=>$e) if ($e['id']===$job['id']) {
        $s['events'][$i]['mail']['state']=$ok?'sent':'failed';
        writeWorkspace($store,$s);
        break;
    }
}
function memberBy(array $s,string $key,string $value): ?array {
    foreach ($s['members'] as $m) if (($m[$key] ?? null)===$value) return $m;
    return null;
}
function nameKey(string $name): string {
    return strtolower(preg_replace('/ +/',' ',trim($name)));
}
function targetMember(array $s,string $name): ?array {
    foreach ($s['members'] as $m) if (nameKey($m['name'])===nameKey($name)) return $m;
    return null;
}
function pendingInvitations(array $user): array {
    global $dir,$db;
    $key=hash('sha256',$user['email']);
    $account=new BoloRecord($db,"$dir/account-$key.json");
    $record=$account->read();
    unset($account);
    if (empty($record['verified'])||$record['user']['id']!==$user['id']) return [];
    // Include invitations created before signup. Recheck current membership and expiry.
    if ($db) {
        $query=$db->prepare("SELECT id FROM bolo_records WHERE id LIKE 'tasks-%.json' AND strpos(content,?)>0");
        $query->execute([json_encode($user['email'],JSON_THROW_ON_ERROR)]);
        $files=$query->fetchAll(PDO::FETCH_COLUMN);
    } else $files=glob("$dir/tasks-*.json")?:[];
    $items=[];
    foreach ($files as $file) {
        if (!preg_match('/^tasks-([a-f0-9]{32})[.]json$/D',basename($file),$parts)) continue;
        $team=loadWorkspace($parts[1]);
        $m=memberBy($team,'email',$user['email']);
        if (isset($m['code'])&&!isset($m['userId'])&&$m['expires']>time()*1000) {
            $items[]=['manager'=>$team['name'],'invite'=>$parts[1].'.'.$m['code']];
        }
    }
    return $items;
}
function teamEndpoint(string $action,string $method,array $user): never {
    $id=$user['id'];
    if ($action==='dashboard' && $method==='GET') {
        $s=loadWorkspace($id);
        $members=$received=$alerts=$joinedTeams=[];
        foreach ($s['members'] as $m) {
            $members[]=['id'=>$m['id'],'name'=>$m['name'],'email'=>$m['email'],'active'=>isset($m['userId']),
                'link'=>isset($m['code'])?inviteUrl($id,$m):null,'expires'=>$m['expires']];
        }
        foreach ([$id,...$s['joined']] as $owner) {
            $team=$owner===$id?$s:loadWorkspace($owner);
            $member=memberBy($team,'userId',$id);
            if ($owner!==$id && !$member) continue;
            if ($member) $joinedTeams[]=['owner'=>$owner,'manager'=>$team['name'],'name'=>$member['name']];
            if ($member) foreach ($team['tasks'] as $t) {
                if (($t['memberId'] ?? null)===$member['id']) $received[]=$t+['owner'=>$owner,'manager'=>$team['name']];
            }
            foreach ($team['events'] as $e) if ($e['recipient']===$id) $alerts[]=$e+['owner'=>$owner];
        }
        usort($alerts,fn($a,$b)=>$b['at']<=>$a['at']);
        $invitations=pendingInvitations($user);
        respond(compact('members','received','alerts','invitations','joinedTeams')+['joinedCount'=>count($joinedTeams),'emailMode'=>liveEmail()?'live':'preview']);
    }
    if ($method!=='POST') fail(405);
    $b=json_decode(file_get_contents('php://input',false,null,0,8192),true);
    if (!is_array($b)) fail(422);
    if ($action==='sendTask') {
        $store=workspaceRecord($id);
        $s=readWorkspace($store);
        $i=array_search($b['id']??null,array_column($s['tasks'],'id'),true);
        if ($i===false || !isset($s['tasks'][$i]['memberId'])) fail(404);
        $task=$s['tasks'][$i];
        $member=memberBy($s,'id',$task['memberId']);
        if (!$member) fail(404);
        if (!liveEmail()) fail(503);
        if (isset($member['code']) && $member['expires']<=time()*1000) fail(410);
        if (count(array_filter($s['events'],fn($e)=>isset($e['mail'])&&$e['at']>(time()-3600)*1000))>=50) fail(429);
        $job=assignmentMail($s,$id,$user['name'],$member,$task);
        writeWorkspace($store,$s);
        unset($store);
        sendNotification($id,$job);
    } elseif ($action==='invite') {
        $name=is_string($b['name']??null)?preg_replace('/ +/',' ',trim($b['name'])):'';
        $email=is_string($b['email']??null)?strtolower(trim($b['email'])):'';
        if (!validName($name)||!filter_var($email,FILTER_VALIDATE_EMAIL)||$email===$user['email']) fail(422);
        $store=workspaceRecord($id);
        $s=readWorkspace($store);
        $s['name']=$user['name'];
        $m=memberBy($s,'email',$email);
        if (isset($b['replaceId'])) {
            if (!is_string($b['replaceId'])) fail(422);
            $pending=memberBy($s,'id',$b['replaceId']);
            if (!$pending||isset($pending['userId'])||($m&&$m['id']!==$pending['id'])) fail(409);
            $m=$pending;
            $m['email']=$email;
        }
        $other=targetMember($s,$name);
        // A pending member may change email while keeping the same name and ID.
        if (isset($m['userId'])||($m && nameKey($m['name'])!==nameKey($name))||($other && $other['id']!==($m['id']??null))) fail(409);
        if (count(array_filter($s['events'],fn($e)=>isset($e['mail'])&&$e['at']>(time()-3600)*1000))>=50) fail(429);
        $m??=['id'=>bin2hex(random_bytes(16)),'name'=>$name,'email'=>$email];
        $ids=$b['shareIds']??[];
        if (!is_array($ids)) fail(422);
        foreach ($ids as $taskId) {
            $i=array_search($taskId,array_column($s['tasks'],'id'),true);
            if ($i===false||isset($s['tasks'][$i]['memberId'])||
                !in_array(str_replace(' ','',nameKey($s['tasks'][$i]['person'])),[str_replace(' ','',nameKey($name)),explode(' ',nameKey($name))[0]],true)) fail(409);
            $s['tasks'][$i]['memberId']=$m['id'];
            $s['tasks'][$i]['person']=$m['name'];
        }
        $m['code']=bin2hex(random_bytes(24));
        $m['expires']=(time()+604800)*1000;
        $s['members'][$m['id']]=$m;
        $job=mailEvent($s,$id,$m,'Team invitation from '.$s['name'],
            "Hi $name,\n\n".$s['name']." invited you to Bolo. Sign in or sign up with $email and accept within 7 days.\n\n".inviteUrl($id,$m));
        writeWorkspace($store,$s);
        unset($store);
        sendNotification($id,$job);
    } elseif ($action==='join') {
        if (!is_string($b['invite']??null)||!preg_match('/^([a-f0-9]{32})\.([a-f0-9]{48})$/D',$b['invite'],$parts)) fail(403);
        [, $owner,$code]=$parts;
        if ($owner===$id) fail(403);
        $team=loadWorkspace($owner);
        $m=memberBy($team,'code',$code);
        if (!$m||$m['expires']<=time()*1000) fail(410);
        if ($m['email']!==$user['email']) fail(403);
        // This index is only a lookup hint. Every read and status write checks actual membership.
        $store=workspaceRecord($id);
        $s=readWorkspace($store);
        if (!in_array($owner,$s['joined'],true)) $s['joined'][]=$owner;
        writeWorkspace($store,$s);
        unset($store);
        $store=workspaceRecord($owner);
        $team=readWorkspace($store);
        $m=memberBy($team,'code',$code);
        if (!$m||$m['expires']<=time()*1000) fail(410);
        if ($m['email']!==$user['email']) fail(403);
        $m['userId']=$id;
        unset($m['code']);
        $team['members'][$m['id']]=$m;
        eventFor($team,$owner,$m['name'].' joined your team.');
        eventFor($team,$id,'You joined '.$team['name'].'’s team.');
        writeWorkspace($store,$team);
    } elseif ($action==='status') {
        $owner=$b['owner']??null;
        if (!in_array($owner,loadWorkspace($id)['joined'],true)) fail(403);
        $store=workspaceRecord($owner);
        $s=readWorkspace($store);
        $member=memberBy($s,'userId',$id);
        $i=array_search($b['id']??null,array_column($s['tasks'],'id'),true);
        if (!$member||$i===false||($s['tasks'][$i]['memberId']??null)!==$member['id']) fail(403);
        $status=$b['status']??null;
        if (!in_array($status,['To do','Accepted','In progress','Completed'],true)) fail(422);
        if ($s['tasks'][$i]['status']!==$status) {
            $s['tasks'][$i]['status']=$status;
            eventFor($s,$owner,$member['name'].' updated “'.$s['tasks'][$i]['title'].'” to '.$status.'.');
            writeWorkspace($store,$s);
        }
    } elseif ($action==='read') {
        foreach ([$id,...loadWorkspace($id)['joined']] as $owner) {
            $store=workspaceRecord($owner);
            $s=readWorkspace($store);
            foreach ($s['events'] as $i=>$e) if ($e['recipient']===$id) $s['events'][$i]['read']=true;
            writeWorkspace($store,$s);
            unset($store);
        }
    } else fail(404);
    respond(['ok'=>true]);
}
