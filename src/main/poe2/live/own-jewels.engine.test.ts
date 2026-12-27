import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { jewelSlot, type WornPiece } from '../../../shared/poe2/live'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { Poe2BuildStore } from '../build/build-store'
import { copiedResult } from '../copied-item/copied-result'
import { getCompactTreeJsonPath, getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { PobEngineService } from '../engine/pob-engine-service'
import { HIGH_LICH } from '../engine/wish-builds.test-support'
import { itemInEnglish } from '../item-language'
import { headOfItem } from '../../../shared/poe2/copied-item'
import { ownCopied } from './own-copied'
import {
  AROUND,
  HERALD,
  HERALD_IN_BAG,
  HERALD_IN_PORTUGUESE,
  SHIELD,
  SMALL_SHIELD,
  TIMELESS,
  UNIQUE,
  waysToSockets,
  WITH_ODD_LINE
} from './own-jewels.test-support'
import { ownNumbers } from './own-numbers'
import { loadPassivePoints, type PassivePoints } from './passive-points'

/** Another copy of the engine, for where the one of Windows does not open. */
const ELSEWHERE = process.env.POE2_TEST_POB_ROOT
const WITCH = 54447
const LEAP = [
  'Item Class: Jewels',
  'Rarity: Unique',
  'Controlled Metamorphosis',
  'Diamond',
  '--------',
  'Limited to: 1',
  'Radius: Variable',
  '--------',
  'Item Level: 80',
  '--------',
  'Only affects Passives in Medium Ring',
  '-10% to all Elemental Resistances',
  'Passives in Radius can be Allocated without being connected to your tree'
].join('\n')
const RING: WornPiece = {
  slot: 'Ring 1',
  text: 'Item Class: Rings\nRarity: Rare\nDoom Loop\nRuby Ring\n--------\nItem Level: 80\n--------\n+80 to maximum Energy Shield'
}

describe.runIf(process.platform === 'win32' || ELSEWHERE)('the jewels of the person', () => {
  let folder: string
  let service: PobEngineService
  let points: PassivePoints
  let tree: Poe2CompactTree
  let sockets: readonly number[]
  let taken: readonly number[]

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'poe2-own-jewels-'))
    const buildStore = new Poe2BuildStore({ userDataDir: folder })
    await buildStore.importText(HIGH_LICH, 'lich.xml')
    const paths = getPobEngineResourcePaths()
    points = await loadPassivePoints(paths.pobRoot)
    tree = JSON.parse(await readFile(getCompactTreeJsonPath('1_0'), 'utf8')) as Poe2CompactTree
    ;({ sockets, taken } = waysToSockets(tree, WITCH, 3))
    service = new PobEngineService({
      buildStore,
      ...(ELSEWHERE && { enabled: true }),
      resourcePaths: {
        ...paths,
        ...(ELSEWHERE && { pobRoot: ELSEWHERE }),
        workerEntryPath: path.resolve(import.meta.dirname, '../engine/pob-engine-worker-entry.ts')
      },
      controllerOptions: { idleTimeoutMs: 0 }
    })
  }, 60_000)
  afterAll(async () => {
    await service.close()
    await rm(folder, { recursive: true, force: true })
  })

  const inSockets = (...texts: readonly (string | null)[]): readonly WornPiece[] => [
    RING,
    ...texts.flatMap((text, at) => (text ? [{ slot: jewelSlot(sockets[at]!), text }] : []))
  ]
  const STAGE = { spec: 1, itemSet: 1, skillSet: 1, configSet: 1 }
  const numbers = async (pieces: readonly WornPiece[], more: readonly number[] = []) => {
    const found = await ownNumbers(service)(STAGE, {
      level: 94,
      taken: [...taken, ...more],
      className: 'witch',
      pieces,
      points
    })
    if (found.status !== 'calculated') {
      throw new Error(found.reason)
    }
    return found
  }
  const shield = async (...all: Parameters<typeof numbers>) =>
    (await numbers(...all)).stats.resources.energyShield ?? 0
  const copied = async (text: string, pieces: readonly WornPiece[]) => {
    const found = await ownCopied(service)(text, new AbortController().signal, {
      stage: STAGE,
      level: 94,
      points: { taken, all: points },
      pieces
    })
    return found && copiedResult(found.reading, null, headOfItem(text), [], [], 94)
  }

  it('count, also those that change the points around them', async () => {
    const none = await shield(inSockets())
    const one = await shield(inSockets(SHIELD))
    const two = await shield(inSockets(SHIELD, SMALL_SHIELD))
    expect(one).toBeGreaterThan(none)
    expect(two).toBeGreaterThan(one)
    expect(await shield(inSockets(null, null, AROUND))).toBeGreaterThan(none)
    const fire = async (...texts: readonly string[]) =>
      (await numbers(inSockets(...texts))).stats.resistances.fire.value
    const bare = (await fire())!
    expect(await fire(UNIQUE, UNIQUE, UNIQUE)).toBe(bare + 54)
  }, 60_000)

  it('hold the points that only they reach', async () => {
    // Far from every path, inside that ring of the second socket.
    const far = [29432]
    expect(far.filter((id) => taken.includes(id))).toEqual([])
    const without = await shield(inSockets(null, LEAP))
    const held = await shield(inSockets(null, LEAP), far)
    expect(held).toBeGreaterThan(without)
  }, 60_000)

  it('say what is left out of the numbers', async () => {
    const { jewels } = await numbers(inSockets(WITH_ODD_LINE, TIMELESS, HERALD))
    expect(jewels).toEqual([
      { slot: jewelSlot(sockets[0]!), what: 'lines', lines: ['Zorbles dance around you'] },
      { slot: jewelSlot(sockets[1]!), what: 'around', lines: [] }
    ])
  }, 60_000)

  it('from the tree is read whole, in both languages and from the bag', async () => {
    const { text, missed } = await itemInEnglish(HERALD_IN_PORTUGUESE)
    expect(missed).toEqual([])
    for (const one of [HERALD, HERALD_IN_BAG, text]) {
      const { jewels } = await numbers(inSockets(one))
      expect(jewels).toBeUndefined()
    }
  }, 60_000)

  it('compare a copied one with the socket where it is worth most', async () => {
    // The name of a rare says which one it is.
    const OTHER = SHIELD.replace('Glyph Heart', 'Vile Spark')
    const full = inSockets(SHIELD, SMALL_SHIELD, SHIELD.replace('Glyph Heart', 'Glyph Eye'))
    const better = await copied(OTHER.replace('12%', '15%'), full)
    expect(better).toMatchObject({
      answer: 'better',
      place: { slot: jewelSlot(sockets[1]!) },
      against: 'mine'
    })
    expect(await copied(OTHER.replace('12%', '3%'), full)).toMatchObject({
      answer: 'not-better',
      against: 'mine'
    })
    // An empty one is better than any that is full.
    expect(await copied(OTHER, inSockets(SMALL_SHIELD, SMALL_SHIELD))).toMatchObject({
      answer: 'better',
      place: { slot: jewelSlot(sockets[2]!), out: null }
    })
    // Even one that does harm stays where it is.
    const HARM = SHIELD.replace('12% increased', '20% reduced').replace('Glyph Heart', 'Grim Shard')
    expect(await copied(OTHER, inSockets(HARM, SMALL_SHIELD))).toMatchObject({
      place: { slot: jewelSlot(sockets[2]!), out: null }
    })
    // Without any of theirs nothing is known of the sockets.
    expect(await copied(OTHER, inSockets())).toBeNull()
  }, 60_000)
})
