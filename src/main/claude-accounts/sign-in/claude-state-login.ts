import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { z } from 'zod'
import { isDefinitiveAbsence } from '../../../shared/errors/definitive-filesystem-absence'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import { parseJsonWithoutByteOrderMark } from '../../../shared/text/byte-order-mark'
import type { ClaudeFolderLogin } from './claude-account-folder'

const WINDOWS_READ_RETRY_DELAYS_MS = [25, 50] as const

const text = lazyZodSchema(() =>
  z
    .string()
    .transform((value) => value.trim() || null)
    .nullish()
    .catch(null)
)
const oauthAccount = lazyZodSchema(() =>
  z.object({
    emailAddress: text,
    organizationUuid: text,
    organizationName: text
  })
)

export type StateObjectReadResult =
  | { kind: 'parsed'; value: Record<string, unknown> | null }
  | { kind: 'absent' }
  | { kind: 'io-error' }

function isRetryableWindowsReadError(error: unknown, platform: NodeJS.Platform): boolean {
  return (
    platform === 'win32' &&
    error instanceof Error &&
    'code' in error &&
    (error.code === 'EBUSY' || error.code === 'EPERM' || error.code === 'EACCES')
  )
}

async function readFileWithWindowsLockRetry(
  stateFile: string,
  platform: NodeJS.Platform
): Promise<string> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await readFile(stateFile, 'utf8')
    } catch (error) {
      const waitMs = WINDOWS_READ_RETRY_DELAYS_MS[attempt]
      if (waitMs === undefined || !isRetryableWindowsReadError(error, platform)) {
        throw error
      }
      await delay(waitMs)
    }
  }
}

export async function readClaudeStateObjectAsync(
  stateFile: string,
  platform: NodeJS.Platform = process.platform
): Promise<StateObjectReadResult> {
  let raw: string
  try {
    raw = await readFileWithWindowsLockRetry(stateFile, platform)
  } catch (error) {
    return isDefinitiveAbsence(error) ? { kind: 'absent' } : { kind: 'io-error' }
  }
  try {
    const state: unknown = parseJsonWithoutByteOrderMark(raw)
    if (state && typeof state === 'object' && !Array.isArray(state)) {
      return { kind: 'parsed', value: Object.fromEntries(Object.entries(state)) }
    }
  } catch {
    // Valid I/O read of malformed or empty bytes is deterministic for this stat signature.
  }
  return { kind: 'parsed', value: null }
}

export function claudeStateLogin(state: Record<string, unknown>): ClaudeFolderLogin | null {
  const parsed = oauthAccount.safeParse(state.oauthAccount)
  const email = parsed.success ? parsed.data.emailAddress : null
  return parsed.success && email
    ? {
        email,
        organizationUuid: parsed.data.organizationUuid ?? null,
        organizationName: parsed.data.organizationName ?? null
      }
    : null
}
