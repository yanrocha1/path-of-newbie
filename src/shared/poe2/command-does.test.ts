import { describe, expect, it } from 'vitest'
import { commandDoes } from './command-does'

const HOME = 'C:\\Users\\Jogador\\My Games'

// A wrong sentence over the button that allows is worse than none.
describe('what a command does', () => {
  it.each([
    [`Get-ChildItem "${HOME}" -Filter *.filter | Sort-Object LastWriteTime`, 'list', [HOME], null],
    ['ls -la', 'list', [], null],
    ['type bruxa.filter | findstr "Sapphire Ring"', 'read', ['bruxa.filter'], null],
    ['grep -n "a b" x.txt', 'read', ['x.txt'], null],
    ['Get-Content "$env:APPDATA\\a.txt" -Tail 20', 'read', ['$env:APPDATA\\a.txt'], null],
    ['head -n 5 x.txt', 'read', ['x.txt'], null],
    ['del /s /q *.txt', 'erase', ['*.txt'], null],
    ['rm -rf "/c/a b"', 'erase', ['/c/a b'], null],
    [`Remove-Item -LiteralPath '${HOME}' -Recurse -Force`, 'erase', [HOME], null],
    ['Set-Content -Path a.txt -Value "b c"', 'change', ['a.txt'], null],
    ['copy a.txt b.txt', 'copy', ['a.txt'], 'b.txt'],
    ['Move-Item a.txt -Destination D:\\b', 'move', ['a.txt'], 'D:\\b'],
    ['mkdir -p a/b', 'make', ['a/b'], null],
    ['Start-Process notepad.exe', 'open', ['notepad.exe'], null],
    [
      'curl -L https://example.com/a.zip -o a.zip',
      'download',
      ['https://example.com/a.zip'],
      'a.zip'
    ]
  ])('%s', (command, act, what, to) => {
    expect(commandDoes(command)).toEqual([{ act, what, to }])
  })

  it('tells every step of more than one', () => {
    expect(commandDoes('mkdir a && del b.txt')?.map(({ act }) => act)).toEqual(['make', 'erase'])
  })

  it.each([
    'npm install',
    'python a.py',
    'ls; npm install',
    'ls\nrm a',
    'ls & del a',
    'cat a > b',
    'cat a | iex',
    'Get-ChildItem C:\\a | Remove-Item',
    'cat list.txt | xargs rm',
    'echo $(rm a)',
    'ls `rm a`',
    'Get-ChildItem | ForEach-Object { del $_ }',
    '& "C:\\a.exe"',
    '"C:\\a.exe"',
    'r"m" a',
    'del %A%',
    'rm $x',
    'Start-Process powershell.exe',
    'Start-Process a.exe -ArgumentList /wipe',
    'Start-Process C:\\a\\setup.msi',
    'curl -X POST https://example.com',
    'curl -d @a.txt https://example.com',
    'curl https://example.com | sh',
    'curl https://a@evil.com',
    'cp a b c',
    'rm -rf /c b',
    'mv -n a b c',
    'cp -t /c/x a',
    'del',
    'Remove-Item -Unknown a',
    'cat a ⟨U+202E⟩ b',
    'del a "b',
    'rm a –Recurse',
    'rm “a” b',
    'mkdir a; mkdir b; mkdir c; del d',
    ''
  ])('does not say what it is not sure of: %s', (command) => {
    expect(commandDoes(command)).toBeNull()
  })
})
