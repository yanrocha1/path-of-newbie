import type { ImproveAbout, ImproveStep } from '../../../../shared/poe2/improve'
import { askedResistances, shortAtBest } from '../../../../shared/poe2/improve/piece-steps'
import { goldFor } from '../../../../shared/poe2/improve/respec-gold'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { SwapCard } from '../../../../shared/poe2/swap'
import { mainPiece } from '../../../../shared/poe2/swap/main-piece'
import { placeOf } from '../../../../shared/poe2/live/worn-place'
import type { ItemKind } from '../../../../shared/poe2/build/item-kinds'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { swapTitle, thePiece } from '../shopping/improve-words'
import { OF_ELEMENT } from '../swap/number-looks'
import { ATTRIBUTE_TEXT } from '../swap/SwapSides'
import { pieceName } from '../swap/piece-in-game'
import type { TableLine } from '../shopping/Showcase'
import { SLOT_WORDS } from '../live/slot-words'
import { damageLabel } from '../swap/swap-words'

export type StepWords = {
  readonly title: readonly [string, string]
  readonly text: string
  /** Beside its name among the others. */
  readonly short: string
  /** Under its name there. */
  readonly cost?: string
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

/** English says whose the piece is: never the person's when it is of the build. */
export const theSlot = (
  slot: string,
  { texts, kindIn }: Known,
  of: ImproveAbout['of'] = 'person'
): string => {
  const place = placeOf(slot)
  const piece = place ? thePiece(place, kindIn(slot), texts) : slot
  return of === 'person' ? piece : piece.replace(/^your /, 'the ')
}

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
  const main = mainPiece(card)
  if (!main) {
    return [texts.t('foundPoint'), '']
  }
  const name = main.attribute
    ? texts.t(ATTRIBUTE_TEXT[main.attribute])
    : pieceName(main, main.kind ?? 'point', words)
  const key: TextKey =
    main.kind === 'quality'
      ? 'foundQuality'
      : main.kind === 'point' || main.kind === 'attribute'
        ? 'foundTake'
        : 'foundPut'
  return swapTitle(key, name, texts)
}

function planWords(card: SwapCard, known: Known, level: number | null): StepWords {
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
  const back = card.points?.back ?? 0
  const gold = goldFor(back, level)
  const price = gold === null ? t('foundCostsGold') : t('foundCostsUpTo', { gold: n(gold) })
  return {
    title: planTitle(card, known),
    text: [
      support && t('foundSupportIn', { skill: known.words.name('gems', support) }),
      why,
      back > 0 && t(back === 1 ? 'foundGivesOneBack' : 'foundGivesBack', { n: back, price })
    ]
      .filter(Boolean)
      .join(' '),
    short:
      isHarder && damage >= life
        ? `${by(damage)}% ${t('damageShort').toLowerCase()}`
        : isTougher
          ? `${by(life)}% ${t('life').toLowerCase()}`
          : back > 0
            ? ''
            : t('foundFree'),
    ...(back > 0 && { cost: price })
  }
}

/** From the best case to what the app counted. */
const shortRange = (short: number, maybe: number | undefined, { n }: Poe2Texts): string =>
  maybe ? `${n(Math.ceil(short - maybe))}–${n(Math.ceil(short))}` : n(Math.ceil(short))

const maybeWords = (maybe: number | undefined, { t, n }: Poe2Texts): string =>
  maybe ? t('rewardsMayGive', { n: n(maybe) }) : ''

export function stepWords(
  step: ImproveStep,
  known: Known,
  of: ImproveAbout['of'] = 'person',
  { level, withoutPieces }: Partial<Pick<ImproveAbout, 'level' | 'withoutPieces'>> = {}
): StepWords {
  const { texts, words, list } = known
  const { t, n } = texts
  switch (step.kind) {
    case 'resistance': {
      const asked = askedResistances(step)
      const [worst] = asked
      const names = list(asked.map(({ element }) => t(OF_ELEMENT[element])))
      const isOne = asked.length === 1
      const isBelowZero = worst !== undefined && worst.enough < worst.cap
      return {
        title: swapTitle(
          isOne ? 'foundRaise' : 'foundRaiseSome',
          t(isOne ? 'foundElement' : 'foundElements', { what: names }),
          texts
        ),
        text: [
          t(isBelowZero ? 'foundResistanceBelow' : 'foundResistanceText', { what: names }),
          maybeWords(worst?.maybe, texts)
        ]
          .filter(Boolean)
          .join(' '),
        short: worst
          ? isBelowZero
            ? `${n(worst.now)}%`
            : t('foundElementShort', {
                n: shortRange(worst.enough - worst.now, worst.maybe, texts)
              })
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
          : theSlot(step.by.slot, known, of)
      return {
        title: swapTitle('foundGet', what, texts),
        text: step.maybe
          ? [
              t(by ? 'foundAttributeCountedBy' : 'foundAttributeCounted', {
                ...asks,
                by: by ?? ''
              }),
              maybeWords(step.maybe, texts)
            ].join(' ')
          : by
            ? t(of === 'person' ? 'foundAttributeBy' : 'foundBuildAttributeBy', { ...asks, by })
            : t(of === 'person' ? 'foundAttributeText' : 'foundBuildAttribute', asks),
        short: `${shortRange(step.need - step.now, step.maybe, texts)} ${what.toLowerCase()}`
      }
    }
    case 'spirit': {
      const off = list(step.off.map((name) => words.name('gems', name)))
      return {
        title: swapTitle('foundGet', t('swapSpirit'), texts),
        text: [
          step.maybe
            ? t('foundSpiritSome', { least: n(shortAtBest(step)), n: n(step.short) })
            : t('foundSpiritText', { n: n(step.short) }),
          maybeWords(step.maybe, texts),
          off ? t('foundSpiritOff', { list: off }) : ''
        ]
          .filter(Boolean)
          .join(' '),
        short: `${shortRange(step.short, step.maybe, texts)} ${t('swapSpirit')}`
      }
    }
    case 'empty':
      return {
        title: swapTitle('foundMissing', theSlot(step.slot, known, of), texts),
        text: t(step.said ? 'foundEmptySaid' : 'foundEmptyText'),
        short: t('foundEmptyShort')
      }
    case 'copy': {
      const [slot] = step.slots
      return {
        title: swapTitle(
          'foundCopy',
          step.slots.length === 1 && slot ? t(SLOT_WORDS[slot]) : t('foundYourPieces'),
          texts
        ),
        text: t(withoutPieces ? 'foundCopyText' : 'foundCopyOther'),
        short: t('foundCopyShort', { n: step.slots.length })
      }
    }
    case 'charm':
      return {
        title: swapTitle('foundMissing', t('foundOneCharm'), texts),
        text: t('foundCharmText'),
        short: t('foundEmptyShort')
      }
    case 'socket': {
      const isOne = step.count === 1
      const many = { n: step.count }
      return {
        title: swapTitle(
          isOne ? 'foundMissing' : 'foundMissingMany',
          t(isOne ? 'foundJewel' : 'foundJewels', many),
          texts
        ),
        text: t(isOne ? 'foundSocketText' : 'foundSocketsText', many),
        short: t('foundEmptyShort')
      }
    }
    case 'point': {
      const to = step.to === null || step.to === step.point ? null : known.pointName(step.to)
      return {
        title: swapTitle('foundTake', known.pointName(step.point) ?? t('foundPoint'), texts),
        text: to ? t('foundPointTo', { name: to }) : t('foundPointText'),
        short: t('foundFree')
      }
    }
    case 'plan': {
      const words = planWords(step.card, known, level ?? null)
      return of === 'person' ? { ...words, text: `${words.text} ${t('swapOfBuild')}` } : words
    }
    case 'piece':
      return {
        title: swapTitle('improveSwap', theSlot(step.buy.slot, known, of), texts),
        text: '',
        short: ''
      }
  }
}

const RESISTANCES = ['fire', 'cold', 'lightning', 'chaos'] as const

/** Without the pieces the engine counts the resistances of nobody: the card does not say them. */
export const withoutResistances = (card: SwapCard): SwapCard => {
  const hidden = { fire: null, cold: null, lightning: null, chaos: null }
  return {
    ...card,
    before: { ...card.before, ...hidden },
    after: { ...card.after, ...hidden },
    worse: card.worse?.filter(({ what }) => !RESISTANCES.some((one) => one === what)) ?? null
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
    ...RESISTANCES.filter((stat) => stat !== 'chaos' || !chaosImmune).map(
      (stat) => [stat, before[stat], after[stat], '%'] as const
    )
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
  { of, unknownDamage, withoutWeapon, skill, unsure, missed, withoutPieces }: ImproveAbout,
  { texts, words, list }: Known
): readonly string[] {
  const { t } = texts
  const WHAT = {
    attribute: 'foundAttributes',
    spirit: 'swapSpirit',
    resistance: 'foundResistances'
  } as const
  return [
    ...(of === 'build' ? [t('swapOfBuild')] : []),
    ...(withoutPieces ? [t('foundWithoutPieces')] : []),
    ...(unknownDamage
      ? [
          skill
            ? t(withoutWeapon ? 'foundNoWeapon' : 'foundNoDamage', {
                skill: words.name('gems', skill)
              })
            : t(withoutWeapon ? 'foundNoWeaponAny' : 'foundNoDamageAny')
        ]
      : []),
    ...(unsure.length > 0
      ? [t('foundUnsure', { what: list(unsure.map((one) => t(WHAT[one]))) })]
      : []),
    ...(missed ? [t('foundMissed')] : [])
  ]
}
