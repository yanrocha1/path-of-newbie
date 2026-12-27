import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { OWN_HOUSE_ENV } from '@orca/process-host/ai-child-env'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import {
  normalizeClaudeRuntimeSelection,
  removeClaudeAccountIdFromSelection
} from '../../claude-accounts/selection/runtime-selection'
import {
  normalizeCodexRuntimeSelection,
  removeCodexAccountIdFromSelection
} from '../../codex-accounts/account-management/runtime-selection'

const NOTE = 'linked-to-the-persons-folder'
const ACCOUNT_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

/** Made by a test version, which tied it to the person's own `.claude` or `.codex`. Never used again. */
export function isOldAccount(home: string): boolean {
  return existsSync(join(dirname(home), NOTE)) || isElsewhere(home)
}

/** The app always made real folders. One that is a link holds what is not the app's to change. */
function isElsewhere(home: string): boolean {
  return [dirname(home), home].some(
    (folder) => lstatSync(folder, { throwIfNoEntry: false })?.isSymbolicLink() === true
  )
}

function isInside(folder: string, path: string): boolean {
  const way = relative(folder, path)
  return !isAbsolute(way) && way !== '..' && !/^\.\.[\\/]/.test(way)
}

function settled(path: string): string {
  try {
    return realpathSync.native(path)
  } catch {
    return path
  }
}

/** Takes the link away and nothing else: neither call looks at what is on the other side. */
function removeLink(link: string): void {
  try {
    unlinkSync(link)
  } catch {
    // A Windows junction is removed as a folder. A real folder with anything in it refuses.
    rmdirSync(link)
  }
}

/** Windows ties a file by giving it a second name. The app noted which file it had tied. */
function untieHistoryFile(home: string): void {
  const history = join(home, 'history.jsonl')
  const record = `${history}.orca-profile-link`
  try {
    const { dev, ino, nlink } = statSync(history, { bigint: true })
    if (nlink > 1n && readFileSync(record, 'utf8').trim() === `${dev}:${ino}`) {
      // Only this name goes: the person's file keeps its own.
      unlinkSync(history)
      unlinkSync(record)
    }
  } catch {
    // Never tied.
  }
}

/** Whether this account was tied to a folder outside the app. Its ties are gone afterwards. */
function untie(home: string, appFolder: string): boolean {
  let tied = false
  for (const entry of readdirSync(home, { withFileTypes: true })) {
    if (!entry.isSymbolicLink()) {
      continue
    }
    const link = join(home, entry.name)
    const target = resolve(home, readlinkSync(link))
    if (isInside(appFolder, target) || isInside(settled(appFolder), settled(target))) {
      continue
    }
    if (!tied) {
      // First, so an app closed halfway still knows.
      writeFileSync(join(dirname(home), NOTE), '')
      tied = true
    }
    // The app always linked a folder to the one of the same name. Any other link is the person's.
    if (basename(target).toLowerCase() === entry.name.toLowerCase()) {
      try {
        removeLink(link)
      } catch {
        console.warn('[poe2] a link of an old account could not be removed yet')
      }
    }
  }
  if (tied) {
    untieHistoryFile(home)
  }
  return tied
}

/** The ids of the accounts under `root` (one `<id>/home` each) that must not be used any more. */
export function leaveOldAccounts(root: string, appFolder: string): Set<string> {
  const old = new Set<string>()
  for (const id of existsSync(root) ? readdirSync(root) : []) {
    const home = join(root, id, 'home')
    if (!ACCOUNT_ID.test(id) || !existsSync(home)) {
      continue
    }
    try {
      if (isElsewhere(home) || untie(home, appFolder) || isOldAccount(home)) {
        old.add(id)
      }
    } catch {
      console.warn('[poe2] an account folder could not be looked at')
    }
  }
  return old
}

type Selection = Pick<
  GlobalSettings,
  | 'activeClaudeManagedAccountId'
  | 'activeClaudeManagedAccountIdsByRuntime'
  | 'activeCodexManagedAccountId'
  | 'activeCodexManagedAccountIdsByRuntime'
>
type SelectionStore = {
  getSettings: () => Selection
  updateSettings: (patch: Partial<Selection>) => unknown
}

/** Before anything uses the accounts. The old ones stay listed, and nobody is signed in to them. */
export function stopUsingOldAccounts(store: SelectionStore, appFolder: string): void {
  if (!process.env[OWN_HOUSE_ENV]) {
    // Without a house of the app, the person's folder is where Orca's accounts belong.
    return
  }
  const oldClaude = leaveOldAccounts(join(appFolder, 'claude-profiles'), appFolder)
  const claude = normalizeClaudeRuntimeSelection(store.getSettings()).host
  if (claude && oldClaude.has(claude)) {
    const next = removeClaudeAccountIdFromSelection(
      normalizeClaudeRuntimeSelection(store.getSettings()),
      claude
    )
    store.updateSettings({
      activeClaudeManagedAccountId: null,
      activeClaudeManagedAccountIdsByRuntime: next
    })
  }
  const oldChatgpt = leaveOldAccounts(join(appFolder, 'codex-accounts'), appFolder)
  const chatgpt = normalizeCodexRuntimeSelection(store.getSettings()).host
  if (chatgpt && oldChatgpt.has(chatgpt)) {
    const next = removeCodexAccountIdFromSelection(
      normalizeCodexRuntimeSelection(store.getSettings()),
      chatgpt
    )
    store.updateSettings({
      activeCodexManagedAccountId: null,
      activeCodexManagedAccountIdsByRuntime: next
    })
  }
}
