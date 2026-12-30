import { useEffect } from 'react'
import { ChartNoAxesColumn } from 'lucide-react'
import { useText } from '../i18n/use-text'
import { SettingGroup, SettingRow } from '../system/Settings'
import { Button } from '../system/Button'
import { closeCountNotice, turnCount, useCount } from './count-store'
import { useCountSeen } from './use-count-seen'

function CountRow({ isShort = false }: { isShort?: boolean }): React.JSX.Element {
  const { t } = useText()
  const { state, failed } = useCount()
  const on = state?.on === true
  return (
    <SettingRow
      symbol={ChartNoAxesColumn}
      name={t('setCount')}
      text={
        on && isShort ? (
          t('countShort')
        ) : on ? (
          <>
            <span>{t('countGoes')}</span>
            <span>{t('countNever')}</span>
            <span>{t('countService')}</span>
          </>
        ) : failed === 'off' ? null : (
          t('countIsOff')
        )
      }
      problem={failed ? t(failed === 'on' ? 'countOnFailed' : 'countOffFailed') : null}
      id="settings-count"
      on={on}
      onChange={(next) => void turnCount(next)}
    >
      {failed === 'off' ? (
        <Button onClick={() => void turnCount(false)}>{t('updateAgain')}</Button>
      ) : null}
    </SettingRow>
  )
}

const useIsHere = (): boolean => useCount(({ state }) => state?.isHere === true)

export function CountSetting(): React.JSX.Element | null {
  const { t } = useText()
  return useIsHere() ? (
    <SettingGroup title={t('countTitle')}>
      <CountRow />
    </SettingGroup>
  ) : null
}

function FirstTime(): React.JSX.Element {
  const { place, seen } = useCountSeen()
  useEffect(
    () => () => {
      if (seen.current) {
        closeCountNotice()
      }
    },
    [seen]
  )
  return (
    <div ref={place} className="setup-count">
      <SettingGroup>
        <CountRow isShort />
      </SettingGroup>
    </div>
  )
}

/** At the end of the first run, where it is told and turned off in the same place. Who leaves without
 *  having it in sight gets the usual notice later. */
export function CountFirstTime(): React.JSX.Element | null {
  return useIsHere() ? <FirstTime /> : null
}
