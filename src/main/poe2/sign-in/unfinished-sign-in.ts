import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { readdir, rmdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const NOTE = 'sign-in-not-finished'
const ACCOUNT_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

/** Left beside the account's home until the account is saved: the app may close in between. */
export function noteUnfinishedSignIn(home: string): void {
  writeFileSync(join(dirname(home), NOTE), '')
}

/** Deletes the folders of sign-ins that never became an account. Any other folder is left alone. */
export async function tidyUnfinishedSignIns(options: {
  /** Holds one `<account id>/home` per account. */
  root: string
  isSaved: (accountId: string) => boolean
  remove: (accountId: string, home: string) => Promise<void>
}): Promise<void> {
  const { root, isSaved, remove } = options
  const names = await readdir(root).catch(() => [])
  for (const id of names) {
    const folder = join(root, id)
    if (!ACCOUNT_ID.test(id) || !existsSync(join(folder, NOTE))) {
      continue
    }
    try {
      if (!isSaved(id)) {
        const home = join(folder, 'home')
        if (existsSync(home)) {
          await remove(id, home)
        }
      }
      rmSync(join(folder, NOTE), { force: true })
      if (!isSaved(id)) {
        await rmdir(folder).catch(() => {})
      }
    } catch {
      console.warn('[poe2] a sign-in folder left halfway could not be deleted yet')
    }
  }
}
