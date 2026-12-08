@echo off
chcp 65001 >nul
title Central Financeira
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  O Node.js nao esta instalado.
  echo  Baixe a versao LTS em https://nodejs.org , instale e abra este arquivo de novo.
  echo.
  start https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules (
  echo Instalando componentes pela primeira vez, aguarde alguns minutos...
  call npm install
  if errorlevel 1 ( pause & exit /b 1 )
)
call npm run local
pause
