<?php
declare(strict_types=1);
function sendCode(string $email,string $code): void {
    if (!getenv('RESEND_API_KEY')||!getenv('BOLO_MAIL_FROM')) fail(503);
    $body=['from'=>getenv('BOLO_MAIL_FROM'),'to'=>[$email],'subject'=>'Verify your Bolo email',
        'text'=>"Your Bolo verification code is $code. It expires in 10 minutes. Do not share this code."];
    $options=['method'=>'POST','timeout'=>8,'follow_location'=>0,
        'header'=>['Content-Type: application/json','Authorization: Bearer '.getenv('RESEND_API_KEY')],
        'content'=>json_encode($body,JSON_THROW_ON_ERROR)];
    if (@file_get_contents('https://api.resend.com/emails',false,stream_context_create(['http'=>$options]))===false) fail(502);
}
