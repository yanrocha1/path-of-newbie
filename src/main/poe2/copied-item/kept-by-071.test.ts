import { cp, mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, expect, it } from 'vitest'
import type { LastValue } from '../../../shared/poe2/copied-item'
import { ownPieces } from '../live/own-pieces'
import { readCopiedItemSaved } from './copied-item-setting'
import { createCopiedList } from './copied-list-desk'
import { createLastValues } from './last-values-desk'

// Written by the code of 0.7.1 itself, for an invented person. Never changed.
const KEPT = path.join(import.meta.dirname, 'kept-by-0.7.1')
let folder = ''
afterEach(() => rm(folder, { recursive: true, force: true }))

const bytes = async (of: string): Promise<Record<string, string>> =>
  Object.fromEntries(
    await Promise.all(
      (await readdir(of)).map(async (name) => [name, await readFile(path.join(of, name), 'utf8')])
    )
  )

it('opens what 0.7.1 kept of copied and worn items, and the list writes nothing of its own', async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-from-071-'))
  await cp(KEPT, folder, { recursive: true })
  const last = createLastValues({
    folder: () => folder,
    asksSite: () => true,
    worthOf: null,
    priceOf: () => null,
    changed: () => {}
  })
  await last.load()
  // Its value also counted who has to be met, so it may be far too low.
  expect(last.state().values).toEqual([])
  const { card } = JSON.parse(await readFile(path.join(folder, 'poe2-last-values.json'), 'utf8'))
    .values[0] as LastValue
  expect(await readCopiedItemSaved(folder)).toEqual({ on: true, knowsGesture: true })
  const own = ownPieces(folder, () => ({ is: 'character', key: 'invented', known: ['invented'] }))
  expect((await own.state()).worn.map(({ slot, name }) => `${slot} ${name}`)).toEqual([
    'Ring 1 Old Band',
    'Ring 2 Dim Loop'
  ])

  const list = createCopiedList({
    stand: async () => ({ key: 'one', owner: 'invented', level: 30, why: null }),
    judge: async () => ({ reading: null }),
    build: async () => null,
    valueOf: () => card,
    isBusy: () => false,
    changed: () => {}
  })
  // Items of another day are not of this session.
  expect(list.state().items).toEqual([])
  list.taken({ ...card, id: 'copy-1', result: null })
  await list.ordered(AbortSignal.timeout(2000))
  // The value is the one already kept: nothing is asked again.
  expect(list.state().items[0]?.worth).toMatchObject({ is: 'range', low: 3 })
  list.restart()
  expect(await bytes(folder)).toEqual(await bytes(KEPT))
})
