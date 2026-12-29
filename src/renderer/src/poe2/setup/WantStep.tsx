import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { Bot } from '../system/Bot'

/** With an AI or without one: the two are whole ways of using the app. */
export function WantStep(props: { onWant: () => void; onLater: () => void }): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="setup-two">
      <button type="button" onClick={props.onWant}>
        <span>
          {(['candle', 'toad', 'owl'] as const).map((look) => (
            <Bot key={look} look={look} silent />
          ))}
        </span>
        <b>{t('wantBot')}</b>
        {t('wantBotText')}
      </button>
      <button type="button" onClick={props.onLater}>
        <span>
          {(['tree', 'build', 'otherWay', 'shop'] as const).map((name) => (
            <Icon key={name} name={name} inherit size={40} />
          ))}
        </span>
        <b>{t('notNow')}</b>
        {t('wantNoneText')}
      </button>
    </div>
  )
}
