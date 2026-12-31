import type { SwapCard, SwapWorse, SwapWorseId } from '../../../../shared/poe2/swap'
import { useText, type TextKey } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { NUMBER_LOOKS, writtenChange } from './number-looks'

export type WorseNames = Partial<Record<SwapWorseId, TextKey>>

function Row(props: { one: SwapWorse; names?: WorseNames }): React.JSX.Element | null {
  const { one, names } = props
  const text = useText()
  const { t } = text
  const [usual, icon] = NUMBER_LOOKS[one.what]
  const label = names?.[one.what] ?? usual
  const written = writtenChange(one, text)
  const name = one.minion ? t('swapOfMinion', { what: t(label) }) : t(label)
  return written ? (
    <div className="swap-row">
      <span>
        <Icon name={icon} />
        {one.skill ? t('swapInSkill', { what: name, skill: one.skill }) : name}
      </span>
      <b className="swap-change" data-change="loss">
        <span className="was">
          <span className="sr-only">{t('before')} </span>
          {written.before}
        </span>
        <Icon name="arrow" />
        <span className="worse">
          <span className="sr-only">{t('after')} </span>
          {written.after}
        </span>
      </b>
    </div>
  ) : null
}

/** What the swap costs beside the numbers above it: only what changed for the worse. */
export function SwapWorseList({
  worse,
  names
}: Pick<SwapCard, 'worse'> & { names?: WorseNames }): React.JSX.Element | null {
  const { t } = useText()
  // A card kept by an earlier version never looked.
  if (worse === undefined) {
    return null
  }
  if (worse === null) {
    return <p className="swap-warning">{t('swapWorseUnknown')}</p>
  }
  return worse.length === 0 ? (
    <p>{t('swapWorseNothing')}</p>
  ) : (
    <div className="swap-worse" role="group" aria-label={t('swapWorse')}>
      <small>{t('swapWorse')}</small>
      {worse.map((one) => (
        <Row key={`${one.what}|${one.minion}|${one.skill ?? ''}`} one={one} names={names} />
      ))}
    </div>
  )
}
