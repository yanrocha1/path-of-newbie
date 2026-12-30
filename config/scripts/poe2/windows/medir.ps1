# Mede a memória e a velocidade do app neste PC. Leva cerca de um minuto, fora a montagem.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\medir.ps1
#
# Usa uma pessoa inventada: a sua build, as suas contas, os seus Documentos e o registro do jogo não são
# lidos nem mudados. A janela fica fora da tela e não pega o foco. Não use o PC enquanto mede. Ele copia
# 30 itens de mentira e devolve o que você tinha copiado.
# Recusa rodar com o jogo ou o Path of Newbie abertos, e no fim fecha só o que abriu.
#
# -AntesEDepois     prepara esta cópia, mede o app instalado, mede esta cópia e mostra a diferença
# -App <arquivo>    mede o app instalado, sem montar nada: -App "C:\...\PathOfNewbie.exe"
# -Fundo <minutos>  tempo com o app minimizado; -Fundo 10 é a medida longa
# -Nome <nome>      nome do resultado, guardado em .path-of-newbie\medidas
# -Comparar <nome>  mostra também a diferença para um resultado guardado
param([string]$App, [double]$Fundo, [string]$Nome = 'medida', [string]$Comparar, [switch]$AntesEDepois)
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

function Invoke-Medida([string]$nome, [string]$programa) {
  $opcoes = @("--saida=$medidas\$nome.json")
  if ($Fundo -gt 0) { $opcoes += "--fundo=$($Fundo.ToString([Globalization.CultureInfo]::InvariantCulture))" }
  if ($programa) { $opcoes += "--app=$programa" }
  Write-Host "Medindo: $nome"
  node $roteiro @opcoes
  if ($LASTEXITCODE -ne 0) { Stop-Aqui 'A medida não terminou. O motivo está nas linhas acima.' }
  Write-Host "Guardado em $medidas\$nome.json"
}

if ($AntesEDepois -and -not $App) { $App = "$env:LOCALAPPDATA\Programs\poe2-app\PathOfNewbie.exe" }
if ($App -and -not (Test-Path $App)) { Stop-Aqui "Não achei $App." }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Stop-Aqui 'Falta o Node 24. Baixe em https://nodejs.org' }
if ($Comparar -and -not (Test-Path "$medidas\$Comparar.json")) { Stop-Aqui "Não há resultado guardado com o nome $Comparar." }
New-Item -ItemType Directory -Force $medidas | Out-Null
Set-Content "$pasta\.gitignore" '*' -Encoding ASCII
# O que é temporário fica no projeto, e não na pasta de quem mede.
New-Item -ItemType Directory -Force "$pasta\tmp" | Out-Null
$env:TEMP = $env:TMP = "$pasta\tmp"
# Antes de montar qualquer coisa: a montagem demora.
node $roteiro --conferir
if ($LASTEXITCODE -ne 0) { Stop-Aqui 'O motivo está na linha acima.' }

if ($AntesEDepois) {
  powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\preparar.ps1"
  if ($LASTEXITCODE -ne 0) { Stop-Aqui 'Não consegui preparar esta cópia. O motivo está nas linhas acima.' }
}
if ($AntesEDepois -or -not $App) {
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

if ($AntesEDepois) {
  Invoke-Medida 'antes' (Resolve-Path $App).Path
  Invoke-Medida 'depois' ''
  node $roteiro --comparar "$medidas\antes.json" "$medidas\depois.json"
  exit $LASTEXITCODE
}
Invoke-Medida $Nome $(if ($App) { (Resolve-Path $App).Path })
if ($Comparar) { node $roteiro --comparar "$medidas\$Comparar.json" "$medidas\$Nome.json" }
exit $LASTEXITCODE
