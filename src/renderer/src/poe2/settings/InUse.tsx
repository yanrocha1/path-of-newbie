import { useText } from '../i18n/use-text'

/** The one of a list the app is using now. */
export function InUse(): React.JSX.Element {
  const { t } = useText()
  return <em className="settings-in-use">{t('setInUse')}</em>
}
