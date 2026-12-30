import { useEffect } from 'react'
import { ChartNoAxesColumn } from 'lucide-react'
import { useText } from '../i18n/use-text'
import { SettingGroup, SettingRow } from '../system/Settings'
import { closeCountNotice, countWasShown, turnCount, useCount } from './count-store'

function CountRow(): React.JSX.Element {
  const { t } = useText()
  const { state, failed } = useCount()
  const on = state?.on === true
  return (
    <SettingRow
      symbol={ChartNoAxesColumn}
      name={t('setCount')}
      text={
        on ? (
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
    />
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

/** At the end of the first run, where it is told and turned off in the same place. */
export function CountFirstTime(): React.JSX.Element | null {
  const isHere = useIsHere()
  useEffect(() => {
    if (!isHere) {
      return
    }
    countWasShown()
    return closeCountNotice
  }, [isHere])
  return isHere ? (
    <SettingGroup>
      <CountRow />
    </SettingGroup>
  ) : null
}
