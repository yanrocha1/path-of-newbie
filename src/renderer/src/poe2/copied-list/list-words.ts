import type { CopiedReason, ListedCopy, ToughnessPart } from '../../../../shared/poe2/copied-item'
import { ENGLISH_WORDS, type GameWords } from '../../../../shared/poe2/game-language'
import type { OwnSlot } from '../../../../shared/poe2/live'
import { sayCopied } from '../copied-item/copied-words'
import { sayAlone } from '../copied-item/alone-words'
import { GIVES, sayReasons } from '../copied-item/reason-words'
import { shortName } from '../copied-item/short-name'
import type { Poe2Texts } from '../i18n/texts'
import { SLOT_WORDS } from '../live/slot-words'
import { NUMBER_LOOKS } from '../swap/number-looks'

type Names = Pick<GameWords, 'name'>

/** Less than this nobody feels, as in the order itself. */
const FELT = 0.01

const inside = (label: string): string => label.charAt(0).toLowerCase() + label.slice(1)

const listOf = (names: readonly string[], { l }: Poe2Texts): string =>
  new Intl.ListFormat(l({ pt: 'pt-BR', en: 'en-US' })).format(names)

/** What moved it, in the words of the game: "life" only when it is the life itself. */
function sayToughness(by: readonly ToughnessPart[], texts: Poe2Texts): string {
  const { t } = texts
  const named = (part: ToughnessPart): string => inside(t(NUMBER_LOOKS[part][0]))
  const resists = by.filter((part) => part !== 'life' && part !== 'shield')
  const parts = [
    ...(by.includes('life') ? [t('listLife')] : []),
    ...(resists.length > 1 ? [t('listResists')] : resists.map(named))
  ]
  return parts.length > 0
    ? listOf(parts, texts)
    : by.includes('shield')
      ? named('shield')
      : inside(t('effectiveLife'))
}

/** Damage and what they can take first, and then the other numbers of its card. */
function changesOf(
  { damage, toughness, toughnessBy, reasons, result }: ListedCopy,
  isBetter: boolean,
  texts: Poe2Texts,
  words: Names
): readonly string[] {
  const { t } = texts
  const sign = isBetter ? 1 : -1
  const damageOfMinion = reasons.some((one) => one.is === 'number' && one.minion)
  const skill = result?.damageSkill
  const word = skill
    ? inside(t('numbersSkill', { skill: words.name('gems', skill) }))
    : damageOfMinion
      ? inside(t('swapOfMinion', { what: t('listDamage') }))
      : t('listDamage')
  const isTougher = (toughness ?? 0) * sign >= FELT
  const said: readonly string[] = isTougher ? toughnessBy : []
  const main = [
    ...((damage ?? 0) * sign >= FELT ? [word] : []),
    ...(isTougher ? [sayToughness(toughnessBy, texts)] : [])
  ]
  const others = reasons.flatMap((one) =>
    one.is === 'number' &&
    one.better === isBetter &&
    one.what !== 'damage' &&
    one.what !== 'effectiveLife' &&
    !said.includes(one.what)
      ? [inside(t(NUMBER_LOOKS[one.what][0]))]
      : []
  )
  return [...main, ...others]
}

type Mend = Extract<CopiedReason, { is: 'mend' }>

/** What the item does, in one short sentence. */
export function sayGives(item: ListedCopy, texts: Poe2Texts, words: Names = ENGLISH_WORDS): string {
  const { t } = texts
  const [more, other] = changesOf(item, true, texts, words)
  const [less] = changesOf(item, false, texts, words)
  const short = listOf(
    item.lacks.map((need) => t(GIVES_NEED[need])),
    texts
  )
  const solved = item.reasons.find((one): one is Mend => one.is === 'mend' && one.left === 0)
  const mends = solved && t('listMends', { what: t(GIVES_NEED[solved.what]) })
  const gives = mends
    ? more
      ? t('listMendsMore', { mends, what: more })
      : mends
    : more
      ? other && !less && !short
        ? t('listMoreTwo', { what: more, other })
        : t('listMore', { what: more })
      : null
  // A piece or a skill stops without it, and that weighs more than a number that goes down.
  if (short) {
    return gives
      ? t('listShort', { more: gives, what: short })
      : t('listOnlyShort', { what: short })
  }
  return gives
    ? less
      ? t('listMoreLess', { more: gives, what: less })
      : gives
    : less
      ? t('listLess', { what: less })
      : t('listGood')
}

const GIVES_NEED = {
  str: GIVES.str[0],
  dex: GIVES.dex[0],
  int: GIVES.int[0],
  spirit: GIVES.spirit[0]
} as const

function sayWhyNot({ result, head }: ListedCopy, texts: Poe2Texts): string {
  if (!result) {
    return texts.t('listComparingOne')
  }
  if (result.alone) {
    // What the build asks there is of its card: here only what is missing to compare it.
    return sayAlone({ ...result.alone, meets: null }, texts).text
  }
  const { answer, text } = sayCopied({ result }, texts)
  return text || answer || (head.name ?? '')
}

/** The one line of an item: what it does, or why it has no place in the order. */
export function sayOf(item: ListedCopy, texts: Poe2Texts, words: Names = ENGLISH_WORDS): string {
  const { t } = texts
  const { group, result } = item
  switch (group) {
    case 'gives':
    case 'takes':
      return result?.answer === 'with-runes'
        ? t('listRunes', { gives: sayGives(item, texts, words) })
        : sayGives(item, texts, words)
    case 'later': {
      const gives = inside(sayGives(item, texts, words))
      const level = result?.needs.find((one) => one.is === 'level')
      return level ? t('listAtLevel', { n: level.asks, gives }) : t('listOnceAble', { gives })
    }
    case 'nothing':
      return t('copiedNotBetter')
    case 'other-set':
      return t('listOtherSet')
    case 'worn':
      return t('copiedSame')
    case 'not-for':
      return t('copiedOtherBuild')
    case 'waiting':
      return t('listComparingOne')
    case 'cannot-tell':
      return sayWhyNot(item, texts)
  }
}

/** How much of each, for whoever opens the item. */
export function sayNumbers(
  { damage, toughness, result }: ListedCopy,
  { t, n }: Poe2Texts,
  words: Names = ENGLISH_WORDS
): string {
  const by = (share: number | null): string | null =>
    share === null || Math.abs(share) < FELT
      ? null
      : `${share > 0 ? '+' : '−'}${n(Math.round(Math.abs(share) * 100))}`
  const [more, life] = [by(damage), by(toughness)]
  const skill = result?.damageSkill
  const ofDamage =
    more &&
    (skill
      ? t('listSkillDamageBy', { n: more, skill: words.name('gems', skill) })
      : t('listDamageBy', { n: more }))
  return [ofDamage, life && t('listLifeBy', { n: life })].filter(Boolean).join(' · ')
}

const isOwnSlot = (slot: string): slot is OwnSlot => slot in SLOT_WORDS

export function sayPlace({ place }: ListedCopy, { t }: Poe2Texts): string | null {
  return place && isOwnSlot(place.slot) ? t(SLOT_WORDS[place.slot]) : null
}

/** The piece of the person that would come off. */
export function sayInstead(item: ListedCopy, { t }: Poe2Texts): string | null {
  const { place, rank } = item
  if (!place || rank === null) {
    return null
  }
  if (!place.out) {
    return t('listInEmpty')
  }
  const name = shortName(place.out)
  const said = place.outToo
    ? t('listInsteadBoth', { name, other: shortName(place.outToo) })
    : t('listInstead', { name })
  return place.emptyHand ? `${said}, ${t('listEmptyHand')}` : said
}

/** What its own card warns of: what they would be short of with it, and what the numbers leave out. */
export function sayWarnings(
  { result, rank, reasons }: ListedCopy,
  texts: Poe2Texts
): string | null {
  const lacks = [...(result?.needs ?? []), ...reasons].filter(({ is }) => is === 'lack')
  const said = sayReasons(lacks, texts).map(({ label }) => label)
  const unsure = rank !== null && result?.unsure ? [texts.t('copiedUnsure')] : []
  return [...said, ...unsure].join(' · ') || null
}

/** One heading for both rings and for both hands of a set. */
export function placeGroup({ place }: ListedCopy, { t }: Poe2Texts): string {
  const slot = place?.slot ?? ''
  return slot.startsWith('Ring')
    ? t('listRings')
    : isOwnSlot(slot)
      ? t(SLOT_WORDS[slot])
      : t('listApart')
}
