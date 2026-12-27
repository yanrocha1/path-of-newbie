import { sayCard } from '../copied-item/kept-words'
import { useItemToSee } from '../copied-item/use-item-here'
import { useText } from '../i18n/use-text'
import { Icon } from './Icon'
import { useShellPlace } from './shell-place'

/** In a narrow window, the way from a tab to the conversation. An item copied meanwhile is only there,
 *  so until the person sees it there this says its answer, and the tab stays where it is. */
export function OpenChatButton(): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const card = useItemToSee()
  return (
    <button
      type="button"
      className="open-chat"
      aria-live="polite"
      data-item={card ? '' : undefined}
      title={card ? t('backToChat') : undefined}
      onClick={() => useShellPlace.setState({ chatting: true })}
    >
      <Icon name="chat" inherit={card !== null} />
      {card ? (
        <span>
          <b>{sayCard(card, texts)?.answer ?? t('copiedLooking')}</b>{' '}
          <small>{card.head.name ?? t('copiedUnnamed')}</small>
        </span>
      ) : (
        t('backToChat')
      )}
      <Icon name="arrow" inherit={card !== null} />
    </button>
  )
}
