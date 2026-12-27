import { createHmac, randomBytes } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import type { Poe2AccountAi } from '../../../shared/poe2/accounts'

/** Whose an account is, as its AI told when the person signed in. */
export type AccountOwner = {
  id: string
  email: string | null
  /** The company or school place: one email may hold a personal and a company account. */
  place: string | null
}

const KEY = /^[0-9a-f]{64}$/

async function readKey(file: string): Promise<string> {
  let kept = ''
  try {
    kept = (await readFile(file, 'utf8')).trim()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      // Another program may hold it for a moment: writing over it would change every mark.
      console.warn('[poe2] the marks of the accounts hold only until the app closes')
      return randomBytes(32).toString('hex')
    }
  }
  if (KEY.test(kept)) {
    return kept
  }
  const key = randomBytes(32).toString('hex')
  await writeFile(file, key).catch((error: unknown) =>
    console.warn('[poe2] the marks of the accounts hold only until the app closes', error)
  )
  return key
}

let key: Promise<string> | null = null

/**
 * A mark of the person behind an account: signing in again makes another account of the same person,
 * with the same mark. It is stirred with a secret of this PC, so it tells nobody whose it is, and it
 * is only compared here, never sent.
 */
export async function personMark(
  ai: Poe2AccountAi,
  { id, email, place }: AccountOwner
): Promise<string> {
  const who = email?.trim().toLowerCase()
  if (!who) {
    // Not told whose it is: it is only the same as itself.
    return id
  }
  key ??= readKey(join(getAppEnvironment().getPath('userData'), 'poe2-person-mark.key'))
  return createHmac('sha256', await key)
    .update(JSON.stringify([ai, who, place]))
    .digest('hex')
    .slice(0, 32)
}
