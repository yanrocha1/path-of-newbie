import { useMemo } from 'react'
import {
  fileSlot,
  runesIn,
  savedSelection,
  wornItem,
  type BuildSelection
} from '../../../../shared/poe2/build/build-view'
import type { Poe2BuildItem } from '../../../../shared/poe2/build'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { goalItemIn, type WeaponSet } from '../../../../shared/poe2/live'
import { EXAMPLE_ITEMS, type BuildItem } from '../data/example-items'
import type { TipSubject } from '../game-tip/tip-view'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { imageNamed } from '../shell/item-images'
import { useAuthorNotes } from './author-notes'
import { useBuild } from './current-build'
import { itemKind } from './item-look'
import { emptyPlace, NO_PARTS, pieceShown, type ShownItem } from './shown-item'
import { useWrittenPiece } from './written-piece'

export const EXAMPLE_WORN: Record<ItemSlot, BuildItem> = {
  ...EXAMPLE_ITEMS,
  weapon: EXAMPLE_ITEMS.wand,
  offhand: EXAMPLE_ITEMS.focus,
  body: EXAMPLE_ITEMS.vileRobe
}
/** Their bases' own with the invented modifiers on top. */
const EXAMPLE_SHIELD: Partial<Record<ItemSlot, number>> = {
  offhand: 122,
  helmet: 148,
  body: 217,
  gloves: 43,
  boots: 96
}

function exampleTip(name: string, slot: ItemSlot, lines: readonly string[]): TipSubject {
  const energyShield = EXAMPLE_SHIELD[slot]
  const item: Poe2BuildItem = {
    id: slot,
    name,
    base: name,
    rarity: 'NORMAL',
    itemLevel: null,
    levelReq: null,
    quality: null,
    corrupted: false,
    enchantLines: [],
    runeLines: [],
    implicitLines: [],
    explicitLines: lines,
    lines,
    header: { energyShield }
  }
  return { kind: 'item', item }
}

/** What the build asks for in each place, and never what the person wears: `useOwnItems` has that.
 *  By default at the stage and with the weapons on the screen. */
export function useGoalItems(
  at: { readonly weaponSet?: WeaponSet; readonly stage?: BuildSelection | null } = {}
): (slot: ItemSlot) => ShownItem {
  const { t, l } = useText()
  const words = useGameWords()
  const source = usePoe2Preferences((state) => state.character)
  const build = useBuild((state) => state.build)
  const shown = useBuild((state) => state.selection)
  const notes = useAuthorNotes()
  const writtenPiece = useWrittenPiece()
  const stage = at.stage ?? shown
  const weaponSet = at.weaponSet ?? stage?.weaponSet
  return useMemo(() => {
    const saved = build && savedSelection(build)
    const selection = stage && weaponSet ? { ...stage, weaponSet } : null
    return (slot) => {
      const example = EXAMPLE_WORN[slot]
      // The example's focus names its place; a real build may hold a shield or a quiver there.
      const slotName = source === 'build' && slot === 'offhand' ? t('offhand') : l(example.slot)
      if (source !== 'build') {
        const lines = example.mods.map(l)
        const name = words.name('bases', example.name)
        const locked = example.image === 'locked' ? l(example.brief) : null
        return {
          slotName,
          name,
          shortName: name,
          kind: itemKind(example.name),
          rarity: 'normal',
          image: imageNamed(example.name),
          facts: [l(example.slot)],
          details: [],
          lines,
          parts: { ...NO_PARTS, own: lines },
          locked,
          pointable: true,
          tip: locked ? null : exampleTip(example.name, slot, lines)
        }
      }
      const item = build && selection && goalItemIn(build, selection, selection.weaponSet, slot)
      const author = selection ? notes('item', fileSlot(selection, slot)) : []
      if (!item || !saved) {
        const isPlanner = build?.source.kind === 'planner'
        const empty = emptyPlace(slotName, t(isPlanner ? 'pieceUnsaid' : 'emptySlot'))
        if (author.length === 0 || !selection) {
          return empty
        }
        const { art, kind, name } = writtenPiece(slot, fileSlot(selection, slot))
        return {
          ...empty,
          ...art,
          kind,
          wanted: name ?? t('gearSeeWanted'),
          noted: true,
          author,
          tip: { kind: 'words', title: slotName, lines: [], author }
        }
      }
      return pieceShown({ t, words }, item, {
        slotName,
        pointable: wornItem(build, saved, slot) === item,
        runes: runesIn(build, selection, slot),
        author
      })
    }
  }, [source, build, stage, weaponSet, notes, writtenPiece, t, l, words])
}
