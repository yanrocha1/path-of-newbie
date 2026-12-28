import type { CSSProperties } from 'react'
import type { ResistanceId } from '../build/more-numbers'
import { useCheckedClass } from '../check-up/check-light'
import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlightNumber } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { NumberChange } from '../motion/NumberChange'
import { LivingIcon } from '../shell/LivingIcon'
import { numberOf, useNumbersOf, type NumbersFrom, type NumbersOwner } from './numbers-of'
import { StatValue } from './screen-parts'
import '../styles/poe2-vitals.css'

const RESISTANCES = [
  ['fire', '#ff945e'],
  ['cold', '#84dfeb'],
  ['lightning', '#f6d77b'],
  ['chaos', '#d7a2ff']
] as const satisfies readonly (readonly [ResistanceId, string])[]

const OF_BUILD: NumbersFrom = { whose: 'goal' }

type ResistanceState = 'below-zero' | 'short' | 'full' | 'unknown'

/** Chaos has no level everyone wants, so only below zero does it count as short. */
function stateOf(id: ResistanceId, value: number | undefined, max: number | null): ResistanceState {
  if (value === undefined) {
    return 'unknown'
  }
  if (value < 0) {
    return 'below-zero'
  }
  return id !== 'chaos' && max !== null && value < max ? 'short' : 'full'
}

function Resistance(props: {
  id: ResistanceId
  tone: string
  from: NumbersFrom
  character: NumbersOwner
}): React.JSX.Element {
  const { t, n } = useText()
  const { id, from, character } = props
  // The conversation and the check-up speak of the build.
  const isGoal = from.whose === 'goal'
  const pointedAt = useHighlightNumber(`stat:${id}`)
  const number = isGoal ? pointedAt : null
  const lit = useCheckedClass(`stat:${id}`)
  const checked = isGoal ? lit : ''
  const value = character.stats[id]
  const { max, over } = character.more?.limits[id] ?? { max: null, over: 0 }
  const state = stateOf(id, value, max)
  const said =
    value === undefined || max === null
      ? null
      : over > 0
        ? t('overLimit', { n: over })
        : value < max && state !== 'full'
          ? t('resistanceShort', { n: max - value })
          : value < max
            ? t('resistanceOf', { n: max })
            : t('atLimit')
  return (
    <div
      className={`resistance ${number === null ? checked : 'lit'}`.trim()}
      data-state={state}
      data-gesture={state === 'short' || state === 'below-zero' ? 'heat' : undefined}
      style={{ '--tone': props.tone } as CSSProperties}
    >
      <span>
        <LivingIcon name={id} size={20} />
        <NumberChange value={value} of={numberOf(from)} n={n} />
      </span>
      <small>{t(id)}</small>
      <b>
        <StatValue stat={id} of={character} />
      </b>
      {said ? <em>{said}</em> : null}
      <HighlightMark number={number} />
    </div>
  )
}

/** In one line under the pieces. */
export function Resistances({ from = OF_BUILD }: { from?: NumbersFrom }): React.JSX.Element | null {
  const { t } = useText()
  const { character } = useNumbersOf(from)
  // What the file does not say is told beside the pieces.
  if (!character || character.withoutItems) {
    return null
  }
  return (
    <section className="resistances" aria-label={t('resistances')}>
      {RESISTANCES.map(([id, tone]) => (
        <Resistance key={id} id={id} tone={tone} from={from} character={character} />
      ))}
    </section>
  )
}
