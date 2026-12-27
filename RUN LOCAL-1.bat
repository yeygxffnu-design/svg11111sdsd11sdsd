@echo off
setlocal
cd /d "%~dp0"

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js / npm not found. Install Node.js from https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo [1/3] Installing dependencies...
  call npm.cmd install
  if errorlevel 1 ( pause & exit /b 1 )
)

echo [2/3] Building PRO IMAGE SIZE MATCHER...
call npm.cmd run build
if errorlevel 1 ( pause & exit /b 1 )

echo [3/3] Starting local server at http://127.0.0.1:4173 ...
start "PRO IMAGE SIZE MATCHER Server" /min cmd /c "cd /d "%~dp0" && call npm.cmd run preview -- --host 127.0.0.1 --port 4173"
timeout /t 3 /nobreak >nul
start "" "http://127.0.0.1:4173"

echo.
echo App is running locally in your browser: http://127.0.0.1:4173
echo All processing happens inside your browser. No internet connection needed.
echo Close the minimized "PRO IMAGE SIZE MATCHER Server" window to stop.
echo.
pause
