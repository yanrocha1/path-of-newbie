import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { aboutItem, headOfItem, type ListedCopy } from '../../../shared/poe2/copied-item'
import type { Poe2PieceAnswer } from '../../../shared/poe2/engine'
import type { OwnSlot } from '../../../shared/poe2/live'
import { createCopiedList, MOST_COPIES, type StandingNow } from './copied-list-desk'
import type { JudgedCopy } from './copied-result'

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => void vi.restoreAllMocks())

type Kind = 'Rings' | 'Two Hand Maces' | 'Boots' | 'Waystones'
const textOf = (name: string, kind: Kind = 'Rings', more = '+55 to maximum Life'): string =>
  `Item Class: ${kind}\nRarity: Rare\n${name}\nInvented Base\n--------\n${more}`

type Place = readonly [slot: OwnSlot, answer: Poe2PieceAnswer, damage: number, toughness?: number]
type Known = { places: readonly Place[]; asks?: number }

const KEPT: JudgedCopy['kept'] = [
  { slot: 'Ring 1', name: 'My Loop', kind: 'ring' },
  { slot: 'Ring 2', name: 'My Band', kind: 'ring' },
  { slot: 'Weapon 1', name: 'My Mace', kind: 'mace' },
  { slot: 'Weapon 2', name: 'My Shield', kind: 'shield' }
]
/** As the engine answers it: the best place first. */
function judgedOf({ places, asks = 1 }: Known, level = 30): JudgedCopy {
  const all = places.map(([slot, answer, damage, toughness = 0]) => ({
    slot,
    answer,
    out: `Mine in ${slot}`,
    otherSetSkill: null,
    otherSetGroup: null,
    unsure: false,
    runes: [],
    anoint: null,
    change: { gain: { damage, toughness }, worse: [], better: [], lacks: null }
  }))
  return {
    kept: KEPT,
    level,
    reading: {
      status: 'calculated',
      phaseKey: '',
      values: {
        judged: {
          answer: places[0]![1],
          reason: null,
          facts: { level: asks, characterLevel: level, mods: [], category: null, unique: false },
          unread: [],
          minion: false,
          places: all,
          withRunes: null
        },
        numbers: null,
        also: null
      }
    } as unknown as JudgedCopy['reading']
  }
}

/** The person, and an engine that knows what each item does in each build. */
function deskWith(engine: Record<string, (key: string) => Known | JudgedCopy>) {
  let stand: StandingNow = { key: 'bow', owner: 'ana', level: 30, why: null }
  const asked: string[] = []
  let atOnce = 0
  let most = 0
  /** Set, each measuring waits for it. */
  let gate: Promise<void> | null = null
  const list = createCopiedList({
    stand: async () => stand,
    judge: async (text, signal) => {
      const { key, owner, level } = stand
      const name = headOfItem(text).name ?? ''
      asked.push(`${name} ${key}`)
      most = Math.max(most, (atOnce += 1))
      await (gate ?? new Promise((done) => setTimeout(done)))
      atOnce -= 1
      if (signal.aborted) {
        return { reading: { status: 'not-calculated', reason: 'cancelled' } }
      }
      const known = engine[name]!(key ?? '')
      const judged = 'places' in known ? judgedOf(known, level ?? undefined) : known
      return { ...judged, standing: { key, owner, level } }
    },
    build: async () => null,
    valueOf: () => null,
    isBusy: () => false,
    changed: () => {}
  })
  const settled = () => new Promise((done) => setTimeout(done, 60))
  let ids = 0
  return {
    list,
    asked,
    settled,
    most: () => most,
    hold: () => {
      let open = (): void => {}
      gate = new Promise((done) => (open = done))
      return () => {
        gate = null
        open()
      }
    },
    copy: (text: string): string => {
      const id = `copy-${(ids += 1)}`
      const { about } = aboutItem(text, text) ?? {}
      list.taken({
        id,
        head: headOfItem(text),
        text,
        missed: [],
        result: null,
        ...(about && { about })
      })
      return id
    },
    be: (next: Partial<StandingNow>) => {
      stand = { ...stand, ...next }
      list.standingChanged()
    },
    names: () => list.state().items.map(said)
  }
}
const said = ({ rank, head, group, place }: ListedCopy): string =>
  `${rank ?? '-'} ${head.name} ${group}${place ? ` ${place.slot}` : ''}`

const only =
  (...places: Place[]) =>
  (): Known => ({ places })

it('puts very different items in order, with two rings and a weapon for both hands', async () => {
  const { list, copy, settled, names } = deskWith({
    Small: only(['Ring 1', 'better', 0.03]),
    Second: only(['Ring 2', 'better', 0.12], ['Ring 1', 'not-better', -0.1]),
    Maul: only(['Weapon 1', 'trade-off', 0.9, -0.3]),
    Boots: only(['Boots', 'not-better', -0.05]),
    Huge: only(['Ring 1', 'better', 0.4, 0.2])
  })
  copy(textOf('Small'))
  copy(textOf('Maul', 'Two Hand Maces'))
  copy(textOf('Second'))
  copy(textOf('Huge'))
  list.watch(true)
  await settled()
  expect(names()).toEqual([
    '1 Huge gives Ring 1',
    '2 Second gives Ring 2',
    '3 Small gives Ring 1',
    '4 Maul takes Weapon 1'
  ])
})

it('never says better of a place the person said nothing of', async () => {
  const { list, copy, settled, names } = deskWith({
    // The engine compared it with an empty place: it says nothing of the person.
    Walkers: () => ({ kept: KEPT, reading: null }),
    Fine: only(['Ring 1', 'better', 0.03])
  })
  copy(textOf('Fine'))
  copy(textOf('Walkers', 'Boots'))
  list.watch(true)
  await settled()
  expect(names()).toEqual(['1 Fine gives Ring 1', '- Walkers cannot-tell Boots'])
  expect(list.state().items[1]?.result).toMatchObject({ answer: 'alone', alone: { slot: 'Boots' } })
})

it('leaves last, without a place, one not identified, and after the others one above the level', async () => {
  const { list, copy, settled, names } = deskWith({
    Hidden: () => ({ kept: KEPT, reading: null }),
    Someday: () => ({ places: [['Ring 1', 'better-later', 2]], asks: 60 }),
    Weak: only(['Ring 1', 'not-better', -0.4]),
    Now: only(['Ring 1', 'better', 0.02])
  })
  copy(textOf('Hidden', 'Rings', 'Unidentified'))
  copy(textOf('Weak'))
  copy(textOf('Someday'))
  copy(textOf('Now'))
  list.watch(true)
  await settled()
  expect(names()).toEqual([
    '1 Now gives Ring 1',
    '2 Someday later Ring 1',
    '3 Weak nothing Ring 1',
    '- Hidden cannot-tell'
  ])
  expect(list.state().items.at(-1)?.result?.why).toBe('unidentified')
})

it('keeps the same item once, and gives two as good the same place', async () => {
  const { list, copy, settled, asked, names } = deskWith({
    One: only(['Ring 1', 'better', 0.2]),
    Twin: only(['Ring 2', 'better', 0.2])
  })
  copy(textOf('One'))
  copy(textOf('Twin'))
  list.watch(true)
  await settled()
  const again = copy(textOf('One'))
  await settled()
  expect(names().map((one) => one.slice(0, 1))).toEqual(['1', '1'])
  expect(list.state().items.map(({ id }) => id)).toContain(again)
  expect(asked).toHaveLength(2)
})

it('measures thirty one at a time, only while somebody looks, and each once', async () => {
  const names = Array.from({ length: 30 }, (_, at) => `Item${at}`)
  const desk = deskWith(
    Object.fromEntries(names.map((name, at) => [name, only(['Ring 1', 'better', 0.05 * (at + 1)])]))
  )
  names.forEach((name) => desk.copy(textOf(name)))
  await desk.settled()
  expect(desk.asked).toHaveLength(0)
  expect(desk.list.state().waiting).toBe(30)

  const open = desk.hold()
  desk.list.watch(true)
  await desk.settled()
  desk.list.watch(false)
  open()
  await desk.settled()
  // The one under way was let go, and no other began.
  expect(desk.asked).toHaveLength(1)

  desk.list.watch(true)
  await vi.waitFor(() => expect(desk.list.state().waiting).toBe(0))
  expect(desk.most()).toBe(1)
  expect(desk.asked).toHaveLength(31)
  expect(desk.names()[0]).toBe('1 Item29 gives Ring 1')
  expect(desk.list.state().items.map(({ rank }) => rank)).toEqual(names.map((_, at) => at + 1))

  desk.list.watch(false)
  desk.list.watch(true)
  await desk.settled()
  expect(desk.asked).toHaveLength(31)
})

it('orders again when the build changes half way, never with the numbers of the other', async () => {
  const forBuild = (bow: number, staff: number) => (key: string) =>
    ({ places: [['Ring 1', 'better', key === 'bow' ? bow : staff]] }) satisfies Known
  const { list, copy, settled, names, be, hold, asked } = deskWith({
    Arrow: forBuild(0.5, 0.02),
    Spell: forBuild(0.02, 0.5)
  })
  copy(textOf('Arrow'))
  copy(textOf('Spell'))
  const open = hold()
  list.watch(true)
  await settled()
  be({ key: 'staff' })
  await settled()
  expect(list.state().waiting).toBe(2)
  open()
  await settled()
  expect(names()).toEqual(['1 Spell gives Ring 1', '2 Arrow gives Ring 1'])

  be({ key: 'bow' })
  await settled()
  expect(names()).toEqual(['1 Arrow gives Ring 1', '2 Spell gives Ring 1'])
  const before = asked.length
  be({ key: 'staff' })
  await settled()
  expect(names()[0]).toBe('1 Spell gives Ring 1')
  expect(asked).toHaveLength(before)
})

it('keeps the items of each character apart', async () => {
  const { list, copy, settled, names, be } = deskWith({
    Hers: only(['Ring 1', 'better', 0.2]),
    Other: only(['Ring 1', 'better', 0.1])
  })
  be({ owner: null })
  copy(textOf('Hers'))
  await settled()
  // The game tells who it was all along.
  be({ owner: 'ana' })
  await settled()
  be({ owner: 'bia', key: 'mace' })
  await settled()
  copy(textOf('Other'))
  list.watch(true)
  await settled()
  expect(names()).toEqual(['1 Other gives Ring 1'])
  list.restart()
  expect(names()).toEqual([])
  be({ owner: 'ana', key: 'bow' })
  await settled()
  expect(names()).toEqual(['1 Hers gives Ring 1'])
})

it('takes what the card measured, leaves out what nobody wears, and forgets the oldest', async () => {
  const { list, copy, settled, names, asked } = deskWith({
    Known: only(['Ring 1', 'better', 0.2])
  })
  copy(textOf('Map', 'Waystones'))
  expect(names()).toEqual([])
  for (let at = 0; at <= MOST_COPIES; at += 1) {
    copy(textOf(`Old${at}`))
  }
  expect(list.state().items).toHaveLength(MOST_COPIES)
  await settled()
  list.restart()
  const id = copy(textOf('Known'))
  const judged = judgedOf({ places: [['Ring 1', 'better', 0.2]] })
  const { resultOfCopy } = await import('./result-of-copy')
  const text = textOf('Known')
  const found = resultOfCopy(
    judged,
    { text, head: headOfItem(text), missed: [] },
    { build: null, shownPhase: null }
  )
  list.measured(id, found, { key: 'bow', owner: 'ana', level: 30 })
  list.watch(true)
  await settled()
  expect(names()).toEqual(['1 Known gives Ring 1'])
  expect(asked).toEqual([])
  list.drop(id)
  expect(names()).toEqual([])
})

it('tells what failed apart, and tries it again only when the person comes back', async () => {
  let fails = true
  const { list, copy, settled, names, asked } = deskWith({
    Odd: () => {
      if (fails) {
        throw new Error('the engine fell')
      }
      return { places: [['Ring 1', 'better', 0.2]] }
    }
  })
  copy(textOf('Odd'))
  list.watch(true)
  await settled()
  expect(names()).toEqual(['- Odd cannot-tell'])
  expect(asked).toHaveLength(1)
  fails = false
  list.watch(false)
  list.watch(true)
  await settled()
  expect(names()).toEqual(['1 Odd gives Ring 1'])
})

it('answers the AI with what there was time for', async () => {
  const { list, copy, settled, hold } = deskWith({
    One: only(['Ring 1', 'better', 0.2])
  })
  copy(textOf('One'))
  await settled()
  const open = hold()
  const late = await list.ordered(AbortSignal.timeout(30))
  expect(late.waiting).toBe(1)
  open()
  await settled()
  expect(await list.ordered(AbortSignal.timeout(1000))).toMatchObject({
    waiting: 0,
    items: [{ rank: 1 }]
  })
})

it('measures again what a build saved meanwhile left without an answer', async () => {
  let isSaved = true
  const { list, copy, settled, names } = deskWith({
    Loop: () => {
      if (isSaved) {
        isSaved = false
        return { reading: { status: 'not-calculated', reason: 'build-changed' } }
      }
      return { places: [['Ring 1', 'better', 0.2]] }
    }
  })
  copy(textOf('Loop'))
  list.watch(true)
  await settled()
  expect(names()).toEqual(['1 Loop gives Ring 1'])
})

it('keeps once what was copied again while the app did not know who was in play', async () => {
  const { list, copy, settled, names, be } = deskWith({ Loop: only(['Ring 1', 'better', 0.2]) })
  copy(textOf('Loop'))
  await settled()
  be({ owner: null, key: null, why: 'which-character' })
  await settled()
  const again = copy(textOf('Loop'))
  be({ owner: 'ana', key: 'bow', why: null })
  await settled()
  expect(list.state().items.map(({ id }) => id)).toEqual([again])
  list.drop(again)
  expect(names()).toEqual([])
})

it('is of both characters when the second one copies it before the game tells of the change', async () => {
  const { list, copy, settled, names, be } = deskWith({ Loop: only(['Ring 1', 'better', 0.2]) })
  const text = textOf('Loop')
  copy(text)
  list.watch(true)
  await settled()
  list.watch(false)
  const id = copy(text)
  const { resultOfCopy } = await import('./result-of-copy')
  const found = resultOfCopy(
    judgedOf({ places: [['Ring 1', 'better', 0.4]] }),
    { text, head: headOfItem(text), missed: [] },
    { build: null, shownPhase: null }
  )
  list.measured(id, found, { key: 'mace', owner: 'bia', level: 20 })
  be({ owner: 'bia', key: 'mace', level: 20 })
  await settled()
  expect(names()).toEqual(['1 Loop gives Ring 1'])
  expect(list.state().items[0]?.id).toBe(id)
  be({ owner: 'ana', key: 'bow', level: 30 })
  await settled()
  expect(names()).toEqual(['1 Loop gives Ring 1'])
  expect(list.state().items[0]?.id).not.toBe(id)
})

it('leaves no item stuck when the build changes while it is measured, and then changes back', async () => {
  const stands: ((next: StandingNow) => void)[] = []
  const at = (key: string): StandingNow => ({ key, owner: 'ana', level: 30, why: null })
  let isSlow = false
  let real = at('bow')
  const list = createCopiedList({
    stand: () =>
      isSlow ? new Promise((answer) => stands.push(answer)) : Promise.resolve({ ...real }),
    judge: async () => ({
      ...judgedOf({ places: [['Ring 1', 'better', 0.2]] }),
      standing: { ...real }
    }),
    build: async () => null,
    valueOf: () => null,
    isBusy: () => false,
    changed: () => {}
  })
  const settled = () => new Promise((done) => setTimeout(done, 20))
  await list.ordered(AbortSignal.timeout(1000))
  isSlow = true
  real = at('mace')
  const text = textOf('Loop')
  list.taken({ id: 'one', head: headOfItem(text), text, missed: [], result: null })
  list.watch(true)
  // It was measured for the mace while the app still thought of the bow, and looks again.
  stands.at(-1)!(at('bow'))
  await settled()
  real = at('bow')
  list.standingChanged()
  isSlow = false
  for (const answer of stands) {
    answer(at('bow'))
  }
  await settled()
  expect(list.state().items.map(said)).toEqual(['1 Loop gives Ring 1'])
})
