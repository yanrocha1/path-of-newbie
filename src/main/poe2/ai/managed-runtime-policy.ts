// poe2: strict security policy for managed AI CLI downloads (claude, codex, opencode).
// Enforces fixed company HTTPS origins, manual hop-by-hop redirect validation, non-empty final URLs,
// strict renderer parameter validation, and mandatory digest checks.

import type { MainHttpClient } from '../../network/http-client'
import { assertPoe2AllowedAiAgent, POE2_ALLOWED_AI_AGENTS } from './allowed-agents'

const MANAGED_RUNTIME_METHODS = new Set([
  'managedRuntime.subscribe',
  'managedRuntime.install',
  'managedRuntime.cancel'
])

const GITHUB_DOWNLOAD_HOSTS: ReadonlySet<string> = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com'
])

const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308])
const MAX_MANAGED_REDIRECTS = 5

const SHA256_HEX = /^[a-f0-9]{64}$/i
const SHA512_HEX = /^[a-f0-9]{128}$/i

export type ManagedUrlPurpose = 'metadata' | 'download'

/** Validates renderer-supplied params for managedRuntime.{subscribe,install,cancel}. */
export function assertAllowedManagedRuntimeParams(method: string, params: unknown): void {
  if (!MANAGED_RUNTIME_METHODS.has(method)) {
    throw new Error(`Blocked by Path of Newbie IPC policy: method ${method} is not allowed`)
  }
  if (!params || typeof params !== 'object' || Array.isArray(params)) {
    throw new Error('Blocked by Path of Newbie IPC policy: invalid managedRuntime params')
  }
  const rec = params as Record<string, unknown>
  const allowedKeys =
    method === 'managedRuntime.cancel'
      ? new Set(['agent', 'operationId'])
      : new Set(['agent', 'program'])
  for (const key of Object.keys(rec)) {
    if (!allowedKeys.has(key)) {
      throw new Error(
        `Blocked by Path of Newbie IPC policy: unexpected managedRuntime field "${key}"`
      )
    }
  }
  if (typeof rec.agent !== 'string' || !POE2_ALLOWED_AI_AGENTS.has(rec.agent)) {
    throw new Error(
      `Blocked by Path of Newbie IPC policy: AI "${String(rec.agent)}" cannot be installed`
    )
  }
  if (rec.program !== undefined && rec.program !== 'cli') {
    throw new Error('Blocked by Path of Newbie IPC policy: only CLI managed runtime is allowed')
  }
  if (method === 'managedRuntime.cancel') {
    if (
      typeof rec.operationId !== 'string' ||
      rec.operationId.length === 0 ||
      rec.operationId.length > 64
    ) {
      throw new Error('Blocked by Path of Newbie IPC policy: invalid operationId')
    }
  }
}

function parsePlainHttpsUrl(agent: string, rawUrl: unknown, context: string): URL {
  assertPoe2AllowedAiAgent(agent)
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    throw new Error(`Refused managed ${context} for ${agent}: missing or empty URL`)
  }
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error(`Refused managed ${context} for ${agent}: invalid URL`)
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error(`Refused managed ${context} for ${agent}: only plain HTTPS URLs are allowed`)
  }
  return parsed
}

/** Verifies the initial URL for metadata lookups (manifest/release API/checksums) or archive downloads. */
export function assertAllowedManagedRuntimeUrl(
  agent: string,
  rawUrl: unknown,
  purpose: ManagedUrlPurpose = 'download'
): URL {
  const parsed = parsePlainHttpsUrl(agent, rawUrl, purpose)
  if (agent === 'claude') {
    if (
      parsed.hostname !== 'downloads.claude.ai' ||
      !parsed.pathname.startsWith('/claude-code-releases/')
    ) {
      throw new Error(`Refused Claude ${purpose} from untrusted origin: ${parsed.origin}`)
    }
    return parsed
  }
  if (agent === 'codex') {
    const isMeta =
      purpose === 'metadata' &&
      parsed.hostname === 'api.github.com' &&
      parsed.pathname === '/repos/openai/codex/releases/latest'
    const isDownload =
      parsed.hostname === 'github.com' &&
      parsed.pathname.startsWith('/openai/codex/releases/download/')
    if (!isMeta && !isDownload) {
      throw new Error(
        `Refused Codex ${purpose} from untrusted origin: ${parsed.origin}${parsed.pathname}`
      )
    }
    return parsed
  }
  if (agent === 'opencode' || agent === 'opencode2') {
    const isMeta =
      purpose === 'metadata' &&
      parsed.hostname === 'api.github.com' &&
      parsed.pathname === '/repos/anomalyco/opencode/releases/latest'
    const isDownload =
      parsed.hostname === 'github.com' &&
      parsed.pathname.startsWith('/anomalyco/opencode/releases/download/')
    if (!isMeta && !isDownload) {
      throw new Error(
        `Refused OpenCode ${purpose} from untrusted origin: ${parsed.origin}${parsed.pathname}`
      )
    }
    return parsed
  }
  throw new Error(`Refused managed ${purpose} for unsupported agent: ${agent}`)
}

/** Verifies that an archive download URL is HTTPS and belongs to the AI company's official release origin. */
export function assertAllowedManagedRuntimeDownloadUrl(agent: string, rawUrl: string): URL {
  return assertAllowedManagedRuntimeUrl(agent, rawUrl, 'download')
}

/** Verifies every redirect target and final response URL (empty/unknown URLs ALWAYS fail closed). */
export function assertAllowedManagedRuntimeFinalUrl(
  agent: string,
  rawUrl: unknown,
  purpose: ManagedUrlPurpose = 'download'
): URL {
  const parsed = parsePlainHttpsUrl(agent, rawUrl, 'final URL')
  if (agent === 'claude') {
    if (parsed.hostname !== 'downloads.claude.ai') {
      throw new Error(`Refused Claude download redirect to untrusted host: ${parsed.hostname}`)
    }
    return parsed
  }
  if (purpose === 'metadata' && parsed.hostname === 'api.github.com') {
    return parsed
  }
  if (!GITHUB_DOWNLOAD_HOSTS.has(parsed.hostname)) {
    throw new Error(`Refused ${agent} download redirect to untrusted host: ${parsed.hostname}`)
  }
  return parsed
}

/**
 * Fetches an official managed-runtime URL with `redirect: 'manual'`, validating every hop BEFORE
 * following it and refusing any response whose final `response.url` is empty, non-HTTPS, or untrusted.
 */
export async function fetchAllowedManagedRuntimeResponse(input: {
  readonly agent: string
  readonly url: string
  readonly purpose: ManagedUrlPurpose
  readonly fetcher: MainHttpClient['fetch']
  readonly signal?: AbortSignal
  readonly headers?: HeadersInit
  readonly cache?: RequestCache
}): Promise<Response> {
  const { agent, purpose, fetcher, signal, headers, cache } = input
  let currentUrl = assertAllowedManagedRuntimeUrl(agent, input.url, purpose).toString()

  for (let hop = 0; hop <= MAX_MANAGED_REDIRECTS; hop += 1) {
    const response = await fetcher(currentUrl, {
      redirect: 'manual',
      ...(cache ? { cache } : {}),
      ...(headers ? { headers } : {}),
      signal
    })
    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location')
      await response.body?.cancel().catch(() => undefined)
      if (!location || hop === MAX_MANAGED_REDIRECTS) {
        throw new Error(
          `Refused managed ${purpose} for ${agent}: invalid or excessive redirect (${response.status})`
        )
      }
      const nextUrl = new URL(location, currentUrl).toString()
      currentUrl = assertAllowedManagedRuntimeFinalUrl(agent, nextUrl, purpose).toString()
      continue
    }
    // Fail closed if the transport did not report a verified HTTPS final URL on an allowed host.
    try {
      assertAllowedManagedRuntimeFinalUrl(agent, response.url, purpose)
    } catch (error) {
      await response.body?.cancel().catch(() => undefined)
      throw error
    }
    return response
  }
  throw new Error(`Refused managed ${purpose} for ${agent}: too many redirects`)
}

/** Enforces that every downloaded archive carries a mandatory valid hex SHA-256 or SHA-512 checksum. */
export function assertValidArchiveDigest(algorithm: 'sha256' | 'sha512', expected: string): void {
  const pattern = algorithm === 'sha512' ? SHA512_HEX : SHA256_HEX
  if (typeof expected !== 'string' || !pattern.test(expected)) {
    throw new Error(`Refused managed download: missing or invalid ${algorithm} checksum`)
  }
}
