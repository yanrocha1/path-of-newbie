import { expect, it } from 'vitest'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { supportGemReader } from './support-gems'

it('knows which supports end freezing, shocking and igniting, by the game’s own stat', async () => {
  const gems = await supportGemReader(getPobEngineResourcePaths().pobRoot)()
  expect(gems.size).toBeGreaterThan(300)
  const stoppers = [...gems.values()].flatMap((gem) => (gem.stopsAilments ? [gem.name] : []))
  expect(stoppers.toSorted()).toEqual(['Elemental Confluence', 'Elemental Focus'])
})
