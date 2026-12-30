import { useState } from 'react'
import { Coins } from 'lucide-react'
import { turnAsksSite, useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { THINGS } from '../ready-to-play/things'
import { Button } from '../system/Button'
import { SettingRow } from '../system/Settings'
import { GameRules } from '../told/ToldThings'

/** Not there in a version of the app that never asks the trade site. */
export function TradeSiteSetting(): React.JSX.Element | null {
  const { t } = useText()
  const on = useCopiedItem((all) => all.state?.asksSite)
  const isOffLost = useCopiedItem(({ isSiteOffLost }) => isSiteOffLost === true)
  const [onFailed, setOnFailed] = useState(false)
  if (on === undefined) {
    return null
  }
  const turn = async (next: boolean): Promise<void> => {
    const isDone = await turnAsksSite(next)
    setOnFailed(!isDone && next)
  }
  return (
    <SettingRow
      symbol={Coins}
      name={t(THINGS.value.name)}
      text={
        <>
          {on || isOffLost ? null : (
            <span>
              <strong>{t('toldPriceOffHere')}</strong>
            </span>
          )}
          <span>{t('setAsksSiteText')}</span>
          <span>{t('toldGame')}</span>
        </>
      }
      problem={isOffLost ? t('toldPriceOffFailed') : onFailed ? t('setCopiedFailed') : null}
      id="settings-asks-site"
      below={
        <div className="told-acts">
          {isOffLost ? <Button onClick={() => void turn(false)}>{t('updateAgain')}</Button> : null}
          <GameRules />
        </div>
      }
      on={on}
      // Off and not kept, a press on the switch is the same try again: never a yes nobody gave.
      onChange={(next) => void turn(isOffLost ? false : next)}
    />
  )
}
