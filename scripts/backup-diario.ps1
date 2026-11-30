# Backup diario: baixa a copia do banco para uma pasta deste PC e guarda no Google Drive uma copia cifrada.
# Quem chama todo dia e a tarefa criada por configurar-backup.ps1. As copias ficam 14 dias nos dois lugares.
# Abrir a copia do Drive em qualquer PC com gpg (pede a senha):  gpg -o copia.dump -d alx-DATA.dump.gpg
# Sem acentos de proposito: o PowerShell 5.1 le UTF-8 sem BOM errado.
param(
  [string]$Servidor = 'alxclips-vps',
  [string]$Pasta = (Join-Path $env:USERPROFILE 'ALXclips-backups'),
  [string]$Drive,
  [string]$SenhaArquivo = (Join-Path $env:LOCALAPPDATA 'ALXclips\backup-senha.txt'),
  [datetime]$Agora = (Get-Date),
  [switch]$SemAviso
)
$ErrorActionPreference = 'Stop'
$Dias = 14
$gpg = Join-Path $env:ProgramFiles 'Git\usr\bin\gpg.exe'

function Find-Drive {
  # o Google Drive para computador cria uma unidade (ou, no modo espelho, uma pasta no perfil)
  foreach ($raiz in @((Get-PSDrive -PSProvider FileSystem).Root) + $env:USERPROFILE) {
    foreach ($nome in 'Meu Drive', 'My Drive') {
      $caminho = Join-Path $raiz $nome
      if (Test-Path -LiteralPath $caminho) { return $caminho }
    }
  }
}

# a senha vai pela entrada do gpg: nao aparece na linha de comando nem em arquivo
function Invoke-Gpg($argumentos, $senha) {
  $p = New-Object Diagnostics.Process
  $s = $p.StartInfo
  $s.FileName = $gpg
  $s.Arguments = "--batch --yes --quiet --no-symkey-cache --pinentry-mode loopback --passphrase-fd 0 $argumentos"
  $s.UseShellExecute = $false
  $s.CreateNoWindow = $true
  $s.RedirectStandardInput = $true
  $s.RedirectStandardError = $true
  [void]$p.Start()
  $bytes = [Text.Encoding]::ASCII.GetBytes("$senha`n")
  $p.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
  $p.StandardInput.BaseStream.Close()
  $erro = $p.StandardError.ReadToEnd()
  $p.WaitForExit()
  if ($p.ExitCode -ne 0) { throw "O gpg falhou: $erro" }
}

# so apaga arquivos com o nome das copias, pela data do nome; chamada depois que uma copia nova deu certo
function Remove-Vencidas($onde, $sufixo) {
  Get-ChildItem -LiteralPath $onde -File |
    Where-Object { $_.Name -match "^alx-(\d{8})-\d{6}\.dump$sufixo`$" -and [datetime]::ParseExact($Matches[1], 'yyyyMMdd', $null) -lt $Agora.Date.AddDays(-$Dias) } |
    ForEach-Object { Remove-Item -LiteralPath $_.FullName }
}

New-Item -ItemType Directory -Force $Pasta | Out-Null
$registro = Join-Path $Pasta 'registro.txt'
$temp = Join-Path ([IO.Path]::GetTempPath()) "alx-backup-$PID"
try {
  $copia = & (Join-Path $PSScriptRoot 'baixar-backup.ps1') -Servidor $Servidor -Destino $Pasta -DevolveCaminho
  $nome = Split-Path $copia -Leaf
  Remove-Vencidas $Pasta ''

  if (-not $Drive) { $Drive = Find-Drive }
  if (-not $Drive -or -not (Test-Path -LiteralPath $Drive)) { throw 'Google Drive nao encontrado (o programa esta instalado, aberto e conectado?). A copia ficou so no PC.' }
  if (-not (Test-Path -LiteralPath $SenhaArquivo)) { throw 'Senha do backup nao configurada: rode configurar-backup.cmd.' }
  if (-not (Test-Path -LiteralPath $gpg)) { throw "Nao achei o gpg em $gpg (vem com o Git)." }
  $segura = Get-Content -LiteralPath $SenhaArquivo | ConvertTo-SecureString
  $senha = (New-Object Net.NetworkCredential('', $segura)).Password

  New-Item -ItemType Directory -Force $temp | Out-Null
  $cifrado = Join-Path $temp "$nome.gpg"
  $volta = Join-Path $temp 'volta.dump'
  Invoke-Gpg "--symmetric --cipher-algo AES256 -o `"$cifrado`" `"$copia`"" $senha
  # so vale se a copia cifrada abrir de volta igual
  Invoke-Gpg "-o `"$volta`" -d `"$cifrado`"" $senha
  if ((Get-FileHash -LiteralPath $volta).Hash -ne (Get-FileHash -LiteralPath $copia).Hash) { throw 'A copia cifrada nao abriu igual a original.' }

  $nuvem = Join-Path $Drive 'ALXclips-backups'
  New-Item -ItemType Directory -Force $nuvem | Out-Null
  $destino = Join-Path $nuvem "$nome.gpg"
  Copy-Item -LiteralPath $cifrado -Destination $destino -Force
  if ((Get-FileHash -LiteralPath $destino).Hash -ne (Get-FileHash -LiteralPath $cifrado).Hash) { throw 'A copia no Drive saiu diferente.' }
  Remove-Vencidas $nuvem '\.gpg'

  Add-Content -LiteralPath $registro ('{0:yyyy-MM-dd HH:mm} OK {1}' -f (Get-Date), $nome)
  Write-Host "Copia cifrada no Drive: $destino"
  exit 0
} catch {
  $motivo = "$($_.Exception.Message)".Trim()
  Add-Content -LiteralPath $registro ('{0:yyyy-MM-dd HH:mm} FALHOU: {1}' -f (Get-Date), $motivo)
  Write-Host "O backup falhou: $motivo"
  if (-not $SemAviso) { [void](New-Object -ComObject WScript.Shell).Popup("O backup do ALXclips falhou:`n$motivo`n`nDetalhes em $registro", 0, 'ALXclips', 48) }
  exit 1
} finally {
  # a pasta temporaria tem a copia aberta
  if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
}
