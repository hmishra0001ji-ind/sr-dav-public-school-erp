@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node.js 20+ and try again.
  pause
  exit /b 1
)

if "%PORT%"=="" set PORT=3000

:: if chosen port is busy, try next ports
set FOUND=
for %%P in (%PORT% 3011 3012 3020 3030) do (
  if not defined FOUND (
    netstat -ano | findstr /R /C:":%%P .*LISTENING" >nul 2>nul
    if errorlevel 1 (
      set PORT=%%P
      set FOUND=1
    ) else (
      echo [WARN] Port %%P is busy, trying next...
    )
  )
)

if not defined FOUND (
  echo [ERROR] No free port found. Set PORT manually: set PORT=3040 ^&^& run.bat
  pause
  exit /b 1
)

echo ==========================================
echo  SR DAV Pundag - Website + ERP
echo  Folder: %cd%
echo  URL:    http://localhost:%PORT%
echo ==========================================
echo.
echo Starting server... (Close this window or Ctrl+C to stop)
echo.

start "" "http://localhost:%PORT%/"
node server.js

if errorlevel 1 (
  echo.
  echo [ERROR] Server stopped. If port issue, run: set PORT=3011 ^&^& run.bat
  pause
)
