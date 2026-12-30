import type { PlanState } from '../../../../shared/poe2/plan'
import type { SwapCard as Card } from '../../../../shared/poe2/swap'
import { useExplosionName } from '../build/damage-skill'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { damageLabel } from '../swap/swap-words'
import { FEEL_TEXT } from './plan-words'

const NOTICED = 0.01

export type Ready = PlanState & { status: 'ready' }

/** From before the first step taken to after the last one. */
export function SoFar({ state }: { state: Ready }): React.JSX.Element | null {
  const { t, n } = useText()
  const explosionName = useExplosionName()
  const [first, last] = [state.steps[0], state.steps[state.taken - 1]]
  if (!first || !last) {
    return null
  }
  const parts = [
    [t(damageLabel(first)), first.before.damage, last.after.damage],
    [explosionName, first.explosion?.before, last.explosion?.after],
    [t('effectiveLife'), first.effectiveLife?.before, last.effectiveLife?.after]
  ] as const
  return (
    <div className="plan-so-far">
      <small>{t(state.taken === state.steps.length ? 'planInAll' : 'planSoFar')}</small>
      {parts.map(([name, before, after]) =>
        typeof before === 'number' && typeof after === 'number' ? (
          <div key={name}>
            <span>{name}</span>
            <span>{n(before)}</span>
            <Icon name="arrow" />
            <b>{n(after)}</b>
          </div>
        ) : null
      )}
    </div>
  )
}

const fell = (before?: number | null, after?: number | null): boolean =>
  typeof before === 'number' && typeof after === 'number' && after < before * (1 - NOTICED)

/** What no number of the card tells: it is said before them. */
export function FeelNotice({ card }: { card: Card }): React.JSX.Element | null {
  const { t, n } = useText()
  return card.feel && card.feel.length > 0 ? (
    <p className="swap-warning plan-notice">
      {card.gainIsSmall ? `${t('planSmallGain')} ` : null}
      {t('planFeel', {
        list: card.feel
          .map(({ sign, by }) =>
            t(FEEL_TEXT[sign], { n: n(Math.max(1, Math.round(Math.abs(by ?? 0) * 100))) })
          )
          .join(', ')
      })}
    </p>
  ) : null
}

/** The last step may trade some of what the others gave in excess: it is said before the numbers. */
export function StepNotices({ card }: { card: Card }): React.JSX.Element {
  const { t } = useText()
  const givesBack =
    fell(card.before.damage, card.after.damage) ||
    fell(card.explosion?.before, card.explosion?.after) ||
    fell(card.effectiveLife?.before, card.effectiveLife?.after)
  return (
    <>
      {givesBack ? <p className="swap-warning plan-notice">{t('planGivesBack')}</p> : null}
      <FeelNotice card={card} />
    </>
  )
}
