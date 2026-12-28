<?php
declare(strict_types=1);
function sendCode(string $email,string $code): void {
    if (!mailReady()) fail(503);
    if (!sendMail($email,'Verify your Bolo email',"Your Bolo verification code is $code. It expires in 10 minutes. Do not share this code.")) fail(502);
}
