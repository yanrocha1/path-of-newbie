import {
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Search,
  SquarePen,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useText } from '../i18n/use-text'
import { closeChat } from '../shell/shell-place'
import { useFindInChat } from './find-in-chat'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'

/** One thin line above the messages: what this conversation is and what can be done with it. */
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
  const PanelIcon = panelHidden ? PanelRightOpen : PanelRightClose
  const panelLabel = t(panelHidden ? 'showPanel' : 'hidePanel')
  const ListIcon = props.listShown ? PanelLeftClose : PanelLeftOpen
  const news = props.listShown ? null : props.news
  const listLabel = t(
    props.listShown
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
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={listLabel}
        title={listLabel}
        aria-expanded={props.listShown}
        data-news={news ?? undefined}
        onClick={props.onToggleList}
      >
        <ListIcon className="size-4" />
      </Button>
      {find ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="chat-find"
          aria-label={t('findInChat')}
          title={`${t('findInChat')} (Ctrl+F)`}
          onClick={find}
        >
          <Search className="size-4" />
        </Button>
      ) : null}
      {/* A conversation that has not begun is already the new one. */}
      {props.onNew ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t('newChat')}
          title={t('newChat')}
          onClick={props.onNew}
        >
          <SquarePen className="size-4" />
        </Button>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size={panelHidden ? 'sm' : 'icon-sm'}
        className="chat-panel-toggle"
        aria-label={panelLabel}
        title={panelLabel}
        aria-expanded={!panelHidden}
        onClick={() => updatePreferences({ panelHidden: !panelHidden })}
      >
        <PanelIcon className="size-4" />
        {panelHidden ? t('showPanel') : null}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={t('closeChat')}
        title={t('closeChat')}
        onClick={closeChat}
      >
        <X className="size-4" />
      </Button>
    </div>
  )
}
