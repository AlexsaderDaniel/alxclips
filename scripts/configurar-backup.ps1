# Configura uma vez o backup automatico: guarda a senha da copia (protegida pelo Windows, so este usuario le),
# cria a tarefa diaria no Agendador de Tarefas, guarda o endereco de sinal (opcional) e roda o primeiro backup.
# Pode rodar de novo: Enter mantem a senha e o endereco que ja estao guardados.
# -Simular so mostra o que a tarefa faria. Para desligar: Unregister-ScheduledTask 'ALXclips - backup diario'
# Sem acentos de proposito: o PowerShell 5.1 le UTF-8 sem BOM errado.
param([string]$Hora = '12:00', [string]$Tarefa = 'ALXclips - backup diario', [switch]$Simular, [switch]$SoTarefa)
$ErrorActionPreference = 'Stop'
$diario = Join-Path $PSScriptRoot 'backup-diario.ps1'
$senhaArquivo = Join-Path $env:LOCALAPPDATA 'ALXclips\backup-senha.txt'
$sinalArquivo = Join-Path $env:LOCALAPPDATA 'ALXclips\backup-sinal.txt'

$acao = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File `"$diario`""
$quando = New-ScheduledTaskTrigger -Daily -At $Hora
# StartWhenAvailable: se o PC estava desligado na hora, roda quando ligar e entrar
$regras = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 12)

if ($Simular) {
  "tarefa: $Tarefa, todo dia as $Hora"
  "comando: $($acao.Execute) $($acao.Arguments)"
  return
}

if (-not $SoTarefa) {
  Write-Host 'Crie a senha da copia que vai para o Google Drive (12 ou mais letras, numeros ou sinais, sem acento).'
  Write-Host 'GUARDE EM OUTRO LUGAR (gerenciador de senhas ou papel): sem ela a copia do Drive nao abre.'
  $jaTem = Test-Path -LiteralPath $senhaArquivo
  if ($jaTem) { Write-Host 'Ja existe uma senha guardada: aperte Enter para manter.' }
  while ($true) {
    $senha = Read-Host 'Senha' -AsSecureString
    if ($jaTem -and $senha.Length -eq 0) { $senha = $null; break }
    $de_novo = Read-Host 'Repita a senha' -AsSecureString
    $a = (New-Object Net.NetworkCredential('', $senha)).Password
    $b = (New-Object Net.NetworkCredential('', $de_novo)).Password
    if ($a -cne $b) { Write-Host 'As duas nao sao iguais. Tente de novo.' }
    elseif ($a.Length -lt 12 -or $a -notmatch '^[\x20-\x7E]+$') { Write-Host 'Use 12 ou mais caracteres, sem acento nem cedilha.' }
    else { break }
  }
  New-Item -ItemType Directory -Force (Split-Path $senhaArquivo) | Out-Null
  if ($senha) { $senha | ConvertFrom-SecureString | Set-Content -LiteralPath $senhaArquivo -Encoding ascii }

  Write-Host 'Endereco de sinal do Healthchecks.io para o backup do PC (Enter para pular ou manter o atual).'
  while ($true) {
    $sinal = "$(Read-Host 'Endereco')".Trim()
    if (-not $sinal) { break }
    if ($sinal -match '^https://\S+$') { Set-Content -LiteralPath $sinalArquivo -Value $sinal.TrimEnd('/') -Encoding ascii; break }
    Write-Host 'O endereco comeca com https:// e nao tem espacos.'
  }
}

Register-ScheduledTask -TaskName $Tarefa -Action $acao -Trigger $quando -Settings $regras -Description 'Baixa a copia do banco do ALXclips e guarda no Google Drive, cifrada.' -Force | Out-Null
Write-Host "Tarefa criada: '$Tarefa', todo dia as $Hora."

if (-not $SoTarefa) {
  Write-Host 'Rodando o primeiro backup agora...'
  & $diario -SemAviso
  if ($LASTEXITCODE -eq 0) { Write-Host 'Tudo certo. Daqui a pouco confira em drive.google.com a pasta ALXclips-backups.' }
  else { Write-Host 'O primeiro backup falhou (motivo acima). Corrija e rode configurar-backup.cmd de novo.' }
}
