import { useState } from 'react'
import { Coins } from 'lucide-react'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { THINGS } from '../ready-to-play/things'
import { SettingRow } from '../system/Settings'
import { GameRules } from '../told/ToldThings'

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
          {on ? null : (
            <span>
              <strong>{t('toldPriceOffHere')}</strong>
            </span>
          )}
          <span>{t('setAsksSiteText')}</span>
          <span>{t('toldGame')}</span>
          {failed ? (
            <span role="alert" data-problem="">
              {t('setCopiedFailed')}
            </span>
          ) : null}
        </>
      }
      id="settings-asks-site"
      below={
        <div className="told-acts">
          <GameRules />
        </div>
      }
      on={on}
      onChange={(next) => void THINGS.value.turn(next).then((done) => setFailed(!done))}
    />
  )
}
