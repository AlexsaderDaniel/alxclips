@echo off
rem Abre o ALXclips da VPS neste PC por tunel SSH. Feche a janela para desconectar.
rem Precisa do apelido "alxclips-vps" em %USERPROFILE%\.ssh\config e do site local desligado.
start "" cmd /c "timeout /t 5 >nul & start http://localhost:3000"
ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -L 3000:127.0.0.1:3000 -L 3001:127.0.0.1:3001 -L 9000:127.0.0.1:9000 alxclips-vps
echo Nao conectou ou a conexao caiu. Se a mensagem fala em porta ocupada, desligue o ALXclips local (janelas e Docker).
pause
