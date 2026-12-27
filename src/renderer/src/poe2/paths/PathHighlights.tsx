import { useMemo } from 'react'
import { pathHighlights, winsAndLosses, type PathNumbers } from '../../../../shared/poe2/paths'
import { useNumberText } from '../build-tools/number-text'
import { useText } from '../i18n/use-text'

/** The three or four numbers that matter most to this build. */
export function PathHighlights(props: {
  before: PathNumbers
  after: PathNumbers
  /** What the first side is called, when it is not just before. */
  beforeIs?: string
}): React.JSX.Element {
  const { before, after, beforeIs } = props
  const { t } = useText()
  const say = useNumberText(useMemo(() => [before, after], [before, after]))
  const rows = useMemo(() => pathHighlights(before, after), [before, after])
  const { better, worse, unknown } = useMemo(() => winsAndLosses(before, after), [before, after])
  const isSame = [better, worse, unknown].every(({ length }) => length === 0)
  return (
    <div className="path-highlights">
      <dl>
        {rows.map(({ id, before: was, cells: [cell] }) => (
          <div key={id} data-row={id}>
            <dt>{say.label(id)}</dt>
            <dd>
              <b>{say.value(id, cell!.value)}</b>
              <span data-change={cell!.tone ?? undefined}>{say.change(id, cell!.change)}</span>
              <small>
                {beforeIs ?? t('before')}: {say.value(id, was)}
              </small>
            </dd>
          </div>
        ))}
      </dl>
      {isSame ? null : (
        <p>
          {t(['pathWorseNone' as const, 'pathWorseOne' as const][worse.length] ?? 'pathWorse', {
            n: worse.length
          })}
        </p>
      )}
    </div>
  )
}
