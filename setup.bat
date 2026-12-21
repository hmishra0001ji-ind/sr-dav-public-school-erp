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
  echo Please install Node.js (LTS) from https://nodejs.org/
  echo Then run this setup.bat file again.
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do set NODEVER=%%v
echo [OK] Node.js found: %NODEVER%

if not exist "app\data" (
  mkdir "app\data"
  echo [OK] Created app\data folder.
) else (
  echo [OK] app\data folder exists.
)

if not exist "app\.env" (
  if exist "app\.env.example" (
    copy /Y "app\.env.example" "app\.env" >nul
    echo [OK] Created app\.env file.
  ) else (
    echo [INFO] app\.env.example not found, skipping.
  )
) else (
  echo [OK] app\.env file already exists.
)

echo.
echo ==========================================
echo  All setup done!
echo  Now go to the app folder and run the run.bat file.
echo ==========================================
echo.
pause
