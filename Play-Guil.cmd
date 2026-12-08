@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 goto :missing_node
if not exist "node_modules\babylonjs\babylon.js" goto :missing_dependencies
echo Open http://127.0.0.1:4173/ after the server is ready.
call npm.cmd start
if errorlevel 1 pause
exit /b %errorlevel%
:missing_node
echo Install Node.js 22 or newer, then run npm.cmd ci in this folder.
pause
exit /b 1
:missing_dependencies
echo Run npm.cmd ci in this folder, then start this launcher again.
pause
exit /b 1
