import type { NumbersTable } from '../../../../shared/poe2/build-tools'
import { useText } from '../i18n/use-text'
import { NumbersCompared, NumbersSeen } from './NumbersCompared'
import '../styles/poe2-engine-numbers.css'

const keyOf = ({ options, now }: NumbersTable, at: number): string =>
  options.map(({ draft }) => draft).join(' ') || `${at} ${now.name}`

/** The numbers the engine gave the AI, as the engine gave them: the AI cannot write them wrong. Only the
 *  last comparison is in sight; what led to it is one click away. */
export function EngineNumbers(props: {
  tables: readonly NumbersTable[]
  /** The card right after them has the numbers that count, so these wait for a click. */
  isOffered?: boolean
}): React.JSX.Element | null {
  const { t } = useText()
  const compared = props.tables.filter(({ options }) => options.length > 0)
  const last = compared.at(-1)
  const earlier = compared.slice(0, -1)
  const [seen] = props.tables.slice(-1)
  if (!last) {
    return seen ? (
      <section className="engine-numbers" data-quiet>
        {/* They are drawn only for who asked to see them. */}
        <details open>
          <summary>{t('numbersSeen', { name: seen.now.name || t('numbersNow') })}</summary>
          <NumbersSeen now={seen.now} />
        </details>
      </section>
    ) : null
  }
  if (props.isOffered) {
    return (
      <section className="engine-numbers" data-quiet>
        <details>
          <summary>{t('numbersEarlier', { n: compared.length })}</summary>
          <Several tables={compared} />
        </details>
      </section>
    )
  }
  const [only] = last.options.length === 1 ? last.options : []
  return (
    <section className="engine-numbers" aria-label={t('numbersTitle')}>
      <header>
        <b>{t('numbersTitle')}</b>
        {only?.name ? <small>{only.name}</small> : null}
      </header>
      <NumbersCompared table={last} />
      {earlier.length > 0 ? (
        <details>
          <summary>{t('numbersEarlier', { n: earlier.length })}</summary>
          <Several tables={earlier} />
        </details>
      ) : null}
    </section>
  )
}

function Several({ tables }: { tables: readonly NumbersTable[] }): React.JSX.Element {
  return (
    <>
      {tables.map((table, at) => (
        <div key={keyOf(table, at)} className="earlier">
          {table.options.length === 1 && table.options[0]?.name ? (
            <small>{table.options[0].name}</small>
          ) : null}
          <NumbersCompared table={table} />
        </div>
      ))}
    </>
  )
}
