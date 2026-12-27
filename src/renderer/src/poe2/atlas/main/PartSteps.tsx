import { useText } from '../../i18n/use-text'
import type { PartNow } from './use-main-atlas'

/** The parts of the tree as a road: the ones done, the one the person is in and the others. */
export function PartSteps(props: {
  parts: readonly PartNow[]
  shown: number
  onShow: (index: number) => void
}): React.JSX.Element {
  const { t } = useText()
  return (
    <ol className="part-steps" aria-label={t('atlasTreeParts')}>
      {props.parts.map(({ index, left, total, isHere }) => (
        <li key={index} className={left === 0 ? 'is-done' : isHere ? 'is-here' : ''}>
          <button
            type="button"
            aria-pressed={index === props.shown}
            onClick={() => props.onShow(index)}
          >
            <b>{t('atlasPart', { n: index + 1 })}</b>
            <small>{left === 0 ? t('atlasPartWhole') : t('atlasPartMissing', { n: left })}</small>
            <i style={{ transform: `scaleX(${1 - Math.min(1, left / Math.max(1, total))})` }} />
          </button>
        </li>
      ))}
    </ol>
  )
}
