import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { NeverSinkPress, NeverSinkState } from '../../../../../shared/poe2/session-help'
import { useText } from '../../i18n/use-text'
import { baseName } from '../../session-help/help-words'
import { OptionRow, RowIcon } from '../rows'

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
    <OptionRow
      icon={<RowIcon icon={RefreshCw} />}
      label={offer ? t('sinkOut', { version: offer }) : 'NeverSink'}
      text={
        <>
          <span role="status">
            {using ? <span className="block">{t('sinkUsing', { version: using })}</span> : null}
            {offer && hasOwnBlocks ? <span className="block">{t('sinkOwnBlocks')}</span> : null}
            {before === null ? null : (
              <span className="block">{t('sinkBackTo', { name: baseName(text, before) })}</span>
            )}
            {notGotten ? (
              <span className="block text-destructive">{t('sinkNotGotten')}</span>
            ) : null}
          </span>
          <span className="block">{t('sinkCredit')}</span>
        </>
      }
    >
      {before === null ? null : (
        <Button variant="outline" size="sm" disabled={isGetting} onClick={() => press('back')}>
          {t('sinkBack')}
        </Button>
      )}
      {offer === null ? null : (
        <Button size="sm" disabled={isGetting} onClick={() => press('use')}>
          {t(isGetting ? 'sinkGetting' : 'sinkUse')}
        </Button>
      )}
    </OptionRow>
  )
}
