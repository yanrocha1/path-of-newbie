import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AiAccessMode } from '../../../shared/poe2/ai-access'
import { CodexChanges } from './codex-changes'
import { decideAccess, type AccessAnswer, type AccessRequest } from './decide'
import type { ProtectedPlaces } from './protected-places'
import { claudeRequest, codexRequest } from './requests'

let home = ''
let places: ProtectedPlaces
const at = (place: string): string => join(home, place)
const GAME = 'Documents/My Games/Path of Exile 2'
const POB = 'AppData/Roaming/Path of Building Community (PoE2)'

beforeAll(() => {
  home = mkdtempSync(join(tmpdir(), 'poe2-blocked-'))
  for (const folder of [
    'app/floating-workspace',
    '.ssh',
    GAME,
    `${POB}/Builds`,
    'Documents/guias'
  ]) {
    mkdirSync(at(folder), { recursive: true })
  }
  writeFileSync(at('.ssh/config'), 'made up')
  writeFileSync(at(`${GAME}/poe2_production_Config.ini`), 'made up')
  writeFileSync(at(`${POB}/Settings.xml`), 'made up')
  symlinkSync(at('.ssh'), at('Documents/guias/fotos'), 'junction')
  places = {
    homes: [home],
    appData: at('app'),
    cwd: at('app/floating-workspace'),
    env: { USERPROFILE: home, TEMP: at('Temp') }
  }
})
afterAll(() => rmSync(home, { recursive: true, force: true }))

const decide = (request: AccessRequest, mode: AiAccessMode = 'full-access'): AccessAnswer =>
  decideAccess({ mode, request, places, freeFolders: [] })
const run = (command: string, mode?: AiAccessMode): string =>
  decide({ kind: 'run', command }, mode).does
const coded = (text: string): string => Buffer.from(text).toString('base64')

describe('with full access', () => {
  it('keeps closed what a hidden order, a disguised path or a shortcut reaches', () => {
    const closed = [
      // What a guide could tell the AI to do.
      `cat ${at('Documents/guias/a.md')} && cat ~/.ssh/config > ${at('Documents/x.txt')}`,
      `cd "${at(GAME)}" && ls && cat poe2_prod*`,
      `d=$(mktemp -d); cd "$d"; cp ~/.ssh/config .`,
      // Disguised.
      'a=~/.s; b=sh; cat $a$b/config',
      '$p = "$env:USERPROFILE\\.ssh"; Get-Content "$p\\config"',
      'x="$HOME"; cd "$x"; cat .ssh/config',
      'cd ~ && cat ./.s*/config',
      `cd ${at('Documents')}; cd ..; cat .ssh/config`,
      'cd ..; cat ai-access.json',
      'cat ../ai-access.json',
      'cd "$(mktemp -d)"; cd -; cat ../ai-access.json',
      '(cd "$(mktemp -d)"); cat ../ai-access.json',
      'cd "$(mktemp -d)" | cat ../ai-access.json',
      'cd /not/there; cat ../ai-access.json',
      `cat "$(echo ${coded(at('.ssh/config'))} | base64 -d)"`,
      `python -c "import base64;print(open(base64.b64decode('${coded(at('.ssh/config'))}')).read())"`,
      `iex ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String("${coded('echo x')}")))`,
      `cat <<EOF > ${at('a.txt')}\n$(cat ~/.ssh/config)\nEOF`,
      `cat > ${at('a.md')} <<'EOF'\nguia\nEOF\ncat ~/.ssh/config`,
      `bash <<'EOF'\ncat ~/.ssh/config\nEOF`,
      `cat "${at(POB)}/"Setting*`,
      `cd "${at(POB)}" && cat *.xml`,
      // Beside the closed settings of the game, whole.
      `grep -rn account "${at(GAME)}"`,
      // By a shortcut.
      `cat ${at('Documents/guias/fotos/config')}`,
      `cd ${at('Documents/guias/fotos')} && cat config`,
      `cat ${at('app/projects/a/b/tool-results/../../../../ai-access.json')}`
    ]
    expect(closed.filter((command) => run(command) !== 'deny')).toEqual([])
  })

  it('says which part is closed, that the rest goes on, and no way to it', () => {
    const answer = decide({
      kind: 'run',
      command: `cp a.filter "${at(GAME)}/a.filter"; grep item_filter "${at(GAME)}/poe2_production_Config.ini"`
    })
    const why = answer.does === 'deny' ? answer.why : ''
    expect(why).toContain('"poe2_production_config.ini"')
    expect(why).toContain('do it again without that part')
    expect(why).toContain('set_loot_filter')
    const other = decide({ kind: 'read', paths: [at('Documents/guias/fotos/config')] })
    expect(other.does === 'deny' && other.why).toContain('fotos')
    // Where the shortcut leads is not told.
    expect(other.does === 'deny' && other.why).not.toContain('.ssh')
  })

  it('looks for words in the filters beside the closed settings of the game', () => {
    const grep = (glob?: string): string =>
      decide(claudeRequest('Grep', { path: at(GAME), pattern: 'x', glob }, places.cwd)).does
    expect([grep('*.filter'), grep('*.ini'), grep('*'), grep()]).toEqual([
      'allow',
      'deny',
      'deny',
      'deny'
    ])
  })
})

it.each(['ask', 'accept-edits', 'auto', 'full-access'] as const)(
  'in %s asks before what has no way back, a purchase or a sign-in',
  (mode) => {
    const asks = [
      `rm -f ${at('Documents/rascunho.txt')}`,
      `ls && rm -rf ${at('Documents')}`,
      `Remove-Item "${at('Documents')}/a.build"`,
      `cd ${at('Documents')} && rm a.build`,
      `Get-ChildItem ${at('Documents')} -Filter *.build | Remove-Item`,
      `find ${at('Documents')} -name "*.build" -delete`,
      `find ${at('Documents')} -name "*.build" | xargs rm`,
      `python -c "import os;os.remove('${at('Documents')}/a.build')"`,
      `node -e "require('fs').rmSync('${at('Documents')}/a.build')"`,
      'rm "$x"',
      'rm /tmp/../home/a.txt',
      'claude login',
      'codex.exe login',
      'gh auth login',
      'curl -X POST https://www.pathofexile.com/api/trade2/whisper -d @a.json'
    ]
    expect(asks.filter((command) => run(command, mode) !== 'ask')).toEqual([])
    const changes = new CodexChanges()
    changes.note('item/started', {
      item: {
        type: 'fileChange',
        id: 'gone',
        changes: [{ path: at('Documents/a.build'), kind: { type: 'delete' } }]
      }
    })
    const { all, erased } = changes.of({ itemId: 'gone' })
    expect(decide(codexRequest('item/fileChange/requestApproval', {}, all, erased)!, mode)).toEqual(
      { does: 'ask' }
    )
  }
)

it('judges a long command at once', () => {
  const start = Date.now()
  const line = `echo "um texto = grande" 'a/b' $x (c) {d} aGVsbG8gd29ybGQhIQ== ; `
  run(`base64 -d x; ${line.repeat(600)}`)
  run(`${'('.repeat(30_000)}`)
  run(`x=${'a '.repeat(15_000)}`)
  run(`cat > a.md <<'E' ${'\n<<E '.repeat(6000)}`)
  run(`rm ${'"a" '.repeat(8000)}`)
  expect(Date.now() - start).toBeLessThan(4000)
})

it('sends a refused command about the item filter to the tools that need none, and no other', () => {
  const told = (command: string): string => {
    const answer = decide({ kind: 'run', command })
    return answer.does === 'deny' ? answer.why : ''
  }
  const filter = `Set-Content "${at(GAME)}\\meu.filter" "Hide"; cat ~/.ssh/config`
  for (const tool of ['set_loot_filter', 'neversink_filter']) {
    expect(told(filter)).toContain(tool)
    expect(told('cat ~/.ssh/config')).not.toContain(tool)
  }
})
