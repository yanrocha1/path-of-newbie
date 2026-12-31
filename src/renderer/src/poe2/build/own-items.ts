import { useMemo } from 'react'
import { fileSlot } from '../../../../shared/poe2/build/build-view'
import { itemFromText } from '../../../../shared/poe2/copied-item'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { isHandTaken, isSaidBare, ownPieceIn, type WeaponSet } from '../../../../shared/poe2/live'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { useOwnPieces } from '../live/own-pieces-store'
import { SLOT_WORDS } from '../live/slot-words'
import { ownArt } from './piece-art'
import { emptyPlace, pieceShown, type ShownItem } from './shown-item'

/** What the person wears in each place, of what they copied in the game, and never what the build asks
 *  for: `useGoalItems` has that. */
export function useOwnItems(weaponSet: WeaponSet): (slot: ItemSlot) => ShownItem {
  const { t } = useText()
  const words = useGameWords()
  const worn = useOwnPieces(({ pieces }) => pieces.worn)
  const bare = useOwnPieces(({ pieces }) => pieces.bare)
  return useMemo(
    () => (slot) => {
      // Which set it is, the screen says once.
      const slotName = t(SLOT_WORDS[fileSlot({ weaponSet: 1 }, slot) as keyof typeof SLOT_WORDS])
      const own = ownPieceIn(worn, weaponSet, slot)
      if (!own) {
        const why = isHandTaken(worn, weaponSet, slot)
          ? 'gearHandTaken'
          : isSaidBare(bare, weaponSet, slot)
            ? 'gearSaidBare'
            : 'gearCopyIt'
        return {
          ...emptyPlace(slotName, t(why)),
          tip: { kind: 'words', title: slotName, lines: [t(why)], author: [] }
        }
      }
      const { text } = own
      if (text !== undefined) {
        return {
          ...pieceShown({ t, words }, itemFromText(own.slot, text), {
            slotName,
            pointable: false,
            mine: true
          }),
          kind: own.kind,
          ...ownArt(own),
          ...(own.name === null && { name: t('copiedUnnamed'), shortName: t('copiedUnnamed') })
        }
      }
      const name = own.name ?? t('copiedUnnamed')
      return {
        ...emptyPlace(slotName, ''),
        name,
        shortName: name,
        kind: own.kind,
        rarity: own.rarity,
        ...ownArt(own),
        locked: null,
        tip: { kind: 'words', title: name, type: slotName, lines: [] }
      }
    },
    [worn, bare, weaponSet, t, words]
  )
}
