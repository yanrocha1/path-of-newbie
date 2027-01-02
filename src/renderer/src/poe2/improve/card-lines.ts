import type { SwapCard } from '../../../../shared/poe2/swap'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import type { TableLine } from '../shopping/Showcase'
import { damageLabel } from '../swap/swap-words'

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
