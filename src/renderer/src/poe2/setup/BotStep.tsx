import { NAME_LIMIT } from '../../../../shared/poe2/player'
import { BotPicker } from '../agent/BotPicker'
import { useText } from '../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { Field } from '../system/Field'

/** Which bot, and its name, which only the person gives. */
export function BotStep(props: { problem: boolean; onDone: () => void }): React.JSX.Element {
  const { t } = useText()
  const { agentFace, agentName } = usePoe2Preferences()
  return (
    <form
      className="setup-bot"
      onSubmit={(event) => {
        event.preventDefault()
        props.onDone()
      }}
    >
      <BotPicker value={agentFace} onPick={(face) => updatePreferences({ agentFace: face })} />
      <Field
        label={t('botName')}
        placeholder={t('agentNameExample')}
        problem={props.problem ? t('botNameMissing') : undefined}
        autoComplete="off"
        spellCheck={false}
        maxLength={NAME_LIMIT}
        value={agentName}
        onChange={(event) => updatePreferences({ agentName: event.target.value })}
      />
    </form>
  )
}
