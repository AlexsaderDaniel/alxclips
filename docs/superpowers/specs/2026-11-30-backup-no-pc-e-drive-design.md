# Backup automático no PC e no Google Drive

30/11/2026. Pedido do dono; escolheu o Google Drive.

**Para quê:** ter o banco fora do servidor sem depender de lembrar.

**Formas consideradas:** o servidor enviar direto ao Drive (não depende do PC, mas pede credencial do Google guardada na VPS; fica para depois) ou o PC baixar e copiar para a pasta do Drive (escolhida: o dono pediu primeiro no PC, e o programa do Google já sincroniza). OneDrive foi oferecido e não escolhido.

**Como funciona**
- Tarefa do Windows todo dia às 12:00; perdida a hora, roda quando o PC ligar e o usuário entrar.
- Cópia nova na VPS (`scripts/vps/backup.sh`), baixada para `%USERPROFILE%\ALXclips-backups` (fora do OneDrive) e conferida por SHA-256.
- Cópia cifrada (gpg, AES-256) em `Meu Drive\ALXclips-backups`, só depois de abrir de volta igual.
- Senha escolhida e digitada pelo dono; no PC fica protegida pelo Windows (DPAPI). Fora do PC, é ele quem guarda: sem ela a cópia do Drive não abre.
- 14 dias nos dois lugares; as antigas saem só depois de uma nova dar certo, e só arquivos com o nome das cópias.
- Falhou: aviso na tela e linha em `registro.txt`.

**Limites:** o script confere o arquivo na pasta do Drive, não o envio para a nuvem (quem envia é o programa do Google); a lixeira do Google guarda o apagado por até 30 dias; PC desligado por dias deixa a cópia velha; vídeos não entram.
