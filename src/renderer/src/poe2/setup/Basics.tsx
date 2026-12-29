import { EyeOff, Gamepad2, Languages, UserRound } from 'lucide-react'
import { NAME_LIMIT } from '../../../../shared/poe2/player'
import { useMissingGameTexts } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { Field } from '../system/Field'
import { Pick } from '../system/Pick'
import { SettingGroup, SettingRow } from '../system/Settings'

const LANGUAGES = [
  { value: 'pt', name: 'Português (Brasil)' },
  { value: 'en', name: 'English' }
] as const

/** What the first run already has an answer for, and some want to change before going on. */
export function Basics(): React.JSX.Element {
  const { t } = useText()
  const { language, gameLanguage, spoilers, nickname } = usePoe2Preferences()
  const isMissing = useMissingGameTexts()
  return (
    <SettingGroup>
      <SettingRow symbol={Languages} name={t('prefLanguage')} text={t('setLanguageText')}>
        <Pick
          label={t('prefLanguage')}
          value={language}
          options={LANGUAGES}
          onChange={(value) => updatePreferences({ language: value })}
        />
      </SettingRow>
      <SettingRow
        symbol={Gamepad2}
        name={t('gameLanguage')}
        text={t(isMissing ? 'gameLanguageMissing' : 'setGameLanguageText')}
      >
        <Pick
          label={t('gameLanguage')}
          value={gameLanguage}
          options={LANGUAGES}
          onChange={(value) => updatePreferences({ gameLanguage: value })}
        />
      </SettingRow>
      <SettingRow
        symbol={EyeOff}
        name={t('setHideSpoilers')}
        text={t('setHideSpoilersText')}
        on={!spoilers}
        onChange={(hide) => updatePreferences({ spoilers: !hide })}
      />
      <SettingRow symbol={UserRound} name={t('setupName')} text={t('setupNameNote')}>
        <Field
          label={t('nickname')}
          labelHidden
          autoComplete="off"
          spellCheck={false}
          maxLength={NAME_LIMIT}
          value={nickname}
          onChange={(event) => updatePreferences({ nickname: event.target.value })}
        />
      </SettingRow>
    </SettingGroup>
  )
}
