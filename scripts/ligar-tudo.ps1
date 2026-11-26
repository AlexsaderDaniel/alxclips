# Liga o ALXclips neste PC: Docker, banco/Redis/arquivos, site, worker e tempo real.
# O que ja estiver ligado fica como esta. -Simular so mostra o estado, sem ligar nada.
# Sem acentos de proposito: o PowerShell 5.1 le UTF-8 sem BOM errado.
param([switch]$Simular)

$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

function Test-Porta($porta) { [bool](Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue) }
function Test-Docker { cmd /c "docker info >nul 2>&1"; $LASTEXITCODE -eq 0 }
function Test-Worker {
  # worker e tempo real tem a mesma linha de comando: tira o dono da porta 3001 e o pai dele
  $procs = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -like "*$raiz*" -and $_.CommandLine -match 'tsx.*src/main\.ts' })
  $tempoReal = @(Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue | ForEach-Object OwningProcess)
  $tempoReal += @($procs | Where-Object { $tempoReal -contains $_.ProcessId } | ForEach-Object ParentProcessId)
  [bool]($procs | Where-Object { $tempoReal -notcontains $_.ProcessId })
}
function Get-Estado($ligado) { if ($ligado) { 'ligado' } else { 'desligado' } }

$docker = Test-Docker
$servicos = @(
  @{ nome = 'site'; comando = 'pnpm --filter @alx/web dev'; ligado = (Test-Porta 3000) }
  @{ nome = 'worker'; comando = 'pnpm worker'; ligado = (Test-Worker) }
  @{ nome = 'tempo real'; comando = 'pnpm realtime'; ligado = (Test-Porta 3001) }
)

if ($Simular) {
  Write-Output "docker: $(Get-Estado $docker)"
  foreach ($s in $servicos) { Write-Output "$($s.nome): $(Get-Estado $s.ligado)" }
  exit 0
}

if (-not $docker) {
  $exe = "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe", "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe" |
    Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $exe) { Write-Host 'Nao achei o Docker Desktop. Abra-o na mao e rode de novo.'; exit 1 }
  Write-Host 'Abrindo o Docker Desktop (pode levar 1 ou 2 minutos)...'
  Start-Process $exe
  $limite = (Get-Date).AddMinutes(4)
  while (-not (Test-Docker)) {
    if ((Get-Date) -gt $limite) { Write-Host 'O Docker nao respondeu em 4 minutos. Veja a janela dele e rode de novo.'; exit 1 }
    Start-Sleep 3
  }
}

Write-Host 'Subindo banco, Redis e arquivos...'
docker compose up -d --wait
if ($LASTEXITCODE -ne 0) { Write-Host 'O Docker nao subiu os servicos. Veja a mensagem acima.'; exit 1 }

foreach ($s in $servicos) {
  if ($s.ligado) { Write-Host "$($s.nome): ja estava ligado"; continue }
  # cmd (e nao PowerShell) para o pnpm rodar sem depender da politica de scripts do Windows
  Start-Process cmd.exe -WorkingDirectory $raiz -ArgumentList '/k', "title ALXclips - $($s.nome) && $($s.comando)"
  Write-Host "$($s.nome): ligando em uma janela propria"
}

Write-Host 'Esperando o site responder...'
for ($i = 0; $i -lt 60 -and -not (Test-Porta 3000); $i++) { Start-Sleep 2 }
if (-not (Test-Porta 3000)) { Write-Host 'O site nao respondeu. Veja a janela "ALXclips - site".'; exit 1 }
Start-Process 'http://localhost:3000'
Write-Host 'Pronto. Para desligar, feche as janelas "ALXclips - ...".'
