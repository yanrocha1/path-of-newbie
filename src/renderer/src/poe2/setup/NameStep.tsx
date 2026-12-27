import { NAME_LIMIT } from '../../../../shared/poe2/player'
import { useText } from '../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'

/** The profile's own nickname, asked first. Blank is an answer too. */
export function NameStep({ onEnter }: { onEnter: () => void }): React.JSX.Element {
  const { t } = useText()
  const nickname = usePoe2Preferences((state) => state.nickname)
  return (
    <form
      className="code-field"
      onSubmit={(event) => {
        event.preventDefault()
        onEnter()
      }}
    >
      <label>
        {t('nickname')}
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={NAME_LIMIT}
          value={nickname}
          onChange={(event) => updatePreferences({ nickname: event.target.value })}
        />
      </label>
    </form>
  )
}
