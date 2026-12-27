@echo off
cd /d "%~dp0"
if exist node.exe (
 node.exe server.cjs
) else (
 where node >nul 2>nul
 if errorlevel 1 (
 echo Node.js 20+ required on the teacher PC only.
 ) else (
 node server.cjs
 )
)
pause
