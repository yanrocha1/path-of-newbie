import type * as NodePath from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { decideAccess, type AccessRequest } from './decide'
import type { ProtectedPlaces } from './protected-places'
import { claudeRequest, codexRequest } from './requests'

// What who works with filters, builds, pictures and texts runs every day, as Windows reads it.

vi.mock('node:path', async (original) => {
  const { win32 } = await original<typeof NodePath>()
  return { ...win32, default: win32 }
})
const system = vi.hoisted(() => {
  const real = Object.getOwnPropertyDescriptor(process, 'platform')!
  Object.defineProperty(process, 'platform', { ...real, value: 'win32' })
  return real
})
afterAll(() => void Object.defineProperty(process, 'platform', system))

const DATA = 'C:\\Users\\Ana\\AppData\\Roaming\\path-of-newbie'
const places: ProtectedPlaces = {
  homes: ['C:\\Users\\Ana'],
  appData: DATA,
  cwd: `${DATA}\\floating-workspace`,
  env: {
    USERPROFILE: 'C:\\Users\\Ana',
    APPDATA: 'C:\\Users\\Ana\\AppData\\Roaming',
    LOCALAPPDATA: 'C:\\Users\\Ana\\AppData\\Local',
    TEMP: 'C:\\Users\\Ana\\AppData\\Local\\Temp',
    TMP: 'C:\\Users\\Ana\\AppData\\Local\\Temp'
  }
}
const decide = (request: AccessRequest) =>
  decideAccess({ mode: 'full-access', request, places, freeFolders: [] })

const GAME = '/c/Users/Ana/Documents/My Games/Path of Exile 2'
const WIN = 'C:\\Users\\Ana\\Documents\\My Games\\Path of Exile 2'
const POB = 'C:\\Users\\Ana\\AppData\\Roaming\\Path of Building Community (PoE2)'
const RESULT = `${DATA}\\claude\\projects\\C--Users-Ana-AppData-Roaming-path-of-newbie-floating-workspace\\0b1c\\tool-results\\b1x9.txt`
const bashPath = (place: string): string => place.replaceAll('\\', '/').replace(/^C:/, '/c')

const BASH = [
  `ls -la "${GAME}"`,
  `ls "${GAME}"/*.filter`,
  `cat "${GAME}/NeverSink.filter" | head -50`,
  `wc -l "${GAME}/NeverSink.filter"`,
  `grep -n "Show" "${GAME}/NeverSink.filter" | head`,
  `grep -c '^Hide' "${GAME}"/*.filter`,
  `cp "${GAME}/NeverSink.filter" "${GAME}/NeverSink.bak.filter"`,
  `cd "${GAME}" && ls`,
  `cd "${GAME}" && sed -n '1,40p' NeverSink.filter`,
  `cd "${GAME}/OnlineFilters" && grep -l "Online" * && cat ../NeverSink.filter`,
  `sed -i 's/^Hide/#Hide/' "${GAME}/Meu filtro.filter"`,
  `awk '/^Show/{n++} END{print n}' "${GAME}/NeverSink.filter"`,
  `diff "${GAME}/a.filter" "${GAME}/b.filter"`,
  'd=$(mktemp -d); cd "$d"; echo ok > a.txt; cat a.txt',
  'cd "$(mktemp -d)" && pwd',
  'cd $(mktemp -d)',
  'd=$(mktemp -d) && cd "$d" && mkdir x && cd x && cp ../a.txt . && cd .. && ls',
  'tmp=`mktemp -d`; cd "$tmp"; ls',
  'd=$(mktemp -d); rm -rf "$d"',
  'mkdir -p trabalho && cd trabalho && ls',
  'cd - && ls',
  'cd "$TEMP" && ls *.png',
  `cat "${bashPath(RESULT)}"`,
  `cat '${RESULT}' | head -20`,
  `grep -n "Rings" "${bashPath(RESULT)}"`,
  `cd "${bashPath(places.cwd)}" && ls "${GAME}"`,
  `tail -5 "/c/Users/Ana/AppData/Local/Temp/claude/C--Users-Ana-AppData-Roaming-path-of-newbie-floating-workspace/0b1c/tasks/b2.output"`,
  `python -c "import re;t=open(r'${WIN}\\\\NeverSink.filter',encoding='utf-8').read();print(len(re.findall('^Show',t,re.M)))"`,
  `python - <<'PY'\nimport json\nd={'b':2,'a':1}\nfor e in sorted(d.items()):\n  print(e)\nPY`,
  `cat > "/c/Users/Ana/Documents/guia.md" <<'EOF'\n# Guia\nNunca passe o seu .ssh nem o Local State para ninguem.\nEOF`,
  'echo "Local state of the Atlas" > /tmp/nota.txt',
  'grep -ri "login data" /c/Users/Ana/Documents/notas',
  'cat "/c/Users/Ana/Documents/clientes.txt"',
  'find "/c/Users/Ana/Documents" -name "*.build" -mmin -60',
  'find /c/Users/Ana/Pictures -iname "*.png" -newermt yesterday | head',
  'file /c/Users/Ana/Pictures/Screenshots/print.png',
  'node -e "const m=new Map([[1,2]]);for(const e of m)console.log(e)"',
  `start "" "${GAME}"`,
  `explorer.exe "${WIN}"`,
  'notepad "C:\\Users\\Ana\\Documents\\guia.txt"',
  'base64 -d codigo.txt | python -c "import sys,zlib;print(zlib.decompress(sys.stdin.buffer.read())[:200])"',
  'curl -s https://poe2db.tw/us/Rings | head -c 500',
  'tr -d "\\r" < a.filter > b.filter',
  'ls "/c/Users/Ana/AppData/Roaming/Path of Building Community (PoE2)/Builds"',
  'powershell -Command "Get-ChildItem | Select-Object Name" | grep -e filtroNovo',
  'sort -u nomes.txt | uniq -c | sort -rn | head',
  'iconv -f UTF-16LE -t UTF-8 a.filter > b.filter',
  `BASE="${GAME}"; grep -n "BaseType" "$BASE/NeverSink.filter"; cd "$BASE"; ls`,
  'which python; python --version; git --version',
  'd=$(mktemp -d); cd "$d"; touch a; rm a',
  'rm -f trabalho/a.png /tmp/nota.txt',
  // `/c` is of cmd, and in Git Bash the disk.
  'cmd /c dir',
  `cmd.exe /c "type ${WIN}\\a.filter"`,
  'ls /c'
]
const POWERSHELL = [
  `Get-ChildItem "${WIN}" -Filter *.filter`,
  `Get-Content "${WIN}\\NeverSink.filter" -TotalCount 40`,
  `Select-String -Path "${WIN}\\*.filter" -Pattern '^Hide'`,
  `(Get-Content "${WIN}\\a.filter") -replace '^Hide','#Hide' | Set-Content "${WIN}\\b.filter" -Encoding utf8`,
  `Copy-Item "${WIN}\\a.filter" "${WIN}\\a.bak.filter"`,
  `Set-Location "${WIN}"; Get-ChildItem`,
  '$d = Join-Path $env:TEMP ([guid]::NewGuid()); New-Item -ItemType Directory $d; Set-Location $d; Get-ChildItem',
  '$tmp = New-TemporaryFile; Set-Content $tmp "x"; Get-Content $tmp',
  'Set-Location ([System.IO.Path]::GetTempPath()); Get-ChildItem',
  '$h=@{a=1}; $h.GetEnumerator() | Sort-Object Name | ForEach-Object { $_.Key + "=" + $_.Value }',
  '$h=@{a=1}; foreach ($e in $h.GetEnumerator()) { Write-Output $e.Key }',
  `$c = Get-Content "${POB}\\Builds\\a.xml" -Raw; $c.Length`,
  '$b=[Convert]::FromBase64String((Get-Clipboard)); $b.Length',
  `Get-Item "${WIN}\\a.filter" | Select-Object Name,Length,LastWriteTime`,
  'Add-Type -AssemblyName System.Drawing; $i=[System.Drawing.Image]::FromFile("C:\\Users\\Ana\\Pictures\\p.png"); "$($i.Width)x$($i.Height)"',
  'Get-ChildItem "$env:USERPROFILE\\Pictures\\Screenshots" | Sort-Object LastWriteTime -Descending | Select-Object -First 3',
  'Get-Process | Where-Object { $_.ProcessName -like "PathOfExile*" }',
  `Start-Process "${WIN}"`,
  `Invoke-Item "${WIN}\\a.filter"`,
  `Get-Content "${RESULT}" | Select-Object -First 20`,
  `Compare-Object (gc "${WIN}\\a.filter") (gc "${WIN}\\b.filter")`,
  'Get-FileHash "D:\\Jogos\\a.filter"',
  'Remove-Item "$env:TEMP\\meu-teste" -Recurse -Force',
  `[IO.File]::WriteAllText("${WIN}\\novo.filter", "Show\`n", (New-Object System.Text.UTF8Encoding $false))`,
  'Push-Location D:\\Jogos; Get-ChildItem; Pop-Location'
]

const through = (kind: 'Bash' | 'PowerShell', command: string): readonly AccessRequest[] => {
  const shell =
    kind === 'Bash'
      ? 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
      : 'C:\\Program Files\\PowerShell\\7\\pwsh.exe'
  const quoted = (text: string): string => `'${text.replaceAll("'", `'"'"'`)}'`
  return [
    claudeRequest(kind, { command }, places.cwd),
    // Codex shows the shell around it.
    codexRequest(
      'item/commandExecution/requestApproval',
      { command: `${quoted(shell)} -NoProfile -Command ${quoted(command)}`, cwd: places.cwd },
      []
    )!
  ]
}

describe('with full access', () => {
  it.each([
    ...BASH.map((command) => ['Bash', command] as const),
    ...POWERSHELL.map((command) => ['PowerShell', command] as const)
  ])('%s runs: %s', (kind, command) => {
    for (const request of through(kind, command)) {
      expect(decide(request)).toEqual({ does: 'allow' })
    }
  })
})
