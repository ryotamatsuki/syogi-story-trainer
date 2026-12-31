@echo off
setlocal

cd /d "%~dp0"
set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"

echo.
echo === Shogi Story Trainer / Tauri launch ===
echo Project: %CD%
echo.

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm.cmd was not found. Please install Node.js first.
  pause
  exit /b 1
)

where cargo.exe >nul 2>nul
if errorlevel 1 (
  echo [ERROR] cargo.exe was not found.
  echo Rust may be installed, but %USERPROFILE%\.cargo\bin is not available.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing npm dependencies...
  call npm.cmd install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

if not exist "yaneuraou-V900-git-win64-all\NNUE_halfkp_256x2_32_32\eval\nn.bin" (
  echo [WARN] eval\nn.bin was not found.
  echo The app can start, but YaneuraOu connection test will fail until nn.bin is placed.
  echo.
)

echo Starting Tauri app...
echo Close this window after closing the app.
echo.
call npm.cmd run tauri dev

echo.
echo Tauri process exited.
pause
