@echo off
title Local Dev Environment
echo ========================================
echo   Starting Local Development Environment
echo ========================================
echo.

REM Kill port 3000
echo [1/4] Killing port 3000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING') do taskkill /PID %%a /F 2>nul

REM Kill port 8000
echo [2/4] Killing port 8000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8000 ^| findstr LISTENING') do taskkill /PID %%a /F 2>nul

REM Backend setup
echo.
echo [3/4] Running migrate:fresh --seed...
cd /d "%~dp0backend"
call php artisan migrate:fresh --seed
if errorlevel 1 (
    echo Migration failed!
    pause
    exit /b 1
)

REM Start backend in new window
echo Starting Laravel backend...
start "Laravel Backend" cmd /k "php artisan serve"

REM Frontend setup
echo.
echo [4/4] Starting React frontend...
cd /d "%~dp0frontend"
start "React Frontend" cmd /k "npm start"

echo.
echo ========================================
echo   Development Environment Starting!
echo ========================================
echo.
echo   Backend:  http://localhost:8000
echo   Frontend: http://localhost:3000
echo.
echo   Close this window or press any key to exit.
echo   (Servers will keep running in their own windows)
pause >nul
