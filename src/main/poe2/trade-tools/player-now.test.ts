import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { NOT_KNOWN, playerFrom, playerReader } from './player-now'

type Asked = Parameters<typeof playerFrom>
const played = (who: string, build: object = {}) =>
  ({
    who: { is: who },
    saved: {
      build: {
        character: { level: 90 },
        source: { kind: 'file' },
        sets: { trees: [{ nodes: Array.from({ length: 100 }) }] },
        savedFileStats: { stats: { Str: 20, Dex: 60, Int: 190 } },
        ...build
      }
    }
  }) as unknown as Asked[0]
const live = (ai: 'on' | 'off' | 'unasked') =>
  ({ on: true, ai, character: { level: 42 } }) as unknown as Asked[1]
const OF_BUILD = { str: 20, dex: 60, int: 190 }

it('goes by the level of the game only when the AI may hear of it, and never guesses who plays', () => {
  expect(playerFrom(played('build'), live('on'))).toEqual({
    ...OF_BUILD,
    level: 42,
    buildLevel: 90
  })
  for (const ai of ['off', 'unasked'] as const) {
    expect(playerFrom(played('build'), live(ai))).toEqual({
      ...OF_BUILD,
      level: 90,
      buildLevel: 90
    })
  }
  expect(playerFrom(played('which-character'), live('on'))).toEqual(NOT_KNOWN)
})

it('takes no level from a guide, nor from a file left at the first one', () => {
  const guide = { source: { kind: 'planner' }, savedFileStats: { stats: {} } }
  expect(playerFrom(played('build', guide), live('off'))).toEqual(NOT_KNOWN)
  expect(playerFrom(played('build', guide), live('on'))).toEqual({ ...NOT_KNOWN, level: 42 })
  const left = { character: { level: 1 } }
  expect(playerFrom(played('build', left), live('off')).level).toBeNull()
})

it('reads what the person chose in the folder of the AI, and says nothing of an example', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'poe2-player-'))
  const kept = { id: 'first', current: true, characters: [], refused: [] }
  const store = {
    getSaved: async () => played('open').saved,
    listKept: async () => [kept],
    openKept: async () => null
  } as unknown as Parameters<typeof playerReader>[0]
  const read = playerReader(
    store,
    () => live('unasked'),
    () => folder
  )
  try {
    const choose = (choices: object): Promise<void> =>
      writeFile(join(folder, 'app-preferences.json'), JSON.stringify(choices))
    await choose({ character: 'build', build: 'first' })
    expect(await read()).toEqual({ ...OF_BUILD, level: 90, buildLevel: 90 })
    await choose({ character: 'example' })
    expect(await read()).toEqual(NOT_KNOWN)
  } finally {
    await rm(folder, { recursive: true })
  }
})
