@echo off
rem Dois cliques aqui definem quem recebe os avisos do servidor e mandam um e-mail de teste.
powershell -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\configurar-vigia.ps1" %*
pause
