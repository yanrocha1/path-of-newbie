import { afterEach, describe, expect, it, vi } from 'vitest'
import { OrcaRuntimeService } from '../runtime/orca-runtime'
import { guardAllowedIpcArgs } from './ipc-guard'
import type { WindowPresence } from './window-presence-policy'
import { isPoe2AllowedIpcHandleChannel } from '../../shared/poe2/ipc-allowlist'
import { POE2_ALLOWED_PRELOAD_API } from '../../shared/poe2/preload-allowlist'

const PRESENCE = {
  rendererGeneration: 'renderer:5b0c7f5e-0000-4000-8000-000000000000',
  tabs: [],
  leaves: [],
  mobileSessionTabs: []
}

function send(...args: unknown[]): unknown[] {
  return guardAllowedIpcArgs('runtime:syncWindowGraph', args, () => 'C:/nowhere')
}

describe('the window telling main that it is here', () => {
  afterEach(() => void vi.useRealTimers())

  it('is allowed, and its sibling that reports terminals is not', () => {
    expect(isPoe2AllowedIpcHandleChannel('runtime:syncWindowGraph')).toBe(true)
    expect(POE2_ALLOWED_PRELOAD_API.runtime).toContain('syncWindowGraph')
    expect(isPoe2AllowedIpcHandleChannel('runtime:syncAgentStatus')).toBe(false)
    expect(POE2_ALLOWED_PRELOAD_API.runtime).not.toContain('syncAgentStatus')
  })

  it('is what makes main list the conversations', async () => {
    const runtime = new OrcaRuntimeService()
    runtime.attachWindow(1)
    const listed = vi.fn()
    const list = runtime.listAllMobileSessionTabsInventory().then(listed)
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(listed).not.toHaveBeenCalled()

    await runtime.syncWindowGraph(1, send(PRESENCE)[0] as WindowPresence)
    await list
    expect(listed).toHaveBeenCalledWith(expect.objectContaining({ snapshots: [] }))
  })

  it.each([
    ['a terminal tab', { ...PRESENCE, tabs: [{ tabId: 't', worktreeId: 'C:/x' }] }],
    ['a terminal pane', { ...PRESENCE, leaves: [{ tabId: 't', ptyId: 'p' }] }],
    ['a conversation of its own', { ...PRESENCE, mobileSessionTabs: [{ worktree: 'C:/x' }] }],
    ['mounted panes', { ...PRESENCE, mountedLeaves: [] }],
    ['a project catalog', { ...PRESENCE, projectSectionCatalog: {} }],
    ['a workspace view', { ...PRESENCE, viewByWorkspace: { 'C:/x': {} } }],
    ['a command', { ...PRESENCE, command: 'calc.exe' }],
    ['a list that is not one', { ...PRESENCE, tabs: { length: 0 } }],
    ['a missing list', { ...PRESENCE, leaves: undefined }],
    ['no window id', { ...PRESENCE, rendererGeneration: undefined }],
    ['a path as window id', { ...PRESENCE, rendererGeneration: 'C:\\x' }],
    ['nothing', undefined],
    ['a list', [PRESENCE]]
  ])('is refused with %s', (_what, graph) => {
    expect(() => send(graph)).toThrow(/Blocked by Path of Newbie IPC policy/)
  })

  it('is refused with a second argument', () => {
    expect(() => send(PRESENCE, { includeAgentSenders: true })).toThrow(/Blocked by/)
  })
})
