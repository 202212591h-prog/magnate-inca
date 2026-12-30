@echo off
cd /d "%~dp0"
if not exist node_modules call npm install
set ABRIR_NAVEGADOR=1
node iniciar.mjs
pause
