# Local Development Startup Script
# Runs backend (Laravel) and frontend (React) with fresh database

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Starting Local Development Environment" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$projectRoot = $PSScriptRoot

# Kill any existing processes on ports 8000 and 3000
Write-Host "[1/5] Killing existing processes on ports 8000 and 3000..." -ForegroundColor Yellow
$port8000 = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
$port3000 = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique

if ($port8000) {
    Stop-Process -Id $port8000 -Force -ErrorAction SilentlyContinue
    Write-Host "   Killed process on port 8000" -ForegroundColor Green
}
if ($port3000) {
    Stop-Process -Id $port3000 -Force -ErrorAction SilentlyContinue
    Write-Host "   Killed process on port 3000" -ForegroundColor Green
}

# Backend: Fresh migration and seed
Write-Host ""
Write-Host "[2/5] Running database migrations (fresh + seed)..." -ForegroundColor Yellow
Set-Location "$projectRoot\backend"
php artisan migrate:fresh --seed
if ($LASTEXITCODE -ne 0) {
    Write-Host "   Migration failed!" -ForegroundColor Red
    exit 1
}
Write-Host "   Database ready!" -ForegroundColor Green

# Start Laravel server in background
Write-Host ""
Write-Host "[3/5] Starting Laravel backend server on port 8000..." -ForegroundColor Yellow
$backendJob = Start-Process -FilePath "php" -ArgumentList "artisan", "serve" -WorkingDirectory "$projectRoot\backend" -PassThru -WindowStyle Minimized
Write-Host "   Backend server started (PID: $($backendJob.Id))" -ForegroundColor Green

# Give backend a moment to start
Start-Sleep -Seconds 2

# Frontend: Start React
Write-Host ""
Write-Host "[4/5] Starting React frontend on port 3000..." -ForegroundColor Yellow
Set-Location "$projectRoot\frontend"

# Check if node_modules exists
if (-not (Test-Path "node_modules")) {
    Write-Host "   Installing npm dependencies..." -ForegroundColor Yellow
    npm install
}

$frontendJob = Start-Process -FilePath "npm" -ArgumentList "start" -WorkingDirectory "$projectRoot\frontend" -PassThru -WindowStyle Minimized
Write-Host "   Frontend server started (PID: $($frontendJob.Id))" -ForegroundColor Green

Write-Host ""
Write-Host "[5/5] Opening browser..." -ForegroundColor Yellow
Start-Sleep -Seconds 3
Start-Process "http://localhost:3000"

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Development Environment Ready!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Backend:  http://localhost:8000" -ForegroundColor White
Write-Host "  Frontend: http://localhost:3000" -ForegroundColor White
Write-Host ""
Write-Host "  Press Ctrl+C to stop all servers" -ForegroundColor Gray
Write-Host ""

# Keep script running and handle cleanup on exit
try {
    while ($true) {
        Start-Sleep -Seconds 1
    }
}
finally {
    Write-Host ""
    Write-Host "Stopping servers..." -ForegroundColor Yellow
    if ($backendJob -and !$backendJob.HasExited) { Stop-Process -Id $backendJob.Id -Force -ErrorAction SilentlyContinue }
    if ($frontendJob -and !$frontendJob.HasExited) { Stop-Process -Id $frontendJob.Id -Force -ErrorAction SilentlyContinue }
    Write-Host "Servers stopped. Goodbye!" -ForegroundColor Green
}
