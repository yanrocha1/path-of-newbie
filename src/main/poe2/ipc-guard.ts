// poe2: main-process deny-by-default IPC guard. Refuses every channel outside the short allowlist
// and validates dangerous parameters (external URLs, companion file paths, settings keys, RPC methods).

import { existsSync, lstatSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { COMPANION_FILES } from '../../shared/poe2/companion-choices'
import { isAllowedExternalHttpUrl } from '../../shared/poe2/external-url'
import {
  isPoe2AllowedIpcHandleChannel,
  isPoe2AllowedIpcOnChannel
} from '../../shared/poe2/ipc-allowlist'
import { isPoe2AllowedRuntimeRpcMethod } from '../../shared/poe2/rpc-allowlist'
import { POE2_FORGET_CHANNELS } from '../../shared/poe2/forget-me'
import { assertAccessParams, settleAccessParams } from './access/access-params'
import { refusedReply } from './access/rule-refusal'
import { assertAllowedManagedRuntimeParams } from './ai/managed-runtime-policy'
import {
  readNothing,
  readPressedPage,
  readWebAnswer,
  WEB_CHANNELS
} from '../../shared/poe2/web/web-ipc'
import { assertOnlyKeptPrints, onlyPrintImage, sentPrintPath } from './print-image-policy'
import { onlyLocalVoice } from './voice-policy'
import { onlyWindowPresence } from './window-presence-policy'
import { isBeyondSmallWindow } from './windows/small-windows'

/** Only files inside `<userData>/floating-workspace` that `fs:readFile`/`fs:writeFile` may touch. */
const POE2_ALLOWED_COMPANION_FS_FILES: ReadonlySet<string> = new Set(COMPANION_FILES)

/** Only UI appearance keys the renderer may persist through `settings:set`. */
const POE2_ALLOWED_SETTINGS_SET_KEYS: ReadonlySet<string> = new Set([
  'theme',
  'uiLanguage',
  'nativeChatAppearance',
  'nativeChatPromptSuggestions'
])

const ONE_ACCOUNT_CHANNELS: ReadonlySet<string> = new Set([
  'claudeAccounts:select',
  'claudeAccounts:reauthenticate',
  'codexAccounts:reauthenticate'
])
const COMPANION_FOLDER_NAME = 'floating-workspace'
const GUARD_INSTALLED = Symbol('poe2-ipc-guard-installed')

export type GuardableIpcMain = {
  handle: (channel: string, listener: (...args: any[]) => unknown) => void
  handleOnce?: (channel: string, listener: (...args: any[]) => unknown) => void
  removeHandler?: (channel: string) => void
  on: (channel: string, listener: (...args: any[]) => void) => unknown
  once?: (channel: string, listener: (...args: any[]) => void) => unknown
  addListener?: (channel: string, listener: (...args: any[]) => void) => unknown
}

export type Poe2IpcGuardStats = {
  readonly blockedHandleChannels: Set<string>
  readonly blockedOnChannels: Set<string>
}

function samePath(a: string, b: string): boolean {
  return process.platform === 'win32'
    ? path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase()
    : path.resolve(a) === path.resolve(b)
}

function assertNotSymlinkIfPresent(targetPath: string): void {
  try {
    if (lstatSync(targetPath).isSymbolicLink()) {
      throw new Error('Blocked by Path of Newbie IPC policy: symlink not allowed')
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return
    }
    throw error
  }
}

/**
 * Only `<userData>/floating-workspace/{app-preferences.json,build-summary.json}` may be touched
 * through `fs:readFile` / `fs:writeFile`. Any other path, traversal, symlink, or remote target throws.
 */
export function resolveAllowedCompanionFilePath(rawPath: unknown, userDataDir: string): string {
  if (typeof rawPath !== 'string' || rawPath.trim().length === 0 || rawPath.includes('\0')) {
    throw new Error('Blocked by Path of Newbie IPC policy: invalid file path')
  }
  const floatingDir = path.resolve(userDataDir, COMPANION_FOLDER_NAME)
  assertNotSymlinkIfPresent(floatingDir)
  const realFloatingDir = existsSync(floatingDir)
    ? path.resolve(realpathSync(floatingDir))
    : floatingDir
  const candidate = path.resolve(rawPath)

  for (const allowedFile of POE2_ALLOWED_COMPANION_FS_FILES) {
    const spelled = path.join(floatingDir, allowedFile)
    const canonical = path.join(realFloatingDir, allowedFile)
    if (samePath(candidate, spelled) || samePath(candidate, canonical)) {
      assertNotSymlinkIfPresent(spelled)
      return spelled
    }
  }
  throw new Error('Blocked by Path of Newbie IPC policy: path outside allowed companion files')
}

function guardCompanionFsArgs(
  channel: 'fs:readFile' | 'fs:writeFile',
  args: unknown[],
  getUserDataDir: () => string
): unknown[] {
  const payload = args[0]
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Blocked by Path of Newbie IPC policy: invalid fs request')
  }
  const rec = payload as Record<string, unknown>
  const print = channel === 'fs:readFile' ? sentPrintPath(rec, getUserDataDir()) : null
  if (print) {
    return [{ filePath: print, access: { kind: 'chat-image' } }]
  }
  if (rec.connectionId != null || rec.access != null || rec.rangePreview != null) {
    throw new Error('Blocked by Path of Newbie IPC policy: remote or privileged fs access blocked')
  }
  const safePath = resolveAllowedCompanionFilePath(rec.filePath, getUserDataDir())
  return [{ ...rec, filePath: safePath }, ...args.slice(1)]
}

function guardSettingsSetArgs(args: unknown[]): unknown[] {
  const payload = args[0]
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Blocked by Path of Newbie IPC policy: invalid settings update')
  }
  const filtered: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (POE2_ALLOWED_SETTINGS_SET_KEYS.has(key)) {
      filtered[key] = value
    }
  }
  return [filtered, ...args.slice(1)]
}

/** They erase, so the window may only ask, never say what. */
const TAKE_NOTHING: ReadonlySet<string> = new Set([
  WEB_CHANNELS.forgetSites,
  ...Object.values(POE2_FORGET_CHANNELS)
])

/** A page of the Browser tab has no way to send, and the second screen and the mini window can only
 *  use their own channels; if any of them ever found another way, nothing here would answer. */
function refuseOthers(event: unknown, channel: string): void {
  const sender = (event as { sender?: { getType?: () => string } } | null)?.sender
  if (sender?.getType?.() === 'webview') {
    throw new Error('Blocked by Path of Newbie IPC policy: web pages have no access')
  }
  if (sender && isBeyondSmallWindow(sender, channel)) {
    throw new Error('Blocked by Path of Newbie IPC policy: not for the small windows')
  }
}

/** Validates and sanitizes renderer-supplied arguments on allowed IPC channels before dispatch. */
export function guardAllowedIpcArgs(
  channel: string,
  args: unknown[],
  getUserDataDir: () => string
): unknown[] {
  if (channel === 'shell:openUrl') {
    if (!isAllowedExternalHttpUrl(args[0])) {
      throw new Error('Blocked by Path of Newbie IPC policy: only http and https URLs are allowed')
    }
    return [args[0].trim()]
  }
  if (channel === 'fs:readFile' || channel === 'fs:writeFile') {
    return guardCompanionFsArgs(channel, args, getUserDataDir)
  }
  if (channel === 'clipboard:saveImageAsTempFile') {
    return [onlyPrintImage(args[0])]
  }
  if (channel.startsWith('speech:')) {
    return onlyLocalVoice(channel, args)
  }
  if (channel === 'app:getFloatingTerminalCwd') {
    // Renderer may never supply an arbitrary folder path to resolve or trust.
    return [{ path: '', requireTrusted: true }]
  }
  if (channel === 'settings:set') {
    return guardSettingsSetArgs(args)
  }
  if (ONE_ACCOUNT_CHANNELS.has(channel)) {
    const id = (args[0] as { accountId?: unknown } | null | undefined)?.accountId
    // Null would go back to the login the person keeps on this PC, which the app never uses.
    if (typeof id !== 'string' || !id) {
      throw new Error('Blocked by Path of Newbie IPC policy: an account id is needed')
    }
    return [{ accountId: id }]
  }
  if (channel === 'claudeAccounts:add' || channel === 'codexAccounts:add') {
    return []
  }
  if (channel === WEB_CHANNELS.answer) {
    return readWebAnswer(args)
  }
  if (channel === WEB_CHANNELS.pressed) {
    return readPressedPage(args)
  }
  if (TAKE_NOTHING.has(channel)) {
    return readNothing(args)
  }
  if (channel === 'runtime:syncWindowGraph') {
    return [onlyWindowPresence(args)]
  }
  if (channel === 'runtime:call' || channel === 'runtime:subscribe') {
    const payload = args[0] as { method?: unknown; params?: unknown } | null | undefined
    if (!payload || typeof payload !== 'object' || !isPoe2AllowedRuntimeRpcMethod(payload.method)) {
      throw new Error(
        `Blocked by Path of Newbie IPC policy: runtime RPC method not allowed (${String(payload?.method)})`
      )
    }
    if (
      payload.method === 'agentSession.rewind' &&
      (payload.params as { restoreFiles?: unknown } | null | undefined)?.restoreFiles != null
    ) {
      throw new Error('Blocked by Path of Newbie IPC policy: a conversation never restores files')
    }
    if (channel === 'runtime:subscribe' && payload.method === 'agentSession.setOption') {
      // Only a call waits for the list of models to be read.
      throw new Error('Blocked by Path of Newbie IPC policy: an option is set by a call')
    }
    assertAccessParams(payload.method, payload.params)
    assertOnlyKeptPrints(payload.params, getUserDataDir())
    if (payload.method.startsWith('managedRuntime.')) {
      assertAllowedManagedRuntimeParams(payload.method, payload.params)
    }
  }
  return args
}

/** The window's requests to the conversations: what our rules refuse is answered, never thrown. */
async function answerRuntimeCall(
  args: unknown[],
  getUserDataDir: () => string,
  run: (safeArgs: unknown[]) => unknown
): Promise<unknown> {
  let safeArgs: unknown[]
  try {
    safeArgs = guardAllowedIpcArgs('runtime:call', args, getUserDataDir)
    const { method, params }: { method: string; params?: unknown } = Object(safeArgs[0])
    await settleAccessParams(method, params)
  } catch (error) {
    console.warn(
      '[poe2] refused a request of the window:',
      error instanceof Error ? error.message : error
    )
    return refusedReply(Object(args[0]).method, error)
  }
  return run(safeArgs)
}

/**
 * Installs the deny-by-default IPC registration guard on `ipcMain`.
 * Must run before any IPC handler registers so disallowed channels are never registered at all.
 */
export function installPoe2IpcGuard(
  ipc: GuardableIpcMain,
  getUserDataDir: () => string
): Poe2IpcGuardStats {
  const host = ipc as GuardableIpcMain & { [GUARD_INSTALLED]?: Poe2IpcGuardStats }
  if (host[GUARD_INSTALLED]) {
    return host[GUARD_INSTALLED]
  }
  const stats: Poe2IpcGuardStats = {
    blockedHandleChannels: new Set(),
    blockedOnChannels: new Set()
  }
  const origHandle = ipc.handle.bind(ipc)
  const origHandleOnce = ipc.handleOnce?.bind(ipc)
  const origRemoveHandler = ipc.removeHandler?.bind(ipc)
  const origOn = ipc.on.bind(ipc)
  const origOnce = ipc.once?.bind(ipc)
  const origAddListener = ipc.addListener?.bind(ipc)

  const wrapHandle =
    (register: (channel: string, listener: (...args: any[]) => unknown) => void) =>
    (channel: string, listener: (...args: any[]) => unknown): void => {
      if (!isPoe2AllowedIpcHandleChannel(channel)) {
        stats.blockedHandleChannels.add(channel)
        origRemoveHandler?.(channel)
        return
      }
      register(channel, (event: unknown, ...args: unknown[]) => {
        refuseOthers(event, channel)
        if (channel === 'runtime:call') {
          return answerRuntimeCall(args, getUserDataDir, (safe) => listener(event, ...safe))
        }
        const safeArgs = guardAllowedIpcArgs(channel, args, getUserDataDir)
        return listener(event, ...safeArgs)
      })
    }

  const wrapOn =
    (register: (channel: string, listener: (...args: any[]) => void) => unknown) =>
    (channel: string, listener: (...args: any[]) => void): unknown => {
      if (!isPoe2AllowedIpcOnChannel(channel)) {
        stats.blockedOnChannels.add(channel)
        return ipc
      }
      return register(channel, (event: unknown, ...args: unknown[]) => {
        refuseOthers(event, channel)
        const safeArgs = guardAllowedIpcArgs(channel, args, getUserDataDir)
        listener(event, ...safeArgs)
      })
    }

  ipc.handle = wrapHandle(origHandle)
  if (origHandleOnce) {
    ipc.handleOnce = wrapHandle(origHandleOnce)
  }
  ipc.on = wrapOn(origOn)
  if (origOnce) {
    ipc.once = wrapOn(origOnce)
  }
  if (origAddListener) {
    ipc.addListener = wrapOn(origAddListener)
  }

  host[GUARD_INSTALLED] = stats
  return stats
}
