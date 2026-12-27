import { describe, expect, it } from 'vitest'
import { POE2_APP_IDENTITY } from '../../shared/poe2/app-identity'
import { ensureWindowsAppDataPath } from '../startup/windows-startup/windows-app-data-path'

function userDataFor(name: string): string | undefined {
  const paths = new Map<string, string>([['appData', 'C:\\Users\\a\\AppData\\Roaming']])
  ensureWindowsAppDataPath(
    {
      getPath: (key) => paths.get(key) ?? '',
      setPath: (key, value) => void paths.set(key, value),
      getName: () => name,
      commandLine: { hasSwitch: () => false }
    },
    {},
    'win32'
  )
  return paths.get('userData')
}

describe('the installed app data folder', () => {
  it('does not follow the name people see', () => {
    expect(userDataFor(POE2_APP_IDENTITY.displayName)).toBe(
      'C:\\Users\\a\\AppData\\Roaming\\poe2-app'
    )
  })

  it("never opens the installed Orca's profile", () => {
    for (const name of ['orca', 'Orca']) {
      expect(userDataFor(name)).toBe('C:\\Users\\a\\AppData\\Roaming\\poe2-app')
    }
  })

  it('leaves the development folder as it is', () => {
    expect(userDataFor(POE2_APP_IDENTITY.devUserDataDirName)).toBe(
      `C:\\Users\\a\\AppData\\Roaming\\${POE2_APP_IDENTITY.devUserDataDirName}`
    )
  })
})
