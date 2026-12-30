import { useState } from 'react'
import { ChartNoAxesColumn, Coins } from 'lucide-react'
import { tellSite, turnAsksSite, useCopiedItem } from '../copied-item/copied-item-store'
import { closeCountNotice, countWasShown, turnCount, useCount } from '../count/count-store'
import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { Button } from '../system/Button'
import { SettingGroup, SettingRow } from '../system/Settings'
import { useSeen } from './use-seen'

const RULES = 'https://www.pathofexile.com/developer/docs'

/** What the maker of the game says of programs like this one, also in Settings. */
export function GameRules(): React.JSX.Element {
  const { t } = useText()
  return (
    <Button kind="word" symbol="browser" onClick={() => openOutside(RULES)}>
      {t('toldRules')}
    </Button>
  )
}

const siteWasSeen = (): void => tellSite('shown')
const siteWasLeft = (): void => tellSite('closed')

function PriceTold({ on }: { on: boolean }): React.JSX.Element {
  const { t } = useText()
  const isOffLost = useCopiedItem(({ isSiteOffLost }) => isSiteOffLost === true)
  const [onFailed, setOnFailed] = useState(false)
  const place = useSeen({ seen: siteWasSeen, left: siteWasLeft })
  const turn = async (next: boolean): Promise<void> => {
    const isDone = await turnAsksSite(next)
    setOnFailed(!isDone && next)
    if (isDone) {
      tellSite('closed')
    }
  }
  return (
    <div ref={place} className="told-price">
      <SettingRow
        symbol={Coins}
        name={t('toldPrice')}
        text={
          <>
            <span>{t('toldPriceText')}</span>
            <span>{t('toldGame')}</span>
            {on || isOffLost ? null : <strong role="status">{t('toldPriceOff')}</strong>}
          </>
        }
        problem={isOffLost ? t('toldPriceOffFailed') : onFailed ? t('setCopiedFailed') : null}
        below={
          <div className="told-acts">
            {isOffLost ? (
              <Button onClick={() => void turn(false)}>{t('updateAgain')}</Button>
            ) : (
              <Button onClick={() => void turn(!on)}>{t(on ? 'countOff' : 'toldOn')}</Button>
            )}
            <GameRules />
          </div>
        }
      />
    </div>
  )
}

function CountTold(): React.JSX.Element {
  const { t } = useText()
  const { state, failed } = useCount()
  const on = state?.on === true
  const place = useSeen({ seen: countWasShown, left: closeCountNotice })
  return (
    <div ref={place}>
      <SettingRow
        symbol={ChartNoAxesColumn}
        name={t('countNotice')}
        text={
          on ? (
            t('toldCountText')
          ) : failed === 'off' ? null : (
            <strong role="status">{t('toldCountOff')}</strong>
          )
        }
        problem={failed ? t(failed === 'on' ? 'countOnFailed' : 'countOffFailed') : null}
      >
        {failed === 'off' ? (
          <Button onClick={() => void turnCount(false)}>{t('updateAgain')}</Button>
        ) : (
          <Button onClick={() => void turnCount(!on)}>{t(on ? 'countOff' : 'toldOn')}</Button>
        )}
      </SettingRow>
    </div>
  )
}

export type Told = { readonly price: boolean; readonly count: boolean }

/** Which of the two this version has. The price is one of them until main says it is not. */
export function useTold(): Told {
  const price = useCopiedItem(({ state }) => state === null || state.asksSite !== undefined)
  const count = useCount(({ state }) => state?.isHere === true)
  return { price, count }
}

/** The search for prices and the count, in one place: each with its way out. Whoever leaves without
 *  having one of them in sight is told of it again, and until then nothing of it goes out. */
export function ToldThings({ has }: { has: Told }): React.JSX.Element {
  const on = useCopiedItem(({ state }) => state?.asksSite)
  return (
    <div className="told">
      <SettingGroup>
        {has.price && on !== undefined ? <PriceTold on={on} /> : null}
        {has.count ? <CountTold /> : null}
      </SettingGroup>
    </div>
  )
}
