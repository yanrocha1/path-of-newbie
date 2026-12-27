# Abre o Path of Newbie desta cópia, separado do Orca instalado e da sua pasta de usuário.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\abrir.ps1
#
# Tudo o que o app e as IAs gravam fica em .path-of-newbie\dados: apagar essa pasta começa do zero.
# Os seus logins e plugins de Claude, ChatGPT e outros não são usados nem tocados.
#
# -Escondido  a janela não aparece nem rouba o foco. Serve para testes automáticos.
#             Assim a IA não vê a pasta do jogo de verdade: para testar a leitura, ponha em
#             POE2_TEST_PERSON_HOME uma pasta sua que faça o papel da pasta de usuário.
param([switch]$Escondido)
$ErrorActionPreference = 'Stop'
$projeto = (Resolve-Path "$PSScriptRoot\..\..\..\..").Path
$pasta = "$projeto\.path-of-newbie"
$dados = "$pasta\dados"
Set-Location $projeto

function Stop-Aqui([string]$motivo) {
  Write-Host "PAROU: $motivo" -ForegroundColor Yellow
  exit 1
}

function Get-PortaLivre([int]$primeira) {
  $ocupadas = @([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port)
  $porta = $primeira
  while ($ocupadas -contains $porta) { $porta++ }
  return $porta
}

if (-not (Test-Path "$projeto\node_modules\electron\dist\electron.exe")) {
  Stop-Aqui 'Esta cópia ainda não foi preparada. Rode antes o preparar.ps1, que fica nesta mesma pasta.'
}
if (Get-Process PathOfExile* -ErrorAction SilentlyContinue) {
  Write-Host 'O jogo está aberto. O app em desenvolvimento usa bastante memória.' -ForegroundColor Yellow
}

# Chaves e pastas das suas IAs não passam para o app de teste.
Get-ChildItem Env: |
  Where-Object { $_.Name -match '^(ORCA|CLAUDE|ANTHROPIC|OPENAI|CODEX|OPENCODE|DEEPSEEK|GEMINI|GOOGLE|XDG|ELECTRON|CLOUDFLARE|CF_|AWS|AZURE|GROQ|MISTRAL|OPENROUTER|XAI|GITHUB|GH_)|KEY|TOKEN|SECRET' } |
  Remove-Item
$casa = "$dados\casa"
# O navegador é o da pessoa: um link aberto daqui precisa das pastas de verdade dela. Só o app lê estes
# nomes, para abrir links; as IAs não os recebem.
foreach ($nome in 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP') {
  Set-Item "Env:POE2_PERSON_$nome" ([Environment]::GetEnvironmentVariable($nome))
}
$env:USERPROFILE = $env:HOME = $casa
$env:HOMEDRIVE = Split-Path $casa -Qualifier
$env:HOMEPATH = Split-Path $casa -NoQualifier
$env:APPDATA = "$casa\AppData\Roaming"
$env:LOCALAPPDATA = "$casa\AppData\Local"
$env:TEMP = $env:TMP = "$dados\tmp"
New-Item -ItemType Directory -Force $env:APPDATA, $env:LOCALAPPDATA, $env:TEMP | Out-Null
Set-Content "$pasta\.gitignore" '*' -Encoding ASCII
# O mesmo pnpm do preparar.ps1: montar os pacotes internos precisa dele, e muita gente não o tem no Windows.
New-Item -ItemType Directory -Force "$pasta\bin" | Out-Null
Set-Content "$pasta\bin\pnpm.cmd" '@corepack pnpm %*' -Encoding ASCII
$env:Path = "$pasta\bin;$env:Path"
$env:COREPACK_HOME = "$pasta\cache\corepack"
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
$env:PNPM_HOME = "$pasta\cache\pnpm"
$env:pnpm_config_cache_dir = "$pasta\cache\metadata"
$env:pnpm_config_store_dir = "$pasta\cache\store"
$env:ORCA_PNPM_GLOBAL_VIRTUAL_STORE = '0'
# Abrir o app não reinstala nada: isso é com o preparar.ps1.
$env:pnpm_config_verify_deps_before_run = 'false'
$env:ORCA_DEV_USER_DATA_PATH = "$dados\perfil"
$env:ORCA_DEV_RENDERER_PORT = Get-PortaLivre 15800
$env:REMOTE_DEBUGGING_PORT = Get-PortaLivre 9800
$env:ORCA_SKIP_DEV_WEB_PREPARE = '1'
if ($Escondido) { $env:ORCA_BACKGROUND_LAUNCH = '1' }

Write-Host "Dados em $dados"
if (-not (Test-Path "$projeto\out\main")) {
  Write-Host 'Primeira abertura: leva uns 3 minutos. As próximas levam menos de 1.' -ForegroundColor Cyan
}
Write-Host "Telas na porta $env:ORCA_DEV_RENDERER_PORT, inspeção na porta $env:REMOTE_DEBUGGING_PORT"
# As telas usam estes pacotes já montados; depois de um git pull eles podem ter mudado.
node config/scripts/workspace-package-build/build-workspace-packages.mjs
if ($LASTEXITCODE -ne 0) { Stop-Aqui 'Não consegui montar os pacotes internos. O motivo está nas linhas acima.' }
node config/scripts/native-build/node-addons/ensure-native-runtime.mjs --runtime=electron
if ($LASTEXITCODE -ne 0) { Stop-Aqui 'As partes nativas não abrem. Rode o preparar.ps1 de novo.' }
node config/scripts/development/launch/run-electron-vite-dev.mjs
exit $LASTEXITCODE
