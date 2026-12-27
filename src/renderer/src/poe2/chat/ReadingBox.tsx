import { useText } from '../i18n/use-text'
import type { ChatActions } from './chat-actions'

/** In the place of the field while an old conversation is being read: why, and the ways out. */
export function ReadingBox(props: {
  reading: NonNullable<ChatActions['reading']>
  /** Set while it still answers. */
  stop?: { run: (() => void) | undefined }
}): React.JSX.Element {
  const { t } = useText()
  const { text, switchBuild, goOnHere, goBack } = props.reading
  return (
    <div className="chat-ended" role="status">
      <p>{text}</p>
      <div>
        {props.stop ? (
          <button type="button" disabled={!props.stop.run} onClick={props.stop.run}>
            {t('stop')}
          </button>
        ) : null}
        {switchBuild ? (
          <button type="button" onClick={switchBuild}>
            {t('switchToThat')}
          </button>
        ) : null}
        {goOnHere ? (
          <button type="button" onClick={goOnHere}>
            {t('goOnHere')}
          </button>
        ) : null}
        <button type="button" onClick={goBack}>
          {t('backToCurrent')}
        </button>
      </div>
    </div>
  )
}
