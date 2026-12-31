@echo off
setlocal

cd /d "%~dp0"
set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"

echo [1/3] Installing JavaScript dependencies if needed...
call npm.cmd install --ignore-scripts
if errorlevel 1 exit /b %errorlevel%

echo [2/3] Building frontend...
call npm.cmd run build
if errorlevel 1 exit /b %errorlevel%

echo [3/3] Building Tauri installer...
call npm.cmd run tauri build
if errorlevel 1 exit /b %errorlevel%

echo.
echo Build complete.
echo Installer outputs are under:
echo   src-tauri\target\release\bundle
endlocal
