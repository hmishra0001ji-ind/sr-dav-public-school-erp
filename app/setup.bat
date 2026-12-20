@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

echo ==========================================
echo  SR DAV Pundag - Setup
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found.
  echo Install Node.js 20+ from https://nodejs.org/ and run setup.bat again.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do set NODEVER=%%v
echo [OK] Node.js found: %NODEVER%

if not exist "data" (
  mkdir "data"
  echo [OK] Created data folder.
) else (
  echo [OK] Data folder exists.
)

if not exist ".env" (
  if exist ".env.example" (
    copy /Y ".env.example" ".env" >nul
    echo [OK] Created .env from .env.example
  ) else (
    echo [INFO] No .env.example found, skipping.
  )
) else (
  echo [OK] .env already exists.
)

echo.
echo Setup complete.
echo Default local login users are created on first server start.
echo See SETUP_CREDENTIALS.txt for local dev credentials.
echo.
echo Starting the app now...
echo.
call run.bat
