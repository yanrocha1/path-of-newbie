import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { chooseBuildChat } from './chat-place'

/** The conversations that may be this build's, while only the person can say. */
export function TwinChats({ ids }: { ids: readonly string[] }): React.JSX.Element | null {
  const { t } = useText()
  const builds = usePoe2Preferences((state) => state.chatBuilds.builds)
  return ids.length === 0 ? null : (
    <div className="twin-chats">
      {ids.map((id) => {
        const { label = '', level } = builds[id] ?? {}
        const build = [label, level === undefined ? '' : t('level', { n: level })]
        return (
          <button
            key={id}
            type="button"
            className="back-to-last"
            onClick={() => chooseBuildChat(id)}
          >
            <Icon name="undo" size={16} />
            <span>{t('goOnTwin', { build: build.filter(Boolean).join(' · ') })}</span>
          </button>
        )
      })}
    </div>
  )
}
