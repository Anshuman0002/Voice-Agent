<?php
declare(strict_types=1);

function mailReady(): bool {
    return (getenv('BREVO_API_KEY')||getenv('RESEND_API_KEY')) && getenv('BOLO_MAIL_FROM');
}
function sendMail(string $to,string $subject,string $text,?string $id=null): bool {
    $headers=['Content-Type: application/json'];
    $from=getenv('BOLO_MAIL_FROM');
    if ($key=getenv('BREVO_API_KEY')) {
        $url='https://api.brevo.com/v3/smtp/email';
        $headers[]='api-key: '.$key;
        $body=['sender'=>['name'=>'Bolo','email'=>$from],'to'=>[['email'=>$to]],'subject'=>$subject,'textContent'=>$text];
    } else {
        $url='https://api.resend.com/emails';
        $headers[]='Authorization: Bearer '.getenv('RESEND_API_KEY');
        if ($id) $headers[]='Idempotency-Key: '.$id;
        $body=['from'=>$from,'to'=>[$to],'subject'=>$subject,'text'=>$text];
    }
    $options=['method'=>'POST','timeout'=>8,'follow_location'=>0,'ignore_errors'=>true,
        'header'=>$headers,'content'=>json_encode($body,JSON_THROW_ON_ERROR)];
    $result=@file_get_contents($url,false,stream_context_create(['http'=>$options]));
    return $result!==false && preg_match('/^HTTP\/\S+ 2\d\d/',$http_response_header[0]??'')===1;
}
