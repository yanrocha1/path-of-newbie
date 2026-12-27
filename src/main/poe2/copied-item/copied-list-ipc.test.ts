import { expect, it, vi } from 'vitest'
import { NO_VALUES } from '../../../shared/poe2/copied-item'
import type { LiveForCopied } from '../live/live-for-copied'
import { askCopiedOrder } from './copied-list-door'
import { registerCopiedList } from './copied-list-ipc'

// This proves the side with the list on; `copied-list-off.test.ts` proves the version without it.
vi.mock('../../../shared/poe2/copied-item/copied-list-on', () => ({ COPIED_LIST_ON: true }))
vi.mock('electron', () => ({ ipcMain: { handle: () => {} } }))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: () => true,
  sendToTrustedUIRenderer: () => {}
}))

it('tells the AI nothing when the person takes back their leave while the items are measured', async () => {
  let may = true
  const live = {
    stand: async () => {
      may = false
      return { key: 'bow', owner: 'ana', level: 30, why: null }
    },
    judge: async () => ({ of: null, build: null }),
    onStanding: () => {},
    mayTellAi: () => may
  } satisfies LiveForCopied['list']
  registerCopiedList({
    live,
    store: { getCurrent: async () => null },
    card: () => null,
    lastValues: () => NO_VALUES,
    ready: async () => {}
  })
  expect(await askCopiedOrder(AbortSignal.timeout(1000))).toBe('not-allowed')
})
