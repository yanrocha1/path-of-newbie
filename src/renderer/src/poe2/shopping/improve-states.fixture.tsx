// What the tab What to improve says when it does not know, or finds nothing: all invented.
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { Poe2PieceWish, Poe2PieceWishes } from '../../../../shared/poe2/engine'
import { LIVE_OFF, type OwnPieces } from '../../../../shared/poe2/live'
import { useBuild } from '../build/current-build'
import { showGearOf } from '../build/gear-view'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { useLive } from '../live/live-store'
import { loadGameWords } from '../game-tip/game-texts'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { ALL_PIECES, keptAs, tellAllKnown } from '../screens/approved-improve.fixture-data'
import {
  APPROVED,
  APPROVED_MAIN,
  followedAt,
  LEVEL,
  ownHead,
  showApproved
} from '../screens/approved-screens.fixture-data'
import { APPROVED_WISHES } from '../screens/approved-wishes.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import { useShopping } from './shopping-store'

type Said = Poe2PieceWishes | 'failed' | 'slow'
type Scene = Story & {
  worn?: (all: OwnPieces['worn']) => OwnPieces['worn']
  says?: (slot: string) => Said
  isOther?: boolean
  isUnread?: boolean
  /** Two builds of the class of the character, and nobody said which one it plays. */
  isAsked?: boolean
  /** Another level comes once the pieces were measured. */
  levelsUp?: boolean
  /** The person stops following the game then. */
  stops?: boolean
  /** The person's game is in Portuguese. */
  gameInPortuguese?: boolean
  /** The build has another set of pieces at a level still to come. */
  hasNext?: boolean
}
const NONE = { wishes: [] } as const
const goodOnly = (all: OwnPieces['worn']): OwnPieces['worn'] =>
  all.map((one) => {
    const { slots } = APPROVED.sets.items[0]!
    const goal = slots[one.slot as keyof typeof slots]!
    const text = `${one.text!.split('\n').slice(0, 2).join('\n')}\n${goal.name}\n${goal.base}\n--------\nItem Level: 40\n--------\n${goal.lines.join('\n')}`
    return { ...one, name: goal.name, base: goal.base, text }
  })
const threeResistances: Poe2PieceWish = {
  lines: ['+12% to all Elemental Resistances'],
  instead: null,
  better: false,
  gain: {
    is: 'number',
    what: ['fire', 'cold', 'lightning'],
    minion: false,
    by: 12,
    short: null
  }
}

const scene = (story: Scene = {}): ReturnType<typeof defineFixture> => {
  const { worn, says, isOther, isAsked, levelsUp, stops, isUnread, hasNext, gameInPortuguese } =
    story
  const show = (): void => {
    showApproved({ tab: 'shop', ...story })
    showGearOf('own')
    if (says || isAsked) {
      pretendAlso({
        poe2Engine: {
          ...APPROVED_MAIN.poe2Engine,
          pieceWishes: async ({ slot }) => {
            if (!says) {
              const wishes = APPROVED_WISHES[slot] ?? []
              const values = { status: 'wishes' as const, wishes, own: null }
              return { status: 'calculated', phaseKey: '', values }
            }
            const said = says(slot)
            return said === 'slow'
              ? new Promise(() => {})
              : said === 'failed'
                ? { status: 'not-calculated', reason: 'engine-error' }
                : { status: 'calculated', phaseKey: '', values: { ...said, own: ownHead(slot) } }
          }
        }
      })
    }
    const pieces = { ...ALL_PIECES, worn: worn ? worn(ALL_PIECES.worn) : ALL_PIECES.worn }
    const other = {
      ...APPROVED,
      source: { ...APPROVED.source, importedAt: 'invented-other' }
    }
    tellAllKnown(
      pieces,
      isOther
        ? [
            keptAs(APPROVED, 'Voidbound Lich', true, []),
            keptAs(other, 'Storm Lich', false, ['one'])
          ]
        : isAsked
          ? [keptAs(APPROVED, 'Voidbound Lich', true, []), keptAs(other, 'Storm Lich', false, [])]
          : undefined
    )
    if (hasNext) {
      const [set] = APPROVED.sets.items
      const slots = { ...set!.slots, Belt: set!.slots.Gloves!, Helmet: set!.slots.Boots! }
      const items = [
        { ...set!, title: 'Level 1' },
        { ...set!, id: 'next', title: 'Level 30', slots }
      ]
      useBuild.setState({ build: { ...APPROVED, sets: { ...APPROVED.sets, items } } })
    }
    if (gameInPortuguese) {
      usePoe2Preferences.setState({ gameLanguage: 'pt' })
      void loadGameWords('pt')
    }
    if (isUnread) {
      useShopping.setState({ isRead: false })
    }
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      await pause()
      show()
      await pause()
      await pause()
      await pause()
      if (levelsUp || stops) {
        pretendAlso({
          poe2Engine: { ...APPROVED_MAIN.poe2Engine, pieceWishes: () => new Promise(() => {}) }
        })
        useLive.setState({ state: stops ? LIVE_OFF : followedAt(LEVEL + 1) })
        await pause()
      }
      for (const label of story.press ?? []) {
        document.querySelector<HTMLElement>(label)?.click()
        await pause()
      }
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

const oneRing = (all: OwnPieces['worn']) => all.filter(({ slot }) => slot === 'Ring 1')
const wishesOf = (slot: string): Said => ({
  status: 'wishes',
  wishes: APPROVED_WISHES[slot] ?? []
})
export const missing = scene({ worn: oneRing })
export const missingEnglish = scene({ worn: oneRing, language: 'en' })
export const missingOne = scene({
  worn: (all) => goodOnly(all).filter(({ slot }) => slot !== 'Helmet')
})
export const missingWithGain = scene({ worn: (all) => all.filter(({ slot }) => slot !== 'Belt') })
export const upToDate = scene({ worn: goodOnly })
export const otherCharacter = scene({ isOther: true })
export const otherCharacterEnglish = scene({ isOther: true, language: 'en' })
export const whose = scene({ isAsked: true })
export const whoseEnglish = scene({ isAsked: true, language: 'en' })
export const levelUp = scene({ levelsUp: true })
export const levelUpEnglish = scene({ levelsUp: true, language: 'en' })
export const notFollowed = scene({ stops: true })
export const notFollowedEnglish = scene({ stops: true, language: 'en' })
export const noGain = scene({
  says: (slot) => ({ ...NONE, status: slot === 'Boots' ? 'costs' : 'good' })
})
export const noGainOpened = scene({
  says: () => ({ ...NONE, status: 'good' }),
  press: ['.im-rows button']
})
export const failed = scene({ says: () => 'failed' })
export const failedEnglish = scene({ says: () => 'failed', language: 'en' })
export const someFailed = scene({
  says: (slot) => (slot === 'Helmet' ? 'failed' : { ...NONE, status: 'good' })
})
export const measuring = scene({ says: () => 'slow' })
export const soFar = scene({ says: (slot) => (slot === 'Body Armour' ? 'slow' : wishesOf(slot)) })
export const resistances = scene({
  says: (slot) =>
    slot === 'Helmet'
      ? { status: 'wishes', wishes: [threeResistances] }
      : { ...NONE, status: 'good' }
})
export const resistancesEnglish = scene({
  language: 'en',
  says: (slot) =>
    slot === 'Helmet' || slot === 'Ring 2'
      ? { status: 'wishes', wishes: [threeResistances] }
      : { ...NONE, status: 'good' }
})
export const nextBlock = scene({ hasNext: true })
export const nextBlockEnglish = scene({ hasNext: true, worn: goodOnly, language: 'en' })
export const gameInPortuguese = scene({ gameInPortuguese: true })
export const listNotRead = scene({ isUnread: true })
