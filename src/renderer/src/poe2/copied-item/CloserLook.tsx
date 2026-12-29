import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { Poe2Texts } from '../i18n/texts'
import { sayChecked } from '../prices/checked-words'
import { sayCheckedLater } from '../prices/price-words'
import { Icon } from '../shell/Icon'

/** One more look at the value, only by a press and only in the app's own card. After it, one line says
 *  what it changed. */
export function CloserLook({
  card,
  texts,
  onCheck
}: {
  card: Pick<CopiedItemCard, 'worth' | 'closer'>
  texts: Poe2Texts
  onCheck: () => void
}): React.JSX.Element | null {
  const { t } = texts
  const { worth, closer } = card
  if (worth?.is !== 'range' && worth?.is !== 'none') {
    return null
  }
  if (worth.checked) {
    return (
      <p className="copied-checked" role="status">
        {sayChecked(worth.checked, texts)}
      </p>
    )
  }
  const isLooking = closer?.is === 'looking'
  return worth.canCheck ? (
    <button
      type="button"
      className="copied-check"
      // Never `disabled`: the focus would be lost while it looks.
      aria-disabled={isLooking}
      title={t('checkText')}
      onClick={() => !isLooking && onCheck()}
    >
      <Icon name="find" size={16} />
      <span role="status">
        {closer?.is === 'looking'
          ? t('checkLooking')
          : closer?.is === 'wait'
            ? sayCheckedLater(closer.until, texts)
            : t(closer?.is === 'failed' ? 'checkFailed' : 'check')}
      </span>
    </button>
  ) : null
}
