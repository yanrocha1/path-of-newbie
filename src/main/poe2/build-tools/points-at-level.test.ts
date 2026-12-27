import { expect, it, vi } from 'vitest'
import type * as TreeChanges from './tree-changes'

vi.mock('./tree-changes', async (original) => ({
  ...(await original<typeof TreeChanges>()),
  pointsNote: ({ character }: { character: { level: number } }) =>
    character.level < 10 ? 'It uses 56 passive points, and level 6 has at most 29.' : null
}))

import { PRETEND_XML } from '../swap/swap-pretend.test-support'
import { pobCode } from '../paths/apart-offers'
import { withWorkshop } from './build-tools-pretend.test-support'

// "Adapta pro meu nível 6": the numbers of a tree nobody has at that level are not the player's.
it('says when the build measured at a level has more points than the level gives', () =>
  withWorkshop(async ({ store, ask }) => {
    await store.importCode(pobCode(PRETEND_XML))
    const changes = [{ kind: 'penalty', value: 0 }]
    const tried = { options: [{ name: 'Act 1', changes }] }
    for (const [tool, fields] of [
      ['see_build', {}],
      ['try_changes', tried]
    ] as const) {
      expect((await ask(tool, { ...fields, level: 6 })).text).toContain('56 passive points')
      expect((await ask(tool, fields)).text).not.toContain('56 passive points')
    }
  }))
