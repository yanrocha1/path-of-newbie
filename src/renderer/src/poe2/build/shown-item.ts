import type { Poe2BuildItem } from '../../../../shared/poe2/build'
import type { PictureKey } from '../../../../shared/poe2/game-pictures'
import type { GameWords } from '../../../../shared/poe2/game-language'
import { itemName } from '../game-tip/item-tip'
import type { TipSubject } from '../game-tip/tip-view'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import type { ImageName } from '../shell/item-images'
import {
  baseName,
  itemKind,
  rarityLook,
  shortName,
  type ItemKind,
  type RarityLook
} from './item-look'
import { NO_ART, pieceArt } from './piece-art'

export type PieceParts = {
  /** Names of the runes, then what they give. */
  runes: readonly string[]
  runeLines: readonly string[]
  base: readonly string[]
  own: readonly string[]
}

export const NO_PARTS: PieceParts = { runes: [], runeLines: [], base: [], own: [] }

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
  /** What a place the author only wrote about goes by: the name in their words, or where to read them. */
  wanted?: string
  /** The build's author wrote about this place. */
  noted?: boolean
  /** What the author wrote, for a place where the file names no piece. */
  author?: readonly string[]
}

const RARITY_TEXT = {
  normal: 'rarityNormal',
  magic: 'rarityMagic',
  rare: 'rarityRare',
  unique: 'rarityUnique'
} as const satisfies Record<RarityLook, TextKey>

/** A place with nothing to show; `why` says what is known of it. */
export const emptyPlace = (slotName: string, why: string): ShownItem => ({
  slotName,
  name: null,
  shortName: null,
  kind: null,
  rarity: null,
  ...NO_ART,
  facts: [],
  details: [],
  lines: [],
  parts: NO_PARTS,
  locked: why,
  pointable: false,
  tip: null
})

/** One piece as the screens read it, the build's or the person's. */
export function pieceShown(
  { t, words }: { readonly t: Poe2Texts['t']; readonly words: GameWords },
  item: Poe2BuildItem,
  about: Pick<ShownItem, 'slotName' | 'pointable'> & {
    readonly runes?: readonly string[]
    readonly author?: readonly string[]
    /** On the person now. */
    readonly mine?: boolean
  }
): ShownItem {
  const { slotName, pointable, runes: runesHere = [], author = [], mine } = about
  const runes = runesHere.map((rune) => words.name('bases', rune))
  const inGame = (lines: readonly string[]): readonly string[] => words.lines(lines)
  const rarity = rarityLook(item.rarity)
  const isUnique = rarity === 'unique'
  const facts = [
    ...(item.base === item.name ? [] : [words.name('bases', item.base)]),
    t(RARITY_TEXT[rarity]),
    ...(item.itemLevel ? [t('itemLevel', { n: item.itemLevel })] : []),
    ...(item.levelReq ? [t('needsLevel', { n: item.levelReq })] : []),
    ...(item.quality ? [t('quality', { n: item.quality })] : []),
    ...(item.corrupted ? [t('corrupted')] : [])
  ]
  return {
    slotName,
    name: itemName(item, { words }),
    shortName: isUnique
      ? itemName(item, { words })
      : item.rarity === 'RARE'
        ? shortName(item)
        : words.name('bases', baseName(item)),
    kind: itemKind(item.base),
    rarity,
    ...pieceArt({ isUnique, name: item.name, base: item.base }),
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
    pointable,
    noted: author.length > 0,
    tip: { kind: 'item', item, runes: runesHere, worn: true, ...(mine && { mine }), author }
  }
}
