$ErrorActionPreference = 'Stop'
$path = Join-Path $PSScriptRoot '.env.local'
function Read-BoloField([string]$Label, [string]$Pattern, [switch]$Secret) {
    while ($true) {
        if ($Secret) {
            $secure = Read-Host "$Label (hidden, Enter to skip)" -AsSecureString
            $value = [Net.NetworkCredential]::new('', $secure).Password.Trim()
        } else {
            $value = ([string](Read-Host "$Label (Enter to skip)")).Trim()
        }
        if (!$value -or $value -cmatch $Pattern) { return $value }
        Write-Host "Invalid $Label. Paste the full value and try again." -ForegroundColor Yellow
    }
}

function Save-BoloPair($First, $Second, $Value, $Other) {
    $lines = @()
    if (Test-Path -LiteralPath $path) {
        $lines = @(Get-Content -LiteralPath $path -Encoding UTF8 | Where-Object { $_ -notmatch "^\s*($First|$Second)\s*=" })
    }
    if (!($lines -match '^\s*BOLO_APP_URL\s*=')) { $lines += 'BOLO_APP_URL=http://localhost:5173' }
    $lines += "$First=$Value"
    $lines += "$Second=$Other"
    [IO.File]::WriteAllLines($path, [string[]]$lines, [Text.UTF8Encoding]::new($false))
}

try {
    Write-Host 'Bolo login setup | http://localhost:5173'
    Write-Host 'Settings are stored in .env.local. Keep this file private.'
    Write-Host "`n1. Continue with Google" -ForegroundColor Cyan
    $id = Read-BoloField 'Google Client ID' '^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$'
    if ($id) {
        $secret = Read-BoloField 'Google Client Secret' '^[A-Za-z0-9_-]+$' -Secret
        if ($secret) {
            Save-BoloPair 'GOOGLE_CLIENT_ID' 'GOOGLE_CLIENT_SECRET' $id $secret
            Write-Host 'Google settings saved. Refresh Bolo in a few seconds.' -ForegroundColor Green
        } else { Write-Host 'Google settings unchanged.' }
    } else { Write-Host 'Google settings unchanged.' }
    Write-Host '2. Email verification (optional setup)' -ForegroundColor Cyan
    $from = Read-BoloField 'Verified Resend sender email' '^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
    if ($from) {
        $key = Read-BoloField 'Resend API key' '^re_[A-Za-z0-9_-]+$' -Secret
        if ($key) {
            Save-BoloPair 'BOLO_MAIL_FROM' 'RESEND_API_KEY' $from $key
            Write-Host 'Email settings saved.' -ForegroundColor Green
        } else { Write-Host 'Email settings unchanged.' }
    } else { Write-Host 'Email settings unchanged.' }
} catch {
    Write-Host ('Setup failed. Check folder permissions. Error type: ' + $_.Exception.GetType().Name) -ForegroundColor Red
    exit 1
}
