import { randomUUID } from 'node:crypto'
import { readdir, rename } from 'node:fs/promises'
import { join } from 'node:path'

/** What OpenCode 1.x obeys when it finds it in its settings folder. */
const OBEYED =
  /^(?:opencode\.jsonc?|agents\.md|(?:command|agent|mode|plugin|tool|skill)s?|\.opencode)$/i

/** The conversation's folder is also the 1.x settings folder, so a file left there would undo every
 *  limit. The app puts none: whatever is there gets another name, and nothing opens if it cannot. */
export async function setOpenCodeSettingsAside(folder: string): Promise<void> {
  for (const name of await readdir(folder)) {
    if (OBEYED.test(name)) {
      await rename(join(folder, name), join(folder, `${name}.set-aside-${randomUUID()}`))
    }
  }
}
