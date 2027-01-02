import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { GAVE_WAY, type DressedBuild, type PatientLoan } from '../engine/pob-engine-loan'
import type { SendToEngine } from '../engine/pob-engine-readings'
import type { OwnForCopied } from '../live/own-copied'
import { improveEngine } from './improve-engine'

const build = {
  character: { level: 90 },
  source: { kind: 'pob' },
  sets: { activeTreeIndex: 0, items: [], skills: [], trees: [] },
  phases: []
} as unknown as Poe2Build
const WAND = 'Item Class: Wands\nRarity: Rare\nRune Branch\nWithered Wand'

/** An invented person, and an engine that says whom it was asked about. */
async function subjectWith(
  service: { readAs?: unknown; borrowShown?: unknown },
  pieces: OwnForCopied['pieces'],
  points: OwnForCopied['points'] = { taken: [7], all: {} as never }
) {
  const own: OwnForCopied = {
    stage: { spec: 1, itemSet: 1, mainSocketGroup: 1 },
    level: 90,
    points,
    pieces
  }
  const engine = improveEngine(
    { plans: {}, getTreeData: async () => null, ...service } as never,
    async () => ({ character: 'one', own, bare: [], point: null }),
    async () => ({}) as never
  )
  return engine.who({ build } as never)
}
const signal = new AbortController().signal

it('a jewel is never measured with the tree of the build in the place of theirs', async () => {
  const asked: boolean[] = []
  const readAs = async ({ key }: DressedBuild<unknown>) => {
    const isTheirs = JSON.parse(key)[1] !== null
    asked.push(isTheirs)
    return isTheirs
      ? { status: 'not-calculated', reason: 'engine-error' }
      : { status: 'calculated', phaseKey: '', values: { status: 'good', wishes: [] } }
  }
  const subject = await subjectWith({ readAs }, [{ slot: 'Jewel 7', text: 'x' } as never])
  // A piece of the body may be: nothing of it is in the tree.
  expect(await subject.wishes('Helmet', null, signal)).toMatchObject({ status: 'calculated' })
  expect(asked).toEqual([true, false])
  expect(await subject.wishes('Jewel 7', null, signal)).toMatchObject({ status: 'not-calculated' })
  expect(asked).toEqual([true, false, true])
})

it('the other weapons give way to a copied item, and go on from what they already know', async () => {
  const sent: string[] = []
  let isCopying = false
  const engine = {
    loadBuild: async () => {},
    selectPhase: async () => {},
    swapItem: async () => ({ data: { stats: null } }),
    fitAttributes: async () => ({}),
    read: (reading: (send: SendToEngine) => unknown) =>
      reading(async (body) => {
        sent.push(body.op)
        // Somebody copies an item while the numbers are worked out.
        isCopying = sent.length === 1
        return body.op === 'pieceWishes' ? { supported: false } : {}
      })
  }
  const ends: string[] = []
  const borrowShown = async (loan: PatientLoan<unknown>) => {
    for (;;) {
      const found = await loan(engine as never, '<xml/>', () => isCopying)
      ends.push(found === GAVE_WAY ? 'gave way' : 'done')
      if (found !== GAVE_WAY) {
        return found
      }
      isCopying = false
    }
  }
  const subject = await subjectWith({ borrowShown }, [{ slot: 'Weapon 1 Swap', text: WAND }], null)
  const other = await subject.otherHands(false, signal)
  expect(ends).toEqual(['gave way', 'done'])
  expect(sent).toEqual(['recalc', 'pieceWishes'])
  expect(other).toMatchObject({ status: 'calculated', values: { isIdle: false } })
})
