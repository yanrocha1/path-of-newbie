import { afterEach, beforeEach, expect, it, vi } from 'vitest'

let files: Record<string, string>
let older: string | null
let whose: string
let over: { is: boolean; from: string | null }
let changed: () => void
const KEY = 'poe2.campaign.v1'

/** The window opened anew. */
async function open() {
  vi.resetModules()
  const campaign = await import('./campaign')
  campaign.watchCampaign()
  await vi.waitFor(() => expect(window.api.poe2Leveling.get).toHaveBeenCalled())
  await new Promise((resolve) => setTimeout(resolve))
  return campaign
}

beforeEach(() => {
  files = {}
  older = null
  whose = 'lich'
  over = { is: false, from: null }
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key)
  })
  vi.stubGlobal('window', {
    api: {
      poe2Leveling: {
        get: vi.fn(async () => ({ over })),
        readCampaign: async () => ({
          answer: files[whose] ?? (whose === 'lich' ? older : null),
          whose,
          isNew: older === null && Object.keys(files).length === 0
        }),
        sayCampaign: async (answer: string, of: string | null) => {
          if (of === null) {
            older ??= answer
          } else if (of === whose) {
            files[of] = answer
          }
          return of === null || of === whose
        },
        onChanged: (callback: () => void) => {
          changed = callback
          return () => {}
        }
      }
    }
  })
})
afterEach(() => vi.unstubAllGlobals())

it('takes to the file what 0.5 left in the window, and then goes by the file', async () => {
  localStorage.setItem(KEY, 'done')
  expect((await open()).useCampaign.getState().answer).toBe('done')
  expect(older).toBe('done')
  // Killed right after another answer, the window comes back with the old one.
  files.lich = 'not-yet'
  expect((await open()).useCampaign.getState().answer).toBe('not-yet')
})

it('keeps the answer in the file at once', async () => {
  const { answerCampaign } = await open()
  answerCampaign('done')
  expect(files).toEqual({ lich: 'done' })
})

it('goes by the game when it ends the campaign, and leaves what the person says after', async () => {
  const { useCampaign, answerCampaign } = await open()
  answerCampaign('not-yet')
  over = { is: true, from: 'game' }
  changed()
  await vi.waitFor(() => expect(useCampaign.getState().answer).toBe('done'))
  answerCampaign('not-yet')
  changed()
  await new Promise((resolve) => setTimeout(resolve, 5))
  expect(useCampaign.getState().answer).toBe('not-yet')
})

it('goes by whoever is on the screens, and ends the campaign of nobody else', async () => {
  const { useCampaign, answerCampaign } = await open()
  answerCampaign('done')
  whose = 'monk'
  changed()
  await vi.waitFor(() => expect(useCampaign.getState().answer).toBeNull())
  answerCampaign('not-yet')
  // The other one, whom the game had already ended it for and who said that it had not.
  files.lich = 'not-yet'
  whose = 'lich'
  over = { is: true, from: 'game' }
  changed()
  await new Promise((resolve) => setTimeout(resolve, 5))
  expect(files).toEqual({ lich: 'not-yet', monk: 'not-yet' })
})

it('keeps nothing of the one before as an answer of who just came', async () => {
  files.lich = 'done'
  const { useCampaign } = await open()
  expect(useCampaign.getState().answer).toBe('done')
  whose = 'monk'
  expect((await open()).useCampaign.getState().answer).toBeNull()
  expect(files).toEqual({ lich: 'done' })
  expect(older).toBeNull()
})

it('still knows after closing that the game ended the campaign', async () => {
  const { useCampaign, answerCampaign } = await open()
  answerCampaign('not-yet')
  over = { is: true, from: 'game' }
  changed()
  await vi.waitFor(() => expect(useCampaign.getState().answer).toBe('done'))
  expect((await open()).useCampaign.getState().answer).toBe('done')
})
