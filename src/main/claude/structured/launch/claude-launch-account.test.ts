import { homedir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OWN_HOUSE_ENV } from '@orca/process-host/ai-child-env'
import { CLAUDE_PROFILE_POINTER_ENV } from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import { ORCAD_WSL_HOST_ENV } from '../../../../shared/remote-runtime/serve-supervisor/orcad-server-launch-env'
import {
  followsDesktopClaudeSelection,
  prepareClaudeLaunchAccount,
  withClaudeLaunchAccountPin
} from './claude-launch-account'
import { claudeLaunchResumesTranscript } from './claude-structured-launch-home'

describe('Claude chat resume on a desktop-managed WSL host', () => {
  const savedHome = '/home/wsl/.local/share/orca/claude-profiles/previous/home'
  const managedHome = '/home/wsl/.local/share/orca/claude-profiles/selected/home'
  const systemHome = join(homedir(), '.claude')

  it('uses the desktop selection for both the probe and the restart', async () => {
    const managed = { CLAUDE_CONFIG_DIR: managedHome }
    expect((await prepareClaudeLaunchAccount(undefined, managed, savedHome, true)).home).toBe(
      managedHome
    )

    expect((await prepareClaudeLaunchAccount(undefined, {}, savedHome, true)).home).toBe(systemHome)
    expect(await withClaudeLaunchAccountPin(undefined, {}, savedHome, true)).toEqual({})
    expect((await prepareClaudeLaunchAccount(undefined, {}, savedHome)).home).toBe(savedHome)
  })

  it('keeps the saved account unless a WSL host received the desktop selection', async () => {
    const pointer = { [CLAUDE_PROFILE_POINTER_ENV]: '~/.orca/claude-profile' }
    const wslHost = { [ORCAD_WSL_HOST_ENV]: '1', WSL_DISTRO_NAME: 'Ubuntu' }
    const launchHome = async (...gate: Parameters<typeof followsDesktopClaudeSelection>) =>
      (
        await prepareClaudeLaunchAccount(
          undefined,
          {},
          savedHome,
          await followsDesktopClaudeSelection(...gate)
        )
      ).home

    expect(await launchHome(pointer, wslHost, 'linux')).toBe(systemHome)
    expect(await launchHome(undefined, wslHost, 'linux')).toBe(savedHome)
    expect(await launchHome(pointer, { WSL_DISTRO_NAME: 'Ubuntu' }, 'linux')).toBe(savedHome)
    expect(await launchHome(pointer, wslHost, 'win32')).toBe(savedHome)
  })

  it.each(['last-message', null])(
    'resumes shared history and refuses history available only under the previous account (leaf %s)',
    async (leafUuid) => {
      const input = {
        router: undefined,
        leafUuid,
        providerSessionId: 'existing-chat',
        claudeConfigDir: systemHome,
        recordHome: savedHome,
        followDesktopSelection: true
      }
      await expect(
        claudeLaunchResumesTranscript({
          ...input,
          hasTranscript: async ({ claudeConfigDir }) => claudeConfigDir === systemHome
        })
      ).resolves.toBe(true)
      await expect(
        claudeLaunchResumesTranscript({
          ...input,
          hasTranscript: async ({ claudeConfigDir }) => claudeConfigDir === savedHome
        })
      ).rejects.toThrow('claude transcript is not in the selected account')
    }
  )
})

describe('a chat that began on another account, in the app with a house of its own', () => {
  afterEach(() => vi.unstubAllEnvs())
  const input = {
    router: undefined,
    leafUuid: 'last-message',
    providerSessionId: 'existing-chat',
    claudeConfigDir: 'C:\\app\\new\\home',
    recordHome: 'C:\\person\\.claude',
    followDesktopSelection: true
  }

  it('says so instead of trying a resume that can only fail, and never looks at the other folder', async () => {
    vi.stubEnv(OWN_HOUSE_ENV, 'C:\\app\\ai-home')
    const hasTranscript = vi.fn(async () => false)
    await expect(claudeLaunchResumesTranscript({ ...input, hasTranscript })).rejects.toMatchObject({
      reason: 'historyInOtherAccount'
    })
    expect(hasTranscript).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ claudeConfigDir: input.claudeConfigDir })
    )
  })

  it('goes on when the history is shared or the account is the same', async () => {
    vi.stubEnv(OWN_HOUSE_ENV, 'C:\\app\\ai-home')
    await expect(
      claudeLaunchResumesTranscript({ ...input, hasTranscript: async () => true })
    ).resolves.toBe(true)
    await expect(
      claudeLaunchResumesTranscript({
        ...input,
        recordHome: input.claudeConfigDir,
        hasTranscript: async () => false
      })
    ).resolves.toBe(true)
  })
})
