import { useState } from 'react'
import { Coins } from 'lucide-react'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { THINGS } from '../ready-to-play/things'
import { SettingRow } from '../system/Settings'

/** Not there in a version of the app that never asks the trade site. */
export function TradeSiteSetting(): React.JSX.Element | null {
  const { t } = useText()
  const on = useCopiedItem((all) => all.state?.asksSite)
  const [failed, setFailed] = useState(false)
  if (on === undefined) {
    return null
  }
  return (
    <SettingRow
      symbol={Coins}
      name={t(THINGS.value.name)}
      text={
        <>
          {t('setAsksSiteText')}
          {failed ? (
            <span role="alert" data-problem="">
              {t('setCopiedFailed')}
            </span>
          ) : null}
        </>
      }
      id="settings-asks-site"
      on={on}
      onChange={(next) => void THINGS.value.turn(next).then((done) => setFailed(!done))}
    />
  )
}
