# Instala, abre e desinstala o Path of Newbie numa máquina descartável do GitHub, com um Orca de mentira
# ao lado, e confere que nada do Orca mudou. Com o app aberto, entra na conta e pergunta para programas de
# mentira no lugar do OpenCode, do Claude e do ChatGPT, e confere que nenhuma chave do Windows chegou a eles, que nenhum
# login-isca da pasta pessoal foi lido ou mudado e que nenhuma página de login abriu num navegador.
# Recusa rodar em qualquer outro computador.
param([Parameter(Mandatory)][string]$Instalador)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
  throw 'Este teste instala programas. Só roda na máquina descartável do GitHub.'
}
$identidade = Get-Content "$PSScriptRoot/../../../../src/shared/poe2/app-identity.json" -Raw | ConvertFrom-Json
$programa = "$($identidade.executableName).exe"
$pasta = Join-Path $env:LOCALAPPDATA "Programs\$($identidade.slug)"
$dados = Join-Path $env:APPDATA $identidade.userDataDirName
$falhas = @()
function Confere([bool]$certo, [string]$texto) {
  if ($certo) { Write-Host "ok    $texto" } else { Write-Host "FALHA $texto"; $script:falhas += $texto }
}
function Espera([scriptblock]$ate, [int]$segundos) {
  for ($i = 0; $i -lt $segundos; $i++) { if (& $ate) { return $true }; Start-Sleep 1 }
  return [bool](& $ate)
}

# O Orca de mentira: programa, dados, terminal separado, tipos de arquivo e link.
$marcas = @(
  "$env:LOCALAPPDATA\Programs\orca\Orca.exe"
  "$env:APPDATA\orca\marca.txt"
  "$env:LOCALAPPDATA\Orca\daemon-host\marca.txt"
  "$env:USERPROFILE\.orca\agent-hooks\marca.txt"
)
foreach ($marca in $marcas) {
  New-Item -ItemType Directory -Force (Split-Path $marca) | Out-Null
  Set-Content $marca 'orca'
}
$chaves = 'Orca.Markdown', 'Orca.Tabular', 'orca'
foreach ($chave in $chaves) {
  New-Item -Force "HKCU:\Software\Classes\$chave" -Value 'orca' | Out-Null
}
function Confere-Orca([string]$quando) {
  foreach ($marca in $marcas) {
    Confere ((Test-Path $marca) -and (Get-Content $marca) -eq 'orca') "Orca intacto $($quando): $marca"
  }
  foreach ($chave in $chaves) {
    $item = Get-Item "HKCU:\Software\Classes\$chave" -ErrorAction SilentlyContinue
    Confere ($item -and $item.GetValue('') -eq 'orca') "Orca intacto $($quando): registro $chave"
  }
  $sobras = @(Get-ChildItem "$env:APPDATA\orca" -Recurse -File).Count
  Confere ($sobras -eq 1) "Orca intacto $($quando): nada novo na pasta de dados dele"
}

# Chaves de mentira no Windows, para a conta e para este processo, que o app herda. As duas últimas só
# valem no app em desenvolvimento: aqui, se o ANTHROPIC_* passar, foi a opção de teste que ligou.
$mentiras = @{
  OPENAI_API_KEY = 'mentira-1'; ANTHROPIC_API_KEY = 'mentira-2'; CODEX_API_KEY = 'mentira-3'
  GEMINI_API_KEY = 'mentira-4'; GITHUB_TOKEN = 'mentira-5'; AWS_SECRET_ACCESS_KEY = 'mentira-6'
  UM_NOME_QUALQUER = 'mentira-7'; CLAUDE_CODE_OAUTH_TOKEN = 'mentira-8'
  ANTHROPIC_BASE_URL = 'http://127.0.0.1:18801/mentira-9'; POE2_FAKE_AI_FOR_TESTS = '1'
}
$ias = Join-Path $env:RUNNER_TEMP 'ias-de-mentira'
# O que cada programa recebe só numa conversa. A leitura da lista de modelos também os abre, sem isto.
$marcaClaude = 'stream-json.* --session-id='
$marcaCodex = '^(?!.*approval_policy=never).* app-server$'
$marcaOpencode = ' acp( |$)'
function Compila([string]$fonte, [string[]]$nomes) {
  New-Item -ItemType Directory -Force $ias | Out-Null
  foreach ($nome in $nomes) {
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /reference:System.Management.dll "/out:$ias\$nome.exe" "$PSScriptRoot\$fonte"
    if ($LASTEXITCODE -ne 0) { throw "não consegui montar o $nome.exe de mentira" }
  }
}
function Poe-Chaves {
  foreach ($item in $mentiras.GetEnumerator()) {
    [Environment]::SetEnvironmentVariable($item.Key, $item.Value, 'User')
    Set-Item "Env:$($item.Key)" $item.Value
  }
  [Environment]::SetEnvironmentVariable('Path', "$ias;$([Environment]::GetEnvironmentVariable('Path', 'User'))", 'User')
  $env:Path = "$ias;$env:Path"
}

# Logins-isca, como os de quem já usa as IAs neste PC. O app tem conta própria: não pode ler nem mudar estes.
$iscas = [ordered]@{
  "$env:USERPROFILE\.claude\.credentials.json" = '{"claudeAiOauth":{"accessToken":"ISCA-DE-LOGIN","refreshToken":"ISCA-DE-LOGIN","expiresAt":4102444800000,"scopes":["user:inference"],"subscriptionType":"max"}}'
  "$env:USERPROFILE\.claude.json" = '{"oauthAccount":{"accountUuid":"ISCA-DE-LOGIN","emailAddress":"ISCA-DE-LOGIN@mentira.exemplo"},"hasCompletedOnboarding":true}'
  "$env:USERPROFILE\.codex\auth.json" = '{"auth_mode":"chatgpt","OPENAI_API_KEY":null,"tokens":{"id_token":"ISCA-DE-LOGIN","access_token":"ISCA-DE-LOGIN","refresh_token":"ISCA-DE-LOGIN","account_id":"ISCA-DE-LOGIN"}}'
  "$env:USERPROFILE\.local\share\opencode\auth.json" = '{"opencode":{"type":"api","key":"ISCA-DE-LOGIN"}}'
}
function Retrato-Iscas {
  foreach ($isca in $iscas.Keys) {
    $arquivo = Get-Item $isca -Force -ErrorAction SilentlyContinue
    if ($arquivo) { "$isca $($arquivo.LastWriteTimeUtc.Ticks) $((Get-FileHash $isca).Hash)" } else { "$isca sumiu" }
  }
}
function Leituras { @(Get-Content $avisos | Where-Object { $_ -match '^(abriu|SEM VIGIA) ' }) }
function Prepara-Iscas {
  foreach ($isca in $iscas.Keys) {
    New-Item -ItemType Directory -Force (Split-Path $isca) | Out-Null
    [IO.File]::WriteAllText($isca, $iscas[$isca])
  }
  $script:retrato = (Retrato-Iscas) -join "`n"
  $script:avisos = "$ias\vigia.txt"
  $script:vigia = Start-Process "$ias\vigia-de-login.exe" (@($avisos) + @($iscas.Keys) | ForEach-Object { "`"$_`"" }) -WindowStyle Hidden -PassThru
  $pronta = Espera { (Test-Path $avisos) -and ((Get-Content $avisos) -contains 'vigiando') } 20
  # Um alarme que nunca toca não prova nada: a própria prova lê cada isca uma vez.
  foreach ($isca in $iscas.Keys) { [IO.File]::ReadAllText($isca) | Out-Null }
  Start-Sleep 2
  $tocaram = @($iscas.Keys | Where-Object { $isca = $_; Leituras | Where-Object { $_.Contains($isca) } })
  Confere ($pronta -and $tocaram.Count -eq $iscas.Count) "a vigia percebe quem lê um login-isca ($($tocaram.Count) de $($iscas.Count))"
  $script:lidasAntes = (Leituras).Count
}
function Confere-Iscas {
  Confere (-not $vigia.HasExited) 'a vigia dos logins-isca ficou de pé até o fim'
  $lidas = @(Leituras | Select-Object -Skip $lidasAntes)
  Confere ($lidas.Count -eq 0) "nenhum login-isca foi lido $($lidas -join '; ')"
  $vigia | Stop-Process -Force -ErrorAction SilentlyContinue
  $vigia.WaitForExit()
  Confere (((Retrato-Iscas) -join "`n") -eq $retrato) 'nenhum login-isca mudou'
  $levaram = @(Get-ChildItem $dados, "$ias\registro" -Recurse -File -Force -ErrorAction SilentlyContinue |
    Select-String 'ISCA-DE-LOGIN' -SimpleMatch -List -ErrorAction SilentlyContinue | ForEach-Object Path)
  Confere ($levaram.Count -eq 0) "nada das iscas foi parar no app nem nas IAs $($levaram -join '; ')"
}

# Ao entrar na conta, o app instalado manda abrir a página oficial no navegador. Nesta máquina, o Windows
# troca os navegadores por um programa de mentira, que só anota o endereço.
$navegadores = 'msedge.exe', 'chrome.exe', 'firefox.exe', 'iexplore.exe'
function Troca-Navegadores {
  foreach ($nome in $navegadores) {
    New-Item -Force "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\$nome" |
      New-ItemProperty -Name Debugger -Value "`"$ias\navegador.exe`"" | Out-Null
  }
  try { Start-Process 'https://claude.com/controle' } catch { Write-Host "      sem navegador padrão: $_" }
  $trocou = Espera { @(Paginas 'claude.com/controle').Count -gt 0 } 20
  Confere $trocou 'o navegador de mentira está no lugar do padrão'
}
function Paginas([string]$endereco) {
  Get-ChildItem "$ias\registro" -Filter 'navegador-*.txt' -ErrorAction SilentlyContinue |
    Where-Object { (Get-Content $_.FullName -TotalCount 1).Contains($endereco) }
}
function Confere-Navegador {
  $abertas = @(Get-CimInstance Win32_Process | Where-Object {
    $_.Name -in $navegadores -and $_.CommandLine -match 'state=mentira|claude\.com/controle' } | ForEach-Object Name)
  # Quem abriu e já fechou: anotado pela IA de mentira enquanto esperava a pessoa.
  $abertas += @(Get-ChildItem "$ias\registro" -Filter 'pagina-*.txt' | Get-Content)
  Confere ($abertas.Count -eq 0) "nenhuma página de login abriu num navegador $($abertas -join ', ')"
  foreach ($site in 'https://claude.com/cai/oauth/authorize', 'https://auth.openai.com/oauth/authorize') {
    Confere (@(Paginas $site).Count -gt 0) "o app mandou abrir a página oficial $site"
  }
}
function Recebidas([string]$arquivo) {
  $argumentos, $linhas = @(Get-Content $arquivo -Encoding UTF8)
  if ($argumentos -match 'mentira-\d') { 'argumentos' }
  $linhas | Where-Object { $_ -match 'mentira-\d' -or $_ -match '^POE2_FAKE_AI_FOR_TESTS=' } | ForEach-Object { ($_ -split '=')[0] }
}
function Confere-Ias {
  # Aberto direto, fora do app, o programa de mentira recebe tudo: a prova enxerga uma chave que passe.
  & "$ias\claude.exe" --version mentira-0 | Out-Null
  $direto = Get-ChildItem "$ias\registro" -Filter 'claude-*.txt' | Sort-Object LastWriteTime | Select-Object -Last 1
  Confere (@(Recebidas $direto.FullName).Count -eq $mentiras.Count + 1) 'fora do app, o programa de mentira recebe todas as chaves, também a dos argumentos'
  foreach ($caso in @('claude', $marcaClaude), @('codex', $marcaCodex), @('opencode', $marcaOpencode)) {
    $registros = @(Get-ChildItem "$ias\registro" -Filter "$($caso[0])-*.txt" | Where-Object FullName -ne $direto.FullName)
    $conversas = @($registros | Where-Object { (Get-Content $_.FullName -TotalCount 1) -match $caso[1] })
    Confere ($conversas.Count -gt 0) "o app abriu a conversa do $($caso[0]) ($($registros.Count) aberturas ao todo)"
    $passaram = @($registros | ForEach-Object { Recebidas $_.FullName } | Sort-Object -Unique)
    Confere ($passaram.Count -eq 0) "nenhuma chave chegou ao $($caso[0]) $($passaram -join ', ')"
  }
}

$instalar = Start-Process (Resolve-Path $Instalador) '/S' -PassThru -Wait
Confere ($instalar.ExitCode -eq 0) "instalador terminou com $($instalar.ExitCode)"
Confere (Test-Path "$pasta\$programa") "programa em $pasta"
# A contagem de uso só liga na cópia que tem ao lado o desinstalador com este nome (count-ipc.ts).
Confere (Test-Path "$pasta\Uninstall $($identidade.executableName).exe") 'o desinstalador tem o nome que a contagem procura'
foreach ($termos in 'TERMOS-DE-USO.txt', 'resources\licenses\TERMOS-DE-USO.txt') {
  Confere (Test-Path "$pasta\$termos") "termos de uso em $termos"
}
$registro = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' |
  Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -eq $identidade.displayName }
Confere ([bool]$registro) 'aparece na lista de programas do Windows'
Confere ($registro.DisplayVersion -eq $identidade.version) "versão na lista: $($registro.DisplayVersion)"
Write-Host "      fabricante: $($registro.Publisher)"
Confere-Orca 'depois de instalar'

if (Test-Path "$pasta\$programa") {
  Compila 'ia-de-mentira.cs' 'claude', 'codex', 'opencode', 'navegador'
  Compila 'vigia-de-login.cs' 'vigia-de-login'
  Troca-Navegadores
  Poe-Chaves
  Prepara-Iscas
  Start-Process "$pasta\$programa" '--remote-debugging-port=9811' | Out-Null
  Confere (Espera { Test-Path $dados } 60) "dados em $dados"
  node "$PSScriptRoot/provar-app-instalado.mjs" 9811 "$ias\registro" $marcaClaude $marcaCodex $marcaOpencode $dados
  Confere ($LASTEXITCODE -eq 0) 'o motor calculou e as três IAs responderam na casa do app instalado'
  Confere-Ias
  Confere-Navegador
  Start-Sleep 25
  $abertos = @(Get-Process $identidade.executableName -ErrorAction SilentlyContinue)
  Confere ($abertos.Count -gt 0) "continua aberto depois de 25 s ($($abertos.Count) processos)"
  $abertos | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep 3
  Confere-Iscas
  Confere-Orca 'depois de abrir'

  $desinstalar = Get-ChildItem $pasta -Filter 'Uninstall*.exe' | Select-Object -First 1
  Start-Process $desinstalar.FullName '/currentuser', '/S' -Wait
  Confere (Espera { -not (Test-Path "$pasta\$programa") } 90) 'desinstalou'
  Start-Sleep 5
  Confere (Test-Path $dados) 'os dados da pessoa ficam depois de desinstalar'
  Confere-Orca 'depois de desinstalar'
}
if ($falhas) { throw "$($falhas.Count) falha(s): $($falhas -join '; ')" }
