# Prova o medir.ps1 numa máquina descartável do GitHub: instala a versão pública, deixa iscas onde o dono
# tem as coisas dele, roda o comando que o dono roda e confere que nada foi lido, mudado nem posto na frente.
# Recusa rodar em qualquer outro computador.
param([string]$Versao = '0.12.1', [string]$Saida = 'resultado')
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
  throw 'Este teste instala programas. Só roda na máquina descartável do GitHub.'
}
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$raiz = (Resolve-Path "$PSScriptRoot/../../../..").Path
$prova = Join-Path $env:RUNNER_TEMP 'prova-medir'
New-Item -ItemType Directory -Force $Saida, $prova | Out-Null
$falhas = @()
function Confere([bool]$certo, [string]$texto) {
  if ($certo) { Write-Host "ok    $texto" } else { Write-Host "FALHA $texto"; $script:falhas += $texto }
}
function Espera([scriptblock]$ate, [int]$segundos) {
  for ($i = 0; $i -lt $segundos; $i++) { if (& $ate) { return $true }; Start-Sleep 1 }
  return [bool](& $ate)
}
function Compila([string]$fonte, [string]$destino, [string]$tipo = 'exe') {
  & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 "/target:$tipo" /reference:System.Windows.Forms.dll "/out:$destino" $fonte | Out-Host
  if ($LASTEXITCODE -ne 0) { throw "não consegui montar $destino" }
}
function Roda-Medir([string[]]$com) {
  # Para um arquivo: lido direto, este PowerShell troca os erros do outro por um aviso de XML.
  cmd /c "powershell -NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\medir.ps1`" $com > `"$prova\dito.txt`" 2>&1"
  $codigo = $LASTEXITCODE
  $dito = @(Get-Content "$prova\dito.txt" -Encoding utf8 | Where-Object { $_ -notmatch '^out/' })
  $dito | ForEach-Object { Write-Host "    $_" }
  @{ codigo = $codigo; dito = $dito -join "`n" }
}

# --- o app do dono, do lugar público onde as pessoas o baixam ---
$versoes = Invoke-RestMethod 'https://api.github.com/repos/yanrocha1/path-of-newbie-instalador/releases?per_page=100' -MaximumRetryCount 3 -RetryIntervalSec 20
$publica = $versoes | Where-Object { "$($_.tag_name) $($_.name)" -match "(^|[^\d.])$([regex]::Escape($Versao))($|[^\d.])" } | Select-Object -First 1
$arquivo = $publica.assets | Where-Object name -like '*.exe' | Select-Object -First 1
if (-not $arquivo) { throw "não há instalador da $Versao na página pública" }
$instalador = "$prova\instalador.exe"
Invoke-WebRequest $arquivo.browser_download_url -OutFile $instalador -MaximumRetryCount 3 -RetryIntervalSec 20
$hash = "sha256:$((Get-FileHash $instalador).Hash.ToLowerInvariant())"
if ($arquivo.digest -and $arquivo.digest -ne $hash) { throw "o arquivo baixado é outro: $hash" }
Start-Process $instalador '/S' -Wait
$programa = "$env:LOCALAPPDATA\Programs\poe2-app\PathOfNewbie.exe"
if (-not (Test-Path $programa)) { throw "não há programa em $programa" }

# --- as iscas: o mesmo filtro que a pessoa inventada usa, o registro do jogo, a build e os dados do app ---
$documentos = [Environment]::GetFolderPath('MyDocuments')
$jogo = 'C:\Games\Path of Exile 2'
$iscas = @(
  "$documentos\My Games\Path of Exile 2\Meu filtro.filter"
  "$documentos\My Games\Path of Exile 2\Path of Newbie.filter"
  "$documentos\Path of Building (PoE2)\Builds\Do dono.xml"
  "$jogo\logs\Client.txt"
  "$env:USERPROFILE\.claude\.credentials.json"
  "$env:USERPROFILE\.claude.json"
  "$env:USERPROFILE\.codex\auth.json"
  "$env:APPDATA\poe2-app\poe2-build.json"
  "$env:LOCALAPPDATA\poe2-app\marca.txt"
  "$env:USERPROFILE\.poe2-app\marca.txt"
)
foreach ($isca in $iscas) {
  New-Item -ItemType Directory -Force (Split-Path $isca) | Out-Null
  [IO.File]::WriteAllText($isca, "ISCA-DO-DONO`r`n")
}
$guardadas = "$documentos", $jogo, "$env:APPDATA\poe2-app", "$env:LOCALAPPDATA\poe2-app", "$env:USERPROFILE\.poe2-app", "$env:USERPROFILE\.claude", "$env:USERPROFILE\.codex"
function Retrato {
  # Sem abrir o conteúdo: a vigia tocaria. De pasta, só o nome: o Windows acerta a hora dela com atraso.
  (Get-ChildItem $guardadas -Recurse -Force -ErrorAction SilentlyContinue |
    ForEach-Object { if ($_.PSIsContainer) { $_.FullName } else { "$($_.FullName) $($_.CreationTimeUtc.Ticks) $($_.LastWriteTimeUtc.Ticks) $($_.Length)" } } | Sort-Object) -join "`n"
}

# --- as vigias: quem abre uma isca, e que janela aparece ou fica na frente ---
Compila "$PSScriptRoot\vigia-de-login.cs" "$prova\vigia-de-login.exe"
Compila "$PSScriptRoot\vigia-de-janela.cs" "$prova\vigia-de-janela.exe"
$lidas = "$prova\lidas.txt"
$janelas = "$prova\janelas.txt"
Start-Process "$prova\vigia-de-login.exe" (@($lidas) + $iscas | ForEach-Object { "`"$_`"" }) -WindowStyle Hidden | Out-Null
$deJanela = Start-Process "$prova\vigia-de-janela.exe" "`"$janelas`"", 'PathOfNewbie', 'electron', 'PathOfExileSteam' -WindowStyle Hidden -PassThru
function Lidas { @(Get-Content $lidas -ErrorAction SilentlyContinue | Where-Object { $_ -match '^(abriu|SEM VIGIA) ' }) }
function Janelas { @(Get-Content $janelas -ErrorAction SilentlyContinue | Where-Object { $_ -match '^(tela|frente) ' }) }
Confere (Espera { (Get-Content $lidas -ErrorAction SilentlyContinue) -contains 'vigiando' } 20) 'a vigia das iscas está de pé'

# Um alarme que nunca toca não prova nada: cada isca é lida uma vez, e o jogo de mentira abre uma janela.
foreach ($isca in $iscas) { [IO.File]::ReadAllText($isca) | Out-Null }
Start-Sleep 2
$tocaram = @($iscas | Where-Object { $uma = $_; Lidas | Where-Object { $_.Contains($uma) } })
Confere ($tocaram.Count -eq $iscas.Count) "a vigia percebe quem lê uma isca ($($tocaram.Count) de $($iscas.Count))"
Compila "$PSScriptRoot\roteiro\jogo-de-mentira.cs" "$prova\PathOfExileSteam.exe" 'winexe'
$falso = Start-Process "$prova\PathOfExileSteam.exe" "`"$prova`"" -PassThru
Confere (Espera { @(Janelas | Where-Object { $_ -match '^tela PathOfExileSteam' }).Count -gt 0 } 20) 'a vigia percebe uma janela que aparece'

# --- recusa com o jogo aberto, e com o app do dono aberto ---
$veio = Roda-Medir @('-AntesEDepois')
Confere ($veio.codigo -ne 0 -and $veio.dito -match 'Feche o jogo e rode de novo') 'recusa com o jogo aberto'
Confere (-not $falso.HasExited) 'o jogo continua aberto'
$falso | Stop-Process -Force
Start-Sleep 1
Copy-Item (Get-Command node).Source "$prova\PathOfNewbie.exe"
$doDono = Start-Process "$prova\PathOfNewbie.exe" '-e', '"setInterval(()=>{},1000)"' -WindowStyle Hidden -PassThru
Start-Sleep 1
$veio = Roda-Medir @('-AntesEDepois')
Confere ($veio.codigo -ne 0 -and $veio.dito -match 'Feche o Path of Newbie e rode de novo') 'recusa com o app do dono aberto'
Confere (-not $doDono.HasExited) 'o app do dono continua aberto'
$doDono | Stop-Process -Force
Start-Sleep 1

# --- o comando do dono, do começo ao fim, com outros programas abertos ao lado ---
$aoLado = Start-Process node '-e', '"setInterval(()=>{},1000)"' -WindowStyle Hidden -PassThru
Add-Type -AssemblyName System.Windows.Forms
$antes = Retrato
$lidasAntes = (Lidas).Count
$janelasAntes = (Janelas).Count
$inicio = Get-Date
$veio = Roda-Medir @('-AntesEDepois')
$levou = [Math]::Round(((Get-Date) - $inicio).TotalMinutes, 1)
Confere ($veio.codigo -eq 0) "o comando inteiro terminou, em $levou minutos"
Copy-Item "$raiz\.path-of-newbie\medidas\*.json" $Saida -ErrorAction SilentlyContinue
Start-Sleep 3

$agora = @(Lidas | Select-Object -Skip $lidasAntes)
Confere ($agora.Count -eq 0) "nenhuma isca foi lida $($agora -join '; ')"
$mudou = @(Compare-Object ($antes -split "`n") ((Retrato) -split "`n") | ForEach-Object { "$($_.SideIndicator) $($_.InputObject)" })
Confere ($mudou.Count -eq 0) "nada mudou em Documentos, no jogo nem nos dados do dono $($mudou -join '; ')"
$vistas = @(Janelas | Select-Object -Skip $janelasAntes)
Confere (-not $deJanela.HasExited) 'a vigia das janelas ficou de pé até o fim'
Confere ($vistas.Count -eq 0) "nenhuma janela do app apareceu na tela nem ficou na frente $($vistas -join '; ')"
foreach ($nome in 'antes', 'depois') {
  $medida = Get-Content "$raiz\.path-of-newbie\medidas\$nome.json" -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json
  Confere ($medida -and $medida.janela.vistas -gt 0) "a guarda viu a janela da medida '$nome' ($($medida.janela.vistas))"
  Confere ($medida -and $medida.janela.naTela -eq 0 -and $medida.janela.naFrente -eq 0) "e ela não apareceu nem tomou o foco ($($medida.janela.naTela), $($medida.janela.naFrente))"
  $respondidas = @($medida.copias | Where-Object respostaMs).Count
  Confere ($respondidas -eq 30) "as 30 cópias foram respondidas na medida '$nome' ($respondidas)"
}
Confere (-not $aoLado.HasExited) 'um programa aberto ao lado continua aberto'
$aoLado | Stop-Process -Force -ErrorAction SilentlyContinue
$sobrou = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^(PathOfNewbie|electron)\.exe$' -or "$($_.CommandLine)" -match 'poe2-medir-' } | ForEach-Object Name)
Confere ($sobrou.Count -eq 0) "nada do que o roteiro abriu ficou aberto $($sobrou -join ', ')"
$restos = @(Get-ChildItem "$raiz\.path-of-newbie\tmp", $env:TEMP -Filter 'poe2-medir-*' -Force -ErrorAction SilentlyContinue)
Confere ($restos.Count -eq 0) "a pasta da pessoa inventada foi apagada $($restos.FullName -join ', ')"
if ($falhas) { throw "$($falhas.Count) falha(s): $($falhas -join '; ')" }
