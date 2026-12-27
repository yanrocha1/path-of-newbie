import { expect, it, vi } from 'vitest'

const identity = vi.hoisted(() => ({ tradeValues: true }))
vi.mock('electron', () => ({ app: { isPackaged: true } }))
vi.mock('../../../shared/poe2/app-identity', () => ({ POE2_APP_IDENTITY: identity }))
vi.mock('../engine/pob-engine-paths', () => ({ getPobEngineResourcePaths: vi.fn() }))

// REGRAS.md: `tradeValues` takes all of it out of a version, whatever the person chose.
it('a version without it has nobody who could ask the trade site', async () => {
  const { openTradeValues } = await import('./index')
  const open = () =>
    openTradeValues(
      Object({ getUserDataDir: () => '' }),
      { inExalted: () => null, hasOldRates: () => false, ofPile: () => null },
      () => Object({})
    )
  expect(open()).not.toBeNull()
  identity.tradeValues = false
  expect(open()).toBeNull()
})

it('a version without it neither has nor speaks of the tools of the AI, and one with it has both', async () => {
  const load = async (tradeValues: boolean) => {
    vi.resetModules()
    identity.tradeValues = tradeValues
    const { answerMcpMessage } = await import('../game-files/mcp-answers')
    const { companionChoices, companionInstructions } =
      await import('../../../shared/poe2/companion-choices')
    const list = await answerMcpMessage({ id: 1, method: 'tools/list' }, 'chat')
    return JSON.stringify(list) + companionInstructions(companionChoices({}))
  }
  expect(await load(true)).toMatch(/"name":"find_items_for_sale".*link_to_item makes/s)
  expect(await load(false)).not.toMatch(/find_items_for_sale|link_to_item/)
})
