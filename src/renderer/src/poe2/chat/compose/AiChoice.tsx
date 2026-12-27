import { AiName } from '../../ai/AiName'
import { AiLogo } from '../../ai/AiLogo'
import { AIS, type AiEntry } from '../../ai/ai-registry'
import { useText } from '../../i18n/use-text'
import { pickAi } from '../../preferences/preferences-store'
import { useAccount } from '../use-account'

function AiTile(props: {
  entry: AiEntry
  current: boolean
  onPick: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { entry } = props
  const { installed, signedIn } = useAccount(entry)
  const missing = installed === false || (installed === true && !signedIn)
  return (
    <button
      type="button"
      data-account={entry.account}
      aria-pressed={props.current}
      onClick={props.onPick}
    >
      <AiLogo ai={entry} size={18} />
      <b>
        <AiName ai={entry} />
      </b>
      {missing ? <small>{t('connectAi')}</small> : null}
    </button>
  )
}

/** Which AI answers. Another AI is another conversation; this one stays where it was. An AI that is
 *  not ready opens with its own steps. */
export function AiChoice({
  ai,
  others = false,
  onPicked
}: {
  ai: AiEntry
  /** Leaves out the one in use, when it is the one that cannot answer. */
  others?: boolean
  onPicked?: () => void
}): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="ai-choice">
      <div role="group" aria-label={t('changeAi')}>
        {AIS.filter((entry) => !others || entry.id !== ai.id).map((entry) => (
          <AiTile
            key={entry.id}
            entry={entry}
            current={entry.id === ai.id}
            onPick={() => {
              onPicked?.()
              pickAi(entry.id)
            }}
          />
        ))}
      </div>
      <p>{t('aiSwitchNote')}</p>
    </div>
  )
}
