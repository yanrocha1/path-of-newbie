import { useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { turnCopiedItem, useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { THINGS } from '../ready-to-play/things'
import { OptionRow, RowIcon } from './rows'

/** It is about what they copy, so it says what is read and what is not. */
export function CopiedItemSetting(): React.JSX.Element {
  const { t } = useText()
  const state = useCopiedItem((all) => all.state)
  const [failed, setFailed] = useState(false)
  const on = state?.on ?? false
  return (
    <OptionRow
      icon={<RowIcon icon={ClipboardCheck} />}
      label={t(THINGS.copied.name)}
      htmlFor="settings-copied"
      text={
        <>
          {t('setCopiedText')} {t('setCopiedNeeds')}
          {failed || (on && state?.broken) ? (
            <span role="alert" className="mt-1 block text-destructive">
              {t(failed ? 'setCopiedFailed' : 'setCopiedBroken')}
            </span>
          ) : null}
        </>
      }
    >
      <Switch
        id="settings-copied"
        checked={on}
        disabled={!state}
        onCheckedChange={(next) => void turnCopiedItem(next).then((done) => setFailed(!done))}
      />
    </OptionRow>
  )
}
