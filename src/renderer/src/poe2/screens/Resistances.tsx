import type { ResistanceId } from '../build/more-numbers'
import { useText } from '../i18n/use-text'
import { BuildNumber } from './BuildNumber'
import { numberOf, type NumbersFrom, type NumbersOwner } from './numbers-of'
import { StatValue } from './screen-parts'

const RESISTANCES = [
  'fire',
  'cold',
  'lightning',
  'chaos'
] as const satisfies readonly ResistanceId[]

/** The end of the row of numbers: how much is missing to the limit, or what the person has today. */
export function Resistances(props: {
  from: NumbersFrom
  character: NumbersOwner
  /** The person's, under the ones of the build. */
  today: NumbersOwner | null
}): React.JSX.Element | null {
  const { from, character, today } = props
  const { t } = useText()
  // What the file does not say is told beside the pieces.
  if (character.withoutItems) {
    return null
  }
  const isImmune = (id: ResistanceId): boolean =>
    id === 'chaos' && character.facts?.chaosImmune === true
  const about = (id: ResistanceId): string | null => {
    if (isImmune(id)) {
      return null
    }
    const value = character.stats[id]
    const now = today?.stats[id]
    if (id === 'chaos' && today?.facts?.chaosImmune) {
      return t('buildToday', { n: t('chaosImmune') })
    }
    if (now !== undefined) {
      return t('buildToday', { n: `${now}%` })
    }
    const { max, over } = character.more?.limits[id] ?? { max: null, over: 0 }
    if (value === undefined || max === null) {
      return null
    }
    const left = max - value
    return over > 0
      ? t('overLimit', { n: over })
      : left <= 0
        ? t('atLimit')
        : left === 1
          ? t('playLeftOne')
          : t('playLeft', { n: left })
  }
  return (
    <>
      {RESISTANCES.map((id) => {
        const value = character.stats[id]
        const max = character.more?.limits[id]?.max ?? null
        const isFull = isImmune(id) || (value !== undefined && max !== null && value >= max)
        const said = about(id)
        return (
          <BuildNumber
            key={id}
            icon={id}
            label={t(id)}
            target={`stat:${id}`}
            hint={isImmune(id) ? t('chaosImmuneWhy') : undefined}
            value={value}
            of={numberOf(from)}
            ofBuild={from.whose === 'goal'}
            state={
              isImmune(id)
                ? 'full'
                : value === undefined
                  ? undefined
                  : value < 0
                    ? 'below-zero'
                    : isFull
                      ? 'full'
                      : // Chaos has no level everyone wants.
                        id === 'chaos'
                        ? undefined
                        : 'short'
            }
            note={
              said ? <small data-full={(isFull && !today) || undefined}>{said}</small> : undefined
            }
          >
            <StatValue stat={id} of={character} />
          </BuildNumber>
        )
      })}
    </>
  )
}
