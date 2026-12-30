import type { ImproveAbout, ImproveStep, ShortResistance } from '../../../../shared/poe2/improve'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { SwapCard } from '../../../../shared/poe2/swap'
import { placeOf } from '../../../../shared/poe2/live/worn-place'
import type { ItemKind } from '../../../../shared/poe2/build/item-kinds'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { swapTitle, thePiece } from '../shopping/improve-words'
import { ATTRIBUTE_TEXT } from '../swap/SwapSides'
import { pieceName } from '../swap/piece-in-game'
import type { TableLine } from '../shopping/Showcase'
import { damageLabel } from '../swap/swap-words'

export type StepWords = {
  readonly title: readonly [string, string]
  readonly text: string
  /** Beside its name among the others. */
  readonly short: string
}

/** Below this nobody feels it. */
const NOTICED = 0.005

export type Known = {
  readonly texts: Poe2Texts
  readonly words: GameWords
  /** The name of a point of the tree; null while it is read. */
  readonly pointName: (id: number) => string | null
  readonly kindIn: (slot: string) => ItemKind | null
  readonly list: (names: readonly string[]) => string
}

export const theSlot = (slot: string, { texts, kindIn }: Known): string => {
  const place = placeOf(slot)
  return place ? thePiece(place, kindIn(slot), texts) : slot
}

const missing = ({ now, cap }: ShortResistance): number => cap - now

const share = (pair: { before: number | null; after: number | null } | null | undefined) =>
  pair && pair.before && pair.after !== null ? pair.after / pair.before - 1 : 0

function gains(card: SwapCard): { damage: number; life: number } {
  return {
    damage: share({ before: card.before.damage, after: card.after.damage }),
    life: share(card.effectiveLife)
  }
}

/** The change itself, by the piece that says the most of it. */
function planTitle(card: SwapCard, known: Known): readonly [string, string] {
  const { texts, words } = known
  // The way to a point comes before it: the last one is what it is for.
  const isWay = (kind: string | undefined): boolean => kind === 'point' || kind === 'attribute'
  const main = card.in.find(({ kind }) => !isWay(kind)) ?? card.in.at(-1) ?? card.out[0]
  if (!main) {
    return [texts.t('foundPoint'), '']
  }
  const name = main.attribute
    ? texts.t(ATTRIBUTE_TEXT[main.attribute])
    : pieceName(main, main.kind ?? 'point', words)
  const key: TextKey =
    main.kind === 'quality' ? 'foundQuality' : isWay(main.kind) ? 'foundTake' : 'foundPut'
  return swapTitle(key, name, texts)
}

function planWords(card: SwapCard, known: Known): StepWords {
  const { t, n } = known.texts
  const { damage, life } = gains(card)
  const isHarder = damage > NOTICED
  const isTougher = life > NOTICED
  const support = card.in.length === 1 && card.in[0]?.kind === 'support' ? card.in[0].skill : null
  const why = t(
    isHarder && isTougher
      ? 'foundBoth'
      : isHarder
        ? life < -NOTICED
          ? 'foundHarderLess'
          : 'foundHarder'
        : isTougher
          ? damage < -NOTICED
            ? 'foundTougherLess'
            : 'foundTougher'
          : 'foundMends'
  )
  const by = (share: number): string => n(share * 100, share < 0.1 ? 1 : 0)
  return {
    title: planTitle(card, known),
    text: [support && t('foundSupportIn', { skill: known.words.name('gems', support) }), why]
      .filter(Boolean)
      .join(' '),
    short:
      isHarder && damage >= life
        ? `${by(damage)}% ${t('damageShort').toLowerCase()}`
        : isTougher
          ? `${by(life)}% ${t('life').toLowerCase()}`
          : t('foundFree')
  }
}

export function stepWords(step: ImproveStep, known: Known): StepWords {
  const { texts, words, list } = known
  const { t, n } = texts
  switch (step.kind) {
    case 'resistance': {
      const [worst] = step.low
      const names = list(step.low.map(({ element }) => t(element).toLowerCase()))
      return {
        title: swapTitle('foundRaise', t('foundElement', { what: names }), texts),
        text: t('foundResistanceText'),
        short: worst
          ? t('foundElementShort', { n: missing(worst), what: t(worst.element).toLowerCase() })
          : ''
      }
    }
    case 'attribute': {
      const what = t(ATTRIBUTE_TEXT[step.attribute])
      const asks = { now: n(step.now), need: n(step.need) }
      const by = !step.by
        ? null
        : 'gem' in step.by
          ? words.name('gems', step.by.gem)
          : theSlot(step.by.slot, known)
      return {
        title: swapTitle('foundGet', what, texts),
        text: by ? t('foundAttributeBy', { ...asks, by }) : t('foundAttributeText', asks),
        short: `${n(Math.ceil(step.need - step.now))} ${what.toLowerCase()}`
      }
    }
    case 'spirit': {
      const off = list(step.off.map((name) => words.name('gems', name)))
      return {
        title: swapTitle('foundGet', t('swapSpirit'), texts),
        text: [
          t('foundSpiritText', { n: n(step.short) }),
          off ? t('foundSpiritOff', { list: off }) : ''
        ]
          .join(' ')
          .trim(),
        short: `${n(step.short)} ${t('swapSpirit')}`
      }
    }
    case 'empty':
      return {
        title: swapTitle('foundMissing', theSlot(step.slot, known), texts),
        text: t('foundEmptyText'),
        short: t('foundEmptyShort')
      }
    case 'charm':
      return {
        title: swapTitle('foundMissing', t('foundOneCharm'), texts),
        text: t('foundCharmText'),
        short: t('foundEmptyShort')
      }
    case 'socket':
      return {
        title: swapTitle('foundMissing', t('foundJewel'), texts),
        text: t('foundSocketText'),
        short: t('foundEmptyShort')
      }
    case 'point': {
      const to = step.to === null || step.to === step.point ? null : known.pointName(step.to)
      return {
        title: swapTitle('foundTake', known.pointName(step.point) ?? t('foundPoint'), texts),
        text: to ? t('foundPointTo', { name: to }) : t('foundPointText'),
        short: t('foundFree')
      }
    }
    case 'plan':
      return planWords(step.card, known)
    case 'piece':
      return {
        title: swapTitle('improveSwap', theSlot(step.buy.slot, known), texts),
        text: '',
        short: ''
      }
  }
}

/** Every number that goes up or down, and none that stays. */
export function cardLines(card: SwapCard, { t, n }: Poe2Texts): readonly TableLine[] {
  const { before, after, effectiveLife, chaosImmune } = card
  const rows: readonly (readonly [TextKey, number | null, number | null, string])[] = [
    [damageLabel(card), before.damage, after.damage, ''],
    ['effectiveLife', effectiveLife?.before ?? null, effectiveLife?.after ?? null, ''],
    ['life', before.life, after.life, ''],
    ['shield', before.shield, after.shield, ''],
    ...(['fire', 'cold', 'lightning', 'chaos'] as const)
      .filter((stat) => stat !== 'chaos' || !chaosImmune)
      .map((stat) => [stat, before[stat], after[stat], '%'] as const)
  ]
  return rows.flatMap(([name, was, is, unit]) =>
    was === null || is === null || Math.round(was) === Math.round(is)
      ? []
      : [
          {
            name: t(name),
            now: `${n(was)}${unit}`,
            after: `${n(is)}${unit}`,
            turn: is > was ? ('better' as const) : ('worse' as const)
          }
        ]
  )
}

/** What the answer does not know, so that nobody takes it for more. */
export function aboutWords(
  { unknownDamage, skill, unsure, missed }: ImproveAbout,
  { texts, words, list }: Known
): readonly string[] {
  const { t } = texts
  const WHAT = {
    attribute: 'foundAttributes',
    spirit: 'swapSpirit',
    resistance: 'foundResistances'
  } as const
  return [
    ...(unknownDamage
      ? [skill ? t('foundNoDamage', { skill: words.name('gems', skill) }) : t('foundNoDamageAny')]
      : []),
    ...(unsure.length > 0
      ? [t('foundUnsure', { what: list(unsure.map((one) => t(WHAT[one]))) })]
      : []),
    ...(missed ? [t('foundMissed')] : [])
  ]
}
