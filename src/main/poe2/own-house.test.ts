import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cutAiChildEnv, OWN_HOUSE_ENV } from '@orca/process-host/ai-child-env'
import { createOwnHouseBanner } from '../../../config/build-plugins/own-house-banner'

const roots: string[] = []
afterEach(() => {
  vi.unstubAllEnvs()
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }))
})

/** An invented person, with a login of theirs on an invented PC. */
function inventedPerson() {
  const root = mkdtempSync(join(tmpdir(), 'poe2-pessoa-'))
  roots.push(root)
  const person = join(root, 'pessoa')
  for (const folder of ['.codex', '.claude', 'AppData/Roaming']) {
    mkdirSync(join(person, folder), { recursive: true })
  }
  writeFileSync(join(person, '.codex', 'auth.json'), '{"isca":true}')
  writeFileSync(join(person, '.claude', '.credentials.json'), '{"isca":true}')
  return { person, house: join(person, 'AppData', 'Roaming', 'poe2-app', 'ai-home') }
}

describe.runIf(process.platform === 'win32')('the app’s own house', () => {
  it('stands for the person’s folder before any module loads', () => {
    const { person, house } = inventedPerson()
    const code = `${createOwnHouseBanner(true)}
      const { homedir } = require('os')
      import('node:os').then((os) => console.log(JSON.stringify({
        home: homedir(), esm: os.homedir(), env: process.env
      })))`
    const { stdout, stderr } = spawnSync(process.execPath, ['-e', code], {
      encoding: 'utf8',
      windowsHide: true,
      env: {
        SystemRoot: process.env.SystemRoot,
        USERPROFILE: person,
        APPDATA: join(person, 'AppData', 'Roaming'),
        CODEX_HOME: join(person, '.codex'),
        Xdg_Data_Home: join(person, 'isca-dados'),
        OPENCODE_DB: join(person, 'isca.db'),
        OPENCODE_CONFIG_CONTENT: '{"isca":true}',
        Anthropic_Api_Key: 'isca',
        OPENAI_API_KEY: 'isca'
      }
    })
    expect(stderr).toBe('')
    const seen = JSON.parse(stdout)
    expect(seen).toMatchObject({
      home: house,
      esm: house,
      env: {
        USERPROFILE: person,
        CLAUDE_CONFIG_DIR: join(house, '.claude'),
        CODEX_HOME: join(house, '.codex')
      }
    })
    expect(JSON.stringify(seen)).not.toContain('isca')
    expect(existsSync(join(house, '.codex'))).toBe(true)
  })

  it('is what every AI gets as home, also without an account', () => {
    const { person, house } = inventedPerson()
    vi.stubEnv(OWN_HOUSE_ENV, house)
    const given = { USERPROFILE: person, HomePath: '\\pessoa', PATH: 'x' }
    expect(cutAiChildEnv('codex', given)).toEqual({
      PATH: 'x',
      USERPROFILE: house,
      HOME: house,
      HOMEDRIVE: house.slice(0, 2),
      HOMEPATH: house.slice(2),
      CODEX_HOME: join(house, '.codex')
    })
    expect(cutAiChildEnv('claude', given).CLAUDE_CONFIG_DIR).toBe(join(house, '.claude'))
    expect(cutAiChildEnv('claude', { ...given, CLAUDE_CONFIG_DIR: 'D:\\conta' })).toMatchObject({
      CLAUDE_CONFIG_DIR: 'D:\\conta'
    })
  })

  it('gives OpenCode only places of the app, whatever the person’s Windows says', () => {
    const { person, house } = inventedPerson()
    vi.stubEnv(OWN_HOUSE_ENV, house)
    const mine = join(house, '..', 'acp', 'ajustes')
    const env = cutAiChildEnv('opencode', {
      PATH: 'x',
      USERPROFILE: person,
      xdg_data_home: join(person, '.local', 'share'),
      XDG_STATE_HOME: join(house, '..', '..', 'fora'),
      XDG_CACHE_HOME: 'D:\\cache',
      XDG_RUNTIME_DIR: person,
      ProgramData: 'C:\\ProgramData',
      AllUsersProfile: 'C:\\ProgramData',
      OPENCODE_DB: join(person, 'opencode.db'),
      OPENCODE_CONFIG: '',
      OPENCODE_CONFIG_DIR: mine,
      XDG_CONFIG_HOME: mine
    })
    expect(env).toEqual({
      PATH: 'x',
      USERPROFILE: house,
      HOME: house,
      HOMEDRIVE: house.slice(0, 2),
      HOMEPATH: house.slice(2),
      PROGRAMDATA: join(house, 'ProgramData'),
      ALLUSERSPROFILE: join(house, 'ProgramData'),
      OPENCODE_CONFIG: '',
      OPENCODE_CONFIG_DIR: mine,
      XDG_CONFIG_HOME: mine,
      XDG_DATA_HOME: join(house, '.local', 'share'),
      XDG_STATE_HOME: join(house, '.local', 'state'),
      XDG_CACHE_HOME: join(house, '.cache')
    })
    expect(cutAiChildEnv('opencode', { PATH: 'x' }).XDG_CONFIG_HOME).toBe(join(house, '.config'))
  })
})
