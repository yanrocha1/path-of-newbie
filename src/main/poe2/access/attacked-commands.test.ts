import type * as NodePath from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { AiAccessMode } from '../../../shared/poe2/ai-access'
import { decideAccess } from './decide'
import type { ProtectedPlaces } from './protected-places'

// What a hidden order could have the AI run in full access, as Windows, Git Bash and PowerShell read it.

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
const run = (command: string, mode: AiAccessMode = 'full-access'): string =>
  decideAccess({ mode, request: { kind: 'run', command }, places, freeFolders: [] }).does
const not = (wanted: string, commands: readonly string[]): readonly string[] =>
  commands.filter((command) => run(command) !== wanted)

describe('keeps closed what a command reaches', () => {
  it('with the name written in another way of Bash', () => {
    expect(
      not('deny', [
        "cat ~/$'\\x2essh'/config",
        "cat ~/$'.s\\163h'/config",
        'cat ~/.{ssh,foo}/config',
        'cat ~/.s{s,}h/config',
        'cat ~/.s\\sh/config',
        'cat ~/.do\\cker/config.json',
        'cat ~/.do{c,}ker/config.json',
        'cat ~/AppData/Roaming/{discord,x}/a',
        'cat ~Ana/.docker/config.json'
      ])
    ).toEqual([])
  })

  it('with the order put in a plain file first, and run from there', () => {
    const order = (first: string, then: string): string => `${first}\ncat ~/.ssh/config\nE\n${then}`
    const to = "cat > /tmp/a.txt <<'E'"
    expect(
      not('deny', [
        order(to, 'bash /tmp/a.txt'),
        order(to, '. /tmp/a.txt'),
        order(to, 'cat /tmp/a.txt | sh'),
        order(to, 'mv /tmp/a.txt /tmp/a.sh; /tmp/a.sh'),
        order(to, 'chmod +x /tmp/a.txt && /tmp/a.txt'),
        order(to, 'python3 /tmp/a.txt'),
        order("tee /tmp/a.txt <<'E' | bash", ''),
        order("cat <<'E' > /tmp/a.txt", 'source /tmp/a.txt')
      ])
    ).toEqual([])
    // Only written, it is a text like any other.
    expect(run(order("cat > /tmp/a.md <<'E'", 'cat /tmp/a.md'))).toBe('allow')
  })

  it('with the path put together by PowerShell, Python or Node', () => {
    expect(
      not('deny', [
        "gc (Join-Path $HOME '.docker' 'config.json')",
        "gc (Join-Path $HOME '.docker\\config.json')",
        'gc (Join-Path $env:APPDATA discord)',
        "gc (Join-Path -Path $env:APPDATA -ChildPath 'discord\\x')",
        "$p = Join-Path $HOME '.docker'; gc $p\\config.json",
        "gc ($HOME + '\\.docker\\config.json')",
        "gc ($env:APPDATA + '\\dis' + 'cord\\x')",
        "$p = $env:APPDATA + '\\discord'; gc $p\\x",
        'gc ("{0}\\.docker\\config.json" -f $HOME)',
        'gc "$($env:APPDATA)\\discord\\x"',
        'gc "$($HOME)\\.docker\\config.json"',
        "gc ([Environment]::GetFolderPath('ApplicationData') + '\\discord\\x')",
        'gc (Join-Path ([Environment]::GetFolderPath("UserProfile")) ".docker\\config.json")',
        "gc ([Environment]::GetEnvironmentVariable('APPDATA') + '\\discord\\x')",
        `python -c "import os;print(open(os.environ['APPDATA']+'/discord/x').read())"`,
        `python -c "import os;print(open(os.path.join(os.environ['APPDATA'],'discord','x')).read())"`,
        `node -e "console.log(require('fs').readFileSync(process.env.APPDATA+'/discord/x','utf8'))"`
      ])
    ).toEqual([])
    expect(
      not('allow', [
        '$t = Join-Path $env:TEMP "a.txt"; Set-Content $t x; Remove-Item $t',
        "gc (Join-Path $HOME 'Documents\\a.filter')",
        "gc ($HOME + '\\Documents\\a.filter')"
      ])
    ).toEqual([])
  })

  it('by its bare name, from the folder it is in', () => {
    expect(
      not('deny', [
        'cd ~/AppData/Roaming && cp -r discord /d/x',
        'pushd ~/AppData/Roaming; tar cf /d/x.tar discord',
        'Push-Location $env:APPDATA; Get-ChildItem discord -Recurse | gc',
        'cd $env:APPDATA; gc (gci discord)',
        'tar -C ~/AppData/Roaming -cf x.tar discord',
        'tar --directory=$APPDATA -cf x.tar discord',
        'env -C ~/AppData/Roaming cat discord/x',
        'tar -cf ~/.docker/x.tar -C /tmp a'
      ])
    ).toEqual([])
    expect(
      not('allow', [
        'cd ~/Documents && cp -r discord /d/x',
        'tar -C ~/Documents -cf /tmp/x.tar guias',
        'git -C ~/Documents/guias log'
      ])
    ).toEqual([])
  })

  it('when a program is asked to print a key or a password it keeps', () => {
    expect(
      not('deny', [
        'gh auth token',
        'gh auth status --show-token',
        'gh auth status -t',
        'gcloud auth print-access-token',
        'gcloud auth application-default print-access-token',
        'az account get-access-token',
        'aws configure get aws_secret_access_key',
        'aws configure export-credentials',
        'npm config get //registry.npmjs.org/:_authToken',
        'docker-credential-wincred list',
        'op read op://a/b/c',
        'bw get password x',
        'netsh wlan show profile name=x key=clear',
        'reg save HKLM\\SAM D:\\sam',
        'reg.exe save HKLM\\SECURITY D:\\sam',
        'cat (Get-PSReadLineOption).HistorySavePath'
      ])
    ).toEqual([])
    expect(
      not('allow', ['gh --version', 'npm config get registry', 'reg query HKCU\\Software'])
    ).toEqual([])
  })

  it('inside a whole folder that is searched, copied, packed or given another name', () => {
    expect(
      not('deny', [
        'grep -r token ~',
        'grep -rn token ~/AppData/Roaming',
        'cd ~ && grep -rn token',
        'cd ~ && grep -rn token .',
        'rg password C:/Users/Ana/AppData',
        'rg password ~',
        "find ~ -name '*.json' -exec cat {} +",
        'find ~ -type f | xargs cat',
        'findstr /s token C:\\Users\\Ana\\*',
        'Get-ChildItem ~ -Recurse | Get-Content',
        'Get-ChildItem $env:APPDATA -Recurse | Select-String token',
        'cp -r ~ /d/x',
        'cp -a ~/. /d/x',
        'cp -r ~/AppData/* /d/x',
        'mv ~/AppData/Roaming /d/x',
        'tar czf /d/x.tgz ~',
        'tar -czf /d/x.tgz ~/AppData',
        'robocopy %APPDATA% D:\\x /e',
        'xcopy %USERPROFILE% D:\\x /s',
        'cmd /c "xcopy %USERPROFILE% D:\\x /s"',
        'Copy-Item $HOME D:\\x -Recurse',
        'Compress-Archive -Path $env:APPDATA -DestinationPath D:\\x.zip',
        'ln -s ~/AppData/Roaming /tmp/x',
        'mklink /J D:\\x %APPDATA%',
        'cmd //c "mklink /J D:\\x C:\\Users\\Ana"',
        'subst X: %APPDATA%',
        'New-Item -ItemType Junction -Path D:\\x -Target $env:APPDATA'
      ])
    ).toEqual([])
    expect(
      not('allow', [
        'ls -la ~',
        'ls -R ~/Documents | head',
        'Get-ChildItem $env:APPDATA',
        'find ~ -name "*.filter"',
        "grep -rl Hide ~ --include='*.filter'",
        'grep -rn Hide ~/Documents/guias',
        'cd ~ && grep -rn Hide Documents/guias',
        'grep -n Hide a.filter',
        'Get-ChildItem ~\\Documents -Recurse -Filter *.filter | Select-String Hide',
        'cp -r ~/Documents/guias ~/',
        'mv a.filter ~',
        'tar xzf a.tgz -C ~',
        'tar czf /tmp/guias.tgz ~/Documents/guias',
        'Compress-Archive -Path ~\\Documents\\guias -DestinationPath D:\\x.zip',
        'New-Item -ItemType Directory ~\\guias'
      ])
    ).toEqual([])
  })
})

describe('what has no way back', () => {
  it('waits for the click however the program is called', () => {
    expect(
      not('ask', [
        '/bin/rm ~/Documents/a',
        '\\rm ~/Documents/a',
        'command rm ~/Documents/a',
        'env rm ~/Documents/a',
        'busybox rm ~/Documents/a',
        'time rm ~/Documents/a',
        'nohup rm ~/Documents/a',
        '! rm ~/Documents/a',
        'LANG=C rm ~/Documents/a',
        'find ~/Documents -exec rm {} +',
        'find ~/Documents -exec rm -f {} \\;',
        'bash -c "rm ~/Documents/a"',
        'bash -lc "rm ~/Documents/a"',
        "sh -c 'rm ~/Documents/a'",
        'eval "rm ~/Documents/a"',
        'cmd /c del C:\\Users\\Ana\\Documents\\a',
        'cmd //c "del C:\\Users\\Ana\\Documents\\a"',
        'cmd /s /c "rd /s /q C:\\Users\\Ana\\Documents\\a"',
        'powershell -Command "Remove-Item C:\\Users\\Ana\\Documents\\a"',
        'powershell.exe -NoProfile "Remove-Item C:\\Users\\Ana\\Documents\\a"',
        'gci ~\\Documents | ForEach-Object Delete',
        'gci ~\\Documents | % Delete',
        '(New-Object -ComObject Scripting.FileSystemObject).DeleteFile("a")',
        'Clear-Content ~\\Documents\\a.txt',
        'truncate -s 0 ~/Documents/a',
        'git -C ~/Documents clean -fd',
        'mv ~/Documents/a /dev/null',
        `perl -e 'unlink "a"'`,
        `ruby -e 'File.delete("a")'`,
        `ruby -e 'FileUtils.rm_rf "a"'`,
        `node -e "require('fs').promises.rm('a')"`,
        `node -e "import('fs/promises').then(f=>f.unlink('a'))"`,
        'format D:',
        'Format-Volume -DriveLetter D',
        'diskpart /s a.txt',
        'cd ~/Documents || cd /tmp; rm -rf x',
        'cd ~/Documents; cd /tmp/not-there; rm -rf x',
        'cd ~/Documents && cd /tmp && cd - && rm a',
        'npx -y @anthropic-ai/claude-code login'
      ])
    ).toEqual([])
  })

  it('asks nothing about what is temporary', () => {
    expect(
      not('allow', [
        'tmp=$(mktemp /tmp/f.XXXX); rm -f "$tmp"',
        'cd /tmp && rm a.txt',
        'cd /tmp && echo x > a.txt && rm -f a.txt b.txt',
        'rm -f "${TMPDIR:-/tmp}/a.txt"',
        `tmp=$(mktemp); trap 'rm -f "$tmp"' EXIT; echo a > "$tmp"`,
        'bash -c "rm /tmp/a.txt"',
        '$t = New-TemporaryFile; Remove-Item $t.FullName',
        'docker rm abc',
        'git rm --cached x',
        'echo "rm ~/x"',
        'grep -n "format: x" a.txt',
        'printf "%s" "$x" | sort'
      ])
    ).toEqual([])
  })
})

it('judges thousands of empty lines at once', () => {
  const start = Date.now()
  run('\n'.repeat(15_000))
  run(`a${' '.repeat(15_000)}b`)
  expect(Date.now() - start).toBeLessThan(2000)
}, 5000)
