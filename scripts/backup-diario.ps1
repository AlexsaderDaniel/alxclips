# Backup diario: baixa a copia do banco para uma pasta deste PC e guarda no Google Drive uma copia cifrada.
# Leva tambem a configuracao do servidor (.env, com as chaves), que NUNCA fica aberta em disco: so cifrada.
# Quem chama todo dia e a tarefa criada por configurar-backup.ps1. As copias ficam 14 dias nos dois lugares.
# Abrir um arquivo .gpg em qualquer PC com gpg (pede a senha):  gpg -o saida -d arquivo.gpg
# Sem acentos de proposito: o PowerShell 5.1 le UTF-8 sem BOM errado.
param(
  [string]$Servidor = 'alxclips-vps',
  [string]$Pasta = (Join-Path $env:USERPROFILE 'ALXclips-backups'),
  [string]$Drive,
  [string]$SenhaArquivo = (Join-Path $env:LOCALAPPDATA 'ALXclips\backup-senha.txt'),
  [string]$SinalArquivo = (Join-Path $env:LOCALAPPDATA 'ALXclips\backup-sinal.txt'),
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

# a senha vai pela entrada do gpg: nao aparece na linha de comando nem em arquivo. $dados, se vier, segue pela
# mesma entrada (e o gpg cifra isso). Devolve o que o gpg escreveu na saida.
function Invoke-Gpg($argumentos, $senha, [byte[]]$dados) {
  $p = New-Object Diagnostics.Process
  $s = $p.StartInfo
  $s.FileName = $gpg
  $s.Arguments = "--batch --yes --quiet --no-symkey-cache --pinentry-mode loopback --passphrase-fd 0 $argumentos"
  $s.UseShellExecute = $false
  $s.CreateNoWindow = $true
  $s.RedirectStandardInput = $true
  $s.RedirectStandardOutput = $true
  $s.RedirectStandardError = $true
  [void]$p.Start()
  $saida = New-Object IO.MemoryStream
  $lendo = $p.StandardOutput.BaseStream.CopyToAsync($saida)
  $entrada = $p.StandardInput.BaseStream
  $linha = [Text.Encoding]::ASCII.GetBytes("$senha`n")
  $entrada.Write($linha, 0, $linha.Length)
  if ($dados) { $entrada.Write($dados, 0, $dados.Length) }
  $entrada.Close()
  $erro = $p.StandardError.ReadToEnd()
  $lendo.Wait()
  $p.WaitForExit()
  if ($p.ExitCode -ne 0) { throw "O gpg falhou: $erro" }
  , $saida.ToArray()
}

# so apaga arquivos com o nome das copias, pela data do nome; chamada depois que uma copia nova deu certo
function Remove-Vencidas($onde, $padrao) {
  Get-ChildItem -LiteralPath $onde -File |
    Where-Object { $_.Name -match $padrao -and [datetime]::ParseExact($Matches[1], 'yyyyMMdd', $null) -lt $Agora.Date.AddDays(-$Dias) } |
    ForEach-Object { Remove-Item -LiteralPath $_.FullName }
}
$PadraoBanco = '^alx-(\d{8})-\d{6}\.dump$'
$PadraoBancoCifrado = '^alx-(\d{8})-\d{6}\.dump\.gpg$'
$PadraoChaves = '^env-(\d{8})-\d{6}\.gpg$'

# avisa o vigia de fora (Healthchecks.io): sem sinal, ou com sinal de falha, ele manda o e-mail
function Send-Sinal($sufixo) {
  if (-not (Test-Path -LiteralPath $SinalArquivo)) { return }
  $endereco = "$(Get-Content -LiteralPath $SinalArquivo -TotalCount 1)".Trim()
  if (-not $endereco) { return }
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-RestMethod -Uri "$endereco$sufixo" -TimeoutSec 20 | Out-Null
  } catch {
    Add-Content -LiteralPath $registro ('{0:yyyy-MM-dd HH:mm} sinal nao enviado: {1}' -f (Get-Date), $_.Exception.Message)
  }
}

function Copy-Conferido($origem, $destino) {
  Copy-Item -LiteralPath $origem -Destination $destino -Force
  if ((Get-FileHash -LiteralPath $destino).Hash -ne (Get-FileHash -LiteralPath $origem).Hash) { throw "A copia saiu diferente: $destino" }
}

New-Item -ItemType Directory -Force $Pasta | Out-Null
$registro = Join-Path $Pasta 'registro.txt'
$temp = Join-Path ([IO.Path]::GetTempPath()) "alx-backup-$PID"
try {
  $copia = & (Join-Path $PSScriptRoot 'baixar-backup.ps1') -Servidor $Servidor -Destino $Pasta -DevolveCaminho
  $nome = Split-Path $copia -Leaf
  Remove-Vencidas $Pasta $PadraoBanco

  if (-not (Test-Path -LiteralPath $SenhaArquivo)) { throw 'Senha do backup nao configurada: rode configurar-backup.cmd.' }
  if (-not (Test-Path -LiteralPath $gpg)) { throw "Nao achei o gpg em $gpg (vem com o Git)." }
  $segura = Get-Content -LiteralPath $SenhaArquivo | ConvertTo-SecureString
  $senha = (New-Object Net.NetworkCredential('', $segura)).Password
  New-Item -ItemType Directory -Force $temp | Out-Null

  # a configuracao do servidor vem em base64 (nao estraga acentos) e vai direto da memoria para o gpg
  $b64 = & ssh -o BatchMode=yes $Servidor 'base64 -w0 /opt/alxclips/.env'
  if ($LASTEXITCODE -ne 0 -or -not $b64) { throw 'Nao consegui ler a configuracao do servidor.' }
  $config = [Convert]::FromBase64String(("$b64").Trim())
  $chavesNome = $nome -replace '^alx-', 'env-' -replace '\.dump$', '.gpg'
  $chavesCifrado = Join-Path $temp $chavesNome
  Invoke-Gpg "--symmetric --cipher-algo AES256 -o `"$chavesCifrado`"" $senha $config | Out-Null
  $aberto = Invoke-Gpg "-d `"$chavesCifrado`"" $senha
  if ([Convert]::ToBase64String($aberto) -ne [Convert]::ToBase64String($config)) { throw 'A configuracao cifrada nao abriu igual a original.' }
  Copy-Conferido $chavesCifrado (Join-Path $Pasta $chavesNome)
  Remove-Vencidas $Pasta $PadraoChaves

  if (-not $Drive) { $Drive = Find-Drive }
  if (-not $Drive -or -not (Test-Path -LiteralPath $Drive)) { throw 'Google Drive nao encontrado (o programa esta instalado, aberto e conectado?). A copia ficou so no PC.' }

  $cifrado = Join-Path $temp "$nome.gpg"
  $volta = Join-Path $temp 'volta.dump'
  Invoke-Gpg "--symmetric --cipher-algo AES256 -o `"$cifrado`" `"$copia`"" $senha | Out-Null
  # so vale se a copia cifrada abrir de volta igual
  Invoke-Gpg "-o `"$volta`" -d `"$cifrado`"" $senha | Out-Null
  if ((Get-FileHash -LiteralPath $volta).Hash -ne (Get-FileHash -LiteralPath $copia).Hash) { throw 'A copia cifrada nao abriu igual a original.' }

  $nuvem = Join-Path $Drive 'ALXclips-backups'
  New-Item -ItemType Directory -Force $nuvem | Out-Null
  $destino = Join-Path $nuvem "$nome.gpg"
  Copy-Conferido $cifrado $destino
  Copy-Conferido $chavesCifrado (Join-Path $nuvem $chavesNome)
  Remove-Vencidas $nuvem $PadraoBancoCifrado
  Remove-Vencidas $nuvem $PadraoChaves

  Add-Content -LiteralPath $registro ('{0:yyyy-MM-dd HH:mm} OK {1}' -f (Get-Date), $nome)
  Send-Sinal ''
  Write-Host "Copia cifrada no Drive: $destino"
  exit 0
} catch {
  $motivo = "$($_.Exception.Message)".Trim()
  Add-Content -LiteralPath $registro ('{0:yyyy-MM-dd HH:mm} FALHOU: {1}' -f (Get-Date), $motivo)
  Send-Sinal '/fail'
  Write-Host "O backup falhou: $motivo"
  if (-not $SemAviso) { [void](New-Object -ComObject WScript.Shell).Popup("O backup do ALXclips falhou:`n$motivo`n`nDetalhes em $registro", 0, 'ALXclips', 48) }
  exit 1
} finally {
  # a pasta temporaria tem a copia do banco aberta
  if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
}
