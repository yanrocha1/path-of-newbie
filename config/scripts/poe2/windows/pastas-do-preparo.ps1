# O ambiente de quem baixa e monta esta cópia: tudo o que se guarda fica em .path-of-newbie, e nada na pasta
# da pessoa. Quem chama já disse $pasta.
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
$env:pnpm_config_state_dir = "$pasta\cache\estado"
$env:pnpm_config_verify_deps_before_run = 'false'
# O compilador das partes nativas e o pnpm guardam coisas na pasta da pessoa, sem opção para mudar.
$env:USERPROFILE = "$pasta\cache\casa"
$env:HOMEDRIVE = Split-Path $env:USERPROFILE -Qualifier
$env:HOMEPATH = Split-Path $env:USERPROFILE -NoQualifier
$env:APPDATA = "$env:USERPROFILE\AppData\Roaming"
$env:LOCALAPPDATA = "$env:USERPROFILE\AppData\Local"
New-Item -ItemType Directory -Force $env:APPDATA, $env:LOCALAPPDATA | Out-Null
