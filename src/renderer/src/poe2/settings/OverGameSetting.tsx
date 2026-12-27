import { useState } from 'react'
import { Layers2, Move } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import type { Poe2WindowsChange } from '../../../../shared/poe2/windows/windows-state'
import { turnCopiedItem, useCopiedItem } from '../copied-item/copied-item-store'
import { useText } from '../i18n/use-text'
import { changeWindows, useWindows } from '../windows/windows-store'
import { OptionRow, RowIcon } from './rows'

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
      <OptionRow
        icon={<RowIcon icon={Layers2} />}
        label={t('overOn')}
        htmlFor="settings-over"
        text={
          <>
            {t('overOnText')} {t('overNeedsWindowed')}
            {copies ? null : <span className="mt-1 block">{t('overNeedsCopied')}</span>}
            {failed ? (
              <span role="alert" className="mt-1 block text-destructive">
                {t('winFailed')}
              </span>
            ) : null}
          </>
        }
      >
        {copies ? null : (
          <Button
            variant="outline-strong"
            size="sm"
            aria-label={t('readyTurnOnOf', { name: t('setCopied') })}
            onClick={() => void turnCopiedItem(true).then((done) => setFailed(!done))}
          >
            {t('liveTurnOn')}
          </Button>
        )}
        <Switch
          id="settings-over"
          checked={over?.on ?? false}
          disabled={!over || !copies}
          onCheckedChange={(on) => change({ name: 'over', value: on })}
        />
      </OptionRow>
      {over?.on && copies ? (
        <OptionRow icon={<RowIcon icon={Move} />} label={t('overWhere')} text={t('overWhereText')}>
          <Select
            value={over.place}
            onValueChange={(value) =>
              change({ name: 'overPlace', value: value === 'corner' ? 'corner' : 'item' })
            }
          >
            <SelectTrigger size="sm" className="w-48" aria-label={t('overWhere')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectItem value="item">{t('overByItem')}</SelectItem>
              <SelectItem value="corner">{t('overInCorner')}</SelectItem>
            </SelectContent>
          </Select>
        </OptionRow>
      ) : null}
    </>
  )
}
