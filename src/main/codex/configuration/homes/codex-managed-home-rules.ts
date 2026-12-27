import { lstatSync, readdirSync, rmSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'

const RULES_DIR_NAME = 'rules'
const GLOBAL_RULE_COPY_PREFIX = '_orca-global-'

/** poe2: takes out the person's own rules that an earlier version brought, by copy or by link. */
export function removeSystemCodexRulesFromManagedHome(managedHomePath: string): void {
  const rules = join(managedHomePath, RULES_DIR_NAME)
  try {
    if (lstatSync(rules).isSymbolicLink()) {
      unlinkSync(rules)
      return
    }
    for (const name of readdirSync(rules)) {
      if (name.startsWith(GLOBAL_RULE_COPY_PREFIX)) {
        rmSync(join(rules, name), { force: true })
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('[codex-home] Failed to remove global Codex rules:', error)
    }
  }
}
