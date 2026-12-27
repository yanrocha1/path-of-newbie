import type { LiveOption } from '../../../../shared/poe2/live'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { answerLive, useLive } from './live-store'
import { wordsOfAll } from './live-words'

/** The only thing the app asks about the game's log, and only when the log cannot tell. */
export function LiveQuestion(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const question = useLive(({ state }) => state?.question ?? null)
  if (!question) {
    return null
  }
  const { isSwitch, options } = question
  const words = wordsOfAll(text, options)
  const title = t(isSwitch ? 'liveSwitched' : 'liveAsk')
  // The first one is who was there; of somebody new nothing may be known yet.
  const wordsOf = (option: LiveOption, at: number): string => {
    const character = words.get(option.id) ?? ''
    return !isSwitch
      ? character
      : at === 0
        ? t('liveSwitchedNo')
        : option.className === null && option.level === null
          ? t('liveSwitchedOther')
          : t('liveSwitchedTo', { character })
  }
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="overview" size={32} />
        <div>
          <h2>{title}</h2>
          {isSwitch
            ? t('liveSwitchedText', { character: words.get(options[0]!.id) ?? '' })
            : t('liveAskText')}
        </div>
        <div className="campaign-answers">
          {options.map((option, at) => (
            <button
              key={option.id}
              type="button"
              className="secondary"
              onClick={() => void answerLive({ question: question.id, option: option.id })}
            >
              {wordsOf(option, at)}
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
