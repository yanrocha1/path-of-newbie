import { useMemo } from 'react'
import {
  fileSlot,
  gemsIn,
  runesIn,
  savedSelection,
  wornItem
} from '../../../../shared/poe2/build/build-view'
import type { Poe2BuildItem } from '../../../../shared/poe2/build'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { EXAMPLE_GEMS } from '../data/example-build'
import { EXAMPLE_ITEMS, type BuildItem } from '../data/example-items'
import { itemName } from '../game-tip/item-tip'
import type { TipSubject } from '../game-tip/tip-view'
import { useGameWords } from '../game-tip/use-game-words'
import { useOwnPieces } from '../live/own-pieces-store'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import type { PictureKey } from '../../../../shared/poe2/game-pictures'
import { imageNamed, type ImageName } from '../shell/item-images'
import { useAuthorNotes } from './author-notes'
import { useBuild } from './current-build'
import { gemImage } from './gem-look'
import {
  baseName,
  itemKind,
  rarityLook,
  shortName,
  type ItemKind,
  type RarityLook
} from './item-look'
import { NO_ART, ownArt, pieceArt } from './piece-art'
import { useWrittenArt } from './written-art'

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

export type PieceParts = {
  /** Names of the runes, then what they give. */
  runes: readonly string[]
  runeLines: readonly string[]
  base: readonly string[]
  own: readonly string[]
}

const NO_PARTS: PieceParts = { runes: [], runeLines: [], base: [], own: [] }

export type ShownItem = {
  slotName: string
  /** Null in an empty place. */
  name: string | null
  /** Fits its frame: a magic item goes by its base there. */
  shortName: string | null
  /** The icon for when there is no drawing. */
  kind: ItemKind | null
  rarity: RarityLook | null
  /** Only a drawing of this very item; a wrong one would mislead. */
  image: ImageName | null
  /** Without one in the app: the game's own, which may still have to come. */
  picture?: PictureKey | null
  /** Base, rarity, item level, quality. */
  facts: readonly string[]
  /** The facts and the runes. */
  details: readonly string[]
  lines: readonly string[]
  /** The same lines by where they come from, for reading one piece at length. */
  parts: PieceParts
  /** Why the place cannot be used. */
  locked: string | null
  /** False when another set puts something else where the conversation points. */
  pointable: boolean
  /** What the hint is about; null in an empty place nobody wrote about. */
  tip: TipSubject | null
  /** The build's author wrote about this place. */
  noted?: boolean
  /** Not of the build: the one the person copied, in a place the file leaves empty. */
  own?: boolean
}

const RARITY_TEXT = {
  normal: 'rarityNormal',
  magic: 'rarityMagic',
  rare: 'rarityRare',
  unique: 'rarityUnique'
} as const satisfies Record<RarityLook, TextKey>

/** What sits in each place of the inventory being shown. `withOwn`: a place the planner's file leaves
 *  empty shows the piece the person copied in the game. */
export function useShownItems({ withOwn = false } = {}): (slot: ItemSlot) => ShownItem {
  const { t, l } = useText()
  const words = useGameWords()
  const source = usePoe2Preferences((state) => state.character)
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  const notes = useAuthorNotes()
  const worn = useOwnPieces(({ pieces }) => pieces.worn)
  const writtenArt = useWrittenArt()
  return useMemo(() => {
    const saved = build && savedSelection(build)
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
      const item = build && selection && wornItem(build, selection, slot)
      const isPlanner = build?.source.kind === 'planner'
      const author = selection ? notes('item', fileSlot(selection, slot)) : []
      const noted = author.length > 0
      if (!item || !saved) {
        const own =
          withOwn && isPlanner && selection
            ? worn.find((piece) => piece.slot === fileSlot(selection, slot))
            : undefined
        const name = own ? (own.name ?? t('copiedUnnamed')) : null
        const tip: TipSubject | null =
          name || noted
            ? {
                kind: 'words',
                title: name ?? slotName,
                ...(name && { type: slotName }),
                lines: name ? [t('ownPieceHere')] : [],
                author
              }
            : null
        return {
          slotName,
          name,
          shortName: name,
          kind: own?.kind ?? null,
          rarity: own ? (own.rarity ?? 'normal') : null,
          ...(own
            ? ownArt(own)
            : noted && selection
              ? writtenArt(slot, fileSlot(selection, slot))
              : NO_ART),
          own: own !== undefined,
          noted,
          facts: own ? [t('ownPieceHere')] : [],
          details: [],
          lines: [],
          parts: NO_PARTS,
          locked: name ? null : t(isPlanner ? 'pieceUnsaid' : 'emptySlot'),
          pointable: false,
          tip
        }
      }
      const runesHere = runesIn(build, selection, slot)
      const runes = runesHere.map((rune) => words.name('bases', rune))
      const inGame = (lines: readonly string[]): readonly string[] => words.lines(lines)
      const facts = [
        ...(item.base === item.name ? [] : [words.name('bases', item.base)]),
        t(RARITY_TEXT[rarityLook(item.rarity)]),
        ...(item.itemLevel ? [t('itemLevel', { n: item.itemLevel })] : []),
        ...(item.levelReq ? [t('needsLevel', { n: item.levelReq })] : []),
        ...(item.quality ? [t('quality', { n: item.quality })] : []),
        ...(item.corrupted ? [t('corrupted')] : [])
      ]
      return {
        slotName,
        name: itemName(item, { words }),
        shortName:
          rarityLook(item.rarity) === 'unique'
            ? itemName(item, { words })
            : item.rarity === 'RARE'
              ? shortName(item)
              : words.name('bases', baseName(item)),
        kind: itemKind(item.base),
        rarity: rarityLook(item.rarity),
        ...pieceArt({
          isUnique: rarityLook(item.rarity) === 'unique',
          name: item.name,
          base: item.base
        }),
        facts,
        details: [...facts, ...runes],
        lines: inGame(item.lines),
        parts: {
          runes,
          runeLines: inGame(item.runeLines),
          base: inGame([...item.enchantLines, ...item.implicitLines]),
          own: inGame(item.explicitLines)
        },
        locked: null,
        pointable: wornItem(build, saved, slot) === item,
        noted,
        tip: { kind: 'item', item, runes: runesHere, worn: true, author }
      }
    }
  }, [source, build, selection, notes, worn, writtenArt, withOwn, t, l, words])
}

export type ShownGem = {
  id: string
  name: string
  image: ImageName | null
  /** Null when the file does not say it. */
  level: number | null
  quality: number
  enabled: boolean
  supports: readonly string[]
  pointable: boolean
  givenBy?: 'item' | 'ascendancy'
}

/** A gem or a support as the person reads it. `english` is the app's key: pictures, colours and
 *  calculated numbers go by it. */
export type NamedGem = {
  english: string
  name: string
  image: ImageName | null
  tip: TipSubject
}

export type ShownGemTips = Omit<ShownGem, 'supports'> & NamedGem & { supports: readonly NamedGem[] }

const EXAMPLE_SHOWN: readonly ShownGem[] = EXAMPLE_GEMS.map((gem) => ({
  ...gem,
  enabled: true,
  supports: gem.supports.map((support) => support.name),
  pointable: true
}))

export function useShownGems(): readonly ShownGemTips[] {
  const { t } = useText()
  const words = useGameWords()
  const source = usePoe2Preferences((state) => state.character)
  const build = useBuild((state) => state.build)
  const skillSetId = useBuild((state) => state.selection?.skillSetId)
  const notes = useAuthorNotes()
  return useMemo(() => {
    const shown = (gem: ShownGem): ShownGemTips => ({
      ...gem,
      english: gem.name,
      name: words.name('gems', gem.name),
      supports: gem.supports.map((support) => ({
        english: support,
        name: words.name('gems', support),
        image: gemImage(support),
        tip: { kind: 'gem', name: support, author: notes('gem', support, gem.name) }
      })),
      tip: {
        kind: 'gem',
        name: gem.name,
        level: gem.level,
        quality: gem.quality,
        supports: gem.supports,
        author: notes('gem', gem.name),
        ...(gem.givenBy && { givenBy: gem.givenBy }),
        ...(gem.enabled ? { worn: true } : { note: t('gemOff') })
      }
    })
    if (source !== 'build') {
      return EXAMPLE_SHOWN.map(shown)
    }
    if (!build || skillSetId === undefined) {
      return []
    }
    return gemsIn(build, skillSetId).map((gem) =>
      shown({
        ...gem,
        level: build.source.kind === 'planner' ? null : gem.level,
        image: gemImage(gem.name),
        pointable: skillSetId === build.sets.activeSkillSetId
      })
    )
  }, [source, build, skillSetId, notes, t, words])
}
