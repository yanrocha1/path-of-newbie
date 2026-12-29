import { useState } from 'react'
import { Layers2, Move } from 'lucide-react'
import type { Poe2WindowsChange } from '../../../../shared/poe2/windows/windows-state'
import { turnCopiedItem, useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { changeWindows, useWindows } from '../windows/windows-store'
import { Button } from '../system/Button'
import { Pick } from '../system/Pick'
import { SettingRow } from '../system/Settings'

/** The answer to a copied item, over the game by itself. */
export function OverGameSetting(): React.JSX.Element {
  const { t } = useText()
  const over = useWindows(({ state }) => state?.over)
  const copies = useCopiedItem(({ state }) => state?.on === true)
  const [failed, setFailed] = useState(false)
  const change = (next: Poe2WindowsChange): void =>
    void changeWindows(next).then((changed) => setFailed(!changed))
  return (
    <>
      <SettingRow
        symbol={Layers2}
        name={t('overOn')}
        text={
          <>
            {t('overOnText')} {t('overNeedsWindowed')}
            {copies ? null : <span>{t('overNeedsCopied')}</span>}
            {failed ? (
              <span role="alert" data-problem="">
                {t('winFailed')}
              </span>
            ) : null}
          </>
        }
        id="settings-over"
        on={over?.on ?? false}
        disabled={!over || !copies}
        onChange={(on) => change({ name: 'over', value: on })}
      >
        {copies ? null : (
          <Button
            aria-label={t('readyTurnOnOf', { name: t('setCopied') })}
            onClick={() => void turnCopiedItem(true).then((done) => setFailed(!done))}
          >
            {t('liveTurnOn')}
          </Button>
        )}
      </SettingRow>
      {over?.on && copies ? (
        <SettingRow symbol={Move} name={t('overWhere')} text={t('overWhereText')}>
          <Pick
            label={t('overWhere')}
            value={over.place}
            onChange={(value) =>
              change({ name: 'overPlace', value: value === 'corner' ? 'corner' : 'item' })
            }
            options={[
              { value: 'item', name: t('overByItem') },
              { value: 'corner', name: t('overInCorner') }
            ]}
          />
        </SettingRow>
      ) : null}
    </>
  )
}
