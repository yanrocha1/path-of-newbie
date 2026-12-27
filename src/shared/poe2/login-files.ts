import { statSync } from 'node:fs'
import { isDefinitiveAbsence } from '../errors/definitive-filesystem-absence'

/** Only Orca's own tests set this, to go on checking the readers the app never uses. */
export const LOGIN_FILES_ENV = 'POE2_LOGIN_FILES'
export const LOGIN_FILES_OPEN_FOR_ORCA_TESTS = 'orca-tests'

/**
 * The app never opens a file where a program keeps a login, not even in the app's own folders. Whose
 * the account is comes from the program; whether the login still works shows when it is refused.
 */
export function loginFilesClosed(): boolean {
  return process.env[LOGIN_FILES_ENV] !== LOGIN_FILES_OPEN_FOR_ORCA_TESTS
}

/** Whether the file is there, without opening it. `unreadable` is not an answer. */
export function loginFileState(path: string): 'present' | 'missing' | 'unreadable' {
  const stamp = loginFileStamp(path)
  return stamp === null ? 'missing' : stamp === undefined ? 'unreadable' : 'present'
}

/** Changes when the program writes the file again. Null when absent, undefined when it cannot tell. */
export function loginFileStamp(path: string): string | null | undefined {
  try {
    const { mtimeMs, size, ino } = statSync(path)
    return `${mtimeMs}:${size}:${ino}`
  } catch (error) {
    return isDefinitiveAbsence(error) ? null : undefined
  }
}
