import { useText } from '../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { openSettings } from '../settings/settings-place'
import { closeChat } from '../shell/shell-place'
import { Button, IconButton } from '../system/Button'
import { MoreMenu } from '../system/MoreMenu'
import { useFindInChat } from './find-in-chat'

/** One thin line above the messages: the bot, what it noted of the person and the way out. What is
 *  rarely used is behind the three dots. */
export function ChatTop(props: {
  /** The bot's. What it is about is in the history, and under the mouse. */
  name: string
  title: string
  /** What another conversation has to say, while the history is closed. */
  news: 'answering' | 'news' | null
  listShown: boolean
  onToggleList: () => void
  onNew: (() => void) | undefined
}): React.JSX.Element {
  const { t } = useText()
  const panelHidden = usePoe2Preferences((state) => state.panelHidden)
  const find = useFindInChat((state) => state.open)
  const { listShown, onNew } = props
  const news = listShown ? null : props.news
  const listLabel = t(
    listShown
      ? 'hideChats'
      : news === 'answering'
        ? 'showChatsAnswering'
        : news
          ? 'showChatsNews'
          : 'showChats'
  )
  return (
    <div className="poe2-native is-field chat-top">
      <h2 title={props.title}>{props.name}</h2>
      {/* Without the screens there is nothing else to bring them back. */}
      {panelHidden ? (
        <Button onClick={() => updatePreferences({ panelHidden: false })}>{t('showPanel')}</Button>
      ) : null}
      <MoreMenu
        name={news ? listLabel : t('chatMore')}
        news={news}
        items={[
          { id: 'history', symbol: 'chat', name: listLabel, onPress: props.onToggleList },
          ...(find
            ? [
                {
                  id: 'find',
                  symbol: 'find' as const,
                  name: t('findInChat'),
                  keys: 'Ctrl+F',
                  onPress: find
                }
              ]
            : []),
          // A conversation that has not begun is already the new one.
          ...(onNew
            ? [{ id: 'new', symbol: 'new' as const, name: t('newChat'), onPress: onNew }]
            : []),
          ...(panelHidden
            ? []
            : [
                {
                  id: 'panel',
                  symbol: 'fitAll' as const,
                  name: t('hidePanel'),
                  onPress: () => updatePreferences({ panelHidden: true })
                }
              ])
        ]}
      />
      <IconButton symbol="note" name={t('notebook')} onClick={() => openSettings('notebook')} />
      <IconButton symbol="close" name={t('closeChat')} onClick={closeChat} />
    </div>
  )
}
