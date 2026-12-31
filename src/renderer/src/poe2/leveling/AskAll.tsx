import { useText } from '../i18n/use-text'
import { Button } from '../system/Button'
import { sayTookAll, useLeveling } from './leveling-store'

/** Asked once, in one line: the game does not tell which bonuses were taken, and one yes says all. */
export function AskAll(): React.JSX.Element | null {
  const { t } = useText()
  const asks = useLeveling(({ plan }) => plan?.asks === true)
  return asks ? (
    <p className="lv-ask">
      <span>{t('levelAskAll')}</span>
      <Button onClick={() => void sayTookAll(true)}>{t('levelAskYes')}</Button>
      <Button kind="word" onClick={() => void sayTookAll(false)}>
        {t('levelAskNo')}
      </Button>
    </p>
  ) : null
}
