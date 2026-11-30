@echo off
rem Dois cliques aqui, uma vez: cria a senha, agenda o backup diario (PC e Google Drive) e roda o primeiro.
powershell -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\configurar-backup.ps1" %*
pause
