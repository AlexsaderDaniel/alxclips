@echo off
rem Dois cliques aqui fazem uma copia do banco do site e baixam para a pasta Downloads.
powershell -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\baixar-backup.ps1" %*
pause
