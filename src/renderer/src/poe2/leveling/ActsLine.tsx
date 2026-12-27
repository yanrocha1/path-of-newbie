import type { LevelingAct, LevelingActId } from '../../../../shared/poe2/leveling'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import type { LevelingWords } from './step-words'

/** The whole campaign at the foot. Another act only shows itself: where the person is stays marked. */
export function ActsLine(props: {
  acts: readonly LevelingAct[]
  home: LevelingActId
  shown: LevelingActId
  words: LevelingWords
  onLook: (act: LevelingActId) => void
}): React.JSX.Element {
  const { t } = useText()
  return (
    <nav className="lv-acts" aria-label={t('levelActs')}>
      {props.acts.map(({ id, state }) => (
        <button
          key={id}
          type="button"
          data-state={id === props.home ? 'now' : state === 'done' ? 'done' : 'later'}
          aria-current={id === props.home ? 'step' : undefined}
          aria-pressed={id === props.shown}
          onClick={() => props.onLook(id)}
        >
          {state === 'done' && id !== props.home ? (
            <i className="lv-mark" aria-hidden="true">
              <Icon name="accept" size={12} inherit />
            </i>
          ) : null}
          {props.words.act(id)}
        </button>
      ))}
    </nav>
  )
}
