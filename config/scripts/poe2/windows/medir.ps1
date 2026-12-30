# Mede a memória e a velocidade do app neste PC. Leva cerca de um minuto, fora a montagem.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\medir.ps1
#
# Usa uma pessoa inventada: a sua build, as suas contas, os seus Documentos e o registro do jogo não são
# lidos nem mudados. A janela fica fora da tela e não pega o foco. Não use o PC enquanto mede. Ele copia
# 30 itens de mentira e devolve o que você tinha copiado.
# Diz antes o que baixa, onde guarda e quanto ocupa, e no fim o que ficou e como apagar. Não grava no disco
# do Windows: se a pasta do projeto estiver lá, para.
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
$disco = "$projeto\config\scripts\poe2\desempenho\disco.mjs"
$gravou = $false
Set-Location $projeto

function Show-Ficou {
  if ($script:gravou) { node $disco ficou }
}

function Stop-Aqui([string]$motivo) {
  Write-Host "PAROU: $motivo" -ForegroundColor Yellow
  Show-Ficou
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
# O que é temporário fica no projeto, e não na pasta de quem mede.
$env:TEMP = $env:TMP = "$pasta\tmp"
# Antes de gravar qualquer coisa: nada pode ir para o disco do Windows, e tem de caber.
$modo = if ($AntesEDepois) { 'preparar' } elseif ($App) { 'medir' } else { 'montar' }
node $disco conferir $modo
if ($LASTEXITCODE -ne 0) { Stop-Aqui 'O motivo está nas linhas acima.' }
New-Item -ItemType Directory -Force $medidas, $env:TEMP | Out-Null
Set-Content "$pasta\.gitignore" '*' -Encoding ASCII
# Antes de montar qualquer coisa: a montagem demora.
node $roteiro --conferir
if ($LASTEXITCODE -ne 0) { Stop-Aqui 'O motivo está na linha acima.' }

$gravou = $modo -ne 'medir'
if ($AntesEDepois) {
  powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\preparar.ps1"
  if ($LASTEXITCODE -ne 0) { Stop-Aqui 'Não consegui preparar esta cópia. O motivo está nas linhas acima.' }
}
if ($AntesEDepois -or -not $App) {
  if (-not (Test-Path "$projeto\node_modules\electron\dist\electron.exe")) {
    Stop-Aqui 'Esta cópia ainda não foi preparada. Rode antes o preparar.ps1, que fica nesta mesma pasta.'
  }
  Write-Host 'Montando o app como ele sai na versão...'
  powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\montar.ps1"
  if ($LASTEXITCODE -ne 0) { Stop-Aqui 'Não consegui montar esta cópia. O motivo está nas linhas acima.' }
}

if ($AntesEDepois) {
  Invoke-Medida 'antes' (Resolve-Path $App).Path
  Invoke-Medida 'depois' ''
  node $roteiro --comparar "$medidas\antes.json" "$medidas\depois.json"
  if ($LASTEXITCODE -ne 0) { Stop-Aqui 'Não consegui comparar. O motivo está nas linhas acima.' }
  Show-Ficou
  exit 0
}
Invoke-Medida $Nome $(if ($App) { (Resolve-Path $App).Path })
if ($Comparar) {
  node $roteiro --comparar "$medidas\$Comparar.json" "$medidas\$Nome.json"
  if ($LASTEXITCODE -ne 0) { Stop-Aqui 'Não consegui comparar. O motivo está nas linhas acima.' }
}
Show-Ficou
exit 0
