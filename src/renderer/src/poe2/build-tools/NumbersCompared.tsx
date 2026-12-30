import { useMemo } from 'react'
import { HERALD_OF_CHAYULA } from '../../../../shared/poe2/engine/herald-estimate'
import type { NumbersTable } from '../../../../shared/poe2/build-tools'
import { pathTable, type PathNumbers, type PathRow } from '../../../../shared/poe2/paths'
import { sayUnknownDamage } from '../build/number-facts-words'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { TABLE_LOOKS } from './number-names'
import { useNumberText, type NumberText } from './number-text'

/** What the two sides are called, when they are not just before and now. */
type Heads = { readonly before: string; readonly after: string }

function Rows(props: { rows: readonly PathRow[]; say: NumberText }): React.JSX.Element {
  const { rows, say } = props
  return (
    <tbody>
      {rows.map(({ id, before, cells }) => (
        <tr key={id}>
          <th scope="row">
            <span>
              <Icon name={TABLE_LOOKS[id][1]} />
              {say.label(id)}
            </span>
          </th>
          <td className={cells.length > 0 ? 'was' : before === null ? 'unknown' : undefined}>
            {say.value(id, before)}
          </td>
          {cells.map(({ value, change, tone }, at) => {
            const difference = <span data-change={tone ?? undefined}>{say.change(id, change)}</span>
            return cells.length === 1 ? (
              [
                <td key="then" className={value === null ? 'unknown' : undefined}>
                  {say.value(id, value)}
                </td>,
                <td key="difference">{difference}</td>
              ]
            ) : (
              <td key={at} className={value === null ? 'unknown' : undefined}>
                {say.value(id, value)}
                <small>{difference}</small>
              </td>
            )
          })}
        </tr>
      ))}
    </tbody>
  )
}

function Numbers(props: {
  rows: readonly PathRow[]
  say: NumberText
  options: readonly PathNumbers[]
  heads?: Heads
}): React.JSX.Element {
  const { rows, say, options, heads } = props
  const { t } = useText()
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">{t('numbersWhat')}</th>
            <th scope="col">{heads?.before ?? t('before')}</th>
            {options.length === 1 ? (
              <>
                <th scope="col">{heads?.after ?? t('numbersNow')}</th>
                <th scope="col">{t('numbersDifference')}</th>
              </>
            ) : (
              options.map(({ draft, name }, at) => (
                <th key={draft} scope="col">
                  {name || t('numbersOption', { n: at + 1 })}
                </th>
              ))
            )}
          </tr>
        </thead>
        <Rows rows={rows} say={say} />
      </table>
    </div>
  )
}

/** Whose the numbers are, how they were calculated, and where an option was calculated otherwise. */
function Notes({ table: { now, options } }: { table: NumbersTable }): React.JSX.Element {
  const { t, n } = useText()
  const words = useGameWords()
  const { of, level, penalty } = now
  const said = [
    of === 'person'
      ? t('numbersOfPerson')
      : of === 'new'
        ? t('numbersOfNew')
        : now.name
          ? t('numbersOfBuild', { name: now.name })
          : '',
    ...(level === null ? [] : [t('numbersLevel', { n: n(level) })]),
    penalty === null ? t('numbersPenaltyUnknown') : t('numbersPenalty', { n: n(penalty) })
  ]
  for (const [at, option] of options.entries()) {
    const name = option.name || t('numbersOption', { n: at + 1 })
    if (option.level !== null && option.level !== level) {
      said.push(t('numbersLevelIn', { name, n: n(option.level) }))
    }
    if (option.penalty !== null && option.penalty !== penalty) {
      said.push(t('numbersPenaltyIn', { name, n: n(option.penalty) }))
    }
    if (option.skill && option.skill !== now.skill) {
      said.push(t('numbersSkillIn', { name, skill: words.name('gems', option.skill) }))
    }
  }
  for (const { values, unknownDamage, skill } of [now, ...options]) {
    const about = values.explosion_dps
      ? t('numbersEstimate', { skill: words.name('gems', HERALD_OF_CHAYULA) })
      : unknownDamage
        ? sayUnknownDamage({ why: unknownDamage, skill }, { t }, words)
        : ''
    if (!said.includes(about)) {
      said.push(about)
    }
  }
  const unknown = new Set([now, ...options].flatMap(({ notCounted }) => notCounted))
  if (unknown.size > 0) {
    said.push(t('numbersNotCounted', { names: [...unknown].join(', ') }))
  }
  return <p>{said.filter(Boolean).join(' ')}</p>
}

/** Every number of one build, beside nothing. */
export function NumbersSeen({ now }: { now: PathNumbers }): React.JSX.Element {
  const say = useNumberText(useMemo(() => [now], [now]))
  const { changed, rest } = useMemo(() => pathTable(now, []), [now])
  return (
    <>
      <table>
        <Rows rows={[...changed, ...rest]} say={say} />
      </table>
      <Notes table={{ now, options: [] }} />
    </>
  )
}

/** The app's one table of numbers: what changes of what matters to these builds, and the rest one
 *  click away. */
export function NumbersCompared(props: { table: NumbersTable; heads?: Heads }): React.JSX.Element {
  const { table, heads } = props
  const { now, options } = table
  const { t } = useText()
  const say = useNumberText(useMemo(() => [now, ...options], [now, options]))
  const told = useMemo(() => pathTable(now, options), [now, options])
  const { changed, rest } = told
  return (
    <>
      {changed.length === 0 ? (
        <p>{t('numbersNothing')}</p>
      ) : (
        <Numbers rows={changed} say={say} options={options} heads={heads} />
      )}
      {told.isInoculationApart ? <p>{t('numbersInoculation')}</p> : null}
      {told.isDamageApart ? <p>{t('numbersDamageApart')}</p> : null}
      <Notes table={table} />
      {rest.length > 0 ? (
        <details>
          <summary>{t('numbersRest')}</summary>
          <Numbers rows={rest} say={say} options={options} heads={heads} />
        </details>
      ) : null}
    </>
  )
}
