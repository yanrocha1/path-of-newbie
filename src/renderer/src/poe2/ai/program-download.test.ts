import { describe, expect, it } from 'vitest'
import type {
  ManagedRuntimeInstallState,
  ManagedRuntimeOperation
} from '../../../../shared/agent-launch/installation/managed-runtime-install'
import { AI_GUIDES } from './ai-guide'
import { AIS } from './ai-registry'
import { downloadProblem, programDownload } from './program-download'

function during(operation: Partial<ManagedRuntimeOperation>): ManagedRuntimeInstallState {
  return {
    agent: 'claude',
    revision: 1,
    available: true,
    version: null,
    installedVersion: null,
    installedCurrent: false,
    source: null,
    operation: {
      id: 'one',
      kind: 'install',
      phase: 'downloading',
      downloadedBytes: 0,
      totalBytes: null,
      ...operation
    }
  }
}

describe('programDownload', () => {
  it('counts what arrived, then says it is being checked', () => {
    expect(
      programDownload(during({ downloadedBytes: 40_400_000, totalBytes: 328_441_504 }))
    ).toEqual({ kind: 'running', operationId: 'one', megabytes: { done: 40, total: 328 } })
    expect(programDownload(during({ phase: 'verifying' }))).toMatchObject({ megabytes: null })
    expect(programDownload(during({ phase: 'succeeded' }))).toEqual({ kind: 'done' })
  })

  it('has nothing to say before the person asks for it', () => {
    expect(programDownload(null)).toEqual({ kind: 'idle', problem: null })
  })

  it.each([
    ["Couldn't download Claude. Check your network connection or proxy, then try again."],
    ['net::ERR_INTERNET_DISCONNECTED']
  ])('blames the internet for "%s"', (message) => {
    expect(downloadProblem(message)).toBe('downloadOffline')
  })

  it('tells a full disk, a PC that cannot run it and the rest apart', () => {
    expect(downloadProblem('Claude needs 900 MB of free disk space to install.')).toBe(
      'downloadNoSpace'
    )
    expect(downloadProblem("Claude couldn't start on this host, so it wasn't installed.")).toBe(
      'downloadWontRun'
    )
    expect(downloadProblem('The Claude download did not match its pinned checksum')).toBe(
      'downloadFailed'
    )
  })
})

describe('a program the antivirus or Windows held back', () => {
  it.each([
    [
      "Claude couldn't start on this host, so it wasn't installed. This host may not support it. It exited with signal unknown."
    ],
    ["EPERM: operation not permitted, rename 'C:\\a\\claude.exe'"],
    ["EBUSY: resource busy or locked, open 'C:\\a\\claude.exe'"],
    ["ENOENT: no such file or directory, lstat 'C:\\a\\claude.exe'"]
  ])('is told as blocked: "%s"', (message) => {
    expect(downloadProblem(message)).toBe('downloadBlocked')
  })

  it('is not blamed when the program ran and gave up by itself', () => {
    expect(
      downloadProblem(
        "Claude couldn't start on this host, so it wasn't installed. This host may not support it. It exited with code 1."
      )
    ).toBe('downloadWontRun')
  })
})

describe('AI_GUIDES', () => {
  const OWNERS = {
    opencode: ['opencode.ai'],
    key: ['opencode.ai'],
    chatgpt: ['chatgpt.com', 'learn.chatgpt.com', 'openai.com'],
    claude: ['claude.com', 'code.claude.com', 'claude.ai'],
    gemini: ['antigravity.google']
  }

  it('only links to pages of the company that owns the AI', () => {
    for (const { id } of AIS) {
      const { installPage, plansPage } = AI_GUIDES[id]
      for (const page of [installPage, plansPage]) {
        if (page) {
          expect(new URL(page).protocol).toBe('https:')
          expect(OWNERS[id]).toContain(new URL(page).hostname)
        }
      }
    }
  })
})
