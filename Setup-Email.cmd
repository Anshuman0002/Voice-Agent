@echo off
cd /d "%~dp0"
echo Enter your verified Resend sender address and API key for automatic task emails.
echo The key will be hidden and stored in .env.local on this computer.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; if(Test-Path -LiteralPath '.env.local'){throw 'Already configured. Edit .env.local to change the sender.'}; $from=(Read-Host 'Verified sender email').Trim(); if($from -notmatch '^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'){throw 'Invalid email'}; $secret=Read-Host 'Resend API key' -AsSecureString; $key=[Net.NetworkCredential]::new('', $secret).Password.Trim(); if($key -notmatch '^re_[A-Za-z0-9_-]+$'){throw 'Invalid key format'}; @(('RESEND_API_KEY='+$key),('BOLO_MAIL_FROM='+$from),'BOLO_APP_URL=http://localhost:5173') -join [Environment]::NewLine | Set-Content -LiteralPath '.env.local' -Encoding ASCII; Write-Host 'Saved. Refresh Bolo in a few seconds. Check Notifications after sending.'"
pause
