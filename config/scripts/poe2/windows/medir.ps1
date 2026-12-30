# Mede a memória e a velocidade do app neste PC. Leva cerca de um minuto, fora a montagem.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\medir.ps1
#
# Abre uma janela do app por conta própria, com uma pessoa inventada: a sua build e as suas contas não são
# lidas. Não use o PC enquanto mede. Ele copia 30 itens de mentira e devolve o texto que você tinha copiado.
#
# -App <arquivo>    mede o app instalado, sem montar nada: -App "C:\...\PathOfNewbie.exe"
# -Fundo <minutos>  tempo com o app minimizado; -Fundo 10 é a medida longa
# -Nome <nome>      nome do resultado, guardado em .path-of-newbie\medidas
# -Comparar <nome>  mostra também a diferença para um resultado guardado
param([string]$App, [double]$Fundo, [string]$Nome = 'medida', [string]$Comparar)
$ErrorActionPreference = 'Stop'
$projeto = (Resolve-Path "$PSScriptRoot\..\..\..\..").Path
$pasta = "$projeto\.path-of-newbie"
$medidas = "$pasta\medidas"
$roteiro = "$projeto\config\scripts\poe2\desempenho\medir.mjs"
Set-Location $projeto

function Stop-Aqui([string]$motivo) {
  Write-Host "PAROU: $motivo" -ForegroundColor Yellow
  exit 1
}

if ($Comparar -and -not (Test-Path "$medidas\$Comparar.json")) { Stop-Aqui "Não há resultado guardado com o nome $Comparar." }
New-Item -ItemType Directory -Force $medidas | Out-Null
Set-Content "$pasta\.gitignore" '*' -Encoding ASCII
$opcoes = @("--saida=$medidas\$Nome.json")
if ($Fundo -gt 0) { $opcoes += "--fundo=$($Fundo.ToString([Globalization.CultureInfo]::InvariantCulture))" }

if ($App) {
  if (-not (Test-Path $App)) { Stop-Aqui "Não achei $App." }
  $opcoes += "--app=$((Resolve-Path $App).Path)"
} else {
  if (-not (Test-Path "$projeto\node_modules\electron\dist\electron.exe")) {
    Stop-Aqui 'Esta cópia ainda não foi preparada. Rode antes o preparar.ps1, que fica nesta mesma pasta.'
  }
  Write-Host 'Montando o app como ele sai na versão...'
  # O mesmo pnpm do abrir.ps1.
  New-Item -ItemType Directory -Force "$pasta\bin" | Out-Null
  Set-Content "$pasta\bin\pnpm.cmd" '@corepack pnpm %*' -Encoding ASCII
  $env:Path = "$pasta\bin;$env:Path"
  $env:COREPACK_HOME = "$pasta\cache\corepack"
  $env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
  $env:pnpm_config_verify_deps_before_run = 'false'
  node config/scripts/workspace-package-build/build-workspace-packages.mjs
  if ($LASTEXITCODE -ne 0) { Stop-Aqui 'Não consegui montar os pacotes internos. O motivo está nas linhas acima.' }
  node config/scripts/native-build/node-addons/ensure-native-runtime.mjs --runtime=electron
  if ($LASTEXITCODE -ne 0) { Stop-Aqui 'As partes nativas não abrem. Rode o preparar.ps1 de novo.' }
  node config/scripts/development/launch/run-electron-vite-targets-in-parallel.mjs
  if ($LASTEXITCODE -ne 0) { Stop-Aqui 'Não consegui montar o app. O motivo está nas linhas acima.' }
}

node $roteiro @opcoes
if ($LASTEXITCODE -ne 0) { Stop-Aqui 'A medida não terminou. O motivo está nas linhas acima.' }
Write-Host "Guardado em $medidas\$Nome.json"
if ($Comparar) { node $roteiro --comparar "$medidas\$Comparar.json" "$medidas\$Nome.json" }
exit $LASTEXITCODE
