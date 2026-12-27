import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, it } from 'vitest'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { gemKey, gemsIn } from './planner-game-data'

/** What each gem looks like, by its name, is in `gem-look.test.ts`. */
it('knows every gem by the id of today and by the older ones a build file may still use', async () => {
  const lua = await readFile(
    path.join(getPobEngineResourcePaths().pobRoot, 'src/Data/Gems.lua'),
    'utf8'
  )
  const listed = [
    ...lua.matchAll(
      /^\t\["([^"\n]+)"\] = \{\r?\n\t\tname = "([^"\n]+)"[\s\S]*?^\t\tgameId = "([^"\n]+)"/gm
    )
  ].map(([, older = '', name = '', gameId = '']) => ({ older, name, gameId }))
  expect(listed).toHaveLength(1249)
  const gems = gemsIn(lua)
  const nameOf = (id: string): string | undefined => gems.get(gemKey(id))?.name
  // Some older ids were of several gems at once: as in the engine's own list, the last one counts.
  const lastOf = new Map(listed.map(({ older, name }) => [gemKey(older), name]))
  const today = new Map(listed.map(({ gameId, name }) => [gemKey(gameId), name]))
  for (const { older, name, gameId } of listed) {
    expect(nameOf(gameId)).toBe(name)
    expect(nameOf(gameId.replace('/Gems/', '/Gem/').toLowerCase())).toBe(name)
    // Three older ids are now the present one of another gem, which wins.
    expect(nameOf(older)).toBe(today.get(gemKey(older)) ?? lastOf.get(gemKey(older)))
  }
})
