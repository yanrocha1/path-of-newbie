import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isUncounted } from '../../../shared/poe2/build/campaign-rewards'
import type { SwapAnswer, SwapRequest, SwapSuggestion } from '../../../shared/poe2/swap'
import { Poe2BuildStore } from '../build/build-store'
import { SwapDesk } from './swap-desk'
import type { SwapEngine } from './swap-engine'
import {
  PRETEND_SUPPORTS,
  PRETEND_TREE,
  PRETEND_XML,
  pretendEngine,
  type PretendEngine
} from './swap-pretend.test-support'

const RING =
  'Item Class: Rings\r\nRarity: Rare\r\nNew Loop\r\nSapphire Ring\r\n--------\r\n+55 to maximum Life'
const STAFF = 'Rarity: Rare\nNew Stick\nWithered Wand\nStaff & "co" <b>'
const SUPPORT: SwapSuggestion = {
  kind: 'support',
  skill: 'contagion',
  remove: 'Swift Affliction I',
  add: 'magnified area ii'
}

let folder: string
let store: Poe2BuildStore
let engine: PretendEngine
let desk: SwapDesk

function open(change?: Partial<PretendEngine>): void {
  store = new Poe2BuildStore({ userDataDir: folder })
  engine = pretendEngine(change)
  desk = new SwapDesk({
    store,
    engine,
    readSupports: async () => PRETEND_SUPPORTS,
    readTree: async () => PRETEND_TREE
  })
}

const request = (suggestion: SwapSuggestion, more: Partial<SwapRequest> = {}): SwapRequest => ({
  id: 'local:chat/answer-1',
  suggestion,
  itemText: null,
  attribute: null,
  calculate: true,
  ...more
})
const { id } = request(SUPPORT)
const ring = request({ kind: 'item', slot: 'ring1' }, { itemText: RING })
/** As the app would find it when it opens again. */
const onDisk = async (): Promise<string> =>
  (await new Poe2BuildStore({ userDataDir: folder }).getCurrentXml()) ?? ''
const cardOf = (answer: SwapAnswer) => {
  if (!('card' in answer)) {
    throw new Error(`refused: ${answer.reason}`)
  }
  return answer.card
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-swap-'))
  open()
  await store.importText(PRETEND_XML, 'mine.xml')
})
afterEach(() => rm(folder, { recursive: true, force: true }))

describe('a swap accepted and undone', () => {
  it.each([
    ['a support', request(SUPPORT)],
    [
      'one more support',
      request({ kind: 'support', skill: 'Contagion', add: 'Magnified Area II' })
    ],
    ['a support that only leaves', request({ ...SUPPORT, add: undefined })],
    ['an item', ring],
    [
      'an item that empties the other hand',
      request({ kind: 'item', slot: 'weapon' }, { itemText: STAFF })
    ],
    [
      'a point for another, with attributes',
      request({ kind: 'point', add: 'new power', remove: ['Old Branch'] }, { attribute: 'str' })
    ],
    [
      'points with another attribute',
      request({ kind: 'point', add: 'New Power' }, { attribute: 'int' })
    ],
    ['a point that only leaves', request({ kind: 'point', remove: ['Old Leaf'] })]
  ])('saves %s only as it was measured, and gives back the exact file', async (_name, swap) => {
    const checked = await desk.check(swap)
    const card = cardOf(checked)
    expect(checked.status).toBe('ready')
    expect(await onDisk()).toBe(PRETEND_XML)
    expect(await desk.accept(id)).toMatchObject({
      status: 'accepted',
      card,
      undo: 'ready'
    })
    const saved = await onDisk()
    expect(saved).not.toBe(PRETEND_XML)
    // The rest of the file stays as it was written, and its old numbers go.
    expect(saved).toContain('<!-- <Items activeItemSet="9"> kept as it is -->')
    expect(saved).toContain('<Notes>As &lt;they&gt; wrote it</Notes>')
    expect(saved).toContain(`label='nodes="1" itemId="2"'`)
    expect(saved).not.toContain('stat="Mana"')
    expect((await store.getCurrent())?.savedFileStats.stats.Life).toBe(card.after.life)
    expect(await desk.undo(id)).toMatchObject({ status: 'undone', card })
    expect(await onDisk()).toBe(PRETEND_XML)
    expect((await store.getCurrent())?.source).toMatchObject({ fileName: 'mine.xml' })
  })

  it('writes the item beside the others and leaves the old one in the file', async () => {
    await desk.check(ring)
    await desk.accept(id)
    const build = await store.getCurrent()
    expect(build?.sets.items[0]?.slots['Ring 1']).toMatchObject({ id: '8', name: 'New Loop' })
    expect(await onDisk()).toContain('Old Loop')
  })

  it.each([
    ['Requires: Level 65, 77 Str', 65],
    ['Requires: 77 Str, Level 65 (unmet)', 65],
    ['Requires Level 65', 65],
    ['Requirements:\nLevel: 65\nStr: 77', 65],
    ['LevelReq: 65', 65],
    ['Requires: 77 Str', null],
    ['Item Level: 65', null]
  ])('tells the level asked by "%s" and the one of the character', async (header, asks) => {
    const itemText = RING.replace('--------', `--------\n${header}\n--------`)
    const card = cardOf(await desk.check({ ...ring, itemText }))
    expect(card.level).toEqual({ asks, has: 42 })
    expect(card.in[0]?.lines).toEqual(['+55 to maximum Life'])
  })

  it('says nothing of the level of a support, which nobody knows, and names the build of a card', async () => {
    const checked = await desk.check(request(SUPPORT))
    expect(cardOf(checked).level).toBeNull()
    const accepted = await desk.accept(id)
    expect(await desk.check(request(SUPPORT))).toMatchObject({
      status: 'accepted',
      build: 'build' in accepted && accepted.build
    })
    expect(accepted).not.toMatchObject({ build: 'build' in checked && checked.build })
  })

  it.each([
    ['none', PRETEND_XML, true],
    ['one', PRETEND_XML.replace('nodes="1,2,3,4,5"', 'nodes="1,2,3,4,5,7753"'), false]
  ])(
    'keeps in the card whether the file marks %s of the rewards of Spirit',
    async (_n, xml, maybe) => {
      const { measure } = pretendEngine()
      open({
        measure: async (...asked) => {
          const measured = await measure(...asked)
          if ('reason' in measured) {
            return measured
          }
          const { stats } = measured.after
          const resources = { ...stats.resources, spiritUnreserved: -12 }
          return { ...measured, after: { ...measured.after, stats: { ...stats, resources } } }
        }
      })
      await store.importText(xml, 'mine.xml')
      const card = cardOf(await desk.check(ring))
      expect(card.lacks.spirit).toBe(12)
      expect(card.rewardsUncounted).toContain('str')
      expect(isUncounted(card.rewardsUncounted ?? false, 'spirit')).toBe(maybe)
    }
  )

  it('names all that leaves and enters', async () => {
    const staff = await desk.check(request({ kind: 'item', slot: 'weapon' }, { itemText: STAFF }))
    expect(cardOf(staff).out.map(({ name }) => name)).toEqual(['Old Focus'])
    const point = await desk.check(
      request({ kind: 'point', add: 'New Power', remove: ['Old Branch'] })
    )
    expect(cardOf(point)).toMatchObject({
      out: [{ name: 'Old Branch' }, { name: 'Mana' }, { name: 'Old Leaf' }],
      in: [{ name: 'Attribute' }, { name: 'Attribute' }, { name: 'New Power' }],
      points: { spent: 3, back: 3, attributes: 2, attribute: null, node: 8 }
    })
  })

  it('tells what gets worse, with the numbers of the attribute chosen', async () => {
    expect(cardOf(await desk.check(request(SUPPORT))).worse).toEqual([
      { what: 'duration', minion: false, skill: 'Contagion', before: 1, after: 0.8 }
    ])
    const way = { kind: 'point', add: 'New Power' } as const
    expect(cardOf(await desk.check(request(way, { attribute: 'str' }))).worse).toEqual([])
    expect(cardOf(await desk.check(request(way, { attribute: 'int' }))).worse).toMatchObject([
      { what: 'moveSpeed', skill: null, before: 1.3 }
    ])
  })

  it('warns only when the main skill itself plays in another way, and not of what is too small', async () => {
    const feelWith = async (group: number, speed: number) => {
      const measure: SwapEngine['measure'] = async (...asked) => {
        const measured = await pretendEngine().measure(...asked)
        if ('reason' in measured) {
          return measured
        }
        const at = (side: typeof measured.before, now: number): typeof side => ({
          ...side,
          stats: {
            ...side.stats,
            phase: { ...side.stats.phase, mainSocketGroup: group },
            offence: { ...side.stats.offence, speed: now }
          }
        })
        return { ...measured, before: at(measured.before, 2), after: at(measured.after, speed) }
      }
      const one = new SwapDesk({
        store,
        engine: pretendEngine({ measure }),
        readSupports: async () => PRETEND_SUPPORTS,
        readTree: async () => PRETEND_TREE
      })
      return cardOf(await one.check(request(SUPPORT))).feel
    }
    expect(await feelWith(1, 1.8)).toEqual([
      { sign: 'speed', by: expect.closeTo(-0.1, 6) },
      { sign: 'duration', by: expect.closeTo(-0.2, 6) }
    ])
    expect(await feelWith(1, 1.99)).toMatchObject([{ sign: 'duration' }])
    expect(await feelWith(2, 1.8)).toEqual([])
  })

  it('waits for the attribute, and measures the one chosen', async () => {
    const way = { kind: 'point', add: 'New Power' } as const
    await desk.check(request(way))
    expect(await desk.accept(id)).toEqual({ status: 'refused', reason: 'attribute-missing' })
    const strong = cardOf(await desk.check(request(way, { attribute: 'str' })))
    const clever = cardOf(await desk.check(request(way, { attribute: 'int' })))
    expect(strong.after).toMatchObject({ life: 1040, shield: 0 })
    expect(clever.after).toMatchObject({ life: 1020, shield: 14 })
    await desk.accept(id)
    expect((await store.getCurrent())?.sets.trees[1]?.attributeOverrides).toEqual({
      str: [2],
      dex: [],
      int: [6, 7]
    })
  })

  it('says it when a swap is too old to undo', async () => {
    const loops = Array.from({ length: 21 }, (_, at) =>
      request(ring.suggestion, { id: `chat/${at}`, itemText: RING.replace('55', String(60 + at)) })
    )
    for (const loop of loops) {
      await desk.check(loop)
      expect(await desk.accept(loop.id)).toMatchObject({ status: 'accepted' })
    }
    open()
    const oldest = loops[0]!
    expect(await desk.check(oldest)).toMatchObject({ status: 'accepted', undo: 'too-old' })
    for (const loop of loops.slice(1).toReversed()) {
      expect(await desk.undo(loop.id)).toMatchObject({ status: 'undone' })
    }
    expect(await desk.undo(oldest.id)).toEqual({ status: 'refused', reason: 'too-old' })
  })

  it('still knows it after the app opens again, and undoes only the newest', async () => {
    const next = request({ kind: 'point', remove: ['Old Leaf'] }, { id: 'local:chat/answer-2' })
    await desk.check(ring)
    await desk.accept(id)
    const first = await onDisk()
    await desk.check(next)
    await desk.accept(next.id)
    open()
    expect(await desk.check({ ...ring, calculate: false })).toMatchObject({
      status: 'accepted',
      undo: 'newer-first'
    })
    expect(await desk.undo(id)).toEqual({ status: 'refused', reason: 'changed-since' })
    expect(await desk.undo(next.id)).toMatchObject({ status: 'undone' })
    expect(await onDisk()).toBe(first)
    expect(await desk.undo(id)).toMatchObject({ status: 'undone' })
    expect(await onDisk()).toBe(PRETEND_XML)
  })
})

describe('what is never saved', () => {
  const nothingSaved = async (answer: SwapAnswer, reason: string, xml = PRETEND_XML) => {
    expect(answer).toEqual({ status: 'refused', reason })
    expect(await onDisk()).toBe(xml)
  }

  it('a card of a build that changed since', async () => {
    const other = PRETEND_XML.replace('level="42"', 'level="43"')
    await desk.check(ring)
    await store.importText(other, 'other.xml')
    await nothingSaved(await desk.accept(id), 'stale', other)
  })

  it('a card when the build changes while the engine reads again', async () => {
    const other = PRETEND_XML.replace('level="42"', 'level="43"')
    await desk.check(ring)
    const { read } = pretendEngine()
    open({
      read: async (...asked) => {
        await store.importText(other, 'other.xml')
        return read(...asked)
      }
    })
    await desk.check(ring)
    await nothingSaved(await desk.accept(id), 'stale', other)
    expect(await readdir(folder)).not.toContain('poe2-build-swaps.json')
  })

  it('a build that does not read like the card, even in a number the card does not show', async () => {
    const { read } = pretendEngine()
    open({
      read: async (...asked) => {
        const again = await read(...asked)
        if ('reason' in again) {
          return again
        }
        const { stats } = again
        return {
          ...again,
          stats: { ...stats, phase: { ...stats.phase, allocatedNodeCount: 1 } }
        }
      }
    })
    await desk.check(ring)
    await nothingSaved(await desk.accept(id), 'numbers-differ')
  })

  it('a card nobody calculated, or one the engine could not read again', async () => {
    await nothingSaved(await desk.accept('local:chat/other'), 'stale')
    open({ read: async () => ({ reason: 'timeout' }) })
    await desk.check(ring)
    await nothingSaved(await desk.accept(id), 'timeout')
  })

  it('an earlier build that was changed after the swap', async () => {
    const other = PRETEND_XML.replace('level="42"', 'level="43"')
    await desk.check(ring)
    await desk.accept(id)
    await store.importText(other, 'other.xml')
    await nothingSaved(await desk.undo(id), 'changed-since', other)
  })

  it('a swap whose way back could not be kept', async () => {
    await desk.check(ring)
    await rm(path.join(folder, 'poe2-build-swaps.json'), { force: true })
    // A folder in the file's place fails in every system.
    await writeFile(path.join(folder, 'keep'), '')
    const { mkdir } = await import('node:fs/promises')
    await mkdir(path.join(folder, 'poe2-build-swaps.json', 'full'), { recursive: true })
    await nothingSaved(await desk.accept(id), 'not-saved')
  })

  it('leaves no earlier build behind when the person removes theirs', async () => {
    await desk.check(ring)
    await desk.accept(id)
    await store.clear()
    expect(await desk.undo(id)).toEqual({ status: 'refused', reason: 'changed-since' })
    expect(await readdir(folder)).not.toContain('poe2-build-swaps.json')
  })
})

describe('what is refused before the engine is asked', () => {
  it.each<[SwapSuggestion, string, string | undefined, Partial<SwapRequest>?, number?]>([
    // A name the AI made up is never said again.
    [{ ...SUPPORT, skill: 'Fireball' }, 'unknown-skill', undefined],
    [{ ...SUPPORT, skill: 'Despair' }, 'unknown-skill', undefined],
    [{ ...SUPPORT, skill: 'Essence Drain' }, 'skill-off', 'Essence Drain'],
    [{ ...SUPPORT, add: 'Best Support' }, 'unknown-support', undefined],
    [{ ...SUPPORT, remove: 'Best Support' }, 'support-not-there', undefined],
    [{ ...SUPPORT, remove: 'magnified area ii' }, 'support-not-there', 'Magnified Area II'],
    [{ ...SUPPORT, add: 'Swift Affliction I' }, 'already-there', 'Swift Affliction I'],
    [{ kind: 'point', add: 'Nowhere' }, 'unknown-point', undefined],
    [{ kind: 'point', add: 'Twice' }, 'which-point', 'Twice'],
    [{ kind: 'point', add: 'Titan Power' }, 'other-ascendancy', 'Titan Power'],
    [{ kind: 'point', add: 'Old Leaf' }, 'point-taken', 'Old Leaf', {}, 5],
    [{ kind: 'point', add: 'Island' }, 'unreachable-point', 'Island', {}, 14],
    [{ kind: 'point', remove: ['New Power'] }, 'point-not-taken', 'New Power', {}, 8],
    [{ kind: 'item', slot: 'belt' }, 'no-item-text', undefined],
    [{ kind: 'item', slot: 'belt' }, 'unreadable-item', undefined, { itemText: 'me dá um cinto' }],
    [
      { kind: 'item', slot: 'belt' },
      'unreadable-item',
      undefined,
      { itemText: 'Rarity: Rare\nX\nC:\\Users\\me\\belt.txt' }
    ]
  ])('%o: %s', async (suggestion, reason, name, more, node) => {
    const answer = await desk.check(request(suggestion, more))
    expect(answer).toEqual({ status: 'refused', reason, name, node })
    expect(engine.asked).toEqual([])
  })
})

it('asks the engine in its own counting, which leaves removed groups out', async () => {
  const card = cardOf(await desk.check(request(SUPPORT)))
  expect(engine.asked).toEqual([
    {
      op: 'support',
      params: { group: 1, index: 2, gemId: 'Metadata/Items/Gems/SkillGemMagnifiedSupport' }
    }
  ])
  expect(card.damage).toEqual({
    of: 'main-skill',
    skill: 'Contagion',
    from: 'player',
    countsSwap: true
  })
  expect(card.after.lightning).toBeNull()
})
