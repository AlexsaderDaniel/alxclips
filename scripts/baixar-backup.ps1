# Faz agora uma copia do banco no servidor e baixa para a pasta Downloads deste PC.
# A copia tem dados das pessoas (e-mails, pagamentos): guarde em lugar seguro. Os videos nao entram.
# Como voltar uma copia: topo de scripts/vps/backup.sh.
# Sem acentos de proposito: o PowerShell 5.1 le UTF-8 sem BOM errado.
param([string]$Servidor = 'alxclips-vps', [string]$Destino, [switch]$DevolveCaminho)

$ErrorActionPreference = 'Stop'
if (-not $Destino) { $Destino = (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path }

function Invoke-Vps($comando) {
  # BatchMode: rodando sozinho, falha em vez de ficar parado pedindo senha
  $saida = & ssh -o BatchMode=yes $Servidor $comando
  if ($LASTEXITCODE -ne 0) { throw "O comando no servidor falhou (codigo $LASTEXITCODE)." }
  "$saida".Trim()
}

Write-Host 'Fazendo a copia no servidor...'
Invoke-Vps 'sh /opt/alxclips/scripts/vps/backup.sh' | Out-Null
$remoto = Invoke-Vps 'ls -t /var/backups/alxclips/alx-*.dump | head -n 1'
if (-not $remoto) { throw 'O servidor nao devolveu nenhuma copia.' }
$esperado = ((Invoke-Vps "sha256sum $remoto") -split '\s+')[0]
$arquivo = Join-Path $Destino (Split-Path $remoto -Leaf)

Write-Host "Baixando para $arquivo ..."
& scp -q -o BatchMode=yes "${Servidor}:$remoto" $arquivo
if ($LASTEXITCODE -ne 0) { throw 'O download falhou.' }
if ((Get-FileHash $arquivo -Algorithm SHA256).Hash -ne $esperado) {
  Remove-Item $arquivo
  throw 'O arquivo baixado veio diferente do que esta no servidor. Tente de novo.'
}
Write-Host ('Pronto: {0} ({1:N1} MB)' -f $arquivo, ((Get-Item $arquivo).Length / 1MB))
if ($DevolveCaminho) { $arquivo }
