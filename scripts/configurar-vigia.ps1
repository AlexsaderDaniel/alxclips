# Define quem recebe os avisos do vigia e o endereco de sinal do servidor, grava no servidor e manda um e-mail de
# teste. Pode rodar de novo; Enter mantem o que ja esta. Os dados vao so para o .env do servidor.
# Sem acentos de proposito: o PowerShell 5.1 le UTF-8 sem BOM errado.
param([string]$Servidor = 'alxclips-vps')
$ErrorActionPreference = 'Stop'

function Read-Valor($pergunta, $padrao, $ajuda) {
  while ($true) {
    $v = "$(Read-Host $pergunta)".Trim()
    if (-not $v -or $v -match $padrao) { return $v }
    Write-Host $ajuda
  }
}

Write-Host 'Aperte Enter para manter o que ja esta gravado.'
$email = Read-Valor 'E-mail que recebe os avisos' '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$' 'Digite um e-mail valido.'
$sinal = (Read-Valor 'Endereco de sinal do Healthchecks.io para o SERVIDOR' '^https://[A-Za-z0-9./_-]+$' 'O endereco comeca com https:// e nao tem espacos.').TrimEnd('/')

# vao pela entrada, nao pela linha de comando
"$email`n$sinal" | & ssh $Servidor 'sh /opt/alxclips/scripts/vps/definir-vigia.sh'
if ($LASTEXITCODE -ne 0) { throw 'Nao gravei no servidor.' }
Write-Host 'Mandando o e-mail de teste...'
& ssh $Servidor 'cd /opt/alxclips/apps/web && NODE_ENV=production /opt/alxclips/node_modules/.bin/tsx --env-file=../../.env scripts/vigia.ts --teste'
if ($LASTEXITCODE -ne 0) { throw 'O e-mail de teste nao saiu (motivo acima).' }
Write-Host 'Confira a sua caixa de entrada (e o spam).'
