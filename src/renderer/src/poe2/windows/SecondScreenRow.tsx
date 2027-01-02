import { useState } from 'react'
import { MonitorSmartphone } from 'lucide-react'
import { useText } from '../i18n/use-text'
import { Button } from '../system/Button'
import { SettingRow } from '../system/Settings'
import { changeWindows, useWindows } from './windows-store'

/** Opens the second screen, or closes it. */
export function SecondScreenRow(): React.JSX.Element | null {
  const { t } = useText()
  const isOpen = useWindows(({ state }) => state?.secondOpen)
  const [failed, setFailed] = useState(false)
  return isOpen === undefined ? null : (
    <SettingRow
      symbol={MonitorSmartphone}
      name={t('secondScreen')}
      text={t('winSecondText')}
      problem={failed ? t('winFailed') : null}
    >
      <Button
        onClick={() =>
          void changeWindows({ name: 'second', value: !isOpen }).then((done) => setFailed(!done))
        }
      >
        {t(isOpen ? 'winSecondClose' : 'setOpen')}
      </Button>
    </SettingRow>
  )
}
