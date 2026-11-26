@echo off
rem Dois cliques aqui ligam o ALXclips neste PC.
powershell -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\ligar-tudo.ps1" %*
pause
