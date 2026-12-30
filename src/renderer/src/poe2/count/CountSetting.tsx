import { ChartNoAxesColumn } from 'lucide-react'
import { useText } from '../i18n/use-text'
import { SettingGroup, SettingRow } from '../system/Settings'
import { Button } from '../system/Button'
import { turnCount, useCount } from './count-store'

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
    >
      {failed === 'off' ? (
        <Button onClick={() => void turnCount(false)}>{t('updateAgain')}</Button>
      ) : null}
    </SettingRow>
  )
}

export function CountSetting(): React.JSX.Element | null {
  const { t } = useText()
  const isHere = useCount(({ state }) => state?.isHere === true)
  return isHere ? (
    <SettingGroup title={t('countTitle')}>
      <CountRow />
    </SettingGroup>
  ) : null
}
