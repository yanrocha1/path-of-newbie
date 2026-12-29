import { useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { turnCopiedItem, useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { THINGS } from '../ready-to-play/things'
import { SettingRow } from '../system/Settings'

/** It is about what they copy, so it says what is read and what is not. */
export function CopiedItemSetting(): React.JSX.Element {
  const { t } = useText()
  const state = useCopiedItem((all) => all.state)
  const [failed, setFailed] = useState(false)
  const on = state?.on ?? false
  return (
    <SettingRow
      symbol={ClipboardCheck}
      name={t(THINGS.copied.name)}
      text={
        <>
          {t('setCopiedText')} {t('setCopiedNeeds')}
          {failed || (on && state?.broken) ? (
            <span role="alert" data-problem="">
              {t(failed ? 'setCopiedFailed' : 'setCopiedBroken')}
            </span>
          ) : null}
        </>
      }
      id="settings-copied"
      on={on}
      disabled={!state}
      onChange={(next) => void turnCopiedItem(next).then((done) => setFailed(!done))}
    />
  )
}
