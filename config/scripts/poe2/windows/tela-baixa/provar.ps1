# Põe a tela e a barra de tarefas de cada jeito e chama a prova. Muda a tela e reinicia o Explorer: só roda
# na máquina descartável.
param([string]$Fotos, [string]$Jogo, [string]$So = '*')
if (-not $env:CI) { throw 'Esta prova muda a tela e a barra de tarefas: só roda na máquina descartável.' }
New-Item -ItemType Directory -Force $Fotos | Out-Null
$electron = node -p "require('electron')"
$chave = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StuckRects3'
$lados = @{ esquerda = 0; cima = 1; direita = 2; baixo = 3 }

function Barra($lado, $escondida) {
  $como = (Get-ItemProperty $chave).Settings
  $como[8] = if ($escondida) { 3 } else { 2 }
  $como[12] = $lados[$lado]
  # O Explorer guarda o dele ao sair: some primeiro, e só então se escreve.
  Stop-Process -Name explorer -Force
  Set-ItemProperty $chave Settings $como
  Start-Sleep 4
  if (-not (Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer; Start-Sleep 4 }
}

$erros = 0
$agora = ''
foreach ($caso in @(
    @('1024-baixo', 1024, 768, 'baixo', $false, 1),
    @('1366-baixo', 1366, 768, 'baixo', $false, 1),
    @('1366-125-baixo', 1366, 768, 'baixo', $false, 1.25),
    @('1366-letra130-baixo', 1366, 768, 'baixo', $false, 1.3),
    @('1440-baixo', 1440, 900, 'baixo', $false, 1),
    @('1920-baixo', 1920, 1080, 'baixo', $false, 1),
    @('1024-escondida', 1024, 768, 'baixo', $true, 1),
    @('1920-escondida', 1920, 1080, 'baixo', $true, 1),
    @('1024-cima', 1024, 768, 'cima', $false, 1),
    @('1366-esquerda', 1366, 768, 'esquerda', $false, 1),
    @('1366-direita', 1366, 768, 'direita', $false, 1))) {
  $nome, $largura, $altura, $lado, $escondida, $escala = $caso
  if ($nome -notlike $So) { continue }
  if ($lado -ne 'baixo' -and [Environment]::OSVersion.Version.Build -ge 22000) {
    Write-Host "${nome}: não se aplica, este Windows só tem a barra embaixo"
    continue
  }
  Set-DisplayResolution -Width $largura -Height $altura -Force | Out-Null
  if ($agora -ne "$lado $escondida") { Barra $lado $escondida; $agora = "$lado $escondida" }
  Start-Sleep 1
  & $electron "--force-device-scale-factor=$escala" out\main\tela-baixa.cjs $nome "${largura}x$altura" $Jogo $Fotos 2>&1 | Out-String -Stream | Out-Host
  if ($LASTEXITCODE -ne 0) { $erros++ }
  Stop-Process -Name PathOfExileSteam -ErrorAction SilentlyContinue
}
Remove-Item "$Fotos\dados-*" -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "erros: $erros"
exit $erros
