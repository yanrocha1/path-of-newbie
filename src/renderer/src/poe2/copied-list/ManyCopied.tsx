import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import '../styles/poe2-copied-list.css'
import { openCopiedList, useCopiedList } from './copied-list-store'

/** From the item copied last to all of them. It stays once the card of that one is closed. */
export function ManyCopied(): React.JSX.Element | null {
  const { t, n } = useText()
  const count = useCopiedList(({ list }) => list.items.length)
  return count > 0 ? (
    <button type="button" className="action pl-many" onClick={openCopiedList}>
      <Icon name="list" size={18} />
      {count === 1 ? t('listOpenOne') : t('listOpen', { n: n(count) })}
    </button>
  ) : null
}
