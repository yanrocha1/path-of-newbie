# Chamado de dentro do provar-roteiro.ps1, com as funções dele.
Instala $Instalador
Prepara-Mentiras
try { Set-DisplayResolution -Width 1920 -Height 1080 -Force } catch { Write-Host "resolução: $_" }
Add-Type -AssemblyName System.Windows.Forms; Write-Host "tela: $([Windows.Forms.Screen]::PrimaryScreen.Bounds)"
node "$env:CONF\app-de-verdade.mjs" $porta $Saida "$jogo\PathOfExileSteam.exe" $sites "$pasta\$programa"
Get-ChildItem $registros -Filter "busca*" | ForEach-Object { Get-Content $_ | Select-String "poe2" | Select-Object -Last 15 | Out-Host }
Write-Host "== fechar o app, com a janela viva"
try { Fecha-App | Out-Host; Write-Host 'certo fechou pelo X e nada sobrou' } catch { Write-Host "ERRADO fechar: $($_.Exception.Message)" }
foreach ($como in 'alttab', 'abrir', 'bandeja', 'barra', 'mouse') {
  Write-Host "== chamar: $como"
  node "$env:CONF\chama.mjs" $porta "$jogo\PathOfExileSteam.exe" "$pasta\$programa" $como
  Get-Process PathOfExileSteam -ErrorAction SilentlyContinue | Stop-Process -Force
  Do-App | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep 2
}
Write-Host "== instalar por cima com o app aberto e a janela viva"
Start-Sleep 2
node "$env:CONF\so-abre.mjs" $porta "$jogo\PathOfExileSteam.exe" "$pasta\$programa"
$antes = @(Do-App | Where-Object { "$($_.ExecutablePath)".StartsWith("$pasta\", 'OrdinalIgnoreCase') }).ProcessId
$relogio = [Diagnostics.Stopwatch]::StartNew()
$i = Start-Process (Resolve-Path $Instalador) '/S' -PassThru
$acabou = $i.WaitForExit(120000)
$depois = @(Do-App | Where-Object { $antes -contains $_.ProcessId })
Write-Host "$(if ($acabou -and $i.ExitCode -eq 0 -and $depois.Count -eq 0) { 'certo' } else { 'ERRADO' }) atualizar por cima: acabou=$acabou código=$($i.ExitCode) processos de antes ainda abertos=$($depois.Count) de $($antes.Count) em $([int]$relogio.Elapsed.TotalSeconds) s"
Abre-App 'busca3'
node -e "import('file:///$((Split-Path (Split-Path $env:CONF)).Replace('\', '/'))/roteiro/tela.mjs').then(async (m) => { const t = await m.abrirTela($porta, process.argv[1]); console.log((await m.ate(40, async () => (await t.texto()).length > 50)) ? 'certo abre de novo depois de atualizar' : 'ERRADO não abre'); process.exit(0) })" "$Saida\fotos"
Do-App | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Get-Process PathOfExileSteam -ErrorAction SilentlyContinue | Stop-Process -Force
