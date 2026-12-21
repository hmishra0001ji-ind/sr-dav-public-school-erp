@echo off
cd /d "%~dp0"
if exist "app\setup.bat" (
  call "app\setup.bat"
) else (
  echo setup.bat not found in app folder.
  pause
)
