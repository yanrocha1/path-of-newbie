import { describe, expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { AheadLack } from '../../../shared/poe2/live'
import { Poe2EngineError } from '../../../shared/poe2/engine'
import type { PobEngineService } from '../engine/pob-engine-service'
import { lookAhead, type Ahead } from './look-ahead'

type Raw = Record<string, unknown>
const step = (from: number, int: number): Raw => ({ from, str: 0, dex: 0, int })
const asks = (change: Raw = {}): Raw => ({
  ok: true,
  plain: true,
  gems: [{ name: 'Spark', from: 1, steps: [step(1, 10), step(31, 62)] }],
  supports: [],
  pieces: [],
  points: [{ id: 7, str: 0, dex: 0, int: 5 }],
  has: { str: 20, dex: 20, int: 48, spirit: 0 },
  spirit: { asked: 0, has: 0, skills: [] },
  rewards: { spirit: 110, anyTaken: false },
  ...change
})

/** Answers as the engine would: the person when they bring their pieces, or else the stage. */
function engine(of: { person?: Raw; stage?: Raw }) {
  const loads: string[] = []
  const readAs = async (dressed: { key: string }, read: (send: unknown) => Promise<unknown>) => {
    const isPerson = dressed.key.includes('Test Ring')
    loads.push(isPerson ? 'person' : 'stage')
    return {
      status: 'calculated',
      values: await read(async () => (isPerson ? of.person : of.stage) ?? asks())
    }
  }
  const service = { readAs, readAside: readAs } as unknown as PobEngineService
  return { ...lookAhead(service), loads }
}

const build = {
  character: { className: 'Witch', ascendancy: null, level: 40 },
  selection: { tree: '1', skills: '1', items: '1' },
  sets: {
    trees: [],
    skills: [],
    items: [{ id: '1', name: '', slots: { 'Ring 1': { name: 'x' } } }]
  },
  source: { kind: 'pob' }
} as unknown as Poe2Build

const RING = 'Rarity: RARE\nTest Ring\nSapphire Ring\nImplicits: 0\n+10 to Intelligence'
const person = (change: Partial<Ahead['own']> = {}): Ahead => ({
  build,
  name: 'a',
  own: {
    stage: { treeId: '1', skillSetId: '1', itemSetId: '1', level: 40 },
    level: 28,
    points: null,
    pieces: [{ slot: 'Ring 1', text: RING }],
    itemSetId: '1',
    lent: false,
    ...change
  } as Ahead['own']
})

describe('lookAhead', () => {
  it('tells the person what the next step of a gem asks, and whose the numbers are', async () => {
    const { ahead } = engine({})
    expect((await ahead(person()))?.next).toMatchObject({
      what: 'int',
      level: 31,
      need: 62,
      has: 48,
      by: { gem: 'Spark' },
      of: 'mine'
    })
    expect((await ahead(person({ lent: true })))?.next?.of).toBe('lent')
  })

  it('finds the next step in the guide, for the gems of the person are only at the level of today', async () => {
    const today = asks({ gems: [{ name: 'Spark', from: 1, steps: [step(1, 10)] }] })
    const stage = asks({
      gems: [
        { name: 'Spark', from: 1, steps: [step(1, 10), step(31, 62)] },
        { name: 'Trinity', from: 36, steps: [step(36, 90)] }
      ]
    })
    const own = person({ rewards: { has: [], left: { int: 5 } } })
    expect((await engine({ person: today, stage }).ahead(own))?.next).toMatchObject({
      level: 31,
      need: 62,
      by: { gem: 'Spark' },
      unsure: false,
      maybe: 5
    })
  })

  it('says nothing when it is solved, nor when no level is known', async () => {
    const solved = asks({ has: { str: 0, dex: 0, int: 62, spirit: 0 } })
    expect((await engine({ person: solved }).ahead(person()))?.next).toBeNull()
    expect((await engine({}).ahead(person({ level: null })))?.next).toBeNull()
  })

  it('never says for sure that Spirit lacks while the campaign may still give it', async () => {
    const skills = [{ name: 'Herald of Ash', from: 14, spirit: 30, gem: true }]
    const short = asks({ spirit: { asked: 30, has: 0, skills } })
    expect((await engine({ person: short }).ahead(person()))?.spirit).toMatchObject({
      asked: 30,
      unsure: true
    })
    // Neither at the end does everybody have them.
    const of = (left: number) => person({ level: 80, rewards: { has: [], left: { spirit: left } } })
    const spiritOf = async (left: number) =>
      (await engine({ person: short }).ahead(of(left)))?.spirit
    expect(await spiritOf(30)).toMatchObject({ unsure: true })
    expect(await spiritOf(10)).toMatchObject({ unsure: false, maybe: 10 })
    expect(await spiritOf(0)).toMatchObject({ unsure: false, off: [{ name: 'Herald of Ash' }] })
    const marked = { ...short, rewards: { spirit: 110, anyTaken: true } }
    expect((await engine({ person: marked }).ahead(person()))?.spirit).toMatchObject({
      unsure: false,
      off: [{ name: 'Herald of Ash', spirit: 30 }]
    })
  })

  it('reads what a stage asks only once', async () => {
    const { ahead, loads } = engine({})
    await ahead(person())
    await ahead(person({ level: 29 }))
    expect(loads).toEqual(['person', 'stage', 'person'])
  })

  it('says that it did not measure all the pieces, and keeps what it did', async () => {
    const lack = { what: 'int', level: 31, need: 62, has: 48 } as AheadLack
    const gives = {
      status: 'calculated',
      values: {
        wishes: [
          { gain: { is: 'mend', what: 'int', missing: 14, left: 0 }, lines: ['+14'], instead: null }
        ]
      }
    }
    const pieces = ['Ring 1', 'Ring 2'].map((slot) => ({ slot, text: RING }))
    const search = async (answers: readonly unknown[]) => {
      const left = [...answers]
      const service = { readAs: async () => left.shift() } as unknown as PobEngineService
      const { where } = lookAhead(service)
      const own = { pieces } as unknown as Partial<Ahead['own']>
      return where(person(own), lack, new AbortController().signal)
    }
    const all = await search([gives, gives])
    expect(all.rows).toHaveLength(2)
    expect(all).not.toHaveProperty('missed')
    for (const reason of ['low-memory', 'engine-error']) {
      const fails = { status: 'not-calculated', reason }
      expect(await search([gives, fails])).toMatchObject({ rows: [{ gives: 14 }], missed: true })
      expect(await search([fails, fails])).toMatchObject({ rows: [], missed: true })
    }
  })

  it('offers to try again only when that may change the answer', async () => {
    const lack = { what: 'int', level: 31, need: 62, has: 48 } as AheadLack
    const search = async (error: Error, by: AheadLack['by'] = null) => {
      const asked: unknown[] = []
      const readAs = async (_dressed: unknown, read: (send: unknown) => Promise<unknown>) => {
        try {
          const values = await read(async ({ params }: { params: { slot: string } }) => {
            asked.push(params.slot)
            throw error
          })
          return { status: 'calculated', values }
        } catch {
          return { status: 'not-calculated', reason: 'engine-error' }
        }
      }
      const { where } = lookAhead({ readAs } as unknown as PobEngineService)
      const pieces = ['Gloves', 'Ring 1'].map((slot) => ({ slot, text: RING }))
      const own = { pieces } as unknown as Partial<Ahead['own']>
      const found = await where(person(own), { ...lack, by }, new AbortController().signal)
      return { asked, found }
    }
    const refused = await search(new Poe2EngineError('ENGINE_ERROR', 'the piece was not read'))
    // One the engine refuses says nothing of the others.
    expect(refused.asked).toEqual(['Gloves', 'Ring 1'])
    expect(refused.found).toEqual({ of: { ...lack, by: null }, rows: [] })
    for (const error of [
      new Poe2EngineError('WORKER_CRASHED', 'gone'),
      new Poe2EngineError('ENGINE_ERROR', 'not enough memory')
    ]) {
      expect((await search(error)).found).toMatchObject({ rows: [], missed: true })
    }
    // Gloves cannot give what the person needs to put them on.
    const forGloves = await search(new Poe2EngineError('ENGINE_ERROR', 'no'), { slot: 'Gloves' })
    expect(forGloves.asked).toEqual(['Ring 1'])
  })
})
