import { RefreshCw } from 'lucide-react'
import type { NeverSinkPress, NeverSinkState } from '../../../../../shared/poe2/session-help'
import { useText } from '../../i18n/use-text'
import { baseName } from '../../session-help/help-words'
import { Button } from '../../system/Button'
import { SettingRow } from '../../system/Settings'

/** The version of NeverSink's filter, with the way to the new one and the way back. */
export function NeverSinkRow(props: {
  now: NeverSinkState
  press: (what: NeverSinkPress) => void
}): React.JSX.Element | null {
  const { now, press } = props
  const text = useText()
  const { t } = text
  const { using, offer, before, isGetting, notGotten, hasOwnBlocks } = now
  if (using === null && offer === null && before === null) {
    return null
  }
  return (
    <SettingRow
      symbol={RefreshCw}
      name={offer ? t('sinkOut', { version: offer }) : 'NeverSink'}
      text={
        <>
          <span role="status">
            {using ? <span>{t('sinkUsing', { version: using })}</span> : null}
            {offer && hasOwnBlocks ? <span>{t('sinkOwnBlocks')}</span> : null}
            {before === null ? null : (
              <span>{t('sinkBackTo', { name: baseName(text, before) })}</span>
            )}
            {notGotten ? <span data-problem="">{t('sinkNotGotten')}</span> : null}
          </span>
          <span>{t('sinkCredit')}</span>
        </>
      }
    >
      {before === null ? null : (
        <Button disabled={isGetting} onClick={() => press('back')}>
          {t('sinkBack')}
        </Button>
      )}
      {offer === null ? null : (
        <Button disabled={isGetting} onClick={() => press('use')}>
          {t(isGetting ? 'sinkGetting' : 'sinkUse')}
        </Button>
      )}
    </SettingRow>
  )
}
