# Deixa esta cópia do Path of Newbie pronta para abrir. Não instala nada no Windows: tudo fica dentro
# da pasta do projeto, e o que é temporário vai para .path-of-newbie, que o Git ignora.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\preparar.ps1
#
# -Nativas  auto (padrão), copiar ou compilar. De onde vêm as partes nativas do Orca.
# -Passo    roda só um passo: conferir, dependencias, electron ou nativas. Serve para continuar.
param(
  [ValidateSet('auto', 'copiar', 'compilar')][string]$Nativas = 'auto',
  [ValidateSet('tudo', 'conferir', 'dependencias', 'electron', 'nativas')][string]$Passo = 'tudo'
)
$ErrorActionPreference = 'Stop'
$projeto = (Resolve-Path "$PSScriptRoot\..\..\..\..").Path
$pasta = "$projeto\.path-of-newbie"
$inicio = Get-Date
Set-Location $projeto

function Stop-Aqui([string]$motivo) {
  Write-Host ''
  Write-Host "PAROU: $motivo" -ForegroundColor Yellow
  exit 1
}

function Invoke-Passo([string]$nome, [string]$programa, [string[]]$argumentos) {
  if (Get-Process PathOfExile* -ErrorAction SilentlyContinue) {
    Stop-Aqui 'O Path of Exile está aberto e este preparo pesa no PC. Feche o jogo e rode de novo.'
  }
  Write-Host ''
  Write-Host "== $nome" -ForegroundColor Cyan
  & $programa @argumentos
  if ($LASTEXITCODE -ne 0) { Stop-Aqui "Falhou em: $nome. O motivo está nas linhas acima." }
}

# O Orca instalado na mesma versão desta cópia. Outra versão pode ter partes incompatíveis.
function Find-Orca([string]$versao) {
  $chaves = 'HKCU:', 'HKLM:' | ForEach-Object { "$_\Software\Microsoft\Windows\CurrentVersion\Uninstall\*" }
  $achados = @(Get-ItemProperty $chaves -ErrorAction SilentlyContinue |
    Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -match '^Orca( |$)' })
  foreach ($orca in $achados) {
    if ($orca.DisplayVersion -ne $versao) { continue }
    $lugares = @("$env:LOCALAPPDATA\Programs\orca")
    if ("$($orca.UninstallString)" -match '^"?([^"]+)\\[^\\"]+\.exe') { $lugares = @($Matches[1]) + $lugares }
    foreach ($lugar in $lugares) {
      if (Test-Path "$lugar\resources\node_modules\node-pty") { return @{ Pasta = $lugar } }
    }
  }
  return @{ Pasta = $null; Outras = @($achados | ForEach-Object { $_.DisplayVersion }) }
}

# Para compilar é preciso o compilador C++ da Microsoft e o Python, que o node-gyp usa.
function Get-FaltaParaCompilar {
  $falta = @()
  $vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
  $compilador = if (Test-Path $vswhere) {
    & $vswhere -products * -latest -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
  }
  if (-not $compilador) { $falta += 'Build Tools de C++ da Microsoft' }
  $python = foreach ($nome in 'python', 'py') {
    # O atalho da loja do Windows também se chama python, mas não é o Python.
    Get-Command $nome -CommandType Application -ErrorAction SilentlyContinue |
      Where-Object { $_.Source -notmatch '\\WindowsApps\\' }
  }
  if (-not $python) { $falta += 'Python 3' }
  return $falta
}

function Select-Nativas([string]$versao) {
  $orca = Find-Orca $versao
  $falta = @(Get-FaltaParaCompilar)
  if ($Nativas -ne 'compilar' -and $orca.Pasta) { return @{ Jeito = 'copiar'; Pasta = $orca.Pasta } }
  if ($Nativas -ne 'copiar' -and $falta.Count -eq 0) { return @{ Jeito = 'compilar' } }
  $linhas = @('Falta um jeito de ter as partes nativas do Orca. Escolha um e rode de novo:')
  if ($Nativas -ne 'compilar') {
    $outras = if ($orca.Outras) { " Achei a versão $($orca.Outras -join ', '), que não serve." }
    $linhas += "  - Ter o Orca $versao instalado, para copiar dele.$outras"
  }
  if ($Nativas -ne 'copiar') {
    $linhas += "  - Ter com o que compilar. Falta: $($falta -join ' e ')."
  }
  Stop-Aqui ($linhas -join "`n")
}

# --- conferir ---------------------------------------------------------------------------------
if (-not [Environment]::Is64BitOperatingSystem) { Stop-Aqui 'É preciso Windows de 64 bits.' }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Stop-Aqui 'Falta o Node 24. Baixe em https://nodejs.org' }
$node = "$(node -v)"
if ($node -notmatch '^v24\.') { Stop-Aqui "Este projeto usa o Node 24 e aqui está o $node." }
if (-not (Get-Command corepack -ErrorAction SilentlyContinue)) { Stop-Aqui 'Falta o corepack, que vem junto com o Node 24. Instale o Node de novo.' }
$versao = (Get-Content "$projeto\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
$fonte = Select-Nativas $versao
$livre = [math]::Round((Get-Item $projeto).PSDrive.Free / 1GB, 1)
if (-not (Test-Path "$projeto\node_modules") -and $livre -lt 5) {
  Stop-Aqui "O disco tem $livre GB livres. Precisa de uns 5 GB."
}
Write-Host "Node $node, Orca $versao, $livre GB livres. Partes nativas: $($fonte.Jeito) $($fonte.Pasta)"
if ($Passo -eq 'conferir') { exit 0 }

# --- ambiente só deste preparo ----------------------------------------------------------------
Get-ChildItem Env: | Where-Object { $_.Name -match '^(ORCA_|ELECTRON_)' } | Remove-Item
New-Item -ItemType Directory -Force "$pasta\bin", "$pasta\tmp" | Out-Null
Set-Content "$pasta\.gitignore" '*' -Encoding ASCII
Set-Content "$pasta\bin\pnpm.cmd" '@corepack pnpm %*' -Encoding ASCII
$env:Path = "$pasta\bin;$env:Path"
$env:TEMP = $env:TMP = "$pasta\tmp"
$env:COREPACK_HOME = "$pasta\cache\corepack"
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
$env:PNPM_HOME = "$pasta\cache\pnpm"
$env:pnpm_config_cache_dir = "$pasta\cache\metadata"
$env:pnpm_config_store_dir = "$pasta\cache\store"
# Pacotes em node_modules, como de costume, e não no depósito que o Orca divide entre projetos.
$env:ORCA_PNPM_GLOBAL_VIRTUAL_STORE = '0'
$env:npm_config_cache = "$pasta\cache\npm"
$env:npm_config_devdir = "$pasta\cache\headers"
$env:electron_config_cache = "$pasta\cache\electron"

# --- passos -----------------------------------------------------------------------------------
if ($Passo -in 'tudo', 'dependencias') {
  # Sem os scripts dos pacotes: eles tentariam compilar antes da hora. Os necessários rodam depois.
  Invoke-Passo 'Baixar as dependências' 'corepack' @('pnpm', 'install', '--ignore-scripts', '--frozen-lockfile', '--config.confirmModulesPurge=false')
  $ferramentas = @('esbuild', '@ast-grep/cli')
  # O bun só sabe fazer isto uma vez: depois o bun.exe já é o programa, e não o aviso de 1 KB.
  if ((Get-Item "$projeto\node_modules\bun\bin\bun.exe").Length -lt 1MB) { $ferramentas += 'bun' }
  Invoke-Passo 'Preparar as ferramentas' 'corepack' (@('pnpm', 'rebuild') + $ferramentas)
}
if ($Passo -in 'tudo', 'electron') {
  Invoke-Passo 'Baixar o Electron' 'node' @('node_modules/electron/install.js')
}
if ($Passo -in 'tudo', 'nativas') {
  if ($fonte.Jeito -eq 'copiar') {
    Invoke-Passo 'Copiar as partes nativas do Orca instalado' 'node' @('config/scripts/poe2/windows/copiar-nativas.mjs', $fonte.Pasta)
  }
  Invoke-Passo 'Montar os pacotes internos' 'node' @('config/scripts/workspace-package-build/build-workspace-packages.mjs')
  # Só compila o que ainda não abre no Electron: depois da cópia, nada.
  Invoke-Passo 'Conferir as partes nativas' 'node' @('config/scripts/native-build/node-addons/rebuild-native-deps.mjs')
  Invoke-Passo 'Conferir no Electron' 'node' @('config/scripts/native-build/node-addons/ensure-native-runtime.mjs', '--runtime=electron')
}
Write-Host ''
Write-Host "PRONTO em $([math]::Round(((Get-Date) - $inicio).TotalMinutes, 1)) min." -ForegroundColor Green
if ($Passo -in 'tudo', 'nativas') {
  Write-Host 'Para abrir: powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\abrir.ps1'
}
