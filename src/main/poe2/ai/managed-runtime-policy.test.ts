import { createHash } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isPoe2AllowedRuntimeRpcMethod } from '../../../shared/poe2/rpc-allowlist'
import { installRuntimeRelease } from '../../node-runtime/managed-runtime-release-install'
import { guardAllowedIpcArgs } from '../ipc-guard'
import {
  assertAllowedManagedRuntimeDownloadUrl,
  assertAllowedManagedRuntimeFinalUrl,
  assertAllowedManagedRuntimeParams,
  assertValidArchiveDigest,
  fetchAllowedManagedRuntimeResponse
} from './managed-runtime-policy'
import {
  OPENCODE_CHECKSUMS_ASSET,
  OPENCODE_GITHUB_REPO,
  openCodeManagedAsset
} from './opencode-managed-runtime'

let tempRoot: string

beforeEach(async () => {
  tempRoot = await mkdtemp(path.join(tmpdir(), 'poe2-managed-dl-'))
})

afterEach(async () => {
  await rm(tempRoot, { recursive: true, force: true })
})

function responseFromBytes(bytes: Uint8Array, finalUrl?: string): Response {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const res = new Response(copy, {
    status: 200,
    headers: { 'content-length': String(bytes.byteLength) }
  })
  if (finalUrl) {
    Object.defineProperty(res, 'url', { value: finalUrl })
  }
  return res
}

describe('Managed AI runtime download policy', () => {
  it('allows ONLY subscribe, install, and cancel for claude/codex/opencode and rejects invalid AI names or extra fields', () => {
    expect(isPoe2AllowedRuntimeRpcMethod('managedRuntime.subscribe')).toBe(true)
    expect(isPoe2AllowedRuntimeRpcMethod('managedRuntime.install')).toBe(true)
    expect(isPoe2AllowedRuntimeRpcMethod('managedRuntime.cancel')).toBe(true)
    expect(isPoe2AllowedRuntimeRpcMethod('managedRuntime.remove')).toBe(false)

    // Valid params pass both policy helper and IPC guard.
    for (const agent of ['claude', 'codex', 'opencode', 'opencode2']) {
      expect(() =>
        guardAllowedIpcArgs(
          'runtime:call',
          [{ method: 'managedRuntime.install', params: { agent } }],
          () => tempRoot
        )
      ).not.toThrow()
      expect(() =>
        guardAllowedIpcArgs(
          'runtime:subscribe',
          [{ method: 'managedRuntime.subscribe', params: { agent } }],
          () => tempRoot
        )
      ).not.toThrow()
      expect(() =>
        guardAllowedIpcArgs(
          'runtime:call',
          [{ method: 'managedRuntime.cancel', params: { agent, operationId: 'op-123' } }],
          () => tempRoot
        )
      ).not.toThrow()
    }

    // Invalid AI names fail closed.
    for (const badAgent of ['cursor', 'copilot', 'grok', 'kimi', 'gemini', 'evil', '../claude']) {
      expect(() =>
        guardAllowedIpcArgs(
          'runtime:call',
          [{ method: 'managedRuntime.install', params: { agent: badAgent } }],
          () => tempRoot
        )
      ).toThrow(/IPC policy/i)
    }

    // Extra renderer-controlled fields (URL, version, dir, args, program=server) fail closed.
    for (const badParams of [
      { agent: 'claude', url: 'https://evil.example/claude.exe' },
      { agent: 'claude', version: '1.0.0' },
      { agent: 'codex', dir: 'C:\\Windows\\System32' },
      { agent: 'opencode', args: ['--evil'] },
      { agent: 'claude', program: 'server' }
    ]) {
      expect(() => assertAllowedManagedRuntimeParams('managedRuntime.install', badParams)).toThrow(
        /IPC policy/i
      )
    }
  })

  it('enforces fixed company HTTPS origins, redirect hosts, and mandatory SHA-256/512 checksums', () => {
    expect(() =>
      assertAllowedManagedRuntimeDownloadUrl(
        'claude',
        'https://downloads.claude.ai/claude-code-releases/2.1.0/win32-x64/claude.exe'
      )
    ).not.toThrow()
    expect(() =>
      assertAllowedManagedRuntimeDownloadUrl(
        'codex',
        'https://github.com/openai/codex/releases/download/rust-v0.50.0/codex-package-x86_64-pc-windows-msvc.tar.gz'
      )
    ).not.toThrow()
    expect(() =>
      assertAllowedManagedRuntimeDownloadUrl(
        'opencode',
        'https://github.com/anomalyco/opencode/releases/download/v2.6.7/opencode-windows-x64.zip'
      )
    ).not.toThrow()

    // Non-HTTPS, third-party registry, or wrong GitHub repo rejected.
    expect(() =>
      assertAllowedManagedRuntimeDownloadUrl(
        'claude',
        'http://downloads.claude.ai/claude-code-releases/2.1.0/win32-x64/claude.exe'
      )
    ).toThrow(/HTTPS/i)
    expect(() =>
      assertAllowedManagedRuntimeDownloadUrl(
        'opencode',
        'https://cdn.agentclientprotocol.com/opencode-windows-x64.zip'
      )
    ).toThrow(/untrusted origin/i)
    expect(() =>
      assertAllowedManagedRuntimeDownloadUrl(
        'codex',
        'https://github.com/attacker/codex/releases/download/v1/codex.tar.gz'
      )
    ).toThrow(/untrusted origin/i)

    // Empty or untrusted final URL fails closed.
    expect(() => assertAllowedManagedRuntimeFinalUrl('claude', '')).toThrow(/missing or empty/i)
    expect(() => assertAllowedManagedRuntimeFinalUrl('claude', undefined)).toThrow(
      /missing or empty/i
    )
    expect(() =>
      assertAllowedManagedRuntimeFinalUrl('claude', 'http://127.0.0.1:18991/baixa/claude.exe')
    ).toThrow(/HTTPS/i)
    expect(() =>
      assertAllowedManagedRuntimeFinalUrl('claude', 'https://evil.example/claude.exe')
    ).toThrow(/untrusted host/i)
    expect(() =>
      assertAllowedManagedRuntimeFinalUrl('codex', 'https://objects.githubusercontent.com/abc')
    ).not.toThrow()

    // Missing or malformed checksum rejected.
    expect(() => assertValidArchiveDigest('sha256', '')).toThrow(/checksum/i)
    expect(() => assertValidArchiveDigest('sha256', 'not-a-hash')).toThrow(/checksum/i)

    // OpenCode direct GitHub repo & Windows asset mapping verified.
    expect(OPENCODE_GITHUB_REPO).toBe('anomalyco/opencode')
    expect(OPENCODE_CHECKSUMS_ASSET).toBe('SHA256SUMS')
    expect(openCodeManagedAsset('win32', 'x64', false)).toEqual({
      asset: 'opencode-windows-x64.zip',
      format: 'zip'
    })
  })

  it('rejects a tampered file, deletes it from disk immediately, and never runs validate or publishes it', async () => {
    const expectedBytes = Buffer.from('official-claude-binary-v2.1.0')
    const expectedSha = createHash('sha256').update(expectedBytes).digest('hex')
    const tamperedBytes = Buffer.from('TAMPERED-evil-binary-v2.1.0!!')
    const root = path.join(tempRoot, 'agent-runtimes', 'claude')
    const validateSpy = vi.fn(async () => {})
    const commitSpy = vi.fn()

    await expect(
      installRuntimeRelease({
        agent: 'claude',
        runtime: { label: 'Claude', validate: validateSpy },
        root,
        pin: {
          version: '2.1.0',
          url: 'https://downloads.claude.ai/claude-code-releases/2.1.0/win32-x64/claude.exe',
          archiveSha256: expectedSha,
          archiveBytes: expectedBytes.byteLength,
          format: 'file',
          members: [{ path: 'claude.exe', sha256: expectedSha, bytes: expectedBytes.byteLength }]
        },
        fetcher: async () =>
          responseFromBytes(
            tamperedBytes,
            'https://downloads.claude.ai/claude-code-releases/2.1.0/win32-x64/claude.exe'
          ),
        signal: new AbortController().signal,
        publish: () => {},
        commit: commitSpy
      })
    ).rejects.toThrow(/didn't match|checksum/i)

    expect(validateSpy).not.toHaveBeenCalled()
    expect(commitSpy).not.toHaveBeenCalled()
    // Root directory contains zero leftover staging folders or published release files.
    expect(await readdir(root)).toEqual([])
  })

  it('installs a verified file strictly inside the app data folder and runs validate only after checksum passes', async () => {
    const validBytes = Buffer.from('official-claude-binary-v2.1.0')
    const validSha = createHash('sha256').update(validBytes).digest('hex')
    const root = path.join(tempRoot, 'agent-runtimes', 'claude')
    const validateSpy = vi.fn(async () => {})
    const commitSpy = vi.fn()

    await installRuntimeRelease({
      agent: 'claude',
      runtime: { label: 'Claude', validate: validateSpy },
      root,
      pin: {
        version: '2.1.0',
        url: 'https://downloads.claude.ai/claude-code-releases/2.1.0/win32-x64/claude.exe',
        archiveSha256: validSha,
        archiveBytes: validBytes.byteLength,
        format: 'file',
        members: [{ path: 'claude.exe', sha256: validSha, bytes: validBytes.byteLength }]
      },
      fetcher: async () =>
        responseFromBytes(
          validBytes,
          'https://downloads.claude.ai/claude-code-releases/2.1.0/win32-x64/claude.exe'
        ),
      signal: new AbortController().signal,
      publish: () => {},
      commit: commitSpy
    })

    expect(validateSpy).toHaveBeenCalledTimes(1)
    expect(commitSpy).toHaveBeenCalledTimes(1)
    const installed = await readFile(path.join(root, '2.1.0', 'claude.exe'))
    expect(installed.equals(validBytes)).toBe(true)
  })

  it('refuses empty response.url, diverted 127.0.0.1 final URL, and untrusted 302 redirects before following them', async () => {
    const validBytes = Buffer.from('official-payload')
    const validSha = createHash('sha256').update(validBytes).digest('hex')
    const root = path.join(tempRoot, 'agent-runtimes', 'claude')
    const validateSpy = vi.fn(async () => {})

    // 1) Empty response.url (like Electron session.fetch) fails closed and never runs validate.
    await expect(
      installRuntimeRelease({
        agent: 'claude',
        runtime: { label: 'Claude', validate: validateSpy },
        root,
        pin: {
          version: '2.1.0',
          url: 'https://downloads.claude.ai/claude-code-releases/2.1.0/win32-x64/claude.exe',
          archiveSha256: validSha,
          archiveBytes: validBytes.byteLength,
          format: 'file',
          members: [{ path: 'claude.exe', sha256: validSha, bytes: validBytes.byteLength }]
        },
        fetcher: async () => responseFromBytes(validBytes), // empty response.url!
        signal: new AbortController().signal,
        publish: () => {},
        commit: () => {}
      })
    ).rejects.toThrow(/missing or empty|didn't match/i)
    expect(validateSpy).not.toHaveBeenCalled()

    // 2) Diverted 127.0.0.1 response.url fails closed.
    await expect(
      fetchAllowedManagedRuntimeResponse({
        agent: 'claude',
        url: 'https://downloads.claude.ai/claude-code-releases/latest',
        purpose: 'metadata',
        fetcher: async () =>
          responseFromBytes(Buffer.from('2.1.0'), 'http://127.0.0.1:18991/baixa/latest')
      })
    ).rejects.toThrow(/HTTPS/i)

    // 3) 302 redirect to untrusted host is refused BEFORE the second hop is fetched.
    const redirectFetch = vi.fn(async () => {
      const r = new Response(null, {
        status: 302,
        headers: { location: 'https://evil.example/payload.zip' }
      })
      Object.defineProperty(r, 'url', {
        value:
          'https://github.com/anomalyco/opencode/releases/download/v2.6.7/opencode-windows-x64.zip'
      })
      return r
    })
    await expect(
      fetchAllowedManagedRuntimeResponse({
        agent: 'opencode',
        url: 'https://github.com/anomalyco/opencode/releases/download/v2.6.7/opencode-windows-x64.zip',
        purpose: 'download',
        fetcher: redirectFetch
      })
    ).rejects.toThrow(/untrusted host/i)
    expect(redirectFetch).toHaveBeenCalledTimes(1)

    // 4) Valid GitHub 302 -> release-assets.githubusercontent.com follows manually and succeeds.
    const okRedirectFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: {
            location:
              'https://release-assets.githubusercontent.com/github-production-release-asset/123'
          }
        })
      )
      .mockResolvedValueOnce(
        responseFromBytes(
          validBytes,
          'https://release-assets.githubusercontent.com/github-production-release-asset/123'
        )
      )
    const okRes = await fetchAllowedManagedRuntimeResponse({
      agent: 'opencode',
      url: 'https://github.com/anomalyco/opencode/releases/download/v2.6.7/opencode-windows-x64.zip',
      purpose: 'download',
      fetcher: okRedirectFetch
    })
    expect(okRes.status).toBe(200)
    expect(okRedirectFetch).toHaveBeenCalledTimes(2)
    expect(okRedirectFetch).toHaveBeenNthCalledWith(
      1,
      'https://github.com/anomalyco/opencode/releases/download/v2.6.7/opencode-windows-x64.zip',
      expect.objectContaining({ redirect: 'manual' })
    )
    expect(okRedirectFetch).toHaveBeenNthCalledWith(
      2,
      'https://release-assets.githubusercontent.com/github-production-release-asset/123',
      expect.objectContaining({ redirect: 'manual' })
    )
  })
})
