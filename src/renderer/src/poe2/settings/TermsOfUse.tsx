import { usePoe2Preferences } from '../preferences/preferences-store'
import { useText } from '../i18n/use-text'
import { termsOfUse } from './terms-of-use'
import '../styles/poe2-terms.css'

export function TermsOfUse(): React.JSX.Element {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  return (
    // Focusable, so the keyboard can scroll it.
    <div className="terms-of-use" role="region" aria-label={t('termsOfUse')} tabIndex={0}>
      {termsOfUse(language).map(({ heading, text }) => (
        <section key={text}>
          {heading ? <h3>{heading}</h3> : null}
          <p>{text}</p>
        </section>
      ))}
    </div>
  )
}
