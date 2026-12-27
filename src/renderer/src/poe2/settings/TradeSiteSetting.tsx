import { useState } from 'react'
import { Coins } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { THINGS } from '../ready-to-play/things'
import { OptionRow, RowIcon } from './rows'

/** Not there in a version of the app that never asks the trade site. */
export function TradeSiteSetting(): React.JSX.Element | null {
  const { t } = useText()
  const on = useCopiedItem((all) => all.state?.asksSite)
  const [failed, setFailed] = useState(false)
  if (on === undefined) {
    return null
  }
  return (
    <OptionRow
      icon={<RowIcon icon={Coins} />}
      label={t(THINGS.value.name)}
      htmlFor="settings-asks-site"
      text={
        <>
          {t('setAsksSiteText')}
          {failed ? (
            <span role="alert" className="mt-1 block text-destructive">
              {t('setCopiedFailed')}
            </span>
          ) : null}
        </>
      }
    >
      <Switch
        id="settings-asks-site"
        checked={on}
        onCheckedChange={(next) => void THINGS.value.turn(next).then((done) => setFailed(!done))}
      />
    </OptionRow>
  )
}
