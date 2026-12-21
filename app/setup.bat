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

if not exist "data" (
  mkdir "data"
  echo [OK] Created data folder.
) else (
  echo [OK] Data folder exists.
)

if not exist ".env" (
  if exist ".env.example" (
    copy /Y ".env.example" ".env" >nul
    echo [OK] Created .env file.
  ) else (
    echo [INFO] .env.example not found, skipping.
  )
) else (
  echo [OK] .env file already exists.
)

echo.
echo ==========================================
echo  All setup done!
echo  You now go to the app folder and run the run.bat file.
echo ==========================================
echo.
pause
