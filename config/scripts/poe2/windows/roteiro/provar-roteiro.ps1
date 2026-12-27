# Instala o Path of Newbie numa máquina descartável do GitHub e passa a Parte A do roteiro no app aberto.
#   provar-roteiro.ps1 -Instalador <PathOfNewbie-Setup.exe> -Saida <pasta> -Parte instalar|roteiro|gratis|atualizar
# Cada passo é anotado em <Saida>\livro.json; quem diz se a rodada falhou é o resumo-do-roteiro.mjs.
# Recusa rodar em qualquer outro computador: troca o arquivo hosts, instala um certificado e programas.
param(
  [Parameter(Mandatory)][string]$Instalador,
  [Parameter(Mandatory)][string]$Saida,
  [Parameter(Mandatory)][ValidateSet('instalar', 'roteiro', 'gratis', 'atualizar')][string]$Parte,
  # Só para "atualizar".
  [string]$VersaoAntiga = '0.8.0'
)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
  throw 'Este teste instala programas. Só roda na máquina descartável do GitHub.'
}
# Com isto o app abre escondido e a foto da janela nunca chega. Aqui não há pessoa para atrapalhar.
Remove-Item Env:ORCA_BACKGROUND_LAUNCH -ErrorAction SilentlyContinue
# O que o Node escreve chega aqui com acentos.
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

$raiz = (Resolve-Path "$PSScriptRoot/../../../../..").Path
$identidade = Get-Content "$raiz/src/shared/poe2/app-identity.json" -Raw | ConvertFrom-Json
$programa = "$($identidade.executableName).exe"
$pasta = Join-Path $env:LOCALAPPDATA "Programs\$($identidade.slug)"
$dados = Join-Path $env:APPDATA $identidade.userDataDirName
$locais = Join-Path $env:LOCALAPPDATA $identidade.localDataDirName
$porta = 9811
New-Item -ItemType Directory -Force $Saida | Out-Null
$Saida = (Resolve-Path $Saida).Path
$livro = Join-Path $Saida 'livro.json'
$registros = Join-Path $env:RUNNER_TEMP 'registros-do-app'
New-Item -ItemType Directory -Force $registros | Out-Null

function Anota([string]$roteiro, [string]$titulo, [string]$resultado, [string]$detalhe) {
  node "$PSScriptRoot/livro.mjs" $livro $roteiro $titulo $resultado $detalhe
  if ($LASTEXITCODE -ne 0) { throw "não consegui anotar: $titulo" }
}
# O bloco devolve o detalhe, ou para com throw. Quem não pôde ser feito começa a mensagem com "não deu: ".
function Passo([string]$roteiro, [string]$titulo, [scriptblock]$fazer) {
  try {
    $detalhe = (& $fazer | Out-String).Trim()
    Anota $roteiro $titulo 'passou' $detalhe
    return
  } catch {
    $erro = $_.Exception.Message
  }
  if ($erro -like 'não deu: *') { Anota $roteiro $titulo 'não deu' $erro.Substring(9) }
  else { Anota $roteiro $titulo 'falhou' $erro }
}
function Espera([scriptblock]$ate, [int]$segundos) {
  for ($i = 0; $i -lt $segundos; $i++) { if (& $ate) { return $true }; Start-Sleep 1 }
  return [bool](& $ate)
}
function Roda([string]$oque, [string[]]$com) {
  & $oque @com | Out-Host
  if ($LASTEXITCODE -ne 0) { throw "$oque $($com[0]) terminou com $LASTEXITCODE" }
}
function Instala([string]$arquivo) {
  $instalar = Start-Process (Resolve-Path $arquivo) '/S' -PassThru -Wait
  if ($instalar.ExitCode -ne 0) { throw "o instalador terminou com $($instalar.ExitCode)" }
  if (-not (Test-Path "$pasta\$programa")) { throw "não há programa em $pasta" }
}
function Versao-Na-Lista {
  Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' |
    Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -eq $identidade.displayName } |
    Select-Object -First 1 -ExpandProperty DisplayVersion
}
function Do-App {
  @(Get-CimInstance Win32_Process | Where-Object {
      $_.ExecutablePath -and (
        $_.ExecutablePath.StartsWith("$pasta\", 'OrdinalIgnoreCase') -or
        $_.ExecutablePath.StartsWith("$dados\", 'OrdinalIgnoreCase') -or
        $_.ExecutablePath.StartsWith("$locais\", 'OrdinalIgnoreCase') -or
        $_.Name -match '^opencode2?\.exe$' -or
        "$($_.CommandLine)".Contains('ia-do-roteiro.mjs')) })
}
function Abre-App([string]$nome) {
  Start-Process "$pasta\$programa" "--remote-debugging-port=$porta" `
    -RedirectStandardOutput "$registros\$nome.txt" -RedirectStandardError "$registros\$nome-erros.txt" | Out-Null
}
# Fecha como o X da janela. O app e a IA não podem sobrar; o resto que ficar vai no detalhe.
function Fecha-App {
  node "$PSScriptRoot/fechar.mjs" $porta | Out-Host
  $meus = { @(Do-App | Where-Object {
        $_.Name -match '^(opencode2?|node)\.exe$' -or
        "$($_.ExecutablePath)".StartsWith("$pasta\", 'OrdinalIgnoreCase') }) }
  $fechou = Espera { (& $meus).Count -eq 0 } 40
  $sobrou = (& $meus | ForEach-Object Name | Sort-Object -Unique) -join ', '
  $outros = (Do-App | ForEach-Object Name | Sort-Object -Unique) -join ', '
  Do-App | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  if (-not $fechou) { throw "sobrou aberto: $sobrou" }
  if ($outros) { "do app e da IA, nada; ainda aberto: $outros" }
}
function Compila([string]$fonte, [string]$destino) {
  & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:$(if ($fonte -like 'jogo*') { 'winexe' } else { 'exe' }) `
    /reference:System.Windows.Forms.dll "/out:$destino" "$PSScriptRoot\$fonte" | Out-Host
  if ($LASTEXITCODE -ne 0) { throw "não consegui montar $destino" }
}

# O instalador de antes vem do lugar público onde as pessoas o baixam, conferido com o SHA-256 de lá.
function Baixa-Antigo {
  $versoes = Invoke-RestMethod 'https://api.github.com/repos/yanrocha1/path-of-newbie-instalador/releases?per_page=100' `
    -MaximumRetryCount 3 -RetryIntervalSec 20
  $antiga = $versoes | Where-Object { "$($_.tag_name) $($_.name)" -match "(^|[^\d.])$([regex]::Escape($VersaoAntiga))($|[^\d.])" } |
    Select-Object -First 1
  $arquivo = $antiga.assets | Where-Object name -like '*.exe' | Select-Object -First 1
  if (-not $arquivo) { throw "não há instalador da $VersaoAntiga na página pública" }
  $destino = Join-Path $env:RUNNER_TEMP 'instalador-antigo.exe'
  Invoke-WebRequest $arquivo.browser_download_url -OutFile $destino -MaximumRetryCount 3 -RetryIntervalSec 20
  $hash = "sha256:$((Get-FileHash $destino).Hash.ToLowerInvariant())"
  if ($arquivo.digest -and $arquivo.digest -ne $hash) { throw "o arquivo baixado é outro: $hash" }
  $destino
}

# A página de termos só aparece sem /S: abre o instalador, lê o que o Windows mostra e fecha sem instalar.
function Le-Termos {
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
  $aberto = Start-Process (Resolve-Path $Instalador) -PassThru
  try {
    $script:mostrado = ''
    $achou = Espera {
      # Uma janela que some no meio da leitura só faz olhar de novo.
      try {
        $todas = [Windows.Automation.AutomationElement]::RootElement.FindAll(
          'Children', [Windows.Automation.Condition]::TrueCondition)
        foreach ($janela in $todas) {
          if ($janela.Current.ProcessId -ne $aberto.Id) { continue }
          $partes = $janela.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition)
          foreach ($uma in $partes) {
            $texto = $null
            if ($uma.TryGetCurrentPattern([Windows.Automation.TextPattern]::Pattern, [ref]$texto)) {
              $script:mostrado = $texto.DocumentRange.GetText(-1)
            } elseif ($uma.TryGetCurrentPattern([Windows.Automation.ValuePattern]::Pattern, [ref]$texto)) {
              $script:mostrado = $texto.Current.Value
            }
            if ($script:mostrado.Length -gt 200) { return $true }
          }
        }
      } catch { Write-Host "      olhando de novo: $($_.Exception.Message)" }
      return $false
    } 60
    New-Item -ItemType Directory -Force "$Saida\fotos" | Out-Null
    $tela = [Windows.Forms.Screen]::PrimaryScreen.Bounds
    $imagem = New-Object Drawing.Bitmap $tela.Width, $tela.Height
    $desenho = [Drawing.Graphics]::FromImage($imagem)
    $desenho.CopyFromScreen($tela.Location, [Drawing.Point]::Empty, $tela.Size)
    $imagem.Save("$Saida\fotos\pagina-de-termos.png")
    if (-not $achou) { throw 'não deu: o Windows não entregou o texto da página; veja a foto pagina-de-termos' }
  } finally {
    $aberto | Stop-Process -Force -ErrorAction SilentlyContinue
  }
  $limpo = { param($t) ($t -replace '\s+', ' ').Trim([char]0xFEFF, ' ') }
  $certo = & $limpo ([IO.File]::ReadAllText("$raiz\resources\poe2\TERMOS-DE-USO.txt"))
  $visto = & $limpo $script:mostrado
  if ($certo -notmatch '[ãçéê]') { throw 'os termos do projeto não têm acento para conferir' }
  if (-not $visto.StartsWith($certo.Substring(0, [Math]::Min(600, $certo.Length)))) {
    throw "o texto da página é outro: $($visto.Substring(0, [Math]::Min(150, $visto.Length)))"
  }
  "$($visto.Length) letras, iguais às do projeto, com acentos"
}

function Prepara-Mentiras {
  $combinados = node -e "import('file:///$($PSScriptRoot.Replace('\', '/'))/combinados.mjs').then((m) => console.log(JSON.stringify({ sites: Object.values(m.SITES), senha: m.SENHA_DO_CERTIFICADO })))" | ConvertFrom-Json
  $script:sites = Join-Path $env:RUNNER_TEMP 'sites-de-mentira'
  $script:ias = Join-Path $env:RUNNER_TEMP 'ias-do-roteiro'
  $script:jogo = Join-Path $env:RUNNER_TEMP 'jogo-de-mentira'
  New-Item -ItemType Directory -Force $sites, $ias, $jogo | Out-Null

  # Os certificados só existem nesta máquina e morrem com ela. Quem assina é outro: o Node recusa o de um
  # site que assina a si mesmo. Só o Windows confia nele, como no PC de quem tem um antivírus que olha a internet.
  $assina = New-SelfSignedCertificate -Subject 'CN=Prova do Path of Newbie' -CertStoreLocation Cert:\LocalMachine\My `
    -KeyUsage CertSign, CRLSign -TextExtension '2.5.29.19={text}CA=true'
  $certificado = New-SelfSignedCertificate -DnsName $combinados.sites -CertStoreLocation Cert:\LocalMachine\My `
    -Signer $assina -TextExtension '2.5.29.37={text}1.3.6.1.5.5.7.3.1'
  $senha = ConvertTo-SecureString $combinados.senha -AsPlainText -Force
  Export-PfxCertificate -Cert $certificado -FilePath "$sites\c.pfx" -Password $senha -CryptoAlgorithmOption AES256_SHA256 | Out-Null
  Export-Certificate -Cert $assina -FilePath "$sites\c.cer" | Out-Null
  Import-Certificate -FilePath "$sites\c.cer" -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
  $nomes = $combinados.sites | ForEach-Object { "127.0.0.1 $_" }
  [IO.File]::AppendAllText("$env:WINDIR\System32\drivers\etc\hosts", "`r`n$($nomes -join "`r`n")`r`n")
  Clear-DnsClientCache
  Start-Process node "`"$PSScriptRoot\sites-de-mentira.mjs`"", "`"$sites\c.pfx`"", "`"$sites`"" -WindowStyle Hidden `
    -RedirectStandardError "$registros\sites.txt" | Out-Null
  if (-not (Espera { Test-Path "$sites\pronto.txt" } 30)) {
    # Os nomes já apontam para cá: nada sai para os sites de verdade, e os passos deles ficam "não deu".
    Write-Host "os sites de mentira não abriram: $(Get-Content "$registros\sites.txt" -Raw)"
  }

  Compila 'abrir-ia.cs' "$ias\opencode2.exe"
  [IO.File]::WriteAllLines("$ias\abrir-ia.txt", @((Get-Command node).Source, "$PSScriptRoot\ia-do-roteiro.mjs"))
  $env:Path = "$ias;$env:Path"
  [Environment]::SetEnvironmentVariable('Path', "$ias;$([Environment]::GetEnvironmentVariable('Path', 'User'))", 'User')
  $versao = & "$ias\opencode2.exe" --version
  if ($versao -ne '2.6.7') { throw "a IA de mentira respondeu $versao" }

  node -e "import('file:///$($PSScriptRoot.Replace('\', '/'))/jogo-de-mentira.mjs').then((m) => m.escreverJogo('C:/Games/Path of Exile 2'))"
  if ($LASTEXITCODE -ne 0) { throw 'não consegui escrever o registro do jogo' }
  Compila 'jogo-de-mentira.cs' "$jogo\PathOfExileSteam.exe"
  Start-Process "$jogo\PathOfExileSteam.exe" "`"$jogo`"" | Out-Null
}

switch ($Parte) {
  'instalar' {
    Passo 'A2.1' 'A página de termos do instalador tem os acentos certos' { Le-Termos }
    Passo 'A2.2' 'Com /S, instala até o fim' {
      Instala $Instalador
      $pasta
    }
    Passo 'A2.4' "O Windows mostra a versão $($identidade.version)" {
      $lista = Versao-Na-Lista
      if ($lista -ne $identidade.version) { throw "na lista de programas: $lista" }
      $arquivo = (Get-Item "$pasta\$programa").VersionInfo.ProductVersion
      if (-not $arquivo.StartsWith(($identidade.version -split '\.')[0..1] -join '.')) { throw "no programa: $arquivo" }
      "na lista de programas: $lista"
    }
    # O conferir-pacote.mjs espera a pasta montada: aqui ela é a pasta instalada.
    Passo 'A2.3' 'conferir-pacote.mjs passa no que foi instalado, com as licenças' {
      $conferida = Join-Path $env:RUNNER_TEMP 'instalado'
      New-Item -ItemType Directory -Force $conferida | Out-Null
      New-Item -ItemType Junction "$conferida\win-unpacked" -Target $pasta | Out-Null
      Copy-Item $Instalador "$conferida\$($identidade.executableName)-Setup.exe"
      $dito = node "$PSScriptRoot/../conferir-pacote.mjs" $conferida 2>&1 | ForEach-Object { "$_" }
      $codigo = $LASTEXITCODE
      $dito | Out-Host
      if ($codigo -ne 0) { throw (($dito | Where-Object { $_ -like 'FALHA*' }) -join '; ') }
      "$(@($dito | Where-Object { $_ -like 'ok *' }).Count) conferências"
    }
  }
  'roteiro' {
    Instala $Instalador
    Prepara-Mentiras
    Abre-App 'roteiro'
    Roda 'node' @("$PSScriptRoot/passar-roteiro.mjs", "$porta", $Saida, $ias, $sites, $jogo)
    $procurar = @($dados, $locais, (Join-Path $env:USERPROFILE $identidade.homeDirName), $registros)
    Roda 'node' (@("$PSScriptRoot/procurar-chave.mjs", $livro, 'Com o app aberto, a chave não está no disco nem no registro') + $procurar)
    Get-Process PathOfExileSteam -ErrorAction SilentlyContinue | Stop-Process -Force
    Passo 'C3.11' 'Ao fechar o app, nenhum programa dele nem da IA sobra' { Fecha-App }
    Passo 'C3.11' 'Depois de fechar, a pasta poe2-key-state está vazia' {
      $sobras = @(Get-ChildItem "$dados\poe2-key-state" -Recurse -File -Force -ErrorAction SilentlyContinue)
      if ($sobras.Count -gt 0) { throw "sobraram $($sobras.Count) arquivos" }
    }
    Roda 'node' (@("$PSScriptRoot/procurar-chave.mjs", $livro, 'Com o app fechado, a chave não está no disco nem no registro') + $procurar)
  }
  'gratis' {
    Instala $Instalador
    Abre-App 'gratis'
    Roda 'node' @("$PSScriptRoot/conversa-gratis.mjs", "$porta", $Saida)
    $abertos = @(Do-App | Where-Object Name -match '^opencode')
    Passo 'A3.3' 'Ao fechar o app, nenhum opencode.exe sobra' {
      Fecha-App | Out-Host
      if ($abertos.Count -eq 0) { throw 'não deu: o OpenCode não estava aberto antes de fechar' }
      "havia $($abertos.Count) aberto(s) antes"
    }
  }
  'atualizar' {
    try { $antigo = Baixa-Antigo } catch {
      Anota 'C1.2' "Atualizar da $VersaoAntiga para a $($identidade.version)" 'não deu' "não baixei o instalador antigo: $($_.Exception.Message)"
      break
    }
    node "$PSScriptRoot/perfil-de-exemplo.mjs" $VersaoAntiga $dados
    if ($LASTEXITCODE -ne 0) { throw 'não consegui pôr o perfil de exemplo' }
    $env:POE2_ROTEIRO_DADOS = $dados
    Passo 'C1.2' "A $VersaoAntiga instala e abre com o perfil de exemplo" {
      Instala $antigo
      $lista = Versao-Na-Lista
      if ($lista -ne $VersaoAntiga) { throw "o instalador antigo é da $lista" }
      Abre-App 'antes'
      Roda 'node' @('-e', "import('file:///$($PSScriptRoot.Replace('\', '/'))/tela.mjs').then(async (m) => { const t = await m.abrirTela($porta, process.argv[1]); await t.tamanho(1440); const ok = await m.ate(60, async () => (await t.texto()).includes('Pessoa')); await t.foto('antes-de-atualizar'); process.exit(ok ? 0 : 1) })", "$Saida\fotos")
      Fecha-App | Out-Host
    }
    Passo 'C1.2' "A $($identidade.version) instala por cima" {
      Instala $Instalador
      $lista = Versao-Na-Lista
      if ($lista -ne $identidade.version) { throw "na lista de programas ficou $lista" }
    }
    Abre-App 'depois'
    Roda 'node' @("$PSScriptRoot/conferir-atualizacao.mjs", "$porta", $Saida, $VersaoAntiga)
    Passo 'C1.2' 'Depois de atualizar, o app fecha sem deixar nada aberto' { Fecha-App }
  }
}
