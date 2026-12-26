<?php
// Mounted only inside the isolated CI container, outside the public web root.
function sendCode(string $email,string $code): void {
    file_put_contents('/tmp/verification-'.bin2hex($email),$code);
}
