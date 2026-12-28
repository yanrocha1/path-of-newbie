import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CharacterShots, OwnNumbers, WornPiece } from '../../../shared/poe2/live'
import { characterShots } from './character-shots'
import { lastNumbersBook } from './last-numbers'
import { shotBook, type ShotOf } from './shot-book'

const mocks = vi.hoisted(() => ({ handlers: new Map<string, unknown>() }))
vi.mock('electron', () => ({
  ipcMain: { handle: (channel: string, handler: unknown) => mocks.handlers.set(channel, handler) }
}))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRendererMainFrame: ({ app }: { app: boolean }) => app
}))

const FILE = 'poe2-character-shots.json'
const ring = (text: string): WornPiece[] => [{ slot: 'Ring 1', text }]
const of = (change: Partial<ShotOf> = {}): ShotOf => ({
  level: 20,
  build: 'a',
  stage: '1',
  pieces: ring('one'),
  points: [1],
  ...change
})
const life = (value: number) =>
  ({ numbers: { life: value }, damageOf: 'player', pieces: 1 }) as const

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-shots-'))
})
afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

const told = async (character: string): Promise<unknown[]> =>
  (await shotBook(folder).of(character)).map(({ why, level, numbers }) => [
    why,
    level,
    numbers.life
  ])

it('keeps how each character was before each change, apart from the others', async () => {
  const book = shotBook(folder)
  await book.add('Ana', of(), life(100))
  await book.add('Ana', of({ points: [1, 2] }), life(110))
  await book.add('Ana', of({ level: 21, points: [1, 2] }), life(120))
  await book.add('Ana', of({ level: 21, pieces: ring('two') }), life(150))
  await book.add('Ana', of({ level: 21, pieces: ring('two'), stage: '2' }), life(160))
  await book.add('Bia', of(), life(7))
  // A new point is still the same moment: the last one is how they are now.
  expect(await told('Ana')).toEqual([
    ['first', 20, 110],
    ['level', 21, 120],
    ['piece', 21, 150],
    ['stage', 21, 160]
  ])
  expect(await told('Bia')).toEqual([['first', 20, 7]])
  // Neither who they are nor what they wear is in the file.
  expect(await readFile(path.join(folder, FILE), 'utf8')).not.toMatch(/Ana|Bia|"two"/)
})

it('makes again a damage kept without its skill, and only once', async () => {
  const book = shotBook(folder)
  const hit = { ...life(100), numbers: { life: 100, damage: 0 } }
  await book.add('Ana', of(), hit)
  expect(await book.has('Ana', of())).toBe(false)
  const comet = { ...hit, numbers: { life: 100, damage: 92 }, damageSkill: 'Comet' }
  await book.add('Ana', of(), comet)
  const again = shotBook(folder)
  expect(await again.has('Ana', of())).toBe(true)
  expect(await again.of('Ana')).toMatchObject([{ numbers: { damage: 92 }, damageSkill: 'Comet' }])
})

it('forgets the shot of a piece that was taken back', async () => {
  const book = shotBook(folder)
  await book.add('Ana', of(), life(100))
  await book.add('Ana', of({ pieces: ring('two') }), life(50))
  await book.add('Ana', of(), life(100))
  expect(await told('Ana')).toEqual([['first', 20, 100]])
})

it('begins again on a spoiled file, and takes nothing it does not know', async () => {
  await writeFile(path.join(folder, FILE), '{"version":1,"characters":{"x":[{"at":"now"}]')
  expect(await told('Ana')).toEqual([])
  await shotBook(folder).add('Ana', of(), life(100))
  expect(await told('Ana')).toEqual([['first', 20, 100]])
})

function follow(numbers: () => Promise<OwnNumbers>) {
  const now = { level: 20, key: 'Ana', on: true, source: 'game-log' }
  const shots = characterShots({
    folder,
    desk: {
      who: () => ({ is: 'character', key: now.key, known: ['Ana', 'Bia'] }),
      own: () => ({ level: now.level, taken: [1], className: null, points: {} as never }),
      state: () =>
        ({
          on: now.on,
          character: { source: now.source },
          characters: [{ id: 'Ana' }, { id: 'Bia' }]
        }) as never
    },
    played: async () =>
      ({
        kept: { id: 'a' },
        saved: {
          build: {
            character: { level: 20 },
            selection: {},
            sets: { trees: [], skills: [], items: [] },
            source: { kind: 'pob' }
          }
        }
      }) as never,
    pieces: async () => ring('one'),
    numbers,
    last: lastNumbersBook(folder),
    wait: 1
  })
  const read = async (): Promise<readonly CharacterShots[]> =>
    (mocks.handlers.get('poe2Live:shots') as (event: unknown) => Promise<never>)({ app: true })
  return { now, shots, read }
}
const measured = (value: number): OwnNumbers =>
  ({
    status: 'calculated',
    stats: {
      resources: { life: value, energyShield: 0, mana: null },
      resistances: { fire: {}, cold: {}, lightning: {}, chaos: {} },
      offence: {}
    },
    ownPieces: 1
  }) as never

it('never keeps the numbers of one character as those of another', async () => {
  const { now, shots, read } = follow(async () => {
    // The game showed the other one while the first was being measured.
    now.key = 'Bia'
    return measured(500)
  })
  shots.look()
  await vi.waitFor(async () => expect((await read())[1]?.shots).toHaveLength(1))
  expect((await read())[0]).toEqual({ character: 'Ana', shots: [] })
})

it('tells when the points were those of the build and not the person’s', async () => {
  const { now, shots, read } = follow(async () => measured(500))
  now.source = 'build-file'
  shots.look()
  await vi.waitFor(async () =>
    expect((await read())[0]?.shots).toMatchObject([{ level: 20, pointsOfBuild: true }])
  )
})

it('keeps nothing once the game is no longer followed, and measures the same person once', async () => {
  const numbers = vi.fn(async () => measured(500))
  const { shots, read } = follow(numbers)
  shots.look()
  await vi.waitFor(async () => expect((await read())[0]?.shots).toHaveLength(1))
  shots.look()
  await new Promise((done) => setTimeout(done, 60))
  expect(numbers).toHaveBeenCalledTimes(1)
  await shots.forget()
  expect((await read())[0]?.shots).toEqual([])
  await expect(readFile(path.join(folder, FILE))).rejects.toThrow('ENOENT')
})

it('does not call another build a new stage', async () => {
  const book = shotBook(folder)
  await book.add('Ana', of({ build: 'a', stage: '1' }), life(100))
  await book.add('Ana', of({ build: 'b', stage: '1' }), life(90))
  await book.add('Ana', of({ build: 'b', stage: '2' }), life(120))
  expect((await told('Ana')).map((one) => (one as unknown[])[0])).toEqual([
    'first',
    'build',
    'stage'
  ])
})
