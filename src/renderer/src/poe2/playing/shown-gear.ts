import { useMemo } from 'react'
import type { BuildSelection } from '../../../../shared/poe2/build/build-view'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { isSaidBare } from '../../../../shared/poe2/live'
import type { PlayingPiece, PlayingView } from '../../../../shared/poe2/windows/playing'
import type { TipView } from '../../../../shared/poe2/windows/tip-view'
import { usePlannerPlan } from '../build/author-notes'
import { useGearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import type { ShownItem } from '../build/shown-item'
import type { CheckNotice } from '../check-up/check-notice'
import { useTipWriter } from '../game-tip/use-tip-view'
import { useText } from '../i18n/use-text'
import { useOwnPieces } from '../live/own-pieces-store'
import { usePoe2Preferences } from '../preferences/preferences-store'

/** A second hand, flasks and charms may be empty by choice. */
const ALWAYS_WORN: ReadonlySet<ItemSlot> = new Set([
  'weapon',
  'helmet',
  'body',
  'gloves',
  'boots',
  'belt',
  'amulet',
  'ring1',
  'ring2'
])

const pieceOf = (
  slot: ItemSlot,
  item: ShownItem,
  rest: Pick<PlayingPiece, 'mark' | 'why' | 'tip'>
): PlayingPiece => ({
  slot,
  place: item.slotName,
  name: item.shortName,
  kind: item.kind,
  rarity: item.rarity,
  image: item.image,
  picture: item.picture ?? null,
  ...(item.wanted && { wanted: item.wanted }),
  ...rest
})

/** The board of the panel: what the person wears, or what the build asks for in `stage`, the one they
 *  are in. `notices` are of the build, and only its own board says them. */
export function usePlayingGear(
  notices: readonly CheckNotice[] | null,
  stage: BuildSelection | null
): Pick<PlayingView, 'pieces' | 'swapFirst' | 'board'> {
  const { t } = useText()
  const write = useTipWriter()
  const gear = useGearView(stage)
  const ownIn = useOwnItems(gear.weaponSet)
  const goalIn = useGoalItems({ weaponSet: gear.weaponSet, stage })
  const isPlanner = usePlannerPlan() !== null
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const bare = useOwnPieces(({ pieces }) => pieces.bare)
  const isUnsure = useOwnPieces(({ pieces }) => pieces.whose === 'unsure')
  return useMemo(() => {
    const { whose, hasOwn, weaponSet, hasSecond, toChange } = gear
    const tipOf = (item: ShownItem, warning: string | null): TipView => {
      const own = write(
        item.tip ?? { kind: 'words', title: item.slotName, lines: [item.locked ?? t('emptySlot')] }
      )
      return warning
        ? {
            ...own,
            sections: [...own.sections, [{ kind: 'text', text: warning, look: 'warning' }]]
          }
        : own
    }
    const own = (slot: ItemSlot): PlayingPiece => {
      const item = ownIn(slot)
      const asked = toChange.has(slot) ? goalIn(slot).name : null
      const why = toChange.has(slot)
        ? asked
          ? t('gearAsks', { name: asked })
          : t('gearNotYet')
        : null
      return pieceOf(slot, item, { mark: why ? 'other' : null, why, tip: tipOf(item, why) })
    }
    const goal = (slot: ItemSlot): PlayingPiece => {
      const item = goalIn(slot)
      // Of a build with no pieces, every place would be called empty.
      const notice = isPlanner
        ? undefined
        : notices?.find(({ targets, key }) => key !== 'freeze' && targets.includes(`item:${slot}`))
      // A unique pair of slow boots may be worn for what else it does; runes only want filling.
      const swaps = notice?.key === 'slots' || (notice?.key === 'boots' && item.rarity !== 'unique')
      const mark =
        !notices || isPlanner || (item.name === null && !notice)
          ? null
          : !notice
            ? 'good'
            : swaps && !slot.startsWith('charm')
              ? 'swap'
              : 'ok'
      const why = notice?.title ?? null
      return pieceOf(slot, item, { mark, why, tip: tipOf(item, why) })
    }
    const pieces = ITEM_SLOTS.map(whose === 'own' ? own : goal)
    const swaps = pieces.filter(({ mark }) => mark === 'swap')
    return {
      pieces,
      // An empty place first, then a piece worth another.
      swapFirst: (swaps.find(({ name }) => !name) ?? swaps[0])?.slot ?? null,
      ...(isBuild && {
        board: {
          whose,
          hasOwn,
          weaponSet: hasSecond ? weaponSet : null,
          asksForMore:
            !isUnsure &&
            pieces.some(
              ({ slot, name }) =>
                !name && ALWAYS_WORN.has(slot) && !isSaidBare(bare, weaponSet, slot)
            )
        }
      })
    }
  }, [gear, ownIn, goalIn, notices, isPlanner, isBuild, isUnsure, bare, t, write])
}
