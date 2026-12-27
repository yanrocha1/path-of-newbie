import { useMissingGameTexts } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { ChoiceCards } from './ChoiceCards'

/** Two choices: many people play in English and read in Portuguese. */
export function LanguageStep(): React.JSX.Element {
  const { t } = useText()
  const { language, gameLanguage } = usePoe2Preferences()
  const isMissing = useMissingGameTexts()
  return (
    <div className="languages">
      <section>
        <h2>{t('appLanguage')}</h2>
        <ChoiceCards
          label={t('appLanguage')}
          value={language}
          options={[
            { value: 'pt', label: 'Português (Brasil)' },
            { value: 'en', label: 'English' }
          ]}
          onChange={(value) => updatePreferences({ language: value })}
        />
      </section>
      <section>
        <h2>{t('gameLanguage')}</h2>
        <ChoiceCards
          label={t('gameLanguage')}
          value={gameLanguage}
          options={[
            { value: 'pt', label: 'Português (Brasil)' },
            { value: 'en', label: 'English' }
          ]}
          onChange={(value) => updatePreferences({ gameLanguage: value })}
        />
        {isMissing ? <p className="fine-print">{t('gameLanguageMissing')}</p> : null}
      </section>
    </div>
  )
}
