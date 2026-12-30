# Monta o app desta cópia como ele sai na versão. Quem chama é o medir.ps1, depois do preparar.ps1.
$ErrorActionPreference = 'Stop'
$projeto = (Resolve-Path "$PSScriptRoot\..\..\..\..").Path
$pasta = "$projeto\.path-of-newbie"
Set-Location $projeto

function Stop-Aqui([string]$motivo) {
  Write-Host "PAROU: $motivo" -ForegroundColor Yellow
  exit 1
}

. "$PSScriptRoot\pastas-do-preparo.ps1"
node config/scripts/workspace-package-build/build-workspace-packages.mjs
if ($LASTEXITCODE -ne 0) { Stop-Aqui 'Não consegui montar os pacotes internos. O motivo está nas linhas acima.' }
node config/scripts/native-build/node-addons/ensure-native-runtime.mjs --runtime=electron
if ($LASTEXITCODE -ne 0) { Stop-Aqui 'As partes nativas não abrem. Rode o preparar.ps1 de novo.' }
node config/scripts/development/launch/run-electron-vite-targets-in-parallel.mjs
if ($LASTEXITCODE -ne 0) { Stop-Aqui 'Não consegui montar o app. O motivo está nas linhas acima.' }
