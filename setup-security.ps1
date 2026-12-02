# Generates strong secrets and writes them into .env (Windows PowerShell)

Write-Host "Security configuration for Mouhamed VJ" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Generating strong random secrets..." -ForegroundColor Green
Write-Host ""

# DB_PASSWORD: 32 character strong random
$dbBytes = New-Object byte[] 24
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($dbBytes)
$DB_PASSWORD = [System.Convert]::ToBase64String($dbBytes)

# ADMIN_PASSWORD: 24 character random
$adminBytes = New-Object byte[] 18
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($adminBytes)
$ADMIN_PASSWORD = [System.Convert]::ToBase64String($adminBytes)

Write-Host "Generated secrets (save them in a password manager):" -ForegroundColor Cyan
Write-Host "DB_PASSWORD=$DB_PASSWORD" -ForegroundColor White
Write-Host "ADMIN_PASSWORD=$ADMIN_PASSWORD" -ForegroundColor White
Write-Host ""

if (-not (Test-Path ".env")) {
    Write-Host "Creating .env file from template..." -ForegroundColor Green
    Copy-Item ".env.example" ".env"
} else {
    Write-Host "Using existing .env file..." -ForegroundColor Yellow
}

$envContent = Get-Content ".env" -Raw
$envContent = $envContent -replace '(?m)^DB_PASSWORD=.*', "DB_PASSWORD=$DB_PASSWORD"
$envContent = $envContent -replace '(?m)^ADMIN_PASSWORD=.*', "ADMIN_PASSWORD=$ADMIN_PASSWORD"
Set-Content ".env" $envContent -Encoding UTF8

Write-Host ".env file updated." -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "1. Never commit .env to git"
Write-Host "2. Set PUBLIC_SITE_URL and CORS_ORIGIN for your domain"
Write-Host "3. Run: npm run seed (creates the admin account)"
Write-Host ""
