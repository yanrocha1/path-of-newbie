// The person's own jewels on the tree: an invented witch, with three sockets of the game's tree.
import treeNow from '../../../../../resources/poe2-trees/1_0.json?url'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { headOfItem } from '../../../../shared/poe2/copied-item'
import {
  jewelsOf,
  jewelSlot,
  LIVE_OFF,
  NO_PIECES,
  type LiveState,
  type OwnPieces,
  type WornPiece
} from '../../../../shared/poe2/live'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { summariseBuild } from '../../../../shared/poe2/build/build-summary'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useBuild } from '../build/current-build'
import { useCopiedItem } from '../copied-item/copied-item-store'
// oxlint-disable-next-line no-restricted-imports -- invented data for this proof page, not a page itself.
import { copiedCard } from '../copied-item/copied-item.fixture'
import { useLastCopied } from '../copied-item/last-copied'
import { Fed, QUIET } from '../playing/pretend-window.fixture-data'
import { Full, pause, prepare, useWindow, type Story } from '../playing/pretend-app.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { inventedWitch } from '../tree/invented-build.test-fixture'
import { buildMark } from '../build/current-build'
import { actOnSocket, closeSocket, placeJewel, useJewels } from './own-jewels'
import { useLive } from './live-store'
import { useOwnPieces } from './own-pieces-store'

const WITCH = { id: 'witch', className: 'lich', level: 72, points: 80 } as const
const jewel = (name: string, base: string, ...lines: readonly string[]): string =>
  ['Item Class: Jewels', 'Rarity: Rare', name, base, '--------', 'Item Level: 80', '--------']
    .concat(lines)
    .join('\r\n')
const HERALD = jewel(
  'Doom Star',
  'Emerald',
  '4% increased Attack Speed',
  '14% increased Elemental Ailment Threshold',
  'Herald Skills deal 24% increased Damage'
)
const SHIELD = jewel('Glyph Heart', 'Sapphire', '12% increased maximum Energy Shield')
const AROUND = jewel(
  'Lost Star',
  'Time-Lost Emerald',
  'Small Passive Skills in Radius also grant 2% increased Attack Speed'
)
const WITHOUT_DRAWING = jewel('Pale Wish', 'Quartz', '8% increased Cast Speed')

const cardOf = (id: string, text: string): CopiedItemCard => ({
  id,
  head: headOfItem(text),
  text,
  missed: [],
  result: copiedCard({
    of: { is: 'character', className: 'lich', level: 72 },
    place: { slot: 'Jewel 1', out: null, skill: null },
    reasons: [
      { is: 'number', what: 'damage', minion: false, before: 1840, after: 1925, better: true }
    ]
  }).result
})
const readTree = async (): Promise<Poe2CompactTree> => (await fetch(treeNow)).json()

/** The way to the nearest sockets, as a person would walk it. */
function reach(tree: Poe2CompactTree, from: readonly number[], many: number) {
  const taken = new Set(from)
  const sockets: number[] = []
  while (sockets.length < many) {
    const before = new Map<number, number | null>([...taken].map((id) => [id, null]))
    const line = [...taken]
    let found: number | undefined
    for (const id of line) {
      const node = tree.nodes[String(id)]!
      if (node.name === 'Jewel Socket' && !sockets.includes(id)) {
        found = id
        break
      }
      for (const next of node.edges) {
        const other = tree.nodes[String(next)]
        if (other && !other.ascendancy && !other.kind.endsWith('start') && !before.has(next)) {
          before.set(next, id)
          line.push(next)
        }
      }
    }
    if (found === undefined) {
      break
    }
    sockets.push(found)
    for (let id: number | null = found; id !== null; id = before.get(id) ?? null) {
      taken.add(id)
    }
  }
  return { taken: [...taken], sockets }
}

type Scene = {
  readonly story?: Story
  /** The text in each of the three sockets. */
  readonly holds?: readonly (string | null)[]
  readonly done?: (sockets: readonly number[]) => Promise<void> | void
  readonly view?: 'second' | 'mini'
  readonly copied?: string
}

function show(scene: Scene, tree: Poe2CompactTree): readonly number[] {
  prepare({ card: null, ...scene.story })
  const build = inventedWitch(tree, 95)
  const { taken, sockets } = reach(tree, build.sets.trees[1]!.nodes, 3)
  const state: LiveState = {
    ...LIVE_OFF,
    on: true,
    ai: 'on',
    className: WITCH.className,
    character: { level: WITCH.level, taken, source: 'game-log', at: '2026-01-01T00:00:00Z' },
    characters: [WITCH]
  }
  let pieces: OwnPieces = {
    ...NO_PIECES,
    jewels: (scene.holds ?? []).flatMap((text, at) =>
      text === null ? [] : [{ slot: jewelSlot(sockets[at]!), text }]
    ),
    whose: 'character',
    character: WITCH.id
  }
  const change = (jewels: OwnPieces['jewels']): OwnPieces => {
    pieces = { ...pieces, jewels, canUndo: true }
    useOwnPieces.setState({ pieces })
    return pieces
  }
  const card = scene.copied === undefined ? null : cardOf('copied', scene.copied)
  const copied = { on: scene.story?.copiedOn !== false, broken: false, card }
  pretendAlso({
    poe2Live: {
      get: async () => state,
      getPieces: async () => pieces,
      wear: async (worn: readonly WornPiece[]) =>
        change([
          ...pieces.jewels.filter(({ slot }) => !worn.some((one) => one.slot === slot)),
          ...jewelsOf(worn)
        ]),
      takeOff: async (slots: readonly string[]) =>
        change(pieces.jewels.filter(({ slot }) => !slots.includes(slot)))
    },
    poe2CopiedItem: { get: async () => copied },
    poe2Engine: { getTreeData: async () => tree },
    poe2Build: { getCurrent: async () => build }
  })
  useCopiedItem.setState({ state: copied, seen: null })
  useLive.setState({ state, seenTrouble: null })
  useOwnPieces.setState({ pieces, later: null, seenChange: null, worn: null })
  const told = summariseBuild(build)
  useBuild.setState({ build, told, selection: savedSelection(build), loaded: true })
  usePoe2Preferences.setState({ build: told.key })
  useLastCopied.setState({ card, build: buildMark(useBuild.getState()) })
  useWindow.setState({ copied: card !== null })
  return sockets
}

const at = (scene: Scene): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => {
      closeSocket()
      useJewels.setState({ recent: null, news: null })
      prepare({ card: null, ...scene.story })
      // The app reads it once, and keeps the first answer.
      pretendAlso({ poe2Engine: { getTreeData: readTree } })
    },
    interact: async () => {
      const tree = await readTree()
      show(scene, tree)
      await pause()
      const sockets = show(scene, tree)
      await pause()
      await scene.done?.(sockets)
      await pause()
      await pause()
    },
    render: () => (
      <Full>
        {scene.view ? <Fed view={scene.view} chat={QUIET} card={cardNow(scene)} /> : <Poe2Shell />}
      </Full>
    )
  })
const cardNow = ({ copied }: Scene): CopiedItemCard | null =>
  copied === undefined ? null : cardOf('copied', copied)

const copy = (id: string, text: string): void =>
  useCopiedItem.setState(({ state }) => ({ state: state && { ...state, card: cardOf(id, text) } }))
/** Over the socket on the map, as the mouse would be: the keyboard's list has them all. */
async function hover(name: number): Promise<void> {
  document
    .querySelector<HTMLElement>(`.point-keys [data-point="${name}"]`)
    ?.focus({ preventScroll: true })
  await pause()
  const canvas = document.querySelector('.pl-map canvas, .mr-map canvas')!
  const { left, top, width, height } = canvas.getBoundingClientRect()
  const place = { clientX: left + width / 2, clientY: top + height / 2, bubbles: true }
  canvas.dispatchEvent(new PointerEvent('pointermove', { ...place, pointerType: 'mouse' }))
}

const waits: Scene = { done: ([first]) => actOnSocket('playing-socket', first!) }
const chooses: Scene = {
  holds: [SHIELD],
  copied: AROUND,
  done: () => placeJewel(cardOf('copied', AROUND))
}
const THREE = [HERALD, SHIELD, WITHOUT_DRAWING]
const fullOf = (text: string, holds = THREE): Scene => ({
  holds,
  copied: text,
  done: () => placeJewel(cardOf('copied', text))
})
const GRAND = (n: number): string =>
  jewel(
    'Grand Spectrum',
    'Ruby',
    `${n}% increased maximum Life per socketed Grand Spectrum`
  ).replace('Ruby\r\n', 'Ruby\r\nLimited to: 2\r\n')
const outOfFull = fullOf(HERALD.replace('Doom Star', 'Storm Bliss'))
const outOfLimit = fullOf(GRAND(4), [GRAND(2), SHIELD, GRAND(3)])
/** The first has its socket, and the second is asked about at once. */
const oneThenAnother: Scene = {
  holds: THREE,
  copied: AROUND,
  done: async ([first]) => {
    await placeJewel(cardOf('before', HERALD.replace('Doom Star', 'Storm Bliss')))
    await placeJewel(cardOf('copied', AROUND))
    await actOnSocket('playing-socket', first!)
  }
}
const placed: Scene = {
  done: async ([first]) => {
    await actOnSocket('playing-socket', first!)
    copy('one', HERALD)
  }
}
const holds = { holds: THREE }
const hovered: Scene = { ...holds, done: ([first]) => hover(first!) }
const swaps: Scene = {
  ...holds,
  done: async ([first]) => {
    copy('two', SHIELD.replace('Glyph Heart', 'Storm Bliss'))
    await pause()
    await actOnSocket('playing-socket', first!)
    await actOnSocket('playing-socket-swap', first!)
  }
}
const opened: Scene = { ...holds, done: ([first]) => actOnSocket('playing-socket', first!) }
const english = { language: 'en' } as const
const tree = { tab: 'tree' } as const

export const waiting = at(waits)
export const waitingEnglish = at({ ...waits, story: english })
export const waitingOff = at({ ...waits, story: { copiedOn: false } })
export const choosing = at(chooses)
export const choosingOut = at(outOfFull)
export const choosingOutEnglish = at({ ...outOfFull, story: english })
export const choosingLimit = at(outOfLimit)
export const choosingNext = at(oneThenAnother)
export const choosingNextEnglish = at({ ...oneThenAnother, story: english })
export const secondChoosingNext = at({ ...oneThenAnother, view: 'second' })
export const secondChoosingOut = at({ ...outOfFull, view: 'second' })
export const inPlace = at(placed)
export const hint = at(hovered)
export const full = at(opened)
export const swapping = at(swaps)
export const treeWaiting = at({ ...waits, story: tree })
export const treeChoosing = at({ ...chooses, story: tree })
export const treeHint = at({ ...hovered, story: tree })
export const treeFull = at({ ...opened, story: tree })
export const secondWaiting = at({ ...waits, view: 'second' })
export const secondChoosing = at({ ...chooses, view: 'second' })
export const miniChoosing = at({ ...chooses, view: 'mini' })
export const miniCopied = at({ copied: HERALD, view: 'mini' })
export const secondCopied = at({ copied: HERALD, view: 'second' })
export const threeInARow = at({
  done: async ([first]) => {
    await actOnSocket('playing-socket', first!)
    copy('one', HERALD)
    await pause()
    copy('two', SHIELD)
    await pause()
    copy('three', WITHOUT_DRAWING)
  }
})
